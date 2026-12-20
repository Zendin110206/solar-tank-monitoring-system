import "server-only";

import type { PoolConnection, RowDataPacket } from "mysql2/promise";

import { getDeviceIngestBaseUrl } from "../../device-ingest-config";
import {
  createDeviceKey,
  hashDeviceKey,
  verifyDeviceKeyHash,
} from "../../device-key";
import {
  createDownloadExpiresAt,
  createDownloadToken,
  createFirmwarePackageBundle,
  encryptFirmwarePackage,
} from "../../firmware-package";
import { getExpectedReportIntervalSec } from "../../../domain/firmware-catalog";
import { getMysqlPool } from "@/lib/database/mysql-connection";
import { toBoolean } from "@/lib/database/row-values";
import { findFirmwareTemplateById, findHardwareProfileById } from "./catalog";
import { insertProvisioningEvent } from "./events";
import { insertFirmwarePackage } from "./package-queries";
import { findDeviceRequestById, findDeviceRequestForUpdate } from "./requests";
import { formatMysqlDateTime } from "./shared";
import type { DevicePackageAdminMutationResult } from "./types";

/*
  Ganti firmware perangkat yang sudah aktif, tanpa mendaftarkannya ulang.

  Aturan kunci (supaya pemasangan yang gagal tidak mengunci perangkat):
  1. Menyiapkan paket ganti firmware membuat kunci perangkat BARU yang hanya
     disimpan di paket itu. Kunci yang sedang dipakai perangkat
     (monitoring_devices.api_key_hash) tidak diubah, jadi firmware lama tetap
     bisa mengirim seperti biasa.
  2. Kunci baru baru berlaku setelah paketnya diunduh. Kiriman pertama yang
     memakai kunci baru dari perangkat yang sama mengganti kunci perangkat ke
     kunci baru dalam satu transaksi. Sejak saat itu kunci lama ditolak.
  3. Pada transaksi yang sama, interval lapor perangkat diganti ke interval
     firmware baru (v2: 120 detik). Mengunduh paket tidak mengubah apa pun.
  4. Menyiapkan paket ganti firmware lagi mencabut paket ganti firmware lain
     yang belum terpasang, sehingga hanya kunci baru terakhir yang bisa berlaku.

  Perangkat, tangki, lokasi, dan bacaan tidak pernah dihapus atau dibuat ulang.
*/

type ActiveDeviceRow = RowDataPacket & {
  id: string;
  is_active: number | boolean;
};

async function findDeviceForRequestForUpdate({
  connection,
  deviceCode,
}: {
  connection: PoolConnection;
  deviceCode: string;
}): Promise<ActiveDeviceRow | null> {
  const [rows] = await connection.execute<ActiveDeviceRow[]>(
    `
      SELECT id, is_active
      FROM monitoring_devices
      WHERE code = ?
      LIMIT 1
      FOR UPDATE
    `,
    [deviceCode],
  );

  return rows[0] ?? null;
}

export async function prepareFirmwareChangePackageInMysql({
  adminUserId,
  appBaseUrl,
  firmwareTemplateId,
  requestId,
}: {
  adminUserId: string;
  appBaseUrl: string;
  firmwareTemplateId: string;
  requestId: string;
}): Promise<DevicePackageAdminMutationResult> {
  const pool = getMysqlPool();
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    const request = await findDeviceRequestForUpdate({ connection, requestId });

    if (request.status !== "active") {
      throw new Error(
        "Paket ganti firmware hanya untuk perangkat yang sudah aktif.",
      );
    }

    const device = await findDeviceForRequestForUpdate({
      connection,
      deviceCode: request.deviceCode,
    });

    if (!device || !toBoolean(device.is_active)) {
      throw new Error(
        "Perangkat untuk pengajuan ini tidak aktif. Paket ganti firmware tidak dibuat.",
      );
    }

    const currentTemplate = await findFirmwareTemplateById({
      connection,
      firmwareTemplateId: request.firmwareTemplateId,
    });
    const chosenTemplate = await findFirmwareTemplateById({
      connection,
      firmwareTemplateId: firmwareTemplateId.trim(),
    });

    if (
      !chosenTemplate.isActive ||
      chosenTemplate.templateKey !== currentTemplate.templateKey
    ) {
      throw new Error("Firmware yang dipilih tidak cocok untuk perangkat ini.");
    }

    const hardwareProfile = await findHardwareProfileById({
      connection,
      hardwareProfileId: request.hardwareProfileId,
    });

    // Hanya satu paket ganti firmware yang menunggu dipasang.
    await connection.execute(
      `
        UPDATE monitoring_device_packages
        SET
          package_status = 'revoked',
          revoked_at = COALESCE(revoked_at, ?)
        WHERE request_id = ?
          AND package_purpose = 'firmware_change'
          AND package_status IN ('ready', 'downloaded', 'expired', 'failed')
      `,
      [formatMysqlDateTime(new Date()), requestId],
    );

    const deviceKey = createDeviceKey();
    const deviceKeyHash = hashDeviceKey(deviceKey);
    const firmwarePackage = await createFirmwarePackageBundle({
      appBaseUrl: getDeviceIngestBaseUrl(appBaseUrl),
      deviceKey,
      firmwareTemplate: chosenTemplate,
      hardwareProfile,
      packagePurpose: "firmware_change",
      request: { ...request, firmwareTemplateId: chosenTemplate.id },
    });
    const encryptedPackage = encryptFirmwarePackage(firmwarePackage.zipBuffer);
    const downloadToken = createDownloadToken();
    const downloadExpiresAt = createDownloadExpiresAt(
      firmwarePackage.generatedAt,
    );
    const devicePackage = await insertFirmwarePackage({
      connection,
      deviceId: device.id,
      deviceKeyHash,
      downloadExpiresAt,
      downloadToken,
      encryptedPackage,
      firmwareTemplateId: chosenTemplate.id,
      generatedAt: firmwarePackage.generatedAt,
      hardwareProfileId: request.hardwareProfileId,
      packageChecksumSha256: firmwarePackage.checksumSha256,
      packageFilename: firmwarePackage.filename,
      packagePurpose: "firmware_change",
      packageSizeBytes: firmwarePackage.zipBuffer.length,
      requestId: request.id,
    });

    await insertProvisioningEvent({
      actorUserId: adminUserId,
      connection,
      eventType: "firmware_change_package_created",
      metadata: {
        deviceCode: request.deviceCode,
        firmwareVersion: chosenTemplate.version,
        packageChecksumSha256: devicePackage.packageChecksumSha256,
        packageFilename: devicePackage.packageFilename,
        requestCode: request.requestCode,
      },
      packageId: devicePackage.id,
      requestId,
    });

    const updatedRequest = await findDeviceRequestById({
      connection,
      requestId,
    });
    await connection.commit();

    return {
      downloadExpiresAt: downloadExpiresAt.toISOString(),
      downloadToken,
      package: devicePackage,
      request: updatedRequest,
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

type PendingFirmwareChangeRow = RowDataPacket & {
  package_id: string;
  package_status: string;
  package_device_key_hash: string;
  package_template_id: string;
  template_interval_sec: number | string | null;
  profile_interval_ms: number | string;
  request_id: string;
  request_code: string;
  request_status: string;
  device_id: string;
  device_code: string;
  device_api_key_hash: string | null;
  device_is_active: number | boolean;
  device_interval_sec: number | string;
};

export type ActivateFirmwareChangeResult =
  | {
      ok: true;
      apiKeyHash: string;
      expectedReportIntervalSec: number;
    }
  | { ok: false };

// Dipanggil /api/ingest HANYA bila kunci yang dikirim tidak cocok dengan kunci
// perangkat aktif. Mengembalikan ok bila kunci itu kunci paket ganti firmware
// yang sudah diunduh untuk perangkat yang sama (aturan 2 dan 3 di atas).
export async function activateFirmwareChangeOnFirstPingFromMysql({
  deviceId,
  deviceKey,
  receivedAt = new Date(),
}: {
  deviceId: string;
  deviceKey: string;
  receivedAt?: Date;
}): Promise<ActivateFirmwareChangeResult> {
  const pool = getMysqlPool();
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<PendingFirmwareChangeRow[]>(
      `
        SELECT
          p.id AS package_id,
          p.package_status,
          p.device_key_hash AS package_device_key_hash,
          p.firmware_template_id AS package_template_id,
          ft.expected_report_interval_sec AS template_interval_sec,
          hp.report_interval_ms AS profile_interval_ms,
          r.id AS request_id,
          r.request_code,
          r.status AS request_status,
          d.id AS device_id,
          d.code AS device_code,
          d.api_key_hash AS device_api_key_hash,
          d.is_active AS device_is_active,
          d.expected_report_interval_sec AS device_interval_sec
        FROM monitoring_device_packages p
        JOIN monitoring_devices d ON d.id = p.device_id
        JOIN monitoring_device_requests r ON r.id = p.request_id
        JOIN monitoring_firmware_templates ft ON ft.id = p.firmware_template_id
        JOIN monitoring_hardware_profiles hp ON hp.id = p.hardware_profile_id
        WHERE p.device_id = ?
          AND p.package_purpose = 'firmware_change'
          AND p.package_status IN ('downloaded', 'activated')
        ORDER BY p.generated_at DESC, p.id DESC
        LIMIT 1
        FOR UPDATE
      `,
      [deviceId],
    );
    const row = rows[0];

    if (
      !row ||
      row.request_status !== "active" ||
      !toBoolean(row.device_is_active) ||
      !verifyDeviceKeyHash(deviceKey, row.package_device_key_hash)
    ) {
      await connection.rollback();
      return { ok: false };
    }

    const intervalSec = getExpectedReportIntervalSec({
      firmwareTemplate: {
        expectedReportIntervalSec:
          row.template_interval_sec === null
            ? null
            : Number(row.template_interval_sec),
      },
      hardwareProfile: { reportIntervalMs: Number(row.profile_interval_ms) },
    });

    // Kiriman lain dengan kunci baru sudah mengganti kunci (misalnya dua kiriman
    // datang bersamaan): cukup terima, tanpa mencatat ulang.
    if (row.package_status === "activated") {
      await connection.rollback();
      return row.device_api_key_hash === row.package_device_key_hash
        ? {
            ok: true,
            apiKeyHash: row.package_device_key_hash,
            expectedReportIntervalSec: Number(row.device_interval_sec),
          }
        : { ok: false };
    }

    await connection.execute(
      `
        UPDATE monitoring_devices
        SET api_key_hash = ?, expected_report_interval_sec = ?
        WHERE id = ?
      `,
      [row.package_device_key_hash, intervalSec, row.device_id],
    );
    await connection.execute(
      `
        UPDATE monitoring_device_packages
        SET package_status = 'activated', activated_at = COALESCE(activated_at, ?)
        WHERE id = ?
      `,
      [formatMysqlDateTime(receivedAt), row.package_id],
    );
    // Pengajuan mencatat firmware yang sekarang benar-benar terpasang.
    await connection.execute(
      `
        UPDATE monitoring_device_requests
        SET firmware_template_id = ?
        WHERE id = ?
      `,
      [row.package_template_id, row.request_id],
    );
    await insertProvisioningEvent({
      connection,
      eventType: "firmware_change_activated",
      metadata: {
        deviceCode: row.device_code,
        expectedReportIntervalSec: intervalSec,
        firmwareTemplateId: row.package_template_id,
        previousExpectedReportIntervalSec: Number(row.device_interval_sec),
        requestCode: row.request_code,
      },
      packageId: row.package_id,
      requestId: row.request_id,
    });
    await connection.commit();

    return {
      ok: true,
      apiKeyHash: row.package_device_key_hash,
      expectedReportIntervalSec: intervalSec,
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

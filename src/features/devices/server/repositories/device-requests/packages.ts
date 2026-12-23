import "server-only";

import {
  createDownloadExpiresAt,
  createDownloadToken,
  decryptFirmwarePackage,
  getDevicePackageMaxDownloads,
  hashDownloadToken,
  listFirmwarePackagePaths,
} from "../../firmware-package";
import { getMysqlPool } from "@/lib/database/mysql-connection";
import { findFirmwareTemplateById } from "./catalog";
import { insertProvisioningEvent } from "./events";
import { applyChosenFirmwareTemplate } from "./firmware-choice";
import { createPackageForRequest } from "./package-generation";
import {
  findLatestPackageForRequestForUpdate,
  findPackageById,
  findPackageForUpdateByToken,
  findUsablePackageForRequestForUpdate,
} from "./package-queries";
import { findDeviceRequestById, findDeviceRequestForUpdate } from "./requests";
import { rowToFirmwarePackage } from "./row-mappers";
import { formatMysqlDateTime } from "./shared";
import type {
  DevicePackageAdminMutationResult,
  DownloadDevicePackageResult,
  FirmwarePackageRow,
} from "./types";
import type { PoolConnection } from "mysql2/promise";

type PackageContentColumns =
  "package_auth_tag" | "package_ciphertext" | "package_iv";

function hasPackageContent(
  row: FirmwarePackageRow,
): row is FirmwarePackageRow & Record<PackageContentColumns, Buffer> {
  return [row.package_ciphertext, row.package_iv, row.package_auth_tag].every(
    (part) => Buffer.isBuffer(part) && part.length > 0,
  );
}

// Nama berkas di dalam ZIP untuk isi email. Kosong bila paketnya tidak terbaca,
// supaya emailnya tidak menjanjikan apa pun.
function readPackagePaths(row: FirmwarePackageRow): string[] {
  if (!hasPackageContent(row)) {
    return [];
  }

  try {
    return listFirmwarePackagePaths(
      decryptFirmwarePackage({
        authTag: row.package_auth_tag,
        ciphertext: row.package_ciphertext,
        iv: row.package_iv,
      }),
    );
  } catch {
    return [];
  }
}

export async function recordFirmwarePackageEmailDeliveryInMysql({
  adminUserId,
  delivered,
  delivery,
  errorReason,
  packageId,
  requestId,
}: {
  adminUserId: string;
  delivered: boolean;
  delivery: string;
  errorReason?: string;
  packageId: string;
  requestId: string;
}): Promise<void> {
  const pool = getMysqlPool();
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    if (delivered) {
      await connection.execute(
        `
          UPDATE monitoring_device_requests
          SET status = 'waiting_firmware_download'
          WHERE id = ?
            AND status = 'approved_package_ready'
        `,
        [requestId],
      );
    }

    await insertProvisioningEvent({
      actorUserId: adminUserId,
      connection,
      eventType: delivered
        ? "firmware_package_email_delivered"
        : "firmware_package_email_failed",
      metadata: {
        delivery,
        ...(errorReason ? { errorReason } : {}),
      },
      packageId,
      requestId,
    });

    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function refreshDevicePackageDownloadTokenInMysql({
  adminUserId,
  requestId,
}: {
  adminUserId: string;
  requestId: string;
}): Promise<DevicePackageAdminMutationResult> {
  const pool = getMysqlPool();
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    const request = await findDeviceRequestForUpdate({ connection, requestId });

    if (
      request.status !== "approved_package_ready" &&
      request.status !== "waiting_firmware_download" &&
      request.status !== "waiting_first_valid_ping"
    ) {
      throw new Error(
        "Link firmware hanya bisa dikirim ulang untuk perangkat yang paketnya sudah dibuat dan belum aktif.",
      );
    }

    const packageRow = await findLatestPackageForRequestForUpdate({
      connection,
      requestId,
    });

    if (!packageRow) {
      throw new Error("Paket firmware belum tersedia untuk pengajuan ini.");
    }

    const devicePackage = rowToFirmwarePackage(packageRow);

    if (
      devicePackage.packageStatus === "revoked" ||
      devicePackage.packageStatus === "expired" ||
      devicePackage.packageStatus === "failed" ||
      devicePackage.packageStatus === "activated"
    ) {
      throw new Error(
        "Paket firmware ini tidak bisa dikirim ulang. Buat ulang paket jika masih diperlukan.",
      );
    }

    const downloadToken = createDownloadToken();
    const downloadExpiresAt = createDownloadExpiresAt(new Date());

    await connection.execute(
      `
        UPDATE monitoring_device_packages
        SET
          download_token_hash = ?,
          download_expires_at = ?,
          download_count = 0,
          max_download_count = ?,
          package_status = CASE
            WHEN package_status = 'downloaded' THEN 'downloaded'
            ELSE 'ready'
          END
        WHERE id = ?
      `,
      [
        hashDownloadToken(downloadToken),
        formatMysqlDateTime(downloadExpiresAt),
        getDevicePackageMaxDownloads(),
        devicePackage.id,
      ],
    );

    if (request.status === "approved_package_ready") {
      await connection.execute(
        `
          UPDATE monitoring_device_requests
          SET status = 'waiting_firmware_download'
          WHERE id = ?
        `,
        [requestId],
      );
    }

    await insertProvisioningEvent({
      actorUserId: adminUserId,
      connection,
      eventType: "firmware_package_download_link_refreshed",
      metadata: {
        deviceCode: request.deviceCode,
        requestCode: request.requestCode,
      },
      packageId: devicePackage.id,
      requestId,
    });

    const firmwareTemplate = await findFirmwareTemplateById({
      connection,
      firmwareTemplateId: devicePackage.firmwareTemplateId,
    });
    const updatedPackage = await findPackageById({
      connection,
      packageId: devicePackage.id,
    });
    const updatedRequest = await findDeviceRequestById({
      connection,
      requestId,
    });
    await connection.commit();

    return {
      downloadExpiresAt: downloadExpiresAt.toISOString(),
      downloadToken,
      firmwareVersion: firmwareTemplate.version,
      package: updatedPackage,
      packagePaths: readPackagePaths(packageRow),
      request: updatedRequest,
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function reissueDevicePackageInMysql({
  adminUserId,
  appBaseUrl,
  firmwareTemplateId,
  requestId,
}: {
  adminUserId: string;
  appBaseUrl: string;
  firmwareTemplateId?: string;
  requestId: string;
}): Promise<DevicePackageAdminMutationResult> {
  const pool = getMysqlPool();
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    const request = await findDeviceRequestForUpdate({ connection, requestId });

    if (
      request.status === "pending_admin_review" ||
      request.status === "rejected" ||
      request.status === "revoked"
    ) {
      throw new Error(
        "Paket firmware hanya bisa dibuat ulang setelah pengajuan disetujui.",
      );
    }

    if (request.status === "active") {
      throw new Error(
        "Perangkat yang sudah aktif tidak dibuat ulang otomatis dari sini. Cabut akses dulu jika key perlu diganti.",
      );
    }

    await connection.execute(
      `
        UPDATE monitoring_device_packages
        SET
          package_status = 'revoked',
          revoked_at = COALESCE(revoked_at, ?)
        WHERE request_id = ?
          AND package_status IN ('ready', 'downloaded', 'expired', 'failed')
      `,
      [formatMysqlDateTime(new Date()), requestId],
    );

    const packageResult = await createPackageForRequest({
      appBaseUrl,
      connection,
      request: await applyChosenFirmwareTemplate({
        connection,
        firmwareTemplateId,
        request,
      }),
    });

    await connection.execute(
      `
        UPDATE monitoring_device_requests
        SET
          status = 'approved_package_ready',
          admin_reviewed_by_user_id = ?,
          admin_reviewed_at = COALESCE(admin_reviewed_at, ?)
        WHERE id = ?
      `,
      [adminUserId, formatMysqlDateTime(new Date()), requestId],
    );

    await insertProvisioningEvent({
      actorUserId: adminUserId,
      connection,
      eventType: "firmware_package_reissued",
      metadata: {
        deviceCode: request.deviceCode,
        packageChecksumSha256: packageResult.package.packageChecksumSha256,
        packageFilename: packageResult.package.packageFilename,
        requestCode: request.requestCode,
      },
      packageId: packageResult.package.id,
      requestId,
    });

    const updatedRequest = await findDeviceRequestById({
      connection,
      requestId,
    });
    await connection.commit();

    return {
      ...packageResult,
      request: updatedRequest,
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

// Membuka isi paket, menandainya terunduh, dan mencatatnya. Kunci di dalam paket
// baru diterima server setelah paketnya terunduh, jadi tautan di email dan unduhan
// admin harus lewat jalan yang sama. Pemanggil yang menyimpan transaksinya.
async function deliverPackage({
  actorUserId = null,
  connection,
  packageRow,
  through,
}: {
  actorUserId?: string | null;
  connection: PoolConnection;
  packageRow: FirmwarePackageRow;
  // Hanya unduhan lewat tautan yang mengurangi jatah tautannya.
  through: "admin" | "link";
}): Promise<DownloadDevicePackageResult> {
  const devicePackage = rowToFirmwarePackage(packageRow);

  if (!hasPackageContent(packageRow)) {
    await connection.execute(
      `
        UPDATE monitoring_device_packages
        SET package_status = 'failed'
        WHERE id = ?
          AND package_status <> 'activated'
      `,
      [devicePackage.id],
    );
    await insertProvisioningEvent({
      actorUserId,
      connection,
      eventType: "firmware_package_missing_content",
      packageId: devicePackage.id,
      requestId: devicePackage.requestId,
    });

    return {
      ok: false,
      status: 410,
      message:
        "Paket firmware lama belum memiliki file ZIP. Admin perlu membuat pengajuan baru agar paket firmware bisa diunduh.",
    };
  }

  let zipBuffer: Buffer;

  try {
    zipBuffer = decryptFirmwarePackage({
      authTag: packageRow.package_auth_tag,
      ciphertext: packageRow.package_ciphertext,
      iv: packageRow.package_iv,
    });
  } catch {
    await insertProvisioningEvent({
      actorUserId,
      connection,
      eventType: "firmware_package_decrypt_failed",
      packageId: devicePackage.id,
      requestId: devicePackage.requestId,
    });

    // Kunci paket server ini bukan kunci yang dipakai saat paketnya dibuat,
    // misalnya setelah FTM pindah server. Mencoba lagi tidak akan menolong.
    return {
      ok: false,
      status: 410,
      message:
        through === "admin"
          ? "Paket ini tidak bisa dibuka lagi karena dibuat sebelum FTM pindah server. Pilih Buat ulang paket di menu titik tiga."
          : "Paket ini tidak bisa dibuka lagi. Minta admin FTM membuat paket baru.",
    };
  }

  const linkDownloads = through === "link" ? 1 : 0;
  await connection.execute(
    `
      UPDATE monitoring_device_packages
      SET
        -- Unduh ulang paket yang sudah aktif tidak mengembalikannya ke downloaded.
        package_status = CASE
          WHEN package_status = 'activated' THEN 'activated'
          ELSE 'downloaded'
        END,
        download_count = download_count + ?,
        first_downloaded_at = COALESCE(first_downloaded_at, ?)
      WHERE id = ?
    `,
    [linkDownloads, formatMysqlDateTime(new Date()), devicePackage.id],
  );
  await connection.execute(
    `
      UPDATE monitoring_device_requests
      SET status = 'waiting_first_valid_ping'
      WHERE id = ?
        AND status IN ('approved_package_ready', 'waiting_firmware_download')
    `,
    [devicePackage.requestId],
  );
  await insertProvisioningEvent({
    actorUserId,
    connection,
    eventType: "firmware_package_downloaded",
    metadata: {
      downloadCount: devicePackage.downloadCount + linkDownloads,
      maxDownloadCount: devicePackage.maxDownloadCount,
      ...(through === "admin" ? { through } : {}),
    },
    packageId: devicePackage.id,
    requestId: devicePackage.requestId,
  });

  return {
    ok: true,
    content: zipBuffer,
    contentType: packageRow.content_type || "application/zip",
    filename: devicePackage.packageFilename,
  };
}

// Unduhan dari halaman admin: tanpa token, dengan sesi admin. Tautan yang sudah
// dikirim ke pengaju tetap berlaku.
export async function downloadDevicePackageForAdminFromMysql({
  adminUserId,
  requestId,
}: {
  adminUserId: string;
  requestId: string;
}): Promise<DownloadDevicePackageResult> {
  const connection = await getMysqlPool().getConnection();

  try {
    await connection.beginTransaction();
    const packageRow = await findUsablePackageForRequestForUpdate({
      connection,
      requestId,
    });

    if (!packageRow) {
      await connection.rollback();
      return {
        ok: false,
        status: 404,
        message:
          "Belum ada paket yang bisa diunduh untuk pengajuan ini. Buat ulang paketnya bila masih diperlukan.",
      };
    }

    const result = await deliverPackage({
      actorUserId: adminUserId,
      connection,
      packageRow,
      through: "admin",
    });
    await connection.commit();

    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function downloadDevicePackageByTokenFromMysql(
  downloadToken: string,
): Promise<DownloadDevicePackageResult> {
  const cleanToken = downloadToken.trim();

  if (!cleanToken.startsWith("dpt_")) {
    return {
      ok: false,
      status: 400,
      message: "Tautannya tidak lengkap.",
    };
  }

  const pool = getMysqlPool();
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const packageRow = await findPackageForUpdateByToken({
      connection,
      downloadToken: cleanToken,
    });

    if (!packageRow) {
      await connection.rollback();
      return {
        ok: false,
        status: 404,
        message: "Paketnya sudah tidak ada.",
      };
    }

    const devicePackage = rowToFirmwarePackage(packageRow);
    const now = Date.now();
    const expiresAt = new Date(devicePackage.downloadExpiresAt).getTime();

    if (
      devicePackage.packageStatus === "revoked" ||
      devicePackage.packageStatus === "expired"
    ) {
      await connection.rollback();
      return {
        ok: false,
        status: 410,
        message: "Tautannya sudah tidak berlaku.",
      };
    }

    if (!Number.isFinite(expiresAt) || expiresAt < now) {
      // Hanya paket yang belum pernah diunduh yang mati bersama tautannya. Paket
      // yang sudah diunduh mungkin sudah dipasang teknisi dan menunggu kiriman
      // pertama; bila ikut dimatikan, alatnya ditolak sampai diprogram ulang.
      await connection.execute(
        `
          UPDATE monitoring_device_packages
          SET package_status = 'expired'
          WHERE id = ?
            AND package_status = 'ready'
        `,
        [devicePackage.id],
      );
      await insertProvisioningEvent({
        connection,
        eventType: "firmware_package_download_expired",
        packageId: devicePackage.id,
        requestId: devicePackage.requestId,
      });
      await connection.commit();

      return {
        ok: false,
        status: 410,
        message: "Masa berlaku tautannya sudah habis.",
      };
    }

    if (devicePackage.downloadCount >= devicePackage.maxDownloadCount) {
      await connection.rollback();
      return {
        ok: false,
        status: 429,
        message: "Tautannya sudah dipakai sebanyak yang diizinkan.",
      };
    }

    const result = await deliverPackage({
      connection,
      packageRow,
      through: "link",
    });
    await connection.commit();

    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

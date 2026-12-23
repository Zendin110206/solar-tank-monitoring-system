import "server-only";

import { randomBytes } from "node:crypto";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";

import {
  CHECK_IN_INTERVAL_SEC,
  FIRMWARE_CHUNK_MAX_BYTES,
  FIRMWARE_CHUNK_OFFER_BYTES,
  FIRMWARE_UPDATE_MAX_ATTEMPTS,
  FIRMWARE_UPDATE_RETRY_STEP_SEC,
  FIRST_RELEASE_WITH_STORED_IDENTITY,
  STANDARD_FLASH_LAYOUT,
  compareFirmwareReleases,
  findFlashLayouts,
  findTargetStamps,
  imageContainsDeviceKey,
  formatCheckInReply,
  isValidFirmwareRelease,
  sameRemoteSettings,
  validateRemoteSettings,
  type CheckInReport,
  type CheckInReply,
  type RemoteMaintenanceOverview,
  type RemoteSettings,
} from "../../domain/remote-maintenance";
export type {
  RemoteMaintenanceDeviceStatus,
  RemoteMaintenanceOverview,
} from "../../domain/remote-maintenance";
import { verifyDeviceKeyHash } from "../device-key";
import {
  FirmwareImageError,
  deleteFirmwareImage,
  getFirmwareImageMaxBytes,
  getFirmwareSigningPublicKey,
  looksLikeEsp8266Image,
  readFirmwareImage,
  sha256Hex,
  storeFirmwareImage,
  verifyFirmwareImageSignature,
} from "../firmware-image-store";
import { insertProvisioningEvent } from "./device-requests/events";
import { parseMysqlDateTimeAsUtc } from "./device-requests/row-mappers";
import { formatMysqlDateTime } from "./device-requests/shared";
import { getMysqlPool } from "@/lib/database/mysql-connection";
import { toBoolean } from "@/lib/database/row-values";

/*
  Pemeliharaan perangkat jarak jauh: check-in, setelan, dan pembaruan program.

  Aturan utama (pelajaran tinjauan FW-02):
  1. Sebuah state hanya disimpan setelah hal yang diklaimnya benar:
     - setelan "applied" dan interval status baru hanya saat check-in
       melaporkan config_id itu DAN setelan yang berjalan sama persis;
     - pembaruan "success" hanya saat check-in melaporkan versi target.
  2. State akhir (applied, rejected, replaced, success, failed, cancelled)
     tidak pernah berubah lagi. Laporan ulang, terlambat, atau dobel tidak
     mengubah apa pun.
  3. Setiap perubahan per perangkat dikunci lewat baris perangkatnya
     (SELECT ... FOR UPDATE), jadi check-in bersamaan dan aksi admin bergiliran.
  4. Setiap penolakan (400/401/403/404/409/413/416/500) terjadi sebelum ada
     yang ditulis, atau transaksinya dibatalkan.
*/

export class RemoteMaintenanceError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "RemoteMaintenanceError";
  }
}

// true bila versi ini menyimpan identitas alat di LittleFS (>= 2.2.0).
function releaseStoresIdentity(release: string | null): boolean {
  return (
    release !== null &&
    isValidFirmwareRelease(release) &&
    compareFirmwareReleases(release, FIRST_RELEASE_WITH_STORED_IDENTITY) >= 0
  );
}

function createId(prefix: string): string {
  return `${prefix}_${randomBytes(18).toString("base64url")}`;
}

function now(): string {
  return formatMysqlDateTime(new Date());
}

/* ---------------- Autentikasi perangkat ---------------- */

type DeviceRow = RowDataPacket & {
  id: string;
  code: string;
  api_key_hash: string | null;
  is_active: number | boolean;
  expected_report_interval_sec: number;
};

type AuthenticatedDevice = { id: string; code: string; apiKeyHash: string };

// Hanya kunci perangkat itu sendiri yang diterima: tanpa kunci global, tanpa
// pembuatan perangkat otomatis, dan tanpa kunci paket ganti firmware yang belum
// aktif. Perangkat tak dikenal dan kunci salah sama-sama 401.
async function authenticateDevice(
  connection: PoolConnection,
  deviceCode: string,
  deviceKey: string,
  { lock }: { lock: boolean },
): Promise<AuthenticatedDevice & { expectedReportIntervalSec: number }> {
  const select = `
    SELECT id, code, api_key_hash, is_active, expected_report_interval_sec
    FROM monitoring_devices
  `;
  const [rows] = await connection.execute<DeviceRow[]>(
    `${select} WHERE code = ? LIMIT 1`,
    [deviceCode],
  );
  let device = rows[0];
  if (
    !device ||
    !device.api_key_hash ||
    !verifyDeviceKeyHash(deviceKey, device.api_key_hash)
  ) {
    throw new RemoteMaintenanceError("Device key tidak valid.", 401);
  }
  // Baris perangkat baru dikunci SETELAH kuncinya terbukti, jadi permintaan
  // tanpa kunci yang benar tidak bisa menahan baris itu. Kunci perangkat
  // diperiksa ulang karena bisa berganti di antara dua langkah ini (FW-02).
  if (lock) {
    const [locked] = await connection.execute<DeviceRow[]>(
      `${select} WHERE id = ? FOR UPDATE`,
      [device.id],
    );
    device = locked[0];
    if (
      !device ||
      !device.api_key_hash ||
      !verifyDeviceKeyHash(deviceKey, device.api_key_hash)
    ) {
      throw new RemoteMaintenanceError("Device key tidak valid.", 401);
    }
  }
  if (!toBoolean(device.is_active)) {
    throw new RemoteMaintenanceError("Device tidak aktif.", 403);
  }
  return {
    id: device.id,
    code: device.code,
    apiKeyHash: device.api_key_hash,
    expectedReportIntervalSec: Number(device.expected_report_interval_sec),
  };
}

type RequestRow = RowDataPacket & {
  request_id: string;
  request_code: string;
  device_code: string;
  hardware_profile_code: string;
};

async function findActiveRequestForDevice(
  connection: PoolConnection,
  deviceCode: string,
): Promise<RequestRow | null> {
  const [rows] = await connection.execute<RequestRow[]>(
    `
      SELECT r.id AS request_id, r.request_code, r.device_code,
             hp.code AS hardware_profile_code
      FROM monitoring_device_requests r
      JOIN monitoring_hardware_profiles hp ON hp.id = r.hardware_profile_id
      WHERE r.device_code = ? AND r.status = 'active'
      ORDER BY r.created_at DESC
      LIMIT 1
    `,
    [deviceCode],
  );
  return rows[0] ?? null;
}

async function withTransaction<T>(
  work: (connection: PoolConnection) => Promise<T>,
): Promise<T> {
  const connection = await getMysqlPool().getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

/* ---------------- Setelan jarak jauh: aksi admin ---------------- */

type DeviceForRequestRow = RowDataPacket & {
  request_id: string;
  device_id: string;
  device_code: string;
  device_is_active: number | boolean;
  hardware_profile_code: string;
};

async function lockDeviceOfRequest(
  connection: PoolConnection,
  requestId: string,
): Promise<DeviceForRequestRow> {
  const [rows] = await connection.execute<DeviceForRequestRow[]>(
    `
      SELECT r.id AS request_id, d.id AS device_id, d.code AS device_code,
             d.is_active AS device_is_active, hp.code AS hardware_profile_code
      FROM monitoring_device_requests r
      JOIN monitoring_devices d ON d.code = r.device_code
      JOIN monitoring_hardware_profiles hp ON hp.id = r.hardware_profile_id
      WHERE r.id = ? AND r.status = 'active'
      LIMIT 1
      FOR UPDATE OF d
    `,
    [requestId],
  );
  const row = rows[0];
  if (!row || !toBoolean(row.device_is_active)) {
    throw new RemoteMaintenanceError(
      "Pemeliharaan jarak jauh hanya untuk perangkat yang sudah aktif.",
      409,
    );
  }
  return row;
}

export async function saveRemoteConfigChangeInMysql({
  adminUserId,
  requestId,
  settings,
}: {
  adminUserId: string;
  requestId: string;
  settings: RemoteSettings;
}): Promise<{ id: string }> {
  const validation = validateRemoteSettings(settings);
  if (!validation.ok) throw new RemoteMaintenanceError(validation.error, 400);

  return withTransaction(async (connection) => {
    const device = await lockDeviceOfRequest(connection, requestId);
    const timestamp = now();
    const id = createId("cfg");

    // Setelan pending lama diganti; setelan yang sudah applied/rejected tetap.
    await connection.execute(
      `
        UPDATE monitoring_device_config_changes
        SET status = 'replaced', resolved_at = ?
        WHERE device_id = ? AND status = 'pending'
      `,
      [timestamp, device.device_id],
    );
    await connection.execute(
      `
        INSERT INTO monitoring_device_config_changes (
          id, device_id, sample_interval_sec, heartbeat_interval_sec,
          change_percent_tenths, status, created_by_user_id, created_at
        ) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)
      `,
      [
        id,
        device.device_id,
        validation.settings.sampleIntervalSec,
        validation.settings.heartbeatIntervalSec,
        validation.settings.changePercentTenths,
        adminUserId,
        timestamp,
      ],
    );
    await insertProvisioningEvent({
      actorUserId: adminUserId,
      connection,
      eventType: "remote_config_saved",
      metadata: { configId: id, deviceCode: device.device_code, ...settings },
      requestId,
    });
    return { id };
  });
}

/* ---------------- Check-in perangkat ---------------- */

type ConfigRow = RowDataPacket & {
  id: string;
  sample_interval_sec: number;
  heartbeat_interval_sec: number;
  change_percent_tenths: number;
};

type ActiveUpdateRow = RowDataPacket & {
  id: string;
  status: "pending" | "in_progress";
  target_release: string;
  attempt_count: number;
  max_attempts: number;
  retry_after: Date | string | null;
  last_offered_at: Date | string | null;
  last_failure_at: Date | string | null;
  image_size: number;
  image_sha256: string;
  image_profile: string;
};

async function findPendingConfig(
  connection: PoolConnection,
  deviceId: string,
): Promise<ConfigRow | null> {
  const [rows] = await connection.execute<ConfigRow[]>(
    `
      SELECT id, sample_interval_sec, heartbeat_interval_sec, change_percent_tenths
      FROM monitoring_device_config_changes
      WHERE device_id = ? AND status = 'pending'
      LIMIT 1
      FOR UPDATE
    `,
    [deviceId],
  );
  return rows[0] ?? null;
}

async function findActiveUpdate(
  connection: PoolConnection,
  deviceId: string,
): Promise<ActiveUpdateRow | null> {
  const [rows] = await connection.execute<ActiveUpdateRow[]>(
    `
      SELECT u.id, u.status, u.target_release, u.attempt_count, u.max_attempts,
             u.retry_after, u.last_offered_at, u.last_failure_at,
             i.size_bytes AS image_size, i.sha256 AS image_sha256,
             i.hardware_profile_code AS image_profile
      FROM monitoring_device_firmware_updates u
      JOIN monitoring_firmware_images i ON i.id = u.image_id
      WHERE u.device_id = ? AND u.status IN ('pending', 'in_progress')
      LIMIT 1
      FOR UPDATE
    `,
    [deviceId],
  );
  return rows[0] ?? null;
}

function configSettings(row: ConfigRow): RemoteSettings {
  return {
    sampleIntervalSec: Number(row.sample_interval_sec),
    heartbeatIntervalSec: Number(row.heartbeat_interval_sec),
    changePercentTenths: Number(row.change_percent_tenths),
  };
}

async function applyConfigResults(
  connection: PoolConnection,
  device: AuthenticatedDevice,
  report: CheckInReport,
  requestId: string | null,
  timestamp: string,
) {
  const pending = await findPendingConfig(connection, device.id);
  if (!pending) return;

  if (report.rejectedConfig?.id === pending.id) {
    await connection.execute(
      `
        UPDATE monitoring_device_config_changes
        SET status = 'rejected', device_reason = ?, resolved_at = ?
        WHERE id = ? AND status = 'pending'
      `,
      [report.rejectedConfig.reason, timestamp, pending.id],
    );
    await insertProvisioningEvent({
      connection,
      eventType: "remote_config_rejected",
      metadata: {
        configId: pending.id,
        deviceCode: device.code,
        reason: report.rejectedConfig.reason,
      },
      requestId,
    });
    return;
  }

  // Bukti "terpasang": perangkat melapor config_id ini DAN setelan yang benar-
  // benar berjalan sama persis (termasuk ambang liter tetap = 0 = otomatis).
  const requested = configSettings(pending);
  if (
    report.appliedConfigId !== pending.id ||
    !sameRemoteSettings(report.settings, requested) ||
    report.changeThresholdLiter !== 0
  ) {
    return;
  }

  await connection.execute(
    `
      UPDATE monitoring_device_config_changes
      SET status = 'applied', resolved_at = ?
      WHERE id = ? AND status = 'pending'
    `,
    [timestamp, pending.id],
  );
  // Baru sekarang interval status online/offline ikut tanda hidup yang baru.
  await connection.execute(
    "UPDATE monitoring_devices SET expected_report_interval_sec = ? WHERE id = ?",
    [requested.heartbeatIntervalSec, device.id],
  );
  await insertProvisioningEvent({
    connection,
    eventType: "remote_config_applied",
    metadata: { configId: pending.id, deviceCode: device.code, ...requested },
    requestId,
  });
}

async function applyUpdateResults(
  connection: PoolConnection,
  device: AuthenticatedDevice,
  report: CheckInReport,
  requestId: string | null,
  timestamp: string,
  receivedAt: Date,
) {
  const active = await findActiveUpdate(connection, device.id);
  if (!active) return;

  const finish = async (
    status: "success" | "failed",
    lastError: string | null,
    eventType: string,
  ) => {
    await connection.execute(
      `
        UPDATE monitoring_device_firmware_updates
        SET status = ?, last_error = COALESCE(?, last_error), finished_at = ?
        WHERE id = ? AND status IN ('pending', 'in_progress')
      `,
      [status, lastError, timestamp, active.id],
    );
    await insertProvisioningEvent({
      connection,
      eventType,
      metadata: {
        deviceCode: device.code,
        reason: lastError,
        release: report.release,
        targetRelease: active.target_release,
        updateId: active.id,
      },
      requestId,
    });
  };

  // Bukti "berhasil": perangkat sendiri melapor sedang menjalankan versi target.
  if (report.release === active.target_release) {
    await finish("success", null, "firmware_update_succeeded");
    return;
  }

  // Perangkat sudah memasang update ini tetapi versinya bukan versi target:
  // berhenti di sini supaya tidak ada pemasangan berulang tanpa akhir.
  if (report.installedUpdateId === active.id) {
    await finish("failed", "release_mismatch", "firmware_update_failed");
    return;
  }

  if (report.failedUpdate?.id !== active.id) return;

  // Satu laporan gagal dihitung paling banyak sekali per percobaan. Laporan
  // yang sama bisa terkirim ulang (jawaban check-in sebelumnya tidak sampai ke
  // perangkat). Saat masih "pending", laporan hanya dihitung bila pembaruan
  // sudah DITAWARKAN lagi sejak kegagalan terakhir; tanpa tawaran baru, itu
  // laporan lama. Saat "in_progress", percobaan itu baru dimulai sejak
  // kegagalan terakhir (gagal selalu mengembalikan ke "pending").
  if (active.status === "pending") {
    const offeredAt = parseMysqlDateTimeAsUtc(active.last_offered_at);
    const failedAt = parseMysqlDateTimeAsUtc(active.last_failure_at);
    if (
      offeredAt === null ||
      (failedAt !== null && Date.parse(offeredAt) <= Date.parse(failedAt))
    ) {
      return;
    }
  }

  // Kegagalan sebelum unduhan dimulai juga dihitung satu percobaan.
  const attempts =
    active.status === "pending"
      ? Number(active.attempt_count) + 1
      : Number(active.attempt_count);
  if (attempts >= Number(active.max_attempts)) {
    await connection.execute(
      "UPDATE monitoring_device_firmware_updates SET attempt_count = ?, last_failure_at = ? WHERE id = ?",
      [attempts, timestamp, active.id],
    );
    await finish(
      "failed",
      report.failedUpdate.reason,
      "firmware_update_failed",
    );
    return;
  }

  const nextRetryAt = formatMysqlDateTime(
    new Date(
      receivedAt.getTime() + attempts * FIRMWARE_UPDATE_RETRY_STEP_SEC * 1000,
    ),
  );
  await connection.execute(
    `
      UPDATE monitoring_device_firmware_updates
      SET status = 'pending', attempt_count = ?, last_error = ?, retry_after = ?,
          last_failure_at = ?
      WHERE id = ? AND status IN ('pending', 'in_progress')
    `,
    [attempts, report.failedUpdate.reason, nextRetryAt, timestamp, active.id],
  );
  await insertProvisioningEvent({
    connection,
    eventType: "firmware_update_attempt_failed",
    metadata: {
      attempts,
      deviceCode: device.code,
      reason: report.failedUpdate.reason,
      updateId: active.id,
    },
    requestId,
  });
}

async function recordReportedState(
  connection: PoolConnection,
  device: AuthenticatedDevice,
  report: CheckInReport,
  timestamp: string,
) {
  await connection.execute(
    `
      INSERT INTO monitoring_device_maintenance_state (
        device_id, firmware_release, hardware_profile_code, remote_ota_enabled,
        sample_interval_sec, heartbeat_interval_sec, change_percent_tenths,
        change_threshold_liter, applied_config_id, first_check_in_at, last_check_in_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        firmware_release = VALUES(firmware_release),
        hardware_profile_code = VALUES(hardware_profile_code),
        remote_ota_enabled = VALUES(remote_ota_enabled),
        sample_interval_sec = VALUES(sample_interval_sec),
        heartbeat_interval_sec = VALUES(heartbeat_interval_sec),
        change_percent_tenths = VALUES(change_percent_tenths),
        change_threshold_liter = VALUES(change_threshold_liter),
        applied_config_id = VALUES(applied_config_id),
        last_check_in_at = VALUES(last_check_in_at)
    `,
    [
      device.id,
      report.release,
      report.hardwareProfileCode,
      report.remoteOtaEnabled,
      report.settings.sampleIntervalSec,
      report.settings.heartbeatIntervalSec,
      report.settings.changePercentTenths,
      report.changeThresholdLiter,
      report.appliedConfigId,
      timestamp,
      timestamp,
    ],
  );
}

async function buildReply(
  connection: PoolConnection,
  device: AuthenticatedDevice,
  report: CheckInReport,
  timestamp: string,
  receivedAt: Date,
): Promise<CheckInReply> {
  const reply: CheckInReply = {
    checkInIntervalSec: CHECK_IN_INTERVAL_SEC,
    config: null,
    update: null,
  };

  const pending = await findPendingConfig(connection, device.id);
  if (pending) {
    reply.config = { id: pending.id, ...configSettings(pending) };
    await connection.execute(
      `
        UPDATE monitoring_device_config_changes
        SET delivered_at = COALESCE(delivered_at, ?), delivery_count = delivery_count + 1
        WHERE id = ?
      `,
      [timestamp, pending.id],
    );
  }

  const active = await findActiveUpdate(connection, device.id);
  const retryAfter = active
    ? parseMysqlDateTimeAsUtc(active.retry_after)
    : null;
  const waiting =
    active?.status === "pending" &&
    ((retryAfter !== null && Date.parse(retryAfter) > receivedAt.getTime()) ||
      Number(active.attempt_count) >= Number(active.max_attempts));
  if (
    active &&
    !waiting &&
    report.remoteOtaEnabled &&
    report.hardwareProfileCode === active.image_profile &&
    // Alat di bawah 2.2.0 belum menyimpan identitasnya (misalnya dipasang
    // ulang lewat USB dengan paket lama setelah target dibuat): jangan
    // ditawari image pembaruan yang tanpa identitas.
    releaseStoresIdentity(report.release) &&
    serverOtaReady()
  ) {
    await connection.execute(
      "UPDATE monitoring_device_firmware_updates SET last_offered_at = ? WHERE id = ?",
      [timestamp, active.id],
    );
    reply.update = {
      id: active.id,
      release: active.target_release,
      sizeBytes: Number(active.image_size),
      sha256: active.image_sha256,
      hardwareProfileCode: active.image_profile,
      deviceCode: device.code,
      chunkBytes: FIRMWARE_CHUNK_OFFER_BYTES,
      flashLayout: STANDARD_FLASH_LAYOUT,
    };
  }

  return reply;
}

export async function processDeviceCheckInInMysql({
  deviceCode,
  deviceKey,
  report,
  receivedAt = new Date(),
}: {
  deviceCode: string;
  deviceKey: string;
  report: CheckInReport;
  receivedAt?: Date;
}): Promise<string> {
  return withTransaction(async (connection) => {
    const device = await authenticateDevice(connection, deviceCode, deviceKey, {
      lock: true,
    });
    const request = await findActiveRequestForDevice(connection, device.code);
    const requestId = request?.request_id ?? null;
    const timestamp = formatMysqlDateTime(receivedAt);

    await applyConfigResults(connection, device, report, requestId, timestamp);
    await applyUpdateResults(
      connection,
      device,
      report,
      requestId,
      timestamp,
      receivedAt,
    );
    await recordReportedState(connection, device, report, timestamp);
    const reply = await buildReply(
      connection,
      device,
      report,
      timestamp,
      receivedAt,
    );
    return formatCheckInReply(reply);
  });
}

/* ---------------- Potongan image untuk perangkat ---------------- */

type ChunkUpdateRow = RowDataPacket & {
  id: string;
  status: string;
  attempt_count: number;
  max_attempts: number;
  retry_after: Date | string | null;
  storage_name: string;
  image_profile: string;
  reported_profile: string | null;
  reported_remote_ota: number | boolean | null;
  reported_release: string | null;
  size_bytes: number;
  sha256: string;
};

export async function readFirmwareChunkFromMysql({
  deviceCode,
  deviceKey,
  updateId,
  offset,
  length,
  receivedAt = new Date(),
}: {
  deviceCode: string;
  deviceKey: string;
  updateId: string;
  offset: number;
  length: number;
  receivedAt?: Date;
}): Promise<{ bytes: Buffer; sizeBytes: number }> {
  if (
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    !Number.isInteger(length) ||
    length < 1 ||
    length > FIRMWARE_CHUNK_MAX_BYTES
  ) {
    throw new RemoteMaintenanceError("Potongan image tidak valid.", 400);
  }

  return withTransaction(async (connection) => {
    const device = await authenticateDevice(connection, deviceCode, deviceKey, {
      lock: true,
    });
    // Hanya update milik perangkat ini; id perangkat lain sama dengan tidak ada.
    const [rows] = await connection.execute<ChunkUpdateRow[]>(
      `
        SELECT u.id, u.status, u.attempt_count, u.max_attempts, u.retry_after,
               i.storage_name, i.size_bytes, i.sha256,
               i.hardware_profile_code AS image_profile,
               s.hardware_profile_code AS reported_profile,
               s.remote_ota_enabled AS reported_remote_ota,
               s.firmware_release AS reported_release
        FROM monitoring_device_firmware_updates u
        JOIN monitoring_firmware_images i ON i.id = u.image_id
        LEFT JOIN monitoring_device_maintenance_state s ON s.device_id = u.device_id
        WHERE u.id = ? AND u.device_id = ?
        LIMIT 1
        FOR UPDATE
      `,
      [updateId, device.id],
    );
    const update = rows[0];
    if (!update) {
      throw new RemoteMaintenanceError("Pembaruan tidak ditemukan.", 404);
    }
    const sizeBytes = Number(update.size_bytes);
    if (offset + length > sizeBytes) {
      throw new RemoteMaintenanceError("Potongan di luar ukuran image.", 416);
    }
    const retryAfter = parseMysqlDateTimeAsUtc(update.retry_after);
    // Syarat yang sama dengan tawaran di check-in.
    const offerConditions =
      serverOtaReady() &&
      toBoolean(update.reported_remote_ota ?? false) &&
      update.reported_profile === update.image_profile &&
      releaseStoresIdentity(update.reported_release);
    // Percobaan baru hanya dari "pending" (masih ada jatah, masa tunggu lewat).
    // Offset 0 saat "in_progress" = mengulang percobaan yang sama (jawaban
    // sebelumnya tidak sampai), jadi tidak menambah hitungan percobaan.
    const newAttemptAllowed =
      update.status === "pending" &&
      Number(update.attempt_count) < Number(update.max_attempts) &&
      !(retryAfter !== null && Date.parse(retryAfter) > receivedAt.getTime());
    const allowed =
      offset === 0
        ? offerConditions &&
          (newAttemptAllowed || update.status === "in_progress")
        : update.status === "in_progress";
    if (!allowed) {
      throw new RemoteMaintenanceError("Pembaruan tidak sedang berjalan.", 409);
    }

    // Isi dibaca dan diperiksa sebelum state diubah: penyimpanan yang gagal
    // atau rusak tidak membuat pembaruan terlihat "berjalan".
    const image = await readFirmwareImage(update.storage_name);
    if (image.length !== sizeBytes || sha256Hex(image) !== update.sha256) {
      throw new FirmwareImageError(
        "Berkas image tidak cocok dengan catatannya.",
      );
    }
    const timestamp = formatMysqlDateTime(receivedAt);

    if (offset === 0 && update.status === "pending") {
      const attempt = Number(update.attempt_count) + 1;
      await connection.execute(
        `
          UPDATE monitoring_device_firmware_updates
          SET status = 'in_progress', attempt_count = ?, retry_after = NULL,
              started_at = COALESCE(started_at, ?), last_progress_at = ?
          WHERE id = ?
        `,
        [attempt, timestamp, timestamp, update.id],
      );
      const request = await findActiveRequestForDevice(connection, device.code);
      await insertProvisioningEvent({
        connection,
        eventType: "firmware_update_started",
        metadata: { attempt, deviceCode: device.code, updateId: update.id },
        requestId: request?.request_id ?? null,
      });
    } else {
      await connection.execute(
        "UPDATE monitoring_device_firmware_updates SET last_progress_at = ? WHERE id = ?",
        [timestamp, update.id],
      );
    }

    return {
      bytes: Buffer.from(image.subarray(offset, offset + length)),
      sizeBytes,
    };
  });
}

/* ---------------- Pendaftaran image dan target pembaruan (admin) ---------------- */

type MaintenanceStateRow = RowDataPacket & {
  firmware_release: string;
  remote_ota_enabled: number | boolean;
};

export async function registerFirmwareImageInMysql({
  adminUserId,
  requestId,
  image,
  release,
  expectedSha256,
}: {
  adminUserId: string;
  requestId: string;
  image: Buffer;
  release: string;
  expectedSha256: string;
}): Promise<{ imageId: string; updateId: string }> {
  // Semua pemeriksaan isi dulu, sebelum ada berkas atau baris yang ditulis.
  const publicKey = getFirmwareSigningPublicKey();
  if (!publicKey) {
    throw new RemoteMaintenanceError(
      "Pembaruan program jarak jauh belum aktif: kunci publik tanda tangan belum diatur di server.",
      409,
    );
  }
  if (!isValidFirmwareRelease(release)) {
    throw new RemoteMaintenanceError(
      "Versi harus berbentuk angka.angka.angka, misalnya 2.2.1.",
      400,
    );
  }
  // Versi target juga wajib menyimpan identitas: image berlabel di bawah
  // 2.2.0 akan membuat alat ditolak untuk pembaruan berikutnya.
  if (!releaseStoresIdentity(release)) {
    throw new RemoteMaintenanceError(
      `Versi image pembaruan minimal ${FIRST_RELEASE_WITH_STORED_IDENTITY}.`,
      400,
    );
  }
  if (image.length === 0 || image.length > getFirmwareImageMaxBytes()) {
    throw new RemoteMaintenanceError("Ukuran image di luar batas.", 413);
  }
  if (!looksLikeEsp8266Image(image)) {
    throw new RemoteMaintenanceError("Berkas bukan program ESP8266.", 400);
  }
  const sha256 = sha256Hex(image);
  if (sha256 !== expectedSha256.trim().toLowerCase()) {
    throw new RemoteMaintenanceError(
      "SHA-256 berkas tidak sama dengan yang diisi. Berkas mungkin rusak saat diunggah.",
      400,
    );
  }
  if (!verifyFirmwareImageSignature(image, publicKey)) {
    throw new RemoteMaintenanceError(
      "Tanda tangan program tidak cocok dengan kunci publik server.",
      400,
    );
  }
  const stamps = findTargetStamps(image);
  if (stamps.length !== 1) {
    throw new RemoteMaintenanceError(
      "Program tidak memuat tepat satu cap target perangkat.",
      400,
    );
  }
  const [stamp] = stamps;
  // Image pembaruan wajib dikompilasi TANPA identitas (Wi-Fi, ID, kunci,
  // alamat server), supaya alat tetap memakai identitas tersimpannya. Server
  // memeriksa penanda jenisnya dan pola kunci perangkat; nama/sandi Wi-Fi tidak
  // bisa dikenali server (dijaga kompilasi firmware dan skripnya).
  if (stamp.kind !== "update") {
    throw new RemoteMaintenanceError(
      "Program ini bukan image pembaruan. Buat dengan scripts/firmware-update-image.mjs (tanpa Wi-Fi, ID, kunci, dan alamat server).",
      400,
    );
  }
  if (imageContainsDeviceKey(image)) {
    throw new RemoteMaintenanceError(
      "Program ini memuat kunci perangkat. Image pembaruan harus dikompilasi tanpa identitas.",
      400,
    );
  }
  if (stamp.release !== release) {
    throw new RemoteMaintenanceError(
      "Versi di dalam program tidak sama dengan versi yang diisi.",
      400,
    );
  }
  // Tata letak flash yang berbeda membuat alat kehilangan Wi-Fi dan kuncinya
  // setelah dipasang, jadi image seperti itu tidak pernah didaftarkan.
  const layouts = findFlashLayouts(image);
  if (layouts.length === 0) {
    throw new RemoteMaintenanceError(
      "Program ini tidak memuat tanda tata letak flash. Buat ulang image pembaruan dari paket firmware versi 2.3.0 atau lebih baru.",
      400,
    );
  }
  if (layouts.some((layout) => layout !== STANDARD_FLASH_LAYOUT)) {
    throw new RemoteMaintenanceError(
      "Program ini dibuat dengan Flash Size lain. Buat ulang dengan Flash Size 4MB (FS:2MB OTA:~1019KB); dengan ukuran lain, alat kehilangan Wi-Fi dan kuncinya.",
      400,
    );
  }

  // Pemeriksaan target terhadap database (dibaca tanpa kunci; diulang di transaksi).
  const pool = getMysqlPool();
  const readConnection = await pool.getConnection();
  try {
    await readConnection.beginTransaction();
    await checkImageTarget(readConnection, requestId, stamp, release);
  } finally {
    await readConnection.rollback();
    readConnection.release();
  }

  const storageName = await storeFirmwareImage(image);
  try {
    return await withTransaction(async (connection) => {
      const { device, state } = await checkImageTarget(
        connection,
        requestId,
        stamp,
        release,
      );
      const timestamp = now();
      const imageId = createId("img");
      const updateId = createId("upd");

      await connection.execute(
        `
          INSERT INTO monitoring_firmware_images (
            id, device_id, firmware_release, hardware_profile_code, size_bytes,
            sha256, storage_name, uploaded_by_user_id, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        [
          imageId,
          device.device_id,
          release,
          device.hardware_profile_code,
          image.length,
          sha256,
          storageName,
          adminUserId,
          timestamp,
        ],
      );
      // Target lama yang belum selesai dibatalkan; yang sudah selesai tetap.
      await connection.execute(
        `
          UPDATE monitoring_device_firmware_updates
          SET status = 'cancelled', last_error = 'replaced', finished_at = ?
          WHERE device_id = ? AND status IN ('pending', 'in_progress')
        `,
        [timestamp, device.device_id],
      );
      await connection.execute(
        `
          INSERT INTO monitoring_device_firmware_updates (
            id, device_id, image_id, status, from_release, target_release,
            max_attempts, created_by_user_id, created_at
          ) VALUES (?, ?, ?, 'pending', ?, ?, ?, ?, ?)
        `,
        [
          updateId,
          device.device_id,
          imageId,
          state.firmware_release,
          release,
          FIRMWARE_UPDATE_MAX_ATTEMPTS,
          adminUserId,
          timestamp,
        ],
      );
      await insertProvisioningEvent({
        actorUserId: adminUserId,
        connection,
        eventType: "firmware_update_created",
        metadata: {
          deviceCode: device.device_code,
          fromRelease: state.firmware_release,
          imageId,
          sha256,
          sizeBytes: image.length,
          targetRelease: release,
          updateId,
        },
        requestId,
      });
      return { imageId, updateId };
    });
  } catch (error) {
    // Galat aslinya yang dilaporkan, walau penghapusan berkas ikut gagal.
    await deleteFirmwareImage(storageName).catch(() => undefined);
    throw error;
  }
}

async function checkImageTarget(
  connection: PoolConnection,
  requestId: string,
  stamp: { deviceCode: string; hardwareProfileCode: string },
  release: string,
) {
  const device = await lockDeviceOfRequest(connection, requestId);
  if (
    stamp.deviceCode !== device.device_code ||
    stamp.hardwareProfileCode !== device.hardware_profile_code
  ) {
    throw new RemoteMaintenanceError(
      "Program ini dibuat untuk perangkat atau hardware lain.",
      400,
    );
  }
  const [rows] = await connection.execute<MaintenanceStateRow[]>(
    `
      SELECT firmware_release, remote_ota_enabled
      FROM monitoring_device_maintenance_state
      WHERE device_id = ?
    `,
    [device.device_id],
  );
  const state = rows[0];
  if (!state || !toBoolean(state.remote_ota_enabled)) {
    throw new RemoteMaintenanceError(
      "Perangkat belum melapor bahwa firmware-nya bisa menerima pembaruan jarak jauh.",
      409,
    );
  }
  if (state.firmware_release === release) {
    throw new RemoteMaintenanceError(
      "Perangkat sudah menjalankan versi ini.",
      409,
    );
  }
  // Alat lama belum menyimpan identitasnya: image pembaruan (tanpa identitas)
  // akan membuatnya kehilangan Wi-Fi dan kunci setelah restart.
  if (!releaseStoresIdentity(state.firmware_release)) {
    throw new RemoteMaintenanceError(
      `Perangkat masih menjalankan ${state.firmware_release}, yang belum menyimpan identitasnya. Pasang firmware ${FIRST_RELEASE_WITH_STORED_IDENTITY} atau lebih baru lewat kabel USB dulu.`,
      409,
    );
  }
  return { device, state };
}

export async function cancelFirmwareUpdateInMysql({
  adminUserId,
  requestId,
}: {
  adminUserId: string;
  requestId: string;
}): Promise<{ cancelled: boolean }> {
  return withTransaction(async (connection) => {
    const device = await lockDeviceOfRequest(connection, requestId);
    const [result] = await connection.execute<RowDataPacket[]>(
      "SELECT id FROM monitoring_device_firmware_updates WHERE device_id = ? AND status IN ('pending', 'in_progress') FOR UPDATE",
      [device.device_id],
    );
    const active = result[0];
    if (!active) return { cancelled: false };
    await connection.execute(
      `
        UPDATE monitoring_device_firmware_updates
        SET status = 'cancelled', last_error = 'cancelled', finished_at = ?
        WHERE id = ?
      `,
      [now(), active.id],
    );
    await insertProvisioningEvent({
      actorUserId: adminUserId,
      connection,
      eventType: "firmware_update_cancelled",
      metadata: { deviceCode: device.device_code, updateId: active.id },
      requestId,
    });
    return { cancelled: true };
  });
}

/* ---------------- Status untuk halaman admin ---------------- */

type StatusRow = RowDataPacket & {
  request_id: string;
  device_id: string;
  device_code: string;
  expected_report_interval_sec: number;
  firmware_release: string | null;
  hardware_profile_code: string | null;
  remote_ota_enabled: number | boolean | null;
  sample_interval_sec: number | null;
  heartbeat_interval_sec: number | null;
  change_percent_tenths: number | null;
  change_threshold_liter: string | number | null;
  last_check_in_at: Date | string | null;
};

function isoOrNull(value: Date | string | null): string | null {
  return parseMysqlDateTimeAsUtc(value);
}

export async function listRemoteMaintenanceStatusFromMysql(): Promise<RemoteMaintenanceOverview> {
  const pool = getMysqlPool();
  const [devices] = await pool.query<StatusRow[]>(
    `
      SELECT r.id AS request_id, d.id AS device_id, d.code AS device_code,
             d.expected_report_interval_sec,
             s.firmware_release, s.hardware_profile_code, s.remote_ota_enabled,
             s.sample_interval_sec, s.heartbeat_interval_sec,
             s.change_percent_tenths, s.change_threshold_liter, s.last_check_in_at
      FROM monitoring_device_requests r
      JOIN monitoring_devices d ON d.code = r.device_code
      LEFT JOIN monitoring_device_maintenance_state s ON s.device_id = d.id
      WHERE r.status = 'active'
    `,
  );
  if (devices.length === 0) {
    return { ...serverOtaStatus(), devices: [] };
  }
  const deviceIds = devices.map((row) => row.device_id);
  const [configs] = await pool.query<RowDataPacket[]>(
    `
      SELECT c.* FROM monitoring_device_config_changes c
      WHERE c.device_id IN (?)
      ORDER BY c.created_at DESC, c.id DESC
    `,
    [deviceIds],
  );
  const [updates] = await pool.query<RowDataPacket[]>(
    `
      SELECT u.*, i.size_bytes, i.sha256
      FROM monitoring_device_firmware_updates u
      JOIN monitoring_firmware_images i ON i.id = u.image_id
      WHERE u.device_id IN (?)
      ORDER BY u.created_at DESC, u.id DESC
    `,
    [deviceIds],
  );

  return {
    ...serverOtaStatus(),
    devices: devices.map((row) => {
      const config = configs.find((item) => item.device_id === row.device_id);
      const update = updates.find((item) => item.device_id === row.device_id);
      return {
        requestId: row.request_id,
        deviceCode: row.device_code,
        expectedReportIntervalSec: Number(row.expected_report_interval_sec),
        reported:
          row.firmware_release && row.last_check_in_at
            ? {
                release: row.firmware_release,
                hardwareProfileCode: row.hardware_profile_code ?? "",
                remoteOtaEnabled: toBoolean(row.remote_ota_enabled ?? false),
                settings: {
                  sampleIntervalSec: Number(row.sample_interval_sec),
                  heartbeatIntervalSec: Number(row.heartbeat_interval_sec),
                  changePercentTenths: Number(row.change_percent_tenths),
                },
                changeThresholdLiter: Number(row.change_threshold_liter ?? 0),
                lastCheckInAt: isoOrNull(row.last_check_in_at) ?? "",
              }
            : null,
        latestConfig: config
          ? {
              id: config.id,
              status: config.status,
              settings: configSettings(config as ConfigRow),
              deviceReason: config.device_reason,
              createdAt: isoOrNull(config.created_at) ?? "",
              deliveredAt: isoOrNull(config.delivered_at),
              resolvedAt: isoOrNull(config.resolved_at),
            }
          : null,
        latestUpdate: update
          ? {
              id: update.id,
              status: update.status,
              fromRelease: update.from_release,
              targetRelease: update.target_release,
              sizeBytes: Number(update.size_bytes),
              sha256: update.sha256,
              attemptCount: Number(update.attempt_count),
              maxAttempts: Number(update.max_attempts),
              lastError: update.last_error,
              createdAt: isoOrNull(update.created_at) ?? "",
              startedAt: isoOrNull(update.started_at),
              lastProgressAt: isoOrNull(update.last_progress_at),
              finishedAt: isoOrNull(update.finished_at),
            }
          : null,
      };
    }),
  };
}

function serverOtaReady(): boolean {
  return serverOtaStatus().remoteOtaServerReady;
}

function serverOtaStatus(): Pick<
  RemoteMaintenanceOverview,
  "remoteOtaServerReady" | "remoteOtaKeyStatus"
> {
  try {
    const ready = getFirmwareSigningPublicKey() !== null;
    return {
      remoteOtaServerReady: ready,
      remoteOtaKeyStatus: ready ? "ready" : "missing",
    };
  } catch {
    return { remoteOtaServerReady: false, remoteOtaKeyStatus: "invalid" };
  }
}

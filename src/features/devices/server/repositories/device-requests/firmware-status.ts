import "server-only";

import type { RowDataPacket } from "mysql2/promise";

import {
  summarizeDeviceFirmware,
  type DeviceFirmwareStatus,
} from "../../../domain/firmware-catalog";
import { getMysqlPool } from "@/lib/database/mysql-connection";
import {
  parseMysqlDateTimeAsUtc,
  parseRequiredMysqlDateTimeAsUtc,
} from "./row-mappers";
import {
  PACKAGED_SENSOR_REFERENCE_SQL,
  toPackagedSensorReference,
} from "./sensor-reference-change";

type FirmwareStatusRow = RowDataPacket & {
  request_id: string;
  package_purpose: string | null;
  package_status: string;
  firmware_version: string;
  generated_at: Date | string;
  activated_at: Date | string | null;
  first_downloaded_at: Date | string | null;
  package_filename: string;
  packaged_sensor_reference: string | null;
  tank_sensor_reference: number | string | null;
};

// Firmware terpasang, paket ganti firmware yang menunggu, dan paket yang bisa
// diunduh, per pengajuan.
// Hanya kolom kecil yang dibaca (tanpa isi ZIP terenkripsi).
export async function listDeviceFirmwareStatusFromMysql(): Promise<
  DeviceFirmwareStatus[]
> {
  const pool = getMysqlPool();
  const [rows] = await pool.query<FirmwareStatusRow[]>(
    `
      SELECT
        p.request_id,
        p.package_purpose,
        p.package_status,
        ft.version AS firmware_version,
        p.generated_at,
        p.activated_at,
        p.first_downloaded_at,
        p.package_filename,
        ${PACKAGED_SENSOR_REFERENCE_SQL} AS packaged_sensor_reference,
        t.sensor_mount_height_cm AS tank_sensor_reference
      FROM monitoring_device_packages p
      JOIN monitoring_firmware_templates ft ON ft.id = p.firmware_template_id
      LEFT JOIN monitoring_devices d ON d.id = p.device_id
      LEFT JOIN monitoring_tanks t ON t.id = d.tank_id
      WHERE p.package_status IN ('ready', 'downloaded', 'activated')
    `,
  );

  return summarizeDeviceFirmware(
    rows.map((row) => ({
      requestId: row.request_id,
      packagePurpose:
        row.package_purpose === "firmware_change"
          ? "firmware_change"
          : "initial",
      packageStatus: row.package_status,
      firmwareVersion: row.firmware_version,
      generatedAt: parseRequiredMysqlDateTimeAsUtc(row.generated_at),
      activatedAt: parseMysqlDateTimeAsUtc(row.activated_at),
      firstDownloadedAt: parseMysqlDateTimeAsUtc(row.first_downloaded_at),
      filename: row.package_filename,
      sensorMountHeightCm: toPackagedSensorReference(
        row.packaged_sensor_reference,
      ),
      tankSensorMountHeightCm:
        row.tank_sensor_reference === null
          ? null
          : Number(row.tank_sensor_reference),
    })),
  );
}

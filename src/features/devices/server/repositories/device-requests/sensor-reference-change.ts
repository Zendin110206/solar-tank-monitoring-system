import "server-only";

import type { PoolConnection, RowDataPacket } from "mysql2/promise";

/*
  Jarak sensor ke garis penuh di paket ganti firmware.

  Alat mengurangkan jarak ini sendiri, dengan angka di dalam programnya. Selama
  program lama masih terpasang, angka di FTM (tangki dan pengajuan) harus tetap
  angka lama. Angka untuk program baru menunggu di catatan pembuatan paketnya
  (peristiwa firmware_change_package_created, satu transaksi dengan paketnya) dan
  baru dipakai FTM bersama kunci barunya, lihat firmware-change.ts.
*/

export type SensorReferenceChange = {
  // Admin yang menyiapkan paketnya; null bila alat yang mulai memakainya.
  actorUserId: string | null;
  deviceCode: string;
  fromCm: number;
  requestCode: string;
  siteName: string;
  toCm: number;
};

// Dipanggil di transaksi yang sama: bila catatannya gagal ditulis, perubahannya
// ikut batal.
export type RecordSensorReferenceChange = (
  connection: PoolConnection,
  change: SensorReferenceChange,
) => Promise<void>;

// Angka di dalam paket `p`, sebagai teks. NULL untuk paket awal dan untuk paket
// yang dibuat sebelum angka ini dicatat.
export const PACKAGED_SENSOR_REFERENCE_SQL = `(
    SELECT created.metadata_json->>'$.sensorMountHeightCm'
    FROM monitoring_device_provisioning_events created
    WHERE created.package_id = p.id
      AND created.event_type = 'firmware_change_package_created'
    LIMIT 1
  )`;

export function toPackagedSensorReference(value: string | null): number | null {
  const parsed = Number(value ?? Number.NaN);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function getSensorReferenceChange(
  currentCm: number,
  packagedCm: number | null,
): Pick<SensorReferenceChange, "fromCm" | "toCm"> | null {
  return packagedCm === null || packagedCm === currentCm
    ? null
    : { fromCm: currentCm, toCm: packagedCm };
}

type WaitingPackageRow = RowDataPacket & {
  packaged_sensor_reference: string | null;
};

// Angka di paket ganti firmware yang masih menunggu dipasang.
export async function findWaitingSensorReference({
  connection,
  requestId,
}: {
  connection: PoolConnection;
  requestId: string;
}): Promise<number | null> {
  const [rows] = await connection.execute<WaitingPackageRow[]>(
    `
      SELECT ${PACKAGED_SENSOR_REFERENCE_SQL} AS packaged_sensor_reference
      FROM monitoring_device_packages p
      WHERE p.request_id = ?
        AND p.package_purpose = 'firmware_change'
        AND p.package_status IN ('ready', 'downloaded')
      ORDER BY p.generated_at DESC, p.id DESC
      LIMIT 1
    `,
    [requestId],
  );

  return toPackagedSensorReference(rows[0]?.packaged_sensor_reference ?? null);
}

// Mulai dipakai FTM: tangkinya (untuk membandingkan kiriman) dan pengajuannya
// (untuk paket berikutnya). Bacaan yang sudah tersimpan tidak disentuh.
export async function applySensorReference({
  connection,
  requestId,
  sensorReferenceCm,
  tankId,
}: {
  connection: PoolConnection;
  requestId: string;
  sensorReferenceCm: number;
  tankId: string;
}): Promise<void> {
  await connection.execute(
    "UPDATE monitoring_tanks SET sensor_mount_height_cm = ? WHERE id = ?",
    [sensorReferenceCm, tankId],
  );
  await connection.execute(
    "UPDATE monitoring_device_requests SET sensor_mount_height_cm = ? WHERE id = ?",
    [sensorReferenceCm, requestId],
  );
}

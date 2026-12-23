import "server-only";

import { recordAuthAuditEvent } from "@/features/auth/server/audit-service";
import type {
  RecordSensorReferenceChange,
  SensorReferenceChange,
} from "./repositories/device-requests/sensor-reference-change";

// Jarak sensor ikut menentukan isi tangki yang tampil, jadi perubahannya ada di
// halaman Audit Keamanan dua kali: saat admin menyiapkannya, dan saat FTM mulai
// memakainya. Catatannya ditulis di transaksi yang sama dengan perubahannya.

function toAuditMetadata(change: SensorReferenceChange) {
  return {
    deviceCode: change.deviceCode,
    fromCm: change.fromCm,
    requestCode: change.requestCode,
    siteName: change.siteName,
    toCm: change.toCm,
  };
}

export const recordPreparedSensorReference: RecordSensorReferenceChange = (
  connection,
  change,
) =>
  recordAuthAuditEvent({
    actorUserId: change.actorUserId,
    connection,
    eventType: "tank_sensor_reference_prepared",
    metadata: toAuditMetadata(change),
  });

export const recordInstalledSensorReference: RecordSensorReferenceChange = (
  connection,
  change,
) =>
  recordAuthAuditEvent({
    connection,
    eventType: "tank_sensor_reference_changed",
    // Tidak ada akun di sini: yang memulainya kiriman pertama dari alat.
    metadata: {
      ...toAuditMetadata(change),
      actorName: `Alat ${change.siteName}`,
    },
  });

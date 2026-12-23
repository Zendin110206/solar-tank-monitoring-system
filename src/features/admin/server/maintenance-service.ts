import "server-only";

import { recordAuthAuditEvent } from "@/features/auth/server/audit-service";
import {
  cleanupMonitoringDeviceRequestsInMysql,
  cleanupMonitoringTanksInMysql,
  type DeletionDetails,
  type RecordDeletion,
  resetMonitoringDeviceDataInMysql,
  resetMonitoringReadingsInMysql,
} from "./repositories/mysql-maintenance-repository";

// Pintu layanan aksi perawatan data (reset pembacaan, pembersihan data uji)
// untuk src/app (ADR 0011). Setiap penghapusan meninggalkan catatan audit: siapa,
// kapan, apa, dan berapa banyak. Catatannya ditulis di transaksi yang sama, jadi
// tidak ada data yang hilang tanpa jejak.

export type DeletionActor = { fullName: string; id: string };

// Daftar yang panjang (reset semua lokasi) dipotong; jumlahnya tetap dicatat.
const MAX_LISTED = 20;

function toAuditMetadata(actor: DeletionActor, details: DeletionDetails) {
  return {
    // Nama ikut disimpan, karena catatannya harus tetap jelas setelah akun admin
    // itu dihapus.
    actorName: actor.fullName,
    deviceCodes: details.deviceCodes.slice(0, MAX_LISTED),
    newestReadingAt: details.newestReadingAt,
    oldestReadingAt: details.oldestReadingAt,
    readingRows: details.readingRows,
    ...(details.requestCodes.length > 0
      ? { requestCodes: details.requestCodes.slice(0, MAX_LISTED) }
      : {}),
    siteCount: details.siteNames.length,
    siteNames: details.siteNames.slice(0, MAX_LISTED),
    totalRows: details.totalRows,
  };
}

function recordAs(actor: DeletionActor, eventType: string): RecordDeletion {
  return (connection, details) =>
    recordAuthAuditEvent({
      actorUserId: actor.id,
      connection,
      eventType,
      metadata: toAuditMetadata(actor, details),
    });
}

export function resetMonitoringReadings({
  actor,
  tankIds,
}: {
  actor: DeletionActor;
  // Tanpa daftar tangki, bacaan semua tangki dihapus.
  tankIds?: string[];
}) {
  return resetMonitoringReadingsInMysql({
    recordDeletion: recordAs(
      actor,
      tankIds ? "monitoring_readings_reset" : "monitoring_readings_reset_all",
    ),
    tankIds,
  });
}

export function cleanupMonitoringTanks({
  actor,
  tankIds,
}: {
  actor: DeletionActor;
  tankIds: string[];
}) {
  return cleanupMonitoringTanksInMysql({
    recordDeletion: recordAs(actor, "monitoring_tank_deleted"),
    tankIds,
  });
}

export function cleanupMonitoringDeviceRequests({
  actor,
  requestIds,
}: {
  actor: DeletionActor;
  requestIds: string[];
}) {
  return cleanupMonitoringDeviceRequestsInMysql({
    recordDeletion: recordAs(actor, "monitoring_device_requests_deleted"),
    requestIds,
  });
}

export function resetMonitoringDeviceData(actor: DeletionActor) {
  return resetMonitoringDeviceDataInMysql(
    recordAs(actor, "monitoring_device_data_reset"),
  );
}

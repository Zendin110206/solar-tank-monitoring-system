import "server-only";
import { backendQuery } from "./client";
import type { getMonitoringStorageDriver as getMonitoringStorageDriverType } from "@/features/monitoring/server/monitoring-storage";
export async function getMonitoringStorageDriver(
  ...args: Parameters<typeof getMonitoringStorageDriverType>
) {
  return backendQuery("storage", args);
}
import type { listLatestMonitoringReadingsByTankWithSource as listLatestMonitoringReadingsByTankWithSourceType } from "@/features/monitoring/server/monitoring-storage";
export async function listLatestMonitoringReadingsByTankWithSource(
  ...args: Parameters<typeof listLatestMonitoringReadingsByTankWithSourceType>
) {
  return backendQuery("latestReadings", args);
}
import type { listMonitoringReadingsForTank as listMonitoringReadingsForTankType } from "@/features/monitoring/server/monitoring-storage";
export async function listMonitoringReadingsForTank(
  ...args: Parameters<typeof listMonitoringReadingsForTankType>
) {
  return backendQuery("readings", args);
}
import type { listMonitoringReadingsForTankInRange as listMonitoringReadingsForTankInRangeType } from "@/features/monitoring/server/monitoring-storage";
export async function listMonitoringReadingsForTankInRange(
  ...args: Parameters<typeof listMonitoringReadingsForTankInRangeType>
) {
  return backendQuery("readingsRange", args);
}

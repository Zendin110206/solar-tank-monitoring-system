import "server-only";
import { backendQuery } from "./client";
import type { getMonitoringReferenceData as getMonitoringReferenceDataType } from "@/features/monitoring/server/monitoring-registry";
export async function getMonitoringReferenceData(
  ...args: Parameters<typeof getMonitoringReferenceDataType>
) {
  return backendQuery("reference", args);
}
import type { getMonitoringReferenceDataWithSource as getMonitoringReferenceDataWithSourceType } from "@/features/monitoring/server/monitoring-registry";
export async function getMonitoringReferenceDataWithSource(
  ...args: Parameters<typeof getMonitoringReferenceDataWithSourceType>
) {
  return backendQuery("referenceSource", args);
}

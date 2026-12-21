import "server-only";
import { backendQuery } from "./client";
import type { listDeviceRequestsForAdmin as listDeviceRequestsForAdminType } from "@/features/devices/server/device-request-service";
export async function listDeviceRequestsForAdmin(
  ...args: Parameters<typeof listDeviceRequestsForAdminType>
) {
  return backendQuery("deviceRequestsAdmin", args);
}
import type { listDeviceRequestsForUser as listDeviceRequestsForUserType } from "@/features/devices/server/device-request-service";
export async function listDeviceRequestsForUser(
  ...args: Parameters<typeof listDeviceRequestsForUserType>
) {
  return backendQuery("deviceRequestsUser", args);
}
import type { listDeviceHardwareProfiles as listDeviceHardwareProfilesType } from "@/features/devices/server/device-request-service";
export async function listDeviceHardwareProfiles(
  ...args: Parameters<typeof listDeviceHardwareProfilesType>
) {
  return backendQuery("hardwareProfiles", args);
}
import type { listDeviceFirmwareTemplates as listDeviceFirmwareTemplatesType } from "@/features/devices/server/device-request-service";
export async function listDeviceFirmwareTemplates(
  ...args: Parameters<typeof listDeviceFirmwareTemplatesType>
) {
  return backendQuery("firmwareTemplates", args);
}
import type { listDeviceFirmwareStatus as listDeviceFirmwareStatusType } from "@/features/devices/server/device-request-service";
export async function listDeviceFirmwareStatus(
  ...args: Parameters<typeof listDeviceFirmwareStatusType>
) {
  return backendQuery("deviceFirmwareStatus", args);
}
import type { listRemoteMaintenanceStatus as listRemoteMaintenanceStatusType } from "@/features/devices/server/remote-maintenance-service";
export async function listRemoteMaintenanceStatus(
  ...args: Parameters<typeof listRemoteMaintenanceStatusType>
) {
  return backendQuery("remoteMaintenance", args);
}

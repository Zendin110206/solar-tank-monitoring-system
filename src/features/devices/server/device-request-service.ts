import "server-only";

import {
  completeFirmwareChangeFromMysql,
  prepareFirmwareChangePackageInMysql,
} from "./repositories/mysql-device-request-repository";
import {
  recordInstalledSensorReference,
  recordPreparedSensorReference,
} from "./sensor-reference-audit";

// Pintu layanan pengajuan perangkat untuk src/app dan modul lain (ADR 0011).
// Pembungkus tipis repositori (aturan 5): fungsi, tipe hasil, dan transaksinya sama dengan
// repositori; hanya namanya mengikuti kegiatan pengguna. Alur beberapa langkah (menyetujui,
// mengirim email, mencatat pengiriman) masih dijalankan server action.
export {
  activateApprovedDeviceOnFirstPingFromMysql as activateApprovedDeviceOnFirstPing,
  findFirmwareChangeForKeyFromMysql as findFirmwareChangeForKey,
  approveDeviceRequestInMysql as approveDeviceRequest,
  createDeviceRequestInMysql as submitDeviceRequest,
  downloadDevicePackageByTokenFromMysql as downloadDevicePackage,
  downloadDevicePackageForAdminFromMysql as downloadDevicePackageForAdmin,
  listDeviceFirmwareStatusFromMysql as listDeviceFirmwareStatus,
  listDeviceRequestsForAdminFromMysql as listDeviceRequestsForAdmin,
  listDeviceRequestsForUserFromMysql as listDeviceRequestsForUser,
  listFirmwareTemplatesFromMysql as listDeviceFirmwareTemplates,
  listHardwareProfilesFromMysql as listDeviceHardwareProfiles,
  recordFirmwarePackageEmailDeliveryInMysql as recordDevicePackageEmailDelivery,
  refreshDevicePackageDownloadTokenInMysql as refreshDevicePackageDownload,
  rejectDeviceRequestInMysql as rejectDeviceRequest,
  reissueDevicePackageInMysql as reissueDevicePackage,
  revokeDeviceProvisioningInMysql as revokeDeviceProvisioning,
} from "./repositories/mysql-device-request-repository";

// Ganti firmware: dengan catatan audit bila jarak sensornya ikut berubah.
type WithoutRecorder<T> = Omit<T, "recordSensorReferenceChange">;

export function prepareFirmwareChangePackage(
  input: WithoutRecorder<
    Parameters<typeof prepareFirmwareChangePackageInMysql>[0]
  >,
) {
  return prepareFirmwareChangePackageInMysql({
    ...input,
    recordSensorReferenceChange: recordPreparedSensorReference,
  });
}

export function completeFirmwareChange(
  input: WithoutRecorder<Parameters<typeof completeFirmwareChangeFromMysql>[0]>,
) {
  return completeFirmwareChangeFromMysql({
    ...input,
    recordSensorReferenceChange: recordInstalledSensorReference,
  });
}

export type { DevicePackageAdminMutationResult } from "./repositories/device-requests/types";
export type {
  ActivateApprovedDeviceResult,
  FirmwareChangeKeyCheck,
  CreateDeviceRequestFromMysqlResult as SubmitDeviceRequestResult,
} from "./repositories/mysql-device-request-repository";

import "server-only";

// Pintu layanan pengajuan perangkat untuk src/app dan modul lain (ADR 0011).
// Pembungkus tipis repositori (aturan 5): fungsi, tipe hasil, dan transaksinya sama dengan
// repositori; hanya namanya mengikuti kegiatan pengguna. Alur beberapa langkah (menyetujui,
// mengirim email, mencatat pengiriman) masih dijalankan server action.
export {
  activateApprovedDeviceOnFirstPingFromMysql as activateApprovedDeviceOnFirstPing,
  completeFirmwareChangeFromMysql as completeFirmwareChange,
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
  prepareFirmwareChangePackageInMysql as prepareFirmwareChangePackage,
  recordFirmwarePackageEmailDeliveryInMysql as recordDevicePackageEmailDelivery,
  refreshDevicePackageDownloadTokenInMysql as refreshDevicePackageDownload,
  rejectDeviceRequestInMysql as rejectDeviceRequest,
  reissueDevicePackageInMysql as reissueDevicePackage,
  revokeDeviceProvisioningInMysql as revokeDeviceProvisioning,
} from "./repositories/mysql-device-request-repository";

export type { DevicePackageAdminMutationResult } from "./repositories/device-requests/types";
export type {
  ActivateApprovedDeviceResult,
  FirmwareChangeKeyCheck,
  CreateDeviceRequestFromMysqlResult as SubmitDeviceRequestResult,
} from "./repositories/mysql-device-request-repository";

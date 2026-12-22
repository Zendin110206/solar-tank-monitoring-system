import "server-only";

// Pintu kompatibilitas selama pemindahan bertahap sesuai ADR 0011.
// Implementasi SQL dipisahkan menurut tanggung jawab tanpa mengubah kontrak.
export {
  rowToFirmwareTemplate,
  rowToHardwareProfile,
  rowToDeviceRequest,
  rowToFirmwarePackage,
  listFirmwareTemplatesFromMysql,
  listHardwareProfilesFromMysql,
  listDeviceRequestsForUserFromMysql,
  listDeviceRequestsForAdminFromMysql,
  createDeviceRequestInMysql,
  approveDeviceRequestInMysql,
  recordFirmwarePackageEmailDeliveryInMysql,
  refreshDevicePackageDownloadTokenInMysql,
  reissueDevicePackageInMysql,
  revokeDeviceProvisioningInMysql,
  activateApprovedDeviceOnFirstPingFromMysql,
  completeFirmwareChangeFromMysql,
  findFirmwareChangeForKeyFromMysql,
  listDeviceFirmwareStatusFromMysql,
  prepareFirmwareChangePackageInMysql,
  downloadDevicePackageByTokenFromMysql,
  downloadDevicePackageForAdminFromMysql,
  rejectDeviceRequestInMysql,
} from "./device-requests/index";
export type {
  CreateDeviceRequestFromMysqlResult,
  ActivateApprovedDeviceResult,
  FirmwareChangeKeyCheck,
} from "./device-requests/index";

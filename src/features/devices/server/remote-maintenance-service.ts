import "server-only";

// Pintu layanan pemeliharaan perangkat jarak jauh untuk src/app dan src/backend
// (ADR 0011). Aturan state ada di repositories/remote-maintenance.ts.
export {
  RemoteMaintenanceError,
  cancelFirmwareUpdateInMysql as cancelFirmwareUpdate,
  listRemoteMaintenanceStatusFromMysql as listRemoteMaintenanceStatus,
  processDeviceCheckInInMysql as processDeviceCheckIn,
  readFirmwareChunkFromMysql as readFirmwareChunk,
  registerFirmwareImageInMysql as registerFirmwareImage,
  saveRemoteConfigChangeInMysql as saveRemoteConfigChange,
} from "./repositories/remote-maintenance";
export type {
  RemoteMaintenanceDeviceStatus,
  RemoteMaintenanceOverview,
} from "./repositories/remote-maintenance";

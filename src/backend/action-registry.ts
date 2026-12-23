import "server-only";
import * as dashboard from "./actions/dashboard";
import * as profile from "./actions/profile";
import * as devices from "./actions/devices";
import * as users from "./actions/users";
import * as device_request from "./actions/device-request";

export const webActions = {
  "dashboard.cleanupDashboardTankAction": dashboard.cleanupDashboardTankAction,
  "dashboard.resetDashboardTankReadingsAction":
    dashboard.resetDashboardTankReadingsAction,
  "dashboard.resetAllDashboardReadingsAction":
    dashboard.resetAllDashboardReadingsAction,
  "profile.updateCurrentUserProfileAction":
    profile.updateCurrentUserProfileAction,
  "devices.approveDeviceRequestAction": devices.approveDeviceRequestAction,
  "devices.rejectDeviceRequestAction": devices.rejectDeviceRequestAction,
  "devices.resendDevicePackageAction": devices.resendDevicePackageAction,
  "devices.reissueDevicePackageAction": devices.reissueDevicePackageAction,
  "devices.prepareFirmwareChangePackageAction":
    devices.prepareFirmwareChangePackageAction,
  "devices.saveRemoteConfigAction": devices.saveRemoteConfigAction,
  "devices.cancelFirmwareUpdateAction": devices.cancelFirmwareUpdateAction,
  "devices.revokeDeviceProvisioningAction":
    devices.revokeDeviceProvisioningAction,
  "devices.resetMonitoringDeviceDataAction":
    devices.resetMonitoringDeviceDataAction,
  "devices.cleanupDeviceRequestsAction": devices.cleanupDeviceRequestsAction,
  "users.approveAccessRequestAction": users.approveAccessRequestAction,
  "users.rejectAccessRequestAction": users.rejectAccessRequestAction,
  "users.changeAuthUserRoleAction": users.changeAuthUserRoleAction,
  "users.activateAuthUserAction": users.activateAuthUserAction,
  "users.disableAuthUserAction": users.disableAuthUserAction,
  "users.revokeAuthUserSessionsAction": users.revokeAuthUserSessionsAction,
  "users.resendUserVerificationEmailAction":
    users.resendUserVerificationEmailAction,
  "users.sendUserPasswordResetAction": users.sendUserPasswordResetAction,
  "users.deleteAuthUserAction": users.deleteAuthUserAction,
  "device-request.createDeviceRequestAction":
    device_request.createDeviceRequestAction,
};

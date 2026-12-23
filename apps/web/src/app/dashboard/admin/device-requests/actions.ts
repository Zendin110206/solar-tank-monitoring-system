"use server";

import { redirect } from "next/navigation";

import { runBackendAction } from "@web/backend/client";
import type { DeviceRequestAdminActionState } from "@/backend/actions/devices";
export type { DeviceRequestAdminActionState } from "@/backend/actions/devices";

export async function approveDeviceRequestAction(
  _state: DeviceRequestAdminActionState,
  formData: FormData,
): Promise<DeviceRequestAdminActionState> {
  return runBackendAction<DeviceRequestAdminActionState>(
    "devices.approveDeviceRequestAction",
    formData,
  );
}

export async function rejectDeviceRequestAction(
  _state: DeviceRequestAdminActionState,
  formData: FormData,
): Promise<DeviceRequestAdminActionState> {
  return runBackendAction<DeviceRequestAdminActionState>(
    "devices.rejectDeviceRequestAction",
    formData,
  );
}

export async function resendDevicePackageAction(
  _state: DeviceRequestAdminActionState,
  formData: FormData,
): Promise<DeviceRequestAdminActionState> {
  return runBackendAction<DeviceRequestAdminActionState>(
    "devices.resendDevicePackageAction",
    formData,
  );
}

export async function reissueDevicePackageAction(
  _state: DeviceRequestAdminActionState,
  formData: FormData,
): Promise<DeviceRequestAdminActionState> {
  return runBackendAction<DeviceRequestAdminActionState>(
    "devices.reissueDevicePackageAction",
    formData,
  );
}

export async function prepareFirmwareChangePackageAction(
  _state: DeviceRequestAdminActionState,
  formData: FormData,
): Promise<DeviceRequestAdminActionState> {
  return runBackendAction<DeviceRequestAdminActionState>(
    "devices.prepareFirmwareChangePackageAction",
    formData,
  );
}

export async function revokeDeviceProvisioningAction(
  _state: DeviceRequestAdminActionState,
  formData: FormData,
): Promise<DeviceRequestAdminActionState> {
  return runBackendAction<DeviceRequestAdminActionState>(
    "devices.revokeDeviceProvisioningAction",
    formData,
  );
}

export async function resetMonitoringDeviceDataAction(
  _state: DeviceRequestAdminActionState,
  formData: FormData,
): Promise<DeviceRequestAdminActionState> {
  return runBackendAction<DeviceRequestAdminActionState>(
    "devices.resetMonitoringDeviceDataAction",
    formData,
  );
}

export async function cleanupDeviceRequestsAction(
  _state: DeviceRequestAdminActionState,
  formData: FormData,
): Promise<DeviceRequestAdminActionState> {
  const result = await runBackendAction<DeviceRequestAdminActionState>(
    "devices.cleanupDeviceRequestsAction",
    formData,
  );

  // Halaman pengajuannya sudah tidak ada, jadi admin kembali ke daftarnya.
  if (result.status === "success") {
    redirect("/dashboard/admin/device-requests?terhapus=1");
  }

  return result;
}

export async function saveRemoteConfigAction(
  _state: DeviceRequestAdminActionState,
  formData: FormData,
): Promise<DeviceRequestAdminActionState> {
  return runBackendAction<DeviceRequestAdminActionState>(
    "devices.saveRemoteConfigAction",
    formData,
  );
}

export async function cancelFirmwareUpdateAction(
  _state: DeviceRequestAdminActionState,
  formData: FormData,
): Promise<DeviceRequestAdminActionState> {
  return runBackendAction<DeviceRequestAdminActionState>(
    "devices.cancelFirmwareUpdateAction",
    formData,
  );
}

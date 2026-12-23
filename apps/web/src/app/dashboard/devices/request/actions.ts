"use server";

import { runBackendAction } from "@web/backend/client";
import type { DeviceRequestFormState } from "@/backend/actions/device-request";
export type { DeviceRequestFormState } from "@/backend/actions/device-request";

export async function createDeviceRequestAction(
  _state: DeviceRequestFormState,
  formData: FormData,
): Promise<DeviceRequestFormState> {
  return runBackendAction<DeviceRequestFormState>(
    "device-request.createDeviceRequestAction",
    formData,
  );
}

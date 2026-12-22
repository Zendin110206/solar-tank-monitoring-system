import {
  createPackageError,
  createPackageResponse,
} from "@/features/devices/server/device-package-http";
import { downloadDevicePackage } from "@/features/devices/server/device-request-service";
import { getMonitoringStorageDriver } from "@/features/monitoring/server/monitoring-storage";

export const runtime = "nodejs";

export async function GET(request: Request) {
  if (getMonitoringStorageDriver() !== "mysql") {
    return createPackageError(
      "Download firmware memerlukan storage MySQL.",
      503,
    );
  }

  const token = new URL(request.url).searchParams.get("token") ?? "";

  return createPackageResponse(await downloadDevicePackage(token));
}

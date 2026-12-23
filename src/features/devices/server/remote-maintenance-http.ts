import "server-only";

import { checkRateLimit } from "@/features/auth/server/rate-limit";
import { getMonitoringStorageDriver } from "@/features/monitoring/server/monitoring-storage";
import { jsonError, jsonTooManyRequests } from "@/lib/http/json-response";
import { FirmwareImageError } from "./firmware-image-store";
import { RemoteMaintenanceError } from "./remote-maintenance-service";

// Bantuan bersama untuk dua route perangkat pemeliharaan jarak jauh. Gaya
// galatnya sama dengan /api/ingest: JSON { ok: false, error } dan 429 dengan
// Retry-After.

export function getClientAddress(headers: Headers): string {
  const forwardedFor = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (
    forwardedFor ||
    headers.get("x-real-ip")?.trim() ||
    headers.get("cf-connecting-ip")?.trim() ||
    "unknown"
  );
}

export type DeviceCredentials = { deviceCode: string; deviceKey: string };

export function readDeviceCredentials(
  headers: Headers,
): DeviceCredentials | null {
  const deviceCode = headers.get("x-device-id")?.trim() ?? "";
  const deviceKey = (
    headers.get("x-api-key") ??
    headers.get("x-device-key") ??
    ""
  ).trim();
  if (
    !deviceCode ||
    deviceCode.length > 80 ||
    !deviceKey ||
    deviceKey.length > 200
  )
    return null;
  return { deviceCode, deviceKey };
}

// null = boleh lanjut. Pemeliharaan jarak jauh hanya ada di penyimpanan MySQL.
export async function guardDeviceRequest(
  request: Request,
  { scope, limit }: { scope: string; limit: number },
): Promise<Response | null> {
  if (getMonitoringStorageDriver() !== "mysql") {
    return jsonError("Pemeliharaan jarak jauh butuh penyimpanan MySQL.", 503);
  }
  const deviceIdentifier =
    request.headers.get("x-device-id")?.trim() || "unknown-device";
  const rateLimit = await checkRateLimit({
    key: `${scope}:${deviceIdentifier}:${getClientAddress(request.headers)}`,
    limit,
    windowMs: 60_000,
  });
  if (rateLimit.allowed) return null;
  return jsonTooManyRequests(
    "Terlalu banyak request device. Coba lagi sebentar.",
    rateLimit.retryAfterSeconds,
  );
}

export function deviceErrorResponse(
  error: unknown,
  fallback: string,
): Response {
  if (error instanceof RemoteMaintenanceError) {
    return jsonError(error.message, error.status);
  }
  if (error instanceof FirmwareImageError) {
    return jsonError("Image firmware belum bisa dibaca server.", 500);
  }
  return jsonError(fallback, 500);
}

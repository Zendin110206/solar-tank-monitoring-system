import { readFirmwareChunk } from "@/features/devices/server/remote-maintenance-service";
import {
  deviceErrorResponse,
  guardDeviceRequest,
  readDeviceCredentials,
} from "@/features/devices/server/remote-maintenance-http";
import { jsonError } from "@/lib/http/json-response";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UPDATE_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

function wholeNumber(value: string | null): number {
  return value !== null && /^\d{1,9}$/.test(value) ? Number(value) : -1;
}

// Satu potongan image pembaruan untuk perangkat pemiliknya saja.
// GET /api/device-maintenance/firmware?update=<id>&offset=<byte>&length=<byte>
export async function GET(request: Request) {
  const guarded = await guardDeviceRequest(request, {
    scope: "device-firmware",
    limit: 90,
  });
  if (guarded) return guarded;

  const credentials = readDeviceCredentials(request.headers);
  if (!credentials) return jsonError("Device key tidak valid.", 401);

  const query = new URL(request.url).searchParams;
  const updateId = query.get("update") ?? "";
  if (!UPDATE_ID_PATTERN.test(updateId)) {
    return jsonError("Potongan image tidak valid.", 400);
  }

  try {
    const chunk = await readFirmwareChunk({
      ...credentials,
      updateId,
      offset: wholeNumber(query.get("offset")),
      length: wholeNumber(query.get("length")),
    });
    return new Response(new Uint8Array(chunk.bytes), {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
        "Content-Length": String(chunk.bytes.length),
        "Content-Type": "application/octet-stream",
        "X-Ftm-Image-Size": String(chunk.sizeBytes),
      },
    });
  } catch (error) {
    return deviceErrorResponse(error, "Gagal membaca image pembaruan.");
  }
}

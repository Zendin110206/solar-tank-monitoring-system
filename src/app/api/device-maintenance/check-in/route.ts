import {
  parseCheckInReport,
  CHECK_IN_TEXT_MAX_BYTES,
} from "@/features/devices/domain/remote-maintenance";
import { processDeviceCheckIn } from "@/features/devices/server/remote-maintenance-service";
import {
  deviceErrorResponse,
  guardDeviceRequest,
  readDeviceCredentials,
} from "@/features/devices/server/remote-maintenance-http";
import { jsonError } from "@/lib/http/json-response";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Check-in perangkat firmware v2: perangkat melapor apa yang sedang ia jalankan
// dan menerima perintah pemeliharaan (setelan baru atau pembaruan program).
// Badan permintaan dan jawaban: teks kunci=nilai (lihat domain/remote-maintenance.ts).
// Kontrak /api/ingest tidak berubah.
export async function POST(request: Request) {
  const guarded = await guardDeviceRequest(request, {
    scope: "device-check-in",
    limit: 20,
  });
  if (guarded) return guarded;

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (declaredLength > CHECK_IN_TEXT_MAX_BYTES) {
    return jsonError("Laporan check-in terlalu besar.", 413);
  }
  const body = new Uint8Array(await request.arrayBuffer());
  if (body.byteLength > CHECK_IN_TEXT_MAX_BYTES) {
    return jsonError("Laporan check-in terlalu besar.", 413);
  }

  const credentials = readDeviceCredentials(request.headers);
  if (!credentials) return jsonError("Device key tidak valid.", 401);

  const parsed = parseCheckInReport(
    new TextDecoder("utf-8", { fatal: false }).decode(body),
  );
  if (!parsed.ok) return jsonError(parsed.error, 400);

  try {
    const reply = await processDeviceCheckIn({
      ...credentials,
      report: parsed.report,
    });
    // Content-Length wajib: firmware membaca jawaban hanya bila ukurannya
    // diketahui dan kecil (tidak pernah membaca tanpa batas).
    const bytes = new TextEncoder().encode(reply);
    return new Response(bytes, {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
        "Content-Length": String(bytes.byteLength),
        "Content-Type": "text/plain; charset=utf-8",
      },
    });
  } catch (error) {
    return deviceErrorResponse(error, "Gagal memproses check-in.");
  }
}

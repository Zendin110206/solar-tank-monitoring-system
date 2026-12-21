import { assertValidAdminActionCsrf } from "@/features/auth/server/auth-csrf";
import { getCurrentSessionUser } from "@/features/auth/server/auth-session";
import { getFirmwareImageMaxBytes } from "@/features/devices/server/firmware-image-store";
import { FirmwareSigningKeyError } from "@/features/devices/server/firmware-signing-key";
import {
  RemoteMaintenanceError,
  registerFirmwareImage,
} from "@/features/devices/server/remote-maintenance-service";
import { getMonitoringStorageDriver } from "@/features/monitoring/server/monitoring-storage";
import { jsonError, jsonOk } from "@/lib/http/json-response";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Unggah program pembaruan (sudah ditandatangani pengembang) untuk SATU
// perangkat, lalu jadikan target pembaruannya. Hanya admin.
//
// Rute ini punya batas ukuran sendiri karena aksi admin biasa dibatasi 64 KB.
// Gerbang backend (src/proxy.ts) tetap memeriksa kunci relay dan Origin web
// sebelum sampai di sini; di sini diperiksa sesi admin dan token CSRF.
// Multipart: image (berkas), requestId, release, sha256, csrfToken.
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function POST(request: Request) {
  if (getMonitoringStorageDriver() !== "mysql") {
    return jsonError("Pemeliharaan jarak jauh butuh penyimpanan MySQL.", 503);
  }
  const user = await getCurrentSessionUser();
  if (!user) return jsonError("Sesi berakhir. Masuk lagi.", 401);
  if (user.role !== "admin") return jsonError("Hanya admin.", 403);

  let maxBytes: number;
  try {
    maxBytes = getFirmwareImageMaxBytes();
  } catch {
    return jsonError("Batas ukuran image di server belum benar.", 503);
  }
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (declaredLength > maxBytes + MULTIPART_OVERHEAD_BYTES) {
    return jsonError("Ukuran image di luar batas.", 413);
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return jsonError("Isi unggahan tidak valid.", 400);
  }
  try {
    assertValidAdminActionCsrf({ formData, sessionId: user.sessionId });
  } catch {
    return jsonError(
      "Sesi admin tidak valid. Muat ulang halaman lalu coba lagi.",
      403,
    );
  }

  const file = formData.get("image");
  if (!(file instanceof Blob) || file.size === 0) {
    return jsonError("Pilih berkas program (.bin bertanda tangan).", 400);
  }
  if (file.size > maxBytes) {
    return jsonError("Ukuran image di luar batas.", 413);
  }

  try {
    const result = await registerFirmwareImage({
      adminUserId: user.id,
      requestId: text(formData, "requestId"),
      image: Buffer.from(await file.arrayBuffer()),
      release: text(formData, "release"),
      expectedSha256: text(formData, "sha256"),
    });
    return jsonOk(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof RemoteMaintenanceError) {
      return jsonError(error.message, error.status);
    }
    if (error instanceof FirmwareSigningKeyError) {
      return jsonError(error.message, 503);
    }
    return jsonError("Image belum bisa disimpan. Coba lagi.", 500);
  }
}

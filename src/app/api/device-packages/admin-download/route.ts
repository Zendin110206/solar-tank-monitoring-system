import { assertValidAdminActionCsrf } from "@/features/auth/server/auth-csrf";
import { getCurrentSessionUser } from "@/features/auth/server/auth-session";
import {
  createPackageError,
  createPackageResponse,
} from "@/features/devices/server/device-package-http";
import { downloadDevicePackageForAdmin } from "@/features/devices/server/device-request-service";
import { getMonitoringStorageDriver } from "@/features/monitoring/server/monitoring-storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Mengunduh paket terbaru satu pengajuan dari halaman admin. POST, karena unduhan
// juga menandai paketnya terunduh; tidak ada token di alamat atau riwayat browser.
// Formulir: requestId, csrfToken.
export async function POST(request: Request) {
  if (getMonitoringStorageDriver() !== "mysql") {
    return createPackageError("Unduh paket memerlukan penyimpanan MySQL.", 503);
  }

  const user = await getCurrentSessionUser();
  if (!user) return createPackageError("Sesi berakhir. Masuk lagi.", 401);
  if (user.role !== "admin") return createPackageError("Hanya admin.", 403);

  const formData = await request.formData().catch(() => null);
  const requestId = formData?.get("requestId");

  if (!formData || typeof requestId !== "string" || !requestId.trim()) {
    return createPackageError("Pengajuan tidak disebutkan.", 400);
  }

  try {
    assertValidAdminActionCsrf({ formData, sessionId: user.sessionId });
  } catch {
    return createPackageError(
      "Sesi admin tidak valid. Muat ulang halaman lalu coba lagi.",
      403,
    );
  }

  return createPackageResponse(
    await downloadDevicePackageForAdmin({
      adminUserId: user.id,
      requestId: requestId.trim(),
    }),
  );
}

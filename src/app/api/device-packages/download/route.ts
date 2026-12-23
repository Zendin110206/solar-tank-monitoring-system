import {
  createPackageError,
  createPackageResponse,
} from "@/features/devices/server/device-package-http";
import { downloadDevicePackage } from "@/features/devices/server/device-request-service";
import { getMonitoringStorageDriver } from "@/features/monitoring/server/monitoring-storage";
import { htmlMessage, wantsHtml } from "@/lib/http/html-message";

export const runtime = "nodejs";

// Tautan di email. Yang membukanya orang, jadi penolakannya berupa halaman kecil
// dengan langkah berikutnya, bukan JSON.
function refuse(request: Request, reason: string, status: number) {
  return wantsHtml(request)
    ? htmlMessage({
        link: { href: "/dashboard/devices/request", label: "Buka FTM" },
        message: `${reason} Minta admin mengirim ulang tautannya, atau mengunduh paketnya dari halaman Tinjau Pengajuan.`,
        status,
        title: "Paketnya belum bisa diunduh",
      })
    : createPackageError(reason, status);
}

export async function GET(request: Request) {
  if (getMonitoringStorageDriver() !== "mysql") {
    return refuse(request, "Server ini belum memakai database MySQL.", 503);
  }

  const token = new URL(request.url).searchParams.get("token") ?? "";

  try {
    const result = await downloadDevicePackage(token);

    return result.ok
      ? createPackageResponse(result)
      : refuse(request, result.message, result.status);
  } catch {
    return refuse(request, "Database server belum siap.", 503);
  }
}

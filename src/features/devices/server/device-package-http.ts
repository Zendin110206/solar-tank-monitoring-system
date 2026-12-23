import "server-only";

import { NextResponse } from "next/server";

import type { DownloadDevicePackageResult } from "./repositories/device-requests/types";

// Jawaban kedua rute unduh paket (tautan email dan halaman admin). Paketnya memuat
// kunci perangkat, jadi tidak boleh disimpan di cache mana pun.

function sanitizeAttachmentFilename(value: string): string {
  return (
    value
      .trim()
      .replace(/[^\w.-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 180) || "solartank-device-firmware.zip"
  );
}

export function createPackageError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { headers: { "Cache-Control": "no-store" }, status },
  );
}

export function createPackageResponse(result: DownloadDevicePackageResult) {
  if (!result.ok) {
    return createPackageError(result.message, result.status);
  }

  return new NextResponse(new Blob([new Uint8Array(result.content)]), {
    headers: {
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="${sanitizeAttachmentFilename(result.filename)}"`,
      "Content-Type": result.contentType,
      "X-Content-Type-Options": "nosniff",
    },
    status: 200,
  });
}

import "server-only";
import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@/lib/config/server-env";

const DEVICE_ROUTES = new Set([
  "/api/ingest",
  "/api/device-maintenance/check-in",
  "/api/device-maintenance/firmware",
]);

function deny(status: number) {
  return NextResponse.json(
    { ok: false, error: "Akses backend tidak tersedia." },
    {
      status,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

/** Network gate only. Each API/query/action must also validate the user and role. */
export function authorizeBackendRequest(
  request: NextRequest,
): NextResponse | null {
  const path = request.nextUrl.pathname;
  // Rute perangkat: perangkat bicara langsung ke backend dengan kunci perangkatnya
  // sendiri (bukan lewat relay web), jadi tidak memakai kunci relay.
  if (DEVICE_ROUTES.has(path) || path === "/api/health") return null;
  if (!path.startsWith("/api/")) return deny(404);
  const expected = serverEnv.FTM_RELAY_SECRET?.trim();
  if (!expected || expected.length < 32) return deny(503);
  const supplied = request.headers.get("x-ftm-relay-key") ?? "";
  const left = Buffer.from(supplied);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right))
    return deny(401);
  const originExempt =
    path === "/api/internal/query" || path === "/api/auth/telegram/webhook";
  if (!["GET", "HEAD", "OPTIONS"].includes(request.method) && !originExempt) {
    try {
      const allowed = new URL(serverEnv.APP_BASE_URL ?? "").origin;
      if (request.headers.get("origin") !== allowed) return deny(403);
    } catch {
      return deny(503);
    }
  }
  return null;
}

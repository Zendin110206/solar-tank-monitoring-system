import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { backendFetch, getBackendConnection } from "./transport";

const allowedRoutes = [
  /^\/api\/auth\/(?:login(?:\/verify-otp)?|logout|me|register-request|sessions(?:\/revoke)?|password\/(?:forgot|reset|change)|email\/(?:verify|resend-verification)|telegram\/(?:webhook|bind\/start))$/,
  /^\/api\/helpdesk\/(?:session|messages)$/,
  /^\/api\/dashboard\/overview$/,
  /^\/api\/tanks\/[^/]+(?:\/readings(?:\/export)?)?$/,
  /^\/api\/device-packages\/download$/,
  /^\/api\/(?:ready|health)$/,
];

function getBrowserOrigin(request: NextRequest): string {
  // Next.js may normalize loopback hosts internally. Preserve the browser host.
  const host = request.headers.get("host") ?? request.nextUrl.host;
  const forwardedProtocol = request.headers.get("x-forwarded-proto");
  const protocol =
    forwardedProtocol === "https" || forwardedProtocol === "http"
      ? `${forwardedProtocol}:`
      : request.nextUrl.protocol;
  return new URL(`${protocol}//${host}`).origin;
}

export async function relayApi(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (!allowedRoutes.some((pattern) => pattern.test(path)))
    return NextResponse.json({ ok: false }, { status: 404 });
  if (
    !["GET", "HEAD", "OPTIONS"].includes(request.method) &&
    path !== "/api/auth/telegram/webhook"
  ) {
    if (request.headers.get("origin") !== getBrowserOrigin(request)) {
      return NextResponse.json(
        { ok: false, error: "Origin permintaan tidak valid." },
        { status: 403 },
      );
    }
  }
  try {
    const body = ["GET", "HEAD"].includes(request.method)
      ? undefined
      : new Uint8Array(await request.arrayBuffer());
    if (body && body.byteLength > 65536)
      return NextResponse.json({ ok: false }, { status: 413 });
    const response = await backendFetch(
      path + request.nextUrl.search,
      request.headers,
      { method: request.method, body },
    );
    const headers = new Headers({ "Cache-Control": "no-store" });
    // fetch decompresses responses; never forward content-encoding or content-length.
    for (const name of ["content-type", "content-disposition", "retry-after"]) {
      const value = response.headers.get(name);
      if (value) headers.set(name, value);
    }
    for (const cookie of response.headers.getSetCookie())
      headers.append("set-cookie", cookie);
    const location = response.headers.get("location");
    if (location) {
      const backend = getBackendConnection().url;
      const target = new URL(location, backend);
      if (
        target.origin !== backend.origin &&
        target.origin !== getBrowserOrigin(request)
      )
        throw new Error("Redirect backend tidak valid.");
      headers.set(
        "location",
        new URL(
          target.pathname + target.search,
          getBrowserOrigin(request),
        ).toString(),
      );
    }
    const empty =
      request.method === "HEAD" || [204, 205, 304].includes(response.status);
    return new NextResponse(empty ? null : response.body, {
      status: response.status,
      headers,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Backend belum tersedia. Coba lagi beberapa saat." },
      {
        status: 503,
        headers: { "Cache-Control": "no-store", "Retry-After": "30" },
      },
    );
  }
}

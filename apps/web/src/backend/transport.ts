import "server-only";
import { serverEnv } from "@/lib/config/server-env";

export function getBackendConnection() {
  const url = new URL(serverEnv.FTM_BACKEND_URL ?? "http://127.0.0.1:3001");
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/" ||
    (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) ||
    (serverEnv.NODE_ENV === "production" && !serverEnv.FTM_BACKEND_URL)
  ) {
    throw new Error("Alamat backend belum dikonfigurasi dengan benar.");
  }
  const secret = serverEnv.FTM_RELAY_SECRET?.trim();
  if (!secret || secret.length < 32)
    throw new Error("Koneksi backend belum dikonfigurasi.");
  return { url, secret };
}

/** Only a fixed backend origin and relative API paths; never follow upstream redirects. */
export async function backendFetch(
  path: string,
  incoming: Headers,
  options: {
    method?: string;
    body?: string | Uint8Array;
  } = {},
) {
  if (!path.startsWith("/api/") || path.includes("\\") || path.includes("#"))
    throw new Error("Path backend tidak valid.");
  const { url, secret } = getBackendConnection();
  const target = new URL(path, url);
  if (target.origin !== url.origin)
    throw new Error("Origin backend tidak valid.");
  const headers = new Headers();
  for (const name of [
    "accept",
    "content-type",
    "cookie",
    "user-agent",
    "origin",
    "x-telegram-bot-api-secret-token",
    "x-solar-tank-readiness-token",
    "authorization",
  ]) {
    const value = incoming.get(name);
    if (value) headers.set(name, value);
  }
  // Vercel overwrites its own client IP header. Do not trust arbitrary relay headers.
  const ip = incoming.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  headers.set("x-forwarded-for", ip || "127.0.0.1");
  headers.set("x-ftm-relay-key", secret);
  const pathname = incoming.get("x-solar-tank-pathname");
  if (pathname?.startsWith("/dashboard")) {
    headers.set("x-solar-tank-pathname", pathname);
    headers.set(
      "x-solar-tank-search",
      incoming.get("x-solar-tank-search") ?? "",
    );
  }
  return fetch(target, {
    method: options.method ?? "GET",
    headers,
    body: options.body as BodyInit | undefined,
    redirect: "manual",
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
}

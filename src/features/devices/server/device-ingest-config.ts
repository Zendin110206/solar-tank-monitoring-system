import "server-only";
import { serverEnv } from "@/lib/config/server-env";

export function getDeviceIngestBaseUrl(legacyBaseUrl: string): string {
  const value = serverEnv.DEVICE_INGEST_BASE_URL?.trim();
  if (!value) return legacyBaseUrl;
  const url = new URL(value);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      "Alamat ingest perangkat harus berupa origin HTTPS yang valid.",
    );
  }
  return url.origin;
}

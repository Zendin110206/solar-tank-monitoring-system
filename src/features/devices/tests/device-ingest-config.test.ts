import { afterEach, expect, it, vi } from "vitest";
import { getDeviceIngestBaseUrl } from "../server/device-ingest-config";
afterEach(() => vi.unstubAllEnvs());
it("separates the firmware destination from frontend email links", () => {
  vi.stubEnv("DEVICE_INGEST_BASE_URL", "https://api.example.test/");
  expect(getDeviceIngestBaseUrl("https://web.example.test")).toBe(
    "https://api.example.test",
  );
});
it("preserves legacy package generation when no override is supplied", () => {
  vi.stubEnv("DEVICE_INGEST_BASE_URL", "");
  expect(getDeviceIngestBaseUrl("https://legacy.example")).toBe(
    "https://legacy.example",
  );
});
it("rejects insecure or credential-bearing device destinations", () => {
  for (const value of [
    "http://server.example",
    "https://user:password@server.example",
    "https://server.example/path",
  ]) {
    vi.stubEnv("DEVICE_INGEST_BASE_URL", value);
    expect(() => getDeviceIngestBaseUrl("https://legacy.example")).toThrow();
  }
});

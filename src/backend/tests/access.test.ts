import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { authorizeBackendRequest } from "../access";

afterEach(() => vi.unstubAllEnvs());
const secret = "test-relay-key-with-at-least-32-characters";
function request(
  path: string,
  headers: Record<string, string> = {},
  method = "GET",
) {
  return new NextRequest(`http://localhost:3001${path}`, { method, headers });
}
describe("backend network boundary", () => {
  it("preserves direct device ingest without a relay credential", () => {
    expect(
      authorizeBackendRequest(request("/api/ingest", {}, "POST")),
    ).toBeNull();
  });
  it("lets device maintenance routes through without a relay credential", () => {
    // Perangkat memakai kunci perangkatnya sendiri; route itu yang memeriksanya.
    expect(
      authorizeBackendRequest(
        request("/api/device-maintenance/check-in", {}, "POST"),
      ),
    ).toBeNull();
    expect(
      authorizeBackendRequest(request("/api/device-maintenance/firmware")),
    ).toBeNull();
    // Rute lain di bawah prefiks yang sama tetap butuh kunci relay.
    expect(
      authorizeBackendRequest(request("/api/device-maintenance/images"))
        ?.status,
    ).toBe(503);
  });
  it("fails closed for internal APIs when the key is absent or wrong", () => {
    expect(
      authorizeBackendRequest(request("/api/internal/query"))?.status,
    ).toBe(503);
    vi.stubEnv("FTM_RELAY_SECRET", secret);
    expect(authorizeBackendRequest(request("/api/auth/me"))?.status).toBe(401);
    expect(
      authorizeBackendRequest(
        request("/api/auth/me", { "x-ftm-relay-key": "wrong" }),
      )?.status,
    ).toBe(401);
  });
  it("requires the configured web origin for browser mutations", () => {
    vi.stubEnv("FTM_RELAY_SECRET", secret);
    vi.stubEnv("APP_BASE_URL", "https://web.example.test");
    const headers = {
      "x-ftm-relay-key": secret,
      origin: "https://evil.example",
    };
    expect(
      authorizeBackendRequest(request("/api/auth/logout", headers, "POST"))
        ?.status,
    ).toBe(403);
    expect(
      authorizeBackendRequest(
        request("/api/internal/action", { "x-ftm-relay-key": secret }, "POST"),
      )?.status,
    ).toBe(403);
    headers.origin = "https://web.example.test";
    expect(
      authorizeBackendRequest(request("/api/auth/logout", headers, "POST")),
    ).toBeNull();
  });
  it("never exposes backend pages even with a valid key", () => {
    vi.stubEnv("FTM_RELAY_SECRET", secret);
    expect(
      authorizeBackendRequest(
        request("/dashboard", { "x-ftm-relay-key": secret }),
      )?.status,
    ).toBe(404);
  });
});

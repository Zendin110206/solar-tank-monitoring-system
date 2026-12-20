import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const session = vi.hoisted(() => vi.fn());
vi.mock("@/features/auth/server/auth-session", () => ({
  getCurrentSessionUser: session,
}));
import { POST } from "@/app/api/internal/action/route";

const key = "test-relay-key-with-at-least-32-characters";
function request(name: string, fields: string[][] = [], secret = key) {
  return new NextRequest("http://localhost:3001/api/internal/action", {
    method: "POST",
    headers: {
      "x-ftm-relay-key": secret,
      origin: "https://web.example.test",
      "content-type": "application/json",
    },
    body: JSON.stringify({ name, fields }),
  });
}
beforeEach(() => {
  session.mockReset();
  vi.stubEnv("FTM_RELAY_SECRET", key);
  vi.stubEnv("APP_BASE_URL", "https://web.example.test");
});
afterEach(() => vi.unstubAllEnvs());
describe("action transport authorization", () => {
  it("rejects a wrong relay key before consulting the session", async () => {
    expect(
      (await POST(request("users.deleteAuthUserAction", [], "wrong"))).status,
    ).toBe(401);
    expect(session).not.toHaveBeenCalled();
  });
  it("rejects an expired user session", async () => {
    session.mockResolvedValue(null);
    expect(
      (await POST(request("profile.updateCurrentUserProfileAction"))).status,
    ).toBe(401);
  });
  it("rejects ordinary users calling admin operations", async () => {
    session.mockResolvedValue({
      id: "user-a",
      role: "user",
      sessionId: "session-a",
    });
    for (const name of [
      "users.deleteAuthUserAction",
      "dashboard.resetAllDashboardReadingsAction",
      "devices.approveDeviceRequestAction",
      "devices.prepareFirmwareChangePackageAction",
    ]) {
      expect((await POST(request(name))).status).toBe(403);
    }
  });
  it("keeps the original admin CSRF check inside the backend action", async () => {
    session.mockResolvedValue({
      id: "admin-a",
      role: "admin",
      sessionId: "admin-session",
    });
    const response = await POST(
      request("dashboard.resetAllDashboardReadingsAction", [
        ["csrfToken", "wrong"],
      ]),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      ok: true,
      data: {
        status: "error",
        message: "Sesi admin tidak valid. Muat ulang halaman lalu coba lagi.",
      },
    });
  });
  it("rejects functions outside the action allowlist", async () => {
    session.mockResolvedValue({
      id: "admin-a",
      role: "admin",
      sessionId: "admin-session",
    });
    expect((await POST(request("__proto__"))).status).toBe(400);
  });
});

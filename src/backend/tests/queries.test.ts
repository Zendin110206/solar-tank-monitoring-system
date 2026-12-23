import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  listSessions: vi.fn(),
  listRequests: vi.fn(),
  directory: vi.fn(),
  readings: vi.fn(),
  tankHistory: vi.fn(),
}));
vi.mock("@/features/auth/server/auth-session", () => ({
  getCurrentSessionUser: mocks.session,
}));
vi.mock("@/features/auth/server/auth-service", () => ({
  listCurrentUserSessions: mocks.listSessions,
}));
vi.mock("@/features/devices/server/device-request-service", () => ({
  listDeviceRequestsForUser: mocks.listRequests,
  listDeviceRequestsForAdmin: vi.fn(),
  listDeviceHardwareProfiles: vi.fn(),
}));
vi.mock("@/features/auth/server/user-admin-service", () => ({
  listAuthUsersForAdmin: mocks.directory,
  listPendingAccessRequests: vi.fn(),
}));
import { executeWebQuery } from "../queries";
vi.mock("@/features/monitoring/server/monitoring-storage", () => ({
  getMonitoringStorageDriver: vi.fn(),
  getTankChartHistory: mocks.tankHistory,
  listLatestMonitoringReadingsByTankWithSource: vi.fn(),
  listMonitoringReadingsForTank: mocks.readings,
  listMonitoringReadingsForTankInRange: vi.fn(),
}));

beforeEach(() => vi.resetAllMocks());
describe("query authorization on the PC", () => {
  it("rejects anonymous reads and non-admin access to admin data", async () => {
    mocks.session.mockResolvedValue(null);
    await expect(executeWebQuery("reference", [])).rejects.toMatchObject({
      status: 401,
    });
    mocks.session.mockResolvedValue({
      id: "user-a",
      role: "user",
      sessionId: "session-a",
    });
    for (const name of [
      "users",
      "audit",
      "csrf",
      "deviceRequestsAdmin",
      "firmwareTemplates",
      "deviceFirmwareStatus",
    ]) {
      await expect(executeWebQuery(name, [])).rejects.toMatchObject({
        status: 403,
      });
    }
    expect(mocks.directory).not.toHaveBeenCalled();
  });
  it("uses the session identity even if the frontend supplies another user", async () => {
    const user = { id: "user-a", role: "user", sessionId: "session-a" };
    mocks.session.mockResolvedValue(user);
    await executeWebQuery("sessions", [{ user: { id: "user-b" } }]);
    await executeWebQuery("deviceRequestsUser", ["user-b"]);
    expect(mocks.listSessions).toHaveBeenCalledWith({ user });
    expect(mocks.listRequests).toHaveBeenCalledWith("user-a");
  });
  it("preserves ordinary users' access to tank history in the simplified dashboard", async () => {
    mocks.session.mockResolvedValue({
      id: "user-a",
      role: "user",
      sessionId: "session-a",
    });
    mocks.readings.mockResolvedValue([]);
    expect(await executeWebQuery("readings", ["tank-a"])).toEqual([]);
    expect(mocks.readings).toHaveBeenCalledWith("tank-a", undefined);
  });
  it("sends the short chart history to every signed-in user, but to nobody else", async () => {
    const history = { day: [], month: [], week: [] };
    mocks.tankHistory.mockResolvedValue(history);
    mocks.session.mockResolvedValue(null);
    await expect(
      executeWebQuery("tankHistory", ["tank-a"]),
    ).rejects.toMatchObject({ status: 401 });
    expect(mocks.tankHistory).not.toHaveBeenCalled();

    mocks.session.mockResolvedValue({
      id: "user-a",
      role: "user",
      sessionId: "session-a",
    });
    expect(await executeWebQuery("tankHistory", ["tank-a"])).toBe(history);
    expect(mocks.tankHistory).toHaveBeenCalledWith("tank-a");
    await expect(executeWebQuery("tankHistory", [""])).rejects.toMatchObject({
      status: 400,
    });
  });
  it("rejects unknown queries and malformed ranges", async () => {
    mocks.session.mockResolvedValue({
      id: "user-a",
      role: "admin",
      sessionId: "session-a",
    });
    await expect(executeWebQuery("deleteAllUsers", [])).rejects.toMatchObject({
      status: 404,
    });
    await expect(
      executeWebQuery("readingsRange", [
        { tankId: "tank-a", start: "invalid", end: "tomorrow" },
      ]),
    ).rejects.toMatchObject({ status: 400 });
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
const listReference = vi.hoisted(() => vi.fn());
vi.mock("../server/repositories/mysql-reference-repository", () => ({
  listMonitoringReferenceFromMysql: listReference,
}));
import { getMonitoringReferenceDataWithSource } from "../server/monitoring-registry";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
describe("fresh MySQL installation", () => {
  it("renders an empty registry before the first device is provisioned, without demo fallback", async () => {
    vi.stubEnv("SOLAR_TANK_STORAGE_DRIVER", "mysql");
    listReference.mockResolvedValue({ sites: [], tanks: [], devices: [] });
    const result = await getMonitoringReferenceDataWithSource();
    expect(result.reference).toEqual({ sites: [], tanks: [], devices: [] });
    expect(result.source).toMatchObject({
      configuredDriver: "mysql",
      activeDriver: "mysql",
      isFallback: false,
    });
  });
  it("still rejects an incomplete, partially populated registry", async () => {
    vi.stubEnv("SOLAR_TANK_STORAGE_DRIVER", "mysql");
    listReference.mockResolvedValue({
      sites: [{ id: "site-incomplete" }],
      tanks: [],
      devices: [],
    });
    await expect(getMonitoringReferenceDataWithSource()).rejects.toThrow(
      "belum lengkap",
    );
  });
});

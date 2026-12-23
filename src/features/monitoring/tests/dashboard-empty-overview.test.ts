import { describe, expect, it } from "vitest";
import { buildDashboardOverview } from "../domain/dashboard-view-model";
import { mockSites } from "../data/mock-sites";

describe("dashboard with no registered devices", () => {
  it("returns zero totals and no latest site or fabricated trend for a fresh database", () => {
    const overview = buildDashboardOverview({
      now: new Date("2026-11-24T00:00:00Z"),
      sites: [],
      tanks: [],
      devices: [],
      readings: [],
    });
    expect(overview.rows).toEqual([]);
    expect(overview.priorityRows).toEqual([]);
    expect(overview.latestRow).toBeNull();
    expect(overview.summary).toMatchObject({
      totalSites: 0,
      totalTanks: 0,
      criticalTanks: 0,
      warningTanks: 0,
      onlineDevices: 0,
      delayedDevices: 0,
      offlineDevices: 0,
      syncLabel: "Belum ada data",
    });
    expect(overview.healthCards.every((card) => card.value === "0")).toBe(true);
    expect(
      overview.healthSegments.every((segment) => segment.width === "0%"),
    ).toBe(true);
  });
  it("keeps the latest registered site and no fabricated trend for populated data", () => {
    const overview = buildDashboardOverview();
    expect(overview.rows.length).toBeGreaterThan(0);
    expect(overview.latestRow).not.toBeNull();
    expect(overview.rows).toContain(overview.latestRow);
    // Grafik memakai riwayat tersimpan, bukan angka karangan dari satu bacaan.
    expect(overview).not.toHaveProperty("trendBars");
  });
  it("still rejects a partial registry that cannot produce a monitoring row", () => {
    expect(() =>
      buildDashboardOverview({
        sites: mockSites,
        tanks: [],
        devices: [],
        readings: [],
      }),
    ).toThrow("Dashboard overview requires at least one monitoring row.");
  });
});

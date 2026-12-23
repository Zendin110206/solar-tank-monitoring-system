import { describe, expect, it } from "vitest";
import { mockSites } from "../data/mock-sites";
import { mockTanks } from "../data/mock-tanks";
import { buildDashboardOverview } from "../domain/dashboard-view-model";
import { normalizeCatPayload } from "../domain/normalize-reading";

describe("dashboard overview view model", () => {
  it("builds dashboard rows from monitoring mock data", () => {
    const overview = buildDashboardOverview({
      now: new Date("2026-06-25T07:45:00.000Z"),
    });
    const tph = overview.rows.find((row) => row.code === "CONTOH-A");

    expect(overview.summary.totalSites).toBe(5);
    expect(overview.summary.totalTanks).toBe(5);
    expect(overview.rows).toHaveLength(5);
    expect(overview.rows.some((row) => row.code === "CONTOH-E")).toBe(true);
    expect(tph).toMatchObject({
      latitude: undefined,
      longitude: undefined,
    });
  });

  it("preserves explicitly supplied coordinates independently of example locations", () => {
    const overview = buildDashboardOverview({
      now: new Date("2026-06-25T07:45:00.000Z"),
      sites: mockSites.map((site) => ({
        ...site,
        latitude: 10,
        longitude: 20,
      })),
    });

    expect(overview.rows).toHaveLength(5);
    for (const row of overview.rows) {
      expect(row).toMatchObject({
        latitude: 10,
        longitude: 20,
        left: "50%",
        top: "50%",
      });
    }
  });

  it("calculates status from runtime, level, and device freshness", () => {
    const overview = buildDashboardOverview({
      now: new Date("2026-06-25T07:45:00.000Z"),
    });

    const tph = overview.rows.find((row) => row.code === "CONTOH-A");
    const jto = overview.rows.find((row) => row.code === "CONTOH-C");
    const skp = overview.rows.find((row) => row.code === "CONTOH-D");

    expect(tph?.status).toBe("online");
    expect(jto?.status).toBe("critical");
    expect(skp?.status).toBe("offline");
  });

  it("builds priority rows without hardcoding site order in the page", () => {
    const overview = buildDashboardOverview({
      now: new Date("2026-06-25T07:45:00.000Z"),
    });

    expect(overview.priorityRows.length).toBeGreaterThan(0);
    expect(overview.priorityRows.every((row) => row.status !== "online")).toBe(
      true,
    );
  });

  it("builds health cards and trend bars for dashboard display", () => {
    const overview = buildDashboardOverview({
      now: new Date("2026-06-25T07:45:00.000Z"),
    });

    expect(overview.healthCards).toHaveLength(4);
    expect(overview.healthSegments).toHaveLength(4);
  });

  it("uses the newest received reading for the detail overview card", () => {
    const overview = buildDashboardOverview({
      now: new Date("2026-06-25T08:10:00.000Z"),
      readings: [
        {
          id: "reading-old-tph",
          deviceId: "device-tph-main",
          tankId: "tank-tph-main",
          measuredAt: "2026-06-25T07:30:00.000Z",
          receivedAt: "2026-06-25T07:30:03.000Z",
          sensorDistanceCm: 40,
          fuelHeightCm: 110,
          volumeLiter: 3600,
          fillPercent: 72,
          runtimeHour: 144,
        },
        {
          id: "reading-new-jto",
          deviceId: "device-jto-main",
          tankId: "tank-jto-main",
          measuredAt: "2026-06-25T08:00:00.000Z",
          receivedAt: "2026-06-25T08:00:05.000Z",
          sensorDistanceCm: 130,
          fuelHeightCm: 20,
          volumeLiter: 700,
          fillPercent: 14,
          runtimeHour: 28,
        },
      ],
    });

    expect(overview.latestRow).toMatchObject({ code: "CONTOH-C" });
  });

  it("keeps registered tanks visible even before their first reading arrives", () => {
    const overview = buildDashboardOverview({
      now: new Date("2026-06-25T08:10:00.000Z"),
      readings: [
        {
          id: "reading-new-tph",
          deviceId: "device-tph-main",
          tankId: "tank-tph-main",
          measuredAt: "2026-06-25T08:00:00.000Z",
          receivedAt: "2026-06-25T08:00:05.000Z",
          sensorDistanceCm: 40,
          fuelHeightCm: 110,
          volumeLiter: 3600,
          fillPercent: 72,
          runtimeHour: 144,
        },
      ],
    });

    const noDataSite = overview.rows.find((row) => row.code === "CONTOH-B");

    expect(overview.rows).toHaveLength(5);
    expect(noDataSite).toMatchObject({
      status: "offline",
      fillPercent: 0,
      volumeLiter: 0,
      updateLabel: "belum ada data",
    });
  });

  it("marks dashboard row as warning when payload config needs review", () => {
    const overview = buildDashboardOverview({
      now: new Date("2026-06-28T05:18:12.000Z"),
      readings: [
        {
          id: "reading-config-mismatch",
          deviceId: "device-tph-main",
          tankId: "tank-tph-main",
          measuredAt: "2026-06-28T05:17:57.000Z",
          receivedAt: "2026-06-28T05:18:00.000Z",
          sensorDistanceCm: 10.2,
          fuelHeightCm: 49.8,
          volumeLiter: 448.2,
          fillPercent: 83,
          runtimeHour: 17.93,
          rawPayload: {
            tank_shape: "rectangular",
            capacity_liter: 540,
            length_cm: 150,
            width_cm: 60,
            height_cm: 60,
            sensor_mount_height_cm: 60,
            consumption_liter_per_hour: 25,
          },
        },
      ],
    });

    const tph = overview.rows.find((row) => row.code === "CONTOH-A");

    expect(tph).toMatchObject({
      status: "warning",
      configStatus: "config_mismatch",
      configNeedsReview: true,
      configSummary: "Config mismatch perlu review",
      consumptionLiterPerHour: 25,
    });
    expect(tph?.note).toContain("Config mismatch perlu review");
  });

  it("menghitung bacaan tidak wajar sebagai perlu ditindak, bukan sebagai tangki penuh", () => {
    const now = new Date("2026-12-24T03:00:00.000Z");
    const read = (
      tankId: string,
      payload: Record<string, unknown>,
      minutesAgo = 0,
    ) =>
      normalizeCatPayload({
        payload,
        receivedAt: new Date(now.getTime() - minutesAgo * 60_000),
        tank: mockTanks.find((tank) => tank.id === tankId)!,
      });
    const overview = buildDashboardOverview({
      now,
      readings: [
        // Sungguh penuh: sensornya mengukur tepat di garis penuh.
        read("tank-tph-main", { distance: 0, raw: { distance_raw_cm: 10 } }),
        read("tank-psn-main", { distance: 10 }),
        read("tank-nja-main", { distance: -5 }),
        read("tank-jto-main", { distance: 145 }),
        read("tank-skp-main", { distance: 0 }, 180),
      ],
    });
    const row = (code: string) =>
      overview.rows.find((item) => item.code === code);

    expect(row("CONTOH-A")).toMatchObject({
      fillPercent: 100,
      hasUnusualReading: false,
      note: "Isi 100%, cukup sekitar 200 jam.",
      status: "online",
    });
    expect(row("CONTOH-B")).toMatchObject({
      deviceStatus: "online",
      hasUnusualReading: true,
      note: "Bacaan tidak wajar, isi belum diketahui. Periksa sensor di lokasi.",
      runtimeStatus: "unknown",
      status: "warning",
    });
    expect(row("CONTOH-D")).toMatchObject({
      hasUnusualReading: true,
      note: "Bacaan tidak wajar, isi belum diketahui. Periksa sensor di lokasi. Alatnya juga berhenti mengirim, terakhir 3 jam lalu.",
      status: "offline",
    });
    // Tepat di bawah yang kritis, di atas yang cadangannya terbatas.
    expect(overview.priorityRows.map((item) => item.code)).toEqual([
      "CONTOH-C",
      "CONTOH-B",
      "CONTOH-D",
      "CONTOH-E",
    ]);
  });
});

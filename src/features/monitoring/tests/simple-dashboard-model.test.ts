import { describe, expect, it } from "vitest";
import {
  createSimpleDashboardSites,
  filterSimpleDashboardSites,
  getSimpleDashboardAreas,
  getSimpleDashboardRegionals,
  getSimpleDashboardSummary,
  getSimpleDashboardWilayahs,
  isLevelLow,
  SIMPLE_DASHBOARD_ALL_AREAS,
  SIMPLE_DASHBOARD_ALL_REGIONALS,
  SIMPLE_DASHBOARD_ALL_WILAYAHS,
  sortSimpleDashboardSites,
  type SimpleDashboardSite,
} from "../domain/simple-dashboard-model";
import type { DashboardMonitoringSite } from "../domain/dashboard-view-model";

const sites: SimpleDashboardSite[] = [
  {
    code: "CONTOH-T",
    name: "STO Contoh Dahlia",
    areaLabel: "Area Contoh Barat",
    regionalLabel: "TREG 5",
    wilayahLabel: "TIF 3",
    tankId: "tank-tph",
    tankShape: "horizontal-cylinder",
    connection: "online",
    hasReading: true,
    hasUnusualReading: false,
    fillPercent: 78,
    levelStatus: "safe",
    runtimeHour: 156,
    volumeLiter: 3900,
    capacityLiter: 5000,
    updateLabel: "2 menit lalu",
    lastReceivedAt: "2026-07-01T10:02:00.000Z",
    deviceId: "demo-tph-01",
  },
  {
    code: "CONTOH-N",
    name: "STO Contoh Bakung",
    areaLabel: "Area Contoh Timur",
    regionalLabel: "TREG 5",
    wilayahLabel: "TIF 3",
    tankId: "tank-nja",
    tankShape: "horizontal-cylinder",
    connection: "delayed",
    hasReading: true,
    hasUnusualReading: false,
    fillPercent: 7,
    levelStatus: "critical",
    runtimeHour: 14,
    volumeLiter: 350,
    capacityLiter: 5000,
    updateLabel: "4 menit lalu",
    lastReceivedAt: "2026-07-01T10:00:00.000Z",
    deviceId: "demo-nja-01",
  },
  {
    code: "CONTOH-S",
    name: "STO Contoh Cemara",
    areaLabel: "Area Contoh Barat",
    regionalLabel: "TREG 4",
    wilayahLabel: "TIF 3",
    tankId: "tank-skp",
    tankShape: "rectangular",
    connection: "offline",
    hasReading: true,
    hasUnusualReading: false,
    fillPercent: 64,
    levelStatus: "safe",
    runtimeHour: 128,
    volumeLiter: 3200,
    capacityLiter: 5000,
    updateLabel: "2 jam lalu",
    lastReceivedAt: "2026-07-01T08:00:00.000Z",
    deviceId: "demo-skp-01",
  },
];

describe("simple dashboard model", () => {
  it("meneruskan kapasitas, bentuk tangki, dan koordinat untuk kartu serta peta", () => {
    const rows: DashboardMonitoringSite[] = [
      {
        id: "site-tph-tank-tph",
        code: "CONTOH-T",
        name: "STO Contoh T",
        areaLabel: "Area demo",
        regionalLabel: "TREG 5",
        wilayahLabel: "TIF 3",
        tankId: "tank-tph",
        tank: "Tangki Contoh T",
        status: "online",
        deviceStatus: "online",
        runtimeStatus: "safe",
        operationalStatus: "safe",
        hasUnusualReading: false,
        fillPercent: 59,
        volumeLiter: 317,
        runtimeHour: 13,
        lastReceivedAt: "2026-07-01T10:02:00.000Z",
        updateLabel: "10 dtk lalu",
        deviceId: "demo-tph-01",
        signal: "-",
        left: "50%",
        top: "50%",
        latitude: -0.65,
        longitude: 100.9,
        note: "Data stabil.",
        consumptionLiterPerHour: 24,
        configStatus: "normal",
        configNeedsReview: false,
        configSummary: "Sesuai registry",
      },
    ];

    expect(
      createSimpleDashboardSites(
        rows,
        new Map([["tank-tph", 540]]),
        new Map([["tank-tph", "rectangular"]]),
        new Date("2026-07-01T10:02:10.000Z"),
      )[0],
    ).toMatchObject({
      capacityLiter: 540,
      connection: "online",
      fillPercent: 59,
      hasReading: true,
      levelStatus: "safe",
      updateLabel: "baru saja",
      tankShape: "rectangular",
      latitude: -0.65,
      longitude: 100.9,
      regionalLabel: "TREG 5",
      wilayahLabel: "TIF 3",
    });
  });

  it("membedakan terlambat, offline, dan belum pernah mengirim", () => {
    const base: DashboardMonitoringSite = {
      id: "site-a-tank-a",
      code: "CONTOH-A",
      name: "STO Contoh A",
      areaLabel: "Area demo",
      tankId: "tank-a",
      tank: "Tangki utama",
      status: "warning",
      deviceStatus: "delayed",
      runtimeStatus: "safe",
      operationalStatus: "warning",
      hasUnusualReading: false,
      fillPercent: 59,
      volumeLiter: 317,
      runtimeHour: 13,
      lastReceivedAt: "2026-07-01T10:00:00.000Z",
      updateLabel: "",
      deviceId: "demo-a-01",
      signal: "-",
      left: "50%",
      top: "50%",
      note: "",
      consumptionLiterPerHour: 24,
      configStatus: "normal",
      configNeedsReview: false,
      configSummary: "",
    };
    const result = createSimpleDashboardSites(
      [
        base,
        { ...base, deviceStatus: "offline" },
        {
          ...base,
          deviceStatus: "offline",
          fillPercent: 0,
          lastReceivedAt: "",
          volumeLiter: 0,
        },
      ],
      new Map(),
      new Map(),
      new Date("2026-07-01T10:03:30.000Z"),
    );

    expect(result.map((site) => site.connection)).toEqual([
      "delayed",
      "offline",
      "offline",
    ]);
    expect(result[0]?.updateLabel).toBe("3 mnt lalu");
    // Tanpa bacaan, 0% bukan hasil ukur: tidak dihitung sebagai isi rendah.
    expect(result[2]).toMatchObject({
      hasReading: false,
      updateLabel: "belum ada data",
    });
    expect(result.map(isLevelLow)).toEqual([false, false, false]);
  });

  it("menghitung semua, online, terlambat, offline, dan isi rendah", () => {
    expect(getSimpleDashboardSummary(sites)).toEqual({
      all: 3,
      online: 1,
      delayed: 1,
      offline: 1,
      low: 1,
      unusual: 0,
    });
  });

  it("mengambil daftar area unik untuk filter", () => {
    expect(getSimpleDashboardAreas(sites)).toEqual([
      "Area Contoh Barat",
      "Area Contoh Timur",
    ]);
  });

  it("mengambil daftar regional dan wilayah unik untuk filter nasional", () => {
    expect(getSimpleDashboardRegionals(sites)).toEqual(["TREG 4", "TREG 5"]);
    expect(getSimpleDashboardWilayahs(sites)).toEqual(["TIF 3"]);
  });

  it("memfilter berdasarkan kata kunci kode, nama, area, regional, wilayah, atau device", () => {
    expect(
      filterSimpleDashboardSites(sites, {
        query: "demo-nja",
        status: "all",
        area: SIMPLE_DASHBOARD_ALL_AREAS,
        regional: SIMPLE_DASHBOARD_ALL_REGIONALS,
        wilayah: SIMPLE_DASHBOARD_ALL_WILAYAHS,
      }).map((site) => site.code),
    ).toEqual(["CONTOH-N"]);

    expect(
      filterSimpleDashboardSites(sites, {
        query: "cemara",
        status: "all",
        area: SIMPLE_DASHBOARD_ALL_AREAS,
        regional: SIMPLE_DASHBOARD_ALL_REGIONALS,
        wilayah: SIMPLE_DASHBOARD_ALL_WILAYAHS,
      }).map((site) => site.code),
    ).toEqual(["CONTOH-S"]);

    expect(
      filterSimpleDashboardSites(sites, {
        query: "treg 4",
        status: "all",
        area: SIMPLE_DASHBOARD_ALL_AREAS,
        regional: SIMPLE_DASHBOARD_ALL_REGIONALS,
        wilayah: SIMPLE_DASHBOARD_ALL_WILAYAHS,
      }).map((site) => site.code),
    ).toEqual(["CONTOH-S"]);
  });

  it("memfilter status online, terlambat, offline, dan isi rendah", () => {
    expect(
      filterSimpleDashboardSites(sites, {
        query: "",
        status: "online",
        area: SIMPLE_DASHBOARD_ALL_AREAS,
        regional: SIMPLE_DASHBOARD_ALL_REGIONALS,
        wilayah: SIMPLE_DASHBOARD_ALL_WILAYAHS,
      }).map((site) => site.code),
    ).toEqual(["CONTOH-T"]);

    for (const status of ["delayed", "low"] as const) {
      expect(
        filterSimpleDashboardSites(sites, {
          query: "",
          status,
          area: SIMPLE_DASHBOARD_ALL_AREAS,
          regional: SIMPLE_DASHBOARD_ALL_REGIONALS,
          wilayah: SIMPLE_DASHBOARD_ALL_WILAYAHS,
        }).map((site) => site.code),
      ).toEqual(["CONTOH-N"]);
    }

    expect(
      filterSimpleDashboardSites(sites, {
        query: "",
        status: "offline",
        area: SIMPLE_DASHBOARD_ALL_AREAS,
        regional: SIMPLE_DASHBOARD_ALL_REGIONALS,
        wilayah: SIMPLE_DASHBOARD_ALL_WILAYAHS,
      }).map((site) => site.code),
    ).toEqual(["CONTOH-S"]);
  });

  it("memfilter area dari data registry, bukan hardcode", () => {
    expect(
      filterSimpleDashboardSites(sites, {
        query: "",
        status: "all",
        area: "Area Contoh Barat",
        regional: SIMPLE_DASHBOARD_ALL_REGIONALS,
        wilayah: SIMPLE_DASHBOARD_ALL_WILAYAHS,
      }).map((site) => site.code),
    ).toEqual(["CONTOH-T", "CONTOH-S"]);
  });

  it("memfilter regional dan wilayah dari data registry", () => {
    expect(
      filterSimpleDashboardSites(sites, {
        query: "",
        status: "all",
        area: SIMPLE_DASHBOARD_ALL_AREAS,
        regional: "TREG 5",
        wilayah: SIMPLE_DASHBOARD_ALL_WILAYAHS,
      }).map((site) => site.code),
    ).toEqual(["CONTOH-T", "CONTOH-N"]);

    expect(
      filterSimpleDashboardSites(sites, {
        query: "",
        status: "all",
        area: SIMPLE_DASHBOARD_ALL_AREAS,
        regional: SIMPLE_DASHBOARD_ALL_REGIONALS,
        wilayah: "TIF 3",
      }).map((site) => site.code),
    ).toEqual(["CONTOH-T", "CONTOH-N", "CONTOH-S"]);
  });

  it("mengurutkan isi rendah, lalu offline, lalu sisanya menurut nama", () => {
    expect(sortSimpleDashboardSites(sites).map((site) => site.code)).toEqual([
      "CONTOH-N",
      "CONTOH-S",
      "CONTOH-T",
    ]);
  });

  it("menaruh bacaan tidak wajar tepat di bawah isi kritis, dengan hitungan sendiri", () => {
    const [safe, critical, offline] = sites as [
      SimpleDashboardSite,
      SimpleDashboardSite,
      SimpleDashboardSite,
    ];
    const all: SimpleDashboardSite[] = [
      safe,
      offline,
      { ...safe, code: "CONTOH-R", fillPercent: 20, levelStatus: "low" },
      // Isi dari alatnya sendiri pun tidak dipakai: jaraknya tetap tidak wajar.
      {
        ...safe,
        code: "CONTOH-X",
        fillPercent: 3,
        hasUnusualReading: true,
        levelStatus: "critical",
      },
      critical,
    ];

    expect(sortSimpleDashboardSites(all).map((site) => site.code)).toEqual([
      "CONTOH-N",
      "CONTOH-X",
      "CONTOH-R",
      "CONTOH-S",
      "CONTOH-T",
    ]);
    expect(getSimpleDashboardSummary(all)).toMatchObject({
      all: 5,
      low: 2,
      unusual: 1,
    });
    expect(
      filterSimpleDashboardSites(all, {
        query: "",
        status: "unusual",
        area: SIMPLE_DASHBOARD_ALL_AREAS,
        regional: SIMPLE_DASHBOARD_ALL_REGIONALS,
        wilayah: SIMPLE_DASHBOARD_ALL_WILAYAHS,
      }).map((site) => site.code),
    ).toEqual(["CONTOH-X"]);
  });

  it("tidak memindahkan kartu hanya karena ada kiriman baru", () => {
    const names = ["STO Contoh B", "STO Contoh A", "STO Contoh C"];
    const online = names.map((name, index) => ({
      ...sites[0]!,
      code: `CONTOH-${index}`,
      name,
      tankId: `tank-${index}`,
      lastReceivedAt: `2026-07-01T10:0${index}:00.000Z`,
    }));

    expect(sortSimpleDashboardSites(online).map((site) => site.name)).toEqual([
      "STO Contoh A",
      "STO Contoh B",
      "STO Contoh C",
    ]);
  });
});

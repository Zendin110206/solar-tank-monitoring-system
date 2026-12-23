import type { DashboardMonitoringSite } from "./dashboard-view-model";
import type { LevelStatus, TankShape } from "../types/monitoring";
import {
  DEFAULT_REGIONAL_LABEL,
  DEFAULT_WILAYAH_LABEL,
} from "./location-taxonomy";
import { getLevelStatus } from "./status";
import { formatAgeLabel } from "./view-model-helpers";

export const SIMPLE_DASHBOARD_ALL_AREAS = "all";
export const SIMPLE_DASHBOARD_ALL_REGIONALS = "all";
export const SIMPLE_DASHBOARD_ALL_WILAYAHS = "all";

// Sambungan alat. Alat yang belum pernah mengirim dihitung offline.
export type SimpleDashboardConnection = "online" | "delayed" | "offline";

// Pilihan di kotak ringkasan; "low" = isi tangki rendah atau kritis, "unusual" =
// bacaan terakhirnya tidak wajar.
export type SimpleDashboardStatusFilter =
  "all" | SimpleDashboardConnection | "low" | "unusual";

export type SimpleDashboardSite = {
  code: string;
  name: string;
  areaLabel: string;
  regionalLabel: string;
  wilayahLabel: string;
  tankId: string;
  tankShape: TankShape;
  connection: SimpleDashboardConnection;
  hasReading: boolean;
  // Bila true, isi, volume, dan sisa jamnya tidak boleh ditampilkan.
  hasUnusualReading: boolean;
  fillPercent: number;
  levelStatus: LevelStatus;
  runtimeHour: number;
  volumeLiter: number;
  capacityLiter: number;
  updateLabel: string;
  lastReceivedAt: string;
  deviceId: string;
  latitude?: number;
  longitude?: number;
};

type SimpleDashboardFilters = {
  query: string;
  status: SimpleDashboardStatusFilter;
  area: string;
  regional: string;
  wilayah: string;
};

type SimpleDashboardSummary = Record<SimpleDashboardStatusFilter, number>;

function normalizeSearchValue(value: string) {
  return value.toLocaleLowerCase("id-ID").trim();
}

export function getConnection(
  deviceStatus: DashboardMonitoringSite["deviceStatus"],
): SimpleDashboardConnection {
  return deviceStatus === "online" || deviceStatus === "delayed"
    ? deviceStatus
    : "offline";
}

// Halaman ini disegarkan tiap menit, jadi hitungan detik sudah basi saat dibaca.
function getUpdateLabel(lastReceivedAt: string, now: Date): string {
  if (lastReceivedAt === "") {
    return "belum ada data";
  }

  const label = formatAgeLabel(lastReceivedAt, now);
  return label.endsWith("dtk lalu") ? "baru saja" : label;
}

// Isi tangki hanya ditulis sebagai angka bila bacaannya ada dan wajar.
export function isLevelKnown(
  site: Pick<SimpleDashboardSite, "hasReading" | "hasUnusualReading">,
): boolean {
  return site.hasReading && !site.hasUnusualReading;
}

export function isLevelLow(
  site: Pick<
    SimpleDashboardSite,
    "hasReading" | "hasUnusualReading" | "levelStatus"
  >,
): boolean {
  return (
    isLevelKnown(site) &&
    (site.levelStatus === "critical" || site.levelStatus === "low")
  );
}

export function createSimpleDashboardSites(
  rows: DashboardMonitoringSite[],
  capacityByTankId: ReadonlyMap<string, number>,
  shapeByTankId: ReadonlyMap<string, TankShape>,
  now: Date = new Date(),
): SimpleDashboardSite[] {
  return rows.map((site) => ({
    code: site.code,
    name: site.name,
    areaLabel: site.areaLabel,
    regionalLabel: site.regionalLabel ?? DEFAULT_REGIONAL_LABEL,
    wilayahLabel: site.wilayahLabel ?? DEFAULT_WILAYAH_LABEL,
    tankId: site.tankId,
    tankShape: shapeByTankId.get(site.tankId) ?? "horizontal-cylinder",
    connection: getConnection(site.deviceStatus),
    hasReading: site.lastReceivedAt !== "",
    hasUnusualReading: site.hasUnusualReading,
    fillPercent: site.fillPercent,
    levelStatus: getLevelStatus(site.fillPercent),
    runtimeHour: site.runtimeHour,
    volumeLiter: site.volumeLiter,
    capacityLiter: capacityByTankId.get(site.tankId) ?? 0,
    updateLabel: getUpdateLabel(site.lastReceivedAt, now),
    lastReceivedAt: site.lastReceivedAt,
    deviceId: site.deviceId,
    latitude: site.latitude,
    longitude: site.longitude,
  }));
}

export function getSimpleDashboardSummary(
  sites: SimpleDashboardSite[],
): SimpleDashboardSummary {
  const count = (connection: SimpleDashboardConnection) =>
    sites.filter((site) => site.connection === connection).length;

  return {
    all: sites.length,
    online: count("online"),
    delayed: count("delayed"),
    offline: count("offline"),
    low: sites.filter(isLevelLow).length,
    unusual: sites.filter((site) => site.hasUnusualReading).length,
  };
}

export function getSimpleDashboardAreas(sites: SimpleDashboardSite[]) {
  return Array.from(
    new Set(
      sites
        .map((site) => site.areaLabel.trim())
        .filter((areaLabel) => areaLabel.length > 0),
    ),
  ).sort((first, second) => first.localeCompare(second, "id-ID"));
}

export function getSimpleDashboardRegionals(sites: SimpleDashboardSite[]) {
  return Array.from(
    new Set(
      sites
        .map((site) => site.regionalLabel.trim())
        .filter((regionalLabel) => regionalLabel.length > 0),
    ),
  ).sort((first, second) => first.localeCompare(second, "id-ID"));
}

export function getSimpleDashboardWilayahs(sites: SimpleDashboardSite[]) {
  return Array.from(
    new Set(
      sites
        .map((site) => site.wilayahLabel.trim())
        .filter((wilayahLabel) => wilayahLabel.length > 0),
    ),
  ).sort((first, second) => first.localeCompare(second, "id-ID"));
}

export function filterSimpleDashboardSites(
  sites: SimpleDashboardSite[],
  filters: SimpleDashboardFilters,
) {
  const query = normalizeSearchValue(filters.query);
  const area = filters.area.trim();
  const regional = filters.regional.trim();
  const wilayah = filters.wilayah.trim();

  return sites.filter((site) => {
    if (filters.status === "low" && !isLevelLow(site)) {
      return false;
    }

    if (filters.status === "unusual" && !site.hasUnusualReading) {
      return false;
    }

    if (
      filters.status !== "all" &&
      filters.status !== "low" &&
      filters.status !== "unusual" &&
      site.connection !== filters.status
    ) {
      return false;
    }

    if (area !== SIMPLE_DASHBOARD_ALL_AREAS && site.areaLabel !== area) {
      return false;
    }

    if (
      regional !== SIMPLE_DASHBOARD_ALL_REGIONALS &&
      site.regionalLabel !== regional
    ) {
      return false;
    }

    if (
      wilayah !== SIMPLE_DASHBOARD_ALL_WILAYAHS &&
      site.wilayahLabel !== wilayah
    ) {
      return false;
    }

    if (query.length === 0) {
      return true;
    }

    const haystack = [
      site.code,
      site.name,
      site.areaLabel,
      site.regionalLabel,
      site.wilayahLabel,
      site.deviceId,
    ]
      .map(normalizeSearchValue)
      .join(" ");

    return haystack.includes(query);
  });
}

function getAttentionRank(site: SimpleDashboardSite): number {
  if (site.hasUnusualReading) {
    return 1;
  }

  if (isLevelLow(site)) {
    return site.levelStatus === "critical" ? 0 : 2;
  }

  if (site.connection === "offline") {
    return 3;
  }

  return site.connection === "delayed" ? 4 : 5;
}

// Yang perlu perhatian lebih dulu: isi kritis, bacaan tidak wajar, isi rendah,
// offline, terlambat, lalu sisanya menurut nama. Waktu kiriman sengaja tidak
// ikut, supaya kartu tidak berpindah tempat setiap kali halaman disegarkan.
export function sortSimpleDashboardSites(sites: SimpleDashboardSite[]) {
  return [...sites].sort((first, second) => {
    return (
      getAttentionRank(first) - getAttentionRank(second) ||
      (isLevelLow(first)
        ? Math.round(first.fillPercent) - Math.round(second.fillPercent)
        : 0) ||
      first.name.localeCompare(second.name, "id-ID") ||
      first.code.localeCompare(second.code, "id-ID")
    );
  });
}

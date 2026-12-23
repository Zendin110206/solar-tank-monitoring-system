import { mockDevices } from "../data/mock-devices";
import { mockReadings } from "../data/mock-readings";
import { mockSites } from "../data/mock-sites";
import { mockTanks } from "../data/mock-tanks";
import type {
  Device,
  DeviceStatus,
  OperationalStatus,
  Reading,
  RuntimeStatus,
  Site,
  TankConfigStatus,
  Tank,
} from "../types/monitoring";
import {
  compareRegistryVsPayloadConfig,
  resolveReviewedTankFromPayloadConfig,
} from "./reading-tank-config";
import {
  getDeviceStatus,
  getLevelStatus,
  getOperationalStatus,
  getRuntimeStatus,
} from "./status";
import { findUnusualReading, UNUSUAL_READING_TEXT } from "./unusual-reading";
import { buildMapPositionsFromCoordinates } from "./map-position";
import { STATUS_DOT_CLASS } from "@/components/ui/status-tone";
import { formatNumber } from "@/lib/format";
import {
  DEFAULT_NOW,
  formatAgeLabel,
  getLatestReading,
} from "./view-model-helpers";

export type DashboardSiteStatus = "online" | "warning" | "critical" | "offline";

export type DashboardMonitoringSite = {
  id: string;
  code: string;
  name: string;
  areaLabel: string;
  regionalLabel?: string;
  wilayahLabel?: string;
  tankId: string;
  tank: string;
  status: DashboardSiteStatus;
  deviceStatus: DeviceStatus;
  runtimeStatus: RuntimeStatus;
  operationalStatus: OperationalStatus;
  // Bila true, isi, volume, dan sisa jam di bawah ini tidak boleh dipercaya.
  hasUnusualReading: boolean;
  fillPercent: number;
  volumeLiter: number;
  runtimeHour: number;
  lastReceivedAt: string;
  updateLabel: string;
  deviceId: string;
  signal: string;
  left: string;
  top: string;
  latitude?: number;
  longitude?: number;
  note: string;
  consumptionLiterPerHour: number;
  configStatus: TankConfigStatus;
  configNeedsReview: boolean;
  configSummary: string;
};

type DashboardSummary = {
  totalSites: number;
  totalTanks: number;
  criticalTanks: number;
  warningTanks: number;
  onlineDevices: number;
  delayedDevices: number;
  offlineDevices: number;
  averageIntervalLabel: string;
  syncLabel: string;
};

type HealthCard = {
  label: string;
  value: string;
  tone: string;
};

type HealthSegment = {
  label: string;
  width: string;
  tone: string;
};

export type DashboardOverview = {
  generatedAt: string;
  rows: DashboardMonitoringSite[];
  priorityRows: DashboardMonitoringSite[];
  latestRow: DashboardMonitoringSite | null;
  summary: DashboardSummary;
  healthCards: HealthCard[];
  healthSegments: HealthSegment[];
};

type BuildDashboardOverviewInput = {
  now?: Date;
  sites?: Site[];
  tanks?: Tank[];
  devices?: Device[];
  readings?: Reading[];
};

function getReceivedTime(receivedAt: string): number {
  const receivedTime = new Date(receivedAt).getTime();
  return Number.isFinite(receivedTime) ? receivedTime : -Infinity;
}

function formatIntervalLabel(seconds: number): string {
  if (seconds < 60) {
    return `${Math.round(seconds)} dtk`;
  }

  return `${Math.round(seconds / 60)} mnt`;
}

function toDashboardStatus(
  deviceStatus: DeviceStatus,
  operationalStatus: OperationalStatus,
): DashboardSiteStatus {
  if (deviceStatus === "offline") {
    return "offline";
  }

  if (operationalStatus === "critical") {
    return "critical";
  }

  if (operationalStatus === "warning") {
    return "warning";
  }

  return "online";
}

// Satu kalimat: apa yang terjadi dan seberapa mendesak, dengan angka nyatanya.
function buildStatusNote(row: {
  status: DashboardSiteStatus;
  hasReading: boolean;
  hasUnusualReading: boolean;
  fillPercent: number;
  runtimeHour: number;
  updateLabel: string;
  deviceStatus: DeviceStatus;
  configNeedsReview: boolean;
  configSummary: string;
  configReasons: string[];
}): string {
  if (!row.hasReading) {
    return "Belum pernah mengirim data. Periksa Wi-Fi dan kunci alatnya.";
  }

  if (row.hasUnusualReading) {
    return row.status === "offline"
      ? `${UNUSUAL_READING_TEXT.note} Alatnya juga berhenti mengirim, terakhir ${row.updateLabel}.`
      : UNUSUAL_READING_TEXT.note;
  }

  if (row.configNeedsReview) {
    return `${row.configSummary}. ${row.configReasons[0] ?? "Perlu cek teknisi/admin sebelum config dianggap resmi."}`;
  }

  if (row.status === "offline") {
    return `Berhenti mengirim, terakhir ${row.updateLabel}.`;
  }

  const level = `Isi ${formatNumber(row.fillPercent, 0)}%, cukup sekitar ${formatNumber(row.runtimeHour, 0)} jam.`;

  if (row.status === "critical") {
    return `${level} Segera isi ulang.`;
  }

  if (row.deviceStatus === "delayed") {
    return `Kiriman terlambat, terakhir ${row.updateLabel}. ${level}`;
  }

  if (row.status === "warning") {
    return `${level} Rencanakan isi ulang.`;
  }

  return level;
}

// Bacaan tidak wajar tepat di bawah kritis: isinya tidak diketahui, jadi
// tangkinya bisa saja hampir kosong.
function getPriorityRank({
  hasUnusualReading,
  status,
}: DashboardMonitoringSite): number {
  const rank: Record<DashboardSiteStatus, number> = {
    critical: 0,
    offline: 2,
    warning: 3,
    online: 4,
  };

  return hasUnusualReading ? 1 : rank[status];
}

function getPercentWidth(value: number, total: number): string {
  if (total <= 0) {
    return "0%";
  }

  return `${Math.round((value / total) * 100)}%`;
}

export function buildDashboardOverview({
  now = DEFAULT_NOW,
  sites = mockSites,
  tanks = mockTanks,
  devices = mockDevices,
  readings = mockReadings,
}: BuildDashboardOverviewInput = {}): DashboardOverview {
  const mapPositions = buildMapPositionsFromCoordinates(sites);
  const rows = tanks.flatMap((tank): DashboardMonitoringSite[] => {
    const site = sites.find((item) => item.id === tank.siteId);
    const device = devices.find((item) => item.tankId === tank.id);
    const reading = getLatestReading(readings, tank.id);

    if (!site || !device) {
      return [];
    }

    const configReview = reading?.rawPayload
      ? compareRegistryVsPayloadConfig(tank, reading.rawPayload)
      : compareRegistryVsPayloadConfig(tank, null);
    const displayTank = reading?.rawPayload
      ? resolveReviewedTankFromPayloadConfig(
          reading.rawPayload,
          tank,
          configReview,
        )
      : tank;
    const fillPercent = reading?.fillPercent ?? 0;
    const volumeLiter = reading?.volumeLiter ?? 0;
    const runtimeHour = reading?.runtimeHour ?? 0;
    const unusualReading = reading && findUnusualReading(reading, tank);
    const levelReading = unusualReading ? null : reading;
    const runtimeStatus = getRuntimeStatus(levelReading?.runtimeHour ?? null);
    const levelStatus = levelReading
      ? getLevelStatus(levelReading.fillPercent)
      : "low";
    const deviceStatus = reading
      ? getDeviceStatus({
          lastReceivedAt: reading.receivedAt,
          now,
          expectedReportIntervalSec: device.expectedReportIntervalSec,
        })
      : "offline";
    const operationalStatus = getOperationalStatus({
      runtimeStatus,
      levelStatus,
      deviceStatus,
    });
    const baseStatus = toDashboardStatus(deviceStatus, operationalStatus);
    const status =
      configReview.needsReview && baseStatus === "online"
        ? "warning"
        : baseStatus;
    const position = mapPositions[site.id] ?? { left: "50%", top: "50%" };

    const row: DashboardMonitoringSite = {
      id: `${site.id}-${tank.id}`,
      code: site.code,
      name: site.name,
      areaLabel: site.areaLabel,
      regionalLabel: site.regionalLabel,
      wilayahLabel: site.wilayahLabel,
      tankId: tank.id,
      tank: tank.name,
      status,
      deviceStatus,
      runtimeStatus,
      operationalStatus,
      hasUnusualReading: unusualReading !== null,
      fillPercent,
      volumeLiter,
      runtimeHour,
      lastReceivedAt: reading?.receivedAt ?? "",
      updateLabel: reading
        ? formatAgeLabel(reading.receivedAt, now)
        : "belum ada data",
      deviceId: device.code,
      signal:
        typeof reading?.rssiDbm === "number" ? `${reading.rssiDbm} dBm` : "-",
      left: position.left,
      top: position.top,
      latitude: site.latitude,
      longitude: site.longitude,
      note: "",
      consumptionLiterPerHour: displayTank.consumptionLiterPerHour,
      configStatus: configReview.status,
      configNeedsReview: configReview.needsReview,
      configSummary: configReview.summaryLabel,
    };

    return [
      {
        ...row,
        note: buildStatusNote({
          ...row,
          hasReading: Boolean(reading),
          configReasons: configReview.reasons,
        }),
      },
    ];
  });

  if (
    rows.length === 0 &&
    (sites.length > 0 || tanks.length > 0 || devices.length > 0)
  ) {
    throw new Error("Dashboard overview requires at least one monitoring row.");
  }

  const priorityRows = rows
    .filter((row) => row.status !== "online")
    .sort(
      (a, b) =>
        getPriorityRank(a) - getPriorityRank(b) ||
        a.runtimeHour - b.runtimeHour,
    );

  const latestRow =
    [...rows].sort(
      (a, b) =>
        getReceivedTime(b.lastReceivedAt) - getReceivedTime(a.lastReceivedAt),
    )[0] ?? null;
  const onlineDevices = rows.filter(
    (row) => row.deviceStatus === "online",
  ).length;
  const delayedDevices = rows.filter(
    (row) => row.deviceStatus === "delayed",
  ).length;
  const offlineDevices = rows.filter(
    (row) => row.deviceStatus === "offline",
  ).length;
  const criticalTanks = rows.filter((row) => row.status === "critical").length;
  const warningTanks = rows.filter((row) => row.status === "warning").length;
  const averageIntervalSec =
    devices.reduce(
      (total, device) => total + device.expectedReportIntervalSec,
      0,
    ) / Math.max(devices.length, 1);
  const totalRows = rows.length;

  const summary: DashboardSummary = {
    totalSites: sites.filter((site) => site.isActive).length,
    totalTanks: rows.length,
    criticalTanks,
    warningTanks,
    onlineDevices,
    delayedDevices,
    offlineDevices,
    averageIntervalLabel: formatIntervalLabel(averageIntervalSec),
    syncLabel:
      !latestRow || latestRow.lastReceivedAt === ""
        ? "Belum ada data"
        : `Sinkron ${latestRow.updateLabel}`,
  };

  return {
    generatedAt: now.toISOString(),
    rows,
    priorityRows,
    latestRow,
    summary,
    healthCards: [
      {
        label: "Online",
        value: String(onlineDevices),
        tone: "text-emerald-700 bg-emerald-50",
      },
      {
        label: "Terlambat",
        value: String(delayedDevices),
        tone: "text-amber-700 bg-amber-50",
      },
      {
        label: "Kritis",
        value: String(criticalTanks),
        tone: "text-red-700 bg-red-50",
      },
      {
        label: "Offline",
        value: String(offlineDevices),
        tone: "text-zinc-700 bg-zinc-100",
      },
    ],
    healthSegments: [
      {
        label: "Online",
        width: getPercentWidth(onlineDevices, totalRows),
        tone: STATUS_DOT_CLASS.success,
      },
      {
        label: "Terlambat",
        width: getPercentWidth(delayedDevices, totalRows),
        tone: STATUS_DOT_CLASS.warning,
      },
      {
        label: "Kritis",
        width: getPercentWidth(criticalTanks, totalRows),
        tone: STATUS_DOT_CLASS.danger,
      },
      {
        label: "Offline",
        width: getPercentWidth(offlineDevices, totalRows),
        tone: "bg-zinc-950",
      },
    ],
  };
}

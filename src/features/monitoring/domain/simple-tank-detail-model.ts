import type { DeviceStatus, TankShape } from "../types/monitoring";
import {
  CHART_BUCKET_MINUTES,
  type ChartHistoryPoint,
  type ChartRangeKey,
  getChartWindow,
  getFullHistoryWindow,
  type TankChartHistory,
} from "./chart-history";
import { addDays, parseTime } from "./display-day";
import type {
  TankDetailStatus,
  TankDetailView,
} from "./tank-detail-view-model";
import { DISPLAY_TIME_ZONE } from "@/lib/format";

const SIMPLE_TANK_OFFLINE_GAP_THRESHOLD_MINUTES = 15;

// "all" = dari bacaan pertama; datanya baru diminta saat rentang itu dipilih.
export type SimpleTankChartRangeKey = ChartRangeKey | "all";

export type SimpleTankChartRange = {
  key: SimpleTankChartRangeKey;
  label: string;
  bucketLabel: string;
  bucketMinutes: number;
};

type SimpleTankTrendTick = {
  label: string;
  xRatio: number;
};

type SimpleTankTrendPoint = {
  bucketEnd: string;
  bucketStart: string;
  fullTimeLabel: string;
  sampleCount: number;
  volumeLiter: number;
  xRatio: number;
};

type SimpleTankTrendSegment = {
  id: string;
  points: SimpleTankTrendPoint[];
};

type SimpleTankTrendGap = {
  id: string;
  fromBucketStart: string;
  toBucketStart: string;
  fromLabel: string;
  toLabel: string;
  durationLabel: string;
  thresholdMinutes: number;
  xStartRatio: number;
  xEndRatio: number;
};

// Bagian grafik tanpa data: sebelum bacaan pertama, di antara dua bacaan, atau
// sejak bacaan terakhir sampai sekarang. Digambar kosong, tidak disambung garis.
export type SimpleTankEmptyRange = {
  durationLabel: string;
  id: string;
  xEndRatio: number;
  xStartRatio: number;
};

export type SimpleTankTrendModel = {
  range: SimpleTankChartRange;
  domainStart: string;
  domainEnd: string;
  gapThresholdMinutes: number;
  periodLabel: string;
  points: SimpleTankTrendPoint[];
  segments: SimpleTankTrendSegment[];
  gaps: SimpleTankTrendGap[];
  emptyRanges: SimpleTankEmptyRange[];
  longestEmptyLabel: string | null;
  xTicks: SimpleTankTrendTick[];
};

export type SimpleTankTrendByRange = Record<
  ChartRangeKey,
  SimpleTankTrendModel
>;

export type SimpleTankDetail = {
  id: string;
  siteCode: string;
  siteName: string;
  areaLabel: string;
  regionalLabel?: string;
  wilayahLabel?: string;
  tankName: string;
  hasReading: boolean;
  hasUnusualReading: boolean;
  status: TankDetailStatus;
  statusLabel: string;
  deviceStatus: DeviceStatus;
  deviceStatusLabel: string;
  volumeLiter: number;
  capacityLiter: number;
  fillPercent: number;
  shape: TankShape;
  shapeLabel: string;
  runtimeHour: number;
  consumptionLiterPerHour: number;
  sensorDistanceCm: number;
  fuelHeightCm: number;
  diameterCm: number | null;
  lengthCm: number | null;
  heightCm: number | null;
  widthCm: number | null;
  deviceCode: string;
  deviceLabel: string;
  lastUpdateLabel: string;
  measuredAtLabel: string;
  receivedAtLabel: string;
  chartTrends: SimpleTankTrendByRange;
};

export const SIMPLE_TANK_CHART_RANGES: SimpleTankChartRange[] = [
  {
    key: "day",
    label: "24 jam",
    bucketLabel: "rata-rata per 5 menit",
    bucketMinutes: CHART_BUCKET_MINUTES.day,
  },
  {
    key: "week",
    label: "7 hari",
    bucketLabel: "rata-rata per jam",
    bucketMinutes: CHART_BUCKET_MINUTES.week,
  },
  {
    key: "month",
    label: "30 hari",
    bucketLabel: "rata-rata per tanggal",
    bucketMinutes: CHART_BUCKET_MINUTES.month,
  },
  {
    key: "all",
    label: "Semua",
    bucketLabel: "rata-rata per tanggal",
    bucketMinutes: CHART_BUCKET_MINUTES.all,
  },
];

const deviceStatusLabels: Record<DeviceStatus, string> = {
  online: "Online",
  delayed: "Terlambat",
  offline: "Offline",
  unknown: "Belum terbaca",
};

function formatClockLabel(date: Date) {
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: DISPLAY_TIME_ZONE,
  })
    .format(date)
    .replaceAll(".", ":");
}

function formatDateLabel(date: Date) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    timeZone: DISPLAY_TIME_ZONE,
  }).format(date);
}

function formatDateWithYearLabel(date: Date) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    timeZone: DISPLAY_TIME_ZONE,
    year: "numeric",
  }).format(date);
}

function formatFullTimeLabel(value: string) {
  const time = parseTime(value);

  if (time === null) {
    return "-";
  }

  const date = new Date(time);

  return `${formatDateLabel(date)}, ${formatClockLabel(date)}`;
}

function formatDurationLabel(durationMs: number) {
  const totalMinutes = Math.max(1, Math.round(durationMs / (60 * 1000)));
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return hours > 0 ? `${days} hari ${hours} jam` : `${days} hari`;
  }

  if (hours > 0) {
    return minutes > 0 ? `${hours} jam ${minutes} menit` : `${hours} jam`;
  }

  return `${minutes} menit`;
}

function addMinutes(date: Date, minutes: number) {
  return new Date(date.getTime() + minutes * 60 * 1000);
}

function getChartRange(rangeKey: SimpleTankChartRangeKey) {
  return (
    SIMPLE_TANK_CHART_RANGES.find((range) => range.key === rangeKey) ??
    SIMPLE_TANK_CHART_RANGES[0]
  );
}

function getGapThresholdMinutes(range: SimpleTankChartRange) {
  return Math.max(
    SIMPLE_TANK_OFFLINE_GAP_THRESHOLD_MINUTES,
    range.bucketMinutes * 2,
  );
}

function buildTrendContinuity(
  points: SimpleTankTrendPoint[],
  gapThresholdMinutes: number,
) {
  if (points.length === 0) {
    return {
      gaps: [] satisfies SimpleTankTrendGap[],
      segments: [] satisfies SimpleTankTrendSegment[],
    };
  }

  const gapThresholdMs = gapThresholdMinutes * 60 * 1000;
  const segments: SimpleTankTrendSegment[] = [
    {
      id: "segment-1",
      points: [points[0]],
    },
  ];
  const gaps: SimpleTankTrendGap[] = [];

  for (let index = 1; index < points.length; index += 1) {
    const previousPoint = points[index - 1];
    const currentPoint = points[index];
    const previousTime = parseTime(previousPoint.bucketStart);
    const currentTime = parseTime(currentPoint.bucketStart);
    const durationMs =
      previousTime === null || currentTime === null
        ? 0
        : currentTime - previousTime;

    if (durationMs > gapThresholdMs) {
      gaps.push({
        id: `gap-${gaps.length + 1}`,
        durationLabel: formatDurationLabel(durationMs),
        fromBucketStart: previousPoint.bucketStart,
        fromLabel: previousPoint.fullTimeLabel,
        thresholdMinutes: gapThresholdMinutes,
        toBucketStart: currentPoint.bucketStart,
        toLabel: currentPoint.fullTimeLabel,
        xEndRatio: currentPoint.xRatio,
        xStartRatio: previousPoint.xRatio,
      });
      segments.push({
        id: `segment-${segments.length + 1}`,
        points: [currentPoint],
      });
      continue;
    }

    segments[segments.length - 1].points.push(currentPoint);
  }

  return {
    gaps,
    segments,
  };
}

// Rentang "Semua": tanggal bila riwayatnya masih pendek, selebihnya awal bulan.
// Tahun hanya ditulis saat berganti supaya labelnya tetap pendek.
function buildFullHistoryTicks(start: Date, end: Date): SimpleTankTrendTick[] {
  const MAX_TICKS = 6;
  const startMs = start.getTime();
  const durationMs = end.getTime() - startMs;
  const days = Math.round(durationMs / (24 * 60 * 60 * 1000));

  if (days <= 60) {
    const step = Math.ceil(days / MAX_TICKS);

    return Array.from({ length: Math.ceil(days / step) }, (_, index) => ({
      label: formatDateLabel(addDays(start, index * step)),
      xRatio: (index * step) / days,
    }));
  }

  const monthStarts = Array.from({ length: days }, (_, index) =>
    addDays(start, index),
  ).filter((date) => formatDateLabel(date).startsWith("01"));
  const step = Math.ceil(monthStarts.length / MAX_TICKS);
  let shownYear = "";

  return monthStarts
    .filter((_, index) => index % step === 0)
    .map((date) => {
      const [, month = "", year = ""] =
        formatDateWithYearLabel(date).split(" ");
      const label = year === shownYear ? month : `${month} ${year}`;
      shownYear = year;

      return { label, xRatio: (date.getTime() - startMs) / durationMs };
    });
}

function buildTrendTicks({
  domainStart,
  domainEnd,
  rangeKey,
}: {
  domainStart: Date;
  domainEnd: Date;
  rangeKey: SimpleTankChartRangeKey;
}): SimpleTankTrendTick[] {
  const domainDuration = domainEnd.getTime() - domainStart.getTime();

  if (domainDuration <= 0) {
    return [];
  }

  if (rangeKey === "all") {
    return buildFullHistoryTicks(domainStart, domainEnd);
  }

  // 24 jam terakhir: garis bantu tetap di jam 00, 06, 12, dan 18 WIB.
  if (rangeKey === "day") {
    const sixHoursMs = 6 * 60 * 60 * 1000;
    const jakartaOffsetMs = 7 * 60 * 60 * 1000;
    const firstTick =
      Math.ceil((domainStart.getTime() + jakartaOffsetMs) / sixHoursMs) *
        sixHoursMs -
      jakartaOffsetMs;

    return Array.from(
      { length: 5 },
      (_, index) => firstTick + index * sixHoursMs,
    )
      .filter((time) => time <= domainEnd.getTime())
      .map((time) => ({
        label: formatClockLabel(new Date(time)),
        xRatio: (time - domainStart.getTime()) / domainDuration,
      }));
  }

  if (rangeKey === "week") {
    return Array.from({ length: 7 }, (_, index) => {
      const tickDate = addDays(domainStart, index);

      return {
        label: formatDateLabel(tickDate),
        xRatio: (tickDate.getTime() - domainStart.getTime()) / domainDuration,
      };
    });
  }

  return Array.from({ length: 7 }, (_, index) => {
    const tickDate =
      index === 6 ? addDays(domainStart, 29) : addDays(domainStart, index * 5);

    return {
      label: formatDateLabel(tickDate),
      xRatio: (tickDate.getTime() - domainStart.getTime()) / domainDuration,
    };
  });
}

function formatPeriodLabel(
  start: Date,
  end: Date,
  rangeKey: SimpleTankChartRangeKey,
): string {
  if (rangeKey === "day") {
    return `${formatDateLabel(start)}, ${formatClockLabel(start)} sampai ${formatDateLabel(end)}, ${formatClockLabel(end)}`;
  }

  const format = rangeKey === "all" ? formatDateWithYearLabel : formatDateLabel;

  return `${format(start)} sampai ${format(new Date(end.getTime() - 1))}`;
}

function buildEmptyRanges({
  endMs,
  points,
  startMs,
  thresholdMs,
  untilMs,
}: {
  endMs: number;
  points: SimpleTankTrendPoint[];
  startMs: number;
  thresholdMs: number;
  untilMs: number;
}): { longestLabel: string | null; ranges: SimpleTankEmptyRange[] } {
  const covered = points.map((point) => ({
    from: Date.parse(point.bucketStart),
    to: Date.parse(point.bucketEnd),
  }));
  const edges = [
    { from: startMs, to: startMs },
    ...covered,
    { from: untilMs, to: untilMs },
  ];
  const empty = edges.slice(1).flatMap((edge, index) => {
    const from = edges[index]!.to;
    return edge.from - from > thresholdMs ? [{ from, to: edge.from }] : [];
  });
  const longest = Math.max(0, ...empty.map((range) => range.to - range.from));

  return {
    longestLabel: longest > 0 ? formatDurationLabel(longest) : null,
    ranges: empty.map(({ from, to }, index) => ({
      durationLabel: formatDurationLabel(to - from),
      id: `kosong-${index + 1}`,
      xEndRatio: (to - startMs) / (endMs - startMs),
      xStartRatio: (from - startMs) / (endMs - startMs),
    })),
  };
}

export function buildSimpleTankTrend(
  history: ChartHistoryPoint[],
  rangeKey: SimpleTankChartRangeKey,
  now: Date,
): SimpleTankTrendModel {
  const range = getChartRange(rangeKey);
  const { end: domainEnd, start: domainStart } =
    rangeKey === "all"
      ? getFullHistoryWindow(history, now)
      : getChartWindow(rangeKey, now);
  const startMs = domainStart.getTime();
  const endMs = domainEnd.getTime();
  const bucketMs = range.bucketMinutes * 60 * 1000;
  const gapThresholdMinutes = getGapThresholdMinutes(range);
  const points = history.flatMap((point): SimpleTankTrendPoint[] => {
    const time = parseTime(point.receivedAt);

    // Titik di luar rentang tidak digeser ke tepi grafik, tetapi dilewati.
    if (time === null || time < startMs || time >= endMs) {
      return [];
    }

    const bucketStart = new Date(time);
    return [
      {
        bucketEnd: addMinutes(bucketStart, range.bucketMinutes).toISOString(),
        bucketStart: bucketStart.toISOString(),
        fullTimeLabel:
          rangeKey === "all"
            ? formatDateWithYearLabel(bucketStart)
            : rangeKey === "month"
              ? formatDateLabel(bucketStart)
              : formatFullTimeLabel(point.receivedAt),
        sampleCount: point.sampleCount,
        volumeLiter: point.volumeLiter,
        xRatio: Math.min(
          1,
          (time + bucketMs / 2 - startMs) / (endMs - startMs),
        ),
      },
    ];
  });
  const continuity = buildTrendContinuity(points, gapThresholdMinutes);
  const empty = buildEmptyRanges({
    endMs,
    points,
    startMs,
    thresholdMs: gapThresholdMinutes * 60 * 1000,
    untilMs: Math.min(now.getTime(), endMs),
  });

  return {
    range,
    domainStart: domainStart.toISOString(),
    domainEnd: domainEnd.toISOString(),
    gapThresholdMinutes,
    periodLabel: formatPeriodLabel(domainStart, domainEnd, rangeKey),
    points,
    segments: continuity.segments,
    gaps: continuity.gaps,
    emptyRanges: empty.ranges,
    longestEmptyLabel: empty.longestLabel,
    xTicks: buildTrendTicks({ domainStart, domainEnd, rangeKey }),
  };
}

export function buildTankChartTrends(
  history: TankChartHistory,
  now: Date,
): SimpleTankTrendByRange {
  return {
    day: buildSimpleTankTrend(history.day, "day", now),
    week: buildSimpleTankTrend(history.week, "week", now),
    month: buildSimpleTankTrend(history.month, "month", now),
  };
}

export function buildSimpleTankDetail(
  view: TankDetailView,
  history: TankChartHistory,
  now: Date,
): SimpleTankDetail {
  return {
    id: view.id,
    siteCode: view.siteCode,
    siteName: view.siteName,
    areaLabel: view.areaLabel,
    regionalLabel: view.regionalLabel,
    wilayahLabel: view.wilayahLabel,
    tankName: view.tankName,
    hasReading: view.hasReading,
    hasUnusualReading: view.unusualReading !== null,
    status: view.status,
    statusLabel: view.statusLabel,
    deviceStatus: view.statuses.deviceStatus,
    deviceStatusLabel: deviceStatusLabels[view.statuses.deviceStatus],
    volumeLiter: view.volumeLiter,
    capacityLiter: view.capacityLiter,
    fillPercent: view.fillPercent,
    shape: view.shape,
    shapeLabel: view.shapeLabel,
    runtimeHour: view.runtimeHour,
    consumptionLiterPerHour: view.consumptionLiterPerHour,
    sensorDistanceCm: view.sensorDistanceCm,
    fuelHeightCm: view.fuelHeightCm,
    diameterCm: view.diameterCm,
    lengthCm: view.lengthCm,
    heightCm: view.heightCm,
    widthCm: view.widthCm,
    deviceCode: view.deviceCode,
    deviceLabel: view.deviceLabel,
    lastUpdateLabel: view.lastUpdateLabel,
    measuredAtLabel: view.measuredAtLabel,
    receivedAtLabel: view.receivedAtLabel,
    chartTrends: buildTankChartTrends(history, now),
  };
}

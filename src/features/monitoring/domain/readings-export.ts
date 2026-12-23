import type { Reading } from "../types/monitoring";
import {
  SIMPLE_TANK_CHART_RANGES,
  type SimpleTankChartRange,
  type SimpleTankChartRangeKey,
} from "./simple-tank-detail-model";
import {
  type ChartHistoryPoint,
  type ChartRangeKey,
  getChartWindow,
} from "./chart-history";
import { parseTime } from "./display-day";
import { DISPLAY_TIME_ZONE } from "@/lib/format";

const TANK_READING_CSV_HEADERS = [
  "id_reading",
  "id_tangki",
  "id_perangkat",
  "waktu_pengukuran_utc",
  "waktu_pengukuran_wib",
  "waktu_diterima_utc",
  "waktu_diterima_wib",
  "jarak_sensor_cm",
  "tinggi_solar_cm",
  "volume_liter",
  "persentase_isi",
  "sisa_runtime_jam",
  "baterai_volt",
  "sinyal_rssi_dbm",
  "status_konfigurasi",
  "perlu_review",
  "peringatan",
  "resolusi",
  "bucket_mulai_utc",
  "bucket_mulai_wib",
  "bucket_selesai_utc",
  "bucket_selesai_wib",
  "jumlah_sampel",
  "volume_min_liter",
  "volume_max_liter",
  "persentase_min",
  "persentase_max",
  "periode_unduhan",
] as const;

type ReadingExportRangeKey = SimpleTankChartRangeKey;

type ReadingExportPeriod = {
  range: SimpleTankChartRange;
  start: Date;
  end: Date;
  label: string;
  filenameSegment: string;
};

type TankReadingsCsvFilenameOptions = {
  siteCode?: string | null;
  tankId: string;
  tankName: string;
  period: Pick<ReadingExportPeriod, "filenameSegment">;
};

const READING_EXPORT_RANGE_ALIASES: Record<string, ReadingExportRangeKey> = {
  "1d": "day",
  "24h": "day",
  day: "day",
  harian: "day",
  daily: "day",
  "7d": "week",
  week: "week",
  mingguan: "week",
  weekly: "week",
  "30d": "month",
  month: "month",
  bulanan: "month",
  monthly: "month",
  all: "all",
  semua: "all",
};

function escapeCsvValue(value: string | number | boolean | null | undefined) {
  if (typeof value === "undefined" || value === null) {
    return "";
  }

  const text = String(value);

  if (!/[",\r\n]/.test(text)) {
    return text;
  }

  return `"${text.replaceAll('"', '""')}"`;
}

function sortReadingsByReceivedAt(readings: Reading[]): Reading[] {
  return [...readings].sort(
    (first, second) =>
      new Date(first.receivedAt).getTime() -
      new Date(second.receivedAt).getTime(),
  );
}

function getChartRange(rangeKey: ReadingExportRangeKey) {
  return (
    SIMPLE_TANK_CHART_RANGES.find((range) => range.key === rangeKey) ??
    SIMPLE_TANK_CHART_RANGES[0]
  );
}

function formatCsvDateTime(value: string) {
  const time = parseTime(value);

  if (time === null) {
    return value;
  }

  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    hour: "2-digit",
    hour12: false,
    minute: "2-digit",
    month: "short",
    second: "2-digit",
    timeZone: DISPLAY_TIME_ZONE,
    year: "numeric",
  })
    .format(new Date(time))
    .replaceAll(".", ":");
}

function formatPeriodDate(date: Date) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    timeZone: DISPLAY_TIME_ZONE,
    year: "numeric",
  }).format(date);
}

function formatFilenameDate(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    month: "2-digit",
    timeZone: DISPLAY_TIME_ZONE,
    year: "numeric",
  })
    .formatToParts(date)
    .reduce<Record<string, string>>((dateParts, part) => {
      if (part.type !== "literal") {
        dateParts[part.type] = part.value;
      }

      return dateParts;
    }, {});

  return `${parts.year}-${parts.month}-${parts.day}`;
}

function sanitizeFilenameSegment(value: string): string {
  const clean = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return clean || "data";
}

export function parseReadingExportRange(
  value: string | null | undefined,
): ReadingExportRangeKey | null {
  if (!value) {
    return "day";
  }

  return READING_EXPORT_RANGE_ALIASES[value.trim().toLowerCase()] ?? null;
}

// Rentang yang sama dengan grafik di halaman tangki (getChartWindow).
export function buildReadingExportPeriod(
  rangeKey: ChartRangeKey,
  now: Date,
): ReadingExportPeriod {
  const range = getChartRange(rangeKey);
  const { end, start } = getChartWindow(rangeKey, now);
  const lastDisplayDate = new Date(end.getTime() - 1);
  const label =
    rangeKey === "day"
      ? `${formatCsvDateTime(start.toISOString())} sampai ${formatCsvDateTime(end.toISOString())}`
      : `${formatPeriodDate(start)} sampai ${formatPeriodDate(lastDisplayDate)}`;

  return {
    end,
    filenameSegment: `${sanitizeFilenameSegment(range.label)}_${formatFilenameDate(start)}_sampai_${formatFilenameDate(lastDisplayDate)}`,
    label: `${range.label} (${label})`,
    range,
    start,
  };
}

export function filterReadingsForExportPeriod(
  readings: Reading[],
  period: ReadingExportPeriod,
): Reading[] {
  const startTime = period.start.getTime();
  const endTime = period.end.getTime();

  return sortReadingsByReceivedAt(readings).filter((reading) => {
    const receivedTime = parseTime(reading.receivedAt);

    return (
      receivedTime !== null &&
      receivedTime >= startTime &&
      receivedTime < endTime
    );
  });
}

export function createTankReadingsCsv(
  readings: Reading[],
  period: ReadingExportPeriod,
): string {
  const rows = filterReadingsForExportPeriod(readings, period).map(
    (reading) => [
      reading.id,
      reading.tankId,
      reading.deviceId,
      reading.measuredAt,
      formatCsvDateTime(reading.measuredAt),
      reading.receivedAt,
      formatCsvDateTime(reading.receivedAt),
      reading.sensorDistanceCm,
      reading.fuelHeightCm,
      reading.volumeLiter,
      reading.fillPercent,
      reading.runtimeHour,
      reading.batteryVolt,
      reading.rssiDbm,
      reading.quality?.configStatus,
      reading.quality?.needsReview,
      reading.quality?.warnings.join(" | "),
      reading.resolution ?? "raw",
      reading.bucketStart,
      reading.bucketStart ? formatCsvDateTime(reading.bucketStart) : undefined,
      reading.bucketEnd,
      reading.bucketEnd ? formatCsvDateTime(reading.bucketEnd) : undefined,
      reading.sampleCount ?? 1,
      reading.volumeLiterMin ?? reading.volumeLiter,
      reading.volumeLiterMax ?? reading.volumeLiter,
      reading.fillPercentMin ?? reading.fillPercent,
      reading.fillPercentMax ?? reading.fillPercent,
      period.label,
    ],
  );

  return [
    TANK_READING_CSV_HEADERS.join(","),
    ...rows.map((row) => row.map(escapeCsvValue).join(",")),
  ]
    .join("\r\n")
    .concat("\r\n");
}

const TANK_DAILY_CSV_HEADERS = [
  "tanggal_wib",
  "volume_rata_rata_liter",
  "persentase_rata_rata",
  "jumlah_sampel",
] as const;

// Unduhan "Semua": satu baris per tanggal sejak bacaan pertama. Rinciannya per
// 5 menit tetap tersedia di unduhan 24 jam, 7 hari, dan 30 hari.
export function createTankDailyCsv(
  history: ChartHistoryPoint[],
  capacityLiter: number,
): string {
  const rows = history.map((point) => [
    formatFilenameDate(new Date(point.receivedAt)),
    point.volumeLiter,
    capacityLiter > 0
      ? Math.round((point.volumeLiter / capacityLiter) * 10_000) / 100
      : "",
    point.sampleCount,
  ]);

  return [
    TANK_DAILY_CSV_HEADERS.join(","),
    ...rows.map((row) => row.map(escapeCsvValue).join(",")),
  ]
    .join("\r\n")
    .concat("\r\n");
}

export function getDailyExportFilenameSegment(
  history: ChartHistoryPoint[],
): string {
  const [first] = history;
  const last = history.at(-1);

  return first && last
    ? `harian_${formatFilenameDate(new Date(first.receivedAt))}_sampai_${formatFilenameDate(new Date(last.receivedAt))}`
    : "harian_kosong";
}

export function createTankReadingsCsvFilename({
  period,
  siteCode,
  tankId,
  tankName,
}: TankReadingsCsvFilenameOptions): string {
  return [
    "solartank",
    sanitizeFilenameSegment(siteCode ?? tankId),
    sanitizeFilenameSegment(tankName),
    "reading",
    period.filenameSegment,
  ]
    .join("_")
    .concat(".csv");
}

import { addDays, parseTime, startOfDisplayDay } from "./display-day";

// Riwayat isi tangki yang sudah diringkas untuk grafik. Server mengirim paling
// banyak sekitar 490 titik (24 jam per 5 menit, 7 hari per jam, 30 hari per
// tanggal), bukan ribuan bacaan lengkap setiap kali halaman disegarkan. Riwayat
// dari bacaan pertama ("Semua") baru diminta saat orang memilihnya.

export type ChartRangeKey = "day" | "week" | "month";

export type ChartHistoryPoint = {
  receivedAt: string; // awal kotak waktunya
  sampleCount: number;
  volumeLiter: number;
};

export type TankChartHistory = Record<ChartRangeKey, ChartHistoryPoint[]>;

type VolumeSample = {
  receivedAt: string;
  sampleCount?: number;
  volumeLiter: number;
};

const MINUTE_MS = 60_000;
const DAY_MINUTES = 24 * 60;
// Riwayat yang masih pendek tetap digambar selebar satu minggu.
const MIN_FULL_HISTORY_DAYS = 7;

export const CHART_BUCKET_MINUTES: Record<ChartRangeKey | "all", number> = {
  all: DAY_MINUTES,
  day: 5,
  week: 60,
  month: DAY_MINUTES,
};

const CALENDAR_DAYS: Record<Exclude<ChartRangeKey, "day">, number> = {
  week: 7,
  month: 30,
};

// Rentang waktu grafik dan unduhan CSV. "day" = 24 jam terakhir; "week" dan
// "month" = 7 dan 30 tanggal terakhir (zona Jakarta), termasuk hari ini.
// Semuanya dihitung dari sekarang, bukan dari bacaan terakhir, jadi alat yang
// berhenti mengirim terlihat sebagai bagian yang kosong.
export function getChartWindow(
  rangeKey: ChartRangeKey,
  now: Date,
): { end: Date; start: Date } {
  if (rangeKey === "day") {
    const bucketMs = CHART_BUCKET_MINUTES.day * MINUTE_MS;
    const end = new Date((Math.floor(now.getTime() / bucketMs) + 1) * bucketMs);

    return { end, start: addDays(end, -1) };
  }

  const end = addDays(startOfDisplayDay(now.getTime()), 1);
  return { end, start: addDays(end, -CALENDAR_DAYS[rangeKey]) };
}

// Rentang "Semua": dari tanggal bacaan pertama sampai hari ini.
export function getFullHistoryWindow(
  history: ChartHistoryPoint[],
  now: Date,
): { end: Date; start: Date } {
  const end = addDays(startOfDisplayDay(now.getTime()), 1);
  const latestStart = addDays(end, -MIN_FULL_HISTORY_DAYS);
  const first = history[0] ? parseTime(history[0].receivedAt) : null;

  if (first === null || first >= latestStart.getTime()) {
    return { end, start: latestStart };
  }

  return { end, start: startOfDisplayDay(first) };
}

function average(
  samples: VolumeSample[],
  getBucketStart: (time: number) => number | null,
): ChartHistoryPoint[] {
  const buckets = new Map<number, { count: number; total: number }>();

  for (const sample of samples) {
    const time = parseTime(sample.receivedAt);
    const start = time === null ? null : getBucketStart(time);

    if (start === null) {
      continue;
    }

    const count = Math.max(1, Math.round(sample.sampleCount ?? 1));
    const bucket = buckets.get(start) ?? { count: 0, total: 0 };
    bucket.count += count;
    bucket.total += sample.volumeLiter * count;
    buckets.set(start, bucket);
  }

  return [...buckets.entries()]
    .sort(([first], [second]) => first - second)
    .map(([start, { count, total }]) => ({
      receivedAt: new Date(start).toISOString(),
      sampleCount: count,
      volumeLiter: Math.round((total / count) * 100) / 100,
    }));
}

function summarize(
  samples: VolumeSample[],
  rangeKey: ChartRangeKey,
  now: Date,
): ChartHistoryPoint[] {
  const window = getChartWindow(rangeKey, now);
  const startMs = window.start.getTime();
  const endMs = window.end.getTime();
  const bucketMs = CHART_BUCKET_MINUTES[rangeKey] * MINUTE_MS;

  return average(samples, (time) =>
    time < startMs || time >= endMs
      ? null
      : startMs + Math.floor((time - startMs) / bucketMs) * bucketMs,
  );
}

// Rata-rata per tanggal (zona Jakarta) dari semua bacaan.
export function buildDailyHistory(
  samples: VolumeSample[],
): ChartHistoryPoint[] {
  return average(samples, (time) => startOfDisplayDay(time).getTime());
}

export function buildTankChartHistory(
  samples: VolumeSample[],
  now: Date,
): TankChartHistory {
  return {
    day: summarize(samples, "day", now),
    week: summarize(samples, "week", now),
    month: summarize(samples, "month", now),
  };
}

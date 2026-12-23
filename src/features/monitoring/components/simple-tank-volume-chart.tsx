"use client";

import { Download, LoaderCircle } from "lucide-react";
import {
  type KeyboardEvent,
  type PointerEvent,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";

import { SECONDARY_BUTTON_CLASS } from "@/components/ui/button-class";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { formatNumber } from "@/lib/format";
import type { ChartHistoryPoint } from "../domain/chart-history";
import {
  buildSimpleTankTrend,
  SIMPLE_TANK_CHART_RANGES,
  type SimpleTankChartRangeKey,
  type SimpleTankTrendByRange,
  type SimpleTankTrendModel,
} from "../domain/simple-tank-detail-model";

const FALLBACK_SIZE = { height: 288, width: 960 };
const PADDING = { bottom: 32, left: 48, right: 16, top: 16 };
const PERCENT_TICKS = [0, 25, 50, 75, 100] as const;
// Lebar yang dibutuhkan satu label tanggal supaya tidak menempel ke tetangganya.
const MIN_TICK_SPACING = 56;
// Batas yang sama dengan status isi tangki (getLevelStatus).
const LEVEL_LINES = [
  { className: "stroke-amber-500", label: "Rendah 30%", percent: 30 },
  { className: "stroke-red-600", label: "Kritis 15%", percent: 15 },
] as const;
const RANGE_OPTIONS = SIMPLE_TANK_CHART_RANGES.map((range) => ({
  label: range.label,
  value: range.key,
}));

const EMPTY_TEXT: Record<SimpleTankChartRangeKey, string> = {
  all: "Belum ada bacaan yang tersimpan.",
  day: "Tidak ada bacaan dalam 24 jam terakhir.",
  month: "Tidak ada bacaan dalam 30 hari terakhir.",
  week: "Tidak ada bacaan dalam 7 hari terakhir.",
};

type FullHistory =
  | { status: "failed" | "idle" | "loading" }
  | { status: "ready"; trend: SimpleTankTrendModel };

async function fetchFullHistory(tankId: string): Promise<SimpleTankTrendModel> {
  const response = await fetch(
    `/api/tanks/${encodeURIComponent(tankId)}/readings/daily`,
    { cache: "no-store" },
  );

  if (!response.ok) {
    throw new Error(`Riwayat tidak terkirim (${response.status}).`);
  }

  const { data } = (await response.json()) as {
    data: { generatedAt: string; items: ChartHistoryPoint[] };
  };

  return buildSimpleTankTrend(data.items, "all", new Date(data.generatedAt));
}

// Grafik isi tangki dari riwayat yang tersimpan. Bagian tanpa data dibiarkan
// kosong dan diberi garis miring; garisnya tidak pernah disambung melewatinya.
// 24 jam, 7 hari, dan 30 hari ikut dikirim bersama halaman; "Semua" baru diambil
// saat dipilih.
export function SimpleTankVolumeChart({
  capacityLiter,
  tankId,
  trends,
}: {
  capacityLiter: number;
  tankId: string;
  trends: SimpleTankTrendByRange;
}) {
  const emptyPatternId = useId();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [rangeKey, setRangeKey] = useState<SimpleTankChartRangeKey>("day");
  const [size, setSize] = useState(FALLBACK_SIZE);
  const [fullHistory, setFullHistory] = useState<FullHistory>({
    status: "idle",
  });
  const waitingTrend = useMemo(
    () => buildSimpleTankTrend([], "all", new Date(trends.day.domainEnd)),
    [trends.day.domainEnd],
  );
  const trend =
    rangeKey !== "all"
      ? trends[rangeKey]
      : fullHistory.status === "ready"
        ? fullHistory.trend
        : waitingTrend;
  const waitingFor =
    rangeKey === "all" && fullHistory.status !== "ready"
      ? fullHistory.status
      : null;

  const loadFullHistory = useCallback(async () => {
    setFullHistory({ status: "loading" });

    try {
      setFullHistory({
        status: "ready",
        trend: await fetchFullHistory(tankId),
      });
    } catch {
      setFullHistory({ status: "failed" });
    }
  }, [tankId]);

  useEffect(() => {
    const svg = svgRef.current;

    if (!svg) {
      return;
    }

    const observer = new ResizeObserver(() => {
      const rect = svg.getBoundingClientRect();
      setSize({
        height: Math.max(200, Math.round(rect.height)),
        width: Math.max(280, Math.round(rect.width)),
      });
    });
    observer.observe(svg);

    return () => observer.disconnect();
  }, []);

  const plot = useMemo(() => {
    const width = size.width - PADDING.left - PADDING.right;
    const height = size.height - PADDING.top - PADDING.bottom;
    const bottom = PADDING.top + height;
    const toPercent = (liter: number) =>
      capacityLiter > 0 ? (liter / capacityLiter) * 100 : 0;
    // Bacaan di atas kapasitas tetap terlihat, jadi sumbunya boleh lewat 100%.
    const maxPercent = Math.max(
      100,
      ...trend.points.map((point) => toPercent(point.volumeLiter)),
    );
    const toX = (ratio: number) => PADDING.left + ratio * width;
    const toY = (percent: number) =>
      bottom - Math.max(0, percent / maxPercent) * height;
    const points = trend.points.map((point) => {
      const percent = toPercent(point.volumeLiter);

      return { ...point, percent, x: toX(point.xRatio), y: toY(percent) };
    });
    const tickStep = Math.max(
      1,
      Math.ceil((trend.xTicks.length * MIN_TICK_SPACING) / width),
    );
    const xTicks = trend.xTicks.filter((_, index) => index % tickStep === 0);
    const byStart = new Map(points.map((point) => [point.bucketStart, point]));
    const segments = trend.segments.map((segment) => {
      const coordinates = segment.points.flatMap(
        (point) => byStart.get(point.bucketStart) ?? [],
      );
      const line = coordinates
        .map(
          (point, index) => `${index === 0 ? "M" : "L"}${point.x} ${point.y}`,
        )
        .join(" ");

      return {
        area:
          coordinates.length > 1
            ? `${line} L${coordinates.at(-1)!.x} ${bottom} L${coordinates[0]!.x} ${bottom} Z`
            : "",
        // Satu bacaan yang berdiri sendiri tidak punya garis, jadi diberi titik.
        dot: coordinates.length === 1 ? coordinates[0]! : null,
        id: segment.id,
        line,
      };
    });

    return { bottom, points, segments, toX, toY, xTicks };
  }, [capacityLiter, size, trend]);

  const active = activeIndex === null ? null : plot.points[activeIndex];

  function handlePointerMove(event: PointerEvent<SVGSVGElement>) {
    if (plot.points.length === 0) {
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * size.width;
    let nearest = 0;

    plot.points.forEach((point, index) => {
      if (Math.abs(point.x - x) < Math.abs(plot.points[nearest]!.x - x)) {
        nearest = index;
      }
    });
    setActiveIndex(nearest);
  }

  function handleKeyDown(event: KeyboardEvent<SVGSVGElement>) {
    const step =
      event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;

    if (step === 0 || plot.points.length === 0) {
      return;
    }

    event.preventDefault();
    setActiveIndex((current) =>
      Math.min(
        plot.points.length - 1,
        Math.max(0, (current ?? plot.points.length) + step),
      ),
    );
  }

  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          className="w-full sm:w-96"
          label="Rentang waktu grafik"
          onChange={(value) => {
            setRangeKey(value);
            setActiveIndex(null);

            if (
              value === "all" &&
              (fullHistory.status === "idle" || fullHistory.status === "failed")
            ) {
              void loadFullHistory();
            }
          }}
          options={RANGE_OPTIONS}
          value={rangeKey}
        />
        <a
          aria-label={
            rangeKey === "all"
              ? "Unduh CSV rata-rata per tanggal sejak bacaan pertama"
              : `Unduh CSV untuk ${trend.range.label} terakhir`
          }
          className={SECONDARY_BUTTON_CLASS}
          href={`/api/tanks/${encodeURIComponent(tankId)}/readings/export?range=${rangeKey}`}
        >
          <Download aria-hidden="true" className="size-4" />
          Unduh CSV
        </a>
      </div>

      <div
        aria-busy={waitingFor === "loading"}
        className="relative mt-4 min-w-0"
      >
        <svg
          aria-label={
            waitingFor
              ? "Grafik isi tangki, riwayat sejak bacaan pertama belum dimuat."
              : `Grafik isi tangki, ${trend.periodLabel}. ${
                  trend.points.length === 0
                    ? EMPTY_TEXT[rangeKey]
                    : "Pakai panah kiri dan kanan untuk membaca nilainya."
                }`
          }
          className="block h-64 w-full min-w-0 touch-pan-y rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy-deep/40 sm:h-72"
          onBlur={() => setActiveIndex(null)}
          onKeyDown={handleKeyDown}
          onPointerLeave={() => setActiveIndex(null)}
          onPointerMove={handlePointerMove}
          ref={svgRef}
          role="img"
          tabIndex={0}
          viewBox={`0 0 ${size.width} ${size.height}`}
        >
          <defs>
            <pattern
              height="8"
              id={emptyPatternId}
              patternTransform="rotate(45)"
              patternUnits="userSpaceOnUse"
              width="8"
            >
              <line className="stroke-zinc-300" x1="0" x2="0" y1="0" y2="8" />
            </pattern>
          </defs>
          {(waitingFor ? [] : trend.emptyRanges).map((range) => (
            <rect
              fill={`url(#${emptyPatternId})`}
              height={plot.bottom - PADDING.top}
              key={range.id}
              width={Math.max(
                0,
                plot.toX(range.xEndRatio) - plot.toX(range.xStartRatio),
              )}
              x={plot.toX(range.xStartRatio)}
              y={PADDING.top}
            />
          ))}

          {PERCENT_TICKS.map((percent) => {
            const y = plot.toY(percent);

            return (
              <g key={percent}>
                <line
                  className="stroke-zinc-200"
                  x1={PADDING.left}
                  x2={size.width - PADDING.right}
                  y1={y}
                  y2={y}
                />
                <text
                  className="fill-zinc-500 text-xs tabular-nums"
                  textAnchor="end"
                  x={PADDING.left - 8}
                  y={y + 4}
                >
                  {percent}%
                </text>
              </g>
            );
          })}

          {(waitingFor ? [] : plot.xTicks).map((tick) => (
            <text
              className="fill-zinc-500 text-xs tabular-nums"
              key={tick.label + tick.xRatio}
              textAnchor={
                tick.xRatio < 0.03
                  ? "start"
                  : tick.xRatio > 0.97
                    ? "end"
                    : "middle"
              }
              x={plot.toX(tick.xRatio)}
              y={size.height - 10}
            >
              {tick.label}
            </text>
          ))}

          {LEVEL_LINES.map((level) => {
            const y = plot.toY(level.percent);

            return (
              <g key={level.label}>
                <line
                  className={level.className}
                  strokeDasharray="3 5"
                  strokeWidth="1"
                  x1={PADDING.left}
                  x2={size.width - PADDING.right}
                  y1={y}
                  y2={y}
                />
                <text
                  className="fill-zinc-600 text-[11px]"
                  x={PADDING.left + 6}
                  y={y - 4}
                >
                  {level.label}
                </text>
              </g>
            );
          })}

          {plot.segments.map((segment) => (
            <g key={segment.id}>
              {segment.area ? (
                <path className="fill-brand-navy-deep/10" d={segment.area} />
              ) : null}
              <path
                className="fill-none stroke-brand-navy-deep"
                d={segment.line}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
              />
              {segment.dot ? (
                <circle
                  className="fill-brand-navy-deep"
                  cx={segment.dot.x}
                  cy={segment.dot.y}
                  r="3"
                />
              ) : null}
            </g>
          ))}

          {active ? (
            <g>
              <line
                className="stroke-brand-navy-deep/40"
                x1={active.x}
                x2={active.x}
                y1={PADDING.top}
                y2={plot.bottom}
              />
              <circle
                className="fill-brand-navy-deep stroke-white"
                cx={active.x}
                cy={active.y}
                r="5"
                strokeWidth="2"
              />
            </g>
          ) : null}
        </svg>

        {waitingFor ? (
          <div className="absolute inset-0 grid place-items-center pb-8 pl-12 text-center">
            {waitingFor === "failed" ? (
              <div className="rounded-lg bg-white px-4 py-3 text-sm text-zinc-600">
                <p className="font-semibold text-zinc-950">
                  Riwayat belum bisa dimuat.
                </p>
                <button
                  className={`mt-3 ${SECONDARY_BUTTON_CLASS}`}
                  onClick={() => void loadFullHistory()}
                  type="button"
                >
                  Coba lagi
                </button>
              </div>
            ) : (
              <p
                className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-3 text-sm font-semibold text-zinc-600"
                role="status"
              >
                <LoaderCircle
                  aria-hidden="true"
                  className="size-4 animate-spin motion-reduce:animate-none"
                />
                Memuat riwayat
              </p>
            )}
          </div>
        ) : trend.points.length === 0 ? (
          <div className="pointer-events-none absolute inset-0 grid place-items-center px-16 pb-8 text-center">
            <p className="max-w-xs rounded-lg bg-white/90 px-4 py-3 text-sm text-zinc-600">
              <span className="block font-semibold text-zinc-950">
                {EMPTY_TEXT[rangeKey]}
              </span>
              {rangeKey === "all"
                ? "Grafik muncul setelah alat mengirim."
                : "Pilih rentang yang lebih panjang untuk melihat bacaan sebelumnya."}
            </p>
          </div>
        ) : null}

        {active ? (
          <div
            className={`pointer-events-none absolute top-2 z-10 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm shadow-md ${
              active.x > size.width * 0.6 ? "-translate-x-full" : ""
            }`}
            style={{
              left: `calc(${(active.x / size.width) * 100}% + ${active.x > size.width * 0.6 ? "-12px" : "12px"})`,
            }}
          >
            <p className="font-semibold tabular-nums text-zinc-950">
              {formatNumber(active.percent, 0)}% ·{" "}
              {formatNumber(active.volumeLiter, 0)} L
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">
              {active.fullTimeLabel}
            </p>
          </div>
        ) : null}
      </div>

      <p className="mt-2 text-xs leading-5 text-zinc-500">
        {waitingFor
          ? "Rata-rata per tanggal sejak bacaan pertama."
          : `${trend.range.bucketLabel.replace(/^r/, "R")}, ${trend.periodLabel} WIB. 100% = ${formatNumber(capacityLiter, 0)} liter.`}
        {!waitingFor && trend.points.length > 0 && trend.longestEmptyLabel
          ? ` Bagian bergaris miring berarti tidak ada data, paling lama ${trend.longestEmptyLabel}.`
          : ""}
      </p>
    </div>
  );
}

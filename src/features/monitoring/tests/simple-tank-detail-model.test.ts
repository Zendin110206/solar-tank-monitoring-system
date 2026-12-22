import { describe, expect, it } from "vitest";
import type { ChartHistoryPoint } from "../domain/chart-history";
import {
  buildSimpleTankDetail,
  buildSimpleTankTrend,
} from "../domain/simple-tank-detail-model";
import { buildTankDetail } from "../domain/tank-detail-view-model";

const wib = (text: string) => new Date(`${text}+07:00`);
const point = (time: string, volumeLiter: number): ChartHistoryPoint => ({
  receivedAt: wib(`2026-07-02T${time}:00`).toISOString(),
  sampleCount: 1,
  volumeLiter,
});

describe("simple tank detail model", () => {
  it("membuat detail ringkas dan grafik dari riwayat yang sudah diringkas", () => {
    const now = new Date("2026-06-25T07:45:00.000Z");
    const detail = buildTankDetail("tank-tph-main", { now });

    if (!detail) {
      throw new Error("Expected tank-tph-main detail.");
    }

    const simpleDetail = buildSimpleTankDetail(
      detail,
      {
        day: [
          {
            receivedAt: "2026-06-25T07:40:00.000Z",
            sampleCount: 15,
            volumeLiter: 3900,
          },
        ],
        month: [],
        week: [],
      },
      now,
    );

    expect(simpleDetail).toMatchObject({
      siteCode: "CONTOH-A",
      deviceCode: "demo-tph-01",
      deviceStatusLabel: "Online",
      volumeLiter: 3900,
      capacityLiter: 5000,
    });
    expect(simpleDetail.chartTrends.day.points).toEqual([
      expect.objectContaining({ sampleCount: 15, volumeLiter: 3900 }),
    ]);
    expect(simpleDetail.chartTrends.week.points).toEqual([]);
  });

  it("menggambar 24 jam terakhir dengan garis bantu di jam 00, 06, 12, dan 18", () => {
    const trend = buildSimpleTankTrend(
      [point("10:20", 322)],
      "day",
      wib("2026-07-02T10:22:00"),
    );

    expect(trend.domainStart).toBe(wib("2026-07-01T10:25:00").toISOString());
    expect(trend.domainEnd).toBe(wib("2026-07-02T10:25:00").toISOString());
    expect(trend.periodLabel).toBe("01 Jul, 10:25 sampai 02 Jul, 10:25");
    expect(trend.range.label).toBe("24 jam");
    expect(trend.xTicks.map((tick) => tick.label)).toEqual([
      "12:00",
      "18:00",
      "00:00",
      "06:00",
    ]);
    expect(
      trend.xTicks.every((tick) => tick.xRatio > 0 && tick.xRatio < 1),
    ).toBe(true);
    // Bacaan terbaru ada di ujung kanan.
    expect(trend.points[0]?.xRatio).toBeGreaterThan(0.99);
  });

  it("memutus garis saat tidak ada data, dan tidak menggeser titik di luar rentang", () => {
    const trend = buildSimpleTankTrend(
      [
        {
          receivedAt: wib("2026-06-30T10:00:00").toISOString(),
          sampleCount: 1,
          volumeLiter: 100,
        },
        point("10:00", 320),
        point("10:05", 321),
        point("10:30", 322),
      ],
      "day",
      wib("2026-07-02T11:00:00"),
    );

    expect(trend.gapThresholdMinutes).toBe(15);
    expect(trend.points).toHaveLength(3);
    expect(trend.segments.map((segment) => segment.points.length)).toEqual([
      2, 1,
    ]);
    expect(trend.gaps).toHaveLength(1);
    expect(trend.gaps[0]).toMatchObject({
      durationLabel: "25 menit",
      thresholdMinutes: 15,
    });
  });

  it("menandai bagian tanpa data, termasuk sejak bacaan terakhir sampai sekarang", () => {
    const trend = buildSimpleTankTrend(
      [point("04:00", 320), point("04:05", 321), point("06:00", 322)],
      "day",
      wib("2026-07-02T10:00:00"),
    );

    expect(trend.emptyRanges.map((range) => range.durationLabel)).toEqual([
      // Rentangnya mulai 1 Juli 10.05.
      "17 jam 55 menit",
      "1 jam 50 menit",
      "3 jam 55 menit",
    ]);
    expect(trend.longestEmptyLabel).toBe("17 jam 55 menit");
    expect(trend.emptyRanges.at(-1)?.xEndRatio).toBeGreaterThan(0.99);
  });

  it("menampilkan seluruh rentang kosong bila tidak ada bacaan", () => {
    const trend = buildSimpleTankTrend([], "day", wib("2026-07-02T10:00:00"));

    expect(trend.points).toEqual([]);
    expect(trend.emptyRanges).toHaveLength(1);
    expect(trend.emptyRanges[0]?.xStartRatio).toBe(0);
  });

  it("tidak menganggap sisa hari ini yang belum terjadi sebagai data yang hilang", () => {
    const trend = buildSimpleTankTrend(
      [
        {
          receivedAt: wib("2026-07-02T10:00:00").toISOString(),
          sampleCount: 1,
          volumeLiter: 100,
        },
      ],
      "week",
      wib("2026-07-02T10:30:00"),
    );

    expect(trend.emptyRanges).toHaveLength(1);
    expect(trend.emptyRanges[0]?.xStartRatio).toBe(0);
  });

  it("menulis tanggal saja untuk grafik 30 hari", () => {
    const trend = buildSimpleTankTrend(
      [point("00:00", 400)],
      "month",
      wib("2026-07-02T20:00:00"),
    );

    expect(trend.periodLabel).toBe("03 Jun sampai 02 Jul");
    expect(trend.points[0]).toMatchObject({
      fullTimeLabel: "02 Jul",
      volumeLiter: 400,
    });
    expect(trend.xTicks.at(-1)?.label).toBe("02 Jul");
  });

  it("menggambar seluruh riwayat per tanggal dengan label bulan", () => {
    const now = new Date("2026-12-23T01:40:00+07:00");
    const history = [
      "2025-11-20",
      "2025-11-21",
      "2026-08-01",
      "2026-12-23",
    ].map((date) => ({
      receivedAt: new Date(`${date}T00:00:00+07:00`).toISOString(),
      sampleCount: 288,
      volumeLiter: 600,
    }));
    const trend = buildSimpleTankTrend(history, "all", now);

    expect(trend.periodLabel).toBe("20 Nov 2025 sampai 23 Des 2026");
    expect(trend.points.map((point) => point.fullTimeLabel)).toEqual([
      "20 Nov 2025",
      "21 Nov 2025",
      "01 Agu 2026",
      "23 Des 2026",
    ]);
    // Tahun ditulis di label pertama dan saat berganti saja.
    expect(trend.xTicks.map((tick) => tick.label)).toEqual([
      "Des 2025",
      "Mar 2026",
      "Jun",
      "Sep",
      "Des",
    ]);
    expect(
      trend.xTicks.every((tick) => tick.xRatio >= 0 && tick.xRatio < 1),
    ).toBe(true);
    expect(trend.segments).toHaveLength(3);
    expect(trend.longestEmptyLabel).toBe("252 hari");
  });

  it("memakai label tanggal bila seluruh riwayatnya masih pendek", () => {
    const trend = buildSimpleTankTrend(
      [
        {
          receivedAt: "2026-07-01T17:00:00.000Z",
          sampleCount: 1,
          volumeLiter: 600,
        },
      ],
      "all",
      new Date("2026-07-02T11:00:00+07:00"),
    );

    expect(trend.xTicks.map((tick) => tick.label)).toEqual([
      "26 Jun",
      "28 Jun",
      "30 Jun",
      "02 Jul",
    ]);
  });
});

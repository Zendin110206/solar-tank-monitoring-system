import { describe, expect, it } from "vitest";

import {
  buildDailyHistory,
  buildTankChartHistory,
  getChartWindow,
  getFullHistoryWindow,
} from "../domain/chart-history";

// Semua waktu ditulis dalam WIB (+07:00) supaya mudah dibaca.
const wib = (text: string) => new Date(`${text}+07:00`);
const iso = (text: string) => wib(text).toISOString();

describe("riwayat ringkas untuk grafik", () => {
  it("memakai 24 jam terakhir, juga tepat lewat tengah malam", () => {
    const { end, start } = getChartWindow("day", wib("2026-07-02T00:07:00"));

    expect(end.toISOString()).toBe(iso("2026-07-02T00:10:00"));
    expect(start.toISOString()).toBe(iso("2026-07-01T00:10:00"));
  });

  it("memakai 7 dan 30 tanggal terakhir di zona Jakarta", () => {
    // 01.30 WIB masih tanggal kemarin menurut UTC.
    const now = wib("2026-07-02T01:30:00");

    expect(getChartWindow("week", now)).toEqual({
      end: wib("2026-07-03T00:00:00"),
      start: wib("2026-06-26T00:00:00"),
    });
    expect(getChartWindow("month", now)).toEqual({
      end: wib("2026-07-03T00:00:00"),
      start: wib("2026-06-03T00:00:00"),
    });
  });

  it("merata-rata tiap kotak waktu menurut jumlah sampelnya", () => {
    const history = buildTankChartHistory(
      [
        {
          receivedAt: iso("2026-07-02T10:21:00"),
          sampleCount: 15,
          volumeLiter: 100,
        },
        {
          receivedAt: iso("2026-07-02T10:24:00"),
          sampleCount: 5,
          volumeLiter: 200,
        },
        { receivedAt: iso("2026-07-02T10:40:00"), volumeLiter: 300 },
      ],
      wib("2026-07-02T11:00:00"),
    );

    expect(history.day).toEqual([
      {
        receivedAt: iso("2026-07-02T10:20:00"),
        sampleCount: 20,
        volumeLiter: 125,
      },
      {
        receivedAt: iso("2026-07-02T10:40:00"),
        sampleCount: 1,
        volumeLiter: 300,
      },
    ]);
    expect(history.week).toEqual([
      {
        receivedAt: iso("2026-07-02T10:00:00"),
        sampleCount: 21,
        volumeLiter: 133.33,
      },
    ]);
    expect(history.month[0]?.receivedAt).toBe(iso("2026-07-02T00:00:00"));
  });

  it("membiarkan 24 jam terakhir kosong bila alatnya sudah lama diam", () => {
    const history = buildTankChartHistory(
      [{ receivedAt: iso("2026-06-28T10:00:00"), volumeLiter: 500 }],
      wib("2026-07-02T11:00:00"),
    );

    expect(history.day).toEqual([]);
    expect(history.week).toHaveLength(1);
  });

  it("meringkas seluruh riwayat menjadi satu titik per tanggal WIB", () => {
    const history = buildDailyHistory([
      // 23.58 dan 00.02 WIB: dua tanggal, walau di UTC keduanya tanggal 1.
      {
        receivedAt: iso("2026-07-01T23:58:00"),
        sampleCount: 3,
        volumeLiter: 400,
      },
      {
        receivedAt: iso("2026-07-02T00:02:00"),
        sampleCount: 1,
        volumeLiter: 100,
      },
      {
        receivedAt: iso("2026-07-02T12:00:00"),
        sampleCount: 3,
        volumeLiter: 200,
      },
    ]);

    expect(history).toEqual([
      {
        receivedAt: iso("2026-07-01T00:00:00"),
        sampleCount: 3,
        volumeLiter: 400,
      },
      {
        receivedAt: iso("2026-07-02T00:00:00"),
        sampleCount: 4,
        volumeLiter: 175,
      },
    ]);
  });

  it("memulai rentang Semua dari tanggal bacaan pertama, paling sempit 7 hari", () => {
    const now = wib("2026-07-02T01:30:00");
    const point = (text: string) => ({
      receivedAt: iso(text),
      sampleCount: 1,
      volumeLiter: 100,
    });
    const end = wib("2026-07-03T00:00:00");

    expect(
      getFullHistoryWindow(
        [point("2025-11-20T00:00:00"), point("2026-07-02T00:00:00")],
        now,
      ),
    ).toEqual({ end, start: wib("2025-11-20T00:00:00") });
    expect(getFullHistoryWindow([point("2026-07-01T00:00:00")], now)).toEqual({
      end,
      start: wib("2026-06-26T00:00:00"),
    });
    expect(getFullHistoryWindow([], now)).toEqual({
      end,
      start: wib("2026-06-26T00:00:00"),
    });
  });

  it("tetap kecil walau bacaannya sebulan penuh", () => {
    const now = wib("2026-07-31T23:59:00");
    const samples = Array.from({ length: 30 * 288 }, (_, index) => ({
      receivedAt: new Date(now.getTime() - index * 300_000).toISOString(),
      volumeLiter: 400,
    }));
    const history = buildTankChartHistory(samples, now);

    expect(history.day).toHaveLength(288);
    expect(history.week).toHaveLength(7 * 24);
    expect(history.month).toHaveLength(30);
    expect(JSON.stringify(history).length).toBeLessThan(50_000);
  });
});

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  getTankChartHistory,
  getTankDailyHistory,
} from "../../server/monitoring-storage";
import {
  createTestDatabase,
  insertFictionalLocation,
  type TestDatabase,
} from "./mysql-test-database";

// Tes integrasi: riwayat untuk grafik dihitung dari baris 5 menit di MySQL asli.
// Waktu ditulis dalam WIB (+07:00) supaya mudah dibaca.

const utc = (wib: string) =>
  new Date(`${wib}+07:00`).toISOString().replace("T", " ").replace("Z", "");
const iso = (wib: string) => new Date(`${wib}+07:00`).toISOString();

let database: TestDatabase;

async function insertRollup(
  suffix: string,
  receivedAt: string,
  volumeLiter: number,
  sampleCount: number,
) {
  await database.connection.query(
    `INSERT INTO monitoring_readings (id, device_id, tank_id, measured_at, received_at,
       sensor_distance_cm, fuel_height_cm, volume_liter, fill_percent, runtime_hour,
       reading_resolution, bucket_start, bucket_end, sample_count)
     VALUES (?, ?, ?, ?, ?, 50, 50, ?, ?, 100, '5m', ?, ?, ?)`,
    [
      `${suffix}-${receivedAt}`,
      `device-${suffix}`,
      `tank-${suffix}`,
      utc(receivedAt),
      utc(receivedAt),
      volumeLiter,
      volumeLiter / 12,
      utc(receivedAt),
      utc(receivedAt),
      sampleCount,
    ],
  );
}

describe("riwayat tangki di MySQL (integrasi)", () => {
  beforeAll(async () => {
    database = await createTestDatabase();
    await insertFictionalLocation(database.connection, "a");
    await insertFictionalLocation(database.connection, "b");
    vi.useFakeTimers({
      now: new Date("2026-10-25T10:12:00+07:00"),
      toFake: ["Date"],
    });

    await insertRollup("a", "2025-06-01T08:00:00", 300, 15);
    await insertRollup("a", "2026-10-24T23:58:00", 400, 3);
    await insertRollup("a", "2026-10-25T00:02:00", 100, 1);
    await insertRollup("a", "2026-10-25T10:06:00", 200, 3);
    await insertRollup("b", "2026-10-25T10:06:00", 999, 15);
  });

  afterAll(async () => {
    vi.useRealTimers();
    await database.drop();
  });

  it("menghitung satu titik per tanggal WIB sejak bacaan pertama", async () => {
    expect(await getTankDailyHistory("tank-a")).toEqual([
      {
        receivedAt: iso("2025-06-01T00:00:00"),
        sampleCount: 15,
        volumeLiter: 300,
      },
      {
        receivedAt: iso("2026-10-24T00:00:00"),
        sampleCount: 3,
        volumeLiter: 400,
      },
      {
        receivedAt: iso("2026-10-25T00:00:00"),
        sampleCount: 4,
        volumeLiter: 175,
      },
    ]);
    expect(await getTankDailyHistory("tank-tidak-ada")).toEqual([]);
  });

  it("hanya mengirim titik dalam rentang grafik milik tangki itu", async () => {
    const history = await getTankChartHistory("tank-a");

    expect(history.day.map((point) => point.receivedAt)).toEqual([
      iso("2026-10-24T23:55:00"),
      iso("2026-10-25T00:00:00"),
      iso("2026-10-25T10:05:00"),
    ]);
    expect(history.week).toHaveLength(3);
    expect(history.month.map((point) => point.volumeLiter)).toEqual([400, 175]);
  });
});

import type { RowDataPacket } from "mysql2/promise";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { getMysqlPool } from "@/lib/database/mysql-connection";
import { listLatestMonitoringReadingsByTankFromMysql } from "../../server/repositories/mysql-reading-repository";
import {
  createTestDatabase,
  insertFictionalLocation,
  type TestDatabase,
} from "./mysql-test-database";

// Tes integrasi: bacaan terbaru setiap tangki dicari setiap kali dashboard
// menyegarkan diri, dan riwayatnya tidak pernah dihapus. MySQL harus membaca ujung
// indeksnya, bukan mengurutkan seluruh riwayat.

const ROWS_PER_TANK = 1500;
const FIVE_MINUTES_MS = 5 * 60 * 1000;
const START = Date.parse("2026-10-01T00:00:00Z");

let database: TestDatabase;

const toMysql = (time: number) =>
  new Date(time).toISOString().replace("T", " ").replace("Z", "");

async function insertHistory(
  suffix: string,
  volumeAt: (row: number) => number,
) {
  const rows = Array.from({ length: ROWS_PER_TANK }, (_, row) => {
    const time = toMysql(START + row * FIVE_MINUTES_MS);

    return [
      `${suffix}-${row}`,
      `device-${suffix}`,
      `tank-${suffix}`,
      time,
      time,
      50,
      50,
      volumeAt(row),
      50,
      100,
      "5m",
      time,
      time,
      15,
    ];
  });

  await database.connection.query(
    `INSERT INTO monitoring_readings (id, device_id, tank_id, measured_at, received_at,
       sensor_distance_cm, fuel_height_cm, volume_liter, fill_percent, runtime_hour,
       reading_resolution, bucket_start, bucket_end, sample_count)
     VALUES ?`,
    [rows],
  );
}

describe("bacaan terbaru setiap tangki (integrasi)", () => {
  beforeAll(async () => {
    database = await createTestDatabase();

    for (const suffix of ["a", "b"]) {
      await insertFictionalLocation(database.connection, suffix);
    }

    await insertHistory("a", (row) => row);
    await insertHistory("b", (row) => ROWS_PER_TANK - row);
    await database.connection.query("ANALYZE TABLE monitoring_readings");
  });

  afterAll(() => database.drop());

  it("menemukan baris terakhir tanpa mengurutkan riwayatnya", async () => {
    const query = vi.spyOn(getMysqlPool(), "query");
    const readings = await listLatestMonitoringReadingsByTankFromMysql();
    const sql = String(query.mock.calls[0]?.[0]);
    query.mockRestore();
    const [plan] = await database.connection.query<RowDataPacket[]>(
      `EXPLAIN FORMAT=TREE ${sql}`,
    );

    expect(
      Object.fromEntries(
        readings.map((reading) => [reading.tankId, reading.volumeLiter]),
      ),
    ).toEqual({ "tank-a": ROWS_PER_TANK - 1, "tank-b": 1 });
    expect(JSON.stringify(plan)).toContain("(reverse)");
    expect(JSON.stringify(plan)).not.toContain("Sort");
  });
});

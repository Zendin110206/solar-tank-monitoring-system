import type { RowDataPacket } from "mysql2/promise";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { mockTanks } from "../../data/mock-tanks";
import { normalizeCatPayload } from "../../domain/normalize-reading";
import { findUnusualReading } from "../../domain/unusual-reading";
import {
  listLatestMonitoringReadingsByTankFromMysql,
  saveMonitoringReadingToMysql,
} from "../../server/repositories/mysql-reading-repository";
import {
  createTestDatabase,
  insertFictionalLocation,
  type TestDatabase,
} from "./mysql-test-database";

// Tes integrasi: jarak 0, minus, dan kosong tersimpan sama persis dengan tangki
// yang sungguh penuh. Yang membedakannya hanya ukuran asli sensor di dalam pesan
// terakhir, jadi pesan itu harus sampai utuh ke halaman.

const FULL_LINE_CM = 10;
const MESSAGES = {
  kosong: {},
  minus: { distance: -5 },
  nol: { distance: 0 },
  normal: { distance: 40 },
  penuh: { distance: 0, raw: { distance_raw_cm: FULL_LINE_CM } },
};

let database: TestDatabase;

describe("bacaan tidak wajar (integrasi)", () => {
  beforeAll(async () => {
    database = await createTestDatabase();

    for (const [suffix, payload] of Object.entries(MESSAGES)) {
      const { deviceId, tankId } = await insertFictionalLocation(
        database.connection,
        suffix,
      );
      const reading = normalizeCatPayload({
        payload,
        readingId: `reading-${suffix}`,
        tank: { ...mockTanks[0]!, sensorMountHeightCm: FULL_LINE_CM },
      });
      await saveMonitoringReadingToMysql({ ...reading, deviceId, tankId });
    }
  });

  afterAll(async () => database.drop());

  it("menyimpan jarak 0, minus, dan kosong sama dengan tangki yang sungguh penuh", async () => {
    for (const table of ["monitoring_latest_readings", "monitoring_readings"]) {
      const [rows] = await database.connection.query<RowDataPacket[]>(
        `SELECT DISTINCT sensor_distance_cm, fill_percent FROM ${table}
         WHERE tank_id <> 'tank-normal'`,
      );

      expect(rows).toEqual([
        { fill_percent: "100.00", sensor_distance_cm: "0.00" },
      ]);
    }
  });

  it("tetap bisa membedakannya dari bacaan terakhir setiap tangki", async () => {
    const readings = await listLatestMonitoringReadingsByTankFromMysql();
    const unusual = readings
      .filter((reading) =>
        findUnusualReading(reading, { sensorMountHeightCm: FULL_LINE_CM }),
      )
      .map((reading) => reading.tankId);

    expect(readings).toHaveLength(5);
    expect(unusual.sort()).toEqual(["tank-kosong", "tank-minus", "tank-nol"]);
  });
});

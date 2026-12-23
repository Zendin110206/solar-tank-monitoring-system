import type { RowDataPacket } from "mysql2/promise";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  cleanupMonitoringTanks,
  resetMonitoringReadings,
} from "../../server/maintenance-service";
import { saveMonitoringReadingToMysql } from "@/features/monitoring/server/repositories/mysql-reading-repository";
import type { Reading } from "@/features/monitoring/types/monitoring";
import {
  createTestDatabase,
  insertFictionalLocation,
  insertFictionalUser,
  type TestDatabase,
} from "@/features/monitoring/tests/integration/mysql-test-database";

// Tes integrasi cakupan aksi reset pembacaan. Mengunci perilaku saat ini:
// reset per tangki hanya menyentuh tangki itu, reset semua menghapus seluruh
// riwayat secara permanen (FTM-002) tetapi tidak menyentuh registry dan akun.

const ADMIN = { fullName: "Admin Contoh", id: "usr_admin" };

let database: TestDatabase;
let locationA: Awaited<ReturnType<typeof insertFictionalLocation>>;
let locationB: Awaited<ReturnType<typeof insertFictionalLocation>>;

function reading(
  location: { deviceId: string; tankId: string },
  receivedAt: string,
): Reading {
  return {
    id: `${location.deviceId}-${receivedAt}`,
    deviceId: location.deviceId,
    tankId: location.tankId,
    measuredAt: receivedAt,
    receivedAt,
    sensorDistanceCm: 40,
    fuelHeightCm: 60,
    volumeLiter: 720,
    fillPercent: 60,
    runtimeHour: 137.14,
    rawPayload: {},
  };
}

async function count(sql: string, params: unknown[] = []): Promise<number> {
  const [result] = await database.connection.query<RowDataPacket[]>(
    sql,
    params,
  );
  return Number(result[0].total);
}

async function seedReadings() {
  for (const location of [locationA, locationB]) {
    await saveMonitoringReadingToMysql(
      reading(location, "2026-10-25T03:00:00.000Z"),
    );
    await saveMonitoringReadingToMysql(
      reading(location, "2026-10-25T03:06:00.000Z"),
    );
  }
}

describe("cakupan reset pembacaan di MySQL (integrasi)", () => {
  beforeAll(async () => {
    database = await createTestDatabase();
    locationA = await insertFictionalLocation(database.connection, "a");
    locationB = await insertFictionalLocation(database.connection, "b");
    await insertFictionalUser(database.connection, {
      id: "usr_admin",
      role: "admin",
    });
    await seedReadings();
  });

  afterAll(async () => {
    await database?.drop();
  });

  it("reset satu tangki hanya menghapus pembacaan tangki itu", async () => {
    const result = await resetMonitoringReadings({
      actor: ADMIN,
      tankIds: [locationA.tankId],
    });

    expect(result).toEqual({
      matchedTankCount: 1,
      readingRows: 3,
      totalRows: 3,
    });
    expect(
      await count(
        "SELECT COUNT(*) AS total FROM monitoring_readings WHERE tank_id = ?",
        [locationA.tankId],
      ),
    ).toBe(0);
    expect(
      await count(
        "SELECT COUNT(*) AS total FROM monitoring_readings WHERE tank_id = ?",
        [locationB.tankId],
      ),
    ).toBe(2);
    expect(
      await count(
        "SELECT COUNT(*) AS total FROM monitoring_latest_readings WHERE tank_id = ?",
        [locationB.tankId],
      ),
    ).toBe(1);
  });

  it("mengabaikan tangki yang tidak ada tanpa menghapus apa pun", async () => {
    expect(
      await resetMonitoringReadings({
        actor: ADMIN,
        tankIds: ["tank-tidak-ada"],
      }),
    ).toEqual({ matchedTankCount: 0, readingRows: 0, totalRows: 0 });
    expect(
      await resetMonitoringReadings({ actor: ADMIN, tankIds: [" ", ""] }),
    ).toEqual({
      matchedTankCount: 0,
      readingRows: 0,
      totalRows: 0,
    });
    expect(
      await count("SELECT COUNT(*) AS total FROM monitoring_readings"),
    ).toBe(2);
  });

  it("mempertahankan perilaku saat ini: reset semua menghapus seluruh riwayat permanen (FTM-002) tetapi menyisakan registry dan akun", async () => {
    await seedReadings();

    const result = await resetMonitoringReadings({ actor: ADMIN });

    expect(result).toEqual({
      matchedTankCount: 2,
      readingRows: 6,
      totalRows: 6,
    });
    expect(
      await count(
        `SELECT
           (SELECT COUNT(*) FROM monitoring_readings) +
           (SELECT COUNT(*) FROM monitoring_latest_readings) AS total`,
      ),
    ).toBe(0);
    expect(
      await count(
        `SELECT
           (SELECT COUNT(*) FROM monitoring_sites) +
           (SELECT COUNT(*) FROM monitoring_tanks) +
           (SELECT COUNT(*) FROM monitoring_devices) AS total`,
      ),
    ).toBe(6);
    expect(await count("SELECT COUNT(*) AS total FROM auth_users")).toBe(1);
  });

  it("mencatat siapa, apa, dan berapa banyak yang dihapus, tanpa isi bacaannya", async () => {
    const [events] = await database.connection.query<RowDataPacket[]>(
      `SELECT actor_user_id, event_type, metadata_json
       FROM auth_audit_events ORDER BY created_at, id`,
    );

    // Dua permintaan di atas yang tidak menghapus apa pun tidak dicatat.
    expect(
      events.map((event) => [
        event.actor_user_id,
        event.event_type,
        event.metadata_json,
      ]),
    ).toEqual([
      [
        "usr_admin",
        "monitoring_readings_reset",
        {
          actorName: "Admin Contoh",
          deviceCodes: ["device-contoh-a"],
          newestReadingAt: "2026-10-25T03:06:00.000Z",
          oldestReadingAt: "2026-10-25T03:00:00.000Z",
          readingRows: 2,
          siteCount: 1,
          siteNames: ["STO Contoh a"],
          totalRows: 3,
        },
      ],
      [
        "usr_admin",
        "monitoring_readings_reset_all",
        expect.objectContaining({
          readingRows: 4,
          siteCount: 2,
          siteNames: ["STO Contoh a", "STO Contoh b"],
          totalRows: 6,
        }),
      ],
    ]);
  });

  it("membatalkan penghapusan bila catatannya tidak bisa ditulis", async () => {
    await seedReadings();
    const before = await count(
      "SELECT COUNT(*) AS total FROM monitoring_readings",
    );

    // Admin yang tidak ada melanggar kunci asing di tabel audit.
    await expect(
      resetMonitoringReadings({ actor: { fullName: "?", id: "usr_hilang" } }),
    ).rejects.toThrow();
    await expect(
      cleanupMonitoringTanks({
        actor: { fullName: "?", id: "usr_hilang" },
        tankIds: [locationA.tankId],
      }),
    ).rejects.toThrow();

    expect(before).toBeGreaterThan(0);
    expect(
      await count("SELECT COUNT(*) AS total FROM monitoring_readings"),
    ).toBe(before);
    expect(await count("SELECT COUNT(*) AS total FROM monitoring_tanks")).toBe(
      2,
    );
  });

  it("mencatat tangki yang dihapus beserta alat dan riwayatnya", async () => {
    await cleanupMonitoringTanks({ actor: ADMIN, tankIds: [locationA.tankId] });
    const [events] = await database.connection.query<RowDataPacket[]>(
      `SELECT metadata_json FROM auth_audit_events
       WHERE event_type = 'monitoring_tank_deleted'`,
    );

    expect(events).toHaveLength(1);
    expect(events[0]!.metadata_json).toMatchObject({
      deviceCodes: ["device-contoh-a"],
      readingRows: 2,
      siteNames: ["STO Contoh a"],
    });
    expect(await count("SELECT COUNT(*) AS total FROM monitoring_tanks")).toBe(
      1,
    );
  });
});

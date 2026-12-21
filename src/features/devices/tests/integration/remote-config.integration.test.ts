import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { saveRemoteConfigChange } from "../../server/remote-maintenance-service";
import {
  createTestDatabase,
  type TestDatabase,
} from "@/features/monitoring/tests/integration/mysql-test-database";
import {
  checkIn,
  createActiveDevice,
  reportText,
  rows,
  stubRemoteMaintenanceEnv,
  type ActiveDevice,
} from "./remote-maintenance-fixture";

// Tes integrasi check-in dan setelan jarak jauh (MySQL lokal, route asli).
// Setiap tes penolakan memeriksa bahwa TIDAK ADA yang berubah, sehingga gagal
// pada implementasi yang menyimpan state sebelum buktinya ada.

const keys = vi.hoisted(() => [] as string[]);

vi.mock("../../server/device-key", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("../../server/device-key")>();
  return {
    ...original,
    createDeviceKey: () => {
      const key = `kunci-uji-setelan-jarak-jauh-${keys.length + 1}`;
      keys.push(key);
      return key;
    },
  };
});

let database: TestDatabase;
let imageDirectory: string;
let device: ActiveDevice;
let other: ActiveDevice;

async function deviceState(deviceId = device.deviceId) {
  const [row] = await rows<{ interval_sec: number }>(
    database,
    "SELECT expected_report_interval_sec AS interval_sec FROM monitoring_devices WHERE id = ?",
    [deviceId],
  );
  const configs = await rows<{ id: string; status: string }>(
    database,
    "SELECT id, status FROM monitoring_device_config_changes WHERE device_id = ? ORDER BY created_at, id",
    [deviceId],
  );
  const [state] = await rows<{ total: number }>(
    database,
    "SELECT COUNT(*) AS total FROM monitoring_device_maintenance_state WHERE device_id = ?",
    [deviceId],
  );
  const [events] = await rows<{ total: number }>(
    database,
    "SELECT COUNT(*) AS total FROM monitoring_device_provisioning_events WHERE event_type = 'remote_config_applied'",
  );
  return {
    intervalSec: Number(row?.interval_sec),
    configs: configs.map((item) => `${item.id}:${item.status}`),
    stateRows: Number(state?.total ?? 0),
    appliedEvents: Number(events?.total ?? 0),
  };
}

async function save(sample: number, heartbeat: number, percentTenths: number) {
  return saveRemoteConfigChange({
    adminUserId: "usr_admin",
    requestId: device.requestId,
    settings: {
      sampleIntervalSec: sample,
      heartbeatIntervalSec: heartbeat,
      changePercentTenths: percentTenths,
    },
  });
}

describe("check-in dan setelan jarak jauh (integrasi)", () => {
  beforeAll(async () => {
    imageDirectory = mkdtempSync(path.join(tmpdir(), "ftm-uji-image-"));
    stubRemoteMaintenanceEnv({ publicPem: null, imageDirectory });
    database = await createTestDatabase();
    device = await createActiveDevice({ database, keys, suffix: "a" });
    other = await createActiveDevice({ database, keys, suffix: "b" });
  });

  afterAll(async () => {
    await database?.drop();
    rmSync(imageDirectory, { recursive: true, force: true });
    vi.unstubAllEnvs();
  });

  describe("penolakan tidak mengubah apa pun", () => {
    it("tanpa kunci, kunci salah, kunci perangkat lain, perangkat tak dikenal: 401", async () => {
      const before = await deviceState();
      expect((await checkIn(device.deviceCode, null)).status).toBe(401);
      expect((await checkIn(device.deviceCode, "kunci-salah")).status).toBe(
        401,
      );
      expect((await checkIn(device.deviceCode, other.deviceKey)).status).toBe(
        401,
      );
      expect(
        (await checkIn("perangkat-tak-dikenal", device.deviceKey)).status,
      ).toBe(401);
      expect(await deviceState()).toEqual(before);
      expect(before.stateRows).toBe(0);
    });

    it("laporan rusak 400 dan laporan terlalu besar 413", async () => {
      const before = await deviceState();
      const bad = await checkIn(
        device.deviceCode,
        device.deviceKey,
        reportText({ sample_sec: "dua puluh" }),
      );
      expect(bad.status).toBe(400);
      expect(JSON.parse(bad.text)).toMatchObject({ ok: false });
      expect(
        (
          await checkIn(
            device.deviceCode,
            device.deviceKey,
            `${reportText()}\n${"x=1\n".repeat(600)}`,
          )
        ).status,
      ).toBe(413);
      expect(await deviceState()).toEqual(before);
    });

    it("perangkat nonaktif: 403", async () => {
      await database.connection.query(
        "UPDATE monitoring_devices SET is_active = FALSE WHERE id = ?",
        [device.deviceId],
      );
      try {
        expect(
          (await checkIn(device.deviceCode, device.deviceKey)).status,
        ).toBe(403);
        expect((await deviceState()).stateRows).toBe(0);
      } finally {
        await database.connection.query(
          "UPDATE monitoring_devices SET is_active = TRUE WHERE id = ?",
          [device.deviceId],
        );
      }
    });

    it("terlalu sering dari alamat yang sama: 429", async () => {
      const address = "203.0.113.77";
      const statuses: number[] = [];
      for (let index = 0; index < 21; index++) {
        statuses.push(
          (
            await checkIn(other.deviceCode, "kunci-salah", reportText(), {
              address,
            })
          ).status,
        );
      }
      expect(statuses.slice(0, 20).every((status) => status === 401)).toBe(
        true,
      );
      expect(statuses[20]).toBe(429);
    });

    it("setelan di luar batas tidak disimpan", async () => {
      const before = await deviceState();
      await expect(save(20, 10, 30)).rejects.toThrow(/tanda hidup/);
      await expect(save(4, 120, 30)).rejects.toThrow(/Interval ukur/);
      await expect(save(20, 120, 5)).rejects.toThrow(/Ambang/);
      // R-01: tanda hidup = interval ukur ditolak (alat tidak akan punya
      // siklus kosong untuk check-in).
      await expect(save(30, 30, 30)).rejects.toThrow(/2 kali interval ukur/);
      expect(await deviceState()).toEqual(before);
    });
  });

  it("check-in pertama mencatat laporan dan tidak mengubah interval", async () => {
    const result = await checkIn(device.deviceCode, device.deviceKey);
    expect(result.status).toBe(200);
    expect(result.values.get("ftm_check_in")).toBe("1");
    expect(result.values.get("check_in_sec")).toBe("3600");
    expect(result.values.has("config_id")).toBe(false);
    expect(result.values.has("update_id")).toBe(false);
    expect(await deviceState()).toMatchObject({
      intervalSec: 20,
      stateRows: 1,
    });
  });

  it("setelan pending dikirim, tetapi baru applied setelah perangkat melapor memakainya", async () => {
    const { id } = await save(30, 300, 45);
    const first = await checkIn(device.deviceCode, device.deviceKey);
    expect(first.values.get("config_id")).toBe(id);
    expect(first.values.get("sample_sec")).toBe("30");
    expect(first.values.get("heartbeat_sec")).toBe("300");
    expect(first.values.get("change_percent")).toBe("4.5");
    // Sudah dikirim, tetapi perangkat belum melapor: interval tetap.
    expect(await deviceState()).toMatchObject({
      intervalSec: 20,
      configs: [`${id}:pending`],
    });

    // Melapor id yang benar tetapi setelan berjalan berbeda: belum terbukti.
    await checkIn(
      device.deviceCode,
      device.deviceKey,
      reportText({ config_id: id, sample_sec: "30", heartbeat_sec: "120" }),
    );
    // Ambang liter tetap (perintah serial) masih aktif: belum terbukti.
    await checkIn(
      device.deviceCode,
      device.deviceKey,
      reportText({
        config_id: id,
        sample_sec: "30",
        heartbeat_sec: "300",
        change_percent: "4.5",
        change_liter: "25.00",
      }),
    );
    expect(await deviceState()).toMatchObject({
      intervalSec: 20,
      configs: [`${id}:pending`],
      appliedEvents: 0,
    });

    const applied = await checkIn(
      device.deviceCode,
      device.deviceKey,
      reportText({
        config_id: id,
        sample_sec: "30",
        heartbeat_sec: "300",
        change_percent: "4.5",
      }),
    );
    expect(applied.status).toBe(200);
    expect(applied.values.has("config_id")).toBe(false);
    expect(await deviceState()).toMatchObject({
      intervalSec: 300,
      configs: [`${id}:applied`],
      appliedEvents: 1,
    });

    // Laporan dobel: tidak ada yang berubah lagi.
    await checkIn(
      device.deviceCode,
      device.deviceKey,
      reportText({
        config_id: id,
        sample_sec: "30",
        heartbeat_sec: "300",
        change_percent: "4.5",
      }),
    );
    expect(await deviceState()).toMatchObject({
      intervalSec: 300,
      configs: [`${id}:applied`],
      appliedEvents: 1,
    });
  });

  it("setelan baru menggantikan pending lama; laporan terlambat untuk yang lama tidak berlaku", async () => {
    const older = await save(20, 120, 30);
    const newer = await save(40, 240, 50);
    const late = await checkIn(
      device.deviceCode,
      device.deviceKey,
      reportText({
        config_id: older.id,
        sample_sec: "20",
        heartbeat_sec: "120",
        change_percent: "3.0",
      }),
    );
    expect(late.values.get("config_id")).toBe(newer.id);
    const state = await deviceState();
    expect(state.intervalSec).toBe(300);
    expect(state.configs.slice(-2)).toEqual([
      `${older.id}:replaced`,
      `${newer.id}:pending`,
    ]);
  });

  it("setelan yang ditolak perangkat menjadi rejected dan tetap rejected", async () => {
    const pending = await save(50, 250, 60);
    await checkIn(
      device.deviceCode,
      device.deviceKey,
      reportText({ config_rejected: pending.id, config_reason: "invalid" }),
    );
    // Laporan "terpasang" yang datang terlambat tidak mengubah rejected.
    await checkIn(
      device.deviceCode,
      device.deviceKey,
      reportText({
        config_id: pending.id,
        sample_sec: "50",
        heartbeat_sec: "250",
        change_percent: "6.0",
      }),
    );
    const [row] = await rows<{ status: string; device_reason: string }>(
      database,
      "SELECT status, device_reason FROM monitoring_device_config_changes WHERE id = ?",
      [pending.id],
    );
    expect(row).toEqual({ status: "rejected", device_reason: "invalid" });
    expect((await deviceState()).intervalSec).toBe(300);
  });

  it("dua konfirmasi bersamaan: satu applied, satu event, interval sekali", async () => {
    const pending = await save(25, 150, 35);
    const report = reportText({
      config_id: pending.id,
      sample_sec: "25",
      heartbeat_sec: "150",
      change_percent: "3.5",
    });
    const before = (await deviceState()).appliedEvents;
    const results = await Promise.all([
      checkIn(device.deviceCode, device.deviceKey, report),
      checkIn(device.deviceCode, device.deviceKey, report),
    ]);
    expect(results.map((result) => result.status)).toEqual([200, 200]);
    const state = await deviceState();
    expect(state.intervalSec).toBe(150);
    expect(state.configs.at(-1)).toBe(`${pending.id}:applied`);
    expect(state.appliedEvents).toBe(before + 1);
  });

  it("galat database saat check-in: setelan tetap pending dan interval tetap (500)", async () => {
    const pending = await save(20, 120, 30);
    await database.connection.query(
      `CREATE TRIGGER uji_tolak_laporan BEFORE UPDATE ON monitoring_device_maintenance_state
       FOR EACH ROW BEGIN
         SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'uji simpan laporan gagal';
       END`,
    );
    try {
      const result = await checkIn(
        device.deviceCode,
        device.deviceKey,
        reportText({ config_id: pending.id }),
      );
      expect(result.status).toBe(500);
      const state = await deviceState();
      expect(state.intervalSec).toBe(150);
      expect(state.configs.at(-1)).toBe(`${pending.id}:pending`);
    } finally {
      await database.connection.query(
        "DROP TRIGGER IF EXISTS uji_tolak_laporan",
      );
    }
    // Setelah gangguan selesai, laporan yang sama baru membuat applied.
    await checkIn(
      device.deviceCode,
      device.deviceKey,
      reportText({ config_id: pending.id }),
    );
    expect((await deviceState()).intervalSec).toBe(120);
  });

  it("perintah perangkat A tidak pernah sampai ke perangkat B", async () => {
    await save(60, 600, 100);
    const result = await checkIn(other.deviceCode, other.deviceKey);
    expect(result.status).toBe(200);
    expect(result.values.has("config_id")).toBe(false);
  });
});

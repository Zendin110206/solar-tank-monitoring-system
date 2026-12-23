import { readFileSync } from "node:fs";
import path from "node:path";

import type { RowDataPacket } from "mysql2/promise";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/ingest/route";
import {
  approveDeviceRequest,
  downloadDevicePackage,
  listDeviceFirmwareStatus,
  prepareFirmwareChangePackage,
  submitDeviceRequest,
} from "../../server/device-request-service";
import {
  FIRMWARE_V1_TEMPLATE_ID,
  FIRMWARE_V2_TEMPLATE_ID,
} from "../../domain/firmware-catalog";
import { hashDeviceKey } from "../../server/device-key";
import { getDeviceStatus } from "@/features/monitoring/domain/status";
import { getMonitoringReferenceData } from "@/features/monitoring/server/monitoring-registry";
import {
  createTestDatabase,
  insertFictionalUser,
  type TestDatabase,
} from "@/features/monitoring/tests/integration/mysql-test-database";

// Tes integrasi: memindahkan perangkat AKTIF dari firmware v1 ke v2 lewat
// dashboard, pada MySQL lokal dan route /api/ingest asli.
// Kunci perangkat dibuat berurutan (kunci-1, kunci-2, ...) agar bisa diuji.

const createdKeys: string[] = [];

vi.mock("../../server/device-key", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("../../server/device-key")>();
  return {
    ...original,
    createDeviceKey: () => {
      const key = `kunci-uji-ganti-firmware-${createdKeys.length + 1}`;
      createdKeys.push(key);
      return key;
    },
  };
});

const FIXTURE = path.join(
  process.cwd(),
  "firmware/tests/fixtures/payload-v2-contoh.txt",
);

let database: TestDatabase;
let requestId: string;
let deviceCode: string;
let deviceId: string;
let tankId: string;
let oldKey: string;
let newKey: string;

// Waktu ukur dimulai 10 menit sebelum tes berjalan, lalu maju 20 detik per
// kiriman. Waktunya harus dekat dengan sekarang: bila selisihnya lebih dari
// 24 jam, server memakai jamnya sendiri. Dua kiriman yang datang bersamaan
// lalu bisa mendapat milidetik yang sama dan hanya dihitung satu kali.
const FIRST_MEASURED_AT_SEC = Math.floor(Date.now() / 1000) - 600;
let secondsCounter = 0;

async function rows<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const [result] = await database.connection.query<RowDataPacket[]>(
    sql,
    params,
  );
  return result as T[];
}

async function post(deviceKey: string, distanceCm = 40) {
  secondsCounter += 20;
  const payload = JSON.parse(readFileSync(FIXTURE, "utf8")) as Record<
    string,
    unknown
  >;
  payload.device = deviceCode;
  payload.device_id = deviceCode;
  payload.ts = FIRST_MEASURED_AT_SEC + secondsCounter;
  for (const key of ["dist_cm", "distance_cm", "dist", "distance"]) {
    payload[key] = distanceCm;
  }
  const response = await POST(
    new Request("http://localhost/api/ingest", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-device-id": deviceCode,
        "x-api-key": deviceKey,
        "x-device-key": deviceKey,
        "x-forwarded-for": "198.51.100.30",
      },
      body: JSON.stringify(payload),
    }),
  );
  return response.status;
}

async function deviceState() {
  const [state] = await rows<{
    id: string;
    tank_id: string;
    site_id: string;
    api_key_hash: string;
    interval_sec: number;
    is_active: number;
  }>(
    `SELECT id, tank_id, site_id, api_key_hash,
            expected_report_interval_sec AS interval_sec, is_active
     FROM monitoring_devices WHERE code = ?`,
    [deviceCode],
  );
  return state;
}

async function readingCount(): Promise<number> {
  const [row] = await rows<{ total: number }>(
    "SELECT SUM(sample_count) AS total FROM monitoring_readings WHERE device_id = ?",
    [deviceId],
  );
  return Number(row?.total ?? 0);
}

async function changePackages() {
  return rows<{ package_status: string; firmware_template_id: string }>(
    `SELECT package_status, firmware_template_id
     FROM monitoring_device_packages
     WHERE request_id = ? AND package_purpose = 'firmware_change'
     ORDER BY generated_at, id`,
    [requestId],
  );
}

async function eventCount(eventType: string): Promise<number> {
  const [row] = await rows<{ total: number }>(
    "SELECT COUNT(*) AS total FROM monitoring_device_provisioning_events WHERE request_id = ? AND event_type = ?",
    [requestId, eventType],
  );
  return Number(row?.total ?? 0);
}

describe("ganti firmware perangkat aktif dari v1 ke v2 (integrasi)", () => {
  beforeAll(async () => {
    vi.stubEnv(
      "DEVICE_PACKAGE_ENCRYPTION_KEY",
      Buffer.alloc(32, 5).toString("base64url"),
    );
    vi.stubEnv("SOLAR_TANK_ALLOW_GLOBAL_DEVICE_KEY_FALLBACK", "false");
    vi.stubEnv("SOLAR_TANK_AUTO_PROVISION_DEVICES", "false");
    vi.stubEnv("SOLAR_TANK_LOCAL_DEVICE_KEY", "");
    vi.stubEnv("SOLAR_TANK_DEVICE_PROVISIONING_KEY", "");
    database = await createTestDatabase();
    await insertFictionalUser(database.connection, {
      id: "usr_petugas",
      role: "user",
    });
    await insertFictionalUser(database.connection, {
      id: "usr_admin",
      role: "admin",
    });

    // STO yang sudah berjalan dengan firmware v1 dan punya riwayat bacaan.
    const submitted = await submitDeviceRequest({
      draft: {
        siteName: "STO Contoh Ganti Firmware",
        areaLabel: "Area Contoh",
        regionalLabel: "TREG 5",
        wilayahLabel: "TIF 3",
        deviceSensorType: "fuel",
        tankShape: "rectangular",
        lengthCm: 150,
        widthCm: 80,
        heightCm: 100,
        sensorMountHeightCm: 10,
        loadValue: 20,
        loadUnit: "kw",
        dieselEngineCapacityKva: 40,
        cosPhi: 0.8,
        hardwareProfileId: "hardware-profile-nodemcu-hcsr04-rectangular-v1",
      },
      requesterEmail: "usr_petugas@example.test",
      requesterUserId: "usr_petugas",
    });
    if (!submitted.ok) throw new Error("Pengajuan uji gagal.");
    requestId = submitted.request.id;
    deviceCode = submitted.request.deviceCode;
    const approved = await approveDeviceRequest({
      adminUserId: "usr_admin",
      appBaseUrl: "https://ftm.example.test",
      requestId,
    });
    oldKey = createdKeys[0]!;
    const download = await downloadDevicePackage(approved.downloadToken);
    if (!download.ok) throw new Error("Unduh paket awal gagal.");
    for (let i = 0; i < 3; i++) {
      expect(await post(oldKey)).toBe(201);
    }
    const state = await deviceState();
    deviceId = state.id;
    tankId = state.tank_id;
  });

  afterAll(async () => {
    await database?.drop();
    vi.unstubAllEnvs();
  });

  it("mulai dari perangkat v1 aktif dengan interval 20 detik dan riwayat bacaan", async () => {
    expect(await deviceState()).toMatchObject({
      api_key_hash: hashDeviceKey(oldKey),
      interval_sec: 20,
      is_active: 1,
    });
    expect(await readingCount()).toBe(3);
    expect(await listDeviceFirmwareStatus()).toMatchObject([
      {
        requestId,
        installedVersion: "v1",
        package: { firmwareVersion: "v1", state: "installed" },
        pendingChange: null,
      },
    ]);
  });

  it("menolak menyiapkan paket untuk firmware yang tidak dikenal", async () => {
    await expect(
      prepareFirmwareChangePackage({
        adminUserId: "usr_admin",
        appBaseUrl: "https://ftm.example.test",
        firmwareTemplateId: "firmware-template-tidak-ada",
        requestId,
      }),
    ).rejects.toThrow("Template firmware pengajuan tidak ditemukan.");
    expect(await changePackages()).toEqual([]);
  });

  let changeToken: string;

  it("menyiapkan paket v2 tanpa mengubah perangkat, kunci, interval, atau riwayat", async () => {
    const before = await deviceState();
    const prepared = await prepareFirmwareChangePackage({
      adminUserId: "usr_admin",
      appBaseUrl: "https://ftm.example.test",
      firmwareTemplateId: FIRMWARE_V2_TEMPLATE_ID,
      requestId,
    });
    newKey = createdKeys[1]!;
    changeToken = prepared.downloadToken;

    expect(prepared.request.status).toBe("active");
    expect(prepared.package).toMatchObject({
      deviceId,
      firmwareTemplateId: FIRMWARE_V2_TEMPLATE_ID,
      packagePurpose: "firmware_change",
      packageStatus: "ready",
    });
    expect(prepared.package.packageFilename).toMatch(/^solartank-v2-/);
    expect(await deviceState()).toEqual(before);
    expect(await readingCount()).toBe(3);
    expect(await eventCount("firmware_change_package_created")).toBe(1);
  });

  it("tetap menerima kunci lama dan menolak kunci baru sebelum paket diunduh", async () => {
    expect(await post(newKey)).toBe(401);
    expect(await post(oldKey)).toBe(201);
    expect((await deviceState()).interval_sec).toBe(20);
  });

  it("mengunduh paket ganti firmware tanpa mengubah status pengajuan atau interval", async () => {
    const download = await downloadDevicePackage(changeToken);

    expect(download.ok).toBe(true);
    expect(
      await rows(
        "SELECT status, firmware_template_id FROM monitoring_device_requests WHERE id = ?",
        [requestId],
      ),
    ).toEqual([
      { status: "active", firmware_template_id: FIRMWARE_V1_TEMPLATE_ID },
    ]);
    expect((await deviceState()).interval_sec).toBe(20);
    expect(await listDeviceFirmwareStatus()).toMatchObject([
      {
        requestId,
        installedVersion: "v1",
        package: { firmwareVersion: "v2", state: "downloaded" },
        pendingChange: expect.objectContaining({
          firmwareVersion: "v2",
          downloaded: true,
        }),
      },
    ]);
  });

  it("mengganti kunci dan interval pada kiriman pertama dengan kunci baru, sekali saja walau dua kiriman datang bersamaan", async () => {
    const statuses = await Promise.all([post(newKey, 41), post(newKey, 42)]);

    expect(statuses).toEqual([201, 201]);
    expect(await deviceState()).toMatchObject({
      id: deviceId,
      tank_id: tankId,
      api_key_hash: hashDeviceKey(newKey),
      interval_sec: 120,
      is_active: 1,
    });
    expect(await changePackages()).toEqual([
      {
        package_status: "activated",
        firmware_template_id: FIRMWARE_V2_TEMPLATE_ID,
      },
    ]);
    expect(await eventCount("firmware_change_activated")).toBe(1);
    expect(
      await rows(
        "SELECT firmware_template_id FROM monitoring_device_requests WHERE id = ?",
        [requestId],
      ),
    ).toEqual([{ firmware_template_id: FIRMWARE_V2_TEMPLATE_ID }]);
    expect(await listDeviceFirmwareStatus()).toMatchObject([
      {
        requestId,
        installedVersion: "v2",
        package: { firmwareVersion: "v2", state: "installed" },
        pendingChange: null,
      },
    ]);
  });

  it("menyimpan riwayat di perangkat dan tangki yang sama, lalu menolak kunci lama", async () => {
    expect(await readingCount()).toBe(6);
    expect(
      await rows(
        "SELECT DISTINCT tank_id FROM monitoring_readings WHERE device_id = ?",
        [deviceId],
      ),
    ).toEqual([{ tank_id: tankId }]);
    expect(await post(oldKey)).toBe(401);
    expect(await post(newKey)).toBe(201);
  });

  it("menampilkan perangkat v2 yang lapor tiap 120 detik sebagai online", async () => {
    const reference = await getMonitoringReferenceData();
    const device = reference.devices.find((item) => item.id === deviceId);
    const now = new Date("2026-12-21T03:02:00.000Z");
    // 200 detik: masih wajar untuk jeda 120 detik (terlambat setelah 240 detik).
    const lastReceivedAt = new Date(now.getTime() - 200_000);

    expect(device?.expectedReportIntervalSec).toBe(120);
    expect(
      getDeviceStatus({
        expectedReportIntervalSec: device!.expectedReportIntervalSec,
        lastReceivedAt,
        now,
      }),
    ).toBe("online");
    // Dengan interval lama (20 detik), jeda yang sama sudah terlambat: batasnya
    // paling sedikit 2 menit untuk terlambat dan 5 menit untuk offline.
    expect(
      getDeviceStatus({ expectedReportIntervalSec: 20, lastReceivedAt, now }),
    ).toBe("delayed");
  });

  it("bisa disiapkan lagi (jalan kembali) dan hanya paket terakhir yang berlaku", async () => {
    const first = await prepareFirmwareChangePackage({
      adminUserId: "usr_admin",
      appBaseUrl: "https://ftm.example.test",
      firmwareTemplateId: FIRMWARE_V1_TEMPLATE_ID,
      requestId,
    });
    const firstKey = createdKeys[2]!;
    const second = await prepareFirmwareChangePackage({
      adminUserId: "usr_admin",
      appBaseUrl: "https://ftm.example.test",
      firmwareTemplateId: FIRMWARE_V1_TEMPLATE_ID,
      requestId,
    });

    expect((await downloadDevicePackage(first.downloadToken)).ok).toBe(false);
    expect((await downloadDevicePackage(second.downloadToken)).ok).toBe(true);
    expect(await post(firstKey)).toBe(401);
    // Firmware v2 yang sedang terpasang tetap bisa mengirim.
    expect(await post(newKey)).toBe(201);
    expect((await deviceState()).interval_sec).toBe(120);
  });
});

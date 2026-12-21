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
import { FIRMWARE_V2_TEMPLATE_ID } from "../../domain/firmware-catalog";
import { hashDeviceKey } from "../../server/device-key";
import {
  createTestDatabase,
  insertFictionalLocation,
  insertFictionalUser,
  type TestDatabase,
} from "@/features/monitoring/tests/integration/mysql-test-database";

// Tes integrasi: pergantian kunci dan interval paket ganti firmware hanya boleh
// tersimpan bila kiriman pertama dengan kunci baru benar-benar diterima dan
// bacaannya tersimpan. Status paket yang sudah aktif tidak boleh tertimpa oleh
// unduhan ulang atau link yang kedaluwarsa.

const createdKeys: string[] = [];

vi.mock("../../server/device-key", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("../../server/device-key")>();
  return {
    ...original,
    createDeviceKey: () => {
      const key = `kunci-uji-kiriman-pertama-${createdKeys.length + 1}`;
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
let changeToken: string;
let secondsCounter = 0;

async function rows<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const [result] = await database.connection.query<RowDataPacket[]>(
    sql,
    params,
  );
  return result as T[];
}

async function post(
  deviceKey: string,
  { payloadDevice }: { payloadDevice?: string } = {},
) {
  secondsCounter += 20;
  const payload = JSON.parse(readFileSync(FIXTURE, "utf8")) as Record<
    string,
    unknown
  >;
  payload.device = payloadDevice ?? deviceCode;
  payload.device_id = payloadDevice ?? deviceCode;
  payload.ts = 1798160000 + secondsCounter;
  const response = await POST(
    new Request("http://localhost/api/ingest", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-device-id": deviceCode,
        "x-api-key": deviceKey,
        "x-device-key": deviceKey,
        "x-forwarded-for": "198.51.100.40",
      },
      body: JSON.stringify(payload),
    }),
  );
  return response.status;
}

// Keadaan yang tidak boleh berubah selama kiriman pertama dengan kunci baru
// masih ditolak.
async function switchState() {
  const [device] = await rows<{ api_key_hash: string; interval_sec: number }>(
    `SELECT api_key_hash, expected_report_interval_sec AS interval_sec
     FROM monitoring_devices WHERE id = ?`,
    [deviceId],
  );
  const packages = await rows<{ package_status: string }>(
    `SELECT package_status FROM monitoring_device_packages
     WHERE request_id = ? AND package_purpose = 'firmware_change'`,
    [requestId],
  );
  const [events] = await rows<{ total: number }>(
    `SELECT COUNT(*) AS total FROM monitoring_device_provisioning_events
     WHERE request_id = ? AND event_type = 'firmware_change_activated'`,
    [requestId],
  );
  return {
    keyIsOld: device?.api_key_hash === hashDeviceKey(oldKey),
    keyIsNew: device?.api_key_hash === hashDeviceKey(newKey),
    intervalSec: Number(device?.interval_sec),
    packageStatuses: packages.map((item) => item.package_status),
    activatedEvents: Number(events?.total ?? 0),
  };
}

const UNCHANGED = {
  keyIsOld: true,
  keyIsNew: false,
  intervalSec: 20,
  packageStatuses: ["downloaded"],
  activatedEvents: 0,
};

describe("ganti firmware: kiriman pertama dan status paket aktif (integrasi)", () => {
  beforeAll(async () => {
    vi.stubEnv(
      "DEVICE_PACKAGE_ENCRYPTION_KEY",
      Buffer.alloc(32, 6).toString("base64url"),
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
    // Lokasi lain yang aktif, supaya registry tetap lengkap saat tangki
    // perangkat uji sengaja dinonaktifkan.
    await insertFictionalLocation(database.connection, "lain");

    const submitted = await submitDeviceRequest({
      draft: {
        siteName: "STO Contoh Kiriman Pertama",
        areaLabel: "Area Contoh",
        regionalLabel: "TREG 5",
        wilayahLabel: "TIF 3",
        deviceSensorType: "fuel",
        tankShape: "rectangular",
        lengthCm: 150,
        widthCm: 80,
        heightCm: 100,
        sensorMountHeightCm: 110,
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
    if (!(await downloadDevicePackage(approved.downloadToken)).ok) {
      throw new Error("Unduh paket awal gagal.");
    }
    expect(await post(oldKey)).toBe(201);
    const [device] = await rows<{ id: string; tank_id: string }>(
      "SELECT id, tank_id FROM monitoring_devices WHERE code = ?",
      [deviceCode],
    );
    deviceId = device!.id;
    tankId = device!.tank_id;

    const prepared = await prepareFirmwareChangePackage({
      adminUserId: "usr_admin",
      appBaseUrl: "https://ftm.example.test",
      firmwareTemplateId: FIRMWARE_V2_TEMPLATE_ID,
      requestId,
    });
    newKey = createdKeys[1]!;
    changeToken = prepared.downloadToken;
    if (!(await downloadDevicePackage(changeToken)).ok) {
      throw new Error("Unduh paket ganti firmware gagal.");
    }
  });

  afterAll(async () => {
    await database?.drop();
    vi.unstubAllEnvs();
  });

  it("tidak mengganti kunci bila identitas di payload salah (400)", async () => {
    expect(await post(newKey, { payloadDevice: "device-lain" })).toBe(400);
    expect(await switchState()).toEqual(UNCHANGED);
    expect(await post(oldKey)).toBe(201);
  });

  it("tidak mengganti kunci bila tangki perangkat tidak ditemukan (404)", async () => {
    await database.connection.query(
      "UPDATE monitoring_tanks SET is_active = FALSE WHERE id = ?",
      [tankId],
    );
    try {
      expect(await post(newKey)).toBe(404);
      expect(await switchState()).toEqual(UNCHANGED);
    } finally {
      await database.connection.query(
        "UPDATE monitoring_tanks SET is_active = TRUE WHERE id = ?",
        [tankId],
      );
    }
    expect(await post(oldKey)).toBe(201);
  });

  it("tidak mengganti kunci bila bacaan gagal disimpan (500)", async () => {
    // Pemicu sementara yang menolak penyimpanan snapshot untuk perangkat ini.
    await database.connection.query(
      `CREATE TRIGGER uji_tolak_simpan BEFORE INSERT ON monitoring_latest_readings
       FOR EACH ROW BEGIN
         IF NEW.device_id = '${deviceId}' THEN
           SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'uji penyimpanan gagal';
         END IF;
       END`,
    );
    try {
      expect(await post(newKey)).toBe(500);
      expect(await switchState()).toEqual(UNCHANGED);
    } finally {
      await database.connection.query(
        "DROP TRIGGER IF EXISTS uji_tolak_simpan",
      );
    }
    expect(await post(oldKey)).toBe(201);
  });

  it("mengganti kunci dan interval setelah kiriman pertama yang tersimpan", async () => {
    expect(await post(newKey)).toBe(201);
    expect(await switchState()).toEqual({
      keyIsOld: false,
      keyIsNew: true,
      intervalSec: 120,
      packageStatuses: ["activated"],
      activatedEvents: 1,
    });
    expect(await post(oldKey)).toBe(401);
    expect(await post(newKey)).toBe(201);
  });

  it("mempertahankan status activated saat link paket dibuka ulang", async () => {
    const [before] = await rows<{ download_count: number }>(
      `SELECT download_count FROM monitoring_device_packages
       WHERE request_id = ? AND package_purpose = 'firmware_change'`,
      [requestId],
    );
    const download = await downloadDevicePackage(changeToken);

    expect(download.ok).toBe(true);
    expect(
      await rows(
        `SELECT package_status, download_count FROM monitoring_device_packages
         WHERE request_id = ? AND package_purpose = 'firmware_change'`,
        [requestId],
      ),
    ).toEqual([
      {
        package_status: "activated",
        download_count: Number(before!.download_count) + 1,
      },
    ]);
    expect(await listDeviceFirmwareStatus()).toEqual([
      expect.objectContaining({
        requestId,
        installedVersion: "v2",
        pendingChange: null,
      }),
    ]);
  });

  it("mempertahankan status activated saat link paket yang aktif sudah kedaluwarsa", async () => {
    await database.connection.query(
      `UPDATE monitoring_device_packages
       SET download_expires_at = '2026-01-01 00:00:00.000'
       WHERE request_id = ? AND package_purpose = 'firmware_change'`,
      [requestId],
    );
    const download = await downloadDevicePackage(changeToken);

    expect(download).toMatchObject({ ok: false, status: 410 });
    expect(
      await rows(
        `SELECT package_status FROM monitoring_device_packages
         WHERE request_id = ? AND package_purpose = 'firmware_change'`,
        [requestId],
      ),
    ).toEqual([{ package_status: "activated" }]);
    expect(await listDeviceFirmwareStatus()).toEqual([
      expect.objectContaining({ requestId, installedVersion: "v2" }),
    ]);
    // Perangkat dengan firmware baru tetap bisa mengirim.
    expect(await post(newKey)).toBe(201);
  });
});

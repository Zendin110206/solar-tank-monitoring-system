import type { RowDataPacket } from "mysql2/promise";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/ingest/route";
import { listAuthAuditEvents } from "@/features/auth/server/audit-service";
import { ingestTelemetry } from "@/features/monitoring/server/ingest-telemetry";
import {
  createTestDatabase,
  insertFictionalUser,
  type TestDatabase,
} from "@/features/monitoring/tests/integration/mysql-test-database";
import { FIRMWARE_V2_TEMPLATE_ID } from "../../domain/firmware-catalog";
import {
  approveDeviceRequest,
  downloadDevicePackage,
  findFirmwareChangeForKey,
  listDeviceFirmwareStatus,
  prepareFirmwareChangePackage,
  submitDeviceRequest,
} from "../../server/device-request-service";

// Tes integrasi: membetulkan jarak sensor ke garis penuh milik alat yang sudah
// aktif. Alat mengurangkan jarak itu sendiri, jadi angka di FTM baru boleh berganti
// saat program barunya mulai mengirim, bersama kunci barunya, dan riwayatnya tetap.
// Alat tiruan di sini membaca angkanya dari paket, seperti program sungguhan.

const createdKeys: string[] = [];

vi.mock("../../server/device-key", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("../../server/device-key")>();
  return {
    ...original,
    createDeviceKey: () => {
      const key = `kunci-uji-jarak-sensor-${createdKeys.length + 1}`;
      createdKeys.push(key);
      return key;
    },
  };
});

type Program = { deviceKey: string; sensorReferenceCm: number };

let database: TestDatabase;
let requestId: string;
let deviceCode: string;
let deviceId: string;
let tankId: string;
let oldProgram: Program;
let newProgram: Program;

async function rows<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const [result] = await database.connection.query<RowDataPacket[]>(
    sql,
    params,
  );
  return result as T[];
}

// Isi satu kiriman, dihitung seperti di alat: jarak terukur dikurangi jarak sensor
// yang ada di programnya. Tangkinya balok 150 x 80 x 100 cm.
function createPayload(program: Program, measuredCm: number, device: string) {
  const distanceCm = measuredCm - program.sensorReferenceCm;
  const fuelHeightCm = 100 - distanceCm;

  return {
    device,
    device_id: device,
    ts: Math.floor(Date.now() / 1000),
    tank_shape: "rectangular",
    capacity_liter: 1200,
    length_cm: 150,
    width_cm: 80,
    height_cm: 100,
    sensor_mount_height_cm: program.sensorReferenceCm,
    low_level_percent: 30,
    critical_level_percent: 15,
    consumption_liter_per_hour: 5.25,
    distance_cm: distanceCm,
    h_cm: fuelHeightCm,
    volume: 12 * fuelHeightCm,
    percent: Math.round(fuelHeightCm),
  };
}

async function send(
  program: Program,
  { device = deviceCode, measuredCm = 40 } = {},
) {
  const response = await POST(
    new Request("http://localhost/api/ingest", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-device-id": deviceCode,
        "x-api-key": program.deviceKey,
        "x-device-key": program.deviceKey,
        "x-forwarded-for": "198.51.100.50",
      },
      body: JSON.stringify(createPayload(program, measuredCm, device)),
    }),
  );
  const body = (await response.json()) as {
    data?: { configStatus: string; fillPercent: number; needsReview: boolean };
  };

  return { status: response.status, ...body.data };
}

const ACCEPTED = { configStatus: "normal", needsReview: false, status: 201 };

// Mengunduh paket dan membaca program di dalamnya (ZIP-nya tidak dipadatkan).
async function install(downloadToken: string): Promise<Program> {
  const download = await downloadDevicePackage(downloadToken);
  if (!download.ok) throw new Error(download.message);
  const config = download.content.toString("utf8");

  return {
    deviceKey: /SOLARTANK_DEVICE_KEY "([^"]+)"/.exec(config)![1]!,
    sensorReferenceCm: Number(
      /SOLARTANK_SENSOR_MOUNT_HEIGHT_CM (\S+)/.exec(config)![1],
    ),
  };
}

function prepare(sensorMountHeightCm?: number) {
  return prepareFirmwareChangePackage({
    adminUserId: "usr_admin",
    appBaseUrl: "https://ftm.example.test",
    firmwareTemplateId: FIRMWARE_V2_TEMPLATE_ID,
    requestId,
    sensorMountHeightCm,
  });
}

// Angka di FTM: di tangkinya dan di pengajuannya.
async function recorded() {
  const [row] = await rows<{ request: string; tank: string }>(
    `SELECT r.sensor_mount_height_cm AS request, t.sensor_mount_height_cm AS tank
     FROM monitoring_device_requests r
     JOIN monitoring_devices d ON d.code = r.device_code
     JOIN monitoring_tanks t ON t.id = d.tank_id
     WHERE r.id = ?`,
    [requestId],
  );
  return { request: Number(row!.request), tank: Number(row!.tank) };
}

async function sensorReferenceStatus() {
  const statuses = await listDeviceFirmwareStatus();
  return statuses.find((item) => item.requestId === requestId)!.sensorReference;
}

async function changePackageStatuses() {
  return (
    await rows<{ package_status: string }>(
      `SELECT package_status FROM monitoring_device_packages
       WHERE request_id = ? AND package_purpose = 'firmware_change'
       ORDER BY generated_at, id`,
      [requestId],
    )
  ).map((row) => row.package_status);
}

// Riwayat dari sebelum hari ini, semua kolomnya.
function olderHistory() {
  return rows(
    `SELECT * FROM monitoring_readings
     WHERE device_id = ? AND received_at < NOW() - INTERVAL 12 HOUR
     ORDER BY id`,
    [deviceId],
  );
}

async function auditEvents() {
  return (await listAuthAuditEvents("tank-settings")).map((event) => ({
    actorUserId: event.actorUserId,
    eventType: event.eventType,
    fromCm: event.metadata?.fromCm,
    toCm: event.metadata?.toCm,
  }));
}

describe("jarak sensor alat yang sudah aktif (integrasi)", () => {
  beforeAll(async () => {
    vi.stubEnv(
      "DEVICE_PACKAGE_ENCRYPTION_KEY",
      Buffer.alloc(32, 8).toString("base64url"),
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

    const submitted = await submitDeviceRequest({
      draft: {
        siteName: "STO Contoh Jarak Sensor",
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
    oldProgram = await install(approved.downloadToken);
    expect(oldProgram.sensorReferenceCm).toBe(10);
    expect(await send(oldProgram)).toMatchObject(ACCEPTED);

    const [device] = await rows<{ id: string; tank_id: string }>(
      "SELECT id, tank_id FROM monitoring_devices WHERE code = ?",
      [deviceCode],
    );
    deviceId = device!.id;
    tankId = device!.tank_id;

    // Riwayat dua hari terakhir dari program lama.
    for (const daysAgo of [2, 1]) {
      const result = await ingestTelemetry({
        deviceIdentifier: deviceCode,
        deviceKey: oldProgram.deviceKey,
        payload: createPayload(oldProgram, 50 + daysAgo, deviceCode),
        receivedAt: new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000),
      });
      expect(result.ok).toBe(true);
    }
  });

  afterAll(async () => {
    await database?.drop();
    vi.unstubAllEnvs();
  });

  it("menolak angka yang tidak mungkin benar dengan pesan yang sama seperti di formulir pengajuan", async () => {
    await expect(prepare(Number.NaN)).rejects.toThrow("wajib diisi");
    await expect(prepare(0)).rejects.toThrow("wajib diisi");
    await expect(prepare(1)).rejects.toThrow("minimal 2 cm");
    await expect(prepare(100)).rejects.toThrow("tidak mungkin benar");

    expect(await changePackageStatuses()).toEqual([]);
    expect(await recorded()).toEqual({ request: 10, tank: 10 });
    expect(await auditEvents()).toEqual([]);
  });

  it("menaruh angka baru di paket, dan membiarkan angka di FTM", async () => {
    const before = await olderHistory();
    const prepared = await prepare(12.5);

    expect(prepared.sensorReferenceChange).toEqual({ fromCm: 10, toCm: 12.5 });
    expect(prepared.request.sensorMountHeightCm).toBe(10);
    expect(await recorded()).toEqual({ request: 10, tank: 10 });
    expect(await sensorReferenceStatus()).toEqual({
      currentCm: 10,
      waitingCm: 12.5,
    });
    expect(await auditEvents()).toEqual([
      {
        actorUserId: "usr_admin",
        eventType: "tank_sensor_reference_prepared",
        fromCm: 10,
        toCm: 12.5,
      },
    ]);

    newProgram = await install(prepared.downloadToken);
    expect(newProgram).toEqual({
      deviceKey: createdKeys.at(-1),
      sensorReferenceCm: 12.5,
    });
    // Mengunduhnya juga tidak mengubah apa pun.
    expect(await recorded()).toEqual({ request: 10, tank: 10 });
    expect(before).toHaveLength(2);
    expect(await olderHistory()).toEqual(before);
  });

  it("tetap memeriksa kiriman program lama dengan angka lama", async () => {
    expect(await send(oldProgram, { measuredCm: 40 })).toMatchObject({
      ...ACCEPTED,
      fillPercent: 70,
    });
    expect(await recorded()).toEqual({ request: 10, tank: 10 });
  });

  it("tidak mengganti angka bila kiriman pertama program baru ditolak atau gagal disimpan", async () => {
    expect(await send(newProgram, { device: "device-lain" })).toMatchObject({
      status: 400,
    });
    expect(await recorded()).toEqual({ request: 10, tank: 10 });

    await database.connection.query(
      `CREATE TRIGGER uji_tolak_simpan BEFORE INSERT ON monitoring_latest_readings
       FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'uji gagal simpan'`,
    );
    try {
      expect(await send(newProgram)).toMatchObject({ status: 500 });
    } finally {
      await database.connection.query("DROP TRIGGER uji_tolak_simpan");
    }

    expect(await recorded()).toEqual({ request: 10, tank: 10 });
    expect(await send(oldProgram)).toMatchObject(ACCEPTED);
  });

  it("membatalkan kunci dan angka bersama-sama bila catatan auditnya gagal ditulis", async () => {
    await database.connection.query(
      `CREATE TRIGGER uji_tolak_audit BEFORE INSERT ON auth_audit_events
       FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'uji gagal audit'`,
    );
    try {
      expect(await send(newProgram)).toMatchObject({ status: 500 });
    } finally {
      await database.connection.query("DROP TRIGGER uji_tolak_audit");
    }

    expect(await recorded()).toEqual({ request: 10, tank: 10 });
    expect(await changePackageStatuses()).toEqual(["downloaded"]);
    // Kunci lama belum diganti, jadi alat dengan program lama tidak terkunci.
    expect(await send(oldProgram)).toMatchObject(ACCEPTED);
  });

  it("memakai angka baru sejak kiriman pertama program baru, sekali saja walau dua kiriman datang bersamaan", async () => {
    const before = await olderHistory();
    const answers = await Promise.all([
      send(newProgram, { measuredCm: 42.5 }),
      send(newProgram, { measuredCm: 42.5 }),
    ]);

    // Keduanya diperiksa dengan angka program baru, jadi tidak ada yang ditandai.
    expect(answers).toEqual([
      expect.objectContaining({ ...ACCEPTED, fillPercent: 70 }),
      expect.objectContaining({ ...ACCEPTED, fillPercent: 70 }),
    ]);
    expect(await recorded()).toEqual({ request: 12.5, tank: 12.5 });
    expect(await sensorReferenceStatus()).toEqual({
      currentCm: 12.5,
      waitingCm: null,
    });
    expect(await auditEvents()).toEqual([
      {
        actorUserId: null,
        eventType: "tank_sensor_reference_changed",
        fromCm: 10,
        toCm: 12.5,
      },
      expect.objectContaining({ eventType: "tank_sensor_reference_prepared" }),
    ]);
    // Riwayat dari program lama tidak dihitung ulang.
    expect(await olderHistory()).toEqual(before);
    // Kiriman yang membaca daftar tangki sesaat sebelum pergantian juga mendapat
    // angka program barunya, tanpa mengulang pergantiannya.
    expect(
      await findFirmwareChangeForKey({
        deviceId,
        deviceKey: newProgram.deviceKey,
      }),
    ).toMatchObject({
      ok: true,
      pendingPackageId: null,
      sensorMountHeightCm: 12.5,
    });
    expect(await send(oldProgram)).toMatchObject({ status: 401 });
    expect(await send(newProgram)).toMatchObject(ACCEPTED);
  });

  it("memakai angka tangki bila paket berikutnya disiapkan tanpa angka", async () => {
    const prepared = await prepare();

    expect(prepared.sensorReferenceChange).toBeNull();
    expect((await install(prepared.downloadToken)).sensorReferenceCm).toBe(
      12.5,
    );
    // Tidak ada yang berubah, jadi tidak ada catatan audit baru.
    expect(await auditEvents()).toHaveLength(2);
  });

  it("membawa angka paket yang menunggu saat paketnya dibuat ulang tanpa angka", async () => {
    const withTypo = await prepare(41);
    const corrected = await prepare(14);
    const remade = await prepare();

    expect(await sensorReferenceStatus()).toEqual({
      currentCm: 12.5,
      waitingCm: 14,
    });
    await expect(install(withTypo.downloadToken)).rejects.toThrow();
    await expect(install(corrected.downloadToken)).rejects.toThrow();
    expect((await install(remade.downloadToken)).sensorReferenceCm).toBe(14);
    expect(await recorded()).toEqual({ request: 12.5, tank: 12.5 });
  });

  it("membiarkan angka di FTM bila paketnya dibuat sebelum angka ini dicatat", async () => {
    const prepared = await prepare(12.5);
    await database.connection.query(
      `UPDATE monitoring_device_provisioning_events
       SET metadata_json = JSON_REMOVE(metadata_json, '$.sensorMountHeightCm')
       WHERE package_id = ?`,
      [prepared.package.id],
    );
    const program = await install(prepared.downloadToken);

    expect(await send(program)).toMatchObject(ACCEPTED);
    expect(await recorded()).toEqual({ request: 12.5, tank: 12.5 });
    expect((await changePackageStatuses()).at(-1)).toBe("activated");
  });

  it("menyamakan angka tangki dan pengajuan yang sebelumnya berbeda", async () => {
    // Angka tangki pernah dibetulkan langsung di database, pengajuannya tidak.
    await database.connection.query(
      "UPDATE monitoring_tanks SET sensor_mount_height_cm = 16 WHERE id = ?",
      [tankId],
    );
    const prepared = await prepare();
    const program = await install(prepared.downloadToken);

    expect(program.sensorReferenceCm).toBe(16);
    expect(await send(program)).toMatchObject(ACCEPTED);
    expect(await recorded()).toEqual({ request: 16, tank: 16 });
  });

  it("menolak paket tanpa angka baru bila yang tercatat tidak mungkin benar", async () => {
    await database.connection.query(
      "UPDATE monitoring_tanks SET sensor_mount_height_cm = 1 WHERE id = ?",
      [tankId],
    );

    await expect(prepare()).rejects.toThrow("minimal 2 cm");
    expect((await prepare(11)).sensorReferenceChange).toEqual({
      fromCm: 1,
      toCm: 11,
    });
  });
});

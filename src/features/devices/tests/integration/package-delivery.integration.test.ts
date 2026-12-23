import { readFileSync } from "node:fs";
import path from "node:path";

import type { RowDataPacket } from "mysql2/promise";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { GET as openDownloadLink } from "@/app/api/device-packages/download/route";
import { POST } from "@/app/api/ingest/route";
import {
  createTestDatabase,
  insertFictionalUser,
  type TestDatabase,
} from "@/features/monitoring/tests/integration/mysql-test-database";
import { FIRMWARE_V2_TEMPLATE_ID } from "../../domain/firmware-catalog";
import {
  approveDeviceRequest,
  downloadDevicePackage,
  downloadDevicePackageForAdmin,
  listDeviceFirmwareStatus,
  prepareFirmwareChangePackage,
  refreshDevicePackageDownload,
  revokeDeviceProvisioning,
  submitDeviceRequest,
} from "../../server/device-request-service";

// Tes integrasi: menyerahkan paket kepada teknisi, dan apa yang terjadi bila
// tautannya dibuka lagi setelah kedaluwarsa. Kunci perangkat dibuat berurutan
// (kunci-1, kunci-2, ...) supaya kiriman alat bisa ditiru.

const createdKeys: string[] = [];
vi.mock("../../server/device-key", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("../../server/device-key")>();
  return {
    ...original,
    createDeviceKey: () => {
      const key = `kunci-uji-penyerahan-${createdKeys.length + 1}`;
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

async function rows<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const [result] = await database.connection.query<RowDataPacket[]>(
    sql,
    params,
  );
  return result as T[];
}

async function submit(siteName: string) {
  const result = await submitDeviceRequest({
    draft: {
      siteName,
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

  if (!result.ok) throw new Error("Pengajuan uji ditolak.");
  return result.request;
}

async function approve(requestId: string) {
  const approved = await approveDeviceRequest({
    adminUserId: "usr_admin",
    appBaseUrl: "https://ftm.example.test",
    requestId,
  });
  return { deviceKey: createdKeys.at(-1)!, token: approved.downloadToken };
}

async function sendReading(deviceCode: string, deviceKey: string) {
  const payload = JSON.parse(readFileSync(FIXTURE, "utf8")) as Record<
    string,
    unknown
  >;
  payload.device = deviceCode;
  payload.device_id = deviceCode;
  payload.ts = Math.floor(Date.now() / 1000);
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

async function expireLinks(requestId: string) {
  await database.connection.query(
    `UPDATE monitoring_device_packages
     SET download_expires_at = '2020-01-01 00:00:00.000'
     WHERE request_id = ?`,
    [requestId],
  );
}

async function packageStatuses(requestId: string) {
  return (
    await rows<{ package_status: string }>(
      `SELECT package_status FROM monitoring_device_packages
       WHERE request_id = ? ORDER BY generated_at, id`,
      [requestId],
    )
  ).map((row) => row.package_status);
}

describe("penyerahan paket perangkat di MySQL (integrasi)", () => {
  beforeAll(async () => {
    vi.stubEnv(
      "DEVICE_PACKAGE_ENCRYPTION_KEY",
      Buffer.alloc(32, 9).toString("base64url"),
    );
    database = await createTestDatabase();
    await insertFictionalUser(database.connection, {
      id: "usr_petugas",
      role: "user",
    });
    await insertFictionalUser(database.connection, {
      id: "usr_admin",
      role: "admin",
    });
  });

  afterAll(async () => {
    await database?.drop();
    vi.unstubAllEnvs();
  });

  it("tetap menerima alat yang paketnya sudah diunduh walau tautan lamanya dibuka lagi", async () => {
    const request = await submit("STO Contoh Tautan Lama");
    const { deviceKey, token } = await approve(request.id);

    // Teknisi mengunduh di kantor dan memasangnya beberapa hari kemudian.
    expect(await downloadDevicePackage(token)).toMatchObject({ ok: true });
    await expireLinks(request.id);
    expect(await downloadDevicePackage(token)).toMatchObject({
      ok: false,
      status: 410,
    });

    expect(await packageStatuses(request.id)).toEqual(["downloaded"]);
    expect(await sendReading(request.deviceCode, deviceKey)).toBe(201);
  });

  it("tetap menerima firmware pengganti yang sudah diunduh walau tautan lamanya dibuka lagi", async () => {
    const request = await submit("STO Contoh Ganti Firmware");
    const first = await approve(request.id);
    await downloadDevicePackage(first.token);
    expect(await sendReading(request.deviceCode, first.deviceKey)).toBe(201);

    const change = await prepareFirmwareChangePackage({
      adminUserId: "usr_admin",
      appBaseUrl: "https://ftm.example.test",
      firmwareTemplateId: FIRMWARE_V2_TEMPLATE_ID,
      requestId: request.id,
    });
    const newKey = createdKeys.at(-1)!;
    await downloadDevicePackage(change.downloadToken);
    await expireLinks(request.id);
    expect(await downloadDevicePackage(change.downloadToken)).toMatchObject({
      ok: false,
      status: 410,
    });

    expect(await sendReading(request.deviceCode, newKey)).toBe(201);
    expect(await packageStatuses(request.id)).toEqual([
      expect.stringMatching(/activated|revoked/),
      "activated",
    ]);
  });

  it("memberikan paket yang sama kepada admin tanpa mematikan tautan pengaju", async () => {
    const request = await submit("STO Contoh Unduhan Admin");
    const { deviceKey, token } = await approve(request.id);
    const download = () =>
      downloadDevicePackageForAdmin({
        adminUserId: "usr_admin",
        requestId: request.id,
      });

    const first = await download();
    expect(first).toMatchObject({ ok: true });
    const [saved] = await rows<{ download_count: number; status: string }>(
      `SELECT p.download_count, r.status
       FROM monitoring_device_packages p
       JOIN monitoring_device_requests r ON r.id = p.request_id
       WHERE r.id = ?`,
      [request.id],
    );
    expect(saved).toEqual({
      download_count: 0,
      status: "waiting_first_valid_ping",
    });
    expect(
      await rows(
        `SELECT actor_user_id FROM monitoring_device_provisioning_events
         WHERE request_id = ? AND event_type = 'firmware_package_downloaded'`,
        [request.id],
      ),
    ).toEqual([{ actor_user_id: "usr_admin" }]);

    const viaLink = await downloadDevicePackage(token);
    expect(
      viaLink.ok && first.ok && viaLink.content.equals(first.content),
    ).toBe(true);
    expect(await sendReading(request.deviceCode, deviceKey)).toBe(201);

    // Alat yang sudah terpasang bisa diprogram ulang dengan paket yang sama.
    expect(await download()).toMatchObject({ ok: true });
    expect(
      (await listDeviceFirmwareStatus()).find(
        (status) => status.requestId === request.id,
      ),
    ).toMatchObject({ package: { state: "installed" } });

    await revokeDeviceProvisioning({
      adminUserId: "usr_admin",
      requestId: request.id,
    });
    expect(await download()).toMatchObject({ ok: false, status: 404 });
  });

  it("menolak paket dari server lama dengan jelas, dan paket penggantinya bisa dibuka", async () => {
    const request = await submit("STO Contoh Pindah Server");
    const { deviceKey, token } = await approve(request.id);
    const download = () =>
      downloadDevicePackageForAdmin({
        adminUserId: "usr_admin",
        requestId: request.id,
      });
    await downloadDevicePackage(token);
    expect(await sendReading(request.deviceCode, deviceKey)).toBe(201);

    // Data dipindahkan ke server lain yang punya kunci paket sendiri.
    vi.stubEnv(
      "DEVICE_PACKAGE_ENCRYPTION_KEY",
      Buffer.alloc(32, 8).toString("base64url"),
    );

    try {
      expect(await download()).toMatchObject({
        message: expect.stringContaining("Pilih Buat ulang paket"),
        ok: false,
        status: 410,
      });
      expect(await downloadDevicePackage(token)).toMatchObject({
        message: expect.stringContaining("Minta admin FTM membuat paket baru"),
        ok: false,
        status: 410,
      });
      // Alat yang terpasang tidak terganggu, dan percobaannya tercatat.
      expect(await packageStatuses(request.id)).toEqual(["activated"]);
      expect(await sendReading(request.deviceCode, deviceKey)).toBe(201);
      expect(
        await rows(
          `SELECT actor_user_id FROM monitoring_device_provisioning_events
           WHERE request_id = ? AND event_type = 'firmware_package_decrypt_failed'
           ORDER BY created_at, id`,
          [request.id],
        ),
      ).toHaveLength(2);

      await prepareFirmwareChangePackage({
        adminUserId: "usr_admin",
        appBaseUrl: "https://ftm.example.test",
        firmwareTemplateId: FIRMWARE_V2_TEMPLATE_ID,
        requestId: request.id,
      });
      expect(await download()).toMatchObject({
        filename: expect.stringContaining(".zip"),
        ok: true,
      });
    } finally {
      vi.stubEnv(
        "DEVICE_PACKAGE_ENCRYPTION_KEY",
        Buffer.alloc(32, 9).toString("base64url"),
      );
    }
  });

  it("menyebut isi paket yang sebenarnya, juga saat tautannya dikirim ulang", async () => {
    const request = await submit("STO Contoh Isi Paket");
    const approved = await approveDeviceRequest({
      adminUserId: "usr_admin",
      appBaseUrl: "https://ftm.example.test",
      firmwareTemplateId: FIRMWARE_V2_TEMPLATE_ID,
      requestId: request.id,
    });
    const refreshed = await refreshDevicePackageDownload({
      adminUserId: "usr_admin",
      requestId: request.id,
    });

    expect(approved.firmwareVersion).toBe("v2");
    expect(approved.packagePaths).toContain(
      "solar_tank_firmware/README_LANGKAH_UPLOAD.md",
    );
    expect(approved.packagePaths.length).toBeGreaterThan(15);
    expect(refreshed).toMatchObject({
      firmwareVersion: "v2",
      packagePaths: approved.packagePaths,
    });
  });

  it("mematikan paket yang belum pernah diunduh setelah tautannya kedaluwarsa", async () => {
    const request = await submit("STO Contoh Belum Diunduh");
    const { deviceKey, token } = await approve(request.id);
    await expireLinks(request.id);

    expect(await downloadDevicePackage(token)).toMatchObject({
      ok: false,
      status: 410,
    });
    expect(await packageStatuses(request.id)).toEqual(["expired"]);
    expect(await sendReading(request.deviceCode, deviceKey)).not.toBe(201);
  });

  it("menjelaskan tautan kedaluwarsa kepada orang, dan tetap JSON untuk program", async () => {
    const request = await submit("STO Contoh Tautan Lama");
    const { token } = await approve(request.id);
    await expireLinks(request.id);
    const open = (accept: string) =>
      openDownloadLink(
        new Request(
          `http://localhost/api/device-packages/download?token=${token}`,
          { headers: { accept } },
        ),
      );
    const forPeople = await open("text/html,application/xhtml+xml");
    const forPrograms = await open("*/*");

    expect(forPeople.status).toBe(410);
    expect(await forPeople.text()).toContain("Minta admin mengirim ulang");
    expect(forPrograms.status).toBe(410);
    expect(await forPrograms.json()).toEqual({
      error: "Tautannya sudah tidak berlaku.",
    });
  });
});

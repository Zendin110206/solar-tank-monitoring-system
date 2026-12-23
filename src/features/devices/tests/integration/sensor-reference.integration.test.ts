import type { RowDataPacket } from "mysql2/promise";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  approveDeviceRequest,
  submitDeviceRequest,
} from "../../server/device-request-service";
import {
  createTestDatabase,
  insertFictionalUser,
  type TestDatabase,
} from "@/features/monitoring/tests/integration/mysql-test-database";

// Acuan sensor yang salah membuat tangki kosong tampil hampir penuh. Tes ini
// memastikan server menolaknya saat diajukan dan saat disetujui.

let database: TestDatabase;

function submit(siteName: string, sensorMountHeightCm: number | null) {
  return submitDeviceRequest({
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
      sensorMountHeightCm,
      loadValue: 20,
      loadUnit: "kw",
      dieselEngineCapacityKva: 40,
      cosPhi: 0.8,
      hardwareProfileId: "hardware-profile-nodemcu-hcsr04-rectangular-v1",
    },
    requesterEmail: "usr_petugas@example.test",
    requesterUserId: "usr_petugas",
  });
}

async function count(table: string): Promise<number> {
  const [rows] = await database.connection.query<RowDataPacket[]>(
    `SELECT COUNT(*) AS total FROM ${table}`,
  );
  return Number(rows[0]?.total);
}

describe("acuan sensor di server (integrasi)", () => {
  beforeAll(async () => {
    vi.stubEnv(
      "DEVICE_PACKAGE_ENCRYPTION_KEY",
      Buffer.alloc(32, 7).toString("base64url"),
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

  it("tidak menyimpan pengajuan dengan angka kosong, nol, atau setinggi tangki", async () => {
    const before = await count("monitoring_device_requests");

    for (const value of [null, 0, 100, 110]) {
      expect(await submit("STO Contoh Ditolak", value)).toMatchObject({
        ok: false,
        issues: [expect.objectContaining({ field: "sensorMountHeightCm" })],
      });
    }

    expect(await count("monitoring_device_requests")).toBe(before);
  });

  it("tidak membuat paket dari pengajuan lama yang angkanya tidak mungkin benar", async () => {
    const submitted = await submit("STO Contoh Lama", 10);
    if (!submitted.ok) throw new Error("Pengajuan uji gagal dibuat.");
    // Sebelum aturan ini ada, isian kosong disimpan sebagai tinggi tangki.
    await database.connection.execute(
      "UPDATE monitoring_device_requests SET sensor_mount_height_cm = height_cm WHERE id = ?",
      [submitted.request.id],
    );

    await expect(
      approveDeviceRequest({
        adminUserId: "usr_admin",
        appBaseUrl: "https://ftm.example.test",
        requestId: submitted.request.id,
      }),
    ).rejects.toThrow(/tidak mungkin benar.*Tolak pengajuan ini/);

    const [rows] = await database.connection.query<RowDataPacket[]>(
      "SELECT status FROM monitoring_device_requests WHERE id = ?",
      [submitted.request.id],
    );
    expect(rows[0]?.status).toBe("pending_admin_review");
    expect(await count("monitoring_device_packages")).toBe(0);
    expect(await count("monitoring_devices")).toBe(0);
  });
});

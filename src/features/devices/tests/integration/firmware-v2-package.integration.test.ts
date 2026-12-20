import { readFile } from "node:fs/promises";
import path from "node:path";

import type { RowDataPacket } from "mysql2/promise";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  approveDeviceRequest,
  listDeviceFirmwareTemplates,
  submitDeviceRequest,
} from "../../server/device-request-service";
import {
  FIRMWARE_V1_TEMPLATE_ID,
  FIRMWARE_V2_TEMPLATE_ID,
} from "../../domain/firmware-catalog";
import {
  createTestDatabase,
  insertFictionalUser,
  type TestDatabase,
} from "@/features/monitoring/tests/integration/mysql-test-database";

// Tes integrasi katalog firmware v2 (migrasi 010) dan pilihan firmware saat
// admin menyetujui pengajuan, pada MySQL lokal.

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
  if (!result.ok) throw new Error("Pengajuan uji gagal dibuat.");
  return result.request;
}

async function registryOf(requestId: string) {
  const [state] = await rows<{
    request_template: string;
    package_template: string;
    package_purpose: string;
    interval_sec: number;
    device_active: number;
  }>(
    `SELECT r.firmware_template_id AS request_template,
            p.firmware_template_id AS package_template,
            p.package_purpose,
            d.expected_report_interval_sec AS interval_sec,
            d.is_active AS device_active
     FROM monitoring_device_requests r
     JOIN monitoring_device_packages p ON p.request_id = r.id
     JOIN monitoring_devices d ON d.id = p.device_id
     WHERE r.id = ?`,
    [requestId],
  );
  return state;
}

describe("katalog firmware v2 dan pilihan firmware saat disetujui (integrasi)", () => {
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

  it("mendaftarkan firmware v2 aktif dengan interval 120 detik, v1 tetap mengikuti profil hardware", async () => {
    const templates = await listDeviceFirmwareTemplates({ activeOnly: true });

    expect(
      templates.map((template) => ({
        id: template.id,
        interval: template.expectedReportIntervalSec,
        version: template.version,
      })),
    ).toEqual([
      { id: FIRMWARE_V2_TEMPLATE_ID, interval: 120, version: "v2" },
      { id: FIRMWARE_V1_TEMPLATE_ID, interval: null, version: "v1" },
    ]);

    // Profil hardware (yang dilihat pengguna saat mengajukan) tetap memakai v1.
    expect(
      await rows(
        "SELECT id, firmware_template_id FROM monitoring_hardware_profiles ORDER BY id",
      ),
    ).toEqual([
      {
        id: "hardware-profile-nodemcu-hcsr04-cylinder-v1",
        firmware_template_id: FIRMWARE_V1_TEMPLATE_ID,
      },
      {
        id: "hardware-profile-nodemcu-hcsr04-rectangular-v1",
        firmware_template_id: FIRMWARE_V1_TEMPLATE_ID,
      },
    ]);
  });

  it("tetap membuat paket v1 dengan interval 20 detik bila admin tidak memilih firmware lain", async () => {
    const request = await submit("STO Contoh Tetap V1");
    await approveDeviceRequest({
      adminUserId: "usr_admin",
      appBaseUrl: "https://ftm.example.test",
      requestId: request.id,
    });

    expect(await registryOf(request.id)).toEqual({
      request_template: FIRMWARE_V1_TEMPLATE_ID,
      package_template: FIRMWARE_V1_TEMPLATE_ID,
      package_purpose: "initial",
      interval_sec: 20,
      device_active: 0,
    });
  });

  it("membuat paket v2 dan interval 120 detik bila admin memilih firmware v2", async () => {
    const request = await submit("STO Contoh Pilih V2");
    const approved = await approveDeviceRequest({
      adminUserId: "usr_admin",
      appBaseUrl: "https://ftm.example.test",
      firmwareTemplateId: FIRMWARE_V2_TEMPLATE_ID,
      requestId: request.id,
    });

    expect(approved.request.firmwareTemplateId).toBe(FIRMWARE_V2_TEMPLATE_ID);
    expect(approved.package.packageFilename).toMatch(/^solartank-v2-/);
    expect(await registryOf(request.id)).toEqual({
      request_template: FIRMWARE_V2_TEMPLATE_ID,
      package_template: FIRMWARE_V2_TEMPLATE_ID,
      package_purpose: "initial",
      interval_sec: 120,
      device_active: 0,
    });
  });

  it("menolak firmware yang tidak dikenal tanpa mengubah pengajuan", async () => {
    const request = await submit("STO Contoh Firmware Salah");

    await expect(
      approveDeviceRequest({
        adminUserId: "usr_admin",
        appBaseUrl: "https://ftm.example.test",
        firmwareTemplateId: "firmware-template-tidak-ada",
        requestId: request.id,
      }),
    ).rejects.toThrow("Template firmware pengajuan tidak ditemukan.");

    expect(
      await rows(
        "SELECT status, firmware_template_id FROM monitoring_device_requests WHERE id = ?",
        [request.id],
      ),
    ).toEqual([
      {
        status: "pending_admin_review",
        firmware_template_id: FIRMWARE_V1_TEMPLATE_ID,
      },
    ]);
  });

  it("aman dijalankan ulang pada database yang sudah berisi data", async () => {
    const before = await rows(
      "SELECT id, package_purpose, firmware_template_id FROM monitoring_device_packages ORDER BY id",
    );
    const sql = await readFile(
      path.join(
        process.cwd(),
        "database/migrations/010_add_firmware_v2_catalog_mysql.sql",
      ),
      "utf8",
    );
    const duplicateErrors = new Set([
      "ER_DUP_FIELDNAME",
      "ER_CHECK_CONSTRAINT_DUP_NAME",
    ]);
    for (const statement of sql
      .split(/;\s*(?:\r?\n|$)/)
      .map((part) => part.trim())
      .filter(Boolean)) {
      try {
        await database.connection.query(statement);
      } catch (error) {
        expect(
          duplicateErrors.has((error as { code?: string }).code ?? ""),
        ).toBe(true);
      }
    }

    expect(
      await rows(
        "SELECT id, package_purpose, firmware_template_id FROM monitoring_device_packages ORDER BY id",
      ),
    ).toEqual(before);
    expect(
      await rows(
        "SELECT COUNT(*) AS total FROM monitoring_firmware_templates WHERE version = 'v2'",
      ),
    ).toEqual([{ total: 1 }]);
  });
});

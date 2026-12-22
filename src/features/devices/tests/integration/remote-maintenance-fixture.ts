import { readFileSync } from "node:fs";
import path from "node:path";
import {
  constants,
  createHash,
  generateKeyPairSync,
  sign,
  type KeyObject,
} from "node:crypto";

import type { RowDataPacket } from "mysql2/promise";
import { expect, vi } from "vitest";

import { POST as ingestPost } from "@/app/api/ingest/route";
import { POST as checkInPost } from "@/app/api/device-maintenance/check-in/route";
import { GET as firmwareGet } from "@/app/api/device-maintenance/firmware/route";
import {
  approveDeviceRequest,
  downloadDevicePackage,
  submitDeviceRequest,
} from "../../server/device-request-service";
import {
  STANDARD_FLASH_LAYOUT,
  buildFlashLayoutMark,
  buildTargetStamp,
} from "../../domain/remote-maintenance";
import {
  insertFictionalUser,
  type TestDatabase,
} from "@/features/monitoring/tests/integration/mysql-test-database";

// Bahan bersama tes integrasi pemeliharaan jarak jauh. Semua data fiktif.

export const PROFILE_CODE = "nodemcu-hcsr04-rectangular-v1";
const FIXTURE = path.join(
  process.cwd(),
  "firmware/tests/fixtures/payload-v2-contoh.txt",
);

export type TestKeys = { publicPem: string; privateKey: KeyObject };

export function makeSigningKeys(): TestKeys {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  return {
    publicPem: String(publicKey.export({ type: "spki", format: "pem" })),
    privateKey,
  };
}

// Format sama dengan scripts/firmware-sign.mjs dan Updater.cpp.
export function signImage(image: Buffer, privateKey: KeyObject): Buffer {
  const signature = sign("sha256", image, {
    key: privateKey,
    padding: constants.RSA_PKCS1_PADDING,
  });
  const length = Buffer.alloc(4);
  length.writeUInt32LE(signature.length);
  return Buffer.concat([image, signature, length]);
}

// "Program" buatan: byte awal 0xE9, isi acak tetap, dan cap target.
export function makeImage({
  deviceCode,
  release,
  privateKey,
  hardwareProfileCode = PROFILE_CODE,
  sizeBytes = 40_000,
  kind = "update",
  extraText = "",
  flashLayout = STANDARD_FLASH_LAYOUT,
}: {
  deviceCode: string;
  release: string;
  privateKey: KeyObject;
  hardwareProfileCode?: string;
  sizeBytes?: number;
  kind?: "update" | "usb";
  extraText?: string;
  flashLayout?: string | null;
}): Buffer {
  const body = Buffer.alloc(sizeBytes);
  for (let index = 0; index < body.length; index++) {
    body[index] = (index * 31 + 7) & 0xff;
  }
  body[0] = 0xe9;
  Buffer.from(
    `${buildTargetStamp({ deviceCode, hardwareProfileCode, release, kind })}\0${extraText}\0`,
    "ascii",
  ).copy(body, 1024);
  if (flashLayout) buildFlashLayoutMark(flashLayout).copy(body, 2048);
  return signImage(body, privateKey);
}

export function sha256(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

export function stubRemoteMaintenanceEnv({
  publicPem,
  imageDirectory,
}: {
  publicPem: string | null;
  imageDirectory: string;
}) {
  vi.stubEnv(
    "DEVICE_PACKAGE_ENCRYPTION_KEY",
    Buffer.alloc(32, 9).toString("base64url"),
  );
  vi.stubEnv("SOLAR_TANK_ALLOW_GLOBAL_DEVICE_KEY_FALLBACK", "false");
  vi.stubEnv("SOLAR_TANK_AUTO_PROVISION_DEVICES", "false");
  vi.stubEnv("SOLAR_TANK_LOCAL_DEVICE_KEY", "");
  vi.stubEnv("SOLAR_TANK_DEVICE_PROVISIONING_KEY", "");
  vi.stubEnv("FTM_FIRMWARE_IMAGE_DIR", imageDirectory);
  vi.stubEnv("FTM_FIRMWARE_SIGNING_PUBLIC_KEY", publicPem ?? "");
}

export async function rows<T>(
  database: TestDatabase,
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const [result] = await database.connection.query<RowDataPacket[]>(
    sql,
    params,
  );
  return result as T[];
}

let ipCounter = 0;
// Setiap panggilan memakai alamat berbeda supaya batas permintaan per alamat
// tidak tercampur antartes (kecuali tes batas itu sendiri).
export function nextAddress(): string {
  ipCounter += 1;
  return `198.51.100.${(ipCounter % 250) + 1}`;
}

let timestampCounter = 0;

export async function postReading(
  deviceCode: string,
  deviceKey: string,
): Promise<number> {
  timestampCounter += 20;
  const payload = JSON.parse(readFileSync(FIXTURE, "utf8")) as Record<
    string,
    unknown
  >;
  payload.device = deviceCode;
  payload.device_id = deviceCode;
  payload.ts = 1798160000 + timestampCounter;
  const response = await ingestPost(
    new Request("http://localhost/api/ingest", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-device-id": deviceCode,
        "x-api-key": deviceKey,
        "x-device-key": deviceKey,
        "x-forwarded-for": nextAddress(),
      },
      body: JSON.stringify(payload),
    }),
  );
  return response.status;
}

export type ReportFields = Record<string, string>;

export function reportText(fields: ReportFields = {}): string {
  const base: ReportFields = {
    release: "2.2.0",
    profile: PROFILE_CODE,
    remote_ota: "1",
    sample_sec: "20",
    heartbeat_sec: "120",
    change_percent: "3.0",
    change_liter: "0.00",
  };
  return Object.entries({ ...base, ...fields })
    .filter(([, value]) => value !== "")
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
}

export async function checkIn(
  deviceCode: string,
  deviceKey: string | null,
  body: string = reportText(),
  { address = nextAddress() }: { address?: string } = {},
) {
  const headers: Record<string, string> = {
    "content-type": "text/plain",
    "x-device-id": deviceCode,
    "x-forwarded-for": address,
  };
  if (deviceKey !== null) headers["x-api-key"] = deviceKey;
  const response = await checkInPost(
    new Request("http://localhost/api/device-maintenance/check-in", {
      method: "POST",
      headers,
      body,
    }),
  );
  const text = await response.text();
  const values = new Map<string, string>();
  if (response.status === 200) {
    expect(response.headers.get("content-length")).toBe(
      String(Buffer.byteLength(text)),
    );
    for (const line of text.split("\n").filter(Boolean)) {
      const equals = line.indexOf("=");
      values.set(line.slice(0, equals), line.slice(equals + 1));
    }
  }
  return { status: response.status, text, values };
}

export async function fetchChunk(
  deviceCode: string,
  deviceKey: string,
  updateId: string,
  offset: number,
  length: number,
) {
  const response = await firmwareGet(
    new Request(
      `http://localhost/api/device-maintenance/firmware?update=${encodeURIComponent(updateId)}&offset=${offset}&length=${length}`,
      {
        headers: {
          "x-device-id": deviceCode,
          "x-api-key": deviceKey,
          "x-forwarded-for": nextAddress(),
        },
      },
    ),
  );
  const bytes = Buffer.from(await response.arrayBuffer());
  return { status: response.status, bytes };
}

// Satu perangkat aktif: pengajuan → disetujui → paket diunduh → kiriman pertama.
export async function createActiveDevice({
  database,
  keys,
  suffix,
}: {
  database: TestDatabase;
  keys: string[];
  suffix: string;
}) {
  await insertFictionalUser(database.connection, {
    id: `usr_petugas_${suffix}`,
    role: "user",
  }).catch(() => undefined);
  await insertFictionalUser(database.connection, {
    id: "usr_admin",
    role: "admin",
  }).catch(() => undefined);

  const submitted = await submitDeviceRequest({
    draft: {
      siteName: `STO Contoh Pemeliharaan ${suffix}`,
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
    requesterEmail: `usr_petugas_${suffix}@example.test`,
    requesterUserId: `usr_petugas_${suffix}`,
  });
  if (!submitted.ok) throw new Error("Pengajuan uji gagal.");
  const keyIndex = keys.length;
  const approved = await approveDeviceRequest({
    adminUserId: "usr_admin",
    appBaseUrl: "https://ftm.example.test",
    requestId: submitted.request.id,
  });
  const deviceKey = keys[keyIndex]!;
  if (!(await downloadDevicePackage(approved.downloadToken)).ok) {
    throw new Error("Unduh paket uji gagal.");
  }
  const deviceCode = submitted.request.deviceCode;
  expect(await postReading(deviceCode, deviceKey)).toBe(201);
  const [device] = await rows<{ id: string }>(
    database,
    "SELECT id FROM monitoring_devices WHERE code = ?",
    [deviceCode],
  );
  return {
    requestId: submitted.request.id,
    deviceCode,
    deviceKey,
    deviceId: device!.id,
  };
}

export type ActiveDevice = Awaited<ReturnType<typeof createActiveDevice>>;

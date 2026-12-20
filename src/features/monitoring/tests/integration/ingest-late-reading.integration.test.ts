import { readFileSync } from "node:fs";
import path from "node:path";

import type { RowDataPacket } from "mysql2/promise";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/ingest/route";
import { hashDeviceKey } from "@/features/devices/server/device-key";
import {
  createTestDatabase,
  insertFictionalLocation,
  type TestDatabase,
} from "./mysql-test-database";

// Tes integrasi: apa yang terjadi di server bila alat mengirim bacaan LAMA
// (diukur beberapa menit sebelumnya, misalnya karena server sempat mati) lewat
// kontrak ingest v1 yang berlaku sekarang. Hasilnya menentukan apakah alat boleh
// menyimpan bacaan yang gagal terkirim lalu mengirimnya belakangan.
//
// Semua tes di sini mengunci perilaku SAAT INI, termasuk yang tidak cocok untuk
// kiriman susulan: ringkasan 5 menit memakai waktu terima, dan snapshot terbaru
// diganti oleh kiriman yang paling akhir DITERIMA, walau bacaannya lebih tua.

const DEVICE_CODE = "device-contoh-a";
const DEVICE_KEY = "kunci-perangkat-integrasi-susulan";
const FIXTURE = path.join(
  process.cwd(),
  "firmware/tests/fixtures/payload-v2-contoh.txt",
);

let database: TestDatabase;
let deviceId: string;

function payloadAt(measuredAtIso: string, distanceCm: number): string {
  const payload = JSON.parse(readFileSync(FIXTURE, "utf8")) as Record<
    string,
    unknown
  >;
  payload.device = DEVICE_CODE;
  payload.device_id = DEVICE_CODE;
  payload.ts = Math.floor(new Date(measuredAtIso).getTime() / 1000);
  // Server membaca jarak dari dist_cm lebih dulu (normalize-reading.ts), jadi
  // semua kolom jarak diganti supaya bacaan lama dan baru bisa dibedakan.
  for (const key of ["dist_cm", "distance_cm", "dist", "distance"]) {
    payload[key] = distanceCm;
  }
  return JSON.stringify(payload);
}

async function ingestAt({
  receivedAt,
  measuredAt,
  distanceCm,
  clientAddress = "198.51.100.20",
}: {
  receivedAt: string;
  measuredAt: string;
  distanceCm: number;
  clientAddress?: string;
}) {
  vi.setSystemTime(new Date(receivedAt));
  const response = await POST(
    new Request("http://localhost/api/ingest", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-device-id": DEVICE_CODE,
        "x-api-key": DEVICE_KEY,
        "x-device-key": DEVICE_KEY,
        "x-forwarded-for": clientAddress,
      },
      body: payloadAt(measuredAt, distanceCm),
    }),
  );
  const body = (await response.json()) as {
    data?: { measuredAt?: string; receivedAt?: string };
  };
  return { status: response.status, body };
}

async function rows<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const [result] = await database.connection.query<RowDataPacket[]>(
    sql,
    params,
  );
  return result as T[];
}

type LatestRow = {
  measured_at: Date;
  received_at: Date;
  sensor_distance_cm: string;
};

type BucketRow = {
  bucket_start: Date;
  sample_count: number;
  sensor_distance_cm: string;
  measured_at: Date;
};

async function latestRow(): Promise<LatestRow> {
  const [latest] = await rows<LatestRow>(
    `SELECT measured_at, received_at, sensor_distance_cm
     FROM monitoring_latest_readings WHERE device_id = ?`,
    [deviceId],
  );
  return latest;
}

async function bucketRows(): Promise<BucketRow[]> {
  return rows<BucketRow>(
    `SELECT bucket_start, sample_count, sensor_distance_cm, measured_at
     FROM monitoring_readings WHERE device_id = ? ORDER BY bucket_start`,
    [deviceId],
  );
}

describe("kiriman bacaan lama lewat kontrak ingest v1 di MySQL (integrasi)", () => {
  beforeAll(async () => {
    database = await createTestDatabase();
    ({ deviceId } = await insertFictionalLocation(database.connection, "a"));
    await database.connection.query(
      "UPDATE monitoring_devices SET api_key_hash = ? WHERE id = ?",
      [hashDeviceKey(DEVICE_KEY), deviceId],
    );
    vi.stubEnv("SOLAR_TANK_ALLOW_GLOBAL_DEVICE_KEY_FALLBACK", "false");
    vi.stubEnv("SOLAR_TANK_AUTO_PROVISION_DEVICES", "false");
    vi.stubEnv("SOLAR_TANK_LOCAL_DEVICE_KEY", "");
    vi.stubEnv("SOLAR_TANK_DEVICE_PROVISIONING_KEY", "");
    vi.useFakeTimers({ toFake: ["Date"] });
  });

  afterAll(async () => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    await database?.drop();
  });

  it("menyimpan waktu ukur dari alat bila selisihnya dengan waktu server di bawah 24 jam", async () => {
    const current = await ingestAt({
      receivedAt: "2026-12-20T03:00:10.000Z",
      measuredAt: "2026-12-20T03:00:00.000Z",
      distanceCm: 40,
    });
    const late = await ingestAt({
      receivedAt: "2026-12-20T03:00:30.000Z",
      measuredAt: "2026-12-20T02:20:00.000Z",
      distanceCm: 60,
    });

    expect(current.status).toBe(201);
    expect(late.status).toBe(201);
    expect(late.body.data?.measuredAt).toBe("2026-12-20T02:20:00.000Z");
    expect(late.body.data?.receivedAt).toBe("2026-12-20T03:00:30.000Z");
  });

  it("mempertahankan perilaku saat ini: bacaan lama yang diterima paling akhir menggantikan snapshot terbaru", async () => {
    // Bacaan 03:00:00 (40 cm) diterima lebih dulu, bacaan 02:20:00 (60 cm)
    // menyusul. Snapshot terbaru ikut bacaan yang diterima paling akhir, jadi
    // dashboard menampilkan isi tangki 40 menit yang lalu sebagai isi sekarang.
    const latest = await latestRow();

    expect(latest.measured_at.toISOString()).toBe("2026-12-20T02:20:00.000Z");
    expect(latest.received_at.toISOString()).toBe("2026-12-20T03:00:30.000Z");
    expect(latest.sensor_distance_cm).toBe("60.00");
  });

  it("mempertahankan perilaku saat ini: bacaan lama masuk ke ringkasan 5 menit waktu terimanya, bukan waktu ukurnya", async () => {
    // Tidak ada baris untuk kotak 02:20; bacaan lama dirata-ratakan dengan
    // bacaan 03:00 di kotak 03:00, dan waktu ukur kotak itu ikut mundur.
    const buckets = await bucketRows();

    expect(buckets).toHaveLength(1);
    expect(buckets[0].bucket_start.toISOString()).toBe(
      "2026-12-20T03:00:00.000Z",
    );
    expect(buckets[0].sample_count).toBe(2);
    expect(buckets[0].sensor_distance_cm).toBe("50.00");
    expect(buckets[0].measured_at.toISOString()).toBe(
      "2026-12-20T02:20:00.000Z",
    );
  });

  it("memakai waktu server bila waktu ukur alat lebih dari 24 jam dari waktu server", async () => {
    const old = await ingestAt({
      receivedAt: "2026-12-20T03:10:00.000Z",
      measuredAt: "2026-12-19T02:00:00.000Z",
      distanceCm: 45,
    });

    expect(old.status).toBe(201);
    expect(old.body.data?.measuredAt).toBe("2026-12-20T03:10:00.000Z");
  });

  it("menerima rentetan kecil kiriman dari satu alat tanpa menolaknya", async () => {
    // Pembatas di /api/ingest: 120 permintaan per menit per alat dan alamat.
    const statuses: number[] = [];
    for (let i = 0; i < 10; i++) {
      const result = await ingestAt({
        receivedAt: `2026-12-20T03:20:0${i}.000Z`,
        measuredAt: `2026-12-20T03:1${i}:00.000Z`,
        distanceCm: 40 + i,
        clientAddress: "198.51.100.21",
      });
      statuses.push(result.status);
    }

    expect(statuses).toEqual(Array(10).fill(201));
  });
});

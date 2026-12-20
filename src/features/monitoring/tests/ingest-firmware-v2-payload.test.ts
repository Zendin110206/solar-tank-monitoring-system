import { readFileSync } from "node:fs";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/ingest/route";
import { checkRateLimit } from "@/features/auth/server/rate-limit";
import {
  getMonitoringReadings,
  resetMonitoringReadings,
} from "../server/telemetry-store";

// Firmware v2 harus diterima server yang tidak berubah lewat kontrak v1.
// Kedua contoh payload dibuat oleh `pnpm firmware:test`: satu dari fungsi asli
// firmware v1, satu dari firmware v2, untuk masukan yang sama.

vi.mock("@/features/auth/server/rate-limit", () => ({
  checkRateLimit: vi.fn(),
}));

const FIXED_NOW = new Date("2026-12-20T03:00:00.000Z");
const FIXTURES = path.join(process.cwd(), "firmware/tests/fixtures");

function readFixture(name: string): string {
  return readFileSync(path.join(FIXTURES, name), "utf8").trim();
}

async function ingest(body: string) {
  const response = await POST(
    new Request("http://localhost/api/ingest", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-device-id": "demo-tph-01",
        "x-api-key": "demo-tph-key",
        "x-device-key": "demo-tph-key",
      },
      body,
    }),
  );
  const reading = getMonitoringReadings().find(
    (item) => item.deviceId === "device-tph-main",
  );
  return {
    status: response.status,
    body: JSON.parse(await response.text()) as unknown,
    reading,
  };
}

describe("payload firmware v2 lewat kontrak ingest v1", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(FIXED_NOW);
    vi.stubEnv("SOLAR_TANK_STORAGE_DRIVER", "memory");
    vi.stubEnv("SOLAR_TANK_ALLOW_GLOBAL_DEVICE_KEY_FALLBACK", "false");
    vi.stubEnv("SOLAR_TANK_AUTO_PROVISION_DEVICES", "false");
    vi.stubEnv("SOLAR_TANK_LOCAL_DEVICE_KEY", "");
    vi.stubEnv("SOLAR_TANK_DEVICE_PROVISIONING_KEY", "");
    resetMonitoringReadings([]);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.mocked(checkRateLimit).mockReset();
    resetMonitoringReadings();
  });

  it("memakai kolom dan nilai yang sama persis dengan firmware v1", () => {
    const v1 = readFixture("payload-v1-contoh.txt");
    const v2 = readFixture("payload-v2-contoh.txt");
    expect(v2).toBe(v1);

    const payload = JSON.parse(v2) as Record<string, unknown>;
    expect(payload.device_id).toBe("demo-tph-01");
    expect(typeof payload.distance_cm).toBe("number");
    expect(payload.expected_report_interval_sec).toBe(120);
    expect(payload).not.toHaveProperty("fw_version");
    expect(payload).not.toHaveProperty("report_reason");
  });

  it("diterima dengan 201 dan menyimpan baris yang sama dengan kiriman v1", async () => {
    const fromV1 = await ingest(readFixture("payload-v1-contoh.txt"));
    resetMonitoringReadings([]);
    const fromV2 = await ingest(readFixture("payload-v2-contoh.txt"));

    expect(fromV1.status).toBe(201);
    expect(fromV2.status).toBe(201);
    expect(fromV2.body).toEqual(fromV1.body);
    expect(fromV2.reading).toEqual(fromV1.reading);
    expect(fromV2.reading).toMatchObject({
      sensorDistanceCm: 40.5,
      tankId: "tank-tph-main",
    });
  });
});

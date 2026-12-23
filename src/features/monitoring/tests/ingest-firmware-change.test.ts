import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { hashDeviceKey } from "@/features/devices/server/device-key";
import {
  completeFirmwareChange,
  findFirmwareChangeForKey,
} from "@/features/devices/server/device-request-service";
import { ingestTelemetry } from "../server/ingest-telemetry";
import { getMonitoringReferenceData } from "../server/monitoring-registry";
import { saveMonitoringReading } from "../server/monitoring-storage";
import type { Reading } from "../types/monitoring";

// Kiriman pertama program baru: alat sudah mengurangkan jarak sensor yang baru,
// padahal yang tercatat masih angka lama. Database diganti tiruan.

vi.mock("../server/monitoring-registry", () => ({
  getMonitoringReferenceData: vi.fn(),
}));
vi.mock("@/features/devices/server/device-request-service", () => ({
  activateApprovedDeviceOnFirstPing: vi.fn(),
  completeFirmwareChange: vi.fn(),
  findFirmwareChangeForKey: vi.fn(),
}));
vi.mock("../server/monitoring-storage", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("../server/monitoring-storage")>();
  return { ...original, saveMonitoringReading: vi.fn() };
});

const OLD_KEY = "kunci-lama";
const NEW_KEY = "kunci-baru";

function ingest(deviceKey: string, sensorMountHeightCm: number) {
  return ingestTelemetry({
    allowGlobalDeviceKeyFallback: false,
    deviceIdentifier: "device-contoh-01",
    deviceKey,
    payload: {
      device_id: "device-contoh-01",
      distance_cm: 30,
      sensor_mount_height_cm: sensorMountHeightCm,
    },
    receivedAt: new Date("2026-12-24T03:00:00.000Z"),
  });
}

function newProgram(sensorMountHeightCm: number | null) {
  vi.mocked(findFirmwareChangeForKey).mockResolvedValue({
    apiKeyHash: hashDeviceKey(NEW_KEY),
    expectedReportIntervalSec: 120,
    ok: true,
    pendingPackageId: "paket-baru",
    sensorMountHeightCm,
  });
}

describe("ingest: jarak sensor pada kiriman pertama program baru", () => {
  beforeEach(() => {
    vi.stubEnv("SOLAR_TANK_STORAGE_DRIVER", "mysql");
    vi.mocked(saveMonitoringReading).mockImplementation(async (reading) => ({
      reading: reading as Reading,
      storage: "mysql",
    }));
    vi.mocked(getMonitoringReferenceData).mockResolvedValue({
      devices: [
        {
          apiKeyHash: hashDeviceKey(OLD_KEY),
          code: "device-contoh-01",
          expectedReportIntervalSec: 20,
          id: "device-contoh",
          isActive: true,
          label: "Sensor contoh",
          siteId: "site-contoh",
          tankId: "tank-contoh",
        },
      ],
      sites: [],
      tanks: [
        {
          capacityLiter: 1200,
          consumptionLiterPerHour: 5.25,
          criticalLevelPercent: 15,
          heightCm: 100,
          id: "tank-contoh",
          isActive: true,
          lengthCm: 150,
          lowLevelPercent: 30,
          name: "Tangki contoh",
          sensorMountHeightCm: 1,
          shape: "rectangular",
          siteId: "site-contoh",
          widthCm: 80,
        },
      ],
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetAllMocks();
  });

  it("memeriksa kirimannya dengan angka di programnya, bukan angka yang tercatat", async () => {
    newProgram(12);

    expect(await ingest(NEW_KEY, 12)).toMatchObject({
      data: { configStatus: "normal", needsReview: false },
      status: 201,
    });
    expect(completeFirmwareChange).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ packageId: "paket-baru" }),
    );
  });

  it("tetap memakai angka yang tercatat bila angka paketnya tidak diketahui", async () => {
    newProgram(null);

    expect(await ingest(NEW_KEY, 12)).toMatchObject({
      data: { configStatus: "config_mismatch", needsReview: true },
      status: 201,
    });
  });

  it("memeriksa program lama dengan angka yang tercatat", async () => {
    expect(await ingest(OLD_KEY, 1)).toMatchObject({
      data: { configStatus: "normal", needsReview: false },
      status: 201,
    });
    expect(findFirmwareChangeForKey).not.toHaveBeenCalled();
    expect(completeFirmwareChange).not.toHaveBeenCalled();
  });
});

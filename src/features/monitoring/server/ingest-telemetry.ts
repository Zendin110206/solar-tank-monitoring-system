import "server-only";

import { serverEnv } from "@/lib/config/server-env";
import {
  getMonitoringReferenceData,
  type MonitoringReferenceData,
} from "./monitoring-registry";

import type {
  CatTelemetryPayload,
  Device,
  Reading,
  Tank,
  TankConfigStatus,
} from "../types/monitoring";
import {
  isGlobalDeviceKeyFallbackAllowed,
  verifyDeviceKey,
} from "@/features/devices/server/device-key";
import { provisionMonitoringDevice } from "@/features/devices/server/device-provisioning";
import { normalizeCatPayload } from "../domain/normalize-reading";
import {
  saveMonitoringReading,
  getMonitoringStorageDriver,
  type MonitoringStorageDriver,
} from "./monitoring-storage";
import {
  activateApprovedDeviceOnFirstPing,
  completeFirmwareChange,
  findFirmwareChangeForKey,
  type ActivateApprovedDeviceResult,
} from "@/features/devices/server/device-request-service";

const DEFAULT_LOCAL_DEVICE_KEY = "local-development-key";

type IngestTelemetryInput = {
  deviceIdentifier?: string | null;
  deviceKey?: string | null;
  expectedDeviceKey?: string;
  allowGlobalDeviceKeyFallback?: boolean;
  allowDeviceAutoProvisioning?: boolean;
  provisioningKey?: string | null;
  expectedProvisioningKey?: string | null;
  payload: unknown;
  receivedAt?: Date;
};

type IngestTelemetrySuccess = {
  ok: true;
  status: 201;
  reading: Reading;
  data: {
    readingId: string;
    deviceId: string;
    deviceInternalId: string;
    tankId: string;
    receivedAt: string;
    measuredAt: string;
    sensorDistanceCm: number;
    fuelHeightCm: number;
    volumeLiter: number;
    fillPercent: number;
    runtimeHour: number;
    batteryVolt: number | null;
    rssiDbm: number | null;
    configStatus: TankConfigStatus | null;
    needsReview: boolean;
    warnings: string[];
    storage: MonitoringStorageDriver;
    provisioned: boolean;
    activated: boolean;
  };
};

type IngestTelemetryFailure = {
  ok: false;
  status: 400 | 401 | 403 | 404 | 500;
  error: string;
};

type IngestTelemetryResult = IngestTelemetrySuccess | IngestTelemetryFailure;

function isRecord(value: unknown): value is CatTelemetryPayload {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function findDeviceByIdentifier(
  identifier: string,
  devices: Device[],
): Device | null {
  return (
    devices.find(
      (device) => device.id === identifier || device.code === identifier,
    ) ?? null
  );
}

function findTankByDevice(device: Device, tanks: Tank[]): Tank | null {
  return tanks.find((tank) => tank.id === device.tankId) ?? null;
}

function readPayloadDeviceIdentifier(
  payload: CatTelemetryPayload,
): string | null {
  const candidates = [
    payload.device,
    payload.device_id,
    payload.raw?.device,
    payload.raw?.device_id,
  ];

  for (const value of candidates) {
    if (typeof value === "string" && value.trim() !== "") {
      return value.trim();
    }
  }

  return null;
}

function isSameDeviceIdentifier(identifier: string, device: Device): boolean {
  return identifier === device.id || identifier === device.code;
}

export function getLocalDeviceKey(
  envValue = serverEnv.SOLAR_TANK_LOCAL_DEVICE_KEY,
): string {
  const trimmedValue = envValue?.trim();
  return trimmedValue || DEFAULT_LOCAL_DEVICE_KEY;
}

function activationFailureToIngestFailure(
  result: Exclude<ActivateApprovedDeviceResult, { ok: true }>,
): IngestTelemetryFailure | null {
  switch (result.reason) {
    case "not-found":
      return null;
    case "invalid-key":
      return {
        ok: false,
        status: 401,
        error: "Device key tidak valid.",
      };
    case "not-ready":
      return {
        ok: false,
        status: 403,
        error:
          "Perangkat belum siap aktif. Pastikan paket firmware sudah didownload dari link resmi.",
      };
    case "revoked":
      return {
        ok: false,
        status: 403,
        error: "Paket firmware atau akses perangkat sudah tidak berlaku.",
      };
  }
}

export async function ingestTelemetry({
  deviceIdentifier,
  deviceKey,
  expectedDeviceKey = DEFAULT_LOCAL_DEVICE_KEY,
  allowGlobalDeviceKeyFallback = isGlobalDeviceKeyFallbackAllowed(),
  allowDeviceAutoProvisioning = false,
  provisioningKey,
  expectedProvisioningKey,
  payload,
  receivedAt = new Date(),
}: IngestTelemetryInput): Promise<IngestTelemetryResult> {
  const cleanDeviceIdentifier = deviceIdentifier?.trim();

  if (!cleanDeviceIdentifier) {
    return {
      ok: false,
      status: 400,
      error: "Header X-Device-Id wajib diisi.",
    };
  }

  const cleanDeviceKey = deviceKey?.trim();

  if (!cleanDeviceKey) {
    return {
      ok: false,
      status: 401,
      error: "Header X-Api-Key atau X-Device-Key wajib diisi.",
    };
  }

  if (!isRecord(payload)) {
    return {
      ok: false,
      status: 400,
      error: "Payload harus berupa object JSON.",
    };
  }

  let referenceData: MonitoringReferenceData;
  let device: Device | null = null;
  let provisioned = false;
  let activated = false;
  let tank: Tank | null = null;

  try {
    referenceData = await getMonitoringReferenceData();
  } catch {
    if (getMonitoringStorageDriver() === "mysql") {
      const activationResult = await activateApprovedDeviceOnFirstPing({
        deviceIdentifier: cleanDeviceIdentifier,
        deviceKey: cleanDeviceKey,
        receivedAt,
      });

      if (activationResult.ok) {
        device = activationResult.device;
        tank = activationResult.tank;
        activated = true;
        referenceData = {
          devices: [activationResult.device],
          sites: [activationResult.site],
          tanks: [activationResult.tank],
        };
      } else {
        const activationFailure =
          activationFailureToIngestFailure(activationResult);

        if (activationFailure) {
          return activationFailure;
        }

        return {
          ok: false,
          status: 500,
          error:
            "Registry site/tangki/device belum bisa dibaca dari storage aktif.",
        };
      }
    } else {
      return {
        ok: false,
        status: 500,
        error:
          "Registry site/tangki/device belum bisa dibaca dari storage aktif.",
      };
    }
  }

  if (!device) {
    device = findDeviceByIdentifier(
      cleanDeviceIdentifier,
      referenceData.devices,
    );
  }

  if (!device && getMonitoringStorageDriver() === "mysql") {
    const activationResult = await activateApprovedDeviceOnFirstPing({
      deviceIdentifier: cleanDeviceIdentifier,
      deviceKey: cleanDeviceKey,
      receivedAt,
    });

    if (activationResult.ok) {
      device = activationResult.device;
      tank = activationResult.tank;
      activated = true;
    } else {
      const activationFailure =
        activationFailureToIngestFailure(activationResult);

      if (activationFailure) {
        return activationFailure;
      }
    }
  }

  if (!device) {
    const payloadDeviceIdentifier = readPayloadDeviceIdentifier(payload);

    if (
      payloadDeviceIdentifier &&
      payloadDeviceIdentifier !== cleanDeviceIdentifier
    ) {
      return {
        ok: false,
        status: 400,
        error: "Identitas device di payload tidak sesuai dengan header.",
      };
    }

    const provisioningResult = await provisionMonitoringDevice({
      deviceIdentifier: cleanDeviceIdentifier,
      deviceKey: cleanDeviceKey,
      expectedDeviceKey,
      allowGlobalDeviceKeyFallback,
      allowDeviceAutoProvisioning,
      provisioningKey,
      expectedProvisioningKey,
      payload,
    });

    if (!provisioningResult.ok) {
      if (provisioningResult.status === 403 && !allowDeviceAutoProvisioning) {
        return {
          ok: false,
          status: 404,
          error: "Device tidak terdaftar di data operasional.",
        };
      }

      return provisioningResult;
    }

    device = provisioningResult.device;
    tank = provisioningResult.tank;
    provisioned = true;
  }

  if (!device.isActive) {
    return {
      ok: false,
      status: 403,
      error: "Device tidak aktif.",
    };
  }

  let deviceKeyAccepted = verifyDeviceKey({
    device,
    suppliedDeviceKey: cleanDeviceKey,
    fallbackDeviceKey: expectedDeviceKey,
    allowGlobalFallback: allowGlobalDeviceKeyFallback,
  });

  // Kunci yang tidak cocok bisa jadi kunci baru dari paket ganti firmware yang
  // baru dipasang di perangkat ini (aturan di firmware-change.ts). Di sini
  // kunci itu hanya diperiksa; pergantian kunci dan interval baru disimpan
  // setelah bacaan kiriman ini tersimpan (lihat di bawah). Untuk perangkat
  // lain, hasilnya tetap 401 seperti sebelumnya.
  let pendingFirmwareChangePackageId: string | null = null;
  // Jarak sensor di dalam program baru itu. Alat sudah mengurangkannya, jadi
  // kirimannya diperiksa dengan angka ini, bukan dengan angka program lama yang
  // masih tercatat sampai pergantiannya disimpan.
  let newSensorMountHeightCm: number | null = null;

  if (!deviceKeyAccepted && getMonitoringStorageDriver() === "mysql") {
    const firmwareChange = await findFirmwareChangeForKey({
      deviceId: device.id,
      deviceKey: cleanDeviceKey,
    });

    if (firmwareChange.ok) {
      device = {
        ...device,
        apiKeyHash: firmwareChange.apiKeyHash,
        expectedReportIntervalSec: firmwareChange.expectedReportIntervalSec,
      };
      deviceKeyAccepted = true;
      pendingFirmwareChangePackageId = firmwareChange.pendingPackageId;
      newSensorMountHeightCm = firmwareChange.sensorMountHeightCm;
    }
  }

  if (!deviceKeyAccepted) {
    return {
      ok: false,
      status: 401,
      error: "Device key tidak valid.",
    };
  }

  const payloadDeviceIdentifier = readPayloadDeviceIdentifier(payload);

  if (
    payloadDeviceIdentifier &&
    !isSameDeviceIdentifier(payloadDeviceIdentifier, device)
  ) {
    return {
      ok: false,
      status: 400,
      error: "Identitas device di payload tidak sesuai dengan header.",
    };
  }

  const canSyncProvisionedConfig =
    allowDeviceAutoProvisioning &&
    Boolean(provisioningKey?.trim()) &&
    (!expectedProvisioningKey?.trim() ||
      provisioningKey?.trim() === expectedProvisioningKey.trim());

  if (canSyncProvisionedConfig) {
    const syncResult = await provisionMonitoringDevice({
      deviceIdentifier: cleanDeviceIdentifier,
      deviceKey: cleanDeviceKey,
      expectedDeviceKey,
      allowGlobalDeviceKeyFallback,
      allowDeviceAutoProvisioning,
      provisioningKey,
      expectedProvisioningKey,
      payload,
    });

    if (syncResult.ok && syncResult.device.id === device.id) {
      device = syncResult.device;
      tank = syncResult.tank;
    }
  }

  tank = tank ?? findTankByDevice(device, referenceData.tanks);

  if (!tank) {
    return {
      ok: false,
      status: 404,
      error: "Konfigurasi tangki untuk device tidak ditemukan.",
    };
  }

  if (newSensorMountHeightCm !== null) {
    tank = { ...tank, sensorMountHeightCm: newSensorMountHeightCm };
  }

  const reading = normalizeCatPayload({
    payload,
    tank,
    fallbackDeviceId: device.id,
    receivedAt,
    readingId: `reading-${device.id}-${receivedAt.getTime()}`,
  });

  try {
    const stored = await saveMonitoringReading({
      ...reading,
      deviceId: device.id,
      tankId: tank.id,
    });

    // Kiriman pertama dengan kunci paket ganti firmware sudah lolos semua
    // pemeriksaan dan bacaannya tersimpan: baru sekarang kunci, interval, dan
    // jarak sensornya diganti. Bila langkah ini gagal, jawabannya galat seperti
    // penyimpanan gagal, kunci lama tetap berlaku, dan kiriman berikutnya
    // mencoba lagi.
    if (pendingFirmwareChangePackageId) {
      await completeFirmwareChange({
        deviceId: device.id,
        packageId: pendingFirmwareChangePackageId,
        receivedAt,
      });
    }

    return {
      ok: true,
      status: 201,
      reading: stored.reading,
      data: {
        readingId: stored.reading.id,
        deviceId: device.code,
        deviceInternalId: device.id,
        tankId: tank.id,
        receivedAt: stored.reading.receivedAt,
        measuredAt: stored.reading.measuredAt,
        sensorDistanceCm: stored.reading.sensorDistanceCm,
        fuelHeightCm: stored.reading.fuelHeightCm,
        volumeLiter: stored.reading.volumeLiter,
        fillPercent: stored.reading.fillPercent,
        runtimeHour: stored.reading.runtimeHour,
        batteryVolt: stored.reading.batteryVolt ?? null,
        rssiDbm: stored.reading.rssiDbm ?? null,
        configStatus: stored.reading.quality?.configStatus ?? null,
        needsReview: stored.reading.quality?.needsReview ?? false,
        warnings: stored.reading.quality?.warnings ?? [],
        storage: stored.storage,
        provisioned,
        activated,
      },
    };
  } catch {
    return {
      ok: false,
      status: 500,
      error: "Gagal menyimpan data telemetry ke storage aktif.",
    };
  }
}

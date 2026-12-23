import "server-only";

import { getDeviceIngestBaseUrl } from "../../device-ingest-config";
import { getExpectedReportIntervalSec } from "../../../domain/firmware-catalog";

import { createDeviceKey, hashDeviceKey } from "../../device-key";
import {
  createDownloadExpiresAt,
  createDownloadToken,
  createFirmwarePackageBundle,
  encryptFirmwarePackage,
} from "../../firmware-package";
import type { MonitoringDeviceRequest } from "@/features/monitoring/types/monitoring";
import { findFirmwareTemplateById, findHardwareProfileById } from "./catalog";
import { insertFirmwarePackage } from "./package-queries";
import { createInactiveRegistryForApprovedRequest } from "./registry";
import type { DevicePackageAdminMutationResult } from "./types";
import type { PoolConnection } from "mysql2/promise";

export async function createPackageForRequest({
  appBaseUrl,
  connection,
  request,
}: {
  appBaseUrl: string;
  connection: PoolConnection;
  request: MonitoringDeviceRequest;
}): Promise<DevicePackageAdminMutationResult> {
  const hardwareProfile = await findHardwareProfileById({
    connection,
    hardwareProfileId: request.hardwareProfileId,
  });
  const firmwareTemplate = await findFirmwareTemplateById({
    connection,
    firmwareTemplateId: request.firmwareTemplateId,
  });

  if (!hardwareProfile.isActive || !firmwareTemplate.isActive) {
    throw new Error(
      "Hardware profile atau template firmware belum aktif. Aktifkan dulu setelah dikonfirmasi.",
    );
  }

  const deviceKey = createDeviceKey();
  const deviceKeyHash = hashDeviceKey(deviceKey);
  const firmwarePackage = await createFirmwarePackageBundle({
    appBaseUrl: getDeviceIngestBaseUrl(appBaseUrl),
    deviceKey,
    firmwareTemplate,
    hardwareProfile,
    request,
  });
  const encryptedPackage = encryptFirmwarePackage(firmwarePackage.zipBuffer);
  const downloadToken = createDownloadToken();
  const downloadExpiresAt = createDownloadExpiresAt(
    firmwarePackage.generatedAt,
  );
  const deviceId = await createInactiveRegistryForApprovedRequest({
    connection,
    deviceKeyHash,
    // v1: dari profil hardware (20 detik, sama seperti sebelumnya); v2: 120 detik.
    expectedReportIntervalSec: getExpectedReportIntervalSec({
      firmwareTemplate,
      hardwareProfile,
    }),
    request,
  });
  const devicePackage = await insertFirmwarePackage({
    connection,
    deviceId,
    deviceKeyHash,
    downloadExpiresAt,
    downloadToken,
    encryptedPackage,
    firmwareTemplateId: request.firmwareTemplateId,
    generatedAt: firmwarePackage.generatedAt,
    hardwareProfileId: request.hardwareProfileId,
    packageChecksumSha256: firmwarePackage.checksumSha256,
    packageFilename: firmwarePackage.filename,
    packageSizeBytes: firmwarePackage.zipBuffer.length,
    requestId: request.id,
  });

  return {
    downloadExpiresAt: downloadExpiresAt.toISOString(),
    downloadToken,
    firmwareVersion: firmwareTemplate.version,
    package: devicePackage,
    packagePaths: firmwarePackage.files.map((file) => file.path),
    request,
  };
}

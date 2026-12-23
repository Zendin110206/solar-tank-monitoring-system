import "server-only";

import type { PoolConnection } from "mysql2/promise";

import type { MonitoringDeviceRequest } from "@/features/monitoring/types/monitoring";
import { findFirmwareTemplateById } from "./catalog";

// Firmware untuk paket yang sedang dibuat (halaman admin mengirim versi terbaru).
// Tanpa pilihan, pengajuan tetap memakai firmware yang tercatat padanya.
export async function applyChosenFirmwareTemplate({
  connection,
  firmwareTemplateId,
  request,
}: {
  connection: PoolConnection;
  firmwareTemplateId?: string;
  request: MonitoringDeviceRequest;
}): Promise<MonitoringDeviceRequest> {
  const chosenId = firmwareTemplateId?.trim();

  if (!chosenId || chosenId === request.firmwareTemplateId) {
    return request;
  }

  const current = await findFirmwareTemplateById({
    connection,
    firmwareTemplateId: request.firmwareTemplateId,
  });
  const chosen = await findFirmwareTemplateById({
    connection,
    firmwareTemplateId: chosenId,
  });

  // Hanya versi lain dari keluarga firmware yang sama (pin dan sensor sama).
  if (!chosen.isActive || chosen.templateKey !== current.templateKey) {
    throw new Error("Firmware yang dipilih tidak cocok untuk perangkat ini.");
  }

  await connection.execute(
    `
      UPDATE monitoring_device_requests
      SET firmware_template_id = ?
      WHERE id = ?
    `,
    [chosen.id, request.id],
  );

  return { ...request, firmwareTemplateId: chosen.id };
}

import type {
  MonitoringFirmwareTemplate,
  MonitoringHardwareProfile,
} from "@/features/monitoring/types/monitoring";

// Aturan kecil tentang template firmware di katalog. Tanpa I/O, jadi mudah diuji.

export const FIRMWARE_V1_TEMPLATE_ID =
  "firmware-template-esp8266-ultrasonic-v1";
export const FIRMWARE_V2_TEMPLATE_ID =
  "firmware-template-esp8266-ultrasonic-v2";

// Paket v2 berisi semua berkas sketsa v2; paket v1 hanya satu berkas sketsa.
export function isFirmwareV2Template(
  template: Pick<MonitoringFirmwareTemplate, "version">,
): boolean {
  return template.version.trim().toLowerCase() === "v2";
}

// Interval lapor yang diharapkan dari perangkat (detik), dipakai dashboard untuk
// status online / terlambat / offline. Template yang punya nilai sendiri (v2:
// tanda hidup tiap 120 detik) memakai nilai itu. Template tanpa nilai (v1)
// tetap memakai profil hardware, dengan rumus yang sama seperti sebelumnya.
export function getExpectedReportIntervalSec({
  firmwareTemplate,
  hardwareProfile,
}: {
  firmwareTemplate: Pick<
    MonitoringFirmwareTemplate,
    "expectedReportIntervalSec"
  >;
  hardwareProfile: Pick<MonitoringHardwareProfile, "reportIntervalMs">;
}): number {
  const fromTemplate = firmwareTemplate.expectedReportIntervalSec;

  if (
    typeof fromTemplate === "number" &&
    Number.isInteger(fromTemplate) &&
    fromTemplate >= 5
  ) {
    return fromTemplate;
  }

  return Math.max(Math.round(hardwareProfile.reportIntervalMs / 1000), 5);
}

// Label singkat untuk admin, misalnya "v2".
export function getFirmwareVersionLabel(
  template: Pick<MonitoringFirmwareTemplate, "version"> | null | undefined,
): string {
  return template?.version.trim() || "tidak diketahui";
}

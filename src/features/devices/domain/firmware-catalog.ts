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

// Versi terbaru dari keluarga firmware yang sama (pin dan sensornya sama). Paket
// alat selalu memakai versi ini, jadi versi lama tidak ditawarkan di halaman mana pun.
export function findNewestFirmware(
  templates: MonitoringFirmwareTemplate[],
  currentTemplateId: string,
): MonitoringFirmwareTemplate | null {
  const current = templates.find((item) => item.id === currentTemplateId);
  const family = templates.filter(
    (item) => item.isActive && item.templateKey === current?.templateKey,
  );

  return (
    family.toSorted((first, second) =>
      second.version.localeCompare(first.version, "en", { numeric: true }),
    )[0] ?? null
  );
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

// Firmware per pengajuan untuk halaman admin.
// - installed: firmware dari paket ber-status activated yang paling akhir
//   DIBUAT, yaitu firmware yang terbukti terpasang (perangkat sudah mengirim
//   dengan kunci paket itu). Urutan memakai waktu pembuatan paket di server,
//   bukan waktu aktif (yang berasal dari waktu terima kiriman), karena paket
//   ganti firmware selalu dibuat sesudah paket sebelumnya.
// - pendingChange: paket ganti firmware yang sudah dibuat tetapi belum terpasang.
// - package: paket terbaru yang masih berguna, yaitu yang diberikan tombol unduh.
// - sensorReference: jarak sensor ke garis penuh yang dipakai FTM sekarang, dan
//   yang menunggu di paket ganti firmware (null bila tidak ada).
export type DeviceFirmwarePackageSummaryInput = {
  requestId: string;
  packagePurpose: "initial" | "firmware_change";
  packageStatus: string;
  firmwareVersion: string;
  generatedAt: string;
  activatedAt: string | null;
  firstDownloadedAt: string | null;
  filename: string;
  // Di dalam paket ini; null bila tidak tercatat.
  sensorMountHeightCm: number | null;
  // Di tangki alatnya; null bila alatnya sudah dihapus.
  tankSensorMountHeightCm: number | null;
};

export type DownloadableDevicePackage = {
  filename: string;
  firmwareVersion: string;
  generatedAt: string;
  // ready = belum diunduh, downloaded = menunggu kiriman pertama dari alat,
  // installed = alat sudah mengirim dengan paket ini.
  state: "downloaded" | "installed" | "ready";
};

export type DeviceFirmwareStatus = {
  requestId: string;
  installedVersion: string | null;
  pendingChange: {
    firmwareVersion: string;
    downloaded: boolean;
    generatedAt: string;
  } | null;
  package: DownloadableDevicePackage | null;
  sensorReference: { currentCm: number | null; waitingCm: number | null };
};

const PACKAGE_STATES: Record<string, DownloadableDevicePackage["state"]> = {
  activated: "installed",
  downloaded: "downloaded",
  ready: "ready",
};

function isLater(left: string | null, right: string | null): boolean {
  return Date.parse(left ?? "") > Date.parse(right ?? "");
}

export function summarizeDeviceFirmware(
  packages: DeviceFirmwarePackageSummaryInput[],
): DeviceFirmwareStatus[] {
  const byRequest = new Map<
    string,
    {
      installed: DeviceFirmwarePackageSummaryInput | null;
      latest: DeviceFirmwarePackageSummaryInput | null;
      pending: DeviceFirmwarePackageSummaryInput | null;
    }
  >();

  for (const item of packages) {
    const entry = byRequest.get(item.requestId) ?? {
      installed: null,
      latest: null,
      pending: null,
    };

    if (
      item.packageStatus in PACKAGE_STATES &&
      (!entry.latest || isLater(item.generatedAt, entry.latest.generatedAt))
    ) {
      entry.latest = item;
    }

    if (
      item.packageStatus === "activated" &&
      (!entry.installed ||
        isLater(item.generatedAt, entry.installed.generatedAt))
    ) {
      entry.installed = item;
    }

    if (
      item.packagePurpose === "firmware_change" &&
      (item.packageStatus === "ready" || item.packageStatus === "downloaded") &&
      (!entry.pending || isLater(item.generatedAt, entry.pending.generatedAt))
    ) {
      entry.pending = item;
    }

    byRequest.set(item.requestId, entry);
  }

  return [...byRequest.entries()].map(([requestId, entry]) => ({
    requestId,
    installedVersion: entry.installed?.firmwareVersion ?? null,
    pendingChange: entry.pending
      ? {
          firmwareVersion: entry.pending.firmwareVersion,
          downloaded: entry.pending.packageStatus === "downloaded",
          generatedAt: entry.pending.generatedAt,
        }
      : null,
    package: entry.latest
      ? {
          filename: entry.latest.filename,
          firmwareVersion: entry.latest.firmwareVersion,
          generatedAt: entry.latest.generatedAt,
          state: PACKAGE_STATES[entry.latest.packageStatus]!,
        }
      : null,
    sensorReference: {
      currentCm: entry.latest?.tankSensorMountHeightCm ?? null,
      waitingCm: entry.pending?.sensorMountHeightCm ?? null,
    },
  }));
}

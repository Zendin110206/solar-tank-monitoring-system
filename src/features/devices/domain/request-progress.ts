import type { DeviceRequestStatus } from "@/features/monitoring/types/monitoring";

// Modul ini juga dipakai di browser, jadi tidak boleh memakai modul Node.js.

const STATUS_LABELS: Record<DeviceRequestStatus, string> = {
  active: "Perangkat aktif",
  approved_package_ready: "Paket firmware siap",
  approved_waiting_package: "Disetujui, menunggu paket firmware",
  expired: "Kedaluwarsa",
  package_generation_failed: "Pembuatan paket gagal",
  pending_admin_review: "Menunggu admin",
  rejected: "Ditolak",
  revoked: "Dicabut",
  waiting_firmware_download: "Menunggu download firmware",
  waiting_first_valid_ping: "Menunggu perangkat online",
};

export function getDeviceRequestStatusLabel(
  status: DeviceRequestStatus,
): string {
  return STATUS_LABELS[status];
}

// Pengelompokan status pengajuan untuk halaman admin, menurut siapa yang harus
// bertindak: admin, teknisi di lokasi, tidak ada (alat sudah berjalan), atau
// pengajuannya sudah selesai.
export type RequestGroup = "active" | "closed" | "install" | "review";

const GROUP_BY_STATUS: Record<DeviceRequestStatus, RequestGroup> = {
  active: "active",
  approved_package_ready: "install",
  approved_waiting_package: "install",
  expired: "closed",
  package_generation_failed: "install",
  pending_admin_review: "review",
  rejected: "closed",
  revoked: "closed",
  waiting_firmware_download: "install",
  waiting_first_valid_ping: "install",
};

export const REQUEST_GROUP_LABELS: Record<RequestGroup, string> = {
  active: "Aktif",
  closed: "Selesai",
  install: "Menunggu dipasang",
  review: "Perlu ditinjau",
};

export function getRequestGroup(status: DeviceRequestStatus): RequestGroup {
  return GROUP_BY_STATUS[status];
}

// Tautan lama memakai nama status (?status=pending_admin_review); tetap diterima.
export function parseRequestGroup(
  value: string | null | undefined,
): RequestGroup | null {
  const clean = value?.trim() ?? "";

  if (Object.hasOwn(REQUEST_GROUP_LABELS, clean)) {
    return clean as RequestGroup;
  }

  return Object.hasOwn(GROUP_BY_STATUS, clean)
    ? GROUP_BY_STATUS[clean as DeviceRequestStatus]
    : null;
}

export type RequestStep = {
  label: string;
  state: "current" | "done" | "todo";
};

const STEP_LABELS = [
  "Diajukan",
  "Disetujui admin",
  "Paket diunduh teknisi",
  "Alat mengirim data",
] as const;

// Berapa langkah yang sudah selesai untuk setiap status.
const DONE_STEPS: Record<DeviceRequestStatus, number> = {
  active: 4,
  approved_package_ready: 2,
  approved_waiting_package: 2,
  expired: 2,
  package_generation_failed: 2,
  pending_admin_review: 1,
  rejected: 1,
  revoked: 1,
  waiting_firmware_download: 2,
  waiting_first_valid_ping: 3,
};

export function getRequestSteps(status: DeviceRequestStatus): RequestStep[] {
  const done = DONE_STEPS[status];

  return STEP_LABELS.map((label, index) => ({
    label,
    state: index < done ? "done" : index === done ? "current" : "todo",
  }));
}

// Kalimat untuk pengaju: apa yang sedang terjadi dan apa yang perlu dilakukannya.
const REQUESTER_NEXT_STEP: Record<DeviceRequestStatus, string> = {
  active: "Alatnya sudah mengirim data.",
  approved_package_ready:
    "Disetujui. Unduh paketnya lewat tautan di emailmu, lalu pasang di alat.",
  approved_waiting_package: "Disetujui. Paket programnya sedang dibuat.",
  expired: "Tautan paketnya sudah tidak berlaku. Minta admin mengirim ulang.",
  package_generation_failed:
    "Paket programnya gagal dibuat. Admin perlu mengulanginya.",
  pending_admin_review: "Admin belum memeriksanya.",
  rejected: "Perbaiki isiannya, lalu ajukan lagi.",
  revoked: "Admin mencabut akses alat ini.",
  waiting_firmware_download:
    "Disetujui. Unduh paketnya lewat tautan di emailmu, lalu pasang di alat.",
  waiting_first_valid_ping:
    "Paketnya sudah diunduh. Pasang di alat, lalu sambungkan alatnya ke Wi-Fi.",
};

export function getRequesterNextStep(status: DeviceRequestStatus): string {
  return REQUESTER_NEXT_STEP[status];
}

import "server-only";

import { randomBytes } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import type {
  FirmwarePackagePurpose,
  MonitoringDeviceRequest,
  MonitoringFirmwareTemplate,
  MonitoringHardwareProfile,
} from "@/features/monitoring/types/monitoring";
import { formatNumber } from "@/lib/format";

// Isi paket firmware v2. Paket v1 dibuat oleh firmware-package.ts dan tidak
// disentuh berkas ini, supaya paket v1 tetap sama persis.
//
// Bedanya dengan v1:
// - sketsa v2 terdiri dari beberapa berkas (.ino utama, tab kedua, dan .h);
//   semuanya ikut, di dalam folder solar_tank_firmware/ supaya Arduino IDE
//   langsung bisa membuka dan mengompilasinya;
// - device_config.h memuat isi yang sama dengan v1, ditambah tempat Wi-Fi yang
//   diisi teknisi, sandi OTA acak khusus paket ini, dan OTA LOKAL dimatikan
//   (SOLARTANK_LOCAL_OTA_ENABLED 0): tidak ada port pembaruan di Wi-Fi lokasi;
// - public.key ikut HANYA bila server punya kunci publik tanda tangan
//   (FTM_FIRMWARE_SIGNING_PUBLIC_KEY). Dengan itu alat bisa menerima pembaruan
//   program bertanda tangan lewat internet (pemeliharaan jarak jauh). Tanpa
//   itu, pembaruan program tetap lewat kabel USB; setelan jarak jauh tetap jalan.

export const FIRMWARE_V2_SKETCH_FOLDER = "solar_tank_firmware";
const MAIN_SKETCH_FILE = "solar_tank_firmware.ino";
// Dibuat server untuk setiap perangkat; berkas contoh di templat tidak ikut.
const GENERATED_FILES = new Set(["device_config.h", "hardware_profile.h"]);

export type FirmwareV2SourceFile = {
  name: string;
  content: string;
};

// Semua berkas sketsa v2 (.ino dan .h) dari folder templat, berkas utama dulu.
export async function readFirmwareV2SourceFiles(
  templatePath: string,
): Promise<FirmwareV2SourceFile[]> {
  const entries = await readdir(templatePath, { withFileTypes: true });
  const names = entries
    .filter(
      (entry) =>
        entry.isFile() &&
        (entry.name.endsWith(".ino") || entry.name.endsWith(".h")) &&
        !GENERATED_FILES.has(entry.name),
    )
    .map((entry) => entry.name)
    .sort((left, right) => {
      if (left === MAIN_SKETCH_FILE) return -1;
      if (right === MAIN_SKETCH_FILE) return 1;
      return left.localeCompare(right);
    });

  if (!names.includes(MAIN_SKETCH_FILE)) {
    throw new Error(
      "Templat firmware v2 tidak memiliki solar_tank_firmware.ino.",
    );
  }

  return Promise.all(
    names.map(async (name) => ({
      name,
      content: await readFile(path.join(templatePath, name), "utf8"),
    })),
  );
}

// Versi program di dalam paket, dibaca dari berkas yang ikut di paket itu
// (SOLARTANK_FIRMWARE_RELEASE), jadi selalu sama dengan yang dilaporkan alat.
export function readFirmwareV2Release(sources: FirmwareV2SourceFile[]): string {
  for (const source of sources) {
    const match =
      /^\s*#define SOLARTANK_FIRMWARE_RELEASE "(\d{1,3}\.\d{1,3}\.\d{1,3})"/m.exec(
        source.content,
      );
    if (match) return match[1];
  }
  throw new Error("Templat firmware v2 tidak memuat versi programnya.");
}

// Sandi OTA acak per paket. OTA lokal mati di paket ini, tetapi sandinya tetap
// diisi supaya konfigurasi sama dengan kompilasi manual. Sandi ini hanya ada di
// device_config.h (yang memang sudah rahasia karena berisi kunci perangkat) dan
// tidak pernah ditulis ke manifest, event, atau log.
export function createOtaPassword(): string {
  return randomBytes(18).toString("base64url");
}

export function renderFirmwareV2ConfigAppendix(otaPassword: string): string {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(otaPassword)) {
    throw new Error("Sandi OTA paket tidak valid.");
  }

  return `
// ---------------- Khusus firmware v2 ----------------

// Isi nama dan sandi Wi-Fi lokasi di komputer teknisi sebelum upload. Jangan
// dikirim balik ke siapa pun. Bila dibiarkan kosong, alat tetap menyala tetapi
// tidak tersambung (bisa diisi sementara lewat perintah serial WIFI dan PASS).
#define SOLARTANK_WIFI_SSID ""
#define SOLARTANK_WIFI_PASSWORD ""

// OTA lokal (lewat Wi-Fi lokasi) MATI di paket dari dashboard. Pembaruan program
// lewat internet diatur terpisah: hanya bila paket ini membawa public.key.
#define SOLARTANK_LOCAL_OTA_ENABLED 0

// Sandi OTA acak khusus paket ini (syarat konfigurasi; OTA lokal tetap mati).
#define SOLARTANK_OTA_PASSWORD "${otaPassword}"
`;
}

export function renderFirmwareV2Readme({
  hardwareProfile,
  packagePurpose,
  programRelease,
  remoteUpdateEnabled,
  request,
}: {
  hardwareProfile: MonitoringHardwareProfile;
  packagePurpose: FirmwarePackagePurpose;
  programRelease: string;
  remoteUpdateEnabled: boolean;
  request: MonitoringDeviceRequest;
}): string {
  const updateNote = remoteUpdateEnabled
    ? `- Alat check-in ke server tiap 60 menit. Admin bisa mengubah interval ukur, interval
  tanda hidup, dan ambang perubahan dari dashboard, dan bisa mengirim pembaruan program
  yang ditandatangani untuk alat ini saja (berkas \`public.key\` di folder ini; jangan
  dihapus). Alamat server dan Wi-Fi tetap hanya bisa diubah lewat kabel USB.
- Pembaruan lewat Wi-Fi lokasi (OTA lokal) mati di paket ini.`
    : `- Alat check-in ke server tiap 60 menit. Admin bisa mengubah interval ukur, interval
  tanda hidup, dan ambang perubahan dari dashboard.
- Pembaruan program lewat internet MATI di paket ini (server belum punya kunci publik
  tanda tangan). Pembaruan program berikutnya lewat kabel USB dengan paket baru dari
  dashboard. OTA lokal juga mati.`;
  const changeNote =
    packagePurpose === "firmware_change"
      ? `
## Ganti firmware perangkat yang sudah aktif

Paket ini untuk perangkat yang sudah terdaftar dan sudah mengirim data. ID
perangkat, STO, tangki, dan riwayat bacaan tetap sama.

- Kunci perangkat di paket ini baru. Kunci lama di alat tetap berlaku sampai alat
  mengirim bacaan pertama dengan firmware dari paket ini. Setelah itu kunci lama
  tidak berlaku lagi.
- Bila upload gagal atau alat tidak bisa tersambung, alat dengan firmware lama
  tetap bisa dipakai seperti biasa. Hubungi admin untuk membuat paket baru bila
  perlu.
`
      : "";

  return `# Langkah Upload Firmware FTM v2

Paket ini dibuat untuk:

- STO: ${request.siteName} (${request.siteCode})
- Regional: ${request.regionalLabel}
- Wilayah: ${request.wilayahLabel}
- Area: ${request.areaLabel}
- Device: ${request.deviceCode}
- Hardware: ${hardwareProfile.name}
- Tangki: ${request.tankShape === "rectangular" ? "balok" : "silinder horizontal"}
- Kapasitas: ${request.capacityLiter} liter
- Jarak sensor ke garis penuh: ${formatNumber(request.sensorMountHeightCm, 2)} cm. Bila hasil ukur di
  lokasi berbeda, jangan upload; minta admin menyiapkan paket lagi dengan angka itu.
- Versi program: ${programRelease}
${changeNote}
## Cara upload (kabel USB)

1. Ekstrak ZIP ini. Folder \`${FIRMWARE_V2_SKETCH_FOLDER}\` berisi semua berkas sketsa;
   jangan dipisah-pisah.
2. Buka \`${FIRMWARE_V2_SKETCH_FOLDER}/${MAIN_SKETCH_FILE}\` di Arduino IDE (core
   ESP8266 3.1.2).
3. Di \`device_config.h\`, isi \`SOLARTANK_WIFI_SSID\` dan \`SOLARTANK_WIFI_PASSWORD\` dengan
   Wi-Fi lokasi. Bagian lain di berkas itu sudah diisi server; jangan diubah.
4. Pilih board ${hardwareProfile.boardLabel} dan port USB. Pilihan lain di menu Tools
   dibiarkan pada nilai bawaannya: Flash Size **4MB (FS:2MB OTA:~1019KB)**, CPU
   Frequency 80 MHz, dan SSL Support All SSL ciphers. Lalu klik Upload.
5. Buka Serial Monitor 115200 baud dan tekan tombol RST di papan. Harus terlihat
   \`Ukur OK\` tiap 20 detik, lalu \`Kirim BOOT\` dan \`Kirim OK\`.
6. Ketik \`SHOW\` di Serial Monitor. Baris \`Identitas terbaca ulang dari penyimpanan\`
   harus berisi \`ya\`, dan tidak boleh ada tulisan \`PERINGATAN\`. Baru setelah itu
   alat boleh ditinggal.

## Yang perlu diketahui

- Firmware v2 mengukur tiap 20 detik tetapi hanya mengirim saat menyala, saat isi
  tangki berubah, beberapa menit setelah perubahan, dan tanda hidup tiap 2 menit.
- Firmware v2 memeriksa sertifikat server. Jam alat harus sudah disetel lewat
  internet sebelum kiriman pertama, jadi kiriman pertama bisa butuh beberapa detik.
${updateNote}
- Jangan membagikan \`device_config.h\`: berkas itu berisi kunci perangkat. Bila
  paket salah kirim atau hilang, hubungi admin agar akses dicabut dan paket baru
  dibuat.
`;
}

export function getFirmwareV2PackagePaths(
  sourceNames: string[],
  { remoteUpdateEnabled = false }: { remoteUpdateEnabled?: boolean } = {},
): string[] {
  return [
    ...sourceNames,
    "device_config.h",
    "hardware_profile.h",
    ...(remoteUpdateEnabled ? ["public.key"] : []),
    "README_LANGKAH_UPLOAD.md",
    "manifest.json",
  ].map((name) => `${FIRMWARE_V2_SKETCH_FOLDER}/${name}`);
}

export function renderFirmwareV2Manifest({
  baseManifest,
  firmwareTemplate,
  packagePurpose,
  programRelease,
  remoteUpdateEnabled,
  sourceNames,
}: {
  baseManifest: string;
  firmwareTemplate: MonitoringFirmwareTemplate;
  packagePurpose: FirmwarePackagePurpose;
  programRelease: string;
  remoteUpdateEnabled: boolean;
  sourceNames: string[];
}): string {
  const manifest = JSON.parse(baseManifest) as Record<string, unknown>;

  return JSON.stringify(
    {
      ...manifest,
      expectedReportIntervalSec:
        firmwareTemplate.expectedReportIntervalSec ?? null,
      files: getFirmwareV2PackagePaths(sourceNames, { remoteUpdateEnabled }),
      // otaEnabled = OTA lokal (Wi-Fi lokasi), selalu mati di paket dashboard.
      otaEnabled: false,
      packagePurpose,
      programRelease,
      remoteUpdateEnabled,
    },
    null,
    2,
  );
}

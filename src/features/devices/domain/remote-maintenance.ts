// Aturan pemeliharaan perangkat jarak jauh (firmware v2) yang tidak butuh
// database: batas setelan, format pesan check-in, dan cap target image.
//
// Pesan check-in memakai teks "kunci=nilai", satu per baris, sama dengan format
// berkas pengaturan di firmware (settings_store.h). Firmware membaca dan menulis
// format yang sama dengan parser kecil yang diuji di komputer, tanpa pustaka
// JSON di ESP8266. Batas di berkas ini HARUS sama dengan batas di firmware
// (firmware/templates/solartank-esp8266-ultrasonic-v2/remote_maintenance.h).

export const REMOTE_SETTINGS_LIMITS = {
  sampleIntervalSec: { min: 5, max: 300 },
  heartbeatIntervalSec: { min: 30, max: 600 },
  // Persepuluhan persen kapasitas: 10 = 1,0 %, 200 = 20,0 %.
  changePercentTenths: { min: 10, max: 200 },
} as const;

// Jarak check-in rutin yang diminta server (detik). Firmware memakai nilai
// kompilasinya sendiri bila jawaban di luar batas yang ia terima.
export const CHECK_IN_INTERVAL_SEC = 3600;
export const CHECK_IN_TEXT_MAX_BYTES = 2048;
// Potongan image terbesar yang dilayani. Alat versi lama boleh meminta sampai
// ukuran ini.
export const FIRMWARE_CHUNK_MAX_BYTES = 16384;
// Ukuran potongan yang ditawarkan di jawaban check-in; alat memakai yang lebih
// kecil antara tawaran ini dan batasnya sendiri. Sama dengan nilai bawaan
// firmware v2 (SOLARTANK_UPDATE_CHUNK_BYTES), karena potongan yang lebih besar
// tidak muat di memori alat bersama satu koneksi TLS.
export const FIRMWARE_CHUNK_OFFER_BYTES = 4096;
export const FIRMWARE_UPDATE_MAX_ATTEMPTS = 3;
// Jeda sebelum percobaan pembaruan berikutnya: 1 jam x jumlah percobaan.
export const FIRMWARE_UPDATE_RETRY_STEP_SEC = 3600;

export type RemoteSettings = {
  sampleIntervalSec: number;
  heartbeatIntervalSec: number;
  changePercentTenths: number;
};

export type RemoteSettingsValidation =
  { ok: true; settings: RemoteSettings } | { ok: false; error: string };

// Setelan yang boleh dikirim ke perangkat. Interval tanda hidup tidak boleh
// lebih pendek dari interval ukur (aturan yang sama dengan perintah serial).
export function validateRemoteSettings(
  settings: RemoteSettings,
): RemoteSettingsValidation {
  const { sampleIntervalSec, heartbeatIntervalSec, changePercentTenths } =
    settings;
  const limits = REMOTE_SETTINGS_LIMITS;
  const inRange = (value: number, range: { min: number; max: number }) =>
    Number.isInteger(value) && value >= range.min && value <= range.max;

  if (!inRange(sampleIntervalSec, limits.sampleIntervalSec)) {
    return { ok: false, error: "Interval ukur harus 5 sampai 300 detik." };
  }
  if (!inRange(heartbeatIntervalSec, limits.heartbeatIntervalSec)) {
    return {
      ok: false,
      error: "Interval tanda hidup harus 30 sampai 600 detik.",
    };
  }
  // Minimal 2 x interval ukur: selalu ada siklus ukur tanpa kiriman bacaan
  // untuk check-in pemeliharaan (aturan yang sama di firmware,
  // remote_maintenance.h dan settings_store.h).
  if (heartbeatIntervalSec < 2 * sampleIntervalSec) {
    return {
      ok: false,
      error: "Interval tanda hidup minimal 2 kali interval ukur.",
    };
  }
  if (!inRange(changePercentTenths, limits.changePercentTenths)) {
    return {
      ok: false,
      error: "Ambang perubahan harus 1,0 sampai 20,0 persen kapasitas.",
    };
  }

  return { ok: true, settings: { ...settings } };
}

// "3", "3.0", "3,5" → 30, 30, 35. Lebih dari satu angka desimal ditolak.
export function parsePercentTenths(text: string): number | null {
  const match = /^(\d{1,3})(?:[.,](\d))?$/.exec(text.trim());
  if (!match) return null;
  return Number(match[1]) * 10 + Number(match[2] ?? "0");
}

export function formatPercentTenths(tenths: number): string {
  return `${Math.floor(tenths / 10)}.${tenths % 10}`;
}

export function sameRemoteSettings(
  left: RemoteSettings,
  right: RemoteSettings,
): boolean {
  return (
    left.sampleIntervalSec === right.sampleIntervalSec &&
    left.heartbeatIntervalSec === right.heartbeatIntervalSec &&
    left.changePercentTenths === right.changePercentTenths
  );
}

/* ---------------- Teks kunci=nilai ---------------- */

const KEY_PATTERN = /^[a-z][a-z0-9_]{0,31}$/;
// Nilai hanya karakter ASCII yang terlihat (tanpa spasi), cukup untuk semua
// nilai protokol ini (angka, kode, id, versi, sha256).
const VALUE_PATTERN = /^[\x21-\x7e]{0,96}$/;

export type KeyValueParse =
  { ok: true; values: Map<string, string> } | { ok: false; error: string };

// Parser ketat: setiap baris yang tidak kosong harus "kunci=nilai", kunci
// tidak boleh dobel. Kunci yang tidak dikenal tetap dibaca (diabaikan
// pemanggil) supaya firmware yang lebih baru tetap bisa check-in.
export function parseKeyValueText(text: string): KeyValueParse {
  const values = new Map<string, string>();

  for (const rawLine of text.split("\n")) {
    const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
    if (line === "") continue;
    const equals = line.indexOf("=");
    if (equals <= 0) return { ok: false, error: "Baris tidak valid." };
    const key = line.slice(0, equals);
    const value = line.slice(equals + 1);
    if (!KEY_PATTERN.test(key) || !VALUE_PATTERN.test(value)) {
      return { ok: false, error: "Baris tidak valid." };
    }
    if (values.has(key)) return { ok: false, error: "Kunci dobel." };
    values.set(key, value);
  }

  return { ok: true, values };
}

export function formatKeyValueText(entries: Array<[string, string]>): string {
  return entries.map(([key, value]) => `${key}=${value}\n`).join("");
}

/* ---------------- Laporan check-in dari perangkat ---------------- */

// Kode alasan yang boleh dikirim perangkat; halaman admin menerjemahkannya.
export const DEVICE_REASON_CODES = [
  "invalid",
  "storage",
  "board",
  "target",
  "sha256",
  "signature",
  "size",
  "flash",
  "heap",
  "download",
  "restart",
  "write",
  "begin",
  "end",
] as const;

// Alasan yang lebih baru. Alat mengirimnya di baris update_detail, bersama kode
// lama yang paling dekat di update_reason, supaya server versi lama (yang
// menolak seluruh laporan bila kodenya asing) tetap menerima check-in.
export const DEVICE_DETAIL_CODES = ["identity", "layout"] as const;

// Kode dari alat yang lebih baru daripada server ini tetap diterima dan
// ditampilkan apa adanya: satu alasan asing tidak boleh memutus check-in.
const REASON_PATTERN = /^[a-z][a-z0-9_]{0,15}$/;
export type DeviceReasonCode = string;

const RELEASE_PATTERN = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;
const ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;
const PROFILE_PATTERN = /^[A-Za-z0-9._-]{1,80}$/;

export function isValidFirmwareRelease(value: string): boolean {
  return value.length <= 16 && RELEASE_PATTERN.test(value);
}

// Versi program terendah yang MENYIMPAN identitas di LittleFS (Wi-Fi, ID,
// kunci, alamat server). Alat di bawah versi ini akan kehilangan identitasnya
// bila menerima image pembaruan (yang sengaja tanpa identitas), jadi harus
// dipasang ulang lewat kabel USB lebih dulu.
export const FIRST_RELEASE_WITH_STORED_IDENTITY = "2.2.0";

// Membandingkan "a.b.c": negatif bila left < right, 0 bila sama.
export function compareFirmwareReleases(left: string, right: string): number {
  const a = left.split(".").map(Number);
  const b = right.split(".").map(Number);
  for (let index = 0; index < 3; index++) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

export type CheckInReport = {
  release: string;
  hardwareProfileCode: string;
  remoteOtaEnabled: boolean;
  settings: RemoteSettings;
  changeThresholdLiter: number;
  appliedConfigId: string | null;
  rejectedConfig: { id: string; reason: DeviceReasonCode } | null;
  installedUpdateId: string | null;
  failedUpdate: { id: string; reason: DeviceReasonCode } | null;
};

export type CheckInReportParse =
  { ok: true; report: CheckInReport } | { ok: false; error: string };

function optionalId(
  values: Map<string, string>,
  key: string,
): string | null | undefined {
  const value = values.get(key);
  if (value === undefined || value === "") return null;
  return ID_PATTERN.test(value) ? value : undefined;
}

function optionalReason(
  values: Map<string, string>,
  key: string,
): DeviceReasonCode | null | undefined {
  const value = values.get(key);
  if (value === undefined || value === "") return null;
  return REASON_PATTERN.test(value) ? value : undefined;
}

function wholeNumber(value: string | undefined): number | null {
  if (value === undefined || !/^\d{1,6}$/.test(value)) return null;
  return Number(value);
}

export function parseCheckInReport(text: string): CheckInReportParse {
  const parsed = parseKeyValueText(text);
  if (!parsed.ok) return parsed;
  const values = parsed.values;
  const invalid = {
    ok: false as const,
    error: "Laporan check-in tidak valid.",
  };

  const release = values.get("release") ?? "";
  const hardwareProfileCode = values.get("profile") ?? "";
  const remoteOta = values.get("remote_ota");
  const sampleIntervalSec = wholeNumber(values.get("sample_sec"));
  const heartbeatIntervalSec = wholeNumber(values.get("heartbeat_sec"));
  const changePercentTenths = parsePercentTenths(
    values.get("change_percent") ?? "",
  );
  const changeLiterText = values.get("change_liter") ?? "0";

  if (
    !isValidFirmwareRelease(release) ||
    !PROFILE_PATTERN.test(hardwareProfileCode) ||
    (remoteOta !== "0" && remoteOta !== "1") ||
    sampleIntervalSec === null ||
    heartbeatIntervalSec === null ||
    changePercentTenths === null ||
    !/^\d{1,7}(?:\.\d{1,2})?$/.test(changeLiterText)
  ) {
    return invalid;
  }

  const appliedConfigId = optionalId(values, "config_id");
  const rejectedConfigId = optionalId(values, "config_rejected");
  const rejectedReason = optionalReason(values, "config_reason");
  const installedUpdateId = optionalId(values, "update_installed");
  const failedUpdateId = optionalId(values, "update_failed");
  const failedReason = optionalReason(values, "update_reason");
  // Baris tambahan; isi yang rusak diabaikan, laporannya tetap dipakai.
  const failedDetail = optionalReason(values, "update_detail") ?? null;

  if (
    appliedConfigId === undefined ||
    rejectedConfigId === undefined ||
    rejectedReason === undefined ||
    installedUpdateId === undefined ||
    failedUpdateId === undefined ||
    failedReason === undefined ||
    Boolean(rejectedConfigId) !== Boolean(rejectedReason) ||
    Boolean(failedUpdateId) !== Boolean(failedReason)
  ) {
    return invalid;
  }

  return {
    ok: true,
    report: {
      release,
      hardwareProfileCode,
      remoteOtaEnabled: remoteOta === "1",
      settings: {
        sampleIntervalSec,
        heartbeatIntervalSec,
        changePercentTenths,
      },
      changeThresholdLiter: Number(changeLiterText),
      appliedConfigId,
      rejectedConfig:
        rejectedConfigId && rejectedReason
          ? { id: rejectedConfigId, reason: rejectedReason }
          : null,
      installedUpdateId,
      failedUpdate:
        failedUpdateId && failedReason
          ? { id: failedUpdateId, reason: failedDetail ?? failedReason }
          : null,
    },
  };
}

/* ---------------- Jawaban check-in ke perangkat ---------------- */

export type CheckInReply = {
  checkInIntervalSec: number;
  config: ({ id: string } & RemoteSettings) | null;
  update: {
    id: string;
    release: string;
    sizeBytes: number;
    sha256: string;
    hardwareProfileCode: string;
    deviceCode: string;
    chunkBytes: number;
    // Alat lama mengabaikan baris ini; alat baru bisa menolak sebelum mengunduh.
    flashLayout: string;
  } | null;
};

export function formatCheckInReply(reply: CheckInReply): string {
  const entries: Array<[string, string]> = [
    ["ftm_check_in", "1"],
    ["check_in_sec", String(reply.checkInIntervalSec)],
  ];
  if (reply.config) {
    entries.push(
      ["config_id", reply.config.id],
      ["sample_sec", String(reply.config.sampleIntervalSec)],
      ["heartbeat_sec", String(reply.config.heartbeatIntervalSec)],
      ["change_percent", formatPercentTenths(reply.config.changePercentTenths)],
    );
  }
  if (reply.update) {
    entries.push(
      ["update_id", reply.update.id],
      ["update_release", reply.update.release],
      ["update_size", String(reply.update.sizeBytes)],
      ["update_sha256", reply.update.sha256],
      ["update_profile", reply.update.hardwareProfileCode],
      ["update_device", reply.update.deviceCode],
      ["update_chunk", String(reply.update.chunkBytes)],
      ["update_layout", reply.update.flashLayout],
    );
  }
  return formatKeyValueText(entries);
}

/* ---------------- Cap target di dalam image ---------------- */

// Firmware v2 menaruh teks ini di dalam programnya (solar_tank_firmware.ino):
//   FTM-TARGET|<kode perangkat>|<kode profil hardware>|<release>|<jenis>|
// Jenis "update" = image pembaruan yang dikompilasi TANPA identitas
// (SOLARTANK_UPDATE_IMAGE 1); "usb" = program biasa untuk kabel USB. Server
// hanya mendaftarkan cap jenis "update" untuk perangkat, profil, dan versi
// yang benar. Perangkat mencari cap jenis "update" untuk dirinya sendiri.
export const TARGET_STAMP_PREFIX = "FTM-TARGET|";
export const TARGET_STAMP_KIND_UPDATE = "update";
const STAMP_KIND_PATTERN = /^(update|usb)$/;
const DEVICE_CODE_PATTERN = /^[A-Za-z0-9._-]{1,80}$/;

export function buildTargetStamp({
  deviceCode,
  hardwareProfileCode,
  release,
  kind = TARGET_STAMP_KIND_UPDATE,
}: {
  deviceCode: string;
  hardwareProfileCode: string;
  release: string;
  kind?: "update" | "usb";
}): string {
  return `${TARGET_STAMP_PREFIX}${deviceCode}|${hardwareProfileCode}|${release}|${kind}|`;
}

export type TargetStamp = {
  deviceCode: string;
  hardwareProfileCode: string;
  release: string;
  // null = cap model lama tanpa jenis (firmware 2.1.0): bukan image pembaruan.
  kind: "update" | "usb" | null;
};

// Kunci perangkat buatan server: "stk_" + 43 karakter base64url
// (createDeviceKey). Image pembaruan yang benar tidak pernah memuatnya.
const DEVICE_KEY_IN_IMAGE = /stk_[A-Za-z0-9_-]{43}/;

// true bila image memuat sesuatu yang berbentuk kunci perangkat, tanda image
// itu dikompilasi DENGAN identitas (bukan image pembaruan yang benar).
export function imageContainsDeviceKey(image: Buffer): boolean {
  return DEVICE_KEY_IN_IMAGE.test(image.toString("latin1"));
}

// Semua cap yang ada di image. Image yang sah punya tepat satu cap.
export function findTargetStamps(image: Buffer): TargetStamp[] {
  return findTargetStampsInText(image.toString("latin1"));
}

// Sama, untuk isi image yang sudah dibaca sebagai teks satu byte per karakter
// (di browser, tanpa Buffer).
export function findTargetStampsInText(text: string): TargetStamp[] {
  const stamps: TargetStamp[] = [];
  let index = text.indexOf(TARGET_STAMP_PREFIX);

  while (index >= 0) {
    const start = index + TARGET_STAMP_PREFIX.length;
    // Cap paling panjang: prefiks + 80 + 1 + 80 + 1 + 16 + 1 karakter.
    const parts = text.slice(start, start + 200).split("|");
    if (parts.length >= 4) {
      const [deviceCode, hardwareProfileCode, release, kindText] = parts;
      if (
        DEVICE_CODE_PATTERN.test(deviceCode) &&
        PROFILE_PATTERN.test(hardwareProfileCode) &&
        isValidFirmwareRelease(release)
      ) {
        const kind =
          parts.length >= 5 && STAMP_KIND_PATTERN.test(kindText)
            ? (kindText as "update" | "usb")
            : null;
        stamps.push({ deviceCode, hardwareProfileCode, release, kind });
      }
    }
    index = text.indexOf(TARGET_STAMP_PREFIX, start);
  }

  return stamps;
}

/* ---------------- Tata letak flash di dalam image ---------------- */

// Firmware v2 (mulai 2.3.0) menaruh tanda ini di dalam programnya: teks tetap
// 20 byte, lalu alamat awal dan akhir penyimpanan alat (LittleFS) sebagai dua
// angka 32 bit little-endian yang diisi linker dari pilihan Flash Size.
// Program dengan tata letak lain mencari penyimpanan di alamat lain dan
// memformatnya, sehingga alat kehilangan Wi-Fi dan kuncinya. Lihat
// remote_maintenance.h di templat firmware v2.
const FLASH_LAYOUT_LABEL = Buffer.from("FTM-FLASH-LAYOUT|\0\0\0", "latin1");

// NodeMCU 1.0 dengan Flash Size "4MB (FS:2MB OTA:~1019KB)", pilihan bawaan.
export const STANDARD_FLASH_LAYOUT = "40400000-405fa000";

// Tanda sebagai byte, untuk membuat image contoh di tes.
export function buildFlashLayoutMark(layout: string): Buffer {
  const addresses = Buffer.alloc(8);
  const [start, end] = layout.split("-");
  addresses.writeUInt32LE(Number.parseInt(start, 16), 0);
  addresses.writeUInt32LE(Number.parseInt(end, 16), 4);
  return Buffer.concat([FLASH_LAYOUT_LABEL, addresses]);
}

// Semua tata letak yang tertulis di image. Image yang sah punya tepat satu.
export function findFlashLayouts(image: Buffer): string[] {
  const layouts: string[] = [];
  let index = image.indexOf(FLASH_LAYOUT_LABEL);

  while (index >= 0) {
    const addresses = index + FLASH_LAYOUT_LABEL.length;
    if (addresses + 8 <= image.length) {
      layouts.push(
        [image.readUInt32LE(addresses), image.readUInt32LE(addresses + 4)]
          .map((address) => address.toString(16).padStart(8, "0"))
          .join("-"),
      );
    }
    index = image.indexOf(FLASH_LAYOUT_LABEL, addresses);
  }

  return layouts;
}

/* ---------------- Label untuk halaman admin ---------------- */

const REASON_LABELS: Record<string, string> = {
  invalid: "setelan di luar batas alat",
  storage: "alat gagal menyimpan setelan",
  board: "program untuk hardware lain",
  target: "program bukan untuk alat ini",
  sha256: "isi unduhan tidak sama dengan program asli",
  signature: "tanda tangan program ditolak alat",
  size: "ukuran program tidak cocok",
  flash: "ruang flash alat tidak cukup",
  heap: "memori alat tidak cukup",
  download: "unduhan terputus berulang kali",
  restart: "alat menyala ulang saat mengunduh",
  write: "alat gagal menulis flash",
  begin: "alat tidak bisa memulai pemasangan",
  end: "pemasangan gagal di akhir",
  identity:
    "Wi-Fi dan kunci alat belum terbukti tersimpan di alat; pasang ulang sekali lewat kabel USB",
  layout:
    "Flash Size program tidak sama dengan yang terpasang di alat; pasang ulang sekali lewat kabel USB dengan Flash Size 4MB (FS:2MB OTA:~1019KB)",
  release_mismatch: "versi setelah dipasang bukan versi target",
  replaced: "diganti target baru",
  cancelled: "dibatalkan admin",
};

export function describeMaintenanceReason(code: string | null): string {
  if (!code) return "";
  return REASON_LABELS[code] ?? `alasan lain dari alat (${code})`;
}

export const CONFIG_STATUS_LABELS: Record<string, string> = {
  pending: "Menunggu alat",
  applied: "Terpasang (dilaporkan alat)",
  rejected: "Ditolak alat",
  replaced: "Diganti setelan baru",
};

export const UPDATE_STATUS_LABELS: Record<string, string> = {
  pending: "Menunggu alat",
  in_progress: "Sedang diunduh alat",
  success: "Berhasil (dilaporkan alat)",
  failed: "Gagal",
  cancelled: "Dibatalkan",
};

/* ---------------- Status untuk halaman admin ---------------- */

export type RemoteMaintenanceDeviceStatus = {
  requestId: string;
  deviceCode: string;
  expectedReportIntervalSec: number;
  reported: {
    release: string;
    hardwareProfileCode: string;
    remoteOtaEnabled: boolean;
    settings: RemoteSettings;
    changeThresholdLiter: number;
    lastCheckInAt: string;
  } | null;
  latestConfig: {
    id: string;
    status: string;
    settings: RemoteSettings;
    deviceReason: string | null;
    createdAt: string;
    deliveredAt: string | null;
    resolvedAt: string | null;
  } | null;
  latestUpdate: {
    id: string;
    status: string;
    fromRelease: string | null;
    targetRelease: string;
    sizeBytes: number;
    sha256: string;
    attemptCount: number;
    maxAttempts: number;
    lastError: string | null;
    createdAt: string;
    startedAt: string | null;
    lastProgressAt: string | null;
    finishedAt: string | null;
  } | null;
};

export type RemoteMaintenanceOverview = {
  remoteOtaServerReady: boolean;
  // "invalid" = FTM_FIRMWARE_SIGNING_PUBLIC_KEY diisi tetapi bukan kunci RSA PEM.
  remoteOtaKeyStatus: "ready" | "missing" | "invalid";
  devices: RemoteMaintenanceDeviceStatus[];
};

#pragma once

/*
  Pemeliharaan jarak jauh firmware v2: check-in ke server, setelan jarak jauh,
  dan aturan pembaruan program lewat internet.

  Alur singkat (penjelasan lengkap di docs/id/firmware-v2-maintenance.md):
  - Alat check-in ke server (POST /api/device-maintenance/check-in) di slot
    jaringan kosong pertama setelah kiriman BOOT, lalu tiap 60 menit. Isinya
    melapor versi program dan setelan yang SEDANG berjalan.
  - Jawaban server bisa berisi setelan baru. Alat memeriksa batasnya, menyimpan
    ke LittleFS, baru memakainya, lalu melapor di check-in berikutnya. Setelan
    yang tidak valid ditolak dan setelan lama tetap dipakai.
  - Jawaban server bisa berisi pembaruan program. Alat hanya mulai bila program
    itu untuk perangkat dan hardware ini, muat di flash, memori cukup, dan alat
    dikompilasi dengan public.key. Program diunduh per potongan, satu potongan
    per siklus ukur yang tidak mengirim bacaan, jadi pengukuran tiap 20 detik
    tetap berjalan. Program baru dipasang hanya bila semua byte diterima,
    SHA-256 cocok, cap target untuk alat ini ditemukan, dan tanda tangannya
    cocok (diperiksa Updater di core ESP8266).
  - Kiriman bacaan ke /api/ingest selalu didahulukan dan isinya tidak berubah.

  Berkas ini tidak memanggil fungsi Arduino, jadi bisa diuji di komputer.
  Batas setelan di sini HARUS sama dengan src/features/devices/domain/remote-maintenance.ts.
*/

#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "ftm_v2_config.h"
#include "network_schedule.h"
#include "report_policy.h"
#include "settings_store.h"
#include "storage_format.h"

// Versi program yang dilaporkan saat check-in. Naikkan setiap membuat program
// baru untuk pembaruan jarak jauh (server menolak versi yang sama dengan yang
// sedang berjalan). Label "v2" di halaman lokal tidak ikut berubah.
#ifndef SOLARTANK_FIRMWARE_RELEASE
  #define SOLARTANK_FIRMWARE_RELEASE "2.3.0"
#endif

// Jarak check-in rutin. 60 menit = 24 check-in per hari, kira-kira 3% dari
// 720 kiriman firmware v2 dalam keadaan stabil.
#ifndef SOLARTANK_CHECKIN_INTERVAL_MS
  #define SOLARTANK_CHECKIN_INTERVAL_MS 3600000UL
#endif

// 1 = boleh menerima pembaruan program dari server (tetap butuh public.key).
#ifndef SOLARTANK_REMOTE_OTA_ENABLED
  #define SOLARTANK_REMOTE_OTA_ENABLED 1
#endif

// Ukuran satu potongan unduhan. Potongan ditampung utuh di memori sebelum
// ditulis ke flash, supaya potongan yang terputus di tengah tidak pernah
// tertulis setengah. Server menawarkan ukuran yang sama (4 KB); alat memakai
// yang lebih kecil dari keduanya.
#ifndef SOLARTANK_UPDATE_CHUNK_BYTES
  #define SOLARTANK_UPDATE_CHUNK_BYTES 4096
#endif

static_assert(SOLARTANK_CHECKIN_INTERVAL_MS >= 900000UL && SOLARTANK_CHECKIN_INTERVAL_MS <= 86400000UL,
              "SOLARTANK_CHECKIN_INTERVAL_MS harus 15 menit sampai 24 jam.");
static_assert(SOLARTANK_REMOTE_OTA_ENABLED == 0 || SOLARTANK_REMOTE_OTA_ENABLED == 1,
              "SOLARTANK_REMOTE_OTA_ENABLED harus 0 atau 1.");
static_assert(SOLARTANK_UPDATE_CHUNK_BYTES >= 1024 && SOLARTANK_UPDATE_CHUNK_BYTES <= 16384,
              "SOLARTANK_UPDATE_CHUNK_BYTES harus 1024 sampai 16384.");
// Server boleh mengirim satu potongan dan kepala jawabannya dalam satu rekaman TLS.
static_assert(SOLARTANK_UPDATE_CHUNK_BYTES + 1024 <= SOLARTANK_TLS_FULL_RECEIVE_BUFFER,
              "SOLARTANK_UPDATE_CHUNK_BYTES + 1024 harus muat di SOLARTANK_TLS_FULL_RECEIVE_BUFFER.");

namespace ftm {

/* ---------------- Batas setelan (sama dengan server) ---------------- */

const uint32_t REMOTE_SAMPLE_MIN_SEC = 5;
const uint32_t REMOTE_SAMPLE_MAX_SEC = 300;
const uint32_t REMOTE_HEARTBEAT_MIN_SEC = 30;
const uint32_t REMOTE_HEARTBEAT_MAX_SEC = 600;
const uint16_t REMOTE_CHANGE_MIN_TENTHS = 10;   // 1,0 % kapasitas
const uint16_t REMOTE_CHANGE_MAX_TENTHS = 200;  // 20,0 % kapasitas

struct RemoteSettings {
  uint32_t sampleSec;
  uint32_t heartbeatSec;
  uint16_t changeTenths;  // persepuluhan persen kapasitas: 30 = 3,0 %
};

inline bool remoteSettingsValid(const RemoteSettings &s) {
  return s.sampleSec >= REMOTE_SAMPLE_MIN_SEC && s.sampleSec <= REMOTE_SAMPLE_MAX_SEC &&
         s.heartbeatSec >= REMOTE_HEARTBEAT_MIN_SEC && s.heartbeatSec <= REMOTE_HEARTBEAT_MAX_SEC &&
         s.heartbeatSec >= 2 * s.sampleSec && s.changeTenths >= REMOTE_CHANGE_MIN_TENTHS &&
         s.changeTenths <= REMOTE_CHANGE_MAX_TENTHS;
}

// "3", "3.0", "3,5" -> 30, 30, 35. Lebih dari satu angka desimal ditolak.
inline bool parsePercentTenths(const char *text, uint16_t &out) {
  if (text == nullptr || *text == '\0') return false;
  uint32_t whole = 0;
  const char *p = text;
  int digits = 0;
  while (*p >= '0' && *p <= '9') {
    whole = whole * 10 + (uint32_t)(*p - '0');
    if (++digits > 3) return false;
    p++;
  }
  if (digits == 0) return false;
  uint32_t tenth = 0;
  if (*p == '.' || *p == ',') {
    p++;
    if (*p < '0' || *p > '9') return false;
    tenth = (uint32_t)(*p - '0');
    p++;
  }
  if (*p != '\0') return false;
  out = (uint16_t)(whole * 10 + tenth);
  return true;
}

inline void formatPercentTenths(uint16_t tenths, char *out, size_t outSize) {
  snprintf(out, outSize, "%u.%u", (unsigned)(tenths / 10), (unsigned)(tenths % 10));
}

/* ---------------- Alamat server ---------------- */

// Dari alamat ingest (selalu berakhir /api/ingest, lihat buildIngestUrl) ke
// alamat lain di server yang sama, misalnya /api/device-maintenance/check-in.
inline bool buildMaintenanceUrl(const char *ingestUrl, const char *path, char *out, size_t outSize) {
  const char *suffix = "/api/ingest";
  size_t length = strlen(ingestUrl);
  size_t suffixLength = strlen(suffix);
  if (length < suffixLength || strcmp(ingestUrl + length - suffixLength, suffix) != 0) return false;
  size_t baseLength = length - suffixLength;
  if (baseLength + strlen(path) + 1 > outSize) return false;
  memcpy(out, ingestUrl, baseLength);
  strcpy(out + baseLength, path);
  return true;
}

/* ---------------- Jadwal check-in ---------------- */

// Jeda setelah check-in gagal: 5, 10, 20, 40 menit, lalu paling jauh sama
// dengan jarak check-in rutin.
const uint32_t CHECKIN_RETRY_BASE_MS = 300000UL;

struct CheckInSchedule {
  uint32_t nextDueMs;
  uint32_t intervalMs;
  uint8_t failures;
  bool soon;  // ada hasil yang harus segera dilaporkan
};

inline void resetCheckInSchedule(CheckInSchedule &s, uint32_t nowMs, uint32_t intervalMs) {
  s.nextDueMs = nowMs;  // check-in pertama di slot kosong pertama setelah menyala
  s.intervalMs = intervalMs;
  s.failures = 0;
  s.soon = true;
}

inline bool checkInDue(const CheckInSchedule &s, uint32_t nowMs) {
  return timeReached(nowMs, s.nextDueMs);
}

inline uint32_t checkInRetryDelayMs(uint8_t failures, uint32_t intervalMs) {
  uint32_t delay = CHECKIN_RETRY_BASE_MS;
  for (uint8_t i = 1; i < failures && delay < intervalMs; i++) delay *= 2;
  return delay > intervalMs ? intervalMs : delay;
}

// Dipanggil setelah satu percobaan check-in (yang memakai jaringan).
inline void recordCheckIn(CheckInSchedule &s, uint32_t nowMs, bool ok) {
  if (ok) {
    s.failures = 0;
    s.soon = false;
    s.nextDueMs = nowMs + s.intervalMs;
    return;
  }
  if (s.failures < 255) s.failures++;
  s.nextDueMs = nowMs + checkInRetryDelayMs(s.failures, s.intervalMs);
}

// Ada hasil baru (setelan dipasang/ditolak, pembaruan gagal): laporkan di slot
// kosong berikutnya, kecuali sedang menunggu jeda setelah check-in gagal.
inline void requestCheckInSoon(CheckInSchedule &s, uint32_t nowMs) {
  s.soon = true;
  if (s.failures == 0) s.nextDueMs = nowMs;
}

// Jarak check-in yang diminta server dipakai hanya bila masuk batas alat.
inline void applyServerCheckInInterval(CheckInSchedule &s, uint32_t seconds) {
  if (seconds >= 900UL && seconds <= 86400UL) s.intervalMs = seconds * 1000UL;
}

/* ---------------- Tata letak flash ---------------- */

/*
  Pilihan "Flash Size" di Arduino IDE menentukan di alamat mana penyimpanan
  alat (LittleFS: Wi-Fi, kunci, setelan) dimulai. Program baru yang dibuat
  dengan Flash Size lain mencari penyimpanan di alamat lain, menemukannya
  kosong, lalu memformatnya: alat kehilangan Wi-Fi dan kuncinya.

  Karena itu setiap program membawa tanda tata letak di dalamnya: teks tetap
  lalu dua alamat (awal dan akhir penyimpanan) yang ditulis linker. Alamat itu
  bukan ketikan orang, jadi tidak bisa salah tulis. Alat hanya memasang program
  yang tandanya sama dengan miliknya sendiri. Server dan skrip pembuat image
  membaca tanda yang sama (src/features/devices/domain/remote-maintenance.ts,
  scripts/firmware-update-image.mjs).
*/
#define FTM_FLASH_LAYOUT_LABEL "FTM-FLASH-LAYOUT|"
const size_t FLASH_LAYOUT_LABEL_BYTES = 20;  // teks + pengisi nol, supaya alamatnya rata 4 byte
const size_t FLASH_LAYOUT_MARK_BYTES = FLASH_LAYOUT_LABEL_BYTES + 8;
const size_t FLASH_LAYOUT_TEXT_MAX = 18;     // "40400000-405fa000" + nol

struct FlashLayout {
  uint32_t storageStart;
  uint32_t storageEnd;
};

// NodeMCU 1.0 dengan Flash Size "4MB (FS:2MB OTA:~1019KB)", pilihan bawaan
// Arduino IDE. Server hanya mendaftarkan image pembaruan dengan tata letak ini.
const FlashLayout STANDARD_FLASH_LAYOUT = {0x40400000UL, 0x405FA000UL};

inline bool sameFlashLayout(const FlashLayout &a, const FlashLayout &b) {
  return a.storageStart == b.storageStart && a.storageEnd == b.storageEnd;
}

inline void formatFlashLayout(const FlashLayout &layout, char *out, size_t outSize) {
  snprintf(out, outSize, "%08lx-%08lx", (unsigned long)layout.storageStart, (unsigned long)layout.storageEnd);
}

inline bool parseFlashLayout(const char *text, FlashLayout &out) {
  if (strlen(text) != FLASH_LAYOUT_TEXT_MAX - 1 || text[8] != '-') return false;
  uint32_t parts[2] = {0, 0};
  for (int part = 0; part < 2; part++) {
    for (int i = 0; i < 8; i++) {
      char c = text[part * 9 + i];
      uint32_t digit;
      if (c >= '0' && c <= '9') digit = (uint32_t)(c - '0');
      else if (c >= 'a' && c <= 'f') digit = (uint32_t)(c - 'a' + 10);
      else return false;
      parts[part] = (parts[part] << 4) | digit;
    }
  }
  out.storageStart = parts[0];
  out.storageEnd = parts[1];
  return true;
}

/* ---------------- Jawaban check-in ---------------- */

const size_t MAINT_ID_MAX = 65;       // id dari server, maksimal 64 karakter
const size_t MAINT_RELEASE_MAX = 17;  // misalnya 2.1.0
const size_t MAINT_CODE_MAX = 81;     // kode perangkat atau profil hardware
const size_t MAINT_SHA256_HEX = 64;

struct CheckInReply {
  uint32_t checkInSec;
  bool hasConfig;
  char configId[MAINT_ID_MAX];
  RemoteSettings config;
  bool hasUpdate;
  char updateId[MAINT_ID_MAX];
  char updateRelease[MAINT_RELEASE_MAX];
  uint32_t updateSize;
  char updateSha256[MAINT_SHA256_HEX + 1];
  char updateProfile[MAINT_CODE_MAX];
  char updateDevice[MAINT_CODE_MAX];
  uint32_t updateChunk;
  char updateLayout[FLASH_LAYOUT_TEXT_MAX];  // "" bila server belum mengirimnya
};

inline bool maintIdValid(const char *value) {
  size_t length = strlen(value);
  if (length < 8 || length >= MAINT_ID_MAX) return false;
  for (size_t i = 0; i < length; i++) {
    char c = value[i];
    bool ok = (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '_' ||
              c == '-';
    if (!ok) return false;
  }
  return true;
}

inline bool releaseValid(const char *value) {
  // angka.angka.angka, masing-masing 1-3 digit
  int parts = 0, digits = 0;
  for (const char *p = value;; p++) {
    if (*p >= '0' && *p <= '9') {
      if (++digits > 3) return false;
    } else if (*p == '.' || *p == '\0') {
      if (digits == 0) return false;
      parts++;
      digits = 0;
      if (*p == '\0') break;
    } else {
      return false;
    }
  }
  return parts == 3 && strlen(value) < MAINT_RELEASE_MAX;
}

inline bool codeValid(const char *value) {
  size_t length = strlen(value);
  if (length == 0 || length >= MAINT_CODE_MAX) return false;
  for (size_t i = 0; i < length; i++) {
    char c = value[i];
    bool ok = (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '_' ||
              c == '-' || c == '.';
    if (!ok) return false;
  }
  return true;
}

inline bool sha256HexValid(const char *value) {
  if (strlen(value) != MAINT_SHA256_HEX) return false;
  for (size_t i = 0; i < MAINT_SHA256_HEX; i++) {
    char c = value[i];
    if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'))) return false;
  }
  return true;
}

inline bool copyValue(char *out, size_t outSize, const char *value) {
  if (strlen(value) >= outSize) return false;
  strcpy(out, value);
  return true;
}

// Membaca jawaban server. Jawaban yang rusak (baris tanpa "=", angka rusak,
// bagian setelan atau pembaruan yang tidak lengkap) ditolak SELURUHNYA: tidak
// ada setelan atau pembaruan setengah yang dipakai.
inline bool parseCheckInReply(const char *text, CheckInReply &out) {
  CheckInReply reply;
  memset(&reply, 0, sizeof(reply));
  bool marker = false;
  uint8_t configFields = 0, updateFields = 0;
  bool configIdSeen = false, updateIdSeen = false;
  uint32_t seenKeys = 0;  // kunci yang dikenal tidak boleh dobel (sama dengan server)

  const char *line = text;
  while (*line) {
    const char *lineEnd = strchr(line, '\n');
    size_t lineLength = lineEnd ? (size_t)(lineEnd - line) : strlen(line);
    char buffer[128];
    if (lineLength >= sizeof(buffer)) return false;
    memcpy(buffer, line, lineLength);
    buffer[lineLength] = '\0';
    if (lineLength > 0 && buffer[lineLength - 1] == '\r') buffer[lineLength - 1] = '\0';

    if (buffer[0] != '\0') {
      char *equals = strchr(buffer, '=');
      if (equals == nullptr) return false;
      *equals = '\0';
      const char *key = buffer;
      const char *value = equals + 1;
      uint32_t number = 0;
      static const char *const KNOWN_KEYS[] = {
        "ftm_check_in", "check_in_sec", "config_id", "sample_sec", "heartbeat_sec", "change_percent",
        "update_id", "update_release", "update_size", "update_sha256", "update_profile", "update_device",
        "update_chunk", "update_layout"};
      for (uint32_t k = 0; k < sizeof(KNOWN_KEYS) / sizeof(KNOWN_KEYS[0]); k++) {
        if (strcmp(key, KNOWN_KEYS[k]) != 0) continue;
        if (seenKeys & (1UL << k)) return false;
        seenKeys |= 1UL << k;
      }

      if (strcmp(key, "ftm_check_in") == 0) {
        marker = strcmp(value, "1") == 0;
      } else if (strcmp(key, "check_in_sec") == 0) {
        if (!parseUnsigned(value, reply.checkInSec)) return false;
      } else if (strcmp(key, "config_id") == 0) {
        if (!maintIdValid(value) || !copyValue(reply.configId, sizeof(reply.configId), value)) return false;
        configIdSeen = true;
      } else if (strcmp(key, "sample_sec") == 0) {
        if (!parseUnsigned(value, reply.config.sampleSec)) return false;
        configFields |= 1;
      } else if (strcmp(key, "heartbeat_sec") == 0) {
        if (!parseUnsigned(value, reply.config.heartbeatSec)) return false;
        configFields |= 2;
      } else if (strcmp(key, "change_percent") == 0) {
        if (!parsePercentTenths(value, reply.config.changeTenths)) return false;
        configFields |= 4;
      } else if (strcmp(key, "update_id") == 0) {
        if (!maintIdValid(value) || !copyValue(reply.updateId, sizeof(reply.updateId), value)) return false;
        updateIdSeen = true;
      } else if (strcmp(key, "update_release") == 0) {
        if (!releaseValid(value) || !copyValue(reply.updateRelease, sizeof(reply.updateRelease), value))
          return false;
        updateFields |= 1;
      } else if (strcmp(key, "update_size") == 0) {
        if (!parseUnsigned(value, number) || number == 0) return false;
        reply.updateSize = number;
        updateFields |= 2;
      } else if (strcmp(key, "update_sha256") == 0) {
        if (!sha256HexValid(value) || !copyValue(reply.updateSha256, sizeof(reply.updateSha256), value))
          return false;
        updateFields |= 4;
      } else if (strcmp(key, "update_profile") == 0) {
        if (!codeValid(value) || !copyValue(reply.updateProfile, sizeof(reply.updateProfile), value))
          return false;
        updateFields |= 8;
      } else if (strcmp(key, "update_device") == 0) {
        if (!codeValid(value) || !copyValue(reply.updateDevice, sizeof(reply.updateDevice), value))
          return false;
        updateFields |= 16;
      } else if (strcmp(key, "update_chunk") == 0) {
        if (!parseUnsigned(value, number) || number == 0) return false;
        reply.updateChunk = number;
        updateFields |= 32;
      } else if (strcmp(key, "update_layout") == 0) {
        // Boleh tidak ada (server lama); bila ada harus sah.
        FlashLayout layout = {0, 0};
        if (!parseFlashLayout(value, layout) ||
            !copyValue(reply.updateLayout, sizeof(reply.updateLayout), value))
          return false;
      }
      // Kunci lain diabaikan supaya server yang lebih baru tetap bisa menjawab.
    }

    if (!lineEnd) break;
    line = lineEnd + 1;
  }

  if (!marker) return false;
  if (configIdSeen != (configFields != 0) || (configIdSeen && configFields != 7)) return false;
  if (updateIdSeen != (updateFields != 0) || (updateIdSeen && updateFields != 63)) return false;
  reply.hasConfig = configIdSeen;
  reply.hasUpdate = updateIdSeen;
  out = reply;
  return true;
}

/* ---------------- Menerapkan setelan dari server ---------------- */

enum RemoteConfigPlan : uint8_t {
  REMOTE_CONFIG_NONE = 0,     // tidak ada setelan, atau setelan ini sudah dipasang
  REMOTE_CONFIG_INVALID = 1,  // di luar batas: tolak, setelan lama tetap
  REMOTE_CONFIG_APPLY = 2,    // next berisi setelan baru; simpan dulu, baru pakai
};

// Hanya tiga setelan yang bisa diubah dari jauh. Alamat server, Wi-Fi, ID, dan
// kunci perangkat TIDAK pernah disentuh di sini. Ambang liter tetap (perintah
// serial CHANGE) dikembalikan ke 0 supaya aturan persen + minimum 1,5 cm
// berlaku. Pemanggil menyimpan next ke LittleFS lebih dulu; next baru dipakai
// bila penyimpanan berhasil.
inline RemoteConfigPlan planRemoteConfig(const DeviceSettings &current, const CheckInReply &reply,
                                         DeviceSettings &next) {
  if (!reply.hasConfig || strcmp(reply.configId, current.appliedConfigId) == 0) return REMOTE_CONFIG_NONE;
  if (!remoteSettingsValid(reply.config)) return REMOTE_CONFIG_INVALID;
  next = current;
  next.sampleIntervalMs = reply.config.sampleSec * 1000UL;
  next.heartbeatIntervalMs = reply.config.heartbeatSec * 1000UL;
  next.changePercentTenths = reply.config.changeTenths;
  next.changeThresholdLiter = 0.0f;
  strcpy(next.appliedConfigId, reply.configId);
  return settingsAreValid(next) ? REMOTE_CONFIG_APPLY : REMOTE_CONFIG_INVALID;
}

/* ---------------- Alasan pembaruan ditolak ---------------- */

// Server versi lama menolak SELURUH laporan check-in bila kode alasannya tidak
// ia kenal, dan catatan gagal tetap tersimpan di alat, jadi check-in akan gagal
// terus. Karena itu alasan yang lebih baru dikirim sebagai kode lama yang
// paling dekat (update_reason) ditambah baris update_detail. Server lama
// mengabaikan baris yang tidak ia kenal.
const char REASON_IDENTITY[] = "identity";  // Wi-Fi atau kunci belum terbukti tersimpan
const char REASON_LAYOUT[] = "layout";      // program dibuat dengan Flash Size lain

inline const char *reasonForOldServers(const char *reason) {
  if (strcmp(reason, REASON_IDENTITY) == 0) return "storage";
  if (strcmp(reason, REASON_LAYOUT) == 0) return "flash";
  return reason;
}

/* ---------------- Laporan check-in ---------------- */

struct CheckInReportInputs {
  const char *release;
  const char *profile;
  bool remoteOta;
  uint32_t sampleSec;
  uint32_t heartbeatSec;
  uint16_t changeTenths;
  float changeLiter;            // 0 = otomatis (aturan persen + minimum 1,5 cm)
  const char *appliedConfigId;  // "" bila belum ada setelan jarak jauh
  const char *rejectedConfigId; // "" bila tidak ada
  const char *rejectedReason;
  const char *installedUpdateId;
  const char *failedUpdateId;
  const char *failedReason;
};

inline bool appendLine(char *out, size_t outSize, size_t &used, const char *key, const char *value) {
  int written = snprintf(out + used, outSize - used, "%s=%s\n", key, value);
  if (written < 0 || (size_t)written >= outSize - used) return false;
  used += (size_t)written;
  return true;
}

inline bool formatCheckInReport(const CheckInReportInputs &in, char *out, size_t outSize) {
  size_t used = 0;
  char number[24];
  out[0] = '\0';
  if (!appendLine(out, outSize, used, "release", in.release)) return false;
  if (!appendLine(out, outSize, used, "profile", in.profile)) return false;
  if (!appendLine(out, outSize, used, "remote_ota", in.remoteOta ? "1" : "0")) return false;
  snprintf(number, sizeof(number), "%lu", (unsigned long)in.sampleSec);
  if (!appendLine(out, outSize, used, "sample_sec", number)) return false;
  snprintf(number, sizeof(number), "%lu", (unsigned long)in.heartbeatSec);
  if (!appendLine(out, outSize, used, "heartbeat_sec", number)) return false;
  formatPercentTenths(in.changeTenths, number, sizeof(number));
  if (!appendLine(out, outSize, used, "change_percent", number)) return false;
  snprintf(number, sizeof(number), "%.2f", (double)in.changeLiter);
  if (!appendLine(out, outSize, used, "change_liter", number)) return false;
  if (in.appliedConfigId[0] && !appendLine(out, outSize, used, "config_id", in.appliedConfigId)) return false;
  if (in.rejectedConfigId[0]) {
    if (!appendLine(out, outSize, used, "config_rejected", in.rejectedConfigId)) return false;
    if (!appendLine(out, outSize, used, "config_reason", in.rejectedReason)) return false;
  }
  if (in.installedUpdateId[0] && !appendLine(out, outSize, used, "update_installed", in.installedUpdateId))
    return false;
  if (in.failedUpdateId[0]) {
    if (!appendLine(out, outSize, used, "update_failed", in.failedUpdateId)) return false;
    const char *known = reasonForOldServers(in.failedReason);
    if (!appendLine(out, outSize, used, "update_reason", known)) return false;
    if (strcmp(known, in.failedReason) != 0 &&
        !appendLine(out, outSize, used, "update_detail", in.failedReason))
      return false;
  }
  return true;
}

/* ---------------- Cap target ---------------- */

// Sama dengan buildTargetStamp() di server:
//   FTM-TARGET|<kode perangkat>|<kode profil hardware>|<versi>|<jenis>|
// Jenis "update" = image pembaruan tanpa identitas (SOLARTANK_UPDATE_IMAGE 1);
// "usb" = program biasa untuk dipasang lewat kabel. Alat hanya memasang
// pembaruan dengan cap jenis "update" untuk dirinya sendiri.
const char STAMP_KIND_UPDATE[] = "update";

inline bool buildTargetStamp(const char *deviceCode, const char *profile, const char *release, const char *kind,
                             char *out, size_t outSize) {
  int written = snprintf(out, outSize, "FTM-TARGET|%s|%s|%s|%s|", deviceCode, profile, release, kind);
  return written > 0 && (size_t)written < outSize;
}

// Mencari satu deret byte di aliran yang datang per potongan (algoritma KMP),
// tanpa menyimpan seluruh program di memori.
const size_t STAMP_MAX_LENGTH = 200;

template <size_t MaxLength>
struct StreamMatcher {
  char pattern[MaxLength];
  uint8_t fail[MaxLength];
  size_t length;
  size_t matched;
  bool found;
};

typedef StreamMatcher<STAMP_MAX_LENGTH> StampMatcher;                  // teks cap target
typedef StreamMatcher<FLASH_LAYOUT_MARK_BYTES> FlashLayoutMatcher;     // tanda tata letak flash

template <size_t MaxLength>
inline bool startStreamMatcher(StreamMatcher<MaxLength> &m, const char *pattern, size_t length) {
  static_assert(MaxLength <= 255, "Pola lebih panjang dari yang bisa dihitung uint8_t.");
  if (length == 0 || length > MaxLength) return false;
  m.length = length;
  memcpy(m.pattern, pattern, length);
  m.fail[0] = 0;
  size_t k = 0;
  for (size_t i = 1; i < m.length; i++) {
    while (k > 0 && m.pattern[i] != m.pattern[k]) k = m.fail[k - 1];
    if (m.pattern[i] == m.pattern[k]) k++;
    m.fail[i] = (uint8_t)k;
  }
  m.matched = 0;
  m.found = false;
  return true;
}

inline bool startStampMatcher(StampMatcher &m, const char *stamp) {
  return startStreamMatcher(m, stamp, strlen(stamp));
}

template <size_t MaxLength>
inline void feedStreamMatcher(StreamMatcher<MaxLength> &m, const uint8_t *data, size_t size) {
  for (size_t i = 0; i < size && !m.found; i++) {
    char c = (char)data[i];
    while (m.matched > 0 && c != m.pattern[m.matched]) m.matched = m.fail[m.matched - 1];
    if (c == m.pattern[m.matched]) m.matched++;
    if (m.matched == m.length) m.found = true;
  }
}

/* ---------------- Giliran check-in (R-01) ---------------- */

// Check-in yang terlambat sejauh ini boleh mengambil siklus yang alasannya
// hanya tanda hidup atau mode cepat. Kiriman itu digeser satu siklus (dicatat
// sebagai belum terkirim, jadi dicoba lagi di siklus berikutnya). BOOT dan
// CHANGE tidak pernah didahului.
const uint32_t CHECKIN_TAKEOVER_AFTER_MS = 600000UL;  // 10 menit

inline bool checkInTakesCycle(ReportReason reason, const CheckInSchedule &schedule, uint32_t nowMs,
                              bool downloadActive) {
  if (downloadActive) return false;
  if (reason != REPORT_HEARTBEAT && reason != REPORT_FAST) return false;
  if (!checkInDue(schedule, nowMs)) return false;
  return (uint32_t)(nowMs - schedule.nextDueMs) >= CHECKIN_TAKEOVER_AFTER_MS;
}

/* ---------------- Memori untuk pembaruan ---------------- */

// Buffer Updater satu sektor flash, dipesan core saat pembaruan dimulai dan
// dipegang sampai selesai.
const uint32_t UPDATER_BUFFER_BYTES = 4096;

struct UpdateMemoryNeed {
  uint32_t freeHeap;      // memori bebas sebelum pembaruan dimulai
  uint32_t largestBlock;  // blok utuh terbesar
};

// Yang harus muat bersamaan: satu koneksi TLS, satu potongan, buffer Updater,
// dan cadangan. plan HARUS dari planTlsBuffersFor(), yaitu buffer yang memang
// akan dipakai koneksinya.
inline UpdateMemoryNeed updateMemoryNeed(bool usesTls, const TlsBufferPlan &plan, uint32_t chunkBytes,
                                         uint32_t reserveBytes) {
  const uint32_t receiveBlock = usesTls ? (uint32_t)plan.receiveBytes + TLS_RECEIVE_OVERHEAD_BYTES : 0;
  UpdateMemoryNeed need;
  need.freeHeap = (usesTls ? tlsHeapNeeded(plan) : 0) + chunkBytes + UPDATER_BUFFER_BYTES + reserveBytes;
  need.largestBlock = chunkBytes > receiveBlock ? chunkBytes : receiveBlock;
  return need;
}

/* ---------------- Keputusan mulai pembaruan ---------------- */

enum UpdateRefusal : uint8_t {
  UPDATE_START_OK = 0,
  UPDATE_REFUSE_SIGNING = 1,  // alat tanpa public.key atau pembaruan jarak jauh dimatikan
  UPDATE_REFUSE_TARGET = 2,   // untuk perangkat lain
  UPDATE_REFUSE_BOARD = 3,    // untuk profil hardware lain
  UPDATE_REFUSE_FLASH = 4,    // ruang flash tidak cukup
  UPDATE_REFUSE_HEAP = 5,     // memori tidak cukup
  UPDATE_REFUSE_NETWORK = 6,  // kiriman terakhir gagal: tunggu jaringan stabil
  UPDATE_REFUSE_LAYOUT = 7,   // program dibuat dengan Flash Size lain
  UPDATE_REFUSE_IDENTITY = 8,  // Wi-Fi atau kunci belum terbukti tersimpan di alat
};

struct UpdateEnvironment {
  bool signingReady;
  const char *deviceCode;
  const char *profile;
  FlashLayout layout;     // tata letak program yang sedang berjalan
  bool identityVerified;  // identitas dibaca ulang dari penyimpanan dan sama dengan yang dipakai
  uint32_t freeSketchSpace;
  uint32_t freeHeap;
  uint32_t maxFreeBlock;
  uint32_t heapNeeded;   // updateMemoryNeed().freeHeap
  uint32_t blockNeeded;  // updateMemoryNeed().largestBlock
  uint8_t reportFailures;
};

inline UpdateRefusal decideUpdateStart(const CheckInReply &offer, const UpdateEnvironment &env) {
  if (!env.signingReady) return UPDATE_REFUSE_SIGNING;
  if (strcmp(offer.updateDevice, env.deviceCode) != 0) return UPDATE_REFUSE_TARGET;
  if (strcmp(offer.updateProfile, env.profile) != 0) return UPDATE_REFUSE_BOARD;
  // Tawaran tanpa tata letak (server lama) tetap diperiksa di akhir unduhan.
  FlashLayout offered = {0, 0};
  if (offer.updateLayout[0] != '\0' &&
      (!parseFlashLayout(offer.updateLayout, offered) || !sameFlashLayout(offered, env.layout)))
    return UPDATE_REFUSE_LAYOUT;
  // Image pembaruan tidak membawa Wi-Fi dan kunci. Tanpa salinan yang terbukti
  // terbaca di penyimpanan, alat tidak akan bisa tersambung lagi sesudahnya.
  if (!env.identityVerified) return UPDATE_REFUSE_IDENTITY;
  if (offer.updateSize > env.freeSketchSpace) return UPDATE_REFUSE_FLASH;
  if (env.freeHeap < env.heapNeeded || env.maxFreeBlock < env.blockNeeded) return UPDATE_REFUSE_HEAP;
  if (env.reportFailures > 0) return UPDATE_REFUSE_NETWORK;
  return UPDATE_START_OK;
}

// Kode alasan yang dikenal server (DEVICE_REASON_CODES). UPDATE_REFUSE_NETWORK
// tidak dilaporkan: alat menunggu check-in berikutnya tanpa memakai percobaan.
inline const char *updateRefusalCode(UpdateRefusal refusal) {
  switch (refusal) {
    case UPDATE_REFUSE_SIGNING: return "signature";
    case UPDATE_REFUSE_TARGET: return "target";
    case UPDATE_REFUSE_BOARD: return "board";
    case UPDATE_REFUSE_FLASH: return "flash";
    case UPDATE_REFUSE_HEAP: return "heap";
    case UPDATE_REFUSE_LAYOUT: return REASON_LAYOUT;
    case UPDATE_REFUSE_IDENTITY: return REASON_IDENTITY;
    default: return "";
  }
}

/* ---------------- Sesi unduhan ---------------- */

// Potongan yang gagal (jaringan, jawaban rusak) dicoba lagi di siklus kosong
// berikutnya; setelah sekian kali gagal berturut-turut unduhan dibatalkan dengan
// aman dan dilaporkan, lalu server menentukan kapan boleh dicoba lagi.
const uint8_t UPDATE_MAX_CHUNK_FAILURES = 5;

struct DownloadSession {
  bool active;
  char updateId[MAINT_ID_MAX];
  uint32_t size;
  uint32_t offset;
  uint32_t chunk;
  uint8_t chunkFailures;
};

inline void startDownloadSession(DownloadSession &d, const CheckInReply &offer, uint32_t maxChunk) {
  d.active = true;
  strncpy(d.updateId, offer.updateId, sizeof(d.updateId) - 1);
  d.updateId[sizeof(d.updateId) - 1] = '\0';
  d.size = offer.updateSize;
  d.offset = 0;
  d.chunk = offer.updateChunk < maxChunk ? offer.updateChunk : maxChunk;
  d.chunkFailures = 0;
}

inline uint32_t nextChunkLength(const DownloadSession &d) {
  uint32_t left = d.size - d.offset;
  return left < d.chunk ? left : d.chunk;
}

inline bool downloadComplete(const DownloadSession &d) { return d.active && d.offset == d.size; }

// true = potongan ini berisi byte terakhir program. SHA-256, cap target, tata
// letak flash, dan identitas tersimpan HARUS diperiksa sebelum potongan ini ditulis ke Updater: Updater yang belum
// menerima semua byte selalu dibuang oleh Update.end(false), tetapi Updater
// yang sudah lengkap dipasang oleh Update.end() bila tanda tangannya sah
// (Updater.cpp core 3.1.2), walau program itu bukan untuk alat ini.
inline bool isFinalChunk(const DownloadSession &d, uint32_t length) {
  return d.active && d.offset + length == d.size;
}

// Kode alasan bila pemeriksaan akhir gagal, atau nullptr bila lolos.
inline const char *finalCheckFailure(const char *computedSha256Hex, const char *expectedSha256Hex,
                                     bool stampFound, bool layoutFound, bool identityVerified) {
  if (strcmp(computedSha256Hex, expectedSha256Hex) != 0) return "sha256";
  if (!stampFound) return "target";
  if (!layoutFound) return REASON_LAYOUT;
  if (!identityVerified) return REASON_IDENTITY;
  return nullptr;
}

// true = potongan diterima utuh dan boleh ditulis.
inline void recordChunkOk(DownloadSession &d, uint32_t length) {
  d.offset += length;
  d.chunkFailures = 0;
}

// true = sudah terlalu sering gagal: batalkan unduhan.
inline bool recordChunkFailure(DownloadSession &d) {
  if (d.chunkFailures < 255) d.chunkFailures++;
  return d.chunkFailures >= UPDATE_MAX_CHUNK_FAILURES;
}

/* ---------------- Catatan pembaruan di LittleFS ---------------- */

// Berkas kecil /ftm-update.txt menyimpan hasil pembaruan yang belum dilaporkan,
// supaya tetap ada setelah restart atau listrik padam:
//   update_id=<id>
//   state=downloading | installed | failed
//   reason=<kode>   (hanya untuk failed)
// "downloading" yang ditemukan saat menyala berarti unduhan terputus (alasan
// "restart"). Berkas dihapus setelah check-in yang melaporkannya berhasil.
enum UpdateNoteState : uint8_t { NOTE_NONE = 0, NOTE_DOWNLOADING, NOTE_INSTALLED, NOTE_FAILED };

struct UpdateNote {
  UpdateNoteState state;
  char updateId[MAINT_ID_MAX];
  char reason[16];
};

inline bool formatUpdateNote(const UpdateNote &n, char *out, size_t outSize) {
  const char *state = n.state == NOTE_DOWNLOADING ? "downloading"
                      : n.state == NOTE_INSTALLED ? "installed"
                      : n.state == NOTE_FAILED    ? "failed"
                                                  : "";
  int written = n.state == NOTE_FAILED
                  ? snprintf(out, outSize, "update_id=%s\nstate=%s\nreason=%s\n", n.updateId, state, n.reason)
                  : snprintf(out, outSize, "update_id=%s\nstate=%s\n", n.updateId, state);
  return state[0] != '\0' && written > 0 && (size_t)written < outSize;
}

// Catatan yang rusak dianggap tidak ada (NOTE_NONE).
// Berkas /ftm-update.txt: v=2, isi catatan, crc (storage_format.h).
inline bool formatUpdateNoteFile(const UpdateNote &n, char *out, size_t outSize) {
  if (outSize <= STORAGE_VERSION_LENGTH) return false;
  strcpy(out, STORAGE_VERSION_LINE);
  return formatUpdateNote(n, out + STORAGE_VERSION_LENGTH, outSize - STORAGE_VERSION_LENGTH) &&
         appendStoredChecksum(out, outSize);
}

inline UpdateNote parseUpdateNote(const char *text);

// Catatan rusak (checksum salah, terpotong) dianggap tidak ada. Catatan lama
// tanpa v=2 tetap dibaca.
inline UpdateNote parseUpdateNoteFile(char *text) {
  const char *body = "";
  StoredTextStatus status = openStoredText(text, &body);
  if (status != STORED_OK && status != STORED_LEGACY) {
    UpdateNote none;
    memset(&none, 0, sizeof(none));
    return none;
  }
  return parseUpdateNote(body);
}

inline UpdateNote parseUpdateNote(const char *text) {
  UpdateNote note;
  memset(&note, 0, sizeof(note));
  char id[MAINT_ID_MAX] = "", state[16] = "", reason[16] = "";
  const char *line = text;
  while (*line) {
    const char *lineEnd = strchr(line, '\n');
    size_t lineLength = lineEnd ? (size_t)(lineEnd - line) : strlen(line);
    char buffer[96];
    if (lineLength >= sizeof(buffer)) return note;
    memcpy(buffer, line, lineLength);
    buffer[lineLength] = '\0';
    char *equals = strchr(buffer, '=');
    if (equals != nullptr) {
      *equals = '\0';
      const char *value = equals + 1;
      if (strcmp(buffer, "update_id") == 0 && strlen(value) < sizeof(id)) strcpy(id, value);
      if (strcmp(buffer, "state") == 0 && strlen(value) < sizeof(state)) strcpy(state, value);
      if (strcmp(buffer, "reason") == 0 && strlen(value) < sizeof(reason)) strcpy(reason, value);
    }
    if (!lineEnd) break;
    line = lineEnd + 1;
  }
  if (!maintIdValid(id)) return note;
  if (strcmp(state, "downloading") == 0) {
    note.state = NOTE_DOWNLOADING;
  } else if (strcmp(state, "installed") == 0) {
    note.state = NOTE_INSTALLED;
  } else if (strcmp(state, "failed") == 0 && reason[0] != '\0') {
    note.state = NOTE_FAILED;
    strcpy(note.reason, reason);
  } else {
    return note;
  }
  strcpy(note.updateId, id);
  return note;
}

}  // namespace ftm

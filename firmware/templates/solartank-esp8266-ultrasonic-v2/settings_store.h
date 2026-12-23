#pragma once

/*
  Pengaturan yang bisa diubah lewat kabel serial dan disimpan di LittleFS
  (penyimpanan berkas kecil di dalam ESP8266), sehingga tetap ada setelah
  listrik padam.

  Yang disimpan: alamat server, interval ukur, interval tanda hidup, ambang
  perubahan (liter tetap, atau persen kapasitas), dan id setelan jarak jauh
  terakhir yang dipasang (remote_maintenance.h). Nama Wi-Fi, kata sandi Wi-Fi,
  ID perangkat, dan kunci perangkat TIDAK disimpan di sini (tetap dari
  kompilasi, perintah serialnya hanya berlaku sampai alat restart, sama
  seperti v1). Setelan jarak jauh tidak pernah mengubah alamat server.

  Format berkas: teks biasa, satu pengaturan per baris, misalnya
    api_url=https://server.example.test/api/ingest
    sample_ms=20000
    heartbeat_ms=120000
    change_liter=0.00
    change_percent=3.0
    config_id=cfg_...      (hanya setelah setelan jarak jauh dipasang)

  Berkas lama tanpa change_percent atau config_id tetap terbaca (nilainya dari
  kompilasi dan kosong). Berkas ini tidak memanggil fungsi Arduino, jadi bisa
  diuji di komputer.
*/

#include <ctype.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "storage_format.h"

namespace ftm {

const size_t API_URL_MAX_LENGTH = 160;
const uint32_t SAMPLE_INTERVAL_MIN_MS = 5000UL;
const uint32_t SAMPLE_INTERVAL_MAX_MS = 300000UL;
const uint32_t HEARTBEAT_INTERVAL_MIN_MS = 30000UL;
const uint32_t HEARTBEAT_INTERVAL_MAX_MS = 600000UL;
// Batas longgar untuk berkas tersimpan (0,1 sampai 100 % kapasitas). Batas
// setelan jarak jauh yang lebih ketat ada di remote_maintenance.h.
const uint16_t CHANGE_PERCENT_MIN_TENTHS = 1;
const uint16_t CHANGE_PERCENT_MAX_TENTHS = 1000;
const size_t CONFIG_ID_MAX_LENGTH = 65;

struct DeviceSettings {
  char apiUrl[API_URL_MAX_LENGTH];
  uint32_t sampleIntervalMs;
  uint32_t heartbeatIntervalMs;
  float changeThresholdLiter;  // 0 = hitung otomatis dari bentuk tangki
  uint16_t changePercentTenths;  // ambang otomatis: persepuluhan persen kapasitas
  char appliedConfigId[CONFIG_ID_MAX_LENGTH];  // "" = belum ada setelan jarak jauh
};

inline bool startsWith(const char *text, const char *prefix) {
  return strncmp(text, prefix, strlen(prefix)) == 0;
}

// Sama dengan buildIngestUrl() di v1: rapikan spasi, buang garis miring di
// akhir, lalu tambahkan /api/ingest bila belum ada. Kosong = "/api/ingest".
inline bool buildIngestUrl(const char *baseUrl, char *out, size_t outSize) {
  const char *start = baseUrl;
  while (*start && isspace((unsigned char)*start)) start++;
  size_t length = strlen(start);
  while (length > 0 && isspace((unsigned char)start[length - 1])) length--;
  while (length > 0 && start[length - 1] == '/') length--;

  const char *suffix = "/api/ingest";
  size_t suffixLength = strlen(suffix);
  bool hasSuffix = length >= suffixLength &&
                   strncmp(start + length - suffixLength, suffix, suffixLength) == 0;
  size_t needed = length + (hasSuffix ? 0 : suffixLength) + 1;
  if (needed > outSize) return false;

  memcpy(out, start, length);
  out[length] = '\0';
  if (!hasSuffix) strcat(out, suffix);
  return true;
}

inline bool isAcceptableApiUrl(const char *url) {
  size_t length = strlen(url);
  if (length == 0 || length >= API_URL_MAX_LENGTH) return false;
  if (!startsWith(url, "https://") && !startsWith(url, "http://")) return false;
  for (size_t i = 0; i < length; i++) {
    if (isspace((unsigned char)url[i])) return false;
  }
  return true;
}

// Aturan setelan baru (serial dan jarak jauh): interval tanda hidup minimal
// 2 x interval ukur, supaya selalu ada siklus ukur tanpa kiriman bacaan untuk
// check-in pemeliharaan (remote_maintenance.h). Berkas tersimpan dari versi
// lama (tanda hidup >= ukur) tetap dibaca; check-in yang terlambat tetap
// mendapat giliran (checkInTakesCycle).
inline bool heartbeatLeavesFreeCycles(uint32_t sampleIntervalMs, uint32_t heartbeatIntervalMs) {
  return (uint64_t)heartbeatIntervalMs >= 2ULL * sampleIntervalMs;
}

inline bool settingsAreValid(const DeviceSettings &settings) {
  return isAcceptableApiUrl(settings.apiUrl) &&
         settings.sampleIntervalMs >= SAMPLE_INTERVAL_MIN_MS &&
         settings.sampleIntervalMs <= SAMPLE_INTERVAL_MAX_MS &&
         settings.heartbeatIntervalMs >= HEARTBEAT_INTERVAL_MIN_MS &&
         settings.heartbeatIntervalMs <= HEARTBEAT_INTERVAL_MAX_MS &&
         settings.heartbeatIntervalMs >= settings.sampleIntervalMs &&
         settings.changeThresholdLiter >= 0.0f &&
         settings.changePercentTenths >= CHANGE_PERCENT_MIN_TENTHS &&
         settings.changePercentTenths <= CHANGE_PERCENT_MAX_TENTHS &&
         strlen(settings.appliedConfigId) < CONFIG_ID_MAX_LENGTH;
}

// id setelan dari server: 8-64 huruf, angka, _ atau -. Kosong = belum ada.
inline bool configIdAcceptable(const char *value) {
  size_t length = strlen(value);
  if (length == 0) return true;
  if (length < 8 || length >= CONFIG_ID_MAX_LENGTH) return false;
  for (size_t i = 0; i < length; i++) {
    char c = value[i];
    bool ok = (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '_' ||
              c == '-';
    if (!ok) return false;
  }
  return true;
}

// "3", "3.0" -> 30 (persepuluhan). Lebih dari satu angka desimal ditolak.
inline bool parseTenths(const char *text, uint16_t &out) {
  if (text == nullptr || *text == '\0') return false;
  uint32_t whole = 0;
  int digits = 0;
  const char *p = text;
  while (*p >= '0' && *p <= '9') {
    whole = whole * 10 + (uint32_t)(*p - '0');
    if (++digits > 4) return false;
    p++;
  }
  if (digits == 0) return false;
  uint32_t tenth = 0;
  if (*p == '.') {
    p++;
    if (*p < '0' || *p > '9') return false;
    tenth = (uint32_t)(*p - '0');
    p++;
  }
  if (*p != '\0' || whole * 10 + tenth > 0xFFFF) return false;
  out = (uint16_t)(whole * 10 + tenth);
  return true;
}

// Membaca bilangan bulat positif tanpa tanda, tanpa sisa huruf.
inline bool parseUnsigned(const char *text, uint32_t &out) {
  if (text == nullptr || *text == '\0') return false;
  uint64_t value = 0;
  for (const char *p = text; *p; p++) {
    if (*p < '0' || *p > '9') return false;
    value = value * 10 + (uint64_t)(*p - '0');
    if (value > 0xFFFFFFFFULL) return false;
  }
  out = (uint32_t)value;
  return true;
}

// Perintah serial memakai detik, penyimpanan memakai milidetik.
inline bool parseSecondsToMs(const char *text, uint32_t minMs, uint32_t maxMs,
                             uint32_t &outMs) {
  uint32_t seconds = 0;
  if (!parseUnsigned(text, seconds)) return false;
  if (seconds > maxMs / 1000UL) return false;
  uint32_t ms = seconds * 1000UL;
  if (ms < minMs || ms > maxMs) return false;
  outMs = ms;
  return true;
}

// Liter boleh desimal dengan titik, misalnya "36" atau "36.5". 0 = otomatis.
inline bool parseLiter(const char *text, float maxLiter, float &out) {
  if (text == nullptr || *text == '\0') return false;
  char *end = nullptr;
  double value = strtod(text, &end);
  if (end == text || *end != '\0') return false;
  if (!(value >= 0.0) || value > maxLiter) return false;
  out = (float)value;
  return true;
}

// Menerapkan isi berkas ke salinan pengaturan. Baris yang tidak dikenal
// diabaikan. Bila ada nilai yang rusak atau hasil akhirnya tidak valid,
// pengaturan asal tidak diubah dan hasilnya false.
inline bool parseSettingsText(const char *text, DeviceSettings &settings) {
  DeviceSettings next = settings;
  const char *line = text;

  while (*line) {
    const char *lineEnd = strchr(line, '\n');
    size_t lineLength = lineEnd ? (size_t)(lineEnd - line) : strlen(line);
    char buffer[API_URL_MAX_LENGTH + 32];
    if (lineLength >= sizeof(buffer)) return false;
    memcpy(buffer, line, lineLength);
    buffer[lineLength] = '\0';
    if (lineLength > 0 && buffer[lineLength - 1] == '\r') buffer[lineLength - 1] = '\0';

    char *equals = strchr(buffer, '=');
    if (equals != nullptr) {
      *equals = '\0';
      const char *key = buffer;
      const char *value = equals + 1;

      if (strcmp(key, "api_url") == 0) {
        if (!isAcceptableApiUrl(value)) return false;
        strncpy(next.apiUrl, value, API_URL_MAX_LENGTH - 1);
        next.apiUrl[API_URL_MAX_LENGTH - 1] = '\0';
      } else if (strcmp(key, "sample_ms") == 0) {
        if (!parseUnsigned(value, next.sampleIntervalMs)) return false;
      } else if (strcmp(key, "heartbeat_ms") == 0) {
        if (!parseUnsigned(value, next.heartbeatIntervalMs)) return false;
      } else if (strcmp(key, "change_liter") == 0) {
        if (!parseLiter(value, 1000000.0f, next.changeThresholdLiter)) return false;
      } else if (strcmp(key, "change_percent") == 0) {
        if (!parseTenths(value, next.changePercentTenths)) return false;
      } else if (strcmp(key, "config_id") == 0) {
        if (!configIdAcceptable(value)) return false;
        strcpy(next.appliedConfigId, value);
      }
    }

    if (!lineEnd) break;
    line = lineEnd + 1;
  }

  if (!settingsAreValid(next)) return false;
  settings = next;
  return true;
}

inline bool formatSettingsText(const DeviceSettings &settings, char *out,
                               size_t outSize) {
  int written = snprintf(out, outSize,
                         "api_url=%s\nsample_ms=%lu\nheartbeat_ms=%lu\nchange_liter=%.2f\n"
                         "change_percent=%u.%u\n",
                         settings.apiUrl,
                         (unsigned long)settings.sampleIntervalMs,
                         (unsigned long)settings.heartbeatIntervalMs,
                         (double)settings.changeThresholdLiter,
                         (unsigned)(settings.changePercentTenths / 10),
                         (unsigned)(settings.changePercentTenths % 10));
  if (written <= 0 || (size_t)written >= outSize) return false;
  if (settings.appliedConfigId[0] == '\0') return true;
  int more = snprintf(out + written, outSize - (size_t)written, "config_id=%s\n",
                      settings.appliedConfigId);
  return more > 0 && (size_t)more < outSize - (size_t)written;
}

/* ---------------- Berkas setelan (tahan listrik padam) ---------------- */

const size_t SETTINGS_FILE_MAX = 512;

// Isi berkas /ftm-settings.txt: v=2, setelan, crc (storage_format.h).
inline bool formatSettingsFile(const DeviceSettings &settings, char *out, size_t outSize) {
  if (outSize <= STORAGE_VERSION_LENGTH) return false;
  strcpy(out, STORAGE_VERSION_LINE);
  return formatSettingsText(settings, out + STORAGE_VERSION_LENGTH, outSize - STORAGE_VERSION_LENGTH) &&
         appendStoredChecksum(out, outSize);
}

// Membaca berkas setelan (text diubah di tempat). Berkas rusak (checksum salah,
// terpotong) atau berisi nilai di luar batas ditolak SELURUHNYA: settings tidak
// diubah dan hasilnya STORED_CORRUPT. Berkas lama tanpa v=2 tetap dibaca.
inline StoredTextStatus parseSettingsFile(char *text, DeviceSettings &settings) {
  const char *body = "";
  StoredTextStatus status = openStoredText(text, &body);
  if (status == STORED_EMPTY || status == STORED_CORRUPT) return status;
  return parseSettingsText(body, settings) ? status : STORED_CORRUPT;
}

// Setelan tersimpan dari versi lama boleh berisi tanda hidup < 2 x ukur. Saat
// dimuat, tanda hidup dinaikkan ke 2 x ukur (selalu masih di batas, karena
// ukur paling lama 300 s dan tanda hidup boleh sampai 600 s), supaya check-in
// dan unduhan pembaruan selalu mendapat siklus kosong. true = diubah.
inline bool raiseHeartbeatForFreeCycles(DeviceSettings &settings) {
  if (heartbeatLeavesFreeCycles(settings.sampleIntervalMs, settings.heartbeatIntervalMs)) return false;
  settings.heartbeatIntervalMs = 2 * settings.sampleIntervalMs;
  return true;
}

}  // namespace ftm

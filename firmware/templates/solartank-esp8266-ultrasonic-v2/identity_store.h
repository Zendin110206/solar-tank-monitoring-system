#pragma once

/*
  Identitas operasional alat yang harus BERTAHAN setelah pembaruan program
  lewat internet: nama dan sandi Wi-Fi, ID alat, kunci alat, dan alamat server.

  Masalah yang diselesaikan: sebelumnya nilai-nilai ini hanya berasal dari
  kompilasi (device_config.h). Program pembaruan yang dikompilasi dengan Wi-Fi
  kosong atau kunci lain membuat alat tidak bisa tersambung lagi setelah
  restart, dan harus didatangi teknisi.

  Sekarang identitas disimpan di LittleFS (/ftm-identity.txt) dan dipilih saat
  menyala dengan aturan berikut (resolveIdentity):

  1. Program tanpa identitas (image pembaruan, SOLARTANK_UPDATE_IMAGE 1):
     pakai identitas tersimpan. Tidak ada yang ditulis.
  2. Program dengan identitas yang SAMA dengan kompilasi yang terakhir
     dipasang (sidik "build" di berkas): pakai identitas tersimpan, jadi
     perubahan lewat perintah serial yang sudah di-SAVE tetap berlaku.
  3. Program dengan identitas BARU (dipasang lewat kabel USB, termasuk paket
     "ganti firmware" yang membawa kunci baru): setiap kolom kompilasi yang
     TIDAK kosong menimpa kolom tersimpan; kolom kosong tetap memakai nilai
     tersimpan. Hasilnya disimpan.
  4. Berkas tidak ada atau rusak: pakai nilai kompilasi, disimpan bila
     lengkap. Bila tidak lengkap, alat tidak bisa tersambung dan Serial
     meminta pemasangan ulang lewat kabel USB.

  Nilai kosong TIDAK PERNAH menimpa nilai tersimpan. "Lengkap" berarti nama
  Wi-Fi, ID alat, kunci alat, dan alamat server terisi (sandi Wi-Fi boleh
  kosong untuk Wi-Fi terbuka).

  Rahasia (sandi Wi-Fi, kunci alat) tidak pernah dicetak utuh: pakai
  maskSecretText().

  Berkas ini tidak memanggil fungsi Arduino, jadi bisa diuji di komputer.
*/

#include <stdint.h>
#include <stdio.h>
#include <string.h>

#include "settings_store.h"
#include "storage_format.h"

namespace ftm {

const size_t IDENTITY_SSID_MAX = 33;   // 32 karakter + nol
const size_t IDENTITY_PASS_MAX = 65;   // 64 karakter + nol
const size_t IDENTITY_ID_MAX = 81;
const size_t IDENTITY_KEY_MAX = 129;
const size_t IDENTITY_FILE_MAX = 640;

struct DeviceIdentity {
  char wifiSsid[IDENTITY_SSID_MAX];
  char wifiPass[IDENTITY_PASS_MAX];
  char deviceId[IDENTITY_ID_MAX];
  char deviceKey[IDENTITY_KEY_MAX];
  char apiUrl[API_URL_MAX_LENGTH];  // alamat /api/ingest lengkap
  uint32_t build;                   // sidik identitas kompilasi yang terakhir dipasang
};

inline void clearIdentity(DeviceIdentity &id) { memset(&id, 0, sizeof(id)); }

inline bool copyIdentityField(char *out, size_t outSize, const char *value) {
  if (value == nullptr) value = "";
  if (strlen(value) >= outSize) return false;
  strcpy(out, value);
  return true;
}

/* ---------------- Aturan isi kolom (SAMA untuk simpan dan baca) ---------------- */

// Nama dan sandi Wi-Fi: boleh spasi, tanda "=", dan huruf non-ASCII (UTF-8);
// tidak boleh karakter kontrol (berkas berbasis baris).
inline bool wifiTextAcceptable(const char *value) {
  for (const char *p = value; *p; p++) {
    unsigned char c = (unsigned char)*p;
    if (c < 0x20 || c == 0x7F) return false;
  }
  return true;
}

// Kunci alat: karakter ASCII terlihat tanpa spasi.
inline bool keyTextAcceptable(const char *value) {
  if (value[0] == '\0') return false;
  for (const char *p = value; *p; p++) {
    unsigned char c = (unsigned char)*p;
    if (c < 0x21 || c > 0x7E) return false;
  }
  return true;
}

// ID alat: huruf, angka, titik, garis bawah, atau tanda minus.
inline bool deviceIdAcceptable(const char *value) {
  size_t length = strlen(value);
  if (length == 0 || length >= IDENTITY_ID_MAX) return false;
  for (size_t i = 0; i < length; i++) {
    char c = value[i];
    bool ok = (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '_' ||
              c == '-' || c == '.';
    if (!ok) return false;
  }
  return true;
}

// true bila setiap kolom yang TERISI lolos aturan berkas, jadi identitas yang
// disimpan pasti terbaca lagi (parseIdentityFile memakai aturan yang sama).
inline bool identityFieldsStorable(const DeviceIdentity &id) {
  return wifiTextAcceptable(id.wifiSsid) && wifiTextAcceptable(id.wifiPass) &&
         (id.deviceId[0] == '\0' || deviceIdAcceptable(id.deviceId)) &&
         (id.deviceKey[0] == '\0' || keyTextAcceptable(id.deviceKey)) &&
         (id.apiUrl[0] == '\0' || isAcceptableApiUrl(id.apiUrl));
}

// Identitas dari nilai kompilasi. Alamat server dibangun seperti v1
// (buildIngestUrl) hanya bila alamat dasarnya terisi.
inline bool identityFromCompiled(const char *ssid, const char *pass, const char *deviceId,
                                 const char *deviceKey, const char *apiBaseUrl, DeviceIdentity &out) {
  clearIdentity(out);
  if (!copyIdentityField(out.wifiSsid, sizeof(out.wifiSsid), ssid) ||
      !copyIdentityField(out.wifiPass, sizeof(out.wifiPass), pass) ||
      !copyIdentityField(out.deviceId, sizeof(out.deviceId), deviceId) ||
      !copyIdentityField(out.deviceKey, sizeof(out.deviceKey), deviceKey)) {
    return false;
  }
  if (apiBaseUrl != nullptr && apiBaseUrl[0] != '\0') {
    if (!buildIngestUrl(apiBaseUrl, out.apiUrl, sizeof(out.apiUrl)) || !isAcceptableApiUrl(out.apiUrl))
      return false;
  }
  return identityFieldsStorable(out);
}

inline bool identityHasAnyField(const DeviceIdentity &id) {
  return id.wifiSsid[0] || id.wifiPass[0] || id.deviceId[0] || id.deviceKey[0] || id.apiUrl[0];
}

// Lengkap DAN bisa disimpan lalu dibaca lagi. Identitas yang tidak memenuhi
// aturan berkas tidak pernah disimpan (supaya image pembaruan berikutnya tidak
// mendapati berkas yang tidak terbaca).
inline bool identityComplete(const DeviceIdentity &id) {
  return id.wifiSsid[0] && id.deviceId[0] && id.deviceKey[0] && isAcceptableApiUrl(id.apiUrl) &&
         identityFieldsStorable(id);
}

// Sidik nilai kompilasi (FNV-1a 32 bit). Bukan pengaman, hanya penanda
// "kompilasi ini sudah pernah diterapkan".
inline uint32_t identityBuildHash(const DeviceIdentity &compiled) {
  uint32_t hash = 2166136261UL;
  const char *fields[] = {compiled.wifiSsid, compiled.wifiPass, compiled.deviceId, compiled.deviceKey,
                          compiled.apiUrl};
  for (const char *field : fields) {
    for (const char *p = field; *p; p++) {
      hash ^= (uint8_t)*p;
      hash *= 16777619UL;
    }
    hash ^= 0x1F;  // pemisah antarkolom
    hash *= 16777619UL;
  }
  return hash == 0 ? 1 : hash;
}

/* ---------------- Berkas identitas ---------------- */

// Isi berkas: v=2, kunci=nilai, crc. Nilai Wi-Fi boleh berisi spasi dan "=".
inline bool formatIdentityFile(const DeviceIdentity &id, char *out, size_t outSize) {
  int written = snprintf(out, outSize,
                         "%swifi_ssid=%s\nwifi_pass=%s\ndevice_id=%s\ndevice_key=%s\napi_url=%s\nbuild=%08lx\n",
                         STORAGE_VERSION_LINE, id.wifiSsid, id.wifiPass, id.deviceId, id.deviceKey, id.apiUrl,
                         (unsigned long)id.build);
  return written > 0 && (size_t)written < outSize && appendStoredChecksum(out, outSize);
}

enum IdentityLoad : uint8_t {
  IDENTITY_LOADED = 0,
  IDENTITY_ABSENT = 1,   // berkas tidak ada atau kosong
  IDENTITY_CORRUPT = 2,  // checksum salah, terpotong, atau nilai tidak sah
};

// Membaca isi berkas identitas (text diubah di tempat). Hanya format v=2
// dengan checksum cocok dan semua kolom sah yang diterima; selain itu out
// dikosongkan.
inline IdentityLoad parseIdentityFile(char *text, DeviceIdentity &out) {
  clearIdentity(out);
  const char *body = "";
  StoredTextStatus status = openStoredText(text, &body);
  if (status == STORED_EMPTY) return IDENTITY_ABSENT;
  if (status != STORED_OK) return IDENTITY_CORRUPT;

  DeviceIdentity next;
  clearIdentity(next);
  uint8_t seen = 0;
  const char *line = body;
  while (*line) {
    const char *lineEnd = strchr(line, '\n');
    size_t lineLength = lineEnd ? (size_t)(lineEnd - line) : strlen(line);
    char buffer[API_URL_MAX_LENGTH + 32];
    if (lineLength >= sizeof(buffer)) return IDENTITY_CORRUPT;
    memcpy(buffer, line, lineLength);
    buffer[lineLength] = '\0';
    char *equals = strchr(buffer, '=');
    if (equals == nullptr) return IDENTITY_CORRUPT;
    *equals = '\0';
    const char *key = buffer;
    const char *value = equals + 1;
    bool ok = true;
    if (strcmp(key, "wifi_ssid") == 0) {
      ok = wifiTextAcceptable(value) && copyIdentityField(next.wifiSsid, sizeof(next.wifiSsid), value);
      seen |= 1;
    } else if (strcmp(key, "wifi_pass") == 0) {
      ok = wifiTextAcceptable(value) && copyIdentityField(next.wifiPass, sizeof(next.wifiPass), value);
      seen |= 2;
    } else if (strcmp(key, "device_id") == 0) {
      ok = deviceIdAcceptable(value) && copyIdentityField(next.deviceId, sizeof(next.deviceId), value);
      seen |= 4;
    } else if (strcmp(key, "device_key") == 0) {
      ok = keyTextAcceptable(value) && copyIdentityField(next.deviceKey, sizeof(next.deviceKey), value);
      seen |= 8;
    } else if (strcmp(key, "api_url") == 0) {
      ok = isAcceptableApiUrl(value) && copyIdentityField(next.apiUrl, sizeof(next.apiUrl), value);
      seen |= 16;
    } else if (strcmp(key, "build") == 0) {
      uint32_t build = 0;
      if (strlen(value) != 8) ok = false;
      for (const char *p = value; ok && *p; p++) {
        char c = *p;
        if (c >= '0' && c <= '9') build = (build << 4) | (uint32_t)(c - '0');
        else if (c >= 'a' && c <= 'f') build = (build << 4) | (uint32_t)(c - 'a' + 10);
        else ok = false;
      }
      next.build = build;
      seen |= 32;
    }
    if (!ok) return IDENTITY_CORRUPT;
    if (!lineEnd) break;
    line = lineEnd + 1;
  }
  if (seen != 63 || !identityComplete(next)) return IDENTITY_CORRUPT;
  out = next;
  return IDENTITY_LOADED;
}

// true bila identitas yang BARU DIBACA dari penyimpanan sama dengan yang sedang
// dipakai alat. Dipakai sebelum pembaruan program: yang dihitung adalah isi
// berkasnya sekarang, bukan dugaan bahwa penyimpanan saat menyala berhasil.
// Wi-Fi atau kunci yang diganti lewat serial tanpa SAVE juga tertangkap di sini.
inline bool storedIdentityMatches(IdentityLoad load, const DeviceIdentity &stored, const char *ssid,
                                  const char *pass, const char *deviceId, const char *deviceKey,
                                  const char *apiUrl) {
  return load == IDENTITY_LOADED && identityComplete(stored) && strcmp(stored.wifiSsid, ssid) == 0 &&
         strcmp(stored.wifiPass, pass) == 0 && strcmp(stored.deviceId, deviceId) == 0 &&
         strcmp(stored.deviceKey, deviceKey) == 0 && strcmp(stored.apiUrl, apiUrl) == 0;
}

/* ---------------- Memilih identitas saat menyala ---------------- */

enum IdentitySource : uint8_t {
  IDENTITY_FROM_STORED = 0,    // aturan 1 dan 2: dari LittleFS
  IDENTITY_FROM_COMPILED = 1,  // aturan 3 dan 4: dari kompilasi (digabung), disimpan
  IDENTITY_INCOMPLETE = 2,     // tidak ada identitas lengkap: alat tidak bisa tersambung
};

inline const char *identitySourceName(IdentitySource source) {
  switch (source) {
    case IDENTITY_FROM_STORED: return "tersimpan di alat";
    case IDENTITY_FROM_COMPILED: return "dari program yang baru dipasang (disimpan)";
    default: return "TIDAK LENGKAP: pasang ulang lewat kabel USB";
  }
}


inline void mergeNonEmpty(char *target, size_t targetSize, const char *value) {
  if (value[0] != '\0' && strlen(value) < targetSize) strcpy(target, value);
}

// out = identitas yang dipakai; save = tulis out ke /ftm-identity.txt.
inline IdentitySource resolveIdentity(const DeviceIdentity &compiled, bool storedValid,
                                      const DeviceIdentity &stored, DeviceIdentity &out, bool &save) {
  save = false;
  clearIdentity(out);
  uint32_t build = identityBuildHash(compiled);

  if (storedValid && (!identityHasAnyField(compiled) || stored.build == build)) {
    out = stored;
    return IDENTITY_FROM_STORED;
  }

  // Mulai dari yang tersimpan (bila ada), lalu kolom kompilasi yang terisi menimpa.
  if (storedValid) out = stored;
  mergeNonEmpty(out.wifiSsid, sizeof(out.wifiSsid), compiled.wifiSsid);
  mergeNonEmpty(out.wifiPass, sizeof(out.wifiPass), compiled.wifiPass);
  mergeNonEmpty(out.deviceId, sizeof(out.deviceId), compiled.deviceId);
  mergeNonEmpty(out.deviceKey, sizeof(out.deviceKey), compiled.deviceKey);
  mergeNonEmpty(out.apiUrl, sizeof(out.apiUrl), compiled.apiUrl);
  out.build = build;

  if (!identityComplete(out)) return IDENTITY_INCOMPLETE;
  save = true;
  return IDENTITY_FROM_COMPILED;
}

/* ---------------- Mencetak rahasia ---------------- */

// "ab****yz"; nilai pendek menjadi "****"; kosong menjadi "(kosong)".
inline void maskSecretText(const char *value, char *out, size_t outSize) {
  size_t length = strlen(value);
  if (length == 0) {
    snprintf(out, outSize, "(kosong)");
  } else if (length <= 6) {
    snprintf(out, outSize, "****");
  } else {
    snprintf(out, outSize, "%c%c****%c%c", value[0], value[1], value[length - 2], value[length - 1]);
  }
}

}  // namespace ftm

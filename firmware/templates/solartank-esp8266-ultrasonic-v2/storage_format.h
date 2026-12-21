#pragma once

/*
  Format berkas kecil di LittleFS (setelan, identitas, catatan pembaruan)
  yang tahan listrik padam.

  - Menulis: isi ditulis ke berkas sementara (.tmp), ukurannya dicek, lalu
    diganti nama ke nama akhir. Di core ESP8266 3.1.2, LittleFS.rename()
    memanggil lfs_rename yang atomik: setelah listrik padam, berkas akhir
    berisi versi lama ATAU versi baru, tidak pernah setengah.
  - Isi berkas baru diapit penanda versi dan checksum:
        v=2
        ...isi kunci=nilai...
        crc=1a2b3c4d
    crc = CRC32 dari semua byte sebelum baris crc. Berkas v=2 yang checksumnya
    hilang atau tidak cocok (terpotong, rusak) DITOLAK seluruhnya.
  - Berkas lama tanpa baris v=2 (firmware 2.1.0) tetap dibaca seperti dulu,
    supaya pembaruan tidak menghapus setelan yang sudah ada. Isinya tetap
    diperiksa batasnya oleh pembaca masing-masing.

  Berkas ini tidak memanggil fungsi Arduino, jadi bisa diuji di komputer.
*/

#include <stdint.h>
#include <stdio.h>
#include <string.h>

namespace ftm {

inline uint32_t crc32Of(const char *data, size_t length) {
  uint32_t crc = 0xFFFFFFFFUL;
  for (size_t i = 0; i < length; i++) {
    crc ^= (uint8_t)data[i];
    for (int bit = 0; bit < 8; bit++) crc = (crc >> 1) ^ (0xEDB88320UL & (0UL - (crc & 1UL)));
  }
  return ~crc;
}

const char STORAGE_VERSION_LINE[] = "v=2\n";
const size_t STORAGE_VERSION_LENGTH = 4;
const size_t STORAGE_CRC_LINE_LENGTH = 13;  // "crc=xxxxxxxx\n"

// Menambahkan baris crc ke isi yang sudah diawali "v=2\n" (ditulis di tempat,
// tanpa buffer kedua, supaya tumpukan 4 KB ESP8266 aman). false = tidak muat
// atau tidak diawali v=2.
inline bool appendStoredChecksum(char *out, size_t outSize) {
  size_t length = strlen(out);
  if (strncmp(out, STORAGE_VERSION_LINE, STORAGE_VERSION_LENGTH) != 0) return false;
  if (length == 0 || out[length - 1] != '\n') return false;
  if (length + STORAGE_CRC_LINE_LENGTH + 1 > outSize) return false;
  uint32_t crc = crc32Of(out, length);
  snprintf(out + length, outSize - length, "crc=%08lx\n", (unsigned long)crc);
  return true;
}

enum StoredTextStatus : uint8_t {
  STORED_OK = 0,       // berkas v=2 dengan checksum cocok
  STORED_LEGACY = 1,   // berkas lama tanpa v=2 (dibaca seperti dulu)
  STORED_EMPTY = 2,    // berkas kosong
  STORED_CORRUPT = 3,  // v=2 tetapi checksum hilang/tidak cocok, atau rusak
};

inline const char *storedTextStatusName(StoredTextStatus status) {
  switch (status) {
    case STORED_OK: return "utuh";
    case STORED_LEGACY: return "format lama";
    case STORED_EMPTY: return "kosong";
    default: return "rusak";
  }
}

// Memeriksa isi berkas DI TEMPAT. Bila utuh, baris crc dipotong dari text dan
// *body menunjuk ke isi tanpa v= dan crc=. Bila rusak, *body = "".
inline StoredTextStatus openStoredText(char *text, const char **body) {
  *body = "";
  size_t length = strlen(text);
  if (length == 0) return STORED_EMPTY;

  if (strncmp(text, STORAGE_VERSION_LINE, STORAGE_VERSION_LENGTH) != 0) {
    // Berkas lama: tidak boleh memuat penanda v= atau crc= di tempat lain, dan
    // tidak boleh diawali "v" (potongan pendek "v", "v=", "v=2" dari berkas baru).
    if (text[0] == 'v' || strstr(text, "\nv=") != nullptr || strstr(text, "crc=") != nullptr)
      return STORED_CORRUPT;
    *body = text;
    return STORED_LEGACY;
  }

  if (length < STORAGE_VERSION_LENGTH + STORAGE_CRC_LINE_LENGTH) return STORED_CORRUPT;
  char *crcLine = text + length - STORAGE_CRC_LINE_LENGTH;
  if (strncmp(crcLine, "crc=", 4) != 0 || crcLine[STORAGE_CRC_LINE_LENGTH - 1] != '\n') return STORED_CORRUPT;
  if (crcLine[-1] != '\n') return STORED_CORRUPT;
  uint32_t stored = 0;
  for (size_t i = 4; i < 12; i++) {
    char c = crcLine[i];
    uint32_t nibble;
    if (c >= '0' && c <= '9') nibble = (uint32_t)(c - '0');
    else if (c >= 'a' && c <= 'f') nibble = (uint32_t)(c - 'a' + 10);
    else return STORED_CORRUPT;
    stored = (stored << 4) | nibble;
  }
  if (crc32Of(text, (size_t)(crcLine - text)) != stored) return STORED_CORRUPT;
  *crcLine = '\0';
  *body = text + STORAGE_VERSION_LENGTH;
  return STORED_OK;
}

}  // namespace ftm

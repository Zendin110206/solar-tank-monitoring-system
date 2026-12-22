#pragma once

/*
  Beberapa alamat IP untuk satu nama server.

  Satu nama server (misalnya milik tunnel HTTPS) bisa punya beberapa alamat IP.
  Pustaka ESP8266 hanya memberi SATU alamat, dan router sering menjawab dengan
  urutan yang selalu sama. Bila alamat itu macet, alat terus mengetuk pintu yang
  sama walaupun alamat lain lancar. Pada 22 Desember 2026 satu alat uji diam
  94 menit karena ini.

  Karena itu alat menyimpan semua alamat dari jawaban DNS, dan pindah ke alamat
  berikutnya setelah beberapa percobaan yang gagal berturut-turut. Aturannya:

  - Nama server untuk TLS (SNI) dan pemeriksaan sertifikat TIDAK berubah: hanya
    alamat IP yang disambung yang berganti. Server palsu di alamat mana pun
    tetap ditolak.
  - Alamat yang berhasil tetap dipakai sampai ia gagal.
  - Yang dihitung hanya kegagalan sambungan. Server yang menjawab dengan kode
    galat HTTP bisa dijangkau, jadi alamatnya tidak diganti.
  - Bila semua alamat sudah gagal, nama servernya ditanyakan lagi ke DNS. Bila
    DNS sendiri mati, alamat yang lama tetap dipakai.

  Berkas ini tidak memanggil fungsi Arduino, jadi bisa diuji di komputer
  (`pnpm firmware:test`). Yang mengirim pertanyaan DNS ada di https_connection.h.
*/

#include <stddef.h>
#include <stdint.h>
#include <string.h>

#include "security_policy.h"

namespace ftm {

const uint8_t SERVER_ADDRESS_MAX = 4;
// Percobaan gagal berturut-turut di satu alamat sebelum pindah. Satu kegagalan
// saja bisa berarti Wi-Fi yang sesaat terganggu.
const uint8_t ADDRESS_FAILURES_BEFORE_SWITCH = 2;
// Alamat yang bekerja tetap ditanyakan ulang sesekali, supaya alat ikut pindah
// bila server memang dipindahkan.
const uint32_t ADDRESS_REFRESH_MS = 3600000UL;

struct ServerAddressBook {
  char host[URL_HOST_MAX_LENGTH];
  uint32_t addresses[SERVER_ADDRESS_MAX];  // IPv4, urutan byte sama dengan IPAddress
  uint8_t count;
  uint8_t current;
  uint8_t failures;         // gagal berturut-turut di alamat yang sekarang
  uint8_t failedAddresses;  // alamat yang sudah gagal sejak ada yang berhasil
  bool lookupWanted;        // semua alamat gagal: tanyakan lagi ke DNS
  uint32_t lookedUpAtMs;
};

inline void resetAddressBook(ServerAddressBook &book) { memset(&book, 0, sizeof(book)); }

inline bool addressLookupDue(const ServerAddressBook &book, const char *host, uint32_t nowMs) {
  if (book.count == 0 || strcmp(book.host, host) != 0) return true;
  return book.lookupWanted || (uint32_t)(nowMs - book.lookedUpAtMs) >= ADDRESS_REFRESH_MS;
}

// 0 = belum ada alamat.
inline uint32_t currentServerAddress(const ServerAddressBook &book) {
  return book.count == 0 ? 0 : book.addresses[book.current];
}

// Menyimpan hasil DNS. Alamat yang sedang dipakai dipertahankan bila masih ada
// di jawaban, supaya pemeriksaan rutin tidak memindahkan alat dari alamat yang
// bekerja. Alamat kosong dan dobel dilewati. false = tidak ada alamat sah,
// daftar lama tidak diubah.
inline bool storeServerAddresses(ServerAddressBook &book, const char *host, const uint32_t *found, uint8_t foundCount,
                                 uint32_t nowMs) {
  uint32_t list[SERVER_ADDRESS_MAX];
  uint8_t count = 0;
  for (uint8_t i = 0; i < foundCount && count < SERVER_ADDRESS_MAX; i++) {
    bool skip = found[i] == 0;
    for (uint8_t k = 0; k < count; k++) skip = skip || list[k] == found[i];
    if (!skip) list[count++] = found[i];
  }
  if (count == 0 || strlen(host) >= sizeof(book.host)) return false;

  const uint32_t inUse = strcmp(book.host, host) == 0 ? currentServerAddress(book) : 0;
  const uint8_t failures = book.failures;
  resetAddressBook(book);
  strcpy(book.host, host);
  book.count = count;
  book.lookedUpAtMs = nowMs;
  for (uint8_t i = 0; i < count; i++) {
    book.addresses[i] = list[i];
    if (list[i] == inUse) {
      book.current = i;
      book.failures = failures;
    }
  }
  return true;
}

// DNS tidak menjawab: pakai alamat lama, dan jangan bertanya lagi di setiap
// percobaan. true = ada alamat lama untuk host ini.
inline bool keepOldAddresses(ServerAddressBook &book, const char *host, uint32_t nowMs) {
  if (book.count == 0 || strcmp(book.host, host) != 0) return false;
  book.lookupWanted = false;
  book.lookedUpAtMs = nowMs;
  return true;
}

// Dipanggil setelah setiap percobaan yang memakai jaringan. reached = server
// menjawab (kode HTTP apa pun). true = alat pindah ke alamat lain.
inline bool noteAddressResult(ServerAddressBook &book, bool reached) {
  if (book.count == 0) return false;
  if (reached) {
    book.failures = 0;
    book.failedAddresses = 0;
    return false;
  }
  if (++book.failures < ADDRESS_FAILURES_BEFORE_SWITCH) return false;
  book.failures = 0;
  book.current = (uint8_t)((book.current + 1) % book.count);
  if (++book.failedAddresses >= book.count) {
    book.failedAddresses = 0;
    book.lookupWanted = true;
  }
  return book.count > 1;
}

/* ---------------- Pertanyaan dan jawaban DNS ---------------- */

// Hanya bagian DNS yang dibutuhkan: satu pertanyaan jenis A (alamat IPv4) dan
// semua alamat di jawabannya. Isi jawaban DNS tidak dipercaya untuk keamanan:
// server di alamat itu tetap harus menunjukkan sertifikat yang sah.
const size_t DNS_QUERY_MAX_BYTES = 12 + URL_HOST_MAX_LENGTH + 2 + 4;
const size_t DNS_ANSWER_MAX_BYTES = 512;  // jawaban DNS lewat UDP tanpa EDNS

// Hasil: panjang pertanyaan, atau 0 bila nama tidak sah.
inline size_t buildDnsQuery(uint16_t id, const char *host, uint8_t *out, size_t outSize) {
  const size_t hostLength = strlen(host);
  if (hostLength == 0 || hostLength >= URL_HOST_MAX_LENGTH || outSize < 12 + hostLength + 2 + 4) return 0;
  memset(out, 0, 12);
  out[0] = (uint8_t)(id >> 8);
  out[1] = (uint8_t)id;
  out[2] = 0x01;  // minta server DNS mencarikan sampai selesai (recursion desired)
  out[5] = 1;     // satu pertanyaan
  size_t length = 12;
  const char *label = host;
  while (*label) {
    const char *dot = strchr(label, '.');
    const size_t labelLength = dot ? (size_t)(dot - label) : strlen(label);
    if (labelLength == 0 || labelLength > 63) return 0;
    out[length++] = (uint8_t)labelLength;
    memcpy(out + length, label, labelLength);
    length += labelLength;
    if (!dot) break;
    label = dot + 1;
    if (*label == '\0') return 0;  // titik di akhir nama
  }
  out[length++] = 0;
  const uint8_t typeAndClass[4] = {0, 1, 0, 1};  // A, IN
  memcpy(out + length, typeAndClass, 4);
  return length + 4;
}

// Melewati satu nama (label atau penunjuk). 0 = rusak.
inline size_t skipDnsName(const uint8_t *data, size_t size, size_t position) {
  while (position < size) {
    const uint8_t length = data[position];
    if (length == 0) return position + 1;
    if ((length & 0xC0) == 0xC0) return position + 2 <= size ? position + 2 : 0;
    if (length & 0xC0) return 0;
    position += (size_t)length + 1;
  }
  return 0;
}

// Mengambil semua alamat IPv4 dari jawaban atas pertanyaan query. Jawaban
// dengan nomor lain, pertanyaan lain, atau galat ditolak. Hasil: jumlah alamat.
inline uint8_t parseDnsAddresses(const uint8_t *query, size_t queryLength, const uint8_t *answer, size_t answerLength,
                                 uint32_t *out, uint8_t outMax) {
  if (queryLength <= 12 || answerLength < queryLength) return 0;
  if (answer[0] != query[0] || answer[1] != query[1]) return 0;
  if (!(answer[2] & 0x80) || (answer[3] & 0x0F) != 0) return 0;  // bukan jawaban, atau galat
  if (answer[4] != 0 || answer[5] != 1) return 0;
  // Pertanyaannya harus sama. Huruf besar dan kecil dianggap sama.
  for (size_t i = 12; i < queryLength; i++) {
    uint8_t a = answer[i], q = query[i];
    if (a >= 'A' && a <= 'Z') a = (uint8_t)(a + 32);
    if (q >= 'A' && q <= 'Z') q = (uint8_t)(q + 32);
    if (a != q) return 0;
  }
  const uint16_t records = (uint16_t)((answer[6] << 8) | answer[7]);
  size_t position = queryLength;
  uint8_t count = 0;
  for (uint16_t i = 0; i < records && count < outMax; i++) {
    position = skipDnsName(answer, answerLength, position);
    if (position == 0 || position + 10 > answerLength) break;
    const uint16_t type = (uint16_t)((answer[position] << 8) | answer[position + 1]);
    const uint16_t dnsClass = (uint16_t)((answer[position + 2] << 8) | answer[position + 3]);
    const uint16_t dataLength = (uint16_t)((answer[position + 8] << 8) | answer[position + 9]);
    position += 10;
    if (position + dataLength > answerLength) break;
    if (type == 1 && dnsClass == 1 && dataLength == 4) memcpy(&out[count++], answer + position, 4);
    position += dataLength;
  }
  return count;
}

}  // namespace ftm

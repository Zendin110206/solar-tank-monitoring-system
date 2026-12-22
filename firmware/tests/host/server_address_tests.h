#pragma once

// Tes untuk server_addresses.h: memilih alamat IP server dan membaca jawaban DNS.

#include <cstring>
#include <string>
#include <vector>

#include "server_addresses.h"
#include "test_support.h"

namespace addresstests {

using namespace ftm;

const char HOST[] = "alat.example.test";

inline uint32_t ip(uint8_t a, uint8_t b, uint8_t c, uint8_t d) {
  const uint8_t bytes[4] = {a, b, c, d};
  uint32_t value;
  std::memcpy(&value, bytes, 4);
  return value;
}

inline ServerAddressBook bookWith(const std::vector<uint32_t> &list, uint32_t nowMs = 1000) {
  ServerAddressBook book;
  resetAddressBook(book);
  storeServerAddresses(book, HOST, list.data(), (uint8_t)list.size(), nowMs);
  return book;
}

inline void testSwitchAfterFailures() {
  const uint32_t a = ip(192, 0, 2, 1), b = ip(192, 0, 2, 2), c = ip(192, 0, 2, 3);
  ServerAddressBook book = bookWith({a, b, c});
  CHECK_EQ(currentServerAddress(book), a);

  // Satu kegagalan belum memindahkan alat; keberhasilan mengulang hitungan.
  CHECK(!noteAddressResult(book, false));
  CHECK_EQ(currentServerAddress(book), a);
  CHECK(!noteAddressResult(book, true));
  CHECK(!noteAddressResult(book, false));
  CHECK_EQ(currentServerAddress(book), a);
  // Dua kali berturut-turut: pindah, dan alamat baru mulai dari nol.
  CHECK(noteAddressResult(book, false));
  CHECK_EQ(currentServerAddress(book), b);
  // Alamat yang berhasil tetap dipakai.
  for (int i = 0; i < 50; i++) CHECK(!noteAddressResult(book, true));
  CHECK_EQ(currentServerAddress(book), b);
  CHECK(!book.lookupWanted);

  // Semua alamat gagal: kembali ke yang pertama dan minta DNS ditanya lagi.
  for (int i = 0; i < 2 * 3; i++) noteAddressResult(book, false);
  CHECK_EQ(currentServerAddress(book), b);
  CHECK(book.lookupWanted);
  CHECK(addressLookupDue(book, HOST, 1001));

  // Hanya satu alamat: tidak ada yang bisa dipindah, tetapi DNS ditanya lagi.
  ServerAddressBook single = bookWith({a});
  CHECK(!noteAddressResult(single, false));
  CHECK(!noteAddressResult(single, false));
  CHECK_EQ(currentServerAddress(single), a);
  CHECK(single.lookupWanted);

  // Buku kosong tidak pernah menunjuk ke alamat apa pun.
  ServerAddressBook empty;
  resetAddressBook(empty);
  CHECK_EQ(currentServerAddress(empty), 0u);
  CHECK(!noteAddressResult(empty, false));
}

inline void testLookupRules() {
  const uint32_t a = ip(192, 0, 2, 1), b = ip(192, 0, 2, 2), c = ip(192, 0, 2, 3);
  ServerAddressBook book;
  resetAddressBook(book);
  CHECK(addressLookupDue(book, HOST, 0));
  book = bookWith({a, b}, 5000);
  CHECK(!addressLookupDue(book, HOST, 5000));
  CHECK(!addressLookupDue(book, HOST, 5000 + ADDRESS_REFRESH_MS - 1));
  CHECK(addressLookupDue(book, HOST, 5000 + ADDRESS_REFRESH_MS));
  CHECK(addressLookupDue(book, "lain.example.test", 5001));  // server diganti lewat serial
  // millis() kembali ke nol di antaranya.
  ServerAddressBook wrap = bookWith({a}, 0xFFFFFF00u);
  CHECK(!addressLookupDue(wrap, HOST, 0x00000100u));
  CHECK(addressLookupDue(wrap, HOST, 0xFFFFFF00u + ADDRESS_REFRESH_MS));

  // Pemeriksaan rutin tidak memindahkan alat dari alamat yang bekerja, walau
  // urutan jawaban DNS berubah.
  noteAddressResult(book, false);
  noteAddressResult(book, false);
  CHECK_EQ(currentServerAddress(book), b);
  const uint32_t reordered[] = {c, a, b};
  CHECK(storeServerAddresses(book, HOST, reordered, 3, 9000));
  CHECK_EQ(currentServerAddress(book), b);
  CHECK_EQ(book.count, 3);
  // Server benar-benar pindah: pakai alamat baru.
  const uint32_t moved[] = {c};
  CHECK(storeServerAddresses(book, HOST, moved, 1, 9500));
  CHECK_EQ(currentServerAddress(book), c);

  // Alamat dobel dan kosong dilewati; lebih dari tempatnya dipotong.
  const uint32_t messy[] = {0, a, a, b, 0, c, ip(192, 0, 2, 4), ip(192, 0, 2, 5)};
  CHECK(storeServerAddresses(book, HOST, messy, 8, 9600));
  CHECK_EQ(book.count, SERVER_ADDRESS_MAX);
  CHECK_EQ(currentServerAddress(book), c);  // masih ada di jawaban

  // DNS mati: alamat lama tetap dipakai dan DNS tidak ditanya di setiap percobaan.
  book.lookupWanted = true;
  const uint32_t none[] = {0};
  CHECK(!storeServerAddresses(book, HOST, none, 1, 20000));
  CHECK_EQ(currentServerAddress(book), c);
  CHECK(keepOldAddresses(book, HOST, 20000));
  CHECK(!addressLookupDue(book, HOST, 20001));
  CHECK(!keepOldAddresses(book, "lain.example.test", 20000));  // bukan alamat server itu
}

/* ---------------- Jawaban DNS buatan ---------------- */

inline std::string record(const std::string &name, uint16_t type, const std::string &data) {
  std::string r = name;
  const uint8_t head[8] = {(uint8_t)(type >> 8), (uint8_t)type, 0, 1, 0, 0, 1, 44};  // kelas IN, TTL 300
  r.append(reinterpret_cast<const char *>(head), 8);
  r += (char)(data.size() >> 8);
  r += (char)data.size();
  return r + data;
}

inline std::string answerFor(const uint8_t *query, size_t length, const std::vector<std::string> &records) {
  std::string answer(reinterpret_cast<const char *>(query), length);
  answer[2] = (char)0x81;  // jawaban, recursion desired
  answer[3] = (char)0x80;  // recursion available, tanpa galat
  answer[7] = (char)records.size();
  for (const std::string &r : records) answer += r;
  return answer;
}

inline uint8_t parse(const uint8_t *query, size_t length, const std::string &answer, uint32_t *out, uint8_t max = 4) {
  return parseDnsAddresses(query, length, reinterpret_cast<const uint8_t *>(answer.data()), answer.size(), out, max);
}

inline void testDnsQuery() {
  uint8_t query[DNS_QUERY_MAX_BYTES];
  const size_t length = buildDnsQuery(0xA1B2, HOST, query, sizeof(query));
  const std::string expected("\xA1\xB2\x01\x00\x00\x01\x00\x00\x00\x00\x00\x00"
                             "\x04" "alat" "\x07" "example" "\x04" "test" "\x00\x00\x01\x00\x01",
                             12 + 19 + 4);
  CHECK_EQ(length, expected.size());
  CHECK(std::memcmp(query, expected.data(), length) == 0);

  const char *bad[] = {"", ".", "a..b", "a.", ".a"};
  for (const char *host : bad) CHECK_EQ(buildDnsQuery(1, host, query, sizeof(query)), (size_t)0);
  CHECK_EQ(buildDnsQuery(1, HOST, query, 20), (size_t)0);
  CHECK_EQ(buildDnsQuery(1, std::string(URL_HOST_MAX_LENGTH, 'a').c_str(), query, sizeof(query)), (size_t)0);
  // Nama terpanjang yang diterima parseUrlHostPort() masih muat.
  const std::string longest = std::string(31, 'a') + "." + std::string(31, 'b');
  CHECK_EQ(longest.size(), URL_HOST_MAX_LENGTH - 1);
  CHECK(buildDnsQuery(1, longest.c_str(), query, sizeof(query)) > 0);
}

inline void testDnsAnswer() {
  uint8_t query[DNS_QUERY_MAX_BYTES];
  const size_t length = buildDnsQuery(0x1234, HOST, query, sizeof(query));
  const std::string pointer("\xC0\x0C", 2);  // penunjuk ke nama di pertanyaan
  const std::string alias("\x04" "asli" "\x07" "example" "\x04" "test" "\x00", 19);
  const std::string first("\xCB\x00\x71\x01", 4), second("\xCB\x00\x71\x02", 4), v6(16, '\x20');

  // Dua alamat, seperti jawaban nyata untuk server di belakang tunnel: keduanya diambil.
  uint32_t out[4] = {0, 0, 0, 0};
  std::string two = answerFor(query, length, {record(pointer, 1, first), record(pointer, 1, second)});
  CHECK_EQ(parse(query, length, two, out), 2);
  CHECK_EQ(out[0], ip(203, 0, 113, 1));
  CHECK_EQ(out[1], ip(203, 0, 113, 2));
  CHECK_EQ(parse(query, length, two, out, 1), 1);  // tidak pernah menulis lebih dari tempatnya

  // CNAME dan alamat IPv6 dilewati.
  const std::string mixed = answerFor(
    query, length, {record(pointer, 5, alias), record(alias, 28, v6), record(alias, 1, second)});
  CHECK_EQ(parse(query, length, mixed, out), 1);
  CHECK_EQ(out[0], ip(203, 0, 113, 2));

  // Huruf besar di jawaban (sebagian server DNS mengacaknya) tetap cocok.
  std::string upper = two;
  for (size_t i = 13; i < 17; i++) upper[i] = (char)(upper[i] - 32);
  CHECK_EQ(parse(query, length, upper, out), 2);

  // Jawaban untuk pertanyaan lain, nomor lain, galat, atau bukan jawaban: ditolak.
  std::string wrongId = two, error = two, notAnswer = two, otherName = two;
  wrongId[1] = 0x35;
  error[3] = (char)0x83;  // nama tidak ada
  notAnswer[2] = 0x01;
  otherName[14] = 'x';
  for (const std::string &bad : {wrongId, error, notAnswer, otherName, std::string(), two.substr(0, 11)}) {
    CHECK_EQ(parse(query, length, bad, out), 0);
  }

  // Jawaban yang terpotong di byte mana pun tidak pernah membaca di luar isinya
  // dan paling banyak menghasilkan alamat yang utuh.
  for (size_t cut = 0; cut < two.size(); cut++) {
    const uint8_t count = parse(query, length, two.substr(0, cut), out);
    CHECK(count <= 1);
    if (count == 1) CHECK_EQ(out[0], ip(203, 0, 113, 1));
  }
  // Panjang data palsu atau label rusak berhenti tanpa hasil.
  std::string lying = two;
  lying[length + 2 + 9] = (char)0xFF;
  CHECK_EQ(parse(query, length, lying, out), 0);
  std::string brokenLabel = two;
  brokenLabel[length] = (char)0x80;
  CHECK_EQ(parse(query, length, brokenLabel, out), 0);
}

inline void runAll() {
  testSwitchAfterFailures();
  testLookupRules();
  testDnsQuery();
  testDnsAnswer();
}

}  // namespace addresstests

#pragma once

/*
  Koneksi https firmware v2.

  Tugasnya: memuat sertifikat akar (trust_anchors.h) sekali saat alat menyala,
  mencari semua alamat IP server dan memilih satu, memilih ukuran buffer TLS
  untuk server yang dituju, memeriksa sisa memori, lalu menyiapkan klien BearSSL
  (pustaka TLS di ESP8266) sebelum setiap kiriman.

  Berkas ini memakai pustaka ESP8266, jadi tidak bisa diuji di komputer. Semua
  keputusannya (mode koneksi, aturan jam, ukuran buffer, cukup tidaknya memori,
  kapan pindah alamat) ada di security_policy.h dan server_addresses.h, dan
  diuji di sana.
*/

#include <Arduino.h>
#include <ESP8266WiFi.h>
#include <StackThunk.h>
#include <WiFiClientSecure.h>
#include <WiFiUdp.h>
#include <memory>
#include <new>

#include "ftm_v2_config.h"
#include "security_policy.h"
#include "server_addresses.h"
#include "trust_anchors.h"

// Nomor galat di security_policy.h harus sama dengan pustaka BearSSL.
static_assert(ftm::TLS_ERROR_RECORD_TOO_LARGE == BR_ERR_TOO_LARGE, "Nomor galat TLS berubah.");
static_assert(ftm::TLS_ERROR_TIME_UNKNOWN == BR_ERR_X509_TIME_UNKNOWN, "Nomor galat TLS berubah.");
static_assert(ftm::TLS_ERROR_EXPIRED == BR_ERR_X509_EXPIRED, "Nomor galat TLS berubah.");
static_assert(ftm::TLS_ERROR_BAD_SERVER_NAME == BR_ERR_X509_BAD_SERVER_NAME,
              "Nomor galat TLS berubah.");
static_assert(ftm::TLS_ERROR_NOT_TRUSTED == BR_ERR_X509_NOT_TRUSTED, "Nomor galat TLS berubah.");

namespace ftm {

const uint32_t TLS_SECOND_STACK_BYTES = 6200;  // tumpukan kedua BearSSL di core 3.1.2

inline void printHeap(const char *label) {
  Serial.print(label);
  Serial.print(F(": bebas "));
  Serial.print((unsigned)ESP.getFreeHeap());
  Serial.print(F(" B, blok terbesar "));
  Serial.print((unsigned)ESP.getMaxFreeBlockSize());
  Serial.println(F(" B"));
}

// Koneksi http biasa tidak punya galat TLS.
inline void printTransportError(WiFiClient &) {}

// Dipanggil sebelum koneksi ditutup, karena setelah ditutup pesannya hilang.
inline void printTransportError(BearSSL::WiFiClientSecure &client) {
  char message[96];
  int code = client.getLastSSLError(message, sizeof(message));
  if (code == 0) return;
  Serial.print(F("TLS gagal (kode "));
  Serial.print(code);
  Serial.print(F("): "));
  Serial.println(message);
  Serial.print(F("  Artinya: "));
  Serial.println(tlsErrorHint(code));
}

/* ---------------- Klien https ke alamat pilihan alat ---------------- */

// Langkah jabat tangan TLS milik core (protected). Bukan salinan: fungsi yang
// sama dengan yang dipanggil WiFiClientSecure::connect(nama).
struct TlsHandshakeStep : public BearSSL::WiFiClientSecureCtx {
  static bool run(BearSSL::WiFiClientSecureCtx &context, const char *serverName) {
    return (context.*(&TlsHandshakeStep::_connectSSL))(serverName);
  }
};

/*
  Di core 3.1.2, connect(nama) mencari alamat IP-nya sendiri (selalu satu alamat,
  lihat server_addresses.h), dan connect(ip) tidak membawa nama server, sehingga
  sertifikatnya tidak bisa dicocokkan. Kelas ini melakukan persis langkah
  connect(nama), hanya alamat IP-nya dipilih alat:

    1. sambung TCP ke alamat pilihan;
    2. jabat tangan TLS dengan NAMA server. Nama itu dikirim ke server (SNI)
       dan dicocokkan dengan sertifikatnya, dengan sertifikat akar yang sama.

  Pemeriksaan sertifikat tidak berkurang: server di alamat mana pun harus
  menunjukkan sertifikat yang sah untuk nama itu.
*/
class ServerTlsClient : public BearSSL::WiFiClientSecure {
 public:
  void useAddress(uint32_t address, uint32_t connectTimeoutMs) {
    address_ = address;
    connectTimeoutMs_ = connectTimeoutMs;
  }

  // HTTPClient memakai salinan klien ini; salinannya harus tetap kelas ini.
  std::unique_ptr<WiFiClient> clone() const override {
    return std::unique_ptr<WiFiClient>(new ServerTlsClient(*this));
  }

  int connect(const char *serverName, uint16_t port) override {
    if (address_ == 0) return BearSSL::WiFiClientSecure::connect(serverName, port);
    BearSSL::WiFiClientSecureCtx &context = *static_cast<BearSSL::WiFiClientSecureCtx *>(_owned);
    context.setTimeout(connectTimeoutMs_);
    if (!context.WiFiClient::connect(IPAddress(address_), port)) return 0;
    const uint32_t startMs = millis();
    const bool connected = TlsHandshakeStep::run(context, serverName);
    Serial.print(F("Jabat tangan TLS: "));
    Serial.print((unsigned long)(millis() - startMs));
    Serial.println(connected ? F(" ms") : F(" ms (gagal)"));
    return connected ? 1 : 0;
  }
  int connect(const String &serverName, uint16_t port) override { return connect(serverName.c_str(), port); }

 private:
  uint32_t address_ = 0;
  uint32_t connectTimeoutMs_ = 5000;
};

// Bertanya ke server DNS jaringan ini (dari DHCP) dan mengambil SEMUA alamat di
// jawabannya. Pustaka bawaan hanya menyimpan satu. 0 = tidak ada jawaban.
inline uint8_t queryServerAddresses(const char *host, uint32_t timeoutMs, uint32_t *out, uint8_t outMax) {
  struct Buffers {
    uint8_t query[DNS_QUERY_MAX_BYTES];
    uint8_t answer[DNS_ANSWER_MAX_BYTES];
  };
  std::unique_ptr<Buffers> buffers(new (std::nothrow) Buffers);
  if (!buffers) return 0;
  const size_t queryLength =
    buildDnsQuery((uint16_t)RANDOM_REG32, host, buffers->query, sizeof(buffers->query));
  if (queryLength == 0) return 0;

  uint8_t count = 0;
  for (uint8_t i = 0; i < 2 && count == 0; i++) {
    const IPAddress dns = WiFi.dnsIP(i);
    if (!dns.isSet()) continue;
    WiFiUDP udp;
    if (!udp.begin((uint16_t)(49152 + (RANDOM_REG32 & 0x3FFF)))) continue;
    const bool sent = udp.beginPacket(dns, 53) && udp.write(buffers->query, queryLength) == queryLength &&
                      udp.endPacket();
    const uint32_t startMs = millis();
    while (sent && count == 0 && millis() - startMs < timeoutMs / 2) {
      if (udp.parsePacket() > 0 && udp.remoteIP() == dns && udp.remotePort() == 53) {
        const int received = udp.read(buffers->answer, sizeof(buffers->answer));
        if (received > 0) {
          count = parseDnsAddresses(buffers->query, queryLength, buffers->answer, (size_t)received, out, outMax);
        }
      }
      delay(5);
    }
    udp.stop();
  }
  return count;
}

class HttpsConnection {
 public:
  // Dipanggil sekali di setup(), sebelum Wi-Fi, saat memori masih lega.
  void begin() {
    // Tumpukan kedua BearSSL dipesan sekarang dan tidak pernah dilepas. Bila
    // baru dipesan saat kirim dan memorinya sudah terpecah-pecah, kegagalannya
    // menghentikan alat.
    stack_thunk_add_ref();

    anchors_ = new BearSSL::X509List();
    loaded_ = 0;
    for (size_t i = 0; i < TRUST_ANCHOR_COUNT; i++) {
      if (anchors_->append(TRUST_ANCHORS[i])) loaded_++;
    }
    ready_ = loaded_ == TRUST_ANCHOR_COUNT && anchors_->getCount() == TRUST_ANCHOR_COUNT;

    Serial.print(F("Sertifikat akar dimuat: "));
    Serial.print((unsigned)loaded_);
    Serial.print(F(" dari "));
    Serial.println((unsigned)TRUST_ANCHOR_COUNT);
    if (!ready_) {
      // Tidak pernah beralih ke koneksi tanpa pemeriksaan: kiriman https ditahan.
      Serial.println(F("PERINGATAN: sertifikat akar gagal dimuat. Kiriman https ditahan sampai alat restart."));
    }
  }

  bool trustAnchorsReady() const { return ready_; }
  size_t trustAnchorsLoaded() const { return loaded_; }

  // true bila ukuran rekaman TLS server di url belum diketahui. Sketsa lalu
  // memakai satu siklus ukur untuk bertanya (probe) dan mengirim di siklus
  // berikutnya, supaya satu siklus paling banyak memakai satu operasi jaringan.
  bool needsProbe(const char *url) const {
    char host[URL_HOST_MAX_LENGTH];
    uint16_t port = 443;
    if (!parseUrlHostPort(url, host, sizeof(host), port)) return false;
    return !(probeKnown_ && probePort_ == port && strcmp(book_.host, host) == 0);
  }

  // Memastikan alat punya alamat IP untuk server di url. Biasanya tanpa jaringan
  // (alamat tersimpan); DNS ditanya saat menyala, tiap satu jam, dan setelah
  // semua alamat gagal. Paling lama timeoutMs. false = nama tidak ditemukan dan
  // tidak ada alamat lama.
  bool resolve(const char *url, uint32_t timeoutMs) {
    char host[URL_HOST_MAX_LENGTH];
    uint16_t port = 443;
    if (!parseUrlHostPort(url, host, sizeof(host), port)) return false;
    const uint32_t startMs = millis();
    if (!addressLookupDue(book_, host, startMs)) return true;
    const bool otherHost = strcmp(book_.host, host) != 0;

    uint32_t found[SERVER_ADDRESS_MAX];
    uint8_t count = 0;
    IPAddress single;
    if (single.fromString(host)) {  // alamatnya memang sudah berupa IP
      found[count++] = (uint32_t)single;
    } else {
      count = queryServerAddresses(host, timeoutMs / 2, found, SERVER_ADDRESS_MAX);
      const uint32_t usedMs = millis() - startMs;
      if (count == 0 && usedMs < timeoutMs && WiFi.hostByName(host, single, timeoutMs - usedMs) == 1) {
        found[count++] = (uint32_t)single;  // jalan bawaan pustaka: satu alamat
      }
    }
    if (storeServerAddresses(book_, host, found, count, millis())) {
      if (otherHost) {
        probeKnown_ = false;
        resetTlsRecordState(records_);
      }
      printAddresses();
      return true;
    }
    if (keepOldAddresses(book_, host, millis())) {
      Serial.println(F("DNS tidak menjawab: alamat server yang tersimpan tetap dipakai."));
      return true;
    }
    Serial.println(F("Nama server tidak ditemukan (DNS)."));
    return false;
  }

  void printAddresses() const {
    Serial.print(F("Alamat server: "));
    if (book_.count == 0) Serial.print(F("belum diketahui"));
    for (uint8_t i = 0; i < book_.count; i++) {
      if (i > 0) Serial.print(F(", "));
      Serial.print(IPAddress(book_.addresses[i]));
      if (i == book_.current) Serial.print(F(" (dipakai)"));
    }
    Serial.println();
  }

  // Buffer yang akan dipakai untuk koneksi ke url. Dipakai prepare() dan juga
  // pemeriksaan memori sebelum pembaruan program (remote_maintenance.ino), jadi
  // keduanya selalu menghitung buffer yang sama.
  TlsBufferPlan bufferPlan(const char *url) const {
    TlsRecordState known = records_;
    if (needsProbe(url)) known.smallRecords = false;  // belum ditanya: anggap tidak mendukung
    return planTlsBuffersFor(known, SOLARTANK_TLS_FULL_RECEIVE_BUFFER);
  }

  // Bertanya ke server apakah mau memakai rekaman TLS kecil (MFLN), di alamat
  // yang sedang dipakai. Hasilnya disimpan per host dan port. Server yang diam
  // sampai batas waktu dihitung sebagai kegagalan alamat itu.
  // Hasil false berarti nama server tidak ditemukan (dihitung sebagai percobaan
  // gagal oleh sketsa); jawaban server yang tidak mendukung rekaman kecil, atau
  // server yang tidak menjawab, tetap true dengan buffer sedang.
  bool probe(const char *url, uint32_t dnsTimeoutMs) {
    char host[URL_HOST_MAX_LENGTH];
    uint16_t port = 443;
    if (!parseUrlHostPort(url, host, sizeof(host), port) || !resolve(url, dnsTimeoutMs)) return false;

    const uint32_t startMs = millis();
    const bool smallRecords = BearSSL::WiFiClientSecure::probeMaxFragmentLength(
      IPAddress(currentServerAddress(book_)), port, TLS_SMALL_RECORD_BYTES);
    if (probePort_ != port) resetTlsRecordState(records_);
    noteRecordAnswer(records_, smallRecords);
    probePort_ = port;
    probeKnown_ = true;
    if (!smallRecords && millis() - startMs >= TLS_PROBE_SILENT_MS) {
      Serial.println(F("Server tidak menjawab pertanyaan ukuran rekaman TLS."));
      noteAddress(false);
    }

    Serial.print(F("Server "));
    Serial.print(host);
    Serial.print(records_.smallRecords ? F(" mendukung") : F(" tidak mendukung"));
    Serial.print(F(" rekaman TLS kecil: buffer terima "));
    Serial.print((unsigned)planTlsBuffersFor(records_, SOLARTANK_TLS_FULL_RECEIVE_BUFFER).receiveBytes);
    Serial.println(F(" B."));
    return true;
  }

  // Menyiapkan klien untuk satu kiriman ke url dengan buffer dari bufferPlan().
  // Hasil false berarti memori tidak cukup: koneksi tidak dimulai dan kiriman
  // dicoba lagi nanti sesuai aturan kirim.
  bool prepare(ServerTlsClient &client, const char *url, bool verifyCertificate,
               uint32_t epochNow, unsigned long timeoutMs) {
    TlsBufferPlan plan = bufferPlan(url);
    localFailure_ = false;

    printHeap("Memori sebelum TLS");
    bool enough = enoughHeapForTls(plan, ESP.getFreeHeap(), ESP.getMaxFreeBlockSize(),
                                   SOLARTANK_TLS_HEAP_RESERVE_BYTES);
    bool lowered = noteMemoryCheck(records_, enough);
    if (!enough) {
      Serial.print(F("Kirim ditahan: memori tidak cukup untuk TLS (butuh sekitar "));
      Serial.print((unsigned)(tlsHeapNeeded(plan) + SOLARTANK_TLS_HEAP_RESERVE_BYTES));
      Serial.println(F(" B)."));
      if (lowered) {
        Serial.println(F("Buffer 16 KB tidak muat di memori alat: percobaan berikutnya kembali memakai buffer sedang."));
      }
      return false;
    }

    if (verifyCertificate) {
      client.setTrustAnchors(anchors_);
      client.setX509Time((time_t)epochNow);
    } else {
      client.setInsecure();
    }
    client.setBufferSizes(plan.receiveBytes, plan.sendBytes);
    client.useAddress(currentServerAddress(book_), timeoutMs);
    stack_thunk_repaint();  // supaya pemakaian tumpukan koneksi ini bisa diukur
    return true;
  }

  // Dipanggil bila permintaan gagal, sebelum koneksi ditutup (setelah ditutup
  // pesannya hilang). Rekaman yang lebih besar dari buffer menaikkan buffer
  // untuk percobaan berikutnya, paling banyak dua kali (512 B, sedang, 16 KB).
  void inspectFailure(BearSSL::WiFiClientSecure &client) {
    printTransportError(client);
    const int code = client.getLastSSLError();
    localFailure_ = code == TLS_ERROR_RECORD_TOO_LARGE || code == TLS_ERROR_OUT_OF_MEMORY;
    if (code != TLS_ERROR_RECORD_TOO_LARGE) return;
    noteRecordTooLarge(records_, SOLARTANK_TLS_FULL_RECEIVE_BUFFER);
    Serial.print(F("Rekaman TLS server tidak muat di buffer. Percobaan berikutnya memakai buffer terima "));
    Serial.print((unsigned)planTlsBuffersFor(records_, SOLARTANK_TLS_FULL_RECEIVE_BUFFER).receiveBytes);
    Serial.println(F(" B."));
  }

  // Dipanggil setelah permintaan selesai. reached = server menjawab, dengan kode
  // HTTP apa pun.
  void finish(bool reached) {
    printHeap("Memori sesudah TLS");
    Serial.print(F("Tumpukan BearSSL terpakai paling banyak "));
    Serial.print((unsigned)stack_thunk_get_max_usage());
    Serial.print(F(" B dari "));
    Serial.print((unsigned)TLS_SECOND_STACK_BYTES);
    Serial.println(F(" B"));
    // Rekaman yang terlalu besar atau memori yang kurang bukan salah alamatnya.
    if (localFailure_) return;
    const bool moved = noteAddress(reached);
    // Bila gagal, tanyakan ulang ukuran rekaman pada kiriman berikutnya, siapa
    // tahu servernya berubah atau jawaban tadi terganggu jaringan. Tidak perlu
    // setelah pindah alamat: servernya sama, hanya pintunya yang lain.
    if (!reached && !moved) probeKnown_ = false;
  }

 private:
  // Fungsi core untuk bertanya ukuran rekaman menunggu paling lama 5 detik per
  // langkah. Selama ini tanpa jawaban berarti alamatnya macet.
  static const uint32_t TLS_PROBE_SILENT_MS = 4500;

  // true = alat pindah ke alamat lain.
  bool noteAddress(bool reached) {
    if (!noteAddressResult(book_, reached)) return false;
    Serial.println(F("Alamat server ini gagal berturut-turut. Percobaan berikutnya memakai alamat lain."));
    printAddresses();
    return true;
  }

  BearSSL::X509List *anchors_ = nullptr;
  size_t loaded_ = 0;
  bool ready_ = false;
  ServerAddressBook book_ = {};  // alamat IP server; host-nya juga berlaku untuk ukuran rekaman
  uint16_t probePort_ = 0;
  bool probeKnown_ = false;
  bool localFailure_ = false;  // permintaan terakhir gagal karena alat sendiri, bukan servernya
  TlsRecordState records_ = {false, false, false, 0};
};

}  // namespace ftm

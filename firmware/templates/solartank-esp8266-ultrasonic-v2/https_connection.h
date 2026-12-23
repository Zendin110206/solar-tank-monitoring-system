#pragma once

/*
  Koneksi https firmware v2.

  Tugasnya: memuat sertifikat akar (trust_anchors.h) sekali saat alat menyala,
  memilih ukuran buffer TLS untuk server yang dituju, memeriksa sisa memori,
  lalu menyiapkan klien BearSSL (pustaka TLS di ESP8266) sebelum setiap kiriman.

  Berkas ini memakai pustaka ESP8266, jadi tidak bisa diuji di komputer. Semua
  keputusannya (mode koneksi, aturan jam, ukuran buffer, cukup tidaknya memori)
  ada di security_policy.h dan diuji di sana.
*/

#include <Arduino.h>
#include <ESP8266WiFi.h>
#include <StackThunk.h>
#include <WiFiClientSecure.h>

#include "ftm_v2_config.h"
#include "security_policy.h"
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
    return !(probeKnown_ && probePort_ == port && strcmp(probeHost_, host) == 0);
  }

  // Buffer yang akan dipakai untuk koneksi ke url. Dipakai prepare() dan juga
  // pemeriksaan memori sebelum pembaruan program (remote_maintenance.ino), jadi
  // keduanya selalu menghitung buffer yang sama.
  TlsBufferPlan bufferPlan(const char *url) const {
    TlsRecordState known = records_;
    if (needsProbe(url)) known.smallRecords = false;  // belum ditanya: anggap tidak mendukung
    return planTlsBuffersFor(known, SOLARTANK_TLS_FULL_RECEIVE_BUFFER);
  }

  // Bertanya ke server apakah mau memakai rekaman TLS kecil (MFLN). Alamat IP
  // dicari sendiri dengan batas waktu dnsTimeoutMs, karena fungsi bawaan core
  // menunggu DNS sampai 10 detik. Hasilnya disimpan per host dan port.
  // Hasil false berarti nama server tidak ditemukan (dihitung sebagai percobaan
  // gagal oleh sketsa); jawaban server yang tidak mendukung rekaman kecil, atau
  // server yang tidak menjawab, tetap true dengan buffer sedang.
  bool probe(const char *url, uint32_t dnsTimeoutMs) {
    char host[URL_HOST_MAX_LENGTH];
    uint16_t port = 443;
    if (!parseUrlHostPort(url, host, sizeof(host), port)) return false;

    IPAddress address;
    bool smallRecords = false;
    if (WiFi.hostByName(host, address, dnsTimeoutMs) == 1) {
      smallRecords =
        BearSSL::WiFiClientSecure::probeMaxFragmentLength(address, port, TLS_SMALL_RECORD_BYTES);
    } else {
      Serial.println(F("Nama server tidak ditemukan (DNS). Ukuran rekaman TLS ditanyakan lagi nanti."));
      return false;
    }
    if (probePort_ != port || strcmp(probeHost_, host) != 0) resetTlsRecordState(records_);
    noteRecordAnswer(records_, smallRecords);
    strncpy(probeHost_, host, sizeof(probeHost_) - 1);
    probeHost_[sizeof(probeHost_) - 1] = '\0';
    probePort_ = port;
    probeKnown_ = true;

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
  bool prepare(BearSSL::WiFiClientSecure &client, const char *url, bool verifyCertificate,
               uint32_t epochNow, unsigned long timeoutMs) {
    TlsBufferPlan plan = bufferPlan(url);
    recordPlanChanged_ = false;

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
    client.setTimeout(timeoutMs);
    stack_thunk_repaint();  // supaya pemakaian tumpukan koneksi ini bisa diukur
    return true;
  }

  // Dipanggil bila permintaan gagal, sebelum koneksi ditutup (setelah ditutup
  // pesannya hilang). Rekaman yang lebih besar dari buffer menaikkan buffer
  // untuk percobaan berikutnya, paling banyak dua kali (512 B, sedang, 16 KB).
  void inspectFailure(BearSSL::WiFiClientSecure &client) {
    printTransportError(client);
    if (client.getLastSSLError() != TLS_ERROR_RECORD_TOO_LARGE) return;
    recordPlanChanged_ = noteRecordTooLarge(records_, SOLARTANK_TLS_FULL_RECEIVE_BUFFER);
    Serial.print(F("Rekaman TLS server tidak muat di buffer. Percobaan berikutnya memakai buffer terima "));
    Serial.print((unsigned)planTlsBuffersFor(records_, SOLARTANK_TLS_FULL_RECEIVE_BUFFER).receiveBytes);
    Serial.println(F(" B."));
  }

  // Dipanggil setelah permintaan selesai, berhasil atau tidak.
  void finish(bool ok) {
    printHeap("Memori sesudah TLS");
    Serial.print(F("Tumpukan BearSSL terpakai paling banyak "));
    Serial.print((unsigned)stack_thunk_get_max_usage());
    Serial.print(F(" B dari "));
    Serial.print((unsigned)TLS_SECOND_STACK_BYTES);
    Serial.println(F(" B"));
    // Bila gagal, tanyakan ulang ukuran rekaman pada kiriman berikutnya, siapa
    // tahu servernya berubah atau jawaban tadi terganggu jaringan. Tidak perlu
    // bila sebabnya sudah jelas (rekaman terlalu besar, buffer sudah dinaikkan).
    if (!ok && !recordPlanChanged_) probeKnown_ = false;
  }

 private:
  BearSSL::X509List *anchors_ = nullptr;
  size_t loaded_ = 0;
  bool ready_ = false;
  char probeHost_[URL_HOST_MAX_LENGTH] = "";
  uint16_t probePort_ = 0;
  bool probeKnown_ = false;
  bool recordPlanChanged_ = false;
  TlsRecordState records_ = {false, false, false, 0};
};

}  // namespace ftm

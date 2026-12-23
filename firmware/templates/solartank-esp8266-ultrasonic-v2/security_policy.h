#pragma once

/*
  Aturan keamanan koneksi firmware v2.

  Berkas ini tidak memanggil fungsi Arduino, jadi semua keputusan di sini bisa
  diuji di komputer (`pnpm firmware:test`). Sketsa hanya menjalankan keputusan
  itu dengan pustaka ESP8266.

  Ringkasnya:
  - Alamat https:// selalu memeriksa sertifikat server terhadap sertifikat akar
    di trust_anchors.h. Tidak ada jalan pintas ke koneksi tanpa pemeriksaan,
    kecuali firmware sengaja dikompilasi dengan saklar lab
    SOLARTANK_TLS_INSECURE_LAB.
  - Pemeriksaan sertifikat butuh jam yang benar (sertifikat punya tanggal
    berlaku). Selama jam belum benar, bacaan tidak dikirim; pengukuran tetap
    jalan dan kiriman BOOT/CHANGE tetap menunggu.
  - http:// tanpa enkripsi tetap bisa dipakai, tetapi hanya untuk server uji di
    lab. Sketsa memberi peringatan setiap kali mengirim lewat http://.
  - Pembaruan program lewat jaringan lokal (OTA) hanya menyala bila firmware
    dikompilasi dengan kunci publik (public.key). Program baru harus
    ditandatangani kunci privat pasangannya dan dikirim dengan sandi OTA.
    Tanpa kunci publik, OTA mati dan pembaruan hanya lewat kabel USB.
*/

#include <stddef.h>
#include <stdint.h>
#include <string.h>

namespace ftm {

/* ---------------- Mode koneksi ---------------- */

enum ConnectionMode : uint8_t {
  CONNECTION_HTTPS_VERIFIED = 0,      // https://, sertifikat server diperiksa (bawaan)
  CONNECTION_HTTPS_INSECURE_LAB = 1,  // https:// tanpa pemeriksaan (hanya saklar lab)
  CONNECTION_HTTP_LAB = 2,            // http:// tanpa enkripsi, untuk server uji di lab
  CONNECTION_INVALID_URL = 3,         // alamat bukan http:// atau https://
};

// Mode hanya ditentukan oleh alamat dan saklar kompilasi. Tidak ada keadaan
// lain (misalnya kegagalan sebelumnya) yang bisa menurunkan pemeriksaan.
inline ConnectionMode connectionModeFor(const char *url, bool insecureLabBuild) {
  if (url == nullptr) return CONNECTION_INVALID_URL;
  if (strncmp(url, "https://", 8) == 0 && url[8] != '\0') {
    return insecureLabBuild ? CONNECTION_HTTPS_INSECURE_LAB : CONNECTION_HTTPS_VERIFIED;
  }
  if (strncmp(url, "http://", 7) == 0 && url[7] != '\0') return CONNECTION_HTTP_LAB;
  return CONNECTION_INVALID_URL;
}

inline const char *connectionModeName(ConnectionMode mode) {
  switch (mode) {
    case CONNECTION_HTTPS_VERIFIED:
      return "https, sertifikat diperiksa";
    case CONNECTION_HTTPS_INSECURE_LAB:
      return "https TANPA pemeriksaan sertifikat (saklar lab)";
    case CONNECTION_HTTP_LAB:
      return "http tanpa enkripsi (hanya lab)";
    default:
      return "alamat tidak dikenal";
  }
}

/* ---------------- Aturan jam ---------------- */

// Jam ESP8266 mulai dari 1 Januari 1970 setiap kali menyala, lalu diperbaiki
// lewat NTP. Waktu sebelum batas ini pasti belum disetel.
inline bool clockIsValid(uint32_t epochSeconds, uint32_t minValidEpoch) {
  return epochSeconds >= minValidEpoch;
}

enum SendGate : uint8_t {
  SEND_ALLOWED = 0,
  SEND_BLOCKED_INVALID_URL = 1,     // alamat server rusak
  SEND_BLOCKED_NO_TRUST_ANCHORS = 2,  // daftar sertifikat akar gagal dimuat
  SEND_BLOCKED_CLOCK = 3,           // jam belum benar, sertifikat tidak bisa diperiksa
};

// Diperiksa tepat sebelum menyambung ke server (setelah Wi-Fi tersambung,
// karena jam baru bisa disetel lewat jaringan). Kiriman yang ditahan di sini
// dicatat gagal oleh aturan kirim, jadi BOOT/CHANGE dicoba lagi nanti.
inline SendGate checkBeforeSend(ConnectionMode mode, uint32_t epochSeconds, uint32_t minValidEpoch,
                                bool trustAnchorsReady) {
  if (mode == CONNECTION_INVALID_URL) return SEND_BLOCKED_INVALID_URL;
  if (mode != CONNECTION_HTTPS_VERIFIED) return SEND_ALLOWED;  // tanpa sertifikat, tanpa syarat jam
  if (!trustAnchorsReady) return SEND_BLOCKED_NO_TRUST_ANCHORS;
  if (!clockIsValid(epochSeconds, minValidEpoch)) return SEND_BLOCKED_CLOCK;
  return SEND_ALLOWED;
}

inline const char *sendGateMessage(SendGate gate) {
  switch (gate) {
    case SEND_BLOCKED_INVALID_URL:
      return "alamat server harus diawali http:// atau https://";
    case SEND_BLOCKED_NO_TRUST_ANCHORS:
      return "daftar sertifikat akar gagal dimuat, sertifikat server tidak bisa diperiksa";
    case SEND_BLOCKED_CLOCK:
      return "jam alat belum disetel lewat NTP, sertifikat server belum bisa diperiksa";
    default:
      return "boleh kirim";
  }
}

/* ---------------- Arti galat TLS untuk teknisi ---------------- */

// Nomor galat dari BearSSL (bearssl_ssl.h dan bearssl_x509.h di core ESP8266).
// Sketsa memastikan nomor ini sama dengan konstanta BR_ERR_* saat kompilasi.
const int TLS_ERROR_OUT_OF_MEMORY = -1000;  // khusus pustaka ESP8266
const int TLS_ERROR_RECORD_TOO_LARGE = 6;   // BR_ERR_TOO_LARGE
const int TLS_ERROR_TIME_UNKNOWN = 53;      // BR_ERR_X509_TIME_UNKNOWN
const int TLS_ERROR_EXPIRED = 54;           // BR_ERR_X509_EXPIRED
const int TLS_ERROR_BAD_SERVER_NAME = 56;   // BR_ERR_X509_BAD_SERVER_NAME
const int TLS_ERROR_NOT_TRUSTED = 62;       // BR_ERR_X509_NOT_TRUSTED

inline const char *tlsErrorHint(int code) {
  switch (code) {
    case TLS_ERROR_OUT_OF_MEMORY:
      return "memori alat tidak cukup untuk TLS";
    case TLS_ERROR_RECORD_TOO_LARGE:
      return "rekaman TLS dari server lebih besar dari buffer terima";
    case TLS_ERROR_TIME_UNKNOWN:
    case TLS_ERROR_EXPIRED:
      return "sertifikat di luar masa berlaku, atau jam alat salah";
    case TLS_ERROR_BAD_SERVER_NAME:
      return "nama server tidak cocok dengan sertifikatnya (bisa server palsu)";
    case TLS_ERROR_NOT_TRUSTED:
      return "sertifikat server tidak berujung di sertifikat akar yang dipercaya (bisa server palsu)";
    default:
      return "lihat pesan BearSSL di atas";
  }
}

/* ---------------- Host dan port dari alamat ---------------- */

const size_t URL_HOST_MAX_LENGTH = 64;

// Mengambil nama host dan port dari alamat http(s)://host[:port]/path.
// Dipakai untuk menanyakan ukuran rekaman TLS ke server (lihat di bawah).
// Alamat dengan IPv6 ([...]) atau port yang rusak ditolak.
inline bool parseUrlHostPort(const char *url, char *host, size_t hostSize, uint16_t &port) {
  if (url == nullptr || host == nullptr || hostSize == 0) return false;
  const char *start = nullptr;
  uint16_t defaultPort = 0;
  if (strncmp(url, "https://", 8) == 0) {
    start = url + 8;
    defaultPort = 443;
  } else if (strncmp(url, "http://", 7) == 0) {
    start = url + 7;
    defaultPort = 80;
  } else {
    return false;
  }

  size_t authorityLength = strcspn(start, "/?#");
  const char *authority = start;
  // Buang "nama:sandi@" bila ada; yang dipakai bagian setelah @ terakhir.
  for (size_t i = 0; i < authorityLength; i++) {
    if (start[i] == '@') {
      authority = start + i + 1;
    }
  }
  authorityLength -= (size_t)(authority - start);
  if (authorityLength == 0 || authority[0] == '[') return false;

  size_t hostLength = authorityLength;
  uint16_t parsedPort = defaultPort;
  const char *colon = (const char *)memchr(authority, ':', authorityLength);
  if (colon != nullptr) {
    hostLength = (size_t)(colon - authority);
    const char *digits = colon + 1;
    size_t digitCount = authorityLength - hostLength - 1;
    if (digitCount == 0 || digitCount > 5) return false;
    uint32_t value = 0;
    for (size_t i = 0; i < digitCount; i++) {
      if (digits[i] < '0' || digits[i] > '9') return false;
      value = value * 10 + (uint32_t)(digits[i] - '0');
    }
    if (value == 0 || value > 65535) return false;
    parsedPort = (uint16_t)value;
  }

  if (hostLength == 0 || hostLength >= hostSize) return false;
  for (size_t i = 0; i < hostLength; i++) {
    unsigned char c = (unsigned char)authority[i];
    if (c <= ' ' || c == '@') return false;
  }
  memcpy(host, authority, hostLength);
  host[hostLength] = '\0';
  port = parsedPort;
  return true;
}

/* ---------------- Ukuran buffer TLS dan memori ---------------- */

/*
  TLS mengirim data dalam "rekaman" (potongan). Alat harus bisa menampung satu
  rekaman utuh dari server. Sebagian server mau memakai rekaman kecil bila
  diminta (MFLN, Maximum Fragment Length Negotiation); dengan server seperti itu
  buffer terima 512 byte cukup. Server lain (misalnya yang memakai pustaka TLS
  bahasa Go, umum di layanan tunnel HTTPS) tidak mendukung MFLN. Rekaman
  terbesarnya biasanya rantai sertifikat, sekitar 3 sampai 5 KB; isi jawaban
  dipotong menjadi rekaman yang lebih kecil dari itu.

  Buffer 16 KB (ukuran rekaman TLS terbesar menurut aturannya) selalu cukup,
  tetapi tidak menyisakan memori untuk pembaruan program. Karena itu alat mulai
  dengan buffer sedang (SOLARTANK_TLS_FULL_RECEIVE_BUFFER) dan baru naik ke
  16 KB bila server terbukti mengirim rekaman yang lebih besar (TlsRecordState).

  Angka biaya memori di bawah diukur dari core ESP8266 3.1.2 (sizeof struktur
  BearSSL dan konstanta di WiFiClientSecureBearSSL.cpp).
*/
const uint16_t TLS_SMALL_RECORD_BYTES = 512;
const uint32_t TLS_RECEIVE_OVERHEAD_BYTES = 325;  // tambahan per buffer terima
const uint32_t TLS_SEND_OVERHEAD_BYTES = 85;      // tambahan per buffer kirim
const uint32_t TLS_ENGINE_BYTES = 3408 + 3064;    // konteks klien TLS + pemeriksa X.509

const uint16_t TLS_LARGEST_RECORD_BYTES = 16384;  // batas ukuran rekaman menurut aturan TLS

struct TlsBufferPlan {
  uint16_t receiveBytes;
  uint16_t sendBytes;
};

inline TlsBufferPlan planTlsBuffers(bool serverAcceptsSmallRecords, uint16_t fullReceiveBytes) {
  TlsBufferPlan plan;
  plan.sendBytes = TLS_SMALL_RECORD_BYTES;  // kiriman alat kecil; dipotong-potong bila perlu
  plan.receiveBytes = serverAcceptsSmallRecords ? TLS_SMALL_RECORD_BYTES : fullReceiveBytes;
  return plan;
}

// Yang sudah diketahui alat tentang ukuran rekaman server. Disimpan di memori
// selama alat menyala.
struct TlsRecordState {
  bool smallRecords;     // server setuju memakai rekaman 512 B (MFLN)
  bool smallRefused;     // pernah setuju, tetapi tetap mengirim rekaman lebih besar
  bool largeRecords;     // server pernah mengirim rekaman yang tidak muat di buffer sedang
  uint8_t heldAttempts;  // rencana 16 KB ditolak berturut-turut karena memori kurang
};

inline void resetTlsRecordState(TlsRecordState &state) {
  state.smallRecords = false;
  state.smallRefused = false;
  state.largeRecords = false;
  state.heldAttempts = 0;
}

// Jawaban server atas pertanyaan ukuran rekaman. Server yang pernah melanggar
// jawabannya sendiri tidak dipercaya lagi, supaya alat tidak bolak-balik
// memakai buffer yang sudah terbukti terlalu kecil.
inline void noteRecordAnswer(TlsRecordState &state, bool serverAcceptsSmallRecords) {
  state.smallRecords = serverAcceptsSmallRecords && !state.smallRefused;
}

// SATU-SATUNYA tempat yang menentukan buffer untuk server ini. Dipakai saat
// mengirim bacaan, check-in, mengunduh potongan, DAN saat memeriksa apakah
// memori cukup sebelum pembaruan dimulai.
inline TlsBufferPlan planTlsBuffersFor(const TlsRecordState &state, uint16_t mediumReceiveBytes) {
  return planTlsBuffers(state.smallRecords, state.largeRecords ? TLS_LARGEST_RECORD_BYTES : mediumReceiveBytes);
}

// Dipanggil bila koneksi gagal karena rekaman server lebih besar dari buffer
// (galat 6). Naik satu tingkat: 512 B -> sedang -> 16 KB. false = sudah di
// tingkat tertinggi, tidak ada lagi yang bisa diubah.
inline bool noteRecordTooLarge(TlsRecordState &state, uint16_t mediumReceiveBytes) {
  state.heldAttempts = 0;
  if (state.smallRecords) {
    state.smallRecords = false;
    state.smallRefused = true;
    return true;
  }
  if (state.largeRecords || mediumReceiveBytes >= TLS_LARGEST_RECORD_BYTES) return false;
  state.largeRecords = true;
  return true;
}

// Server dengan rekaman besar padahal memori alat tidak cukup untuk buffer
// 16 KB: setelah beberapa kali ditahan, alat kembali mencoba buffer sedang.
// Tanpa ini alat akan diam selamanya karena satu rekaman besar yang mungkin
// hanya kebetulan. true = rencana baru saja diturunkan.
const uint8_t TLS_LARGE_PLAN_MAX_HELD = 3;

inline bool noteMemoryCheck(TlsRecordState &state, bool enough) {
  if (enough || !state.largeRecords) {
    state.heldAttempts = 0;
    return false;
  }
  if (++state.heldAttempts < TLS_LARGE_PLAN_MAX_HELD) return false;
  state.largeRecords = false;
  state.heldAttempts = 0;
  return true;
}

// Perkiraan memori yang diminta satu koneksi TLS di luar yang sudah terpakai.
inline uint32_t tlsHeapNeeded(const TlsBufferPlan &plan) {
  return (uint32_t)plan.receiveBytes + TLS_RECEIVE_OVERHEAD_BYTES + (uint32_t)plan.sendBytes +
         TLS_SEND_OVERHEAD_BYTES + TLS_ENGINE_BYTES;
}

// Kehabisan memori di tengah persiapan TLS bisa menghentikan alat. Karena itu
// koneksi baru dimulai bila sisa memori cukup dengan cadangan, dan blok
// memori terbesar cukup untuk buffer terima (buffer itu harus satu blok utuh).
inline bool enoughHeapForTls(const TlsBufferPlan &plan, uint32_t freeHeapBytes,
                             uint32_t largestFreeBlockBytes, uint32_t reserveBytes) {
  const uint32_t receiveBlock = (uint32_t)plan.receiveBytes + TLS_RECEIVE_OVERHEAD_BYTES;
  return largestFreeBlockBytes >= receiveBlock &&
         freeHeapBytes >= tlsHeapNeeded(plan) + reserveBytes;
}

/* ---------------- Pembaruan program lewat jaringan (OTA) ---------------- */

enum OtaMode : uint8_t {
  OTA_DISABLED_NO_KEY = 0,  // dikompilasi tanpa public.key: OTA mati, hanya lewat USB
  OTA_SIGNED_ONLY = 1,      // hanya program bertanda tangan, dengan sandi OTA
};

// Tidak ada mode OTA tanpa tanda tangan: tanpa kunci publik, OTA mati.
inline OtaMode otaModeForBuild(bool signingKeyPresent) {
  return signingKeyPresent ? OTA_SIGNED_ONLY : OTA_DISABLED_NO_KEY;
}

inline const char *otaModeName(OtaMode mode) {
  return mode == OTA_SIGNED_ONLY
           ? "aktif, hanya program bertanda tangan dan dengan sandi"
           : "MATI (dikompilasi tanpa public.key), pembaruan hanya lewat kabel USB";
}

// Nomor galat dari ArduinoOTA.h (ota_error_t) dan Updater.h (UPDATE_ERROR_*) di
// core ESP8266. Sketsa memastikan nomor ini sama dengan pustaka saat kompilasi.
const int OTA_ERROR_AUTH = 0;
const int OTA_ERROR_BEGIN = 1;
const int OTA_ERROR_CONNECT = 2;
const int OTA_ERROR_RECEIVE = 3;
const int OTA_ERROR_END = 4;
const int UPDATE_ERROR_SIGNATURE = 12;  // UPDATE_ERROR_SIGN

inline const char *otaErrorHint(int otaError, int updateError) {
  switch (otaError) {
    case OTA_ERROR_AUTH:
      return "sandi OTA salah, program tidak diterima";
    case OTA_ERROR_BEGIN:
      return "pembaruan tidak bisa dimulai (ukuran program atau ruang flash), program lama tetap dipakai";
    case OTA_ERROR_CONNECT:
    case OTA_ERROR_RECEIVE:
      return "koneksi ke komputer pengirim terputus, program lama tetap dipakai";
    case OTA_ERROR_END:
      return updateError == UPDATE_ERROR_SIGNATURE
               ? "program DITOLAK: tidak ditandatangani kunci pasangan public.key alat, program lama tetap dipakai"
               : "program tidak lolos pemeriksaan akhir, program lama tetap dipakai";
    default:
      return "galat OTA tidak dikenal, program lama tetap dipakai";
  }
}

}  // namespace ftm

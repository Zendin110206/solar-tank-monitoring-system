#pragma once

/*
  Jadwal ukur dan pemakaian jaringan firmware v2.

  Tujuannya: pengukuran tangki tetap berjalan tiap 20 detik walau Wi-Fi putus
  atau server lambat, macet, atau mati.

  Aturannya:
  - Jadwal ukur tetap: 0, 20, 40, 60 detik, ... sejak pengukuran pertama.
    Pengukuran yang sempat terlambat tidak menggeser jadwal berikutnya.
  - Dalam satu siklus ukur, alat memakai jaringan PALING BANYAK SATU kali,
    tepat setelah mengukur: menanyakan ukuran rekaman TLS ke server, ATAU
    satu percobaan kirim. Tidak ada lagi tiga percobaan beruntun dengan jeda
    di dalam satu siklus.
  - Percobaan yang gagal diulang di siklus berikutnya dengan jarak yang makin
    panjang (1, 2, 4 siklus, lalu paling jauh sama dengan interval tanda
    hidup), supaya server yang mati tidak dihubungi terus-menerus.
  - Wi-Fi yang putus tidak pernah ditunggu. Alat hanya memulai sambung ulang
    (tanpa menunggu) paling sering tiap 30 detik.
  - Setiap langkah jaringan punya batas waktu. Lama terburuk satu operasi
    dihitung dari batas itu, sehingga keterlambatan pengukuran terburuk bisa
    diketahui sebelum alat dipasang.
  - Operasi jaringan hanya dimulai bila, walau berjalan sampai batasnya, tidak
    membuat pengukuran berikutnya lebih terlambat dari angka terburuk itu.
    Siklus yang pengukurannya sudah terlambat tidak memakai jaringan.

  Berkas ini tidak memanggil fungsi Arduino, jadi bisa diuji di komputer.
  Waktu memakai millis() dalam milidetik; perbandingan memakai selisih,
  sehingga tetap benar saat millis() kembali ke nol (kira-kira tiap 49 hari).
*/

#include <stdint.h>

#include "security_policy.h"

namespace ftm {

/* ---------------- Jadwal ukur tetap ---------------- */

struct SampleSchedule {
  bool started;        // sudah ada pengukuran sejak alat menyala
  uint32_t nextDueMs;  // waktu pengukuran berikutnya menurut jadwal
};

inline void resetSampleSchedule(SampleSchedule &schedule) {
  schedule.started = false;
  schedule.nextDueMs = 0;
}

// Selisih bertanda supaya tetap benar saat millis() kembali ke nol.
inline bool timeReached(uint32_t nowMs, uint32_t targetMs) {
  return (int32_t)(nowMs - targetMs) >= 0;
}

inline bool sampleDue(const SampleSchedule &schedule, uint32_t nowMs) {
  return !schedule.started || timeReached(nowMs, schedule.nextDueMs);
}

struct SampleStart {
  uint32_t lateMs;       // seberapa terlambat pengukuran ini dari jadwalnya
  uint32_t missedSlots;  // jadwal yang terlewat seluruhnya (seharusnya selalu 0)
};

// Dipanggil saat pengukuran dimulai (sampleDue sudah true). Jadwal berikutnya
// dihitung dari jadwal, bukan dari waktu sekarang, jadi keterlambatan satu
// pengukuran tidak menumpuk ke pengukuran sesudahnya.
inline SampleStart startSample(SampleSchedule &schedule, uint32_t nowMs, uint32_t intervalMs) {
  SampleStart result = {0, 0};
  if (!schedule.started || intervalMs == 0) {
    schedule.started = true;
    schedule.nextDueMs = nowMs + intervalMs;
    return result;
  }
  result.lateMs = nowMs - schedule.nextDueMs;
  result.missedSlots = result.lateMs / intervalMs;
  schedule.nextDueMs += (result.missedSlots + 1) * intervalMs;
  return result;
}

/* ---------------- Batas waktu langkah jaringan ---------------- */

/*
  Langkah yang bisa menahan program (angka dari core ESP8266 3.1.2):

  Satu percobaan kirim:
    1. mencari alamat IP server (DNS), dibatasi dnsTimeoutMs oleh sketsa;
    2. sambung TCP, dibatasi httpStepTimeoutMs (ServerTlsClient);
    3. jabat tangan TLS (khusus https), dibatasi 15 detik. Angka ini tetap di
       core: setTimeout() dari luar tidak sampai ke klien TLS di dalamnya.
       Batas yang longgar ini memang dibutuhkan: di alat sungguhan satu operasi
       (langkah 1-6) biasanya butuh 5 sampai 10 detik;
    4. mengirim permintaan, paling sedikit 5 detik (tetap di core setelah
       jabat tangan), 5. menunggu jawaban, 6. membaca isi jawaban, dibatasi
       httpStepTimeoutMs.
    Untuk http:// lab tidak ada langkah 3, tetapi rumus yang sama dipakai
    sebagai batas atas.

  Tanya ukuran rekaman TLS (probe MFLN, lihat security_policy.h):
    DNS (dnsTimeoutMs), lalu fungsi bawaan core yang memakai batas tetap:
    sambung paling lama 5 detik dan setiap pembacaan jawaban paling lama
    5 detik. Server yang diam dihentikan setelah pembacaan pertama.

  Server yang macet (berhenti menjawab) hanya menahan SATU langkah sampai
  batasnya, lalu percobaan berakhir. Angka terburuk di bawah berlaku untuk
  server yang menahan SETIAP langkah hampir sampai batasnya.
*/
const uint32_t TLS_HANDSHAKE_CORE_LIMIT_MS = 15000;
const uint32_t TLS_WRITE_CORE_LIMIT_MS = 5000;
const uint32_t TLS_PROBE_CORE_LIMIT_MS = 10000;

struct NetworkLimits {
  uint32_t dnsTimeoutMs;
  uint32_t httpStepTimeoutMs;
};

// Batas langkah mengirim: core memakai 5 detik setelah jabat tangan TLS, dan
// pustaka HTTP memakai httpStepTimeoutMs. Yang dihitung yang lebih lama.
inline uint32_t sendStepLimitMs(const NetworkLimits &limits) {
  return limits.httpStepTimeoutMs > TLS_WRITE_CORE_LIMIT_MS ? limits.httpStepTimeoutMs : TLS_WRITE_CORE_LIMIT_MS;
}

inline uint32_t sendWorstCaseMs(const NetworkLimits &limits) {
  const uint32_t connect = limits.httpStepTimeoutMs;
  const uint32_t waitAndRead = 2 * limits.httpStepTimeoutMs;
  return limits.dnsTimeoutMs + connect + TLS_HANDSHAKE_CORE_LIMIT_MS + sendStepLimitMs(limits) + waitAndRead;
}

inline uint32_t probeWorstCaseMs(const NetworkLimits &limits) {
  return limits.dnsTimeoutMs + TLS_PROBE_CORE_LIMIT_MS;
}

inline uint32_t worstOperationMs(const NetworkLimits &limits) {
  uint32_t send = sendWorstCaseMs(limits);
  uint32_t probe = probeWorstCaseMs(limits);
  return send > probe ? send : probe;
}

// Keterlambatan terburuk pengukuran berikutnya bila satu operasi jaringan
// berjalan sampai batasnya tepat setelah pengukuran. 0 = selalu tepat waktu.
inline uint32_t worstMeasurementDelayMs(uint32_t operationWorstMs, uint32_t sampleIntervalMs,
                                        uint32_t measurementMs) {
  uint32_t available = sampleIntervalMs > measurementMs ? sampleIntervalMs - measurementMs : 0;
  return operationWorstMs > available ? operationWorstMs - available : 0;
}

// true bila operasi jaringan yang dimulai sekarang, walau berjalan sampai
// batasnya, tidak membuat pengukuran berikutnya lebih terlambat dari
// allowedDelayMs (= worstMeasurementDelayMs untuk operasi terburuk). Siklus yang
// pengukurannya sudah terlambat tidak memulai operasi baru, jadi keterlambatan
// tidak bisa menumpuk dari satu operasi ke operasi berikutnya.
inline bool operationFits(uint32_t nowMs, uint32_t nextSampleDueMs, uint32_t operationWorstMs,
                          uint32_t allowedDelayMs) {
  return (int32_t)(nowMs + operationWorstMs - nextSampleDueMs) <= (int32_t)allowedDelayMs;
}

// Lama satu pengukuran paling lama: setiap pantulan menunggu gema sampai batas
// waktunya (pulseIn), lalu jeda antarpantulan.
inline uint32_t measurementWorstCaseMs(uint8_t echoSamples, uint32_t echoTimeoutUs, uint32_t gapMs) {
  return (uint32_t)echoSamples * ((echoTimeoutUs + 999UL) / 1000UL + gapMs);
}

/* ---------------- Percobaan ulang lintas siklus ---------------- */

struct RetryState {
  uint8_t consecutiveFailures;  // percobaan kirim gagal berturut-turut
  uint8_t cyclesToWait;         // siklus ukur yang dilewati sebelum mencoba lagi
};

inline void resetRetry(RetryState &retry) {
  retry.consecutiveFailures = 0;
  retry.cyclesToWait = 0;
}

// Jarak terjauh antarpercobaan, dalam siklus ukur: sama dengan interval tanda
// hidup (bawaan 120 / 20 = 6 siklus), minimal 1.
inline uint8_t maxRetrySpacingCycles(uint32_t heartbeatIntervalMs, uint32_t sampleIntervalMs) {
  if (sampleIntervalMs == 0) return 1;
  uint32_t cycles = heartbeatIntervalMs / sampleIntervalMs;
  if (cycles < 1) return 1;
  if (cycles > 255) return 255;
  return (uint8_t)cycles;
}

// Jarak ke percobaan berikutnya setelah sejumlah kegagalan: 1, 2, 4, 8, ...
// siklus, paling jauh maxSpacing.
inline uint8_t retrySpacingCycles(uint8_t failures, uint8_t maxSpacing) {
  if (maxSpacing < 1) maxSpacing = 1;
  uint32_t spacing = 1;
  for (uint8_t i = 1; i < failures && spacing < maxSpacing; i++) spacing *= 2;
  return spacing > maxSpacing ? maxSpacing : (uint8_t)spacing;
}

// Dipanggil tepat sekali di setiap siklus ukur, dengan atau tanpa kiriman.
// true = siklus ini boleh mencoba kirim.
inline bool retryAllowsThisCycle(RetryState &retry) {
  if (retry.cyclesToWait > 0) {
    retry.cyclesToWait--;
    return false;
  }
  return true;
}

// Dipanggil setelah satu percobaan kirim (bukan setelah tanya ukuran rekaman,
// dan bukan saat kiriman ditahan tanpa memakai jaringan).
inline void recordSendAttempt(RetryState &retry, bool ok, uint8_t maxSpacing) {
  if (ok) {
    resetRetry(retry);
    return;
  }
  if (retry.consecutiveFailures < 255) retry.consecutiveFailures++;
  retry.cyclesToWait = (uint8_t)(retrySpacingCycles(retry.consecutiveFailures, maxSpacing) - 1);
}

/* ---------------- Langkah jaringan dalam satu siklus ---------------- */

enum NetworkStep : uint8_t {
  NET_SEND = 0,         // satu percobaan kirim
  NET_PROBE_FIRST = 1,  // tanya ukuran rekaman TLS dulu; kirim di siklus berikutnya
  NET_WAIT_WIFI = 2,    // Wi-Fi belum tersambung: tanpa jaringan
  NET_HELD = 3,         // ditahan aturan keamanan (jam, sertifikat akar, alamat)
  NET_WAIT_RETRY = 4,   // menunggu giliran percobaan ulang
  NET_WAIT_TIME = 5,    // pengukuran siklus ini terlambat: operasi tidak muat sebelum jadwal berikutnya
};

// timeFits = operationFits() untuk operasi yang akan dipakai (probe bila
// probeNeeded, kirim bila tidak).
inline NetworkStep planNetworkStep(bool wifiConnected, SendGate gate, bool retryAllowed,
                                   bool probeNeeded, bool timeFits) {
  if (!wifiConnected) return NET_WAIT_WIFI;
  if (gate != SEND_ALLOWED) return NET_HELD;
  if (!retryAllowed) return NET_WAIT_RETRY;
  if (!timeFits) return NET_WAIT_TIME;
  if (probeNeeded) return NET_PROBE_FIRST;
  return NET_SEND;
}

/* ---------------- Sambung ulang Wi-Fi tanpa menunggu ---------------- */

struct WifiReconnect {
  bool started;          // sudah pernah memulai sambung sejak menyala atau sejak diganti
  uint32_t lastStartMs;  // kapan terakhir memulai sambung
};

inline void resetWifiReconnect(WifiReconnect &wifi) {
  wifi.started = false;
  wifi.lastStartMs = 0;
}

// true = sekarang saatnya memulai sambung ulang (WiFi.begin, tanpa menunggu).
inline bool shouldStartWifiConnect(WifiReconnect &wifi, bool connected, bool ssidSet,
                                   uint32_t nowMs, uint32_t retryIntervalMs) {
  if (connected || !ssidSet) return false;
  if (wifi.started && (uint32_t)(nowMs - wifi.lastStartMs) < retryIntervalMs) return false;
  wifi.started = true;
  wifi.lastStartMs = nowMs;
  return true;
}

}  // namespace ftm

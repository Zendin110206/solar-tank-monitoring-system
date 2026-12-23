#pragma once

// Model waktu alat dan server untuk scenario_simulator.cpp.
//
// Keputusan alat memakai header firmware yang SAMA dengan sketsa
// (report_policy.h, network_schedule.h, security_policy.h, payload_v1.h).
// Yang dibuat-buat di sini hanya lama dan hasil setiap operasi jaringan, dan
// perkiraan byte di jaringan. Semua angka anggapan diberi nama dan penjelasan.

#include <cstdint>
#include <string>

#include "arduino_shim.h"
#include "ftm_v2_config.h"
#include "measurement_filter.h"
#include "network_schedule.h"
#include "payload_v1.h"
#include "tank_geometry.h"

namespace sim {

using namespace ftm;

const NetworkLimits LIMITS = {SOLARTANK_DNS_TIMEOUT_MS, SOLARTANK_HTTP_STEP_TIMEOUT_MS};
const uint32_t MEASUREMENT_MS = measurementWorstCaseMs(SOLARTANK_ECHO_SAMPLES, 30000, 30);

/* ---------------- Anggapan lama operasi ---------------- */

// Pembagian per langkah adalah anggapan, tetapi jumlahnya (5,65 detik) dicocokkan
// dengan satu alat sungguhan (22 Desember 2026): dengan pengukuran tiap 5 detik,
// permintaannya datang tiap 10 detik, bukan tiap 5 detik. Jadi satu operasi
// melewati satu jadwal ukur dan selesai sebelum jadwal berikutnya.
const uint32_t NORMAL_DNS_MS = 50;     // jawaban DNS dari cache router
const uint32_t NORMAL_TCP_MS = 100;    // sambung TCP
const uint32_t NORMAL_TLS_MS = 4500;   // jabat tangan TLS dengan pemeriksaan sertifikat
const uint32_t NORMAL_HTTP_MS = 1000;  // kirim permintaan sampai jawaban selesai dibaca
const uint32_t NORMAL_PROBE_MS = 400;  // tanya ukuran rekaman TLS
const uint32_t CORE_PROBE_STEP_MS = 5000;  // batas tetap fungsi probe di core 3.1.2
const uint32_t WIFI_RECONNECT_MS = 8000;   // Wi-Fi tersambung lagi setelah titik akses kembali

/* ---------------- Perkiraan byte (bukan hasil ukur) ---------------- */

// Satu koneksi TLS baru (tanpa pemakaian ulang sesi): ClientHello, rantai dua
// sertifikat server sekitar 4 KB, pertukaran kunci, penutup, dan kepala TCP/IP.
const uint32_t EST_TLS_HANDSHAKE_BYTES = 5500;
const uint32_t EST_HTTP_RESPONSE_BYTES = 800;  // kepala jawaban + isi JSON pendek
const uint32_t EST_TLS_RECORD_OVERHEAD = 29;   // per rekaman data (kepala + nonce + tag AES-GCM)
const uint32_t EST_PROBE_BYTES = 5000;         // ClientHello + jawaban server sampai dihentikan
const uint32_t EST_UNANSWERED_TCP_BYTES = 200; // percobaan sambung yang tidak dijawab
const uint32_t EST_HUNG_TLS_BYTES = 400;       // TCP + ClientHello ke server yang diam

// Kepala permintaan HTTP persis seperti ESP8266HTTPClient 3.1.2, dengan nama
// server dan kunci perangkat contoh (panjang kunci sama dengan kunci buatan server).
inline uint32_t requestHeaderBytes(uint32_t payloadBytes) {
  const std::string key(47, 'k');
  std::string header = "POST /api/ingest HTTP/1.1\r\nHost: api.example.test\r\n";
  header += "User-Agent: ESP8266HTTPClient\r\n";
  header += "Accept-Encoding: identity;q=1,chunked;q=0.1,*;q=0\r\nConnection: close\r\n";
  header += "Content-Type: application/json\r\nX-Device-Id: demo-tph-01\r\n";
  header += "X-Api-Key: " + key + "\r\nX-Device-Key: " + key + "\r\n";
  header += "Content-Length: " + std::to_string(payloadBytes) + "\r\n\r\n";
  return static_cast<uint32_t>(header.size());
}

inline uint32_t estimatedFullExchangeBytes(uint32_t payloadBytes) {
  const uint32_t request = requestHeaderBytes(payloadBytes) + payloadBytes;
  const uint32_t records = (request + 511) / 512;  // buffer kirim 512 B
  return EST_TLS_HANDSHAKE_BYTES + request + records * EST_TLS_RECORD_OVERHEAD +
         EST_HTTP_RESPONSE_BYTES;
}

// Isi kiriman persis seperti alat (pembentuk payload kontrak v1 yang sama).
inline uint32_t payloadBytesFor(const TankGeometry &tank, const LevelReading &level,
                                const EchoSummary &echo, uint32_t epoch) {
  PayloadInputs in;
  in.deviceId = "demo-tph-01";
  in.deviceLabel = "NodeMCU Ultrasonic Demo";
  in.expectedReportIntervalSec = SOLARTANK_HEARTBEAT_INTERVAL_MS / 1000UL;
  in.timestamp = epoch;
  in.siteCode = "CONTOH-SATU";
  in.siteName = "STO Contoh Satu";
  in.areaLabel = "Area Contoh";
  in.regionalLabel = "TREG 5";
  in.wilayahLabel = "TIF 3";
  in.latitude = 0.0f;
  in.longitude = 0.0f;
  in.tankShape = "rectangular";
  in.capacityLiter = tank.capacityLiter;
  in.lengthCm = tank.lengthCm;
  in.widthCm = tank.widthCm;
  in.heightCm = tank.heightCm;
  in.diameterCm = tank.diameterCm;
  in.sensorMountHeightCm = tank.sensorTopOffsetCm;
  in.lowLevelPercent = 30.0f;
  in.criticalLevelPercent = 15.0f;
  in.consumptionLiterPerHour = 25.0f;
  in.distanceRawCm = level.distanceRawCm;
  in.distanceCm = level.distanceCm;
  in.fuelHeightCm = level.fuelHeightCm;
  in.volumeLiter = level.volumeLiter;
  in.fillPercent = level.fillPercent;
  in.batteryVoltage = 3.70f;
  in.rssi = -61;
  in.ip = "192.0.2.10";
  in.ultraValidSamples = echo.validSamples;
  in.ultraTimeoutSamples = echo.timeoutSamples;
  in.ultraOutOfRangeSamples = echo.outOfRangeSamples;
  return buildContractV1Payload(in).length();
}

/* ---------------- Keadaan server ---------------- */

enum ServerState : uint8_t {
  SERVER_UP,           // normal
  SERVER_UNREACHABLE,  // mati: sambung TCP tidak pernah dijawab
  SERVER_HUNG,         // macet: menerima sambungan, lalu diam
  SERVER_SLOW,         // menjawab permintaan setelah responseDelayMs
  SERVER_STALLING,     // menahan SETIAP langkah hampir sampai batasnya, lalu menjawab
};

struct ServerCondition {
  ServerState state;
  uint32_t responseDelayMs;  // hanya untuk SERVER_SLOW
};

inline bool serverDelivers(const ServerCondition &server, uint32_t httpStepTimeoutMs) {
  if (server.state == SERVER_UP || server.state == SERVER_STALLING) return true;
  return server.state == SERVER_SLOW && server.responseDelayMs < httpStepTimeoutMs;
}

struct Operation {
  uint32_t durationMs;
  bool ok;
  uint32_t requestBytesSent;  // isi kiriman yang benar-benar keluar dari alat
  uint32_t estimatedBytes;    // perkiraan seluruh byte di jaringan
};

// Satu percobaan kirim dengan batas langkah httpStepTimeoutMs.
inline Operation sendAttempt(const ServerCondition &server, uint32_t dnsTimeoutMs,
                             uint32_t httpStepTimeoutMs, uint32_t payloadBytes) {
  const uint32_t normal = NORMAL_DNS_MS + NORMAL_TCP_MS + NORMAL_TLS_MS + NORMAL_HTTP_MS;
  const uint32_t full = estimatedFullExchangeBytes(payloadBytes);
  switch (server.state) {
    case SERVER_UP:
      return {normal, true, payloadBytes, full};
    case SERVER_UNREACHABLE:
      return {NORMAL_DNS_MS + httpStepTimeoutMs, false, 0, EST_UNANSWERED_TCP_BYTES};
    case SERVER_HUNG:  // diam di tengah jabat tangan TLS
      return {NORMAL_DNS_MS + NORMAL_TCP_MS + TLS_HANDSHAKE_CORE_LIMIT_MS, false, 0, EST_HUNG_TLS_BYTES};
    case SERVER_SLOW:
      if (server.responseDelayMs < httpStepTimeoutMs) {
        return {normal + server.responseDelayMs, true, payloadBytes, full};
      }
      return {NORMAL_DNS_MS + NORMAL_TCP_MS + NORMAL_TLS_MS + httpStepTimeoutMs, false,
              payloadBytes, full - EST_HTTP_RESPONSE_BYTES};
    case SERVER_STALLING:
    default:
      // Setiap langkah berhenti 1 ms sebelum batasnya: DNS, sambung, jabat
      // tangan TLS, kirim, tunggu, baca.
      return {sendWorstCaseMs({dnsTimeoutMs, httpStepTimeoutMs}) - 6, true, payloadBytes, full};
  }
}

// Tanya ukuran rekaman TLS (probe MFLN): batas core tetap 5 s sambung + 5 s baca.
inline Operation probeAttempt(const ServerCondition &server, uint32_t dnsTimeoutMs) {
  switch (server.state) {
    case SERVER_UNREACHABLE:
      return {NORMAL_DNS_MS + CORE_PROBE_STEP_MS, true, 0, EST_UNANSWERED_TCP_BYTES};
    case SERVER_HUNG:
      return {NORMAL_DNS_MS + NORMAL_TCP_MS + CORE_PROBE_STEP_MS, true, 0, EST_HUNG_TLS_BYTES};
    case SERVER_STALLING:
      return {(dnsTimeoutMs - 1) + 2 * (CORE_PROBE_STEP_MS - 1), true, 0, EST_PROBE_BYTES};
    default:
      return {NORMAL_DNS_MS + NORMAL_PROBE_MS, true, 0, EST_PROBE_BYTES};
  }
}

/* ---------------- Model firmware sebelum paket ini (pembanding) ---------------- */

// Perilaku c20de1f: tiga percobaan beruntun dalam satu siklus dengan jeda
// 1,2 / 2,4 / 3,6 s, batas HTTP/TLS 15 s, DNS bawaan pustaka, Wi-Fi ditunggu
// sampai 15 s, dan probe ditanyakan lagi setelah setiap kiriman gagal.
const uint32_t LEGACY_HTTP_TIMEOUT_MS = 15000;
const uint32_t LEGACY_DNS_TIMEOUT_MS = 10000;
const uint32_t LEGACY_WIFI_WAIT_MS = 15000;
const uint32_t LEGACY_RETRY_COUNT = 3;
const uint32_t LEGACY_RETRY_DELAY_MS = 1200;

}  // namespace sim

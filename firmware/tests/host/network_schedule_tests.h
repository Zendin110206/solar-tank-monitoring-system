#pragma once

// Tes jadwal ukur dan pemakaian jaringan (network_schedule.h). Dipanggil dari
// firmware_tests.cpp.

#include "ftm_v2_config.h"
#include "network_schedule.h"
#include "test_support.h"

namespace networktests {

using namespace ftm;

const NetworkLimits DEFAULT_LIMITS = {SOLARTANK_DNS_TIMEOUT_MS, SOLARTANK_HTTP_STEP_TIMEOUT_MS};

inline void testFixedSampleSchedule() {
  SampleSchedule schedule;
  resetSampleSchedule(schedule);
  CHECK(sampleDue(schedule, 5000));  // pengukuran pertama langsung

  SampleStart first = startSample(schedule, 5000, 20000);
  CHECK_EQ(first.lateMs, 0u);
  CHECK_EQ(schedule.nextDueMs, 25000u);
  CHECK(!sampleDue(schedule, 24999));
  CHECK(sampleDue(schedule, 25000));

  // Terlambat 7,3 detik karena satu operasi jaringan: jadwal berikutnya tetap
  // di kelipatan 20 detik, bukan 20 detik setelah pengukuran terlambat ini.
  SampleStart late = startSample(schedule, 32300, 20000);
  CHECK_EQ(late.lateMs, 7300u);
  CHECK_EQ(late.missedSlots, 0u);
  CHECK_EQ(schedule.nextDueMs, 45000u);

  // Terlambat lebih dari satu interval: satu jadwal terlewat dan dihitung.
  SampleStart veryLate = startSample(schedule, 70000, 20000);
  CHECK_EQ(veryLate.lateMs, 25000u);
  CHECK_EQ(veryLate.missedSlots, 1u);
  CHECK_EQ(schedule.nextDueMs, 85000u);

  // millis() kembali ke nol: jadwal tetap berjalan.
  SampleSchedule wrap;
  resetSampleSchedule(wrap);
  startSample(wrap, 0xFFFFF000u, 20000);
  CHECK(!sampleDue(wrap, 0xFFFFFFFFu));
  CHECK(!sampleDue(wrap, 0x00003000u));
  CHECK(sampleDue(wrap, 0xFFFFF000u + 20000u));
  SampleStart wrapStart = startSample(wrap, 0xFFFFF000u + 20000u, 20000);
  CHECK_EQ(wrapStart.lateMs, 0u);

  // Interval berubah lewat SAMPLE: jadwal dimulai ulang dari pengukuran berikutnya.
  resetSampleSchedule(schedule);
  CHECK(sampleDue(schedule, 85001));
}

inline void testWorstCaseNumbers() {
  // DNS 2 + sambung 5 + jabat tangan TLS 15 (batas tetap core) + kirim 5 + tunggu 5 + baca 5.
  CHECK_EQ(sendWorstCaseMs(DEFAULT_LIMITS), 37000u);
  // Langkah kirim tidak bisa lebih singkat dari 5 detik (juga batas tetap core).
  CHECK_EQ(sendWorstCaseMs({2000, 3000}), 2000u + 3000u + 15000u + 5000u + 2u * 3000u);
  CHECK_EQ(sendWorstCaseMs({2000, 10000}), 2000u + 10000u + 15000u + 10000u + 2u * 10000u);
  CHECK_EQ(probeWorstCaseMs(DEFAULT_LIMITS), 12000u);  // 2 + 10 detik
  CHECK_EQ(worstOperationMs(DEFAULT_LIMITS), 37000u);
  CHECK_EQ(measurementWorstCaseMs(5, 30000, 30), 300u);
  CHECK_EQ(measurementWorstCaseMs(5, 30001, 30), 305u);  // dibulatkan ke atas

  const uint32_t measurement = measurementWorstCaseMs(SOLARTANK_ECHO_SAMPLES, 30000, 30);
  CHECK_EQ(worstMeasurementDelayMs(27000, 20000, measurement), 7300u);
  CHECK_EQ(worstMeasurementDelayMs(12000, 20000, measurement), 0u);
  CHECK_EQ(worstMeasurementDelayMs(19700, 20000, measurement), 0u);
  CHECK_EQ(worstMeasurementDelayMs(19701, 20000, measurement), 1u);
  CHECK_EQ(worstMeasurementDelayMs(1000, 200, 300), 1000u);

  // Dengan nilai bawaan, operasi terburuk lebih pendek dari dua interval ukur,
  // jadi tidak ada jadwal ukur yang terlewat seluruhnya.
  CHECK(worstOperationMs(DEFAULT_LIMITS) + measurement < 2u * SOLARTANK_SAMPLE_INTERVAL_MS);
}

inline void testRetrySpacing() {
  CHECK_EQ(maxRetrySpacingCycles(120000, 20000), 6);
  CHECK_EQ(maxRetrySpacingCycles(20000, 20000), 1);
  CHECK_EQ(maxRetrySpacingCycles(10000, 20000), 1);
  CHECK_EQ(maxRetrySpacingCycles(120000, 0), 1);
  CHECK_EQ(maxRetrySpacingCycles(600000, 1000), 255);

  CHECK_EQ(retrySpacingCycles(0, 6), 1);
  CHECK_EQ(retrySpacingCycles(1, 6), 1);
  CHECK_EQ(retrySpacingCycles(2, 6), 2);
  CHECK_EQ(retrySpacingCycles(3, 6), 4);
  CHECK_EQ(retrySpacingCycles(4, 6), 6);
  CHECK_EQ(retrySpacingCycles(200, 6), 6);
  CHECK_EQ(retrySpacingCycles(5, 0), 1);

  // Server mati terus: percobaan terjadi di siklus 0, 1, 3, 7, 13, 19, 25, ...
  RetryState retry;
  resetRetry(retry);
  std::string attempts;
  for (int cycle = 0; cycle < 26; cycle++) {
    if (retryAllowsThisCycle(retry)) {
      attempts += std::to_string(cycle) + ",";
      recordSendAttempt(retry, false, 6);
    }
  }
  CHECK_EQ(attempts, std::string("0,1,3,7,13,19,25,"));

  // Satu kiriman sukses mengembalikan ke percobaan di setiap siklus.
  recordSendAttempt(retry, true, 6);
  CHECK_EQ(retry.consecutiveFailures, 0);
  CHECK(retryAllowsThisCycle(retry));
  CHECK(retryAllowsThisCycle(retry));
}

inline void testNetworkStepOrder() {
  // Wi-Fi putus: tidak memakai jaringan apa pun.
  CHECK_EQ(planNetworkStep(false, SEND_ALLOWED, true, false, true), NET_WAIT_WIFI);
  CHECK_EQ(planNetworkStep(false, SEND_BLOCKED_CLOCK, true, true, true), NET_WAIT_WIFI);
  // Aturan keamanan (jam, sertifikat akar, alamat) menang atas percobaan ulang.
  CHECK_EQ(planNetworkStep(true, SEND_BLOCKED_CLOCK, true, false, true), NET_HELD);
  CHECK_EQ(planNetworkStep(true, SEND_BLOCKED_NO_TRUST_ANCHORS, true, true, true), NET_HELD);
  CHECK_EQ(planNetworkStep(true, SEND_BLOCKED_INVALID_URL, false, false, true), NET_HELD);
  CHECK_EQ(planNetworkStep(true, SEND_ALLOWED, false, true, true), NET_WAIT_RETRY);
  CHECK_EQ(planNetworkStep(true, SEND_ALLOWED, true, false, false), NET_WAIT_TIME);
  CHECK_EQ(planNetworkStep(true, SEND_ALLOWED, true, true, false), NET_WAIT_TIME);
  // Satu operasi per siklus: tanya ukuran rekaman TLS dulu, kirim di siklus berikutnya.
  CHECK_EQ(planNetworkStep(true, SEND_ALLOWED, true, true, true), NET_PROBE_FIRST);
  CHECK_EQ(planNetworkStep(true, SEND_ALLOWED, true, false, true), NET_SEND);
}

inline void testOperationFits() {
  const uint32_t worst = sendWorstCaseMs(DEFAULT_LIMITS);                    // 37 000
  const uint32_t allowed = worstMeasurementDelayMs(worst, 20000, 300);       // 17 300
  // Pengukuran tepat waktu (jadwal 20 000, selesai 20 300): operasi boleh mulai.
  CHECK(operationFits(20300, 40000, worst, allowed));
  CHECK(operationFits(20100, 40000, worst, allowed));
  // Pengukuran terlambat 17,3 s karena operasi sebelumnya: tidak boleh menumpuk.
  CHECK(!operationFits(37600, 40000, worst, allowed));
  CHECK(!operationFits(20301, 40000, worst, allowed));
  // Probe (12 s) masih muat walau pengukuran sedikit terlambat.
  CHECK(operationFits(27600, 40000, probeWorstCaseMs(DEFAULT_LIMITS), allowed));
  // millis() kembali ke nol.
  CHECK(operationFits(0xFFFFFFF0u, 0xFFFFFFF0u + 19700u, worst, allowed));
  CHECK(!operationFits(0xFFFFFFF0u + 8000u, 0xFFFFFFF0u + 19700u, worst, allowed));
}

inline void testWifiReconnectNeverWaits() {
  WifiReconnect wifi;
  resetWifiReconnect(wifi);
  CHECK(!shouldStartWifiConnect(wifi, true, true, 1000, 30000));   // sudah tersambung
  CHECK(!shouldStartWifiConnect(wifi, false, false, 1000, 30000)); // SSID kosong
  CHECK(shouldStartWifiConnect(wifi, false, true, 1000, 30000));   // mulai sambung
  CHECK(!shouldStartWifiConnect(wifi, false, true, 30999, 30000)); // belum 30 detik
  CHECK(shouldStartWifiConnect(wifi, false, true, 31000, 30000));
  CHECK_EQ(wifi.lastStartMs, 31000u);

  // Perintah WIFI/PASS: sambung ulang langsung di putaran berikutnya.
  resetWifiReconnect(wifi);
  CHECK(shouldStartWifiConnect(wifi, false, true, 31001, 30000));

  // millis() kembali ke nol.
  resetWifiReconnect(wifi);
  CHECK(shouldStartWifiConnect(wifi, false, true, 0xFFFFFF00u, 30000));
  CHECK(!shouldStartWifiConnect(wifi, false, true, 0x00000100u, 30000));
  CHECK(shouldStartWifiConnect(wifi, false, true, 0xFFFFFF00u + 30000u, 30000));
}

inline void runAll() {
  testFixedSampleSchedule();
  testWorstCaseNumbers();
  testRetrySpacing();
  testNetworkStepOrder();
  testOperationFits();
  testWifiReconnectNeverWaits();
}

}  // namespace networktests

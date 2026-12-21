#pragma once

// Alat tiruan untuk scenario_simulator.cpp: hasil per skenario dan cara alat
// memakai jaringan, baik menurut aturan sekarang (network_schedule.h) maupun
// menurut firmware sebelumnya (pembanding).

#include <algorithm>
#include <cstdint>
#include <cstring>
#include <vector>

#include "network_schedule.h"
#include "remote_maintenance.h"
#include "report_policy.h"
#include "scenario_list.h"
#include "security_policy.h"
#include "simulator_model.h"

namespace sim {

const uint32_t SAMPLE_MS = SOLARTANK_SAMPLE_INTERVAL_MS;
const uint8_t MAX_SPACING = maxRetrySpacingCycles(SOLARTANK_HEARTBEAT_INTERVAL_MS, SAMPLE_MS);
// Laporan check-in kira-kira 260 B; potongan 8 KB butuh waktu kirim dan tulis
// flash tambahan (anggapan, sama sifatnya dengan angka di simulator_model.h).
const uint32_t CHECK_IN_REQUEST_BYTES = 260;
const uint32_t CHUNK_TRANSFER_AND_FLASH_MS = 400;

struct Result {
  uint32_t delivered = 0;          // kiriman yang sukses diterima server
  uint32_t byReason[5] = {0, 0, 0, 0, 0};
  uint32_t heldByClock = 0;        // ditahan karena jam (tanpa koneksi)
  uint32_t sentWhileClockNotSet = 0;
  uint32_t firstSuccessMs = 0;     // waktu ukur kiriman sukses pertama
  uint32_t invalidMeasurements = 0;
  uint32_t reportsWithoutValidMeasurement = 0;
  uint32_t maxDelayAfterFirstSeenMs = 0;  // ukur pertama lewat ambang -> CHANGE (jaringan normal)
  uint32_t delayedByNetworkMs = 0;        // CHANGE tertunda karena jaringan (dicatat terpisah)
  uint32_t missedChanges = 0;
  float maxGapLiter = 0.0f;
  // Angka jaringan dan jadwal (FW-04).
  uint32_t httpAttempts = 0;       // percobaan POST (masing-masing satu koneksi)
  uint32_t failedAttempts = 0;     // percobaan POST yang gagal
  uint32_t probes = 0;             // tanya ukuran rekaman TLS (masing-masing satu koneksi)
  uint64_t payloadBytes = 0;       // isi kiriman yang keluar dari alat (persis)
  uint64_t estimatedBytes = 0;     // perkiraan seluruh byte di jaringan
  uint32_t measurements = 0;
  uint32_t maxLateMs = 0;          // keterlambatan pengukuran terbesar dari jadwal 20 s
  uint32_t missedSlots = 0;        // jadwal ukur yang terlewat seluruhnya
  uint32_t maxMeasurementGapMs = 0;
  uint32_t maxBlockMs = 0;         // satu siklus menahan loop (OTA, halaman lokal, serial)
  uint32_t maxRecoveryMs = 0;      // jaringan pulih -> kiriman tertunda terkirim
  uint32_t waitedForTime = 0;      // siklus terlambat yang tidak memulai operasi jaringan
  // Pemeliharaan jarak jauh (FW-REMOTE).
  uint32_t checkIns = 0;           // percobaan check-in (masing-masing satu koneksi)
  uint32_t failedCheckIns = 0;
  uint32_t chunkRequests = 0;      // permintaan potongan pembaruan (masing-masing satu koneksi)
  uint32_t shiftedReports = 0;    // kiriman yang digeser satu siklus oleh check-in terlambat
  uint32_t updatesInstalled = 0;
  uint32_t updatesAborted = 0;
  uint32_t updateStartMs = 0;
  uint32_t updateDoneMs = 0;
  std::vector<uint32_t> eventDelaysMs;  // perubahan terlihat -> kiriman sukses
};

bool flagAt(const TimeFlag &flag, uint32_t t) { return flag && flag(t); }

ServerCondition serverAt(const Scenario &sc, uint32_t t) {
  return sc.server ? sc.server(t) : ServerCondition{SERVER_UP, 0};
}

// Wi-Fi dianggap tersambung bila titik akses sudah hidup selama waktu sambung ulang.
bool wifiConnected(const Scenario &sc, uint32_t t) {
  if (!sc.accessPointDown) return true;
  return !sc.accessPointDown(t) && (t < WIFI_RECONNECT_MS || !sc.accessPointDown(t - WIFI_RECONNECT_MS));
}

float heightForLiter(const TankGeometry &tank, float liter) {
  return liter * 1000.0f / (tank.lengthCm * tank.widthCm);  // tangki balok
}

unsigned long cmToDurationUs(float cm) { return static_cast<unsigned long>(cm * 29.1f * 2.0f + 0.5f); }

struct Device {
  const TankGeometry &tank;
  const Scenario &sc;
  bool legacy;  // true = model firmware sebelum paket ini (pembanding)
  Result &r;
  ReportPolicyConfig config;
  ReportPolicyState policy;
  SampleSchedule schedule;
  RetryState retry;
  bool probeKnown = false;
  bool legacyStarted = false;
  uint32_t legacyLastStart = 0;
  uint32_t t = 0;
  CheckInSchedule checkIn{};
  DownloadSession download{};
  bool offerUsed = false;      // simulasi: server menawarkan satu kali
  bool rebootRequested = false;

  void boot(uint32_t now) {
    t = now;
    resetReportPolicy(policy);
    resetSampleSchedule(schedule);
    resetRetry(retry);
    resetCheckInSchedule(checkIn, now, SOLARTANK_CHECKIN_INTERVAL_MS);
    download.active = false;
    legacyStarted = false;
    probeKnown = false;
    // Sketsa menanyakan ukuran rekaman TLS saat menyala bila Wi-Fi tersambung
    // (sebelum pengukuran pertama; lama setup tidak dimodelkan).
    if (!legacy && wifiConnected(sc, now)) {
      r.probes++;
      r.estimatedBytes += probeAttempt(serverAt(sc, now), LIMITS.dnsTimeoutMs).estimatedBytes;
      probeKnown = true;
    }
  }

  void addSend(const Operation &op) {
    r.httpAttempts++;
    if (!op.ok) r.failedAttempts++;
    r.payloadBytes += op.requestBytesSent;
    r.estimatedBytes += op.estimatedBytes;
    t += op.durationMs;
  }

  // Satu alasan kirim dengan aturan FW-04: paling banyak satu operasi jaringan.
  bool reportNow(bool networkAllowed, SendGate gate, uint32_t payload) {
    const uint32_t allowed = worstMeasurementDelayMs(worstOperationMs(LIMITS), SAMPLE_MS, MEASUREMENT_MS);
    const uint32_t worst = probeKnown ? sendWorstCaseMs(LIMITS) : probeWorstCaseMs(LIMITS);
    const bool fits = operationFits(t, schedule.nextDueMs, worst, allowed);
    switch (planNetworkStep(wifiConnected(sc, t), gate, networkAllowed, !probeKnown, fits)) {
      case NET_HELD:
        r.heldByClock++;
        return false;
      case NET_WAIT_TIME:
        r.waitedForTime++;
        return false;
      case NET_WAIT_WIFI:
      case NET_WAIT_RETRY:
        return false;
      case NET_PROBE_FIRST: {
        Operation op = probeAttempt(serverAt(sc, t), LIMITS.dnsTimeoutMs);
        r.probes++;
        r.estimatedBytes += op.estimatedBytes;
        t += op.durationMs;
        probeKnown = true;
        return false;
      }
      case NET_SEND:
      default: {
        Operation op = sendAttempt(serverAt(sc, t), LIMITS.dnsTimeoutMs, LIMITS.httpStepTimeoutMs, payload);
        addSend(op);
        recordSendAttempt(retry, op.ok, MAX_SPACING);
        if (!op.ok) probeKnown = false;  // https_connection.h: tanya lagi setelah gagal
        return op.ok;
      }
    }
  }

  // Siklus tanpa kiriman bacaan: satu check-in atau satu potongan unduhan,
  // dengan syarat yang sama dengan maintenanceOnce() di remote_maintenance.ino.
  void maintenanceNow(SendGate gate) {
    if (!download.active && !checkInDue(checkIn, t)) return;
    if (!wifiConnected(sc, t) || gate != SEND_ALLOWED || !probeKnown) return;
    const uint32_t allowed = worstMeasurementDelayMs(worstOperationMs(LIMITS), SAMPLE_MS, MEASUREMENT_MS);
    if (!operationFits(t, schedule.nextDueMs, sendWorstCaseMs(LIMITS), allowed)) {
      r.waitedForTime++;
      return;
    }
    Operation op = sendAttempt(serverAt(sc, t), LIMITS.dnsTimeoutMs, LIMITS.httpStepTimeoutMs, CHECK_IN_REQUEST_BYTES);
    r.estimatedBytes += op.estimatedBytes;
    t += op.durationMs;
    if (!op.ok) probeKnown = false;

    if (download.active) {
      r.chunkRequests++;
      if (op.ok) {
        const uint32_t n = nextChunkLength(download);
        r.estimatedBytes += n;
        t += CHUNK_TRANSFER_AND_FLASH_MS;
        recordChunkOk(download, n);
        if (downloadComplete(download)) {
          download.active = false;
          r.updatesInstalled++;
          r.updateDoneMs = t;
          rebootRequested = true;  // program baru dipasang: alat menyala ulang
        }
      } else if (recordChunkFailure(download)) {
        download.active = false;
        r.updatesAborted++;
        requestCheckInSoon(checkIn, t);  // laporkan kegagalan
      }
      return;
    }

    r.checkIns++;
    if (!op.ok) r.failedCheckIns++;
    recordCheckIn(checkIn, t, op.ok);
    if (op.ok && sc.updateOfferAtMs && t >= sc.updateOfferAtMs && !offerUsed) {
      offerUsed = true;
      CheckInReply offer{};
      std::strcpy(offer.updateId, "upd_simulasi_01");
      offer.updateSize = sc.updateBytes;
      offer.updateChunk = 16384;
      startDownloadSession(download, offer, SOLARTANK_UPDATE_CHUNK_BYTES);
      r.updateStartMs = t;
    }
  }

  // Satu alasan kirim dengan perilaku lama: sampai tiga percobaan beruntun.
  bool reportLegacy(SendGate gate, uint32_t payload) {
    for (uint32_t attempt = 1; attempt <= LEGACY_RETRY_COUNT; attempt++) {
      uint32_t waited = 0;
      while (!wifiConnected(sc, t + waited) && waited < LEGACY_WIFI_WAIT_MS) waited += 250;
      t += waited;
      if (wifiConnected(sc, t) && gate == SEND_ALLOWED) {
        if (!probeKnown) {
          Operation probe = probeAttempt(serverAt(sc, t), LEGACY_DNS_TIMEOUT_MS);
          r.probes++;
          r.estimatedBytes += probe.estimatedBytes;
          t += probe.durationMs;
          probeKnown = true;
        }
        Operation op = sendAttempt(serverAt(sc, t), LEGACY_DNS_TIMEOUT_MS, LEGACY_HTTP_TIMEOUT_MS, payload);
        addSend(op);
        if (op.ok) return true;
        probeKnown = false;
      }
      t += LEGACY_RETRY_DELAY_MS * attempt;
    }
    return false;
  }
};

}  // namespace sim

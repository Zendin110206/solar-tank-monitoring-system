// Simulasi 24 jam firmware v2 tanpa alat fisik.
//
// Simulasi memakai kode yang SAMA dengan firmware: penyaring pantulan, rumus
// tangki, aturan kirim, aturan jam, jadwal ukur, dan percobaan ulang. Yang
// dibuat-buat hanya isi tangki sebenarnya, riak dan hilangnya pantulan,
// restart, keadaan Wi-Fi dan server, serta lama setiap operasi jaringan
// (simulator_model.h). Waktu berjalan sungguhan: operasi jaringan yang lama
// mendorong pengukuran berikutnya, persis seperti di alat.
//
// Program keluar dengan kode 1 bila salah satu target tidak terpenuhi.

#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <functional>
#include <string>
#include <vector>

#include "report_policy.h"
#include "security_policy.h"
#include "scenario_list.h"
#include "simulated_device.h"
#include "simulator_model.h"

using namespace ftm;
using namespace sim;

namespace {

const uint32_t DAY_MS = 24UL * 60UL * 60UL * 1000UL;
const uint32_t V1_POSTS_PER_DAY = DAY_MS / 20000UL;  // v1: satu kiriman tiap 20 detik
const uint32_t MAX_POSTS_STABLE = 864;               // target: minimal 80% lebih sedikit dari v1
const uint32_t MAX_DELAY_AFTER_CONFIRM_MS = 60000;   // target: jeda laporan perubahan paling lama 60 s
// Target: setelah jaringan pulih, kiriman sukses pertama paling lama selang
// percobaan ulang terjauh ditambah dua siklus (satu untuk tanya ukuran rekaman TLS).
const uint32_t RECOVERY_ALLOWANCE_MS = (MAX_SPACING + 2UL) * SAMPLE_MS;

// Pembangkit angka acak sederhana dan tetap (hasil selalu sama tiap dijalankan).
struct Random {
  uint32_t state;
  explicit Random(uint32_t seed) : state(seed) {}
  uint32_t next() {
    state ^= state << 13;
    state ^= state >> 17;
    state ^= state << 5;
    return state;
  }
  float uniform() { return (next() & 0xFFFFFF) / float(0x1000000); }  // 0..1
};

// Server bisa dijangkau bila paling sedikit satu alamatnya mengantar kiriman.
bool anyAddressDelivers(const Scenario &sc, uint32_t t) {
  for (uint8_t i = 0; i < sc.addressCount; i++) {
    if (serverDelivers(serverAt(sc, t, i), LIMITS.httpStepTimeoutMs)) return true;
  }
  return false;
}

Result runScenario(const TankGeometry &tank, const Scenario &sc, uint32_t seed, bool legacy,
                   bool firstAddressOnly = false) {
  Random random(seed);
  Result r;
  Device d{tank, sc, legacy, r, {}, {}, {}, {}};
  d.firstAddressOnly = firstAddressOnly;
  d.config = {SOLARTANK_HEARTBEAT_INTERVAL_MS, SOLARTANK_FAST_MODE_DURATION_MS,
              defaultChangeThresholdLiter(tank, SOLARTANK_CHANGE_PERCENT_OF_CAPACITY,
                                          SOLARTANK_CHANGE_MIN_HEIGHT_CM, SOLARTANK_CHANGE_THRESHOLD_LITER),
              SOLARTANK_CHANGE_CONFIRM_COUNT};
  d.boot(0);

  const float noiseMarginLiter = 1.0f * litersPerCmAtWidest(tank);  // riak +-1 cm
  size_t nextReboot = 0;
  bool haveReported = false, gapOpen = false, confirmOpen = false, eventOpen = false;
  bool anyMeasurement = false, wasDown = false, recoveryOpen = false, pendingWhileDown = false;
  float lastReportedTrueLiter = 0.0f;
  uint32_t gapSinceMs = 0, streakStartMs = 0, firstSeenMs = 0, confirmMs = 0, eventSinceMs = 0;
  uint32_t lastMeasurementMs = 0, lastDownMs = 0, downEndedMs = 0;

  while (true) {
    const uint32_t due = legacy ? (d.legacyStarted ? d.legacyLastStart + SAMPLE_MS : d.t)
                                : (d.schedule.started ? d.schedule.nextDueMs : d.t);
    const uint32_t start = std::max(d.t, due);
    if (d.rebootRequested) {  // program baru dari pembaruan jarak jauh
      d.rebootRequested = false;
      d.boot(d.t);
      confirmOpen = false;
      continue;
    }
    if (nextReboot < sc.rebootsAtMs.size() && sc.rebootsAtMs[nextReboot] <= start) {
      d.boot(std::max(d.t, sc.rebootsAtMs[nextReboot++]));  // listrik padam: semua di RAM hilang
      confirmOpen = false;
      continue;
    }
    if (start >= DAY_MS) break;

    // Jadwal ukur: lama vs tetap (network_schedule.h).
    uint32_t lateMs = start - due;
    if (legacy) {
      r.missedSlots += lateMs / SAMPLE_MS;
      d.legacyStarted = true;
      d.legacyLastStart = start;
    } else {
      SampleStart s = startSample(d.schedule, start, SAMPLE_MS);
      lateMs = s.lateMs;
      r.missedSlots += s.missedSlots;
    }
    r.measurements++;
    r.maxLateMs = std::max(r.maxLateMs, lateMs);
    if (anyMeasurement) r.maxMeasurementGapMs = std::max(r.maxMeasurementGapMs, start - lastMeasurementMs);
    anyMeasurement = true;
    lastMeasurementMs = start;
    d.t = start + MEASUREMENT_MS;

    // Lima pantulan dari isi tangki sebenarnya, dengan riak dan pantulan hilang.
    const float trueLiter = sc.trueLiter(start);
    const float rawCm = tank.sensorTopOffsetCm + (maxFuelHeightCm(tank) - heightForLiter(tank, trueLiter));
    unsigned long echoes[SOLARTANK_ECHO_SAMPLES];
    const bool blind = flagAt(sc.sensorBlind, start);
    for (int i = 0; i < SOLARTANK_ECHO_SAMPLES; i++) {
      const float noise = (random.uniform() * 2.0f - 1.0f) * 1.0f;
      const bool dropped = blind || random.uniform() < sc.echoDropRate;
      echoes[i] = dropped ? 0 : cmToDurationUs(rawCm + noise);
    }
    EchoSummary echo = summarizeEchoes(echoes, SOLARTANK_ECHO_SAMPLES, 2.0f, maxRawDistanceCm(tank),
                                       SOLARTANK_ECHO_MIN_VALID);
    if (!echo.valid) r.invalidMeasurements++;
    LevelReading level = echo.valid ? levelFromRawDistance(tank, echo.distanceRawCm) : LevelReading{};

    // Sama dengan sketsa: giliran percobaan ulang dihitung di setiap siklus.
    const bool networkAllowed = legacy || retryAllowsThisCycle(d.retry);
    ReportReason reason = decideReport(d.policy, d.config, start, echo.valid, level.volumeLiter);
    if (echo.valid && d.policy.changeStreak == 1) streakStartMs = start;
    if (reason == REPORT_CHANGE && !confirmOpen) {
      confirmOpen = true;
      confirmMs = start;
      firstSeenMs = streakStartMs;
    }

    // R-01 (sama dengan sketsa): check-in yang terlambat 10 menit boleh
    // mengambil siklus tanda hidup atau mode cepat; kiriman itu digeser.
    if (!legacy && checkInTakesCycle(reason, d.checkIn, start, d.download.active)) {
      const bool clockNotSet = flagAt(sc.clockNotSet, start);
      const uint32_t epoch = clockNotSet ? start / 1000UL : SOLARTANK_CLOCK_MIN_EPOCH + start / 1000UL;
      const uint32_t before = r.checkIns;
      d.maintenanceNow(checkBeforeSend(CONNECTION_HTTPS_VERIFIED, epoch, SOLARTANK_CLOCK_MIN_EPOCH, true));
      if (r.checkIns != before) {
        recordReportResult(d.policy, d.config, start, reason, false, level.volumeLiter);
        r.shiftedReports++;
        reason = REPORT_NONE;
      }
    }

    if (reason != REPORT_NONE) {
      if (!echo.valid) r.reportsWithoutValidMeasurement++;
      const bool clockNotSet = flagAt(sc.clockNotSet, start);
      const uint32_t epoch = clockNotSet ? start / 1000UL : SOLARTANK_CLOCK_MIN_EPOCH + start / 1000UL;
      const SendGate gate = checkBeforeSend(CONNECTION_HTTPS_VERIFIED, epoch, SOLARTANK_CLOCK_MIN_EPOCH, true);
      const uint32_t payload = payloadBytesFor(tank, level, echo, epoch);
      const bool sent = legacy ? d.reportLegacy(gate, payload) : d.reportNow(networkAllowed, gate, payload);
      recordReportResult(d.policy, d.config, start, reason, sent, level.volumeLiter);
      if (!sent && reason != REPORT_FAST) pendingWhileDown = true;
      if (sent) {
        if (clockNotSet) r.sentWhileClockNotSet++;
        if (!haveReported) r.firstSuccessMs = start;
        r.maxSilenceMs = std::max(r.maxSilenceMs, d.t - r.lastSuccessMs);
        r.lastSuccessMs = d.t;
        r.delivered++;
        r.byReason[reason]++;
        haveReported = true;
        lastReportedTrueLiter = trueLiter;
        if (eventOpen) r.eventDelaysMs.push_back(d.t - eventSinceMs);
        eventOpen = false;
        if (recoveryOpen) r.maxRecoveryMs = std::max(r.maxRecoveryMs, d.t - downEndedMs);
        recoveryOpen = false;
        pendingWhileDown = false;
        if (reason == REPORT_CHANGE && confirmOpen) {
          // Terkirim di pengukuran yang sama dengan konfirmasinya = jaringan normal.
          if (start == confirmMs) {
            r.maxDelayAfterFirstSeenMs = std::max(r.maxDelayAfterFirstSeenMs, start - firstSeenMs);
          } else {
            r.delayedByNetworkMs = std::max(r.delayedByNetworkMs, start - confirmMs);
          }
          confirmOpen = false;
        }
      }
    } else if (!legacy) {
      // Siklus tanpa kiriman bacaan: check-in atau satu potongan pembaruan.
      const bool clockNotSet = flagAt(sc.clockNotSet, start);
      const uint32_t epoch = clockNotSet ? start / 1000UL : SOLARTANK_CLOCK_MIN_EPOCH + start / 1000UL;
      d.maintenanceNow(checkBeforeSend(CONNECTION_HTTPS_VERIFIED, epoch, SOLARTANK_CLOCK_MIN_EPOCH, true));
    }
    r.maxBlockMs = std::max(r.maxBlockMs, d.t - start);

    // Jaringan tidak bisa mengantar kiriman (server, Wi-Fi, atau jam): dicatat
    // untuk mengukur pemulihan dan untuk memaafkan perubahan yang tertunda.
    const bool down = !anyAddressDelivers(sc, start) || !wifiConnected(sc, start) || flagAt(sc.clockNotSet, start);
    if (down) lastDownMs = start;
    // Pemulihan diukur hanya bila ada kiriman BOOT/CHANGE/tanda hidup yang tertunda.
    if (wasDown && !down && pendingWhileDown) {
      recoveryOpen = true;
      downEndedMs = start;
    }
    wasDown = down;

    // Perubahan besar yang dibiarkan terlalu lama tanpa laporan dihitung sebagai
    // terlewat. Waktu sensor buta, jaringan terganggu, dan masa pulih setelahnya
    // tidak dihitung (alat tidak bisa tahu atau tidak bisa mengirim).
    const bool excused = blind || (lastDownMs != 0 && start - lastDownMs <= RECOVERY_ALLOWANCE_MS) || down;
    const float gap = std::fabs(trueLiter - lastReportedTrueLiter);
    if (haveReported && gap >= d.config.changeThresholdLiter && !eventOpen) {
      eventOpen = true;
      eventSinceMs = start;
    }
    if (haveReported && !excused && gap > r.maxGapLiter) r.maxGapLiter = gap;
    if (haveReported && !excused && gap >= d.config.changeThresholdLiter + noiseMarginLiter) {
      if (!gapOpen) {
        gapOpen = true;
        gapSinceMs = start;
      } else if (start - gapSinceMs > (SOLARTANK_CHANGE_CONFIRM_COUNT * SAMPLE_MS) + MAX_DELAY_AFTER_CONFIRM_MS) {
        r.missedChanges++;
        gapSinceMs = start;
      }
    } else {
      gapOpen = false;
    }
  }
  r.maxSilenceMs = std::max(r.maxSilenceMs, DAY_MS - r.lastSuccessMs);
  return r;
}

std::string delayStats(std::vector<uint32_t> delays) {
  if (delays.empty()) return "-";
  std::sort(delays.begin(), delays.end());
  const uint32_t median = delays[delays.size() / 2];
  char text[64];
  std::snprintf(text, sizeof(text), "%lu / %lu / %lu s (%u)", (unsigned long)(delays.front() / 1000UL),
                (unsigned long)(median / 1000UL), (unsigned long)(delays.back() / 1000UL),
                (unsigned)delays.size());
  return text;
}

double kb(uint64_t bytes) { return double(bytes) / 1000.0; }

int failures = 0;

void expect(bool ok, const char *code, const char *what) {
  if (ok) return;
  failures++;
  std::printf("TARGET GAGAL (%s): %s\n", code, what);
}

}  // namespace

int main() {
  const NamedTank tanks[] = {
    {"balok 1200 L (150x80x100 cm, 12 L/cm)", TankGeometry{false, 150.0f, 80.0f, 100.0f, 0.0f, 1200.0f, 10.0f}},
    {"harian 242,5 L (97x50x50 cm, 4,85 L/cm)", TankGeometry{false, 97.0f, 50.0f, 50.0f, 0.0f, 242.5f, 8.0f}},
  };
  const uint32_t worstDelay = worstMeasurementDelayMs(worstOperationMs(LIMITS), SAMPLE_MS, MEASUREMENT_MS);

  std::printf("Simulasi 24 jam, ukur tiap %lu s, tanda hidup %lu s, mode cepat %lu s, konfirmasi %d x.\n",
              (unsigned long)(SAMPLE_MS / 1000UL), (unsigned long)(SOLARTANK_HEARTBEAT_INTERVAL_MS / 1000UL),
              (unsigned long)(SOLARTANK_FAST_MODE_DURATION_MS / 1000UL), SOLARTANK_CHANGE_CONFIRM_COUNT);
  std::printf("Batas jaringan: DNS %lu ms, jabat tangan TLS %lu ms, tiap langkah HTTP %lu ms; satu operasi paling lama "
              "%lu ms; pengukuran terlambat paling lama %lu ms.\n",
              (unsigned long)LIMITS.dnsTimeoutMs, (unsigned long)TLS_HANDSHAKE_CORE_LIMIT_MS,
              (unsigned long)LIMITS.httpStepTimeoutMs,
              (unsigned long)worstOperationMs(LIMITS), (unsigned long)worstDelay);
  std::printf("v1 mengirim %lu kali per hari per alat, perkiraan %.0f KB per hari.\n\n",
              (unsigned long)V1_POSTS_PER_DAY, kb(uint64_t(V1_POSTS_PER_DAY) * estimatedFullExchangeBytes(1477)));

  for (const NamedTank &named : tanks) {
    std::printf("Tangki %s, ambang perubahan %.2f L\n", named.name,
                defaultChangeThresholdLiter(named.tank, SOLARTANK_CHANGE_PERCENT_OF_CAPACITY,
                                            SOLARTANK_CHANGE_MIN_HEIGHT_CM, SOLARTANK_CHANGE_THRESHOLD_LITER));
    std::printf("| Skenario | Kiriman sukses/hari | Check-in | Kiriman + check-in vs v1 | BOOT | CHANGE | FAST | HEARTBEAT | "
                "Ukur tidak valid | Kirim tanpa ukur valid | Jeda CHANGE sejak terlihat | Selisih terbesar | "
                "Perubahan terlewat |\n");
    std::printf("|---|---|---|---|---|---|---|---|---|---|---|---|---|\n");
    std::vector<std::string> updates;
    std::vector<std::string> network;
    std::vector<std::string> addresses;
    uint32_t seed = 12345;
    for (const Scenario &sc : buildScenarios(named.tank)) {
      const uint32_t scenarioSeed = seed++;
      Result r = runScenario(named.tank, sc, scenarioSeed, false);
      Result old = runScenario(named.tank, sc, scenarioSeed, true);
      const std::string code = sc.code;
      char delay[48] = "-";
      if (r.delayedByNetworkMs > 0) {
        std::snprintf(delay, sizeof(delay), "+%lu s setelah konfirmasi (jaringan)", (unsigned long)(r.delayedByNetworkMs / 1000UL));
      } else if (r.maxDelayAfterFirstSeenMs > 0) {
        std::snprintf(delay, sizeof(delay), "%lu s", (unsigned long)(r.maxDelayAfterFirstSeenMs / 1000UL));
      }
      std::printf("| (%s) %s | %u | %u | -%.1f%% | %u | %u | %u | %u | %u | %u | %s | %.1f L | %u |\n", sc.code, sc.name,
                  r.delivered, r.checkIns,
                  100.0 * (1.0 - double(r.delivered + r.checkIns) / double(V1_POSTS_PER_DAY)), r.byReason[REPORT_BOOT],
                  r.byReason[REPORT_CHANGE], r.byReason[REPORT_FAST], r.byReason[REPORT_HEARTBEAT],
                  r.invalidMeasurements, r.reportsWithoutValidMeasurement, delay, r.maxGapLiter, r.missedChanges);

      char row[512];
      std::snprintf(row, sizeof(row),
                    "| (%s) | %u -> %u (gagal %u -> %u) | %u -> %u | %.0f -> %.0f KB | %.0f KB | %u -> %u | %u -> %u | %.1f -> %.1f s | "
                    "%.1f s | %s | %s |\n",
                    sc.code, old.httpAttempts, r.httpAttempts, old.failedAttempts, r.failedAttempts, old.probes, r.probes, kb(old.estimatedBytes),
                    kb(r.estimatedBytes), kb(r.payloadBytes), old.measurements, r.measurements, old.missedSlots,
                    r.missedSlots, old.maxLateMs / 1000.0, r.maxLateMs / 1000.0, r.maxBlockMs / 1000.0,
                    delayStats(r.eventDelaysMs).c_str(),
                    r.maxRecoveryMs ? (std::to_string(r.maxRecoveryMs / 1000UL) + " s").c_str() : "-");
      network.push_back(row);

      // Target FW-01 (tetap berlaku).
      const char *c = sc.code;
      expect(r.reportsWithoutValidMeasurement == 0, c, "ada kiriman tanpa pengukuran valid");
      expect(r.missedChanges == 0, c, "ada perubahan yang terlewat");
      expect(code != "a" || r.delivered + r.checkIns <= MAX_POSTS_STABLE, c,
             "kiriman + check-in keadaan stabil terlalu banyak");
      // Target FW-REMOTE: check-in tiap jam dan tidak lebih; pembaruan selesai
      // tanpa melewatkan jadwal ukur; server mati saat unduhan = batal aman.
      expect(sc.server || sc.addressServer || sc.accessPointDown || sc.clockNotSet || code == "o" || code == "f" ||
                 (r.checkIns >= 24 && r.checkIns <= 26),
             c, "jumlah check-in per hari di luar 24-26");
      expect(code != "o" || (r.updatesInstalled == 1 && r.updatesAborted == 0), c, "pembaruan tidak selesai");
      expect(code != "p" || (r.updatesInstalled == 1 && r.updatesAborted == 0 &&
                             r.updateDoneMs - r.updateStartMs >= 10 * MINUTE_MS),
             c, "unduhan tidak berhenti selama server mati lalu lanjut");
      // Beberapa alamat server. Pembanding = aturan lama: selalu alamat pertama.
      if (code >= "q") {
        const Result one = runScenario(named.tank, sc, scenarioSeed, false, true);
        char line[256];
        std::snprintf(line, sizeof(line), "| (%s) %s | %u -> %u | %.1f -> %.1f menit | %u |\n", sc.code, sc.name,
                      one.delivered, r.delivered, one.maxSilenceMs / 60000.0, r.maxSilenceMs / 60000.0,
                      r.addressSwitches);
        addresses.push_back(line);
        const uint32_t outage = 94 * MINUTE_MS;
        // Alat ukur harus peka: dengan aturan lama, masalahnya memang terlihat.
        expect(code == "v" || one.maxSilenceMs >= outage, c, "aturan lama tidak menunjukkan masalah (alat ukur tidak peka)");
        expect(code != "v" || (r.failedAttempts > 0 && r.maxSilenceMs <= 5 * MINUTE_MS), c,
               "alat diam terlalu lama karena jawaban lambat");
        // Dengan satu alamat yang baik, alat pulih dalam hitungan menit.
        expect((code != "q" && code != "r") || (r.maxSilenceMs <= 5 * MINUTE_MS && r.addressSwitches >= 1), c,
               "alat diam terlalu lama padahal satu alamat lancar");
        expect(code != "u" || (r.firstSuccessMs <= 2 * MINUTE_MS && r.maxSilenceMs <= 5 * MINUTE_MS), c,
               "bacaan pertama terlalu lama padahal alamat kedua lancar");
        // Tanpa alamat yang baik tidak ada yang bisa dikirim; setelah pulih,
        // alat kembali paling lama dalam satu jarak percobaan terpanjang.
        expect((code != "s" && code != "t") || r.maxSilenceMs <= outage + 5 * MINUTE_MS, c,
               "alat terlalu lama kembali setelah server pulih");
        expect(code != "t" || r.addressSwitches == 0, c, "pindah alamat padahal hanya ada satu");
      }
      if (sc.updateOfferAtMs) {
        char line[256];
        std::snprintf(line, sizeof(line),
                      "| (%s) | %u | %s | %s | %u | %u | %.1f s |\n", sc.code, r.chunkRequests,
                      r.updatesInstalled ? "dipasang" : (r.updatesAborted ? "dibatalkan aman" : "-"),
                      r.updatesInstalled ? (std::to_string((r.updateDoneMs - r.updateStartMs) / 60000UL) + " menit").c_str()
                                         : "-",
                      r.missedSlots, r.measurements, r.maxLateMs / 1000.0);
        updates.push_back(line);
      }
      expect(!sc.expectChange || (r.byReason[REPORT_CHANGE] > 0 && r.byReason[REPORT_FAST] > 0), c,
             "kejadian cepat tanpa CHANGE dan FAST");
      expect(sc.networkTrouble || r.maxDelayAfterFirstSeenMs <= MAX_DELAY_AFTER_CONFIRM_MS, c,
             "jeda CHANGE lebih dari 60 s");
      expect(code != "f" || r.byReason[REPORT_BOOT] == 3, c, "BOOT tidak terkirim setiap restart");
      expect(code != "h" || (r.sentWhileClockNotSet == 0 && r.heldByClock > 0 && r.byReason[REPORT_BOOT] == 1 &&
                             r.firstSuccessMs == 10UL * 60000UL),
             c, "aturan jam");
      // Target FW-04: jadwal ukur tidak pernah terlewat, hanya terlambat pada
      // server yang menahan setiap langkah, paling lama sesuai rumus.
      expect(r.missedSlots == 0, c, "ada jadwal ukur yang terlewat");
      expect(r.measurements + 1 + sc.rebootsAtMs.size() + r.updatesInstalled >= DAY_MS / SAMPLE_MS, c,
             "jumlah pengukuran kurang");
      expect(code == "m" ? (r.maxLateMs > 0 && r.maxLateMs <= worstDelay) : r.maxLateMs == 0, c,
             "keterlambatan pengukuran di luar batas");
      expect(r.maxBlockMs <= MEASUREMENT_MS + worstOperationMs(LIMITS), c, "loop tertahan melebihi batas");
      expect(r.maxRecoveryMs <= RECOVERY_ALLOWANCE_MS, c, "kiriman tertunda terlalu lama setelah jaringan pulih");
      // Alat ukur harus peka: model lama memang melewatkan jadwal saat server macet.
      expect(code != "j" || old.missedSlots > 0, c, "model lama tidak menunjukkan masalah (alat ukur tidak peka)");
      expect((code != "i" && code != "j") || r.failedAttempts * 3 <= old.failedAttempts, c,
             "percobaan HTTP gagal saat server mati tidak berkurang");
    }
    std::printf("\nAngka jaringan, sebelum -> sesudah paket ini (perkiraan byte = anggapan, lihat simulator_model.h)\n");
    std::printf("| Skenario | Percobaan HTTP | Tanya rekaman TLS | Perkiraan byte di jaringan | Isi kiriman (persis) | "
                "Pengukuran | Jadwal ukur terlewat | Ukur terlambat maks | Loop tertahan maks | "
                "Jeda perubahan -> terkirim (min/median/maks, jumlah) | Pulih -> terkirim |\n");
    std::printf("|---|---|---|---|---|---|---|---|---|---|---|\n");
    for (const std::string &row : network) std::printf("%s", row.c_str());
    std::printf("\nPembaruan program lewat internet (potongan %u B, satu per siklus tanpa kiriman bacaan)\n",
                (unsigned)SOLARTANK_UPDATE_CHUNK_BYTES);
    std::printf("| Skenario | Permintaan potongan | Hasil | Lama unduh | Jadwal ukur terlewat | Pengukuran | Ukur terlambat maks |\n");
    std::printf("|---|---|---|---|---|---|---|\n");
    for (const std::string &row : updates) std::printf("%s", row.c_str());
    std::printf("\nServer dengan beberapa alamat, selalu alamat pertama -> pindah alamat\n");
    std::printf("| Skenario | Kiriman sukses/hari | Jeda terpanjang tanpa bacaan | Pindah alamat |\n");
    std::printf("|---|---|---|---|\n");
    for (const std::string &row : addresses) std::printf("%s", row.c_str());
    std::printf("\n");
  }

  std::printf(failures == 0 ? "Semua target simulasi terpenuhi.\n" : "Ada %d target simulasi yang GAGAL.\n",
              failures);
  return failures == 0 ? 0 : 1;
}

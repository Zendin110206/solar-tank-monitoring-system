#pragma once

// Tes R-01: check-in pemeliharaan harus SELALU mendapat giliran dalam batas
// waktu yang jelas, untuk semua setelan termasuk yang ekstrem. Simulasi 24 jam
// per siklus ukur memakai aturan kirim yang SAMA dengan firmware
// (decideReport/recordReportResult) dan jadwal check-in yang sama.
// Jaringan dianggap normal: yang diuji hanya pembagian giliran siklus.

#include <cmath>
#include <cstdio>

#include "remote_maintenance.h"
#include "report_policy.h"
#include "test_support.h"

namespace checkintests {

using namespace ftm;

enum TurnRule { LEGACY_RULE, NEW_RULE };

struct TurnResult {
  uint32_t checkIns = 0;
  uint32_t reports = 0;
  uint32_t maxGapMs = 0;        // jarak terbesar antara dua check-in (atau sejak menyala)
  uint32_t shiftedReports = 0;  // kiriman yang digeser satu siklus oleh check-in
  uint32_t skippedBootOrChange = 0;
};

// liter(t): isi tangki sebenarnya.
template <typename LiterFn>
TurnResult simulateDay(uint32_t sampleMs, uint32_t heartbeatMs, LiterFn liter, TurnRule rule) {
  const uint32_t DAY_MS = 24UL * 3600UL * 1000UL;
  ReportPolicyConfig config = {heartbeatMs, SOLARTANK_FAST_MODE_DURATION_MS, 36.0f, SOLARTANK_CHANGE_CONFIRM_COUNT};
  ReportPolicyState policy;
  resetReportPolicy(policy);
  CheckInSchedule schedule;
  resetCheckInSchedule(schedule, 0, SOLARTANK_CHECKIN_INTERVAL_MS);
  TurnResult r;
  uint32_t lastCheckIn = 0;

  for (uint32_t t = 0; t < DAY_MS; t += sampleMs) {
    const float l = liter(t);
    ReportReason reason = decideReport(policy, config, t, true, l);
    bool checkIn = false;
    if (reason == REPORT_NONE) {
      checkIn = checkInDue(schedule, t);
    } else if (rule == NEW_RULE && checkInTakesCycle(reason, schedule, t, false)) {
      checkIn = true;
      r.shiftedReports++;
      if (reason == REPORT_BOOT || reason == REPORT_CHANGE) r.skippedBootOrChange++;
      recordReportResult(policy, config, t, reason, false, l);  // digeser, sama dengan sketsa
      reason = REPORT_NONE;
    }
    if (reason != REPORT_NONE) {
      recordReportResult(policy, config, t, reason, true, l);
      r.reports++;
    }
    if (checkIn) {
      recordCheckIn(schedule, t, true);
      r.checkIns++;
      if (t - lastCheckIn > r.maxGapMs) r.maxGapMs = t - lastCheckIn;
      lastCheckIn = t;
    }
  }
  if (DAY_MS - lastCheckIn > r.maxGapMs) r.maxGapMs = DAY_MS - lastCheckIn;
  return r;
}

inline float steady(uint32_t) { return 600.0f; }

// Isi naik-turun terus sepanjang hari (genset dan isi ulang bergantian):
// sekitar 21 L per 20 detik di bagian tercuram, jadi CHANGE dan FAST hampir
// tanpa henti.
inline float alwaysChanging(uint32_t t) {
  return 600.0f + 300.0f * std::sin(2.0 * 3.14159265358979 * double(t) / 1800000.0);
}

inline void reportCase(const char *name, const TurnResult &legacy, const TurnResult &next) {
  std::printf("  %-44s lama: %3u check-in | baru: %3u check-in, jarak terbesar %5.1f menit, kiriman digeser %u\n",
              name, legacy.checkIns, next.checkIns, next.maxGapMs / 60000.0, next.shiftedReports);
}

inline void testCheckInAlwaysGetsTurn() {
  // Batas terburuk: jarak rutin + 10 menit terlambat + satu siklus.
  const uint32_t interval = SOLARTANK_CHECKIN_INTERVAL_MS;
  std::printf("Giliran check-in 24 jam (R-01):\n");

  struct Case {
    const char *name;
    uint32_t sampleMs, heartbeatMs;
    bool changing;
    bool legacyStarves;  // aturan lama tidak pernah check-in
  };
  const Case cases[] = {
    {"ukur 20 s, tanda hidup 20 s, stabil", 20000, 20000, false, true},
    {"ukur 5 s, tanda hidup 5 s, stabil", 5000, 5000, false, true},
    {"ukur 30 s, tanda hidup 30 s, berubah terus", 30000, 30000, true, true},
    {"ukur 5 s, tanda hidup 5 s, berubah terus", 5000, 5000, true, true},
    {"ukur 5 s, tanda hidup 10 s (batas baru), berubah", 5000, 10000, true, false},
    {"ukur 20 s, tanda hidup 120 s (bawaan), berubah", 20000, 120000, true, false},
    {"ukur 20 s, tanda hidup 120 s (bawaan), stabil", 20000, 120000, false, false},
  };
  for (const Case &c : cases) {
    TurnResult legacy = c.changing ? simulateDay(c.sampleMs, c.heartbeatMs, alwaysChanging, LEGACY_RULE)
                                   : simulateDay(c.sampleMs, c.heartbeatMs, steady, LEGACY_RULE);
    TurnResult next = c.changing ? simulateDay(c.sampleMs, c.heartbeatMs, alwaysChanging, NEW_RULE)
                                 : simulateDay(c.sampleMs, c.heartbeatMs, steady, NEW_RULE);
    reportCase(c.name, legacy, next);
    // Aturan lama: pada setelan ekstrem, check-in tidak pernah terjadi (inilah
    // bug R-01). Pembuktian bahwa alat ukur ini peka.
    if (c.legacyStarves) CHECK(legacy.checkIns <= 1);
    // Aturan baru: selalu check-in, jarak tidak pernah melewati batas.
    CHECK(next.checkIns >= 20);
    CHECK(next.maxGapMs <= interval + CHECKIN_TAKEOVER_AFTER_MS + 2 * c.sampleMs);
    CHECK_EQ(next.skippedBootOrChange, 0u);  // BOOT dan CHANGE tidak pernah didahului
    // Kiriman yang digeser sangat sedikit dibanding semua kiriman.
    CHECK(next.shiftedReports <= next.checkIns);
  }
}

inline void testTakeoverRule() {
  CheckInSchedule s;
  resetCheckInSchedule(s, 0, SOLARTANK_CHECKIN_INTERVAL_MS);
  // Belum 10 menit terlambat: tidak mengambil siklus.
  CHECK(!checkInTakesCycle(REPORT_HEARTBEAT, s, CHECKIN_TAKEOVER_AFTER_MS - 1, false));
  CHECK(checkInTakesCycle(REPORT_HEARTBEAT, s, CHECKIN_TAKEOVER_AFTER_MS, false));
  CHECK(checkInTakesCycle(REPORT_FAST, s, CHECKIN_TAKEOVER_AFTER_MS, false));
  // BOOT dan CHANGE tidak pernah didahului; unduhan berjalan tidak dipotong.
  CHECK(!checkInTakesCycle(REPORT_BOOT, s, 3600000UL, false));
  CHECK(!checkInTakesCycle(REPORT_CHANGE, s, 3600000UL, false));
  CHECK(!checkInTakesCycle(REPORT_HEARTBEAT, s, 3600000UL, true));
  // Belum jatuh tempo: tidak.
  recordCheckIn(s, 0, true);
  CHECK(!checkInTakesCycle(REPORT_HEARTBEAT, s, SOLARTANK_CHECKIN_INTERVAL_MS - 1, false));
  // millis() kembali ke nol: tetap benar.
  CheckInSchedule wrap;
  resetCheckInSchedule(wrap, 0xFFFF0000UL, SOLARTANK_CHECKIN_INTERVAL_MS);
  // Penjumlahan sengaja 32 bit (millis() kembali ke nol).
  const uint32_t afterWrap = (uint32_t)0xFFFF0000UL + (uint32_t)CHECKIN_TAKEOVER_AFTER_MS;
  CHECK(checkInTakesCycle(REPORT_FAST, wrap, afterWrap, false));
}

inline void runAll() {
  testTakeoverRule();
  testCheckInAlwaysGetsTurn();
}

}  // namespace checkintests

// Simulasi 24 jam firmware v2 tanpa alat fisik.
//
// Simulasi memakai kode yang SAMA dengan firmware (penyaring pantulan, rumus
// tangki, dan aturan kirim). Yang dibuat-buat hanya isi tangki sebenarnya,
// riak pantulan sensor, pantulan yang hilang, restart, dan server yang mati.
// Program keluar dengan kode 1 bila salah satu target tidak terpenuhi.

#include <cmath>
#include <cstdint>
#include <cstdio>
#include <functional>
#include <string>
#include <vector>

#include "ftm_v2_config.h"
#include "measurement_filter.h"
#include "report_policy.h"
#include "security_policy.h"
#include "tank_geometry.h"

using namespace ftm;

namespace {

const uint32_t SAMPLE_MS = SOLARTANK_SAMPLE_INTERVAL_MS;
const uint32_t DAY_MS = 24UL * 60UL * 60UL * 1000UL;
const uint32_t V1_POSTS_PER_DAY = DAY_MS / 20000UL;  // v1: satu kiriman tiap 20 detik
const uint32_t MAX_POSTS_STABLE = 864;               // target: minimal 80% lebih sedikit dari v1
const uint32_t MAX_DELAY_AFTER_CONFIRM_MS = 60000;   // target: jeda laporan perubahan paling lama 60 s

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

struct Scenario {
  const char *code;
  const char *name;
  std::function<float(uint32_t)> trueLiter;  // isi tangki sebenarnya pada waktu t
  float echoDropRate;                        // peluang satu pantulan hilang
  std::function<bool(uint32_t)> sensorBlind; // semua pantulan gagal
  std::function<bool(uint32_t)> serverDown;  // kiriman gagal
  std::vector<uint32_t> rebootsAtMs;
  std::function<bool(uint32_t)> clockNotSet;  // jam belum disetel NTP: kiriman https ditahan
};

struct Result {
  uint32_t reports = 0;          // jumlah kiriman (satu kiriman bisa 1-3 percobaan HTTP)
  uint32_t heldByClock = 0;      // kiriman yang ditahan karena jam belum disetel (tanpa HTTP)
  uint32_t sentWhileClockNotSet = 0;  // harus 0
  uint32_t firstSuccessMs = 0;   // waktu kiriman sukses pertama sejak menyala
  uint32_t httpAttempts = 0;
  uint32_t byReason[5] = {0, 0, 0, 0, 0};
  uint32_t invalidMeasurements = 0;
  uint32_t reportsWithoutValidMeasurement = 0;
  // Jeda dari pengukuran pertama yang melewati ambang sampai CHANGE sukses terkirim
  // (server hidup). CHANGE dikirim pada pengukuran yang sama dengan konfirmasinya.
  uint32_t maxDelayAfterFirstSeenMs = 0;
  uint32_t missedChanges = 0;            // selisih besar yang tidak segera dilaporkan
  uint32_t delayedByServerMs = 0;        // jeda terlama karena server mati (dicatat terpisah)
  float maxGapLiter = 0.0f;              // selisih terbesar isi tangki vs kiriman sukses terakhir
};

float heightForLiter(const TankGeometry &tank, float liter) {
  // Tangki balok: tinggi = volume / luas alas.
  return liter * 1000.0f / (tank.lengthCm * tank.widthCm);
}

float rawDistanceForLiter(const TankGeometry &tank, float liter) {
  return tank.sensorTopOffsetCm + (maxFuelHeightCm(tank) - heightForLiter(tank, liter));
}

unsigned long cmToDurationUs(float cm) {
  return static_cast<unsigned long>(cm * 29.1f * 2.0f + 0.5f);
}

Result runScenario(const TankGeometry &tank, const Scenario &scenario, uint32_t seed) {
  Random random(seed);
  Result result;
  ReportPolicyConfig config{SOLARTANK_HEARTBEAT_INTERVAL_MS, SOLARTANK_FAST_MODE_DURATION_MS,
                            defaultChangeThresholdLiter(tank, SOLARTANK_CHANGE_PERCENT_OF_CAPACITY,
                                                        SOLARTANK_CHANGE_MIN_HEIGHT_CM,
                                                        SOLARTANK_CHANGE_THRESHOLD_LITER),
                            SOLARTANK_CHANGE_CONFIRM_COUNT};
  ReportPolicyState state;
  resetReportPolicy(state);

  const float litersPerCm = litersPerCmAtWidest(tank);
  const float noiseMarginLiter = 1.0f * litersPerCm;  // riak +-1 cm
  size_t nextReboot = 0;
  bool haveReported = false;
  float lastReportedTrueLiter = 0.0f;
  uint32_t gapSinceMs = 0;
  bool gapOpen = false;
  uint32_t streakStartMs = 0;
  uint32_t firstSeenMs = 0;
  uint32_t confirmMs = 0;
  bool confirmOpen = false;

  for (uint32_t t = 0; t < DAY_MS; t += SAMPLE_MS) {
    if (nextReboot < scenario.rebootsAtMs.size() && t >= scenario.rebootsAtMs[nextReboot]) {
      resetReportPolicy(state);  // listrik padam lalu menyala: semua di RAM hilang
      confirmOpen = false;
      nextReboot++;
    }

    // Lima pantulan dari isi tangki sebenarnya, dengan riak dan pantulan hilang.
    const float trueLiter = scenario.trueLiter(t);
    const float rawCm = rawDistanceForLiter(tank, trueLiter);
    unsigned long echoes[SOLARTANK_ECHO_SAMPLES];
    const bool blind = scenario.sensorBlind && scenario.sensorBlind(t);
    for (int i = 0; i < SOLARTANK_ECHO_SAMPLES; i++) {
      const float noise = (random.uniform() * 2.0f - 1.0f) * 1.0f;
      const bool dropped = blind || random.uniform() < scenario.echoDropRate;
      echoes[i] = dropped ? 0 : cmToDurationUs(rawCm + noise);
    }
    EchoSummary echo = summarizeEchoes(echoes, SOLARTANK_ECHO_SAMPLES, 2.0f, maxRawDistanceCm(tank),
                                       SOLARTANK_ECHO_MIN_VALID);
    if (!echo.valid) result.invalidMeasurements++;
    LevelReading level = echo.valid ? levelFromRawDistance(tank, echo.distanceRawCm) : LevelReading{};

    // Catat kapan perubahan pertama terlihat (hitungan = 1) dan kapan
    // terkonfirmasi (CHANGE pertama untuk kejadian itu), untuk mengukur jeda.
    ReportReason reason = decideReport(state, config, t, echo.valid, level.volumeLiter);
    if (echo.valid && state.changeStreak == 1) streakStartMs = t;
    if (reason == REPORT_CHANGE && !confirmOpen) {
      confirmOpen = true;
      confirmMs = t;
      firstSeenMs = streakStartMs;
    }

    if (reason != REPORT_NONE) {
      if (!echo.valid) result.reportsWithoutValidMeasurement++;
      // Sama dengan sketsa: sebelum menyambung, jam diperiksa (security_policy.h).
      const bool clockNotSet = scenario.clockNotSet && scenario.clockNotSet(t);
      const uint32_t epoch = clockNotSet ? t / 1000UL : SOLARTANK_CLOCK_MIN_EPOCH + t / 1000UL;
      const bool held = checkBeforeSend(CONNECTION_HTTPS_VERIFIED, epoch, SOLARTANK_CLOCK_MIN_EPOCH, true) !=
                        SEND_ALLOWED;
      const bool down = !held && scenario.serverDown && scenario.serverDown(t);
      if (held) {
        result.heldByClock++;
      } else {
        result.reports++;
        result.httpAttempts += down ? SOLARTANK_POST_RETRY_COUNT : 1;
      }
      const bool sent = !held && !down;
      recordReportResult(state, config, t, reason, sent, level.volumeLiter);
      if (sent) {
        if (clockNotSet) result.sentWhileClockNotSet++;
        if (!haveReported) result.firstSuccessMs = t;
        result.byReason[reason]++;
        haveReported = true;
        lastReportedTrueLiter = trueLiter;
        if (reason == REPORT_CHANGE && confirmOpen) {
          const uint32_t afterConfirm = t - confirmMs;
          const uint32_t afterFirstSeen = t - firstSeenMs;
          if (afterConfirm > 0) {
            // Kiriman sempat gagal (server mati): dicatat terpisah dari target.
            if (afterConfirm > result.delayedByServerMs) result.delayedByServerMs = afterConfirm;
          } else if (afterFirstSeen > result.maxDelayAfterFirstSeenMs) {
            result.maxDelayAfterFirstSeenMs = afterFirstSeen;
          }
          confirmOpen = false;
        }
      }
    }

    // Perubahan besar yang dibiarkan terlalu lama tanpa laporan dihitung sebagai
    // terlewat. Waktu sensor buta atau server mati tidak dihitung (alat tidak
    // bisa tahu atau tidak bisa mengirim).
    const bool excused = blind || (scenario.serverDown && scenario.serverDown(t)) ||
                         (scenario.clockNotSet && scenario.clockNotSet(t));
    const float gap = std::fabs(trueLiter - lastReportedTrueLiter);
    if (haveReported && !excused && gap > result.maxGapLiter) result.maxGapLiter = gap;
    if (haveReported && !excused && gap >= config.changeThresholdLiter + noiseMarginLiter) {
      if (!gapOpen) {
        gapOpen = true;
        gapSinceMs = t;
      } else if (t - gapSinceMs > (SOLARTANK_CHANGE_CONFIRM_COUNT * SAMPLE_MS) + MAX_DELAY_AFTER_CONFIRM_MS) {
        result.missedChanges++;
        gapSinceMs = t;
      }
    } else {
      gapOpen = false;
    }
  }
  return result;
}

float clamp(float value, float low, float high) {
  return value < low ? low : (value > high ? high : value);
}

uint32_t hours(float h) { return static_cast<uint32_t>(h * 3600000.0f); }

std::vector<Scenario> buildScenarios(const TankGeometry &tank) {
  const float cap = tank.capacityLiter;
  const float base = cap * 0.60f;
  std::vector<Scenario> list;

  list.push_back({"a", "stabil, riak +-1 cm", [=](uint32_t) { return base; }, 0.0f, nullptr, nullptr, {}, nullptr});

  list.push_back({"b", "isi ulang +30% dalam 5 menit",
                  [=](uint32_t t) {
                    const uint32_t start = hours(10.0f), end = start + 5UL * 60000UL;
                    if (t < start) return base;
                    if (t >= end) return base + 0.30f * cap;
                    return base + 0.30f * cap * float(t - start) / float(end - start);
                  },
                  0.0f, nullptr, nullptr, {}, nullptr});

  // Genset 4 jam dengan konsumsi 3% kapasitas per jam (1200 L -> 36 L/jam).
  list.push_back({"c", "genset jalan 4 jam, turun pelan",
                  [=](uint32_t t) {
                    const uint32_t start = hours(13.0f), end = hours(17.0f);
                    const float perMs = 0.03f * cap / 3600000.0f;
                    if (t < start) return base;
                    if (t >= end) return base - perMs * float(end - start);
                    return base - perMs * float(t - start);
                  },
                  0.0f, nullptr, nullptr, {}, nullptr});

  list.push_back({"d", "turun mendadak -20% dalam 1 menit",
                  [=](uint32_t t) {
                    const uint32_t start = hours(2.5f), end = start + 60000UL;
                    if (t < start) return base;
                    if (t >= end) return base - 0.20f * cap;
                    return base - 0.20f * cap * float(t - start) / float(end - start);
                  },
                  0.0f, nullptr, nullptr, {}, nullptr});

  // 30% pantulan hilang acak, tiga kali sensor buta 10 menit, dan isi ulang
  // yang terjadi saat sensor sedang buta.
  list.push_back({"e", "pantulan hilang 30% + sensor buta 3x10 menit",
                  [=](uint32_t t) { return t < hours(6.05f) ? base : clamp(base + 0.25f * cap, 0.0f, cap); },
                  0.30f,
                  [](uint32_t t) {
                    return (t >= hours(1.0f) && t < hours(1.0f) + 600000UL) ||
                           (t >= hours(6.0f) && t < hours(6.0f) + 600000UL) ||
                           (t >= hours(20.0f) && t < hours(20.0f) + 600000UL);
                  },
                  nullptr, {}, nullptr});

  list.push_back({"f", "restart di tengah (2x), saat stabil dan saat turun",
                  [=](uint32_t t) {
                    const uint32_t start = hours(14.0f), end = hours(15.0f);
                    if (t < start) return base;
                    if (t >= end) return base - 0.10f * cap;
                    return base - 0.10f * cap * float(t - start) / float(end - start);
                  },
                  0.0f, nullptr, nullptr, {hours(12.0f), hours(14.5f)}, nullptr});

  list.push_back({"g", "server mati 10 menit saat isi ulang",
                  [=](uint32_t t) {
                    const uint32_t start = hours(9.0f), end = start + 5UL * 60000UL;
                    if (t < start) return base;
                    if (t >= end) return base + 0.30f * cap;
                    return base + 0.30f * cap * float(t - start) / float(end - start);
                  },
                  0.0f, nullptr,
                  [](uint32_t t) { return t >= hours(9.0f) && t < hours(9.0f) + 600000UL; }, {}, nullptr});

  // Alat menyala tanpa jam (NTP belum menjawab) selama 10 menit, dan isi ulang
  // terjadi di menit ke-4. Kiriman https ditahan; pengukuran tetap tiap 20 detik.
  // Begitu jam benar, BOOT terkirim dengan isi tangki terbaru (sudah termasuk
  // isi ulang), jadi tidak ada perubahan yang hilang.
  list.push_back({"h", "jam belum disetel 10 menit setelah nyala, isi ulang di menit ke-4",
                  [=](uint32_t t) {
                    const uint32_t start = 4UL * 60000UL, end = start + 5UL * 60000UL;
                    if (t < start) return base;
                    if (t >= end) return base + 0.30f * cap;
                    return base + 0.30f * cap * float(t - start) / float(end - start);
                  },
                  0.0f, nullptr, nullptr, {}, [](uint32_t t) { return t < 10UL * 60000UL; }});
  return list;
}

}  // namespace

int main() {
  struct NamedTank {
    const char *name;
    TankGeometry tank;
  };
  const NamedTank tanks[] = {
    {"balok 1200 L (150x80x100 cm, 12 L/cm)", TankGeometry{false, 150.0f, 80.0f, 100.0f, 0.0f, 1200.0f, 10.0f}},
    {"harian 242,5 L (97x50x50 cm, 4,85 L/cm)", TankGeometry{false, 97.0f, 50.0f, 50.0f, 0.0f, 242.5f, 8.0f}},
  };

  int failures = 0;
  std::printf("Simulasi 24 jam, ukur tiap %lu s, tanda hidup %lu s, mode cepat %lu s, konfirmasi %d x.\n",
              (unsigned long)(SAMPLE_MS / 1000UL), (unsigned long)(SOLARTANK_HEARTBEAT_INTERVAL_MS / 1000UL),
              (unsigned long)(SOLARTANK_FAST_MODE_DURATION_MS / 1000UL), SOLARTANK_CHANGE_CONFIRM_COUNT);
  std::printf("v1 mengirim %lu kali per hari per alat.\n\n", (unsigned long)V1_POSTS_PER_DAY);

  for (const NamedTank &named : tanks) {
    const float threshold = defaultChangeThresholdLiter(named.tank, SOLARTANK_CHANGE_PERCENT_OF_CAPACITY,
                                                        SOLARTANK_CHANGE_MIN_HEIGHT_CM,
                                                        SOLARTANK_CHANGE_THRESHOLD_LITER);
    std::printf("Tangki %s, ambang perubahan %.2f L\n", named.name, threshold);
    std::printf("| Skenario | Kiriman/hari | vs v1 | BOOT | CHANGE | FAST | HEARTBEAT | Ukur tidak valid | "
                "Kirim tanpa ukur valid | Jeda CHANGE sejak terlihat | Selisih terbesar vs kiriman terakhir | "
                "Perubahan terlewat |\n");
    std::printf("|---|---|---|---|---|---|---|---|---|---|---|---|\n");

    uint32_t seed = 12345;
    for (const Scenario &scenario : buildScenarios(named.tank)) {
      Result r = runScenario(named.tank, scenario, seed++);
      const double saving = 100.0 * (1.0 - double(r.reports) / double(V1_POSTS_PER_DAY));
      char delay[32] = "-";
      if (r.byReason[REPORT_CHANGE] > 0 && r.delayedByServerMs == 0) {
        std::snprintf(delay, sizeof(delay), "%lu s", (unsigned long)(r.maxDelayAfterFirstSeenMs / 1000UL));
      }
      std::printf("| (%s) %s | %u | -%.1f%% | %u | %u | %u | %u | %u | %u | %s | %.1f L | %u |\n",
                  scenario.code, scenario.name, r.reports, saving, r.byReason[REPORT_BOOT],
                  r.byReason[REPORT_CHANGE], r.byReason[REPORT_FAST], r.byReason[REPORT_HEARTBEAT],
                  r.invalidMeasurements, r.reportsWithoutValidMeasurement, delay, r.maxGapLiter,
                  r.missedChanges);
      if (r.delayedByServerMs > 0 && r.heldByClock == 0) {
        std::printf("|  catatan (%s): CHANGE yang gagal karena server mati terkirim %lu s setelah konfirmasi, "
                    "begitu server hidup |  |  |  |  |  |  |  |  |  |  |  |\n",
                    scenario.code, (unsigned long)(r.delayedByServerMs / 1000UL));
      }
      if (r.heldByClock > 0) {
        std::printf("|  catatan (%s): %u kiriman ditahan karena jam belum disetel (tanpa koneksi), 0 terkirim "
                    "selama itu; BOOT terkirim %lu s setelah menyala dengan isi tangki terbaru |  |  |  |  |  |  "
                    "|  |  |  |  |  |\n",
                    scenario.code, r.heldByClock, (unsigned long)(r.firstSuccessMs / 1000UL));
      }

      if (r.reportsWithoutValidMeasurement != 0) failures++;
      if (r.missedChanges != 0) failures++;
      if (std::string(scenario.code) == "a" && r.reports > MAX_POSTS_STABLE) failures++;
      // Kejadian cepat harus memicu CHANGE dan mode cepat. Perubahan pelan cukup
      // terbawa tanda hidup tiap 2 menit (lihat kolom selisih terbesar).
      const std::string code = scenario.code;
      if ((code == "b" || code == "d" || code == "g") &&
          (r.byReason[REPORT_CHANGE] == 0 || r.byReason[REPORT_FAST] == 0)) {
        failures++;
      }
      if (code != "g" && code != "h" && r.maxDelayAfterFirstSeenMs > MAX_DELAY_AFTER_CONFIRM_MS) failures++;
      if (std::string(scenario.code) == "f" && r.byReason[REPORT_BOOT] != 3) failures++;
      // Jam belum disetel: tidak ada yang terkirim selama itu, kiriman memang
      // ditahan, BOOT tetap sekali dan terkirim tepat saat jam benar.
      if (code == "h" && (r.sentWhileClockNotSet != 0 || r.heldByClock == 0 || r.byReason[REPORT_BOOT] != 1 ||
                          r.firstSuccessMs != 10UL * 60000UL)) {
        failures++;
      }
    }
    std::printf("\n");
  }

  std::printf(failures == 0 ? "Semua target simulasi terpenuhi.\n" : "Ada %d target simulasi yang GAGAL.\n",
              failures);
  return failures == 0 ? 0 : 1;
}

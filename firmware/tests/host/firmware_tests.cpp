// Tes firmware v2 di komputer (tanpa ESP8266). Dijalankan lewat
// `pnpm firmware:test`, yang juga mengambil fungsi asli v1 sebagai pembanding.

#include <fstream>
#include <sstream>
#include <vector>

#include "arduino_shim.h"
#include "ftm_v2_config.h"
#include "measurement_filter.h"
#include "network_schedule_tests.h"
#include "remote_maintenance_tests.h"
#include "server_address_tests.h"
#include "identity_storage_tests.h"
#include "checkin_turn_tests.h"
#include "payload_v1.h"
#include "report_policy.h"
#include "security_policy.h"
#include "settings_store.h"
#include "tank_geometry.h"
#include "test_support.h"
#include "trust_anchors.h"
#include "v1_reference.h"

using namespace ftm;

namespace {

/* ---------------- Contoh tangki (fiktif) ---------------- */

TankGeometry boxTank() {
  // Sama dengan contoh di tes paket firmware v1: balok 150 x 80 x 100 cm, 1200 L.
  return TankGeometry{false, 150.0f, 80.0f, 100.0f, 0.0f, 1200.0f, 10.0f};
}

TankGeometry smallDailyTank() {
  // Tangki harian kecil: 1 cm tinggi = 4,85 L.
  return TankGeometry{false, 97.0f, 50.0f, 50.0f, 0.0f, 242.5f, 8.0f};
}

TankGeometry cylinderTank() {
  // Sama dengan perangkat contoh demo-tph-01 di data memori server.
  return TankGeometry{true, 283.0f, 0.0f, 0.0f, 150.0f, 5000.0f, 150.0f};
}

unsigned long cmToDurationUs(float cm) {
  return static_cast<unsigned long>(cm * 29.1f * 2.0f + 0.5f);
}

void configureV1Tank(const TankGeometry &tank) {
  v1ref::tankShape = tank.horizontalCylinder ? "horizontal-cylinder" : "rectangular";
  v1ref::TANK_LENGTH_CM = tank.lengthCm;
  v1ref::TANK_WIDTH_CM = tank.widthCm;
  v1ref::TANK_HEIGHT_CM = tank.heightCm;
  v1ref::TANK_DIAMETER_CM = tank.diameterCm;
  v1ref::TANK_CAPACITY_LITER = tank.capacityLiter;
  v1ref::SENSOR_MOUNT_HEIGHT_CM = tank.sensorTopOffsetCm;
  v1ref::SENSOR_TOP_OFFSET_CM = tank.sensorTopOffsetCm;
}

/* ---------------- Penyaring pantulan ---------------- */

void testEchoFilter() {
  CHECK_NEAR(echoDurationToCm(2910), 50.0, 0.001);

  // Lima pantulan valid: median dari nilai tengah.
  unsigned long five[5] = {cmToDurationUs(50.4f), cmToDurationUs(50.0f), cmToDurationUs(49.6f),
                           cmToDurationUs(50.2f), cmToDurationUs(49.8f)};
  EchoSummary s = summarizeEchoes(five, 5, 2.0f, 200.0f, 3);
  CHECK(s.valid);
  CHECK_EQ(s.validSamples, 5);
  CHECK_NEAR(s.distanceRawCm, 50.0, 0.05);

  // Satu pantulan nyasar tidak menggeser median.
  unsigned long outlier[5] = {cmToDurationUs(50.0f), cmToDurationUs(50.1f), cmToDurationUs(120.0f),
                              cmToDurationUs(49.9f), cmToDurationUs(50.0f)};
  s = summarizeEchoes(outlier, 5, 2.0f, 200.0f, 3);
  CHECK(s.valid);
  CHECK_NEAR(s.distanceRawCm, 50.0, 0.05);

  // Hanya 2 dari 5 valid: pengukuran tidak valid (v1 masih menerima 1 dari 5).
  unsigned long two[5] = {0, cmToDurationUs(50.0f), 0, cmToDurationUs(500.0f), cmToDurationUs(50.2f)};
  s = summarizeEchoes(two, 5, 2.0f, 200.0f, 3);
  CHECK(!s.valid);
  CHECK_EQ(s.validSamples, 2);
  CHECK_EQ(s.timeoutSamples, 2);
  CHECK_EQ(s.outOfRangeSamples, 1);

  // Tepat 3 valid: valid, median dari tiga nilai.
  unsigned long three[5] = {cmToDurationUs(60.0f), 0, cmToDurationUs(61.0f), 0, cmToDurationUs(59.0f)};
  s = summarizeEchoes(three, 5, 2.0f, 200.0f, 3);
  CHECK(s.valid);
  CHECK_EQ(s.validSamples, 3);
  CHECK_NEAR(s.distanceRawCm, 60.0, 0.05);

  // Jumlah genap: rata-rata dua nilai tengah.
  float even[4] = {10.0f, 40.0f, 20.0f, 30.0f};
  CHECK_NEAR(medianOf(even, 4), 25.0, 0.0001);

  // Jarak terlalu dekat (< 2 cm) dihitung di luar batas.
  unsigned long tooClose[5] = {cmToDurationUs(1.0f), cmToDurationUs(1.0f), cmToDurationUs(1.0f),
                               cmToDurationUs(1.0f), cmToDurationUs(1.0f)};
  s = summarizeEchoes(tooClose, 5, 2.0f, 200.0f, 3);
  CHECK(!s.valid);
  CHECK_EQ(s.outOfRangeSamples, 5);

  // Semua gagal: tidak valid.
  unsigned long none[5] = {0, 0, 0, 0, 0};
  s = summarizeEchoes(none, 5, 2.0f, 200.0f, 3);
  CHECK(!s.valid);
  CHECK_EQ(s.timeoutSamples, 5);
}

/* ---------------- Rumus tangki: harus sama dengan v1 ---------------- */

void checkLevelMatchesV1(const TankGeometry &tank, float rawCm) {
  configureV1Tank(tank);
  v1ref::fakeSensorValid = true;
  v1ref::fakeRawCm = rawCm;
  CHECK(v1ref::updateMeasurement());

  LevelReading level = levelFromRawDistance(tank, rawCm);
  CHECK_EQ(level.distanceRawCm, v1ref::distanceRawCm);
  CHECK_EQ(level.distanceCm, v1ref::distanceCm);
  CHECK_EQ(level.fuelHeightCm, v1ref::fuelHeightCm);
  CHECK_EQ(level.volumeLiter, v1ref::volumeLiter);
  CHECK_EQ(level.volumeMinus10Liter, v1ref::volumeMinus10Liter);
  CHECK_EQ(level.fillPercent, v1ref::fillPercent);
  CHECK_EQ(maxRawDistanceCm(tank), v1ref::maxRawDistanceCm());
}

void testTankMathMatchesV1() {
  const TankGeometry tanks[] = {boxTank(), smallDailyTank(), cylinderTank()};
  for (const TankGeometry &tank : tanks) {
    const float maxRaw = maxRawDistanceCm(tank);
    for (float raw = 0.0f; raw <= maxRaw + 5.0f; raw += 0.7f) checkLevelMatchesV1(tank, raw);
    for (float height = -5.0f; height <= maxFuelHeightCm(tank) + 5.0f; height += 0.37f) {
      configureV1Tank(tank);
      CHECK_EQ(volumeLiterAtHeight(tank, height), v1ref::calculateVolumeLiter(height));
    }
  }
  // v1 dengan sensor gagal tidak mengubah angka; v2 tidak pernah memanggil rumus itu.
  v1ref::fakeSensorValid = false;
  CHECK(!v1ref::updateMeasurement());
}

void testChangeThreshold() {
  // Balok 1200 L: 3% = 36 L, 1,5 cm = 1,5 x 12 L = 18 L, jadi ambang 36 L.
  CHECK_NEAR(defaultChangeThresholdLiter(boxTank(), 3.0f, 1.5f, 0.0f), 36.0, 0.001);
  // Tangki harian kecil: 3% = 7,275 L dan 1,5 cm = 1,5 x 4,85 L = 7,275 L.
  CHECK_NEAR(defaultChangeThresholdLiter(smallDailyTank(), 3.0f, 1.5f, 0.0f), 7.275, 0.001);
  // Silinder rebah 5000 L: 3% = 150 L, 1,5 cm di bagian terlebar = 63,675 L.
  CHECK_NEAR(defaultChangeThresholdLiter(cylinderTank(), 3.0f, 1.5f, 0.0f), 150.0, 0.001);
  // Angka tetap memaksa ambang tertentu.
  CHECK_NEAR(defaultChangeThresholdLiter(boxTank(), 3.0f, 1.5f, 50.0f), 50.0, 0.001);
  // Ambang tidak pernah di bawah 0,5 L.
  TankGeometry tiny = {false, 1.0f, 1.0f, 1.0f, 0.0f, 1.0f, 1.0f};
  CHECK_NEAR(defaultChangeThresholdLiter(tiny, 3.0f, 1.5f, 0.0f), 0.5, 0.001);
}

/* ---------------- Aturan kirim ---------------- */

ReportPolicyConfig defaultPolicy() {
  return ReportPolicyConfig{SOLARTANK_HEARTBEAT_INTERVAL_MS, SOLARTANK_FAST_MODE_DURATION_MS, 36.0f,
                            SOLARTANK_CHANGE_CONFIRM_COUNT};
}

// Satu langkah: putuskan, lalu catat hasil kirim (sukses kecuali diminta gagal).
ReportReason step(ReportPolicyState &state, const ReportPolicyConfig &config, uint32_t nowMs,
                  bool valid, float liter, bool postSucceeds = true) {
  ReportReason reason = decideReport(state, config, nowMs, valid, liter);
  recordReportResult(state, config, nowMs, reason, postSucceeds, liter);
  return reason;
}

void testPolicyNeverReportsInvalid() {
  ReportPolicyConfig config = defaultPolicy();
  ReportPolicyState state;
  resetReportPolicy(state);
  // Sebelum ada pengukuran valid: tidak ada BOOT.
  for (uint32_t t = 0; t < 600000; t += 20000) CHECK_EQ(step(state, config, t, false, 999.0f), REPORT_NONE);
  CHECK_EQ(step(state, config, 600000, true, 600.0f), REPORT_BOOT);
  // Setelah itu, walau tanda hidup sudah jatuh tempo atau CHANGE tertunda,
  // pengukuran tidak valid tidak menghasilkan kiriman.
  CHECK_EQ(step(state, config, 900000, false, 0.0f), REPORT_NONE);
  state.changePending = true;
  CHECK_EQ(step(state, config, 920000, false, 0.0f), REPORT_NONE);
  CHECK(state.changePending);
}

void testBootAndRetry() {
  ReportPolicyConfig config = defaultPolicy();
  ReportPolicyState state;
  resetReportPolicy(state);
  CHECK_EQ(step(state, config, 0, true, 600.0f, false), REPORT_BOOT);
  CHECK(!state.hasReported);
  CHECK_EQ(step(state, config, 20000, false, 0.0f), REPORT_NONE);
  CHECK_EQ(step(state, config, 40000, true, 601.0f), REPORT_BOOT);
  CHECK(state.hasReported);
  CHECK_NEAR(state.lastReportedLiter, 601.0, 0.001);
}

void testStableHeartbeat() {
  ReportPolicyConfig config = defaultPolicy();
  ReportPolicyState state;
  resetReportPolicy(state);
  CHECK_EQ(step(state, config, 0, true, 600.0f), REPORT_BOOT);
  int heartbeats = 0;
  int others = 0;
  for (uint32_t t = 20000; t <= 3600000; t += 20000) {
    float noisy = 600.0f + ((t / 20000) % 2 == 0 ? 12.0f : -12.0f);  // riak +-1 cm
    ReportReason r = step(state, config, t, true, noisy);
    if (r == REPORT_HEARTBEAT) heartbeats++;
    else if (r != REPORT_NONE) others++;
  }
  CHECK_EQ(heartbeats, 30);  // 1 jam / 2 menit
  CHECK_EQ(others, 0);
}

void testChangeNeedsConfirmation() {
  ReportPolicyConfig config = defaultPolicy();
  ReportPolicyState state;
  resetReportPolicy(state);
  step(state, config, 0, true, 600.0f);
  // Dua kali di luar ambang lalu kembali: bukan perubahan.
  CHECK_EQ(step(state, config, 20000, true, 640.0f), REPORT_NONE);
  CHECK_EQ(step(state, config, 40000, true, 640.0f), REPORT_NONE);
  CHECK_EQ(step(state, config, 60000, true, 610.0f), REPORT_NONE);
  // Arah berbalik memulai hitungan baru.
  CHECK_EQ(step(state, config, 80000, true, 640.0f), REPORT_NONE);
  CHECK_EQ(step(state, config, 100000, true, 560.0f), REPORT_NONE);
  CHECK_EQ(step(state, config, 120000, true, 560.0f), REPORT_HEARTBEAT);
  // Tiga kali berturut-turut di luar ambang: CHANGE pada yang ketiga.
  CHECK_EQ(step(state, config, 140000, true, 520.0f), REPORT_NONE);
  CHECK_EQ(step(state, config, 160000, true, 518.0f), REPORT_NONE);
  CHECK_EQ(step(state, config, 180000, true, 515.0f), REPORT_CHANGE);
  CHECK_NEAR(state.lastReportedLiter, 515.0, 0.001);
  // Pengukuran tidak valid di tengah hitungan tidak mengulang hitungan.
  ReportPolicyState other;
  resetReportPolicy(other);
  step(other, config, 0, true, 600.0f);
  CHECK_EQ(step(other, config, 20000, true, 700.0f), REPORT_NONE);
  CHECK_EQ(step(other, config, 40000, false, 0.0f), REPORT_NONE);
  CHECK_EQ(step(other, config, 60000, true, 700.0f), REPORT_NONE);
  CHECK_EQ(step(other, config, 80000, true, 700.0f), REPORT_CHANGE);
}

void testFastModeWindow() {
  ReportPolicyConfig config = defaultPolicy();
  ReportPolicyState state;
  resetReportPolicy(state);
  step(state, config, 0, true, 600.0f);
  step(state, config, 20000, true, 700.0f);
  step(state, config, 40000, true, 700.0f);
  CHECK_EQ(step(state, config, 60000, true, 700.0f), REPORT_CHANGE);
  int fast = 0;
  for (uint32_t t = 80000; t < 60000 + SOLARTANK_FAST_MODE_DURATION_MS; t += 20000) {
    if (step(state, config, t, true, 701.0f) == REPORT_FAST) fast++;
  }
  CHECK_EQ(fast, 14);  // tiap 20 detik selama sisa 5 menit
  // Setelah jendela habis, kembali ke tanda hidup saja.
  CHECK_EQ(step(state, config, 60000 + SOLARTANK_FAST_MODE_DURATION_MS, true, 701.0f), REPORT_NONE);
  CHECK(!state.fastMode);
}

void testFailedChangeIsKept() {
  ReportPolicyConfig config = defaultPolicy();
  ReportPolicyState state;
  resetReportPolicy(state);
  step(state, config, 0, true, 600.0f);
  step(state, config, 20000, true, 700.0f);
  step(state, config, 40000, true, 700.0f);
  CHECK_EQ(step(state, config, 60000, true, 700.0f, false), REPORT_CHANGE);
  CHECK(state.changePending);
  // Sensor sempat gagal, lalu volume kembali ke dalam ambang dari kiriman lama
  // (610 L vs 600 L). Tanpa catatan tertunda, kejadian itu akan hilang; CHANGE
  // tetap dikirim dengan angka terbaru.
  CHECK_EQ(step(state, config, 80000, false, 0.0f), REPORT_NONE);
  CHECK_EQ(step(state, config, 100000, true, 610.0f, false), REPORT_CHANGE);
  CHECK(state.changePending);
  CHECK_EQ(step(state, config, 120000, true, 610.0f), REPORT_CHANGE);
  CHECK(!state.changePending);
  CHECK(state.fastMode);
  CHECK_NEAR(state.lastReportedLiter, 610.0, 0.001);
}

void testFailedHeartbeatRetries() {
  ReportPolicyConfig config = defaultPolicy();
  ReportPolicyState state;
  resetReportPolicy(state);
  step(state, config, 0, true, 600.0f);
  CHECK_EQ(step(state, config, 120000, true, 600.0f, false), REPORT_HEARTBEAT);
  CHECK_EQ(step(state, config, 140000, true, 600.0f), REPORT_HEARTBEAT);
  CHECK_EQ(step(state, config, 160000, true, 600.0f), REPORT_NONE);
}

void testMillisWraparound() {
  ReportPolicyConfig config = defaultPolicy();
  ReportPolicyState state;
  resetReportPolicy(state);
  const uint32_t nearEnd = 0xFFFFFFFFu - 50000u;
  CHECK_EQ(step(state, config, nearEnd, true, 600.0f), REPORT_BOOT);
  CHECK_EQ(step(state, config, nearEnd + 100000u, true, 600.0f), REPORT_NONE);  // sudah lewat nol
  CHECK_EQ(step(state, config, nearEnd + 120000u, true, 600.0f), REPORT_HEARTBEAT);
}

/* ---------------- Pengaturan tersimpan ---------------- */

DeviceSettings defaultSettings() {
  DeviceSettings s;
  std::strcpy(s.apiUrl, "https://server.example.test/api/ingest");
  s.sampleIntervalMs = 20000;
  s.heartbeatIntervalMs = 120000;
  s.changeThresholdLiter = 0.0f;
  s.changePercentTenths = 30;
  s.appliedConfigId[0] = '\0';
  return s;
}

void testIngestUrlMatchesV1() {
  const char *inputs[] = {"",
                          "https://server.example.test",
                          "https://server.example.test/",
                          "https://server.example.test///",
                          "  https://server.example.test/api/ingest  ",
                          "https://server.example.test/api/ingest/",
                          "http://127.0.0.1:3001",
                          "/api/ingest"};
  for (const char *input : inputs) {
    char out[API_URL_MAX_LENGTH];
    CHECK(buildIngestUrl(input, out, sizeof(out)));
    String v1 = v1ref::buildIngestUrl(String(input));
    CHECK_EQ(std::string(out), v1.str());
  }
  char tooSmall[8];
  CHECK(!buildIngestUrl("https://server.example.test", tooSmall, sizeof(tooSmall)));
}

void testSettingsParsing() {
  DeviceSettings s = defaultSettings();
  CHECK(settingsAreValid(s));

  CHECK(parseSettingsText("api_url=http://127.0.0.1:3011/api/ingest\nsample_ms=30000\n"
                          "heartbeat_ms=180000\nchange_liter=40.50\nbaris_lain=diabaikan\n",
                          s));
  CHECK_EQ(std::string(s.apiUrl), std::string("http://127.0.0.1:3011/api/ingest"));
  CHECK_EQ(s.sampleIntervalMs, 30000u);
  CHECK_EQ(s.heartbeatIntervalMs, 180000u);
  CHECK_NEAR(s.changeThresholdLiter, 40.5, 0.001);

  // Baris dengan akhir CRLF tetap terbaca.
  DeviceSettings crlf = defaultSettings();
  CHECK(parseSettingsText("sample_ms=25000\r\nheartbeat_ms=125000\r\n", crlf));
  CHECK_EQ(crlf.sampleIntervalMs, 25000u);

  // Nilai rusak atau di luar batas: pengaturan asal tidak berubah.
  const char *bad[] = {"sample_ms=abc\n",
                       "sample_ms=1000\n",
                       "heartbeat_ms=10000\n",
                       "heartbeat_ms=900000\n",
                       "sample_ms=200000\n",
                       "api_url=ftp://server.example.test\n",
                       "api_url=https://server example.test\n",
                       "change_liter=-1\n",
                       "change_liter=12x\n"};
  for (const char *text : bad) {
    DeviceSettings before = defaultSettings();
    DeviceSettings copy = before;
    CHECK(!parseSettingsText(text, copy));
    CHECK_EQ(copy.sampleIntervalMs, before.sampleIntervalMs);
    CHECK_EQ(copy.heartbeatIntervalMs, before.heartbeatIntervalMs);
    CHECK_EQ(std::string(copy.apiUrl), std::string(before.apiUrl));
  }

  // Simpan lalu baca lagi memberi hasil yang sama.
  DeviceSettings saved = defaultSettings();
  saved.changeThresholdLiter = 12.25f;
  char text[400];
  CHECK(formatSettingsText(saved, text, sizeof(text)));
  DeviceSettings loaded = defaultSettings();
  loaded.changeThresholdLiter = 0.0f;
  CHECK(parseSettingsText(text, loaded));
  CHECK_EQ(std::string(loaded.apiUrl), std::string(saved.apiUrl));
  CHECK_NEAR(loaded.changeThresholdLiter, 12.25, 0.001);

  uint32_t ms = 0;
  CHECK(parseSecondsToMs("20", SAMPLE_INTERVAL_MIN_MS, SAMPLE_INTERVAL_MAX_MS, ms));
  CHECK_EQ(ms, 20000u);
  CHECK(!parseSecondsToMs("4", SAMPLE_INTERVAL_MIN_MS, SAMPLE_INTERVAL_MAX_MS, ms));
  CHECK(!parseSecondsToMs("301", SAMPLE_INTERVAL_MIN_MS, SAMPLE_INTERVAL_MAX_MS, ms));
  CHECK(!parseSecondsToMs("99999999999", SAMPLE_INTERVAL_MIN_MS, SAMPLE_INTERVAL_MAX_MS, ms));
  CHECK(!parseSecondsToMs("", SAMPLE_INTERVAL_MIN_MS, SAMPLE_INTERVAL_MAX_MS, ms));
  float liter = 0.0f;
  CHECK(parseLiter("36.5", 1200.0f, liter));
  CHECK(!parseLiter("1300", 1200.0f, liter));
}

/* ---------------- Keamanan koneksi ---------------- */

void testConnectionMode() {
  // Bawaan: https selalu diperiksa. Tidak ada keadaan yang menurunkannya.
  CHECK_EQ(connectionModeFor("https://server.example.test/api/ingest", false), CONNECTION_HTTPS_VERIFIED);
  CHECK_EQ(connectionModeFor("https://server.example.test/api/ingest", false), CONNECTION_HTTPS_VERIFIED);
  // Hanya saklar lab yang mematikan pemeriksaan.
  CHECK_EQ(connectionModeFor("https://server.example.test/api/ingest", true), CONNECTION_HTTPS_INSECURE_LAB);
  // http tetap http, dengan atau tanpa saklar.
  CHECK_EQ(connectionModeFor("http://127.0.0.1:3011/api/ingest", false), CONNECTION_HTTP_LAB);
  CHECK_EQ(connectionModeFor("http://127.0.0.1:3011/api/ingest", true), CONNECTION_HTTP_LAB);
  const char *invalid[] = {"", "https://", "http://", "ftp://server.example.test", "HTTPS://server.example.test",
                           "/api/ingest", "server.example.test"};
  for (const char *url : invalid) {
    CHECK_EQ(connectionModeFor(url, false), CONNECTION_INVALID_URL);
    CHECK_EQ(connectionModeFor(url, true), CONNECTION_INVALID_URL);
  }
  CHECK_EQ(connectionModeFor(nullptr, false), CONNECTION_INVALID_URL);
  // Nama mode yang dicetak ke serial jelas berbeda.
  CHECK(std::strstr(connectionModeName(CONNECTION_HTTPS_VERIFIED), "diperiksa") != nullptr);
  CHECK(std::strstr(connectionModeName(CONNECTION_HTTPS_INSECURE_LAB), "TANPA") != nullptr);
}

void testClockRule() {
  // 1 Desember 2026 00:00 UTC = 20.788 hari sejak 1 Januari 1970.
  CHECK_EQ(static_cast<unsigned long>(SOLARTANK_CLOCK_MIN_EPOCH), 20788UL * 86400UL);
  const uint32_t min = SOLARTANK_CLOCK_MIN_EPOCH;
  CHECK(!clockIsValid(0, min));        // baru menyala, NTP belum jalan
  CHECK(!clockIsValid(5, min));        // beberapa detik setelah menyala
  CHECK(!clockIsValid(min - 1, min));
  CHECK(clockIsValid(min, min));
  CHECK(clockIsValid(1798160000u, min));  // Desember 2026

  // https terverifikasi: jam salah atau akar gagal dimuat = tidak kirim.
  CHECK_EQ(checkBeforeSend(CONNECTION_HTTPS_VERIFIED, 5, min, true), SEND_BLOCKED_CLOCK);
  CHECK_EQ(checkBeforeSend(CONNECTION_HTTPS_VERIFIED, 1798160000u, min, false), SEND_BLOCKED_NO_TRUST_ANCHORS);
  CHECK_EQ(checkBeforeSend(CONNECTION_HTTPS_VERIFIED, 5, min, false), SEND_BLOCKED_NO_TRUST_ANCHORS);
  CHECK_EQ(checkBeforeSend(CONNECTION_HTTPS_VERIFIED, 1798160000u, min, true), SEND_ALLOWED);
  // Mode lab tidak memeriksa sertifikat, jadi tidak butuh jam (server lab sering tanpa internet).
  CHECK_EQ(checkBeforeSend(CONNECTION_HTTPS_INSECURE_LAB, 5, min, false), SEND_ALLOWED);
  CHECK_EQ(checkBeforeSend(CONNECTION_HTTP_LAB, 5, min, false), SEND_ALLOWED);
  CHECK_EQ(checkBeforeSend(CONNECTION_INVALID_URL, 1798160000u, min, true), SEND_BLOCKED_INVALID_URL);
  CHECK(std::strstr(sendGateMessage(SEND_BLOCKED_CLOCK), "NTP") != nullptr);
}

// Kiriman yang ditahan karena jam dicatat gagal: BOOT dan CHANGE tetap menunggu,
// lalu terkirim dengan angka terbaru setelah jam benar.
void testClockBlockKeepsPendingReports() {
  ReportPolicyConfig config = defaultPolicy();
  ReportPolicyState state;
  resetReportPolicy(state);
  const uint32_t min = SOLARTANK_CLOCK_MIN_EPOCH;
  auto stepWithClock = [&](uint32_t nowMs, float liter, uint32_t epoch) {
    ReportReason reason = decideReport(state, config, nowMs, true, liter);
    const bool sent = reason != REPORT_NONE &&
                      checkBeforeSend(CONNECTION_HTTPS_VERIFIED, epoch, min, true) == SEND_ALLOWED;
    recordReportResult(state, config, nowMs, reason, sent, liter);
    return reason;
  };
  // Jam belum benar selama 2 menit pertama: BOOT diputuskan tiap pengukuran, tidak pernah terkirim.
  for (uint32_t t = 0; t < 120000; t += 20000) {
    CHECK_EQ(stepWithClock(t, 600.0f, t / 1000), REPORT_BOOT);
    CHECK(!state.hasReported);
  }
  // Jam benar: BOOT terkirim sekali.
  CHECK_EQ(stepWithClock(120000, 601.0f, min + 120), REPORT_BOOT);
  CHECK(state.hasReported);
  CHECK_EQ(stepWithClock(140000, 601.0f, min + 140), REPORT_NONE);

  // Perubahan terkonfirmasi saat jam sempat hilang (misalnya alat restart tanpa
  // internet): CHANGE tertunda, terkirim begitu jam benar lagi.
  stepWithClock(160000, 700.0f, min + 160);
  stepWithClock(180000, 700.0f, min + 180);
  CHECK_EQ(stepWithClock(200000, 700.0f, 7), REPORT_CHANGE);
  CHECK(state.changePending);
  CHECK_EQ(stepWithClock(220000, 702.0f, min + 220), REPORT_CHANGE);
  CHECK(!state.changePending);
  CHECK_NEAR(state.lastReportedLiter, 702.0, 0.001);
}

void testUrlHostPort() {
  struct Case {
    const char *url;
    const char *host;
    uint16_t port;
  };
  const Case good[] = {
    {"https://server.example.test/api/ingest", "server.example.test", 443},
    {"https://server.example.test", "server.example.test", 443},
    {"https://server.example.test:8443/api/ingest", "server.example.test", 8443},
    {"http://127.0.0.1:3011/api/ingest", "127.0.0.1", 3011},
    {"http://server.example.test/api/ingest", "server.example.test", 80},
    {"https://nama:sandi@server.example.test/api/ingest", "server.example.test", 443},
    {"https://server.example.test?x=1", "server.example.test", 443},
    {"https://server.example.test#bagian", "server.example.test", 443},
    {"https://server.example.test:65535/", "server.example.test", 65535},
  };
  for (const Case &c : good) {
    char host[URL_HOST_MAX_LENGTH] = "";
    uint16_t port = 0;
    CHECK(parseUrlHostPort(c.url, host, sizeof(host), port));
    CHECK_EQ(std::string(host), std::string(c.host));
    CHECK_EQ(port, c.port);
  }
  const char *bad[] = {"ftp://server.example.test/", "https://", "https:///api/ingest", "https://:443/",
                       "https://server.example.test:/", "https://server.example.test:0/",
                       "https://server.example.test:65536/", "https://server.example.test:12a/",
                       "https://server.example.test:123456/", "https://[::1]:443/", "https://ser ver.example.test/",
                       "https://nama@/"};
  for (const char *url : bad) {
    char host[URL_HOST_MAX_LENGTH] = "";
    uint16_t port = 0;
    CHECK(!parseUrlHostPort(url, host, sizeof(host), port));
  }
  // Nama host lebih panjang dari tempatnya ditolak, bukan dipotong.
  std::string longHost = "https://" + std::string(URL_HOST_MAX_LENGTH, 'a') + ".example.test/";
  char host[URL_HOST_MAX_LENGTH];
  uint16_t port = 0;
  CHECK(!parseUrlHostPort(longHost.c_str(), host, sizeof(host), port));
  CHECK(!parseUrlHostPort(nullptr, host, sizeof(host), port));
}

void testTlsBuffersAndMemory() {
  TlsBufferPlan small = planTlsBuffers(true, SOLARTANK_TLS_FULL_RECEIVE_BUFFER);
  CHECK_EQ(small.receiveBytes, 512);
  CHECK_EQ(small.sendBytes, 512);
  TlsBufferPlan full = planTlsBuffers(false, TLS_LARGEST_RECORD_BYTES);
  CHECK_EQ(full.receiveBytes, 16384);
  CHECK_EQ(full.sendBytes, 512);

  // Kebutuhan = buffer + tambahan protokol + konteks TLS 3.408 B + pemeriksa X.509 3.064 B.
  CHECK_EQ(tlsHeapNeeded(small), 512u + 325u + 512u + 85u + 3408u + 3064u);  // 7.906 B
  CHECK_EQ(tlsHeapNeeded(full), 16384u + 325u + 512u + 85u + 3408u + 3064u);  // 23.778 B

  const uint32_t reserve = SOLARTANK_TLS_HEAP_RESERVE_BYTES;
  const uint32_t needFull = tlsHeapNeeded(full) + reserve;
  const uint32_t blockFull = 16384u + 325u;
  CHECK(enoughHeapForTls(full, needFull, blockFull, reserve));
  CHECK(!enoughHeapForTls(full, needFull - 1, blockFull, reserve));   // total kurang 1 B
  CHECK(!enoughHeapForTls(full, 60000, blockFull - 1, reserve));      // blok terbesar kurang 1 B
  CHECK(enoughHeapForTls(small, tlsHeapNeeded(small) + reserve, 837, reserve));
  // Contoh nyata: sisa 30 KB dengan blok terbesar 14 KB cukup untuk server
  // dengan rekaman kecil, tetapi tidak untuk server tanpa rekaman kecil.
  CHECK(enoughHeapForTls(small, 30000, 14000, reserve));
  CHECK(!enoughHeapForTls(full, 30000, 14000, reserve));
  // Buffer bawaan memuat rekaman terbesar yang pernah terukur (4.740 B) dari
  // server tanpa rekaman kecil, dan muat di blok 14 KB itu.
  TlsBufferPlan medium = planTlsBuffers(false, SOLARTANK_TLS_FULL_RECEIVE_BUFFER);
  CHECK(medium.receiveBytes >= 4740u + 1024u);
  CHECK(enoughHeapForTls(medium, 30000, 14000, reserve));
}

// Satu aturan buffer untuk bacaan, check-in, potongan, dan pemeriksaan awal.
void testTlsRecordState() {
  const uint16_t medium = SOLARTANK_TLS_FULL_RECEIVE_BUFFER;
  TlsRecordState state;
  resetTlsRecordState(state);
  CHECK_EQ(planTlsBuffersFor(state, medium).receiveBytes, medium);
  state.smallRecords = true;
  CHECK_EQ(planTlsBuffersFor(state, medium).receiveBytes, 512);

  // Rekaman yang tidak muat menaikkan buffer satu tingkat, lalu berhenti.
  CHECK(noteRecordTooLarge(state, medium));
  CHECK_EQ(planTlsBuffersFor(state, medium).receiveBytes, medium);
  CHECK(noteRecordTooLarge(state, medium));
  CHECK_EQ(planTlsBuffersFor(state, medium).receiveBytes, 16384);
  CHECK(!noteRecordTooLarge(state, medium));
  CHECK_EQ(planTlsBuffersFor(state, medium).receiveBytes, 16384);

  // Memori kurang untuk 16 KB: setelah tiga kali ditahan, kembali ke buffer
  // sedang supaya alat tidak diam selamanya.
  CHECK(!noteMemoryCheck(state, false));
  CHECK(!noteMemoryCheck(state, false));
  CHECK(noteMemoryCheck(state, false));
  CHECK_EQ(planTlsBuffersFor(state, medium).receiveBytes, medium);
  // Buffer sedang yang ditahan karena memori tidak mengubah apa pun.
  for (int i = 0; i < 10; i++) CHECK(!noteMemoryCheck(state, false));
  CHECK_EQ(planTlsBuffersFor(state, medium).receiveBytes, medium);
  // Memori yang cukup di antaranya mengulang hitungan.
  noteRecordTooLarge(state, medium);
  noteMemoryCheck(state, false);
  noteMemoryCheck(state, false);
  CHECK(!noteMemoryCheck(state, true));
  CHECK(!noteMemoryCheck(state, false));
  CHECK_EQ(planTlsBuffersFor(state, medium).receiveBytes, 16384);

  // Bila buffer sengaja diisi 16 KB saat kompilasi, tidak ada tingkat lagi.
  resetTlsRecordState(state);
  CHECK(!noteRecordTooLarge(state, TLS_LARGEST_RECORD_BYTES));
}

void testTlsErrorHints() {
  const int codes[] = {TLS_ERROR_OUT_OF_MEMORY, TLS_ERROR_RECORD_TOO_LARGE, TLS_ERROR_EXPIRED,
                       TLS_ERROR_BAD_SERVER_NAME, TLS_ERROR_NOT_TRUSTED};
  const char *fallback = tlsErrorHint(9999);
  for (int code : codes) CHECK(std::strcmp(tlsErrorHint(code), fallback) != 0);
  CHECK(std::strstr(tlsErrorHint(TLS_ERROR_NOT_TRUSTED), "palsu") != nullptr);
  CHECK(std::strstr(tlsErrorHint(TLS_ERROR_EXPIRED), "jam") != nullptr);
  CHECK_EQ(std::string(tlsErrorHint(TLS_ERROR_TIME_UNKNOWN)), std::string(tlsErrorHint(TLS_ERROR_EXPIRED)));
}

void testTrustAnchorsHeader() {
  // Isinya dicek lebih rinci oleh bukti TLS (scripts/firmware-tls-proof.mjs).
  CHECK_EQ(TRUST_ANCHOR_COUNT, static_cast<size_t>(3));
  for (size_t i = 0; i < TRUST_ANCHOR_COUNT; i++) {
    const std::string pem = TRUST_ANCHORS[i];
    CHECK(pem.find("-----BEGIN CERTIFICATE-----") == 1);
    CHECK(pem.size() > 600);
    CHECK(pem.rfind("-----END CERTIFICATE-----\n") == pem.size() - 26);
    CHECK(pem.find("PRIVATE") == std::string::npos);
    CHECK(std::count(pem.begin(), pem.end(), '-') == 20);  // tepat satu sertifikat per blok
  }
}

void testOtaPolicy() {
  // Tidak ada OTA tanpa tanda tangan: tanpa kunci publik, OTA mati.
  CHECK_EQ(otaModeForBuild(true), OTA_SIGNED_ONLY);
  CHECK_EQ(otaModeForBuild(false), OTA_DISABLED_NO_KEY);
  CHECK(std::strstr(otaModeName(OTA_SIGNED_ONLY), "bertanda tangan") != nullptr);
  CHECK(std::strstr(otaModeName(OTA_DISABLED_NO_KEY), "USB") != nullptr);
  // Tanda tangan salah punya pesan sendiri; galat akhir lain tidak menyebut tanda tangan.
  const char *signature = otaErrorHint(OTA_ERROR_END, UPDATE_ERROR_SIGNATURE);
  CHECK(std::strstr(signature, "DITOLAK") != nullptr);
  CHECK(std::strstr(otaErrorHint(OTA_ERROR_END, 5), "DITOLAK") == nullptr);
  CHECK(std::strstr(otaErrorHint(OTA_ERROR_AUTH, 0), "sandi") != nullptr);
  CHECK(std::strcmp(otaErrorHint(OTA_ERROR_CONNECT, 0), otaErrorHint(OTA_ERROR_RECEIVE, 0)) == 0);
  // Setiap galat menyebut bahwa program lama tetap dipakai, kecuali sandi salah (tidak pernah mulai).
  const int errors[] = {OTA_ERROR_BEGIN, OTA_ERROR_CONNECT, OTA_ERROR_RECEIVE, OTA_ERROR_END, 99};
  for (int error : errors) CHECK(std::strstr(otaErrorHint(error, 0), "program lama") != nullptr);
}

/* ---------------- Isi kiriman: harus sama dengan v1 ---------------- */

struct PayloadCase {
  TankGeometry tank;
  float rawCm;
  const char *deviceId;
};

PayloadInputs makeInputs(const PayloadCase &c, const LevelReading &level, const EchoSummary &echo) {
  PayloadInputs in;
  in.deviceId = c.deviceId;
  in.deviceLabel = "NodeMCU Ultrasonic Demo";
  in.expectedReportIntervalSec = SOLARTANK_HEARTBEAT_INTERVAL_MS / 1000UL;
  in.timestamp = 1798160000u;
  in.siteCode = "CONTOH-SATU";
  in.siteName = "STO Contoh Satu";
  in.areaLabel = "Area Contoh";
  in.regionalLabel = "TREG 5";
  in.wilayahLabel = "TIF 3";
  in.latitude = 0.0f;  // koordinat contoh sengaja 0, bukan lokasi sungguhan
  in.longitude = 0.0f;
  in.tankShape = c.tank.horizontalCylinder ? "horizontal-cylinder" : "rectangular";
  in.capacityLiter = c.tank.capacityLiter;
  in.lengthCm = c.tank.lengthCm;
  in.widthCm = c.tank.widthCm;
  in.heightCm = c.tank.heightCm;
  in.diameterCm = c.tank.diameterCm;
  in.sensorMountHeightCm = c.tank.sensorTopOffsetCm;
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
  return in;
}

// Mengisi variabel global v1 dengan nilai yang sama, lalu memanggil buildPayload() v1 asli.
String buildV1Payload(const PayloadInputs &in) {
  v1ref::deviceIdActive = in.deviceId;
  v1ref::deviceLabel = in.deviceLabel;
  v1ref::EXPECTED_REPORT_INTERVAL_SEC = in.expectedReportIntervalSec;
  v1ref::fakeEpochSeconds = in.timestamp;
  v1ref::siteCode = in.siteCode;
  v1ref::siteName = in.siteName;
  v1ref::areaLabel = in.areaLabel;
  v1ref::regionalLabel = in.regionalLabel;
  v1ref::wilayahLabel = in.wilayahLabel;
  v1ref::LAT_FIXED = in.latitude;
  v1ref::LNG_FIXED = in.longitude;
  v1ref::tankShape = in.tankShape;
  v1ref::TANK_CAPACITY_LITER = in.capacityLiter;
  v1ref::TANK_LENGTH_CM = in.lengthCm;
  v1ref::TANK_WIDTH_CM = in.widthCm;
  v1ref::TANK_HEIGHT_CM = in.heightCm;
  v1ref::TANK_DIAMETER_CM = in.diameterCm;
  v1ref::SENSOR_MOUNT_HEIGHT_CM = in.sensorMountHeightCm;
  v1ref::LOW_LEVEL_PERCENT = in.lowLevelPercent;
  v1ref::CRITICAL_LEVEL_PERCENT = in.criticalLevelPercent;
  v1ref::CONSUMPTION_LITER_PER_HOUR = in.consumptionLiterPerHour;
  v1ref::distanceRawCm = in.distanceRawCm;
  v1ref::distanceCm = in.distanceCm;
  v1ref::fuelHeightCm = in.fuelHeightCm;
  v1ref::volumeLiter = in.volumeLiter;
  v1ref::fillPercent = in.fillPercent;
  v1ref::lastUltraValidSamples = in.ultraValidSamples;
  v1ref::lastUltraTimeoutSamples = in.ultraTimeoutSamples;
  v1ref::lastUltraOutOfRangeSamples = in.ultraOutOfRangeSamples;
  WiFi.rssi = in.rssi;
  WiFi.ip = in.ip.str();
  return v1ref::buildPayload(in.batteryVoltage);
}

std::string readFile(const std::string &path) {
  std::ifstream file(path, std::ios::binary);
  std::stringstream buffer;
  buffer << file.rdbuf();
  std::string text = buffer.str();
  while (!text.empty() && (text.back() == '\n' || text.back() == '\r')) text.pop_back();
  return text;
}

void testPayloadMatchesV1(const std::string &fixturesDir, bool updateFixtures) {
  const PayloadCase cases[] = {
    {cylinderTank(), 190.5f, "demo-tph-01"},
    {boxTank(), 52.3f, "device-contoh-satu-000001"},
    {smallDailyTank(), 20.0f, "device-contoh-dua-000002"},
  };

  for (size_t i = 0; i < sizeof(cases) / sizeof(cases[0]); i++) {
    const PayloadCase &c = cases[i];
    unsigned long echoes[5] = {cmToDurationUs(c.rawCm), cmToDurationUs(c.rawCm), cmToDurationUs(c.rawCm),
                               0, cmToDurationUs(c.rawCm)};
    EchoSummary echo = summarizeEchoes(echoes, 5, 2.0f, maxRawDistanceCm(c.tank), 3);
    CHECK(echo.valid);
    LevelReading level = levelFromRawDistance(c.tank, echo.distanceRawCm);
    PayloadInputs in = makeInputs(c, level, echo);

    String v2 = buildContractV1Payload(in);
    String v1 = buildV1Payload(in);
    CHECK_EQ(v2.str(), v1.str());
    CHECK(v2.str().find("\"distance_cm\":") != std::string::npos);
    CHECK(v2.str().find("nan") == std::string::npos);

    if (i == 0 && !fixturesDir.empty()) {
      const std::string v1Path = fixturesDir + "/payload-v1-contoh.txt";
      const std::string v2Path = fixturesDir + "/payload-v2-contoh.txt";
      if (updateFixtures) {
        std::ofstream(v1Path, std::ios::binary) << v1.str() << "\n";
        std::ofstream(v2Path, std::ios::binary) << v2.str() << "\n";
        std::printf("Contoh payload ditulis ulang di %s\n", fixturesDir.c_str());
      } else {
        CHECK_EQ(readFile(v1Path), v1.str());
        CHECK_EQ(readFile(v2Path), v2.str());
      }
    }
  }
}

}  // namespace

int main(int argc, char **argv) {
  std::string fixturesDir;
  bool updateFixtures = false;
  for (int i = 1; i < argc; i++) {
    std::string arg = argv[i];
    if (arg == "--fixtures" && i + 1 < argc) fixturesDir = argv[++i];
    if (arg == "--update-fixtures") updateFixtures = true;
  }

  testEchoFilter();
  testTankMathMatchesV1();
  testChangeThreshold();
  testPolicyNeverReportsInvalid();
  testBootAndRetry();
  testStableHeartbeat();
  testChangeNeedsConfirmation();
  testFastModeWindow();
  testFailedChangeIsKept();
  testFailedHeartbeatRetries();
  testMillisWraparound();
  testIngestUrlMatchesV1();
  testSettingsParsing();
  testConnectionMode();
  testClockRule();
  testClockBlockKeepsPendingReports();
  testUrlHostPort();
  testTlsBuffersAndMemory();
  testTlsRecordState();
  testTlsErrorHints();
  testTrustAnchorsHeader();
  testOtaPolicy();
  networktests::runAll();
  addresstests::runAll();
  remotetests::runAll();
  identitytests::runAll();
  checkintests::runAll();
  testPayloadMatchesV1(fixturesDir, updateFixtures);

  std::printf("Tes firmware: %d pemeriksaan, %d gagal\n", testsupport::checks(), testsupport::failures());
  return testsupport::failures() == 0 ? 0 : 1;
}

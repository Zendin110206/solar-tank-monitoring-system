#pragma once

// Tes pemeliharaan jarak jauh (remote_maintenance.h). Dipanggil dari
// firmware_tests.cpp. Teks pembanding di sini sama dengan tes server
// (src/features/devices/tests/remote-maintenance-domain.test.ts), supaya
// format check-in di kedua sisi tidak bergeser diam-diam.

#include <string>
#include <vector>

#include "remote_maintenance.h"
#include "settings_store.h"
#include "test_support.h"

namespace remotetests {

using namespace ftm;

inline DeviceSettings baseSettings() {
  DeviceSettings s;
  strcpy(s.apiUrl, "https://server.example.test/api/ingest");
  s.sampleIntervalMs = 20000;
  s.heartbeatIntervalMs = 120000;
  s.changeThresholdLiter = 0.0f;
  s.changePercentTenths = 30;
  s.appliedConfigId[0] = '\0';
  return s;
}

const char *const GOOD_SHA = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

inline std::string fullReply() {
  return std::string("ftm_check_in=1\ncheck_in_sec=3600\n") +
         "config_id=cfg_abcdefgh\nsample_sec=30\nheartbeat_sec=300\nchange_percent=4.5\n" +
         "update_id=upd_abcdefgh\nupdate_release=2.2.0\nupdate_size=450000\n" + "update_sha256=" + GOOD_SHA +
         "\nupdate_profile=nodemcu-hcsr04-rectangular-v1\nupdate_device=device-contoh-1\n" +
         "update_chunk=16384\n";
}

inline void testSettingsLimitsMatchServer() {
  RemoteSettings ok = {20, 120, 30};
  CHECK(remoteSettingsValid(ok));
  RemoteSettings s = ok;
  s.sampleSec = 5;
  CHECK(remoteSettingsValid(s));
  s.sampleSec = 4;
  CHECK(!remoteSettingsValid(s));
  s = ok;
  s.sampleSec = 301;
  CHECK(!remoteSettingsValid(s));
  s = ok;
  s.heartbeatSec = 29;
  CHECK(!remoteSettingsValid(s));
  s = ok;
  s.heartbeatSec = 601;
  CHECK(!remoteSettingsValid(s));
  s = {60, 30, 30};
  CHECK(!remoteSettingsValid(s));  // tanda hidup lebih pendek dari ukur
  // R-01: tanda hidup minimal 2 x ukur (sama dengan server), supaya selalu ada
  // siklus tanpa kiriman bacaan untuk check-in.
  s = {30, 30, 30};
  CHECK(!remoteSettingsValid(s));
  s = {30, 59, 30};
  CHECK(!remoteSettingsValid(s));
  s = {30, 60, 30};
  CHECK(remoteSettingsValid(s));
  CHECK(!heartbeatLeavesFreeCycles(20000, 30000));
  CHECK(heartbeatLeavesFreeCycles(20000, 40000));
  s = ok;
  s.changeTenths = 9;
  CHECK(!remoteSettingsValid(s));
  s.changeTenths = 201;
  CHECK(!remoteSettingsValid(s));
  s.changeTenths = 200;
  CHECK(remoteSettingsValid(s));

  uint16_t tenths = 0;
  CHECK(parsePercentTenths("3", tenths) && tenths == 30);
  CHECK(parsePercentTenths("3.0", tenths) && tenths == 30);
  CHECK(parsePercentTenths("3,5", tenths) && tenths == 35);
  CHECK(!parsePercentTenths("3.55", tenths));
  CHECK(!parsePercentTenths("-1", tenths));
  CHECK(!parsePercentTenths("", tenths));
  char text[8];
  formatPercentTenths(45, text, sizeof(text));
  CHECK_EQ(std::string(text), std::string("4.5"));
}

inline void testSettingsFileWithRemoteFields() {
  DeviceSettings saved = baseSettings();
  saved.changePercentTenths = 45;
  strcpy(saved.appliedConfigId, "cfg_abcdefgh");
  char text[400];
  CHECK(formatSettingsText(saved, text, sizeof(text)));
  CHECK_EQ(std::string(text),
           std::string("api_url=https://server.example.test/api/ingest\nsample_ms=20000\nheartbeat_ms=120000\n"
                       "change_liter=0.00\nchange_percent=4.5\nconfig_id=cfg_abcdefgh\n"));
  DeviceSettings loaded = baseSettings();
  CHECK(parseSettingsText(text, loaded));
  CHECK_EQ(loaded.changePercentTenths, (uint16_t)45);
  CHECK_EQ(std::string(loaded.appliedConfigId), std::string("cfg_abcdefgh"));

  // Berkas lama (sebelum pemeliharaan jarak jauh) tetap terbaca.
  DeviceSettings old = baseSettings();
  CHECK(parseSettingsText("api_url=https://server.example.test/api/ingest\nsample_ms=25000\n"
                          "heartbeat_ms=125000\nchange_liter=0.00\n",
                          old));
  CHECK_EQ(old.sampleIntervalMs, 25000u);
  CHECK_EQ(old.changePercentTenths, (uint16_t)30);
  CHECK_EQ(std::string(old.appliedConfigId), std::string(""));

  // Nilai rusak: berkas ditolak seluruhnya, pengaturan asal tetap.
  const char *bad[] = {"config_id=pendek\n", "config_id=ada spasi di sini\n", "change_percent=0\n",
                       "change_percent=100.1\n", "change_percent=3.25\n"};
  for (const char *line : bad) {
    DeviceSettings copy = baseSettings();
    CHECK(!parseSettingsText(line, copy));
    CHECK_EQ(copy.changePercentTenths, (uint16_t)30);
    CHECK_EQ(std::string(copy.appliedConfigId), std::string(""));
  }
}

inline void testMaintenanceUrl() {
  char out[160];
  CHECK(buildMaintenanceUrl("https://server.example.test/api/ingest", "/api/device-maintenance/check-in", out,
                            sizeof(out)));
  CHECK_EQ(std::string(out), std::string("https://server.example.test/api/device-maintenance/check-in"));
  CHECK(buildMaintenanceUrl("http://127.0.0.1:3011/api/ingest", "/api/device-maintenance/firmware", out,
                            sizeof(out)));
  CHECK_EQ(std::string(out), std::string("http://127.0.0.1:3011/api/device-maintenance/firmware"));
  CHECK(!buildMaintenanceUrl("https://server.example.test/lain", "/x", out, sizeof(out)));
  char small[20];
  CHECK(!buildMaintenanceUrl("https://server.example.test/api/ingest", "/api/device-maintenance/check-in", small,
                             sizeof(small)));
}

inline void testCheckInSchedule() {
  CheckInSchedule s;
  resetCheckInSchedule(s, 1000, SOLARTANK_CHECKIN_INTERVAL_MS);
  CHECK(checkInDue(s, 1000));  // pertama: slot kosong pertama setelah menyala
  recordCheckIn(s, 50000, true);
  CHECK(!checkInDue(s, 50000 + 3599999UL));
  CHECK(checkInDue(s, 50000 + 3600000UL));

  // Gagal: 5, 10, 20, 40 menit, lalu paling jauh 60 menit.
  const uint32_t expected[] = {300000, 600000, 1200000, 2400000, 3600000, 3600000};
  uint32_t now = 100000;
  for (uint32_t delay : expected) {
    recordCheckIn(s, now, false);
    CHECK_EQ(s.nextDueMs - now, delay);
    now = s.nextDueMs;
  }
  // Hasil baru saat sedang jeda karena gagal: tidak memotong jeda.
  recordCheckIn(s, now, false);
  requestCheckInSoon(s, now + 1000);
  CHECK(!checkInDue(s, now + 1000));
  CHECK(checkInDue(s, now + 3600000UL));
  recordCheckIn(s, now, true);
  requestCheckInSoon(s, now + 10);
  CHECK(checkInDue(s, now + 10));

  // Jarak dari server hanya dipakai bila masuk batas alat.
  applyServerCheckInInterval(s, 60);
  CHECK_EQ(s.intervalMs, (uint32_t)SOLARTANK_CHECKIN_INTERVAL_MS);
  applyServerCheckInInterval(s, 7200);
  CHECK_EQ(s.intervalMs, 7200000u);
  applyServerCheckInInterval(s, 100000);
  CHECK_EQ(s.intervalMs, 7200000u);

  // millis() kembali ke nol (kira-kira tiap 49 hari): jadwal tetap benar.
  CheckInSchedule wrap;
  resetCheckInSchedule(wrap, 0xFFFFF000UL, SOLARTANK_CHECKIN_INTERVAL_MS);
  recordCheckIn(wrap, 0xFFFFF000UL, true);
  CHECK(!checkInDue(wrap, 1000));
  // Hitungan sengaja dibungkus ke 32 bit seperti millis() di ESP8266. Tanpa
  // cast, kompilator 64 bit menganggapnya luapan dan tes gagal dikompilasi.
  CHECK(checkInDue(wrap, static_cast<uint32_t>(0xFFFFF000UL + 3600000UL)));
}

inline void testReplyParsing() {
  CheckInReply reply;
  CHECK(parseCheckInReply(fullReply().c_str(), reply));
  CHECK(reply.hasConfig && reply.hasUpdate);
  CHECK_EQ(reply.checkInSec, 3600u);
  CHECK_EQ(std::string(reply.configId), std::string("cfg_abcdefgh"));
  CHECK_EQ(reply.config.sampleSec, 30u);
  CHECK_EQ(reply.config.heartbeatSec, 300u);
  CHECK_EQ(reply.config.changeTenths, (uint16_t)45);
  CHECK_EQ(reply.updateSize, 450000u);
  CHECK_EQ(std::string(reply.updateDevice), std::string("device-contoh-1"));
  CHECK_EQ(reply.updateChunk, 16384u);

  CheckInReply empty;
  CHECK(parseCheckInReply("ftm_check_in=1\ncheck_in_sec=3600\nkunci_baru=diabaikan\n", empty));
  CHECK(!empty.hasConfig && !empty.hasUpdate);

  // Jawaban rusak ditolak seluruhnya: tidak ada setelan atau pembaruan setengah.
  std::vector<std::string> bad = {
    "check_in_sec=3600\n",                                  // tanpa penanda
    "ftm_check_in=1\nbaris tanpa sama dengan\n",
    "ftm_check_in=1\nconfig_id=cfg_abcdefgh\nsample_sec=30\n",  // setelan tidak lengkap
    "ftm_check_in=1\nsample_sec=30\nheartbeat_sec=300\nchange_percent=3.0\n",  // nilai tanpa id
    "ftm_check_in=1\nupdate_id=upd_abcdefgh\nupdate_size=10\n",  // pembaruan tidak lengkap
    "ftm_check_in=1\nconfig_id=pendek\nsample_sec=30\nheartbeat_sec=300\nchange_percent=3.0\n",
    "ftm_check_in=1\nconfig_id=cfg_abcdefgh\nsample_sec=-1\nheartbeat_sec=300\nchange_percent=3.0\n",
    "ftm_check_in=1\ncheck_in_sec=" + std::string(200, '9') + "\n",  // baris terlalu panjang
  };
  std::string badSha = fullReply();
  badSha.replace(badSha.find(GOOD_SHA), 64, std::string(64, 'G'));
  bad.push_back(badSha);
  std::string badRelease = fullReply();
  badRelease.replace(badRelease.find("2.2.0"), 5, "v2");
  bad.push_back(badRelease);
  for (const std::string &text : bad) {
    CheckInReply copy = reply;
    CHECK(!parseCheckInReply(text.c_str(), copy));
    CHECK_EQ(std::string(copy.configId), std::string("cfg_abcdefgh"));  // hasil lama tidak tertimpa
  }
}

inline void testRemoteConfigPlan() {
  CheckInReply reply;
  CHECK(parseCheckInReply(fullReply().c_str(), reply));
  DeviceSettings current = baseSettings();
  current.changeThresholdLiter = 25.0f;  // diatur lewat serial
  DeviceSettings next = baseSettings();
  CHECK_EQ(planRemoteConfig(current, reply, next), REMOTE_CONFIG_APPLY);
  CHECK_EQ(next.sampleIntervalMs, 30000u);
  CHECK_EQ(next.heartbeatIntervalMs, 300000u);
  CHECK_EQ(next.changePercentTenths, (uint16_t)45);
  CHECK_NEAR(next.changeThresholdLiter, 0.0, 0.0001);
  CHECK_EQ(std::string(next.appliedConfigId), std::string("cfg_abcdefgh"));
  // Alamat server tidak pernah berubah lewat setelan jarak jauh.
  CHECK_EQ(std::string(next.apiUrl), std::string(current.apiUrl));
  // Pengaturan yang sedang dipakai tidak diubah oleh rencana ini.
  CHECK_EQ(current.sampleIntervalMs, 20000u);

  // Setelan yang sama sudah dipasang: tidak ada yang dilakukan.
  CHECK_EQ(planRemoteConfig(next, reply, current), REMOTE_CONFIG_NONE);

  // Di luar batas: ditolak, setelan lama tetap.
  CheckInReply invalid = reply;
  invalid.config.heartbeatSec = 10;
  DeviceSettings untouched = baseSettings();
  CHECK_EQ(planRemoteConfig(baseSettings(), invalid, untouched), REMOTE_CONFIG_INVALID);
  CHECK_EQ(untouched.sampleIntervalMs, 20000u);

  CheckInReply none;
  CHECK(parseCheckInReply("ftm_check_in=1\n", none));
  CHECK_EQ(planRemoteConfig(baseSettings(), none, untouched), REMOTE_CONFIG_NONE);
}

inline void testReportFormat() {
  CheckInReportInputs in = {"2.1.0", "nodemcu-hcsr04-rectangular-v1", true, 20, 120, 30, 0.0f,
                            "cfg_abcdefgh", "", "", "", "upd_abcdefgh", "signature"};
  char out[512];
  CHECK(formatCheckInReport(in, out, sizeof(out)));
  CHECK_EQ(std::string(out),
           std::string("release=2.1.0\nprofile=nodemcu-hcsr04-rectangular-v1\nremote_ota=1\nsample_sec=20\n"
                       "heartbeat_sec=120\nchange_percent=3.0\nchange_liter=0.00\nconfig_id=cfg_abcdefgh\n"
                       "update_failed=upd_abcdefgh\nupdate_reason=signature\n"));
  char small[40];
  CHECK(!formatCheckInReport(in, small, sizeof(small)));
}

inline void feedInPieces(StampMatcher &m, const std::string &data, size_t piece) {
  for (size_t i = 0; i < data.size(); i += piece) {
    size_t n = data.size() - i < piece ? data.size() - i : piece;
    feedStampMatcher(m, reinterpret_cast<const uint8_t *>(data.data() + i), n);
  }
}

inline void testTargetStamp() {
  char stamp[STAMP_MAX_LENGTH + 1];
  CHECK(buildTargetStamp("device-contoh-1", "nodemcu-hcsr04-rectangular-v1", "2.1.0", STAMP_KIND_UPDATE, stamp,
                         sizeof(stamp)));
  // Sama persis dengan buildTargetStamp() di server.
  CHECK_EQ(std::string(stamp),
           std::string("FTM-TARGET|device-contoh-1|nodemcu-hcsr04-rectangular-v1|2.1.0|update|"));

  std::string image(5000, '\xff');
  image[0] = '\xe9';
  image.insert(3000, std::string(stamp) + std::string(1, '\0'));
  const size_t pieces[] = {1, 7, 512, 8192};
  for (size_t piece : pieces) {
    StampMatcher m;
    CHECK(startStampMatcher(m, stamp));
    feedInPieces(m, image, piece);
    CHECK(m.found);
  }

  // Cap untuk perangkat lain, profil lain, atau versi lain: tidak ditemukan.
  // Juga cap program USB (jenis "usb") untuk alat yang sama: tidak dipasang lewat internet.
  const char *others[] = {"FTM-TARGET|device-contoh-2|nodemcu-hcsr04-rectangular-v1|2.1.0|update|",
                          "FTM-TARGET|device-contoh-1|nodemcu-hcsr04-cylinder-v1|2.1.0|update|",
                          "FTM-TARGET|device-contoh-1|nodemcu-hcsr04-rectangular-v1|2.2.0|update|",
                          "FTM-TARGET|device-contoh-1|nodemcu-hcsr04-rectangular-v1|2.1.0|usb|"};
  for (const char *other : others) {
    std::string otherImage(5000, '\x00');
    otherImage.insert(100, other);
    StampMatcher m;
    CHECK(startStampMatcher(m, stamp));
    feedInPieces(m, otherImage, 333);
    CHECK(!m.found);
  }

  // Pola yang berulang (KMP harus mundur dengan benar).
  StampMatcher m;
  CHECK(startStampMatcher(m, "aab"));
  feedInPieces(m, "aaaab", 1);
  CHECK(m.found);
  CHECK(!startStampMatcher(m, ""));
  CHECK(!startStampMatcher(m, std::string(STAMP_MAX_LENGTH + 1, 'x').c_str()));
}

inline void testUpdateDecision() {
  CheckInReply offer;
  CHECK(parseCheckInReply(fullReply().c_str(), offer));
  UpdateEnvironment env = {true, "device-contoh-1", "nodemcu-hcsr04-rectangular-v1", 600000, 40000, 20000,
                           30000, 9000, 0};
  CHECK_EQ(decideUpdateStart(offer, env), UPDATE_START_OK);

  UpdateEnvironment e = env;
  e.signingReady = false;
  CHECK_EQ(decideUpdateStart(offer, e), UPDATE_REFUSE_SIGNING);
  e = env;
  e.deviceCode = "device-contoh-2";
  CHECK_EQ(decideUpdateStart(offer, e), UPDATE_REFUSE_TARGET);
  e = env;
  e.profile = "profil-lain";
  CHECK_EQ(decideUpdateStart(offer, e), UPDATE_REFUSE_BOARD);
  e = env;
  e.freeSketchSpace = 449999;
  CHECK_EQ(decideUpdateStart(offer, e), UPDATE_REFUSE_FLASH);
  e = env;
  e.freeHeap = 29999;
  CHECK_EQ(decideUpdateStart(offer, e), UPDATE_REFUSE_HEAP);
  e = env;
  e.maxFreeBlock = 8999;
  CHECK_EQ(decideUpdateStart(offer, e), UPDATE_REFUSE_HEAP);
  e = env;
  e.reportFailures = 1;
  CHECK_EQ(decideUpdateStart(offer, e), UPDATE_REFUSE_NETWORK);
  CHECK_EQ(std::string(updateRefusalCode(UPDATE_REFUSE_NETWORK)), std::string(""));
  CHECK_EQ(std::string(updateRefusalCode(UPDATE_REFUSE_FLASH)), std::string("flash"));
}

// Memori: dengan setelan bawaan, pembaruan lewat server tanpa rekaman TLS kecil
// harus muat di alat. Heap program ini 44.296 B; setelah tumpukan TLS dan
// sertifikat akar dipesan, paling banyak sekitar 34.500 B yang tersisa.
inline void testUpdateMemory() {
  const uint32_t mostFreeHeap = 34500;
  const uint32_t reserve = SOLARTANK_TLS_HEAP_RESERVE_BYTES;
  TlsRecordState server;
  resetTlsRecordState(server);
  const TlsBufferPlan plan = planTlsBuffersFor(server, SOLARTANK_TLS_FULL_RECEIVE_BUFFER);
  const UpdateMemoryNeed need = updateMemoryNeed(true, plan, SOLARTANK_UPDATE_CHUNK_BYTES, reserve);
  CHECK_EQ(need.freeHeap, 25826u);
  CHECK(need.freeHeap <= mostFreeHeap);
  CHECK_EQ(need.largestBlock, 6144u + TLS_RECEIVE_OVERHEAD_BYTES);
  // Setelan 2.2.0 (16 KB + 8 KB) memang tidak pernah muat.
  CHECK_EQ(updateMemoryNeed(true, planTlsBuffers(false, 16384), 8192, reserve).freeHeap, 40162u);

  // Selama mengunduh hanya buffer Updater yang dipegang terus. Bacaan tetap
  // harus muat, karena bacaan selalu didahulukan.
  CHECK(enoughHeapForTls(plan, mostFreeHeap - UPDATER_BUFFER_BYTES, 14000, reserve));

  // Server dengan rekaman besar: pembaruan ditolak sebelum mulai mengunduh,
  // bukan gagal di tengah jalan.
  noteRecordTooLarge(server, SOLARTANK_TLS_FULL_RECEIVE_BUFFER);
  const UpdateMemoryNeed large = updateMemoryNeed(
    true, planTlsBuffersFor(server, SOLARTANK_TLS_FULL_RECEIVE_BUFFER), SOLARTANK_UPDATE_CHUNK_BYTES, reserve);
  CHECK(large.freeHeap > mostFreeHeap);
  CheckInReply offer;
  CHECK(parseCheckInReply(fullReply().c_str(), offer));
  UpdateEnvironment env = {true, "device-contoh-1", "nodemcu-hcsr04-rectangular-v1", 600000, mostFreeHeap, 30000,
                           large.freeHeap, large.largestBlock, 0};
  CHECK_EQ(decideUpdateStart(offer, env), UPDATE_REFUSE_HEAP);
  env.heapNeeded = need.freeHeap;
  env.blockNeeded = need.largestBlock;
  CHECK_EQ(decideUpdateStart(offer, env), UPDATE_START_OK);

  // Lewat http lab tidak ada buffer TLS, dan blok terbesar = potongan.
  const UpdateMemoryNeed plain = updateMemoryNeed(false, plan, 4096, reserve);
  CHECK_EQ(plain.freeHeap, 4096u + 4096u + reserve);
  CHECK_EQ(plain.largestBlock, 4096u);
}

inline void testDownloadSession() {
  CheckInReply offer;
  CHECK(parseCheckInReply(fullReply().c_str(), offer));
  DownloadSession d;
  startDownloadSession(d, offer, SOLARTANK_UPDATE_CHUNK_BYTES);
  CHECK_EQ(d.chunk, (uint32_t)SOLARTANK_UPDATE_CHUNK_BYTES);  // batas alat lebih kecil dari server
  uint32_t chunks = 0;
  while (!downloadComplete(d)) {
    uint32_t n = nextChunkLength(d);
    CHECK(n > 0 && n <= d.chunk);
    recordChunkOk(d, n);
    chunks++;
  }
  CHECK_EQ(d.offset, 450000u);
  CHECK_EQ(chunks, (450000u + SOLARTANK_UPDATE_CHUNK_BYTES - 1) / SOLARTANK_UPDATE_CHUNK_BYTES);

  // Potongan gagal: dicoba lagi; lima kali berturut-turut = batal.
  startDownloadSession(d, offer, SOLARTANK_UPDATE_CHUNK_BYTES);
  for (int i = 1; i < UPDATE_MAX_CHUNK_FAILURES; i++) CHECK(!recordChunkFailure(d));
  recordChunkOk(d, nextChunkLength(d));  // satu sukses mengembalikan hitungan ke 0
  for (int i = 1; i < UPDATE_MAX_CHUNK_FAILURES; i++) CHECK(!recordChunkFailure(d));
  CHECK(recordChunkFailure(d));
}

// Urutan pemeriksaan akhir (pelajaran tinjauan): SHA-256 dan cap target harus
// diperiksa SEBELUM byte terakhir ditulis, karena Updater core yang sudah
// lengkap dipasang oleh end() bila tanda tangannya sah. Model kecil Updater di
// bawah meniru aturan Updater.cpp 3.1.2: end(false) membuang hanya bila belum
// lengkap; end() pada Updater lengkap = terpasang (dengan tanda tangan sah).
struct UpdaterModel {
  uint32_t size = 0, written = 0;
  bool installed = false;
  void begin(uint32_t s) { size = s; written = 0; }
  void write(uint32_t n) { written += n; }
  void end(bool evenIfRemaining) {
    if (written != size && !evenIfRemaining) { size = 0; return; }  // dibuang
    installed = true;  // tanda tangan dianggap sah: program terpasang
  }
};

inline bool runDownload(const char *servedSha, bool stampInImage, UpdaterModel &updater) {
  CheckInReply offer;
  CHECK(parseCheckInReply(fullReply().c_str(), offer));
  DownloadSession d;
  startDownloadSession(d, offer, SOLARTANK_UPDATE_CHUNK_BYTES);
  updater.begin(offer.updateSize);
  while (!downloadComplete(d)) {
    uint32_t n = nextChunkLength(d);
    if (isFinalChunk(d, n)) {
      const char *failure = finalCheckFailure(servedSha, offer.updateSha256, stampInImage);
      if (failure != nullptr) {
        updater.end(false);  // abortDownload: belum lengkap -> dibuang
        return false;
      }
    }
    updater.write(n);
    recordChunkOk(d, n);
  }
  updater.end(false);  // finishDownload memanggil end() (tanda tangan)
  return true;
}

inline void testFinalChecksBeforeLastWrite() {
  UpdaterModel good;
  CHECK(runDownload(GOOD_SHA, true, good));
  CHECK(good.installed);

  // Program asing (cap untuk alat lain) bertanda tangan sah: TIDAK terpasang.
  UpdaterModel foreign;
  CHECK(!runDownload(GOOD_SHA, false, foreign));
  CHECK(!foreign.installed);

  // Isi unduhan tidak sama dengan SHA-256 yang diharapkan: TIDAK terpasang.
  UpdaterModel corrupted;
  CHECK(!runDownload("ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff", true, corrupted));
  CHECK(!corrupted.installed);

  // Urutan naif (tulis semua byte, baru periksa, lalu end(false)) memasang
  // program asing: inilah yang dicegah isFinalChunk().
  UpdaterModel naive;
  naive.begin(450000);
  naive.write(450000);
  naive.end(false);
  CHECK(naive.installed);

  CHECK_EQ(std::string(finalCheckFailure(GOOD_SHA, "x", true)), std::string("sha256"));
  CHECK_EQ(std::string(finalCheckFailure(GOOD_SHA, GOOD_SHA, false)), std::string("target"));
  CHECK(finalCheckFailure(GOOD_SHA, GOOD_SHA, true) == nullptr);
}

inline void testUpdateNote() {
  UpdateNote note = {NOTE_FAILED, "upd_abcdefgh", "signature"};
  char text[128];
  CHECK(formatUpdateNote(note, text, sizeof(text)));
  CHECK_EQ(std::string(text), std::string("update_id=upd_abcdefgh\nstate=failed\nreason=signature\n"));
  UpdateNote back = parseUpdateNote(text);
  CHECK_EQ(back.state, NOTE_FAILED);
  CHECK_EQ(std::string(back.updateId), std::string("upd_abcdefgh"));
  CHECK_EQ(std::string(back.reason), std::string("signature"));

  CHECK_EQ(parseUpdateNote("update_id=upd_abcdefgh\nstate=downloading\n").state, NOTE_DOWNLOADING);
  CHECK_EQ(parseUpdateNote("update_id=upd_abcdefgh\nstate=installed\n").state, NOTE_INSTALLED);
  // Rusak atau tidak lengkap: dianggap tidak ada.
  CHECK_EQ(parseUpdateNote("").state, NOTE_NONE);
  CHECK_EQ(parseUpdateNote("update_id=pendek\nstate=installed\n").state, NOTE_NONE);
  CHECK_EQ(parseUpdateNote("update_id=upd_abcdefgh\nstate=failed\n").state, NOTE_NONE);
  CHECK_EQ(parseUpdateNote("update_id=upd_abcdefgh\nstate=lain\n").state, NOTE_NONE);
}

inline void testDuplicateReplyKeys() {
  CheckInReply reply;
  // Sama dengan server: kunci yang dikenal tidak boleh muncul dua kali.
  CHECK(!parseCheckInReply("ftm_check_in=1\ncheck_in_sec=3600\ncheck_in_sec=60\n", reply));
  CHECK(!parseCheckInReply((fullReply() + "update_size=1\n").c_str(), reply));
  CHECK(parseCheckInReply("ftm_check_in=1\nlain=1\nlain=2\n", reply));  // kunci tak dikenal diabaikan
}

inline void runAll() {
  testSettingsLimitsMatchServer();
  testSettingsFileWithRemoteFields();
  testMaintenanceUrl();
  testCheckInSchedule();
  testReplyParsing();
  testRemoteConfigPlan();
  testReportFormat();
  testTargetStamp();
  testUpdateDecision();
  testUpdateMemory();
  testDownloadSession();
  testUpdateNote();
  testFinalChecksBeforeLastWrite();
  testDuplicateReplyKeys();
}

}  // namespace remotetests

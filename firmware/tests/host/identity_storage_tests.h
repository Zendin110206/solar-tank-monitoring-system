#pragma once

// Tes R-02 (berkas tahan listrik padam) dan R-03 (identitas bertahan setelah
// pembaruan jarak jauh). Dipanggil dari firmware_tests.cpp.

#include <map>
#include <string>
#include <vector>

#include "identity_store.h"
#include "remote_maintenance.h"
#include "settings_store.h"
#include "storage_format.h"
#include "test_support.h"

namespace identitytests {

using namespace ftm;

inline DeviceSettings baseSettings() {
  DeviceSettings s;
  strcpy(s.apiUrl, "https://server.example.test/api/ingest");
  s.sampleIntervalMs = 20000;
  s.heartbeatIntervalMs = 120000;
  s.changeThresholdLiter = 12.5f;
  s.changePercentTenths = 30;
  strcpy(s.appliedConfigId, "cfg_abcdefgh");
  return s;
}

inline std::string settingsFile(const DeviceSettings &s) {
  char text[SETTINGS_FILE_MAX];
  CHECK(formatSettingsFile(s, text, sizeof(text)));
  return text;
}

inline StoredTextStatus parseCopy(const std::string &text, DeviceSettings &s) {
  std::vector<char> buffer(text.begin(), text.end());
  buffer.push_back('\0');
  return parseSettingsFile(buffer.data(), s);
}

/* ---------------- R-02: berkas setelan ---------------- */

inline void testSettingsFileSurvivesDamage() {
  DeviceSettings saved = baseSettings();
  saved.sampleIntervalMs = 30000;
  saved.heartbeatIntervalMs = 300000;
  std::string file = settingsFile(saved);
  CHECK(file.rfind("v=2\n", 0) == 0);
  CHECK(file.find("\ncrc=") != std::string::npos);

  DeviceSettings loaded = baseSettings();
  CHECK_EQ(parseCopy(file, loaded), STORED_OK);
  CHECK_EQ(loaded.sampleIntervalMs, 30000u);
  CHECK_EQ(loaded.heartbeatIntervalMs, 300000u);

  // Setiap potongan (listrik padam di tengah tulis tanpa rename) ditolak, dan
  // setelan yang sedang dipakai tidak berubah sama sekali.
  for (size_t cut = 1; cut < file.size(); cut++) {
    DeviceSettings copy = baseSettings();
    StoredTextStatus status = parseCopy(file.substr(0, cut), copy);
    CHECK(status == STORED_CORRUPT);
    CHECK_EQ(copy.sampleIntervalMs, 20000u);
    CHECK_EQ(copy.heartbeatIntervalMs, 120000u);
  }

  // Satu byte berubah: ditolak.
  std::string flipped = file;
  flipped[10] ^= 0x01;
  DeviceSettings copy = baseSettings();
  CHECK_EQ(parseCopy(flipped, copy), STORED_CORRUPT);
  CHECK_EQ(copy.sampleIntervalMs, 20000u);

  // Kosong: tidak dianggap setelan.
  CHECK_EQ(parseCopy("", copy), STORED_EMPTY);

  // Checksum cocok tetapi nilai di luar batas (misalnya ditulis program lain):
  // ditolak seluruhnya.
  std::string outOfRange = "v=2\nsample_ms=1000\nheartbeat_ms=120000\n";
  char text[SETTINGS_FILE_MAX];
  strcpy(text, outOfRange.c_str());
  CHECK(appendStoredChecksum(text, sizeof(text)));
  copy = baseSettings();
  CHECK_EQ(parseCopy(text, copy), STORED_CORRUPT);
  CHECK_EQ(copy.sampleIntervalMs, 20000u);

  // Berkas lama (firmware 2.1.0, tanpa v=2) tetap dibaca.
  copy = baseSettings();
  CHECK_EQ(parseCopy("api_url=https://server.example.test/api/ingest\nsample_ms=25000\nheartbeat_ms=125000\n", copy),
           STORED_LEGACY);
  CHECK_EQ(copy.sampleIntervalMs, 25000u);
  // ...kecuali berisi penanda format baru di tempat yang salah.
  CHECK_EQ(parseCopy("sample_ms=25000\ncrc=00000000\n", copy), STORED_CORRUPT);

  // Pembanding kode lama: tanpa checksum, berkas lama yang terpotong di tengah
  // angka ("change_liter=12.50" menjadi "change_liter=1") DITERIMA dengan
  // nilai yang salah. Format v=2 menolak potongan yang sama (lihat di atas).
  DeviceSettings legacy = baseSettings();
  CHECK(parseSettingsText("sample_ms=20000\nheartbeat_ms=120000\nchange_liter=1", legacy));
  CHECK_NEAR(legacy.changeThresholdLiter, 1.0, 0.001);
}

inline void testUpdateNoteFile() {
  UpdateNote note = {NOTE_INSTALLED, "upd_abcdefgh", ""};
  char text[160];
  CHECK(formatUpdateNoteFile(note, text, sizeof(text)));
  std::string file = text;
  std::vector<char> buffer(file.begin(), file.end());
  buffer.push_back('\0');
  CHECK_EQ(parseUpdateNoteFile(buffer.data()).state, NOTE_INSTALLED);
  for (size_t cut = 1; cut < file.size(); cut++) {
    std::string part = file.substr(0, cut);
    std::vector<char> b(part.begin(), part.end());
    b.push_back('\0');
    CHECK_EQ(parseUpdateNoteFile(b.data()).state, NOTE_NONE);
  }
  char legacy[] = "update_id=upd_abcdefgh\nstate=failed\nreason=heap\n";
  CHECK_EQ(parseUpdateNoteFile(legacy).state, NOTE_FAILED);
}

/* ---------------- R-03: identitas ---------------- */

inline DeviceIdentity compiledOf(const char *ssid, const char *pass, const char *id, const char *key,
                                 const char *base) {
  DeviceIdentity out;
  CHECK(identityFromCompiled(ssid, pass, id, key, base, out));
  return out;
}

const char *const KEY_A = "stk_kunci-uji-alat-lama-aaaaaaaaaaaaaaaaaaaaaaaaaa";
const char *const KEY_B = "stk_kunci-uji-alat-baru-bbbbbbbbbbbbbbbbbbbbbbbbbb";

inline void testIdentityRules() {
  DeviceIdentity none;
  clearIdentity(none);
  DeviceIdentity usb = compiledOf("wifi-uji", "sandi-uji-123", "device-contoh-1", KEY_A, "https://server.example.test");
  DeviceIdentity out;
  bool save = false;

  // Pasang USB pertama, belum ada berkas: nilai kompilasi dipakai dan disimpan.
  CHECK_EQ(resolveIdentity(usb, false, none, out, save), IDENTITY_FROM_COMPILED);
  CHECK(save);
  CHECK_EQ(std::string(out.deviceKey), std::string(KEY_A));
  CHECK_EQ(std::string(out.apiUrl), std::string("https://server.example.test/api/ingest"));
  CHECK_EQ(out.build, identityBuildHash(usb));
  DeviceIdentity stored = out;

  // Image pembaruan (tanpa identitas): yang tersimpan dipakai, tidak ditulis.
  DeviceIdentity updateImage = compiledOf("", "", "", "", "");
  CHECK(!identityHasAnyField(updateImage));
  CHECK_EQ(resolveIdentity(updateImage, true, stored, out, save), IDENTITY_FROM_STORED);
  CHECK(!save);
  CHECK_EQ(std::string(out.wifiSsid), std::string("wifi-uji"));
  CHECK_EQ(std::string(out.wifiPass), std::string("sandi-uji-123"));
  CHECK_EQ(std::string(out.deviceId), std::string("device-contoh-1"));
  CHECK_EQ(std::string(out.deviceKey), std::string(KEY_A));

  // Program yang sama menyala lagi setelah Wi-Fi diubah lewat serial + SAVE:
  // perubahan serial tetap (sidik kompilasi sama).
  DeviceIdentity serialSaved = stored;
  strcpy(serialSaved.wifiSsid, "wifi-baru-dari-serial");
  CHECK_EQ(resolveIdentity(usb, true, serialSaved, out, save), IDENTITY_FROM_STORED);
  CHECK(!save);
  CHECK_EQ(std::string(out.wifiSsid), std::string("wifi-baru-dari-serial"));

  // Paket ganti firmware lewat USB (kunci baru, nilai lengkap): menimpa.
  DeviceIdentity change = compiledOf("wifi-uji", "sandi-uji-123", "device-contoh-1", KEY_B,
                                     "https://server.example.test");
  CHECK_EQ(resolveIdentity(change, true, serialSaved, out, save), IDENTITY_FROM_COMPILED);
  CHECK(save);
  CHECK_EQ(std::string(out.deviceKey), std::string(KEY_B));
  CHECK_EQ(std::string(out.wifiSsid), std::string("wifi-uji"));

  // Kompilasi baru dengan Wi-Fi kosong (teknisi lupa mengisi): kolom kosong
  // TIDAK menimpa; kunci baru tetap masuk.
  DeviceIdentity forgotWifi = compiledOf("", "", "device-contoh-1", KEY_B, "https://server.example.test");
  CHECK_EQ(resolveIdentity(forgotWifi, true, stored, out, save), IDENTITY_FROM_COMPILED);
  CHECK_EQ(std::string(out.wifiSsid), std::string("wifi-uji"));
  CHECK_EQ(std::string(out.wifiPass), std::string("sandi-uji-123"));
  CHECK_EQ(std::string(out.deviceKey), std::string(KEY_B));

  // Berkas rusak + image pembaruan: tidak ada identitas, tidak ada yang ditulis,
  // dan sumbernya jelas "tidak lengkap".
  CHECK_EQ(resolveIdentity(updateImage, false, none, out, save), IDENTITY_INCOMPLETE);
  CHECK(!save);
  CHECK(std::string(identitySourceName(IDENTITY_INCOMPLETE)).find("USB") != std::string::npos);

  // Kompilasi tanpa kunci dan tanpa berkas: tidak lengkap, tidak disimpan.
  DeviceIdentity noKey = compiledOf("wifi-uji", "", "device-contoh-1", "", "https://server.example.test");
  CHECK_EQ(resolveIdentity(noKey, false, none, out, save), IDENTITY_INCOMPLETE);
  CHECK(!save);

  // Wi-Fi terbuka (sandi kosong) tetap lengkap.
  DeviceIdentity open = compiledOf("wifi-terbuka", "", "device-contoh-1", KEY_A, "https://server.example.test");
  CHECK_EQ(resolveIdentity(open, false, none, out, save), IDENTITY_FROM_COMPILED);

  // Nilai terlalu panjang dari kompilasi ditolak (tidak terpotong diam-diam).
  DeviceIdentity tooLong;
  CHECK(!identityFromCompiled(std::string(40, 's').c_str(), "", "x", "k", "https://a.test", tooLong));
}

inline void testIdentityFile() {
  DeviceIdentity id = compiledOf("wifi uji = lantai 2", "sandi=pakai=sama", "device-contoh-1", KEY_A,
                                 "https://server.example.test");
  id.build = 0x1234abcd;
  char text[IDENTITY_FILE_MAX];
  CHECK(formatIdentityFile(id, text, sizeof(text)));
  std::string file = text;

  std::vector<char> buffer(file.begin(), file.end());
  buffer.push_back('\0');
  DeviceIdentity loaded;
  CHECK_EQ(parseIdentityFile(buffer.data(), loaded), IDENTITY_LOADED);
  CHECK_EQ(std::string(loaded.wifiSsid), std::string("wifi uji = lantai 2"));
  CHECK_EQ(std::string(loaded.wifiPass), std::string("sandi=pakai=sama"));
  CHECK_EQ(std::string(loaded.deviceKey), std::string(KEY_A));
  CHECK_EQ(loaded.build, 0x1234abcdu);

  // Terpotong di mana pun: rusak, dan hasilnya kosong (tidak setengah).
  for (size_t cut = 1; cut < file.size(); cut++) {
    std::string part = file.substr(0, cut);
    std::vector<char> b(part.begin(), part.end());
    b.push_back('\0');
    DeviceIdentity partial;
    CHECK_EQ(parseIdentityFile(b.data(), partial), IDENTITY_CORRUPT);
    CHECK(!identityHasAnyField(partial));
  }
  char empty[] = "";
  CHECK_EQ(parseIdentityFile(empty, loaded), IDENTITY_ABSENT);

  // Checksum cocok tetapi isinya tidak sah: ditolak.
  const char *bad[] = {
    "v=2\nwifi_ssid=x\nwifi_pass=\ndevice_id=ada spasi\ndevice_key=k\napi_url=https://a.test/api/ingest\nbuild=00000001\n",
    "v=2\nwifi_ssid=x\nwifi_pass=\ndevice_id=d\ndevice_key=\napi_url=https://a.test/api/ingest\nbuild=00000001\n",
    "v=2\nwifi_ssid=x\nwifi_pass=\ndevice_id=d\ndevice_key=k\napi_url=ftp://a.test\nbuild=00000001\n",
    "v=2\nwifi_ssid=x\nwifi_pass=\ndevice_id=d\ndevice_key=k\napi_url=https://a.test/api/ingest\n",
  };
  for (const char *body : bad) {
    char t[IDENTITY_FILE_MAX];
    strcpy(t, body);
    CHECK(appendStoredChecksum(t, sizeof(t)));
    DeviceIdentity x;
    CHECK_EQ(parseIdentityFile(t, x), IDENTITY_CORRUPT);
  }
  // Format lama tanpa v=2 tidak pernah ada untuk identitas: ditolak.
  char legacy[] = "wifi_ssid=x\ndevice_id=d\ndevice_key=k\napi_url=https://a.test/api/ingest\nbuild=00000001\n";
  CHECK_EQ(parseIdentityFile(legacy, loaded), IDENTITY_CORRUPT);

  // Rahasia tidak dicetak utuh.
  char masked[24];
  maskSecretText(KEY_A, masked, sizeof(masked));
  CHECK_EQ(std::string(masked), std::string("st****aa"));
  maskSecretText("abc", masked, sizeof(masked));
  CHECK_EQ(std::string(masked), std::string("****"));
  maskSecretText("", masked, sizeof(masked));
  CHECK_EQ(std::string(masked), std::string("(kosong)"));
}

/* ---------------- Simulasi menyala berurutan dengan berkas tiruan ---------------- */

// Sistem berkas tiruan dengan aturan writeFileAtomic + lfs_rename: tulis ke
// .tmp, lalu ganti nama. powerCutBeforeRename meniru listrik padam di antaranya.
struct FakeFs {
  std::map<std::string, std::string> files;
  bool powerCutBeforeRename = false;

  bool writeAtomic(const std::string &path, const std::string &text) {
    files[path + ".tmp"] = text;
    if (powerCutBeforeRename) return false;
    files[path] = files[path + ".tmp"];
    files.erase(path + ".tmp");
    return true;
  }
  void boot() {  // beginStorage(): sisa .tmp dihapus
    for (auto it = files.begin(); it != files.end();) {
      if (it->first.size() > 4 && it->first.compare(it->first.size() - 4, 4, ".tmp") == 0) it = files.erase(it);
      else ++it;
    }
  }
};

// Meniru loadIdentity() di sketsa: baca berkas, pilih identitas, simpan bila perlu.
inline IdentitySource bootDevice(FakeFs &fs, const DeviceIdentity &compiled, DeviceIdentity &running) {
  fs.boot();
  DeviceIdentity stored;
  clearIdentity(stored);
  IdentityLoad load = IDENTITY_ABSENT;
  auto it = fs.files.find("/ftm-identity.txt");
  if (it != fs.files.end()) {
    std::vector<char> b(it->second.begin(), it->second.end());
    b.push_back('\0');
    load = parseIdentityFile(b.data(), stored);
  }
  bool save = false;
  IdentitySource source = resolveIdentity(compiled, load == IDENTITY_LOADED, stored, running, save);
  if (save) {
    char text[IDENTITY_FILE_MAX];
    CHECK(formatIdentityFile(running, text, sizeof(text)));
    fs.writeAtomic("/ftm-identity.txt", text);
  }
  return source;
}

inline void testBootSequence() {
  FakeFs fs;
  DeviceIdentity running;
  DeviceIdentity usb = compiledOf("wifi-uji", "sandi-uji-123", "device-contoh-1", KEY_A, "https://server.example.test");
  DeviceIdentity updateImage = compiledOf("", "", "", "", "");

  // 1. Pasang USB: identitas disimpan.
  CHECK_EQ(bootDevice(fs, usb, running), IDENTITY_FROM_COMPILED);
  CHECK(fs.files.count("/ftm-identity.txt") == 1);

  // 2. Image pembaruan terpasang, alat menyala ulang: Wi-Fi, ID, kunci sama.
  CHECK_EQ(bootDevice(fs, updateImage, running), IDENTITY_FROM_STORED);
  CHECK_EQ(std::string(running.wifiSsid), std::string("wifi-uji"));
  CHECK_EQ(std::string(running.deviceId), std::string("device-contoh-1"));
  CHECK_EQ(std::string(running.deviceKey), std::string(KEY_A));
  CHECK_EQ(std::string(running.apiUrl), std::string("https://server.example.test/api/ingest"));

  // 3. Restart berkali-kali dengan image pembaruan: tetap sama.
  for (int i = 0; i < 3; i++) {
    CHECK_EQ(bootDevice(fs, updateImage, running), IDENTITY_FROM_STORED);
    CHECK_EQ(std::string(running.deviceKey), std::string(KEY_A));
  }

  // 4. Paket ganti firmware lewat USB, tetapi listrik padam di antara tulis
  //    dan ganti nama: berkas lama (kunci lama) tetap utuh dan dipakai saat
  //    menyala dengan image pembaruan.
  DeviceIdentity change = compiledOf("wifi-uji", "sandi-uji-123", "device-contoh-1", KEY_B,
                                     "https://server.example.test");
  fs.powerCutBeforeRename = true;
  bootDevice(fs, change, running);
  CHECK(fs.files.count("/ftm-identity.txt.tmp") == 1);
  fs.powerCutBeforeRename = false;
  CHECK_EQ(bootDevice(fs, updateImage, running), IDENTITY_FROM_STORED);
  CHECK(fs.files.count("/ftm-identity.txt.tmp") == 0);
  CHECK_EQ(std::string(running.deviceKey), std::string(KEY_A));

  // 5. Paket ganti firmware dipasang ulang dengan benar: kunci baru menimpa,
  //    lalu image pembaruan berikutnya memakai kunci baru.
  CHECK_EQ(bootDevice(fs, change, running), IDENTITY_FROM_COMPILED);
  CHECK_EQ(bootDevice(fs, updateImage, running), IDENTITY_FROM_STORED);
  CHECK_EQ(std::string(running.deviceKey), std::string(KEY_B));

  // 6. Berkas identitas rusak (flash rusak): image pembaruan tidak punya
  //    identitas → tidak lengkap, jelas di Serial; tidak ada yang ditulis.
  fs.files["/ftm-identity.txt"][20] ^= 0x01;
  CHECK_EQ(bootDevice(fs, updateImage, running), IDENTITY_INCOMPLETE);
  // Pemulihan lewat USB menulis identitas baru yang utuh.
  CHECK_EQ(bootDevice(fs, change, running), IDENTITY_FROM_COMPILED);
  CHECK_EQ(bootDevice(fs, updateImage, running), IDENTITY_FROM_STORED);
}

// Temuan peninjau: identitas yang disimpan harus PASTI terbaca lagi. Semua
// nilai yang lolos identityComplete() bolak-balik lewat berkas tanpa berubah.
inline void testStoredIdentityAlwaysReadable() {
  const char *ssids[] = {"Kantor\xE2\x98\x95", "wifi uji lantai 2", "SSID=dengan=sama", "x"};
  for (const char *ssid : ssids) {
    DeviceIdentity id = compiledOf(ssid, "sandi \xC3\xA9 uji", "device-contoh-1", KEY_A,
                                   "https://server.example.test");
    CHECK(identityComplete(id));
    char text[IDENTITY_FILE_MAX];
    CHECK(formatIdentityFile(id, text, sizeof(text)));
    DeviceIdentity back;
    CHECK_EQ(parseIdentityFile(text, back), IDENTITY_LOADED);
    CHECK_EQ(std::string(back.wifiSsid), std::string(ssid));
    CHECK_EQ(std::string(back.wifiPass), std::string("sandi \xC3\xA9 uji"));
  }
  // Nilai yang TIDAK bisa disimpan tidak pernah dianggap lengkap, jadi tidak
  // pernah ditulis (alat memberi pesan jelas, berkas lama tetap).
  DeviceIdentity bad;
  CHECK(!identityFromCompiled("wifi", "", "STO PSR/01", KEY_A, "https://server.example.test", bad));
  CHECK(!identityFromCompiled("wifi", "", "device-contoh-1", "stk_aaa aaa", "https://server.example.test", bad));
  CHECK(!identityFromCompiled("wifi\x01", "", "device-contoh-1", KEY_A, "https://server.example.test", bad));
  DeviceIdentity manual = compiledOf("wifi", "", "device-contoh-1", KEY_A, "https://server.example.test");
  strcpy(manual.deviceId, "STO PSR/01");  // seperti perintah serial DEVICE yang salah
  CHECK(!identityComplete(manual));
  DeviceIdentity out;
  bool save = true;
  CHECK_EQ(resolveIdentity(manual, false, manual, out, save), IDENTITY_INCOMPLETE);
  CHECK(!save);
}

// Temuan peninjau: setelan lama tanda hidup = ukur dinaikkan saat dimuat,
// supaya unduhan pembaruan (yang hanya memakai siklus kosong) tidak macet.
// Sebelum pembaruan, isi berkas identitas dibaca ulang dan harus sama dengan
// yang sedang dipakai. Setiap perbedaan berarti alat akan memakai nilai lain
// (atau tidak punya nilai) setelah program diganti.
inline void testStoredIdentityMatches() {
  DeviceIdentity id;
  CHECK(identityFromCompiled("Wi-Fi Contoh", "sandi = contoh", "device-contoh-1", "kunci-contoh-123",
                             "https://ftm.example.test", id));
  id.build = 7;
  char file[IDENTITY_FILE_MAX];
  CHECK(formatIdentityFile(id, file, sizeof(file)));
  DeviceIdentity stored;
  const IdentityLoad load = parseIdentityFile(file, stored);
  const char *url = "https://ftm.example.test/api/ingest";
  auto matches = [&](IdentityLoad l, const char *ssid, const char *pass, const char *dev, const char *key,
                     const char *api) { return storedIdentityMatches(l, stored, ssid, pass, dev, key, api); };
  CHECK(matches(load, "Wi-Fi Contoh", "sandi = contoh", "device-contoh-1", "kunci-contoh-123", url));
  // Wi-Fi diganti lewat serial tanpa SAVE.
  CHECK(!matches(load, "Wi-Fi Baru", "sandi = contoh", "device-contoh-1", "kunci-contoh-123", url));
  CHECK(!matches(load, "Wi-Fi Contoh", "sandi baru", "device-contoh-1", "kunci-contoh-123", url));
  CHECK(!matches(load, "Wi-Fi Contoh", "sandi = contoh", "device-contoh-2", "kunci-contoh-123", url));
  CHECK(!matches(load, "Wi-Fi Contoh", "sandi = contoh", "device-contoh-1", "kunci-lain-456", url));
  CHECK(!matches(load, "Wi-Fi Contoh", "sandi = contoh", "device-contoh-1", "kunci-contoh-123",
                 "https://lain.example.test/api/ingest"));
  // Penyimpanan gagal saat pemasangan: berkas tidak ada atau rusak.
  CHECK(!matches(IDENTITY_ABSENT, "Wi-Fi Contoh", "sandi = contoh", "device-contoh-1", "kunci-contoh-123", url));
  CHECK(!matches(IDENTITY_CORRUPT, "Wi-Fi Contoh", "sandi = contoh", "device-contoh-1", "kunci-contoh-123", url));
}

inline void testLegacyHeartbeatRaised() {
  DeviceSettings s = baseSettings();
  s.sampleIntervalMs = 300000;
  s.heartbeatIntervalMs = 300000;
  CHECK(raiseHeartbeatForFreeCycles(s));
  CHECK_EQ(s.heartbeatIntervalMs, 600000u);
  CHECK(settingsAreValid(s));
  CHECK(!raiseHeartbeatForFreeCycles(s));
  DeviceSettings fine = baseSettings();
  CHECK(!raiseHeartbeatForFreeCycles(fine));
  CHECK_EQ(fine.heartbeatIntervalMs, 120000u);
}

inline void runAll() {
  testSettingsFileSurvivesDamage();
  testUpdateNoteFile();
  testIdentityRules();
  testIdentityFile();
  testBootSequence();
  testStoredIdentityAlwaysReadable();
  testStoredIdentityMatches();
  testLegacyHeartbeatRaised();
}

}  // namespace identitytests

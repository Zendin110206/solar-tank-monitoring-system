/*
  FTM ESP8266 Ultrasonic Firmware v2 — hemat kirim

  Bedanya dengan v1 (penjelasan lengkap di docs/id/firmware-v2.md):
  - Tangki tetap diukur tiap 20 detik, tetapi bacaan hanya DIKIRIM bila perlu:
    saat alat baru menyala, saat volume berubah sungguhan, selama beberapa
    menit setelah perubahan, dan sebagai tanda hidup tiap 2 menit.
  - Satu pengukuran valid hanya bila minimal 3 dari 5 pantulan valid; nilainya
    median pantulan valid. Pengukuran yang tidak valid tidak pernah dikirim.
  - Alamat server, interval ukur, interval tanda hidup, dan ambang perubahan
    bisa diubah lewat kabel serial lalu disimpan (SAVE) di LittleFS.
  - Pembaruan program lewat jaringan lokal (OTA) wajib memakai sandi DAN hanya
    menerima program yang ditandatangani kunci pasangan public.key yang ada di
    folder sketsa saat kompilasi. Tanpa public.key, OTA mati (lihat
    docs/id/firmware-v2-signing.md).
  - Koneksi https:// memeriksa sertifikat server terhadap sertifikat akar di
    trust_anchors.h. Bila server punya beberapa alamat IP dan satu macet, alat
    mencoba alamat lainnya (server_addresses.h); pemeriksaan sertifikatnya
    sama. Selama jam alat belum disetel lewat NTP, bacaan tidak dikirim
    (pengukuran tetap jalan). Tidak ada jalan pintas ke koneksi tanpa
    pemeriksaan, kecuali saklar lab SOLARTANK_TLS_INSECURE_LAB.
  - Pengukuran mengikuti jadwal tetap tiap 20 detik walau Wi-Fi atau server
    bermasalah: satu siklus ukur paling banyak memakai jaringan satu kali,
    setiap langkah jaringan punya batas waktu, dan percobaan ulang pindah ke
    siklus berikutnya dengan jarak yang makin panjang (network_schedule.h).
  - Isi kiriman ke /api/ingest sama persis dengan v1 (kontrak perangkat v1).
  - Pemeliharaan jarak jauh (remote_maintenance.h): alat check-in ke server
    tiap 60 menit, menerima tiga setelan (interval ukur, tanda hidup, ambang
    perubahan) dan pembaruan program bertanda tangan untuk alat ini saja.
    Alamat server dan Wi-Fi tidak bisa diubah dari jauh.

  Sebelum kompilasi, isi SOLARTANK_WIFI_SSID, SOLARTANK_WIFI_PASSWORD, dan
  SOLARTANK_OTA_PASSWORD di bawah ini (atau di device_config.h). Jangan
  menyimpan nilai asli ke Git.
*/

#include "device_config.h"
#include "hardware_profile.h"

#if !defined(ESP8266)
  #error "Firmware ini ditujukan untuk board ESP8266 sesuai hardware profile."
#endif

// Pilihan di menu Tools yang membuat program ini gagal diam-diam di alat
// ditolak saat kompilasi, dengan petunjuk pilihan yang benar.
#if defined(BEARSSL_SSL_BASIC)
  #error "Pilih Tools > SSL Support: All SSL ciphers (most compatible). Dengan Basic, alat tidak bisa memeriksa sertifikat server."
#endif
#if FLASH_MAP_SUPPORT
  #error "Pilih Tools > Flash Size: 4MB (FS:2MB OTA:~1019KB)."
#endif

#include <Arduino.h>
#include <ESP8266WiFi.h>
#include <ESP8266mDNS.h>
#include <WiFiUdp.h>
#include <ArduinoOTA.h>
#include <ESP8266WebServer.h>
#include <WiFiClientSecure.h>
#include <ESP8266HTTPClient.h>
#include <LittleFS.h>
#include <flash_hal.h>
#include <time.h>
#include <math.h>
#include <new>

#ifndef SOLARTANK_WIFI_SSID
  #define SOLARTANK_WIFI_SSID ""
#endif

#ifndef SOLARTANK_WIFI_PASSWORD
  #define SOLARTANK_WIFI_PASSWORD ""
#endif

// OTA LOKAL (ArduinoOTA, satu Wi-Fi dengan alat). 1 = nyala bila ada public.key
// (perilaku FW-03). Paket dari dashboard mengisi 0: pembaruan lewat internet
// (remote_maintenance.h) tetap bisa, tetapi tidak ada port OTA di Wi-Fi lokasi.
#ifndef SOLARTANK_LOCAL_OTA_ENABLED
  #define SOLARTANK_LOCAL_OTA_ENABLED 1
#endif
static_assert(SOLARTANK_LOCAL_OTA_ENABLED == 0 || SOLARTANK_LOCAL_OTA_ENABLED == 1,
              "SOLARTANK_LOCAL_OTA_ENABLED harus 0 atau 1.");

// OTA tanpa sandi membuat siapa pun di Wi-Fi lokasi bisa mengganti program.
// Kompilasi sengaja gagal sampai sandi diisi (minimal 8 karakter).
#ifndef SOLARTANK_OTA_PASSWORD
  #define SOLARTANK_OTA_PASSWORD ""
#endif
static_assert(SOLARTANK_LOCAL_OTA_ENABLED == 0 || sizeof(SOLARTANK_OTA_PASSWORD) > 8,
              "Isi SOLARTANK_OTA_PASSWORD (minimal 8 karakter) sebelum kompilasi.");

// IMAGE PEMBARUAN (program untuk dikirim lewat internet, lihat
// docs/id/firmware-v2-maintenance.md dan scripts/firmware-update-image.mjs). Program seperti
// itu TIDAK boleh membawa identitas: alat memakai identitas yang sudah
// tersimpan di LittleFS (identity_store.h). Kompilasi sengaja gagal bila
// Wi-Fi, ID, kunci, atau alamat server ikut terisi.
#ifndef SOLARTANK_UPDATE_IMAGE
  #define SOLARTANK_UPDATE_IMAGE 0
#endif
static_assert(SOLARTANK_UPDATE_IMAGE == 0 || SOLARTANK_UPDATE_IMAGE == 1,
              "SOLARTANK_UPDATE_IMAGE harus 0 atau 1.");
#if SOLARTANK_UPDATE_IMAGE
  #ifndef SOLARTANK_UPDATE_TARGET_DEVICE
    #define SOLARTANK_UPDATE_TARGET_DEVICE ""
  #endif
  static_assert(sizeof(SOLARTANK_WIFI_SSID) == 1 && sizeof(SOLARTANK_WIFI_PASSWORD) == 1 &&
                  sizeof(SOLARTANK_DEVICE_CODE) == 1 && sizeof(SOLARTANK_DEVICE_KEY) == 1 &&
                  sizeof(SOLARTANK_API_BASE_URL) == 1,
                "Image pembaruan TIDAK boleh berisi Wi-Fi, ID alat, kunci alat, atau alamat server. "
                "Kosongkan nilainya; alat memakai identitas yang tersimpan.");
  static_assert(sizeof(SOLARTANK_UPDATE_TARGET_DEVICE) > 1,
                "Isi SOLARTANK_UPDATE_TARGET_DEVICE dengan kode perangkat tujuan image pembaruan.");
  #define FTM_STAMP_DEVICE SOLARTANK_UPDATE_TARGET_DEVICE
  #define FTM_STAMP_KIND "update"
#else
  #define FTM_STAMP_DEVICE SOLARTANK_DEVICE_CODE
  #define FTM_STAMP_KIND "usb"
#endif

// Core ESP8266 membuat Updater_Signing.h saat kompilasi dari public.key di folder
// sketsa: ARDUINO_SIGNING 1 beserta kuncinya, atau ARDUINO_SIGNING 0 bila tidak
// ada public.key. Kunci PRIVAT tidak pernah ditaruh di folder sketsa.
#if __has_include(<Updater_Signing.h>)
  #include <Updater_Signing.h>
#endif
#ifndef ARDUINO_SIGNING
  #define ARDUINO_SIGNING 0
#endif

#ifndef SOLARTANK_SITE_LATITUDE
  #define SOLARTANK_SITE_LATITUDE 0
#endif

#ifndef SOLARTANK_SITE_LONGITUDE
  #define SOLARTANK_SITE_LONGITUDE 0
#endif

#ifndef SOLARTANK_REGIONAL_LABEL
  #define SOLARTANK_REGIONAL_LABEL "TREG 5"
#endif

#ifndef SOLARTANK_WILAYAH_LABEL
  #define SOLARTANK_WILAYAH_LABEL "TIF 3"
#endif

#include "ftm_v2_config.h"
#include "measurement_filter.h"
#include "tank_geometry.h"
#include "report_policy.h"
#include "settings_store.h"
#include "payload_v1.h"
#include "security_policy.h"
#include "https_connection.h"
#include "network_schedule.h"
#include "remote_maintenance.h"
#include "identity_store.h"

/* ===================== Identitas dan jaringan ===================== */
const char FIRMWARE_VERSION[] = "v2";
// Cap target di dalam program (flash). Server menolak program yang capnya bukan
// untuk perangkat, profil hardware, dan versi yang didaftarkan, atau yang bukan
// jenis "update"; alat yang mengunduh pembaruan mencari cap untuk dirinya
// sendiri dengan jenis "update".
const char FTM_TARGET_STAMP[] PROGMEM = "FTM-TARGET|" FTM_STAMP_DEVICE "|" SOLARTANK_HARDWARE_PROFILE_CODE
                                        "|" SOLARTANK_FIRMWARE_RELEASE "|" FTM_STAMP_KIND "|";
// Tanda tata letak flash (remote_maintenance.h). Kedua alamatnya diisi linker
// dari pilihan Flash Size saat kompilasi. Alat hanya memasang pembaruan yang
// tandanya sama dengan tanda ini.
extern "C" {
extern uint32_t _FS_start;
extern uint32_t _FS_end;
}
struct FlashLayoutMark {
  char label[ftm::FLASH_LAYOUT_LABEL_BYTES];
  const uint32_t *storageStart;
  const uint32_t *storageEnd;
};
static_assert(sizeof(FlashLayoutMark) == ftm::FLASH_LAYOUT_MARK_BYTES, "Ukuran tanda tata letak flash berubah.");
const FlashLayoutMark FTM_FLASH_LAYOUT_MARK PROGMEM = {FTM_FLASH_LAYOUT_LABEL, &_FS_start, &_FS_end};
// Identitas yang dipakai (dipilih saat menyala, identity_store.h).
ftm::DeviceIdentity identity;
ftm::IdentitySource identitySource = ftm::IDENTITY_INCOMPLETE;
const char IDENTITY_PATH[] = "/ftm-identity.txt";
String wifiSsid;
String wifiPass;
String deviceId;
String apiKey;
String deviceIdActive;
String mdnsHostName;

// Hanya dipakai saat menyala, sebelum pengukuran pertama. Setelah itu Wi-Fi
// tidak pernah ditunggu (lihat maintainWifi).
const unsigned long WIFI_BOOT_CONNECT_TIMEOUT_MS = 15000UL;
const unsigned long ECHO_TIMEOUT_US = 30000UL;
const unsigned long ECHO_GAP_MS = 30UL;
const float ECHO_MIN_RAW_CM = 2.0f;
const char SETTINGS_PATH[] = "/ftm-settings.txt";

/* ===================== Tangki dan pengaturan ===================== */
ftm::TankGeometry tank;
ftm::DeviceSettings compiledSettings;  // nilai dari kompilasi
ftm::DeviceSettings activeSettings;    // nilai yang sedang dipakai
// Nilai yang tersimpan di LittleFS. Setelan jarak jauh disimpan di atas nilai
// ini, bukan di atas activeSettings, supaya perubahan serial yang belum di-SAVE
// (misalnya alamat server sementara) tidak ikut tersimpan.
ftm::DeviceSettings savedSettings;
bool storageReady = false;

ftm::ReportPolicyConfig policyConfig;
ftm::ReportPolicyState policyState;

// Sertifikat akar, ukuran buffer TLS, dan pemeriksaan memori (https_connection.h).
ftm::HttpsConnection httpsConnection;

/* ===================== Jadwal ukur dan jaringan ===================== */
const ftm::NetworkLimits NETWORK_LIMITS = {SOLARTANK_DNS_TIMEOUT_MS, SOLARTANK_HTTP_STEP_TIMEOUT_MS};
ftm::SampleSchedule sampleSchedule;
ftm::RetryState retryState;
ftm::WifiReconnect wifiReconnect;

/* ===================== Pembaruan program lewat jaringan (OTA) ===================== */
const ftm::OtaMode OTA_MODE = ftm::otaModeForBuild(ARDUINO_SIGNING);
bool otaActive = false;
// true = pemeriksa tanda tangan terpasang di Updater (lokal dan jarak jauh).
bool updateSigningReady = false;

static_assert(ftm::OTA_ERROR_AUTH == OTA_AUTH_ERROR && ftm::OTA_ERROR_BEGIN == OTA_BEGIN_ERROR &&
                ftm::OTA_ERROR_CONNECT == OTA_CONNECT_ERROR &&
                ftm::OTA_ERROR_RECEIVE == OTA_RECEIVE_ERROR && ftm::OTA_ERROR_END == OTA_END_ERROR,
              "Nomor galat OTA berubah.");
static_assert(ftm::UPDATE_ERROR_SIGNATURE == UPDATE_ERROR_SIGN, "Nomor galat pembaruan berubah.");

#if ARDUINO_SIGNING
// Pemeriksa tanda tangan juga dipasang langsung oleh sketsa (selain oleh core),
// supaya tetap aktif walau alat kompilasi memakai core hasil kompilasi lama yang
// dibuat tanpa kunci.
BearSSL::PublicKey otaSigningKey(signing_pubkey);
BearSSL::HashSHA256 otaSigningHash;
BearSSL::SigningVerifier otaSigningVerifier(&otaSigningKey);
#endif

/* ===================== Hasil pengukuran terakhir ===================== */
ftm::EchoSummary lastEcho = {false, 0.0f, 0, 0, 0};
ftm::LevelReading lastLevel = {NAN, NAN, 0.0f, 0.0f, 0.0f, 0};
bool hasValidLevel = false;

ESP8266WebServer server(80);

/* ===================== Bantuan kecil ===================== */
String makeDeviceId() {
  char buf[20];
  snprintf(buf, sizeof(buf), "dev-%06X", ESP.getChipId());
  return String(buf);
}

String makeHostName() {
  char buf[24];
  snprintf(buf, sizeof(buf), "solartank-%06X", ESP.getChipId());
  return String(buf);
}

String maskSecret(String value) {
  value.trim();
  if (value.length() <= 4) return "****";
  return value.substring(0, 2) + "****" + value.substring(value.length() - 2);
}

float readBatteryVoltage() {
  return 3.70f;  // sama dengan v1: belum ada pembacaan baterai sungguhan
}

/* ===================== Pengaturan tersimpan ===================== */
/* ===================== Berkas kecil yang tahan listrik padam ===================== */
// Tulis ke <path>.tmp, cek ukurannya, lalu ganti nama. LittleFS.rename() di core
// 3.1.2 memakai lfs_rename yang atomik: berkas akhir berisi versi lama atau
// versi baru, tidak pernah setengah (storage_format.h).
bool writeFileAtomic(const char *path, const char *text) {
  if (!storageReady) return false;
  char tmpPath[40];
  snprintf(tmpPath, sizeof(tmpPath), "%s.tmp", path);
  size_t length = strlen(text);
  File file = LittleFS.open(tmpPath, "w");
  if (!file) return false;
  size_t written = file.write((const uint8_t *)text, length);
  file.close();
  File check = LittleFS.open(tmpPath, "r");
  size_t size = check ? check.size() : 0;
  if (check) check.close();
  if (written != length || size != length) {
    LittleFS.remove(tmpPath);
    return false;
  }
  return LittleFS.rename(tmpPath, path);
}

// -1 = tidak ada; selain itu panjang isi. Berkas yang lebih besar dari buffer
// dianggap rusak (panjang = outSize, isi tidak dipakai).
int readSmallFile(const char *path, char *out, size_t outSize) {
  out[0] = '\0';
  if (!storageReady || !LittleFS.exists(path)) return -1;
  File file = LittleFS.open(path, "r");
  if (!file) return -1;
  if (file.size() >= outSize) {
    file.close();
    return (int)outSize;
  }
  size_t length = file.readBytes(out, outSize - 1);
  file.close();
  out[length] = '\0';
  return (int)length;
}

// Sisa berkas .tmp dari listrik padam di tengah penulisan tidak pernah dibaca.
void beginStorage() {
  // Masih di meja kerja teknisi, jadi salah pilih Flash Size bisa diperbaiki
  // sekarang, bukan saat pembaruan dari jauh ditolak.
  if (!ftm::sameFlashLayout(runningFlashLayout(), ftm::STANDARD_FLASH_LAYOUT)) {
    Serial.println(F("PERINGATAN: Flash Size saat upload bukan 4MB (FS:2MB OTA:~1019KB). Pembaruan lewat "
                     "internet akan ditolak. Upload ulang dengan Tools > Flash Size yang benar."));
  }
  storageReady = LittleFS.begin();
  if (!storageReady) {
    Serial.println(F("LittleFS tidak siap. Memakai nilai dari kompilasi."));
    return;
  }
  const char *paths[] = {"/ftm-settings.txt.tmp", "/ftm-identity.txt.tmp", "/ftm-update.txt.tmp"};
  for (const char *path : paths) {
    if (LittleFS.exists(path)) LittleFS.remove(path);
  }
}

/* ===================== Identitas operasional ===================== */
bool saveIdentity(const ftm::DeviceIdentity &value) {
  char text[ftm::IDENTITY_FILE_MAX];
  return ftm::formatIdentityFile(value, text, sizeof(text)) && writeFileAtomic(IDENTITY_PATH, text);
}

void applyIdentityToRuntime() {
  wifiSsid = identity.wifiSsid;
  wifiPass = identity.wifiPass;
  deviceId = identity.deviceId;
  apiKey = identity.deviceKey;
}

// Memilih identitas saat menyala (aturan di identity_store.h). Buffer sekali
// pakai dipesan dari heap, bukan tumpukan 4 KB.
struct IdentityScratch {
  ftm::DeviceIdentity compiled;
  ftm::DeviceIdentity stored;
  char text[ftm::IDENTITY_FILE_MAX];
};

void loadIdentity() {
  IdentityScratch *scratch = new (std::nothrow) IdentityScratch();
  if (scratch == nullptr) {
    Serial.println(F("PERINGATAN: memori tidak cukup untuk membaca identitas."));
    ftm::clearIdentity(identity);
    identitySource = ftm::IDENTITY_INCOMPLETE;
    applyIdentityToRuntime();
    return;
  }
  if (!ftm::identityFromCompiled(SOLARTANK_WIFI_SSID, SOLARTANK_WIFI_PASSWORD, SOLARTANK_DEVICE_CODE,
                                 SOLARTANK_DEVICE_KEY, SOLARTANK_API_BASE_URL, scratch->compiled)) {
    Serial.println(F("Identitas di program tidak sah (terlalu panjang atau alamat salah): diabaikan."));
    ftm::clearIdentity(scratch->compiled);
  }

  ftm::IdentityLoad load = ftm::IDENTITY_ABSENT;
  int length = readSmallFile(IDENTITY_PATH, scratch->text, sizeof(scratch->text));
  if (length >= (int)sizeof(scratch->text)) {
    load = ftm::IDENTITY_CORRUPT;
  } else if (length >= 0) {
    load = ftm::parseIdentityFile(scratch->text, scratch->stored);
  }
  if (load == ftm::IDENTITY_CORRUPT) {
    Serial.println(F("Berkas identitas rusak atau tidak sah: diabaikan."));
  }

  bool save = false;
  identitySource = ftm::resolveIdentity(scratch->compiled, load == ftm::IDENTITY_LOADED, scratch->stored,
                                        identity, save);
  delete scratch;
  if (save && !saveIdentity(identity)) {
    Serial.println(F("PERINGATAN: identitas gagal disimpan. Pembaruan lewat internet ditolak sampai "
                     "identitas tersimpan (ketik SAVE, atau pasang ulang lewat kabel USB)."));
  }
  if (identitySource == ftm::IDENTITY_INCOMPLETE) {
    Serial.println(F("PERINGATAN: identitas alat tidak lengkap (Wi-Fi, ID, kunci, atau alamat server). "
                     "Alat tidak bisa mengirim. Pasang ulang lewat kabel USB dengan paket dari dashboard."));
  }
  applyIdentityToRuntime();
}

// Membaca ulang /ftm-identity.txt dan membandingkannya dengan identitas yang
// sedang dipakai. true = setelah program diganti, alat pasti menemukan Wi-Fi,
// ID, kunci, dan alamat server yang sama.
bool storedIdentityVerified() {
  IdentityScratch *scratch = new (std::nothrow) IdentityScratch();
  if (scratch == nullptr) return false;
  ftm::IdentityLoad load = ftm::IDENTITY_ABSENT;
  int length = readSmallFile(IDENTITY_PATH, scratch->text, sizeof(scratch->text));
  if (length >= 0 && length < (int)sizeof(scratch->text)) {
    load = ftm::parseIdentityFile(scratch->text, scratch->stored);
  }
  bool verified = ftm::storedIdentityMatches(load, scratch->stored, wifiSsid.c_str(), wifiPass.c_str(),
                                             deviceId.c_str(), apiKey.c_str(), activeSettings.apiUrl);
  delete scratch;
  return verified;
}

ftm::FlashLayout runningFlashLayout() {
  ftm::FlashLayout layout = {(uint32_t)&_FS_start, (uint32_t)&_FS_end};
  return layout;
}

// SAVE: identitas yang sedang dipakai (termasuk WIFI/PASS/DEVICE/KEY dari
// serial) disimpan permanen, dengan sidik kompilasi yang sama supaya tidak
// ditimpa lagi oleh program yang sama saat menyala.
bool saveRuntimeIdentity() {
  ftm::DeviceIdentity next = identity;
  if (!ftm::copyIdentityField(next.wifiSsid, sizeof(next.wifiSsid), wifiSsid.c_str()) ||
      !ftm::copyIdentityField(next.wifiPass, sizeof(next.wifiPass), wifiPass.c_str()) ||
      !ftm::copyIdentityField(next.deviceId, sizeof(next.deviceId), deviceId.c_str()) ||
      !ftm::copyIdentityField(next.deviceKey, sizeof(next.deviceKey), apiKey.c_str())) {
    return false;
  }
  // Alamat server yang sedang dipakai (perintah serial API ikut disimpan).
  strncpy(next.apiUrl, activeSettings.apiUrl, sizeof(next.apiUrl) - 1);
  next.apiUrl[sizeof(next.apiUrl) - 1] = '\0';
  if (!ftm::identityComplete(next)) return false;
  if (!saveIdentity(next)) {
    Serial.println(F("Penyimpanan LittleFS gagal."));
    return false;
  }
  identity = next;
  if (identitySource == ftm::IDENTITY_INCOMPLETE) identitySource = ftm::IDENTITY_FROM_STORED;
  return true;
}

// Alamat server selalu dari identitas (pemasangan USB baru menimpanya), bukan
// dari baris api_url di berkas setelan lama.
void syncApiUrlFromIdentity() {
  if (!ftm::isAcceptableApiUrl(identity.apiUrl)) return;
  strncpy(activeSettings.apiUrl, identity.apiUrl, sizeof(activeSettings.apiUrl) - 1);
  activeSettings.apiUrl[sizeof(activeSettings.apiUrl) - 1] = '\0';
  strcpy(savedSettings.apiUrl, activeSettings.apiUrl);
}

void fillCompiledSettings() {
  // Alamat server dari identitas (tersimpan atau dari program yang baru dipasang).
  compiledSettings.apiUrl[0] = '\0';
  strncpy(compiledSettings.apiUrl, identity.apiUrl, sizeof(compiledSettings.apiUrl) - 1);
  compiledSettings.apiUrl[sizeof(compiledSettings.apiUrl) - 1] = '\0';
  compiledSettings.sampleIntervalMs = SOLARTANK_SAMPLE_INTERVAL_MS;
  compiledSettings.heartbeatIntervalMs = SOLARTANK_HEARTBEAT_INTERVAL_MS;
  compiledSettings.changeThresholdLiter = SOLARTANK_CHANGE_THRESHOLD_LITER;
  compiledSettings.changePercentTenths =
    (uint16_t)(SOLARTANK_CHANGE_PERCENT_OF_CAPACITY * 10.0f + 0.5f);
  compiledSettings.appliedConfigId[0] = '\0';
}

// Menghitung ulang aturan kirim dari pengaturan yang sedang dipakai.
void applySettingsToPolicy() {
  policyConfig.heartbeatIntervalMs = activeSettings.heartbeatIntervalMs;
  policyConfig.fastModeDurationMs = SOLARTANK_FAST_MODE_DURATION_MS;
  policyConfig.changeConfirmCount = SOLARTANK_CHANGE_CONFIRM_COUNT;
  policyConfig.changeThresholdLiter = ftm::defaultChangeThresholdLiter(
    tank, activeSettings.changePercentTenths / 10.0f, SOLARTANK_CHANGE_MIN_HEIGHT_CM,
    activeSettings.changeThresholdLiter);
}

void loadSettings() {
  activeSettings = compiledSettings;
  savedSettings = compiledSettings;
  char text[ftm::SETTINGS_FILE_MAX];
  int length = readSmallFile(SETTINGS_PATH, text, sizeof(text));
  if (length < 0) return;
  ftm::StoredTextStatus status =
    length >= (int)sizeof(text) ? ftm::STORED_CORRUPT : ftm::parseSettingsFile(text, activeSettings);

  if (status == ftm::STORED_OK || status == ftm::STORED_LEGACY) {
    if (ftm::raiseHeartbeatForFreeCycles(activeSettings)) {
      Serial.println(F("Tanda hidup tersimpan kurang dari 2 x interval ukur: dinaikkan supaya check-in "
                       "selalu dapat giliran."));
    }
    savedSettings = activeSettings;
    Serial.print(F("Pengaturan tersimpan dimuat dari LittleFS ("));
    Serial.print(ftm::storedTextStatusName(status));
    Serial.println(F(")."));
  } else {
    Serial.print(F("Pengaturan tersimpan "));
    Serial.print(ftm::storedTextStatusName(status));
    Serial.println(F(" atau di luar batas: diabaikan, memakai nilai kompilasi."));
    activeSettings = compiledSettings;
  }
}

bool saveSettingsValue(const ftm::DeviceSettings &settings) {
  char text[ftm::SETTINGS_FILE_MAX];
  return ftm::formatSettingsFile(settings, text, sizeof(text)) && writeFileAtomic(SETTINGS_PATH, text);
}

bool saveSettings() {
  if (!saveSettingsValue(activeSettings)) return false;
  savedSettings = activeSettings;
  return true;
}

void resetSettings() {
  if (storageReady && LittleFS.exists(SETTINGS_PATH)) LittleFS.remove(SETTINGS_PATH);
  activeSettings = compiledSettings;
  savedSettings = compiledSettings;
  syncApiUrlFromIdentity();  // alamat server tetap dari identitas tersimpan
  applySettingsToPolicy();
}

/* ===================== Perintah serial ===================== */
void printConfig() {
  Serial.println(F("Pengaturan sekarang:"));
  Serial.print(F("  Firmware: "));
  Serial.println(FIRMWARE_VERSION);
  Serial.print(F("  Identitas: "));
  Serial.println(ftm::identitySourceName(identitySource));
  Serial.print(F("  Identitas terbaca ulang dari penyimpanan: "));
  Serial.println(storedIdentityVerified() ? F("ya") : F("TIDAK (pembaruan lewat internet ditolak; ketik SAVE)"));
  Serial.print(F("  WiFi SSID: "));
  Serial.println(wifiSsid.length() > 0 ? wifiSsid : "(belum diisi)");
  Serial.print(F("  WiFi password: "));
  Serial.println(maskSecret(wifiPass));
  Serial.print(F("  API URL: "));
  Serial.println(activeSettings.apiUrl);
  Serial.print(F("  Koneksi: "));
  Serial.println(ftm::connectionModeName(
    ftm::connectionModeFor(activeSettings.apiUrl, SOLARTANK_TLS_INSECURE_LAB)));
  Serial.print(F("  "));
  httpsConnection.printAddresses();
  Serial.print(F("  Sertifikat akar: "));
  Serial.print((unsigned)httpsConnection.trustAnchorsLoaded());
  Serial.print(F("/"));
  Serial.print((unsigned)ftm::TRUST_ANCHOR_COUNT);
  Serial.println(F(" dimuat"));
  Serial.print(F("  Jam: "));
  Serial.println(ftm::clockIsValid((uint32_t)time(nullptr), SOLARTANK_CLOCK_MIN_EPOCH)
                   ? "sudah disetel (NTP)"
                   : "belum disetel, kiriman https menunggu NTP");
  Serial.print(F("  Device ID: "));
  Serial.println(deviceIdActive);
  Serial.print(F("  Device key: "));
  Serial.println(maskSecret(apiKey));
  Serial.print(F("  Ukur tiap: "));
  Serial.print(activeSettings.sampleIntervalMs / 1000UL);
  Serial.println(F(" detik"));
  Serial.print(F("  Tanda hidup tiap: "));
  Serial.print(activeSettings.heartbeatIntervalMs / 1000UL);
  Serial.println(F(" detik"));
  Serial.print(F("  Batas jaringan: DNS "));
  Serial.print(NETWORK_LIMITS.dnsTimeoutMs);
  Serial.print(F(" ms, jabat tangan TLS "));
  Serial.print(ftm::TLS_HANDSHAKE_CORE_LIMIT_MS);
  Serial.print(F(" ms, tiap langkah HTTP "));
  Serial.print(NETWORK_LIMITS.httpStepTimeoutMs);
  Serial.print(F(" ms, satu operasi paling lama "));
  Serial.print(ftm::worstOperationMs(NETWORK_LIMITS));
  Serial.println(F(" ms"));
  Serial.print(F("  Pengukuran terlambat paling lama: "));
  Serial.print(ftm::worstMeasurementDelayMs(ftm::worstOperationMs(NETWORK_LIMITS),
                                            activeSettings.sampleIntervalMs, measurementWorstMs()));
  Serial.println(F(" ms (bila server menahan setiap langkah sampai batasnya)"));
  Serial.print(F("  Ambang perubahan: "));
  Serial.print(policyConfig.changeThresholdLiter, 2);
  Serial.println(activeSettings.changeThresholdLiter > 0.0f ? " L (diatur)" : " L (otomatis)");
  Serial.print(F("  Tangki: "));
  Serial.print(SOLARTANK_TANK_SHAPE);
  Serial.print(F(" "));
  Serial.print(tank.capacityLiter, 0);
  Serial.println(F(" L"));
  Serial.print(F("  OTA lewat jaringan: "));
  Serial.println(ftm::otaModeName(otaActive ? OTA_MODE : ftm::OTA_DISABLED_NO_KEY));
  printRemoteMaintenance();
  Serial.print(F("  Penyimpanan: "));
  Serial.println(storageReady ? "LittleFS siap" : "LittleFS tidak siap");
  Serial.println(F("Perintah:"));
  Serial.println(F("  SHOW"));
  Serial.println(F("  WIFI <ssid>          (SAVE = permanen)"));
  Serial.println(F("  PASS <password>      (SAVE = permanen)"));
  Serial.println(F("  DEVICE <id>          (SAVE = permanen)"));
  Serial.println(F("  KEY <device-key>     (SAVE = permanen)"));
  Serial.println(F("  API <base-url-atau-/api/ingest>"));
  Serial.println(F("  SAMPLE <detik>       (5-300)"));
  Serial.println(F("  HEARTBEAT <detik>    (30-600, minimal 2 x SAMPLE)"));
  Serial.println(F("  CHANGE <liter>       (0 = otomatis)"));
  Serial.println(F("  SAVE                 (simpan setelan dan identitas: Wi-Fi, ID, kunci)"));
  Serial.println(F("  RESET-CONFIG         (hapus setelan tersimpan; identitas tetap)"));
}

void applySerialCommand(String line) {
  line.trim();
  if (line.length() == 0) return;

  int firstSpace = line.indexOf(' ');
  String command = firstSpace >= 0 ? line.substring(0, firstSpace) : line;
  String value = firstSpace >= 0 ? line.substring(firstSpace + 1) : "";
  command.toUpperCase();
  value.trim();

  if (command == "SHOW") {
    printConfig();
  } else if ((command == "WIFI" || command == "PASS") && !ftm::wifiTextAcceptable(value.c_str())) {
    Serial.println(F("Ditolak: karakter kontrol tidak boleh ada di nama atau sandi Wi-Fi."));
  } else if (command == "DEVICE" && value.length() > 0 && !ftm::deviceIdAcceptable(value.c_str())) {
    Serial.println(F("Ditolak: ID alat hanya huruf, angka, titik, garis bawah, atau tanda minus."));
  } else if (command == "KEY" && value.length() > 0 && !ftm::keyTextAcceptable(value.c_str())) {
    Serial.println(F("Ditolak: kunci alat tidak boleh berisi spasi."));
  } else if (command == "WIFI" && value.length() > 0) {
    wifiSsid = value;
    WiFi.disconnect();
    ftm::resetWifiReconnect(wifiReconnect);  // sambung ulang di putaran berikutnya
    Serial.println(F("WiFi SSID diganti. Ketik SAVE supaya tetap ada setelah restart."));
  } else if (command == "PASS" && value.length() > 0) {
    wifiPass = value;
    WiFi.disconnect();
    ftm::resetWifiReconnect(wifiReconnect);
    Serial.println(F("WiFi password diganti. Ketik SAVE supaya tetap ada setelah restart."));
  } else if (command == "DEVICE" && value.length() > 0) {
    deviceId = value;
    deviceIdActive = deviceId;
    Serial.println(F("Device ID diganti. Ketik SAVE supaya tetap ada setelah restart."));
  } else if (command == "KEY" && value.length() > 0) {
    apiKey = value;
    Serial.println(F("Device key diganti. Ketik SAVE supaya tetap ada setelah restart."));
  } else if (command == "API" && value.length() > 0) {
    char url[ftm::API_URL_MAX_LENGTH];
    if (ftm::buildIngestUrl(value.c_str(), url, sizeof(url)) && ftm::isAcceptableApiUrl(url)) {
      strncpy(activeSettings.apiUrl, url, sizeof(activeSettings.apiUrl));
      Serial.println(F("API URL diganti. Ketik SAVE supaya tetap ada setelah restart."));
    } else {
      Serial.println(F("API URL ditolak. Harus diawali http:// atau https://."));
    }
  } else if (command == "SAMPLE") {
    uint32_t ms = 0;
    if (ftm::parseSecondsToMs(value.c_str(), ftm::SAMPLE_INTERVAL_MIN_MS,
                              ftm::SAMPLE_INTERVAL_MAX_MS, ms) &&
        ftm::heartbeatLeavesFreeCycles(ms, activeSettings.heartbeatIntervalMs)) {
      activeSettings.sampleIntervalMs = ms;
      ftm::resetSampleSchedule(sampleSchedule);  // jadwal baru mulai dari pengukuran berikutnya
      Serial.println(F("Interval ukur diganti. Ketik SAVE supaya tetap ada."));
    } else {
      Serial.println(F("SAMPLE ditolak. Isi 5-300 detik dan paling besar setengah HEARTBEAT."));
    }
  } else if (command == "HEARTBEAT") {
    uint32_t ms = 0;
    if (ftm::parseSecondsToMs(value.c_str(), ftm::HEARTBEAT_INTERVAL_MIN_MS,
                              ftm::HEARTBEAT_INTERVAL_MAX_MS, ms) &&
        ftm::heartbeatLeavesFreeCycles(activeSettings.sampleIntervalMs, ms)) {
      activeSettings.heartbeatIntervalMs = ms;
      applySettingsToPolicy();
      Serial.println(F("Interval tanda hidup diganti. Ketik SAVE supaya tetap ada."));
    } else {
      Serial.println(F("HEARTBEAT ditolak. Isi 30-600 detik dan minimal 2 x SAMPLE."));
    }
  } else if (command == "CHANGE") {
    float liter = 0.0f;
    if (ftm::parseLiter(value.c_str(), tank.capacityLiter, liter)) {
      activeSettings.changeThresholdLiter = liter;
      applySettingsToPolicy();
      Serial.println(F("Ambang perubahan diganti. Ketik SAVE supaya tetap ada."));
    } else {
      Serial.println(F("CHANGE ditolak. Isi liter 0 sampai kapasitas tangki (0 = otomatis)."));
    }
  } else if (command == "SAVE") {
    Serial.println(saveSettings() ? "Pengaturan disimpan di LittleFS."
                                  : "Gagal menyimpan pengaturan.");
    Serial.println(saveRuntimeIdentity()
                     ? "Identitas (Wi-Fi, ID, kunci, alamat server) disimpan di LittleFS."
                     : "Identitas TIDAK disimpan: belum lengkap/tidak sah, atau penyimpanan gagal.");
  } else if (command == "RESET-CONFIG") {
    resetSettings();
    Serial.println(F("Simpanan dihapus. Memakai nilai dari kompilasi."));
  } else {
    Serial.println(F("Perintah tidak dikenal. Ketik SHOW untuk daftar perintah."));
  }
}

void readSerialCommands() {
  while (Serial.available()) {
    applySerialCommand(Serial.readStringUntil('\n'));
  }
}

/* ===================== Pengukuran ===================== */
// Lama satu pengukuran paling lama (semua pantulan menunggu sampai batasnya).
uint32_t measurementWorstMs() {
  return ftm::measurementWorstCaseMs(SOLARTANK_ECHO_SAMPLES, ECHO_TIMEOUT_US, ECHO_GAP_MS);
}

ftm::EchoSummary readEchoes() {
  unsigned long durationsUs[SOLARTANK_ECHO_SAMPLES];
  for (uint8_t i = 0; i < SOLARTANK_ECHO_SAMPLES; i++) {
    digitalWrite(SOLARTANK_TRIGGER_PIN, LOW);
    delayMicroseconds(3);
    digitalWrite(SOLARTANK_TRIGGER_PIN, HIGH);
    delayMicroseconds(10);
    digitalWrite(SOLARTANK_TRIGGER_PIN, LOW);
    durationsUs[i] = pulseIn(SOLARTANK_ECHO_PIN, HIGH, ECHO_TIMEOUT_US);
    delay(ECHO_GAP_MS);
  }
  return ftm::summarizeEchoes(durationsUs, SOLARTANK_ECHO_SAMPLES, ECHO_MIN_RAW_CM,
                              ftm::maxRawDistanceCm(tank), SOLARTANK_ECHO_MIN_VALID);
}

void printEchoCounts(const ftm::EchoSummary &echo) {
  Serial.print(F("valid="));
  Serial.print(echo.validSamples);
  Serial.print(F("/"));
  Serial.print(SOLARTANK_ECHO_SAMPLES);
  Serial.print(F(" timeout="));
  Serial.print(echo.timeoutSamples);
  Serial.print(F(" out_of_range="));
  Serial.print(echo.outOfRangeSamples);
}

void printMeasurement() {
  Serial.print(F("Ukur OK: raw="));
  Serial.print(lastLevel.distanceRawCm, 1);
  Serial.print(F(" cm, distance="));
  Serial.print(lastLevel.distanceCm, 1);
  Serial.print(F(" cm, H="));
  Serial.print(lastLevel.fuelHeightCm, 1);
  Serial.print(F(" cm, volume="));
  Serial.print(lastLevel.volumeLiter, 1);
  Serial.print(F(" L, fill="));
  Serial.print(lastLevel.fillPercent);
  Serial.print(F("%, "));
  printEchoCounts(lastEcho);
  Serial.println();
}

/* ===================== Satu siklus ukur ===================== */
void runMeasurementCycle(unsigned long nowMs, const ftm::SampleStart &start) {
  if (start.lateMs >= 1000UL) {
    Serial.print(F("Pengukuran terlambat "));
    Serial.print(start.lateMs);
    Serial.print(F(" ms dari jadwal, jadwal terlewat: "));
    Serial.println(start.missedSlots);
  }

  lastEcho = readEchoes();

  if (lastEcho.valid) {
    lastLevel = ftm::levelFromRawDistance(tank, lastEcho.distanceRawCm);
    hasValidLevel = true;
    printMeasurement();
  } else {
    Serial.print(F("Ukur tidak valid, tidak dikirim: "));
    printEchoCounts(lastEcho);
    Serial.println();
  }

  // Dihitung di setiap siklus, ada kiriman atau tidak, supaya jarak percobaan
  // ulang tetap dalam satuan siklus ukur.
  bool networkAllowed = ftm::retryAllowsThisCycle(retryState);

  ftm::ReportReason reason =
    ftm::decideReport(policyState, policyConfig, nowMs, lastEcho.valid, lastLevel.volumeLiter);
  if (reason == ftm::REPORT_NONE) {
    // Siklus tanpa kiriman bacaan: boleh dipakai check-in atau satu potongan
    // pembaruan (remote_maintenance.ino). Kiriman bacaan didahulukan.
    maintenanceOnce(nowMs);
    return;
  }
  if (checkInTakesThisCycle(nowMs, reason)) {
    // Check-in sudah terlambat 10 menit dan siklus ini hanya untuk tanda hidup
    // atau mode cepat: check-in dulu, kiriman itu dicoba di siklus berikutnya.
    Serial.print(F("Check-in terlambat: siklus ini dipakai check-in, kiriman "));
    Serial.print(ftm::reportReasonName(reason));
    Serial.println(F(" digeser satu siklus."));
    maintenanceOnce(nowMs);
    ftm::recordReportResult(policyState, policyConfig, nowMs, reason, false, lastLevel.volumeLiter);
    return;
  }

  Serial.print(F("Kirim "));
  Serial.print(ftm::reportReasonName(reason));
  Serial.print(F(" volume="));
  Serial.print(lastLevel.volumeLiter, 1);
  Serial.println(F(" L"));

  bool ok = reportOnce(networkAllowed);
  ftm::recordReportResult(policyState, policyConfig, nowMs, reason, ok, lastLevel.volumeLiter);
  Serial.println(ok ? "Kirim OK" : "Belum terkirim. BOOT/CHANGE dan tanda hidup dicoba lagi pada pengukuran berikutnya.");
}

/* ===================== Halaman lokal (hanya baca) ===================== */
const char INDEX_HTML[] PROGMEM = R"HTML(
<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>SolarTank Device</title>
<style>
body{font-family:system-ui,Arial;margin:20px;line-height:1.45}
.card{max-width:720px;margin:auto;padding:16px;border:1px solid #ddd;border-radius:12px;box-shadow:0 2px 8px rgba(0,0,0,.06)}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}
.tile{border:1px solid #eee;border-radius:10px;padding:12px;text-align:center}
.val{font-size:26px;font-weight:700}.label{color:#666}
footer{margin-top:10px;color:#888;font-size:12px}
</style></head><body>
<div class="card"><h1>SolarTank Device</h1><div class="grid">
<div class="tile"><div class="val" id="device">-</div><div class="label">Device</div></div>
<div class="tile"><div class="val" id="H">-</div><div class="label">Fuel height cm</div></div>
<div class="tile"><div class="val" id="dist">-</div><div class="label">Ruang kosong cm</div></div>
<div class="tile"><div class="val" id="vol">-</div><div class="label">Volume L</div></div>
<div class="tile"><div class="val" id="pct">-</div><div class="label">Fill percent</div></div>
<div class="tile"><div class="val" id="ip">-</div><div class="label">IP</div></div>
</div><footer>JSON: /api &middot; firmware <span id="fw">-</span></footer></div>
<script>
const fmt=(n,d=2)=>typeof n==='number'?n.toFixed(d):n;
async function refresh(){
  try{
    const r=await fetch('/api'); const j=await r.json();
    device.textContent=j.device;
    H.textContent=fmt(j.H_cm,2);
    dist.textContent=fmt(j.distance_cm,2);
    vol.textContent=fmt(j.volume,2);
    pct.textContent=j.percent;
    ip.textContent=j.ip;
    fw.textContent=j.firmware;
  }catch(e){}
}
refresh(); setInterval(refresh,1000);
</script></body></html>
)HTML";

void handleIndex() {
  server.send_P(200, "text/html", INDEX_HTML);
}

void handleAPI() {
  String json = "{";
  json += "\"device\":\"" + deviceIdActive + "\",";
  json += "\"firmware\":\"" + String(FIRMWARE_VERSION) + "\",";
  json += "\"site_code\":\"" + String(SOLARTANK_SITE_CODE) + "\",";
  json += "\"H_cm\":" + String(lastLevel.fuelHeightCm, 2) + ",";
  json += "\"distance_cm\":" + String(lastLevel.distanceCm, 2) + ",";
  json += "\"distance_raw_cm\":" + String(lastLevel.distanceRawCm, 2) + ",";
  json += "\"volume\":" + String(lastLevel.volumeLiter, 2) + ",";
  json += "\"volume_minus10_L\":" + String(lastLevel.volumeMinus10Liter, 2) + ",";
  json += "\"volume_full_L\":" + String(tank.capacityLiter, 0) + ",";
  json += "\"percent\":" + String(lastLevel.fillPercent) + ",";
  json += "\"ip\":\"" + WiFi.localIP().toString() + "\",";
  json += "\"rssi\":" + String(WiFi.RSSI()) + ",";
  json += "\"lat\":" + String((float)SOLARTANK_SITE_LATITUDE, 7) + ",";
  json += "\"lng\":" + String((float)SOLARTANK_SITE_LONGITUDE, 7);
  json += "}";
  server.send(200, "application/json", json);
}

/* ===================== OTA ===================== */
// Pemeriksa tanda tangan dipasang di Updater untuk OTA lokal DAN pembaruan
// lewat internet. Tanpa public.key yang terbaca, keduanya mati.
void setupUpdateSigning() {
#if ARDUINO_SIGNING
  if (!otaSigningKey.isRSA() && !otaSigningKey.isEC()) {
    Serial.println(F("PERINGATAN: public.key tidak bisa dibaca. Pembaruan program lewat jaringan MATI."));
    return;
  }
  Update.installSignature(&otaSigningHash, &otaSigningVerifier);
  updateSigningReady = true;
#endif
}

void startOta() {
#if ARDUINO_SIGNING && SOLARTANK_LOCAL_OTA_ENABLED
  if (!updateSigningReady) return;
  ArduinoOTA.setHostname(mdnsHostName.c_str());
  ArduinoOTA.setPassword(SOLARTANK_OTA_PASSWORD);
  ArduinoOTA.onStart([]() { Serial.println(F("OTA: menerima program baru ...")); });
  ArduinoOTA.onEnd([]() {
    Serial.println(F("OTA: tanda tangan cocok, program baru dipasang. Alat menyala ulang."));
  });
  ArduinoOTA.onError([](ota_error_t error) {
    Serial.print(F("OTA gagal: "));
    Serial.println(ftm::otaErrorHint((int)error, (int)Update.getError()));
  });
  ArduinoOTA.begin();
  otaActive = true;
#endif
  Serial.print(F("OTA lewat jaringan: "));
  Serial.println(ftm::otaModeName(otaActive ? OTA_MODE : ftm::OTA_DISABLED_NO_KEY));
}

/* ===================== Siklus hidup Arduino ===================== */
void setup() {
  Serial.begin(115200);
  delay(100);

#if SOLARTANK_TLS_INSECURE_LAB
  Serial.println();
  Serial.println(F("************************************************************"));
  Serial.println(F("PERINGATAN: FIRMWARE LAB. Sertifikat server TIDAK diperiksa."));
  Serial.println(F("Server palsu bisa menerima bacaan dan kunci perangkat."));
  Serial.println(F("Jangan dipasang di alat lapangan."));
  Serial.println(F("************************************************************"));
#endif

  // Sertifikat akar dan tumpukan TLS disiapkan sebelum Wi-Fi, saat memori masih lega.
  httpsConnection.begin();

  pinMode(SOLARTANK_TRIGGER_PIN, OUTPUT);
  pinMode(SOLARTANK_ECHO_PIN, INPUT);
  digitalWrite(SOLARTANK_TRIGGER_PIN, LOW);

  tank.horizontalCylinder = ftm::isHorizontalCylinderShape(SOLARTANK_TANK_SHAPE);
  tank.lengthCm = SOLARTANK_TANK_LENGTH_CM;
  tank.widthCm = SOLARTANK_TANK_WIDTH_CM;
  tank.heightCm = SOLARTANK_TANK_HEIGHT_CM;
  tank.diameterCm = SOLARTANK_TANK_DIAMETER_CM;
  tank.capacityLiter = SOLARTANK_TANK_CAPACITY_LITER;
  tank.sensorTopOffsetCm = SOLARTANK_SENSOR_MOUNT_HEIGHT_CM;

  beginStorage();
  loadIdentity();
  fillCompiledSettings();
  loadSettings();
  syncApiUrlFromIdentity();
  applySettingsToPolicy();
  ftm::resetReportPolicy(policyState);
  ftm::resetSampleSchedule(sampleSchedule);
  ftm::resetRetry(retryState);
  ftm::resetWifiReconnect(wifiReconnect);

  deviceIdActive = deviceId.length() > 0 ? deviceId : makeDeviceId();
  mdnsHostName = makeHostName();

  WiFi.mode(WIFI_STA);
  WiFi.setSleepMode(WIFI_NONE_SLEEP);
  WiFi.setAutoReconnect(true);
  connectWifiAtBoot();

  if (WiFi.status() == WL_CONNECTED) {
    Serial.print(F("WiFi OK, IP: "));
    Serial.println(WiFi.localIP());
  } else {
    Serial.println(F("WiFi belum tersambung. Pengukuran tetap jalan, sambung ulang berjalan sendiri."));
  }

  configTime(0, 0, "pool.ntp.org", "time.google.com");
  unsigned long ntpStartMs = millis();
  while (time(nullptr) < 8 * 3600 * 2 && millis() - ntpStartMs < 5000UL) {
    delay(250);
    yield();
  }

  // Ukuran rekaman TLS ditanyakan sekali di sini, sebelum pengukuran pertama,
  // supaya kiriman BOOT tidak perlu menunggu satu siklus ukur (network_report.ino).
  ftm::ConnectionMode bootMode =
    ftm::connectionModeFor(activeSettings.apiUrl, SOLARTANK_TLS_INSECURE_LAB);
  if (WiFi.status() == WL_CONNECTED && (bootMode == ftm::CONNECTION_HTTPS_VERIFIED ||
                                        bootMode == ftm::CONNECTION_HTTPS_INSECURE_LAB)) {
    httpsConnection.probe(activeSettings.apiUrl, NETWORK_LIMITS.dnsTimeoutMs);
  }

  setupUpdateSigning();
  startOta();
  beginRemoteMaintenance();

  if (MDNS.begin(mdnsHostName.c_str())) {
    MDNS.addService("http", "tcp", 80);
  }

  server.on("/", handleIndex);
  server.on("/api", handleAPI);
  server.begin();

  printConfig();
  Serial.println(F("Server lokal (hanya baca) berjalan."));
  ftm::printHeap("Memori setelah persiapan");
}

void loop() {
  if (otaActive) ArduinoOTA.handle();
  server.handleClient();
  MDNS.update();
  readSerialCommands();
  maintainWifi();

  // Jadwal tetap: waktu ukur berikutnya dihitung dari jadwal, bukan dari kapan
  // pengukuran ini selesai (network_schedule.h).
  unsigned long nowMs = millis();
  if (ftm::sampleDue(sampleSchedule, nowMs)) {
    ftm::SampleStart start =
      ftm::startSample(sampleSchedule, nowMs, activeSettings.sampleIntervalMs);
    runMeasurementCycle(nowMs, start);
  }

  delay(20);
}

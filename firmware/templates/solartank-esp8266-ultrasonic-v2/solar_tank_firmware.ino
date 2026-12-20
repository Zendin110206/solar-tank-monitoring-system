/*
  FTM ESP8266 Ultrasonic Firmware v2 — hemat kirim

  Bedanya dengan v1 (penjelasan lengkap di docs/firmware-v2.md):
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
    docs/firmware-v2.md bagian pembaruan bertanda tangan).
  - Koneksi https:// memeriksa sertifikat server terhadap sertifikat akar di
    trust_anchors.h. Selama jam alat belum disetel lewat NTP, bacaan tidak
    dikirim (pengukuran tetap jalan). Tidak ada jalan pintas ke koneksi tanpa
    pemeriksaan, kecuali saklar lab SOLARTANK_TLS_INSECURE_LAB.
  - Isi kiriman ke /api/ingest sama persis dengan v1 (kontrak perangkat v1).

  Sebelum kompilasi, isi SOLARTANK_WIFI_SSID, SOLARTANK_WIFI_PASSWORD, dan
  SOLARTANK_OTA_PASSWORD di bawah ini (atau di device_config.h). Jangan
  menyimpan nilai asli ke Git.
*/

#include "device_config.h"
#include "hardware_profile.h"

#if !defined(ESP8266)
  #error "Firmware ini ditujukan untuk board ESP8266 sesuai hardware profile."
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
#include <time.h>
#include <math.h>

#ifndef SOLARTANK_WIFI_SSID
  #define SOLARTANK_WIFI_SSID ""
#endif

#ifndef SOLARTANK_WIFI_PASSWORD
  #define SOLARTANK_WIFI_PASSWORD ""
#endif

// OTA tanpa sandi membuat siapa pun di Wi-Fi lokasi bisa mengganti program.
// Kompilasi sengaja gagal sampai sandi diisi (minimal 8 karakter).
#ifndef SOLARTANK_OTA_PASSWORD
  #define SOLARTANK_OTA_PASSWORD ""
#endif
static_assert(sizeof(SOLARTANK_OTA_PASSWORD) > 8,
              "Isi SOLARTANK_OTA_PASSWORD (minimal 8 karakter) sebelum kompilasi.");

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

/* ===================== Identitas dan jaringan ===================== */
const char FIRMWARE_VERSION[] = "v2";
String wifiSsid = SOLARTANK_WIFI_SSID;
String wifiPass = SOLARTANK_WIFI_PASSWORD;
String deviceId = SOLARTANK_DEVICE_CODE;
String apiKey = SOLARTANK_DEVICE_KEY;
String deviceIdActive;
String mdnsHostName;

const unsigned long WIFI_CONNECT_TIMEOUT_MS = 15000UL;
const unsigned long HTTP_TIMEOUT_MS = 15000UL;
const unsigned long POST_RETRY_DELAY_MS = 1200UL;
const unsigned long ECHO_TIMEOUT_US = 30000UL;
const float ECHO_MIN_RAW_CM = 2.0f;
const char SETTINGS_PATH[] = "/ftm-settings.txt";

/* ===================== Tangki dan pengaturan ===================== */
ftm::TankGeometry tank;
ftm::DeviceSettings compiledSettings;  // nilai dari kompilasi
ftm::DeviceSettings activeSettings;    // nilai yang sedang dipakai
bool storageReady = false;

ftm::ReportPolicyConfig policyConfig;
ftm::ReportPolicyState policyState;

// Sertifikat akar, ukuran buffer TLS, dan pemeriksaan memori (https_connection.h).
ftm::HttpsConnection httpsConnection;

/* ===================== Pembaruan program lewat jaringan (OTA) ===================== */
const ftm::OtaMode OTA_MODE = ftm::otaModeForBuild(ARDUINO_SIGNING);
bool otaActive = false;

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
unsigned long lastSampleMs = 0;
bool firstSampleDone = false;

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
void fillCompiledSettings() {
  compiledSettings.apiUrl[0] = '\0';
  ftm::buildIngestUrl(SOLARTANK_API_BASE_URL, compiledSettings.apiUrl,
                      sizeof(compiledSettings.apiUrl));
  compiledSettings.sampleIntervalMs = SOLARTANK_SAMPLE_INTERVAL_MS;
  compiledSettings.heartbeatIntervalMs = SOLARTANK_HEARTBEAT_INTERVAL_MS;
  compiledSettings.changeThresholdLiter = SOLARTANK_CHANGE_THRESHOLD_LITER;
}

// Menghitung ulang aturan kirim dari pengaturan yang sedang dipakai.
void applySettingsToPolicy() {
  policyConfig.heartbeatIntervalMs = activeSettings.heartbeatIntervalMs;
  policyConfig.fastModeDurationMs = SOLARTANK_FAST_MODE_DURATION_MS;
  policyConfig.changeConfirmCount = SOLARTANK_CHANGE_CONFIRM_COUNT;
  policyConfig.changeThresholdLiter = ftm::defaultChangeThresholdLiter(
    tank, SOLARTANK_CHANGE_PERCENT_OF_CAPACITY, SOLARTANK_CHANGE_MIN_HEIGHT_CM,
    activeSettings.changeThresholdLiter);
}

void loadSettings() {
  activeSettings = compiledSettings;
  storageReady = LittleFS.begin();
  if (!storageReady) {
    Serial.println(F("LittleFS tidak siap. Memakai pengaturan dari kompilasi."));
    return;
  }
  if (!LittleFS.exists(SETTINGS_PATH)) return;

  File file = LittleFS.open(SETTINGS_PATH, "r");
  if (!file) return;
  char text[400];
  size_t length = file.readBytes(text, sizeof(text) - 1);
  file.close();
  text[length] = '\0';

  if (ftm::parseSettingsText(text, activeSettings)) {
    Serial.println(F("Pengaturan tersimpan dimuat dari LittleFS."));
  } else {
    Serial.println(F("Pengaturan tersimpan rusak atau di luar batas. Memakai nilai kompilasi."));
    activeSettings = compiledSettings;
  }
}

bool saveSettings() {
  if (!storageReady) return false;
  char text[400];
  if (!ftm::formatSettingsText(activeSettings, text, sizeof(text))) return false;
  File file = LittleFS.open(SETTINGS_PATH, "w");
  if (!file) return false;
  size_t written = file.print(text);
  file.close();
  return written == strlen(text);
}

void resetSettings() {
  if (storageReady && LittleFS.exists(SETTINGS_PATH)) LittleFS.remove(SETTINGS_PATH);
  activeSettings = compiledSettings;
  applySettingsToPolicy();
}

/* ===================== Perintah serial ===================== */
void printConfig() {
  Serial.println(F("Pengaturan sekarang:"));
  Serial.print(F("  Firmware: "));
  Serial.println(FIRMWARE_VERSION);
  Serial.print(F("  WiFi SSID: "));
  Serial.println(wifiSsid.length() > 0 ? wifiSsid : "(belum diisi)");
  Serial.print(F("  WiFi password: "));
  Serial.println(maskSecret(wifiPass));
  Serial.print(F("  API URL: "));
  Serial.println(activeSettings.apiUrl);
  Serial.print(F("  Koneksi: "));
  Serial.println(ftm::connectionModeName(
    ftm::connectionModeFor(activeSettings.apiUrl, SOLARTANK_TLS_INSECURE_LAB)));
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
  Serial.print(F("  Penyimpanan: "));
  Serial.println(storageReady ? "LittleFS siap" : "LittleFS tidak siap");
  Serial.println(F("Perintah:"));
  Serial.println(F("  SHOW"));
  Serial.println(F("  WIFI <ssid>          (sampai restart)"));
  Serial.println(F("  PASS <password>      (sampai restart)"));
  Serial.println(F("  DEVICE <id>          (sampai restart)"));
  Serial.println(F("  KEY <device-key>     (sampai restart)"));
  Serial.println(F("  API <base-url-atau-/api/ingest>"));
  Serial.println(F("  SAMPLE <detik>       (5-300)"));
  Serial.println(F("  HEARTBEAT <detik>    (30-600, tidak kurang dari SAMPLE)"));
  Serial.println(F("  CHANGE <liter>       (0 = otomatis)"));
  Serial.println(F("  SAVE                 (simpan API, SAMPLE, HEARTBEAT, CHANGE)"));
  Serial.println(F("  RESET-CONFIG         (hapus simpanan, kembali ke nilai kompilasi)"));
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
  } else if (command == "WIFI" && value.length() > 0) {
    wifiSsid = value;
    WiFi.disconnect();
    Serial.println(F("WiFi SSID diganti sampai restart."));
  } else if (command == "PASS" && value.length() > 0) {
    wifiPass = value;
    WiFi.disconnect();
    Serial.println(F("WiFi password diganti sampai restart."));
  } else if (command == "DEVICE" && value.length() > 0) {
    deviceId = value;
    deviceIdActive = deviceId;
    Serial.println(F("Device ID diganti sampai restart."));
  } else if (command == "KEY" && value.length() > 0) {
    apiKey = value;
    Serial.println(F("Device key diganti sampai restart."));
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
        ms <= activeSettings.heartbeatIntervalMs) {
      activeSettings.sampleIntervalMs = ms;
      Serial.println(F("Interval ukur diganti. Ketik SAVE supaya tetap ada."));
    } else {
      Serial.println(F("SAMPLE ditolak. Isi 5-300 detik dan tidak lebih dari HEARTBEAT."));
    }
  } else if (command == "HEARTBEAT") {
    uint32_t ms = 0;
    if (ftm::parseSecondsToMs(value.c_str(), ftm::HEARTBEAT_INTERVAL_MIN_MS,
                              ftm::HEARTBEAT_INTERVAL_MAX_MS, ms) &&
        ms >= activeSettings.sampleIntervalMs) {
      activeSettings.heartbeatIntervalMs = ms;
      applySettingsToPolicy();
      Serial.println(F("Interval tanda hidup diganti. Ketik SAVE supaya tetap ada."));
    } else {
      Serial.println(F("HEARTBEAT ditolak. Isi 30-600 detik dan tidak kurang dari SAMPLE."));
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

/* ===================== Wi-Fi ===================== */
void ensureWifi() {
  if (WiFi.status() == WL_CONNECTED) return;

  if (wifiSsid.length() == 0) {
    Serial.println(F("WiFi SSID belum diisi. Edit SOLARTANK_WIFI_SSID atau kirim perintah WIFI <ssid>."));
    return;
  }

  WiFi.disconnect();
  WiFi.begin(wifiSsid.c_str(), wifiPass.c_str());

  unsigned long startMs = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - startMs < WIFI_CONNECT_TIMEOUT_MS) {
    delay(250);
    yield();
  }
}

/* ===================== Pengukuran ===================== */
ftm::EchoSummary readEchoes() {
  unsigned long durationsUs[SOLARTANK_ECHO_SAMPLES];
  for (uint8_t i = 0; i < SOLARTANK_ECHO_SAMPLES; i++) {
    digitalWrite(SOLARTANK_TRIGGER_PIN, LOW);
    delayMicroseconds(3);
    digitalWrite(SOLARTANK_TRIGGER_PIN, HIGH);
    delayMicroseconds(10);
    digitalWrite(SOLARTANK_TRIGGER_PIN, LOW);
    durationsUs[i] = pulseIn(SOLARTANK_ECHO_PIN, HIGH, ECHO_TIMEOUT_US);
    delay(30);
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

/* ===================== Kiriman ke server ===================== */
ftm::PayloadInputs collectPayloadInputs() {
  ftm::PayloadInputs in;
  in.deviceId = deviceIdActive;
  in.deviceLabel = SOLARTANK_DEVICE_LABEL;
  in.expectedReportIntervalSec = activeSettings.heartbeatIntervalMs / 1000UL;
  in.timestamp = (uint32_t)time(nullptr);
  in.siteCode = SOLARTANK_SITE_CODE;
  in.siteName = SOLARTANK_SITE_NAME;
  in.areaLabel = SOLARTANK_AREA_LABEL;
  in.regionalLabel = SOLARTANK_REGIONAL_LABEL;
  in.wilayahLabel = SOLARTANK_WILAYAH_LABEL;
  in.latitude = SOLARTANK_SITE_LATITUDE;
  in.longitude = SOLARTANK_SITE_LONGITUDE;
  in.tankShape = SOLARTANK_TANK_SHAPE;
  in.capacityLiter = SOLARTANK_TANK_CAPACITY_LITER;
  in.lengthCm = SOLARTANK_TANK_LENGTH_CM;
  in.widthCm = SOLARTANK_TANK_WIDTH_CM;
  in.heightCm = SOLARTANK_TANK_HEIGHT_CM;
  in.diameterCm = SOLARTANK_TANK_DIAMETER_CM;
  in.sensorMountHeightCm = SOLARTANK_SENSOR_MOUNT_HEIGHT_CM;
  in.lowLevelPercent = SOLARTANK_LOW_LEVEL_PERCENT;
  in.criticalLevelPercent = SOLARTANK_CRITICAL_LEVEL_PERCENT;
  in.consumptionLiterPerHour = SOLARTANK_CONSUMPTION_LITER_PER_HOUR;
  in.distanceRawCm = lastLevel.distanceRawCm;
  in.distanceCm = lastLevel.distanceCm;
  in.fuelHeightCm = lastLevel.fuelHeightCm;
  in.volumeLiter = lastLevel.volumeLiter;
  in.fillPercent = lastLevel.fillPercent;
  in.batteryVoltage = readBatteryVoltage();
  in.rssi = WiFi.RSSI();
  in.ip = WiFi.localIP().toString();
  in.ultraValidSamples = lastEcho.validSamples;
  in.ultraTimeoutSamples = lastEcho.timeoutSamples;
  in.ultraOutOfRangeSamples = lastEcho.outOfRangeSamples;
  return in;
}

template <typename ClientType>
bool postTelemetryWithClient(ClientType &client, const String &payload) {
  HTTPClient http;
  http.setTimeout(HTTP_TIMEOUT_MS);
  http.setReuse(false);

  if (!http.begin(client, activeSettings.apiUrl)) {
    Serial.println(F("HTTP begin gagal."));
    return false;
  }

  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Id", deviceIdActive);
  http.addHeader("X-Api-Key", apiKey);
  http.addHeader("X-Device-Key", apiKey);

  int code = http.POST(payload);
  Serial.print(F("POST "));
  Serial.print(activeSettings.apiUrl);
  Serial.print(F(" -> "));
  Serial.println(code);

  if (code > 0) {
    Serial.println(http.getString());
  } else {
    Serial.println(http.errorToString(code));
    ftm::printTransportError(client);
  }

  http.end();
  return code == 200 || code == 201;
}

bool postHttps(const String &payload, bool verifyCertificate, uint32_t epochNow) {
  BearSSL::WiFiClientSecure client;
  if (!httpsConnection.prepare(client, activeSettings.apiUrl, verifyCertificate, epochNow,
                               HTTP_TIMEOUT_MS)) {
    return false;
  }
  bool ok = postTelemetryWithClient(client, payload);
  httpsConnection.finish(ok);
  return ok;
}

void printLabConnectionWarning(ftm::ConnectionMode mode) {
  Serial.print(F("PERINGATAN: kiriman ini memakai "));
  Serial.print(ftm::connectionModeName(mode));
  Serial.println(F(". Hanya untuk uji lab, jangan dipakai di alat lapangan."));
}

bool postTelemetry() {
  // Pengaman terakhir: tanpa jarak valid, tidak ada kiriman.
  if (!hasValidLevel || !lastEcho.valid || !isfinite(lastLevel.distanceCm)) {
    Serial.println(F("Kirim dibatalkan: belum ada pengukuran valid."));
    return false;
  }

  ftm::ConnectionMode mode =
    ftm::connectionModeFor(activeSettings.apiUrl, SOLARTANK_TLS_INSECURE_LAB);

  ensureWifi();
  if (WiFi.status() != WL_CONNECTED) {
    Serial.println(F("Kirim dilewati: WiFi belum tersambung."));
    return false;
  }

  // Jam diperiksa setelah Wi-Fi tersambung, karena NTP butuh jaringan.
  uint32_t epochNow = (uint32_t)time(nullptr);
  ftm::SendGate gate =
    ftm::checkBeforeSend(mode, epochNow, SOLARTANK_CLOCK_MIN_EPOCH,
                         httpsConnection.trustAnchorsReady());
  if (gate != ftm::SEND_ALLOWED) {
    Serial.print(F("Kirim ditahan: "));
    Serial.println(ftm::sendGateMessage(gate));
    return false;
  }

  String payload = ftm::buildContractV1Payload(collectPayloadInputs());

  if (mode == ftm::CONNECTION_HTTPS_VERIFIED) return postHttps(payload, true, epochNow);

  printLabConnectionWarning(mode);
  if (mode == ftm::CONNECTION_HTTPS_INSECURE_LAB) return postHttps(payload, false, epochNow);

  WiFiClient client;
  return postTelemetryWithClient(client, payload);
}

bool postTelemetryWithRetry() {
  for (uint8_t attempt = 1; attempt <= SOLARTANK_POST_RETRY_COUNT; attempt++) {
    if (postTelemetry()) return true;
    Serial.print(F("Kirim ulang "));
    Serial.print(attempt);
    Serial.print(F("/"));
    Serial.println(SOLARTANK_POST_RETRY_COUNT);
    delay(POST_RETRY_DELAY_MS * attempt);
  }
  return false;
}

/* ===================== Satu siklus ukur ===================== */
void runMeasurementCycle(unsigned long nowMs) {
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

  ftm::ReportReason reason =
    ftm::decideReport(policyState, policyConfig, nowMs, lastEcho.valid, lastLevel.volumeLiter);
  if (reason == ftm::REPORT_NONE) return;

  Serial.print(F("Kirim "));
  Serial.print(ftm::reportReasonName(reason));
  Serial.print(F(" volume="));
  Serial.print(lastLevel.volumeLiter, 1);
  Serial.println(F(" L"));

  bool ok = postTelemetryWithRetry();
  ftm::recordReportResult(policyState, policyConfig, nowMs, reason, ok, lastLevel.volumeLiter);
  Serial.println(ok ? "Kirim OK" : "Kirim GAGAL, dicoba lagi pada pengukuran berikutnya bila perlu");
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
void startOta() {
#if ARDUINO_SIGNING
  // Kunci publik yang rusak tidak boleh membuat OTA terbuka: OTA tetap mati.
  if (!otaSigningKey.isRSA() && !otaSigningKey.isEC()) {
    Serial.println(F("PERINGATAN: public.key tidak bisa dibaca. OTA lewat jaringan MATI."));
    return;
  }
  Update.installSignature(&otaSigningHash, &otaSigningVerifier);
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

  fillCompiledSettings();
  loadSettings();
  applySettingsToPolicy();
  ftm::resetReportPolicy(policyState);

  deviceIdActive = deviceId.length() > 0 ? deviceId : makeDeviceId();
  mdnsHostName = makeHostName();

  WiFi.mode(WIFI_STA);
  WiFi.setSleepMode(WIFI_NONE_SLEEP);
  ensureWifi();

  if (WiFi.status() == WL_CONNECTED) {
    Serial.print(F("WiFi OK, IP: "));
    Serial.println(WiFi.localIP());
  } else {
    Serial.println(F("WiFi belum tersambung. Alat mencoba lagi sebelum kirim."));
  }

  configTime(0, 0, "pool.ntp.org", "time.google.com");
  unsigned long ntpStartMs = millis();
  while (time(nullptr) < 8 * 3600 * 2 && millis() - ntpStartMs < 5000UL) {
    delay(250);
    yield();
  }

  startOta();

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

  unsigned long nowMs = millis();
  if (!firstSampleDone || nowMs - lastSampleMs >= activeSettings.sampleIntervalMs) {
    firstSampleDone = true;
    lastSampleMs = nowMs;
    runMeasurementCycle(nowMs);
  }

  delay(20);
}

/*
  Bagian jaringan firmware v2: Wi-Fi tanpa menunggu dan kiriman ke /api/ingest.

  Berkas ini tab kedua sketsa yang sama (Arduino menggabungkan semua berkas .ino
  di folder sketsa, berkas utama lebih dulu), jadi memakai variabel global dari
  solar_tank_firmware.ino. Keputusan kapan memakai jaringan ada di
  network_schedule.h dan diuji di komputer; berkas ini hanya menjalankannya.
*/

/* ===================== Wi-Fi ===================== */
// Hanya saat menyala: menunggu Wi-Fi paling lama 15 detik sebelum pengukuran
// pertama, supaya jam (NTP) dan OTA bisa disiapkan.
void connectWifiAtBoot() {
  if (wifiSsid.length() == 0) {
    Serial.println(F("WiFi SSID belum diisi. Edit SOLARTANK_WIFI_SSID atau kirim perintah WIFI <ssid>."));
    return;
  }

  WiFi.disconnect();
  WiFi.begin(wifiSsid.c_str(), wifiPass.c_str());
  wifiReconnect.started = true;
  wifiReconnect.lastStartMs = millis();

  unsigned long startMs = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - startMs < WIFI_BOOT_CONNECT_TIMEOUT_MS) {
    delay(250);
    yield();
  }
}

// Dipanggil di setiap putaran loop dan tidak pernah menunggu. Bila Wi-Fi putus,
// fungsi ini hanya memulai sambung ulang (paling sering tiap
// SOLARTANK_WIFI_RETRY_INTERVAL_MS) lalu langsung kembali.
void maintainWifi() {
  if (!ftm::shouldStartWifiConnect(wifiReconnect, WiFi.status() == WL_CONNECTED,
                                   wifiSsid.length() > 0, millis(),
                                   SOLARTANK_WIFI_RETRY_INTERVAL_MS)) {
    return;
  }
  Serial.println(F("WiFi belum tersambung. Mulai sambung ulang tanpa menunggu."));
  WiFi.begin(wifiSsid.c_str(), wifiPass.c_str());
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

// Dipanggil saat permintaan gagal, sebelum koneksi ditutup: mencetak galat TLS
// dan menaikkan buffer bila rekaman server terlalu besar.
void noteTransportFailure(WiFiClient &) {}
void noteTransportFailure(BearSSL::WiFiClientSecure &client) { httpsConnection.inspectFailure(client); }

// code = kode HTTP; <= 0 berarti server tidak menjawab.
template <typename ClientType>
bool postTelemetryWithClient(ClientType &client, const String &payload, int &code) {
  code = -1;
  HTTPClient http;
  // Batas menunggu dan membaca jawaban. Batas sambung dan jabat tangan TLS
  // disetel klien https sendiri (ServerTlsClient, network_schedule.h).
  http.setTimeout((uint16_t)SOLARTANK_HTTP_STEP_TIMEOUT_MS);
  http.setReuse(false);

  if (!http.begin(client, activeSettings.apiUrl)) {
    Serial.println(F("HTTP begin gagal."));
    return false;
  }

  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Device-Id", deviceIdActive);
  http.addHeader("X-Api-Key", apiKey);
  http.addHeader("X-Device-Key", apiKey);

  code = http.POST(payload);
  Serial.print(F("POST "));
  Serial.print(activeSettings.apiUrl);
  Serial.print(F(" -> "));
  Serial.println(code);

  if (code > 0) {
    Serial.println(http.getString());
  } else {
    Serial.println(http.errorToString(code));
    noteTransportFailure(client);
  }

  http.end();
  return code == 200 || code == 201;
}

bool postHttps(const String &payload, bool verifyCertificate, uint32_t epochNow) {
  ftm::ServerTlsClient client;
  bool prepared = httpsConnection.prepare(client, activeSettings.apiUrl, verifyCertificate, epochNow,
                                          SOLARTANK_HTTP_STEP_TIMEOUT_MS);
  // Bacaan selalu didahulukan: bila memori kurang karena sedang mengunduh
  // program baru, unduhannya yang dibatalkan, bukan bacaannya yang ditahan.
  if (!prepared && releaseDownloadMemory()) {
    prepared = httpsConnection.prepare(client, activeSettings.apiUrl, verifyCertificate, epochNow,
                                       SOLARTANK_HTTP_STEP_TIMEOUT_MS);
  }
  if (!prepared) return false;
  int code = 0;
  bool ok = postTelemetryWithClient(client, payload, code);
  httpsConnection.finish(code > 0);
  return ok;
}

void printLabConnectionWarning(ftm::ConnectionMode mode) {
  Serial.print(F("PERINGATAN: kiriman ini memakai "));
  Serial.print(ftm::connectionModeName(mode));
  Serial.println(F(". Hanya untuk uji lab, jangan dipakai di alat lapangan."));
}

// Mencari alamat IP server dengan batas waktu sendiri. Untuk https, semua
// alamatnya disimpan dan alat memilih satu (server_addresses.h).
bool resolveServerHost(ftm::ConnectionMode mode) {
  if (mode != ftm::CONNECTION_HTTP_LAB) {
    return httpsConnection.resolve(activeSettings.apiUrl, NETWORK_LIMITS.dnsTimeoutMs);
  }
  char host[ftm::URL_HOST_MAX_LENGTH];
  uint16_t port = 0;
  if (!ftm::parseUrlHostPort(activeSettings.apiUrl, host, sizeof(host), port)) return false;
  IPAddress address;
  if (WiFi.hostByName(host, address, NETWORK_LIMITS.dnsTimeoutMs) == 1) return true;
  Serial.println(F("Nama server tidak ditemukan (DNS)."));
  return false;
}

// SATU percobaan kirim, tanpa mengulang sendiri. Percobaan ulang diatur
// network_schedule.h pada siklus ukur berikutnya.
bool sendReportOnce(ftm::ConnectionMode mode, uint32_t epochNow) {
  if (!resolveServerHost(mode)) return false;

  String payload = ftm::buildContractV1Payload(collectPayloadInputs());

  if (mode == ftm::CONNECTION_HTTPS_VERIFIED) return postHttps(payload, true, epochNow);

  printLabConnectionWarning(mode);
  if (mode == ftm::CONNECTION_HTTPS_INSECURE_LAB) return postHttps(payload, false, epochNow);

  WiFiClient client;
  int code = 0;
  return postTelemetryWithClient(client, payload, code);
}

void printNetworkDuration(unsigned long startMs) {
  Serial.print(F("Operasi jaringan selesai dalam "));
  Serial.print(millis() - startMs);
  Serial.println(F(" ms"));
}

// Memakai jaringan paling banyak sekali untuk alasan kirim di siklus ini.
// networkAllowed = giliran percobaan ulang sudah tiba (network_schedule.h).
bool reportOnce(bool networkAllowed) {
  // Pengaman terakhir: tanpa jarak valid, tidak ada kiriman.
  if (!hasValidLevel || !lastEcho.valid || !isfinite(lastLevel.distanceCm)) {
    Serial.println(F("Kirim dibatalkan: belum ada pengukuran valid."));
    return false;
  }

  ftm::ConnectionMode mode =
    ftm::connectionModeFor(activeSettings.apiUrl, SOLARTANK_TLS_INSECURE_LAB);
  bool wifiConnected = WiFi.status() == WL_CONNECTED;
  // Jam diperiksa setelah Wi-Fi tersambung, karena NTP butuh jaringan.
  uint32_t epochNow = (uint32_t)time(nullptr);
  ftm::SendGate gate = ftm::checkBeforeSend(mode, epochNow, SOLARTANK_CLOCK_MIN_EPOCH,
                                            httpsConnection.trustAnchorsReady());
  bool https = mode == ftm::CONNECTION_HTTPS_VERIFIED || mode == ftm::CONNECTION_HTTPS_INSECURE_LAB;
  bool probeNeeded = https && httpsConnection.needsProbe(activeSettings.apiUrl);
  uint8_t maxSpacing = ftm::maxRetrySpacingCycles(activeSettings.heartbeatIntervalMs,
                                                  activeSettings.sampleIntervalMs);
  // Operasi hanya dimulai bila, walau berjalan sampai batasnya, pengukuran
  // berikutnya tidak lebih terlambat dari angka terburuk yang dicetak SHOW.
  uint32_t allowedDelayMs = ftm::worstMeasurementDelayMs(
    ftm::worstOperationMs(NETWORK_LIMITS), activeSettings.sampleIntervalMs, measurementWorstMs());
  uint32_t operationWorstMs = probeNeeded ? ftm::probeWorstCaseMs(NETWORK_LIMITS)
                                          : ftm::sendWorstCaseMs(NETWORK_LIMITS);
  bool timeFits = ftm::operationFits((uint32_t)millis(), sampleSchedule.nextDueMs,
                                     operationWorstMs, allowedDelayMs);

  switch (ftm::planNetworkStep(wifiConnected, gate, networkAllowed, probeNeeded, timeFits)) {
    case ftm::NET_WAIT_WIFI:
      Serial.println(F("Kirim dilewati: WiFi belum tersambung (sambung ulang berjalan sendiri)."));
      return false;
    case ftm::NET_HELD:
      Serial.print(F("Kirim ditahan: "));
      Serial.println(ftm::sendGateMessage(gate));
      return false;
    case ftm::NET_WAIT_RETRY:
      Serial.print(F("Kirim ditunda: menunggu giliran percobaan ulang ("));
      Serial.print((unsigned)retryState.cyclesToWait);
      Serial.println(F(" pengukuran lagi)."));
      return false;
    case ftm::NET_WAIT_TIME:
      Serial.println(F("Kirim ditunda: pengukuran ini terlambat, jaringan dipakai lagi di pengukuran berikutnya."));
      return false;
    case ftm::NET_PROBE_FIRST: {
      unsigned long startMs = millis();
      bool dnsOk = httpsConnection.probe(activeSettings.apiUrl, NETWORK_LIMITS.dnsTimeoutMs);
      if (!dnsOk) ftm::recordSendAttempt(retryState, false, maxSpacing);
      printNetworkDuration(startMs);
      Serial.println(F("Bacaan dikirim pada pengukuran berikutnya."));
      return false;
    }
    case ftm::NET_SEND:
    default: {
      unsigned long startMs = millis();
      bool ok = sendReportOnce(mode, epochNow);
      ftm::recordSendAttempt(retryState, ok, maxSpacing);
      printNetworkDuration(startMs);
      return ok;
    }
  }
}

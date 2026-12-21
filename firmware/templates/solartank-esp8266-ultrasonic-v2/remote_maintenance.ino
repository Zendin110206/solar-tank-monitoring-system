/*
  Bagian pemeliharaan jarak jauh firmware v2: check-in, setelan dari server,
  dan pembaruan program lewat internet.

  Tab ketiga sketsa yang sama (Arduino menggabungkan semua berkas .ino), jadi
  memakai variabel global dari solar_tank_firmware.ino dan network_report.ino.
  Semua keputusan ada di remote_maintenance.h dan diuji di komputer; berkas ini
  hanya menjalankannya.

  Aturan jaringan sama dengan kiriman bacaan (network_schedule.h): satu siklus
  ukur memakai jaringan paling banyak satu kali, dan pemeliharaan hanya memakai
  siklus yang TIDAK mengirim bacaan. Setiap check-in atau potongan unduhan
  adalah satu operasi dengan batas waktu yang sama dengan satu kiriman.
*/

#include <bearssl/bearssl_hash.h>

const char CHECK_IN_PATH[] = "/api/device-maintenance/check-in";
const char FIRMWARE_PATH[] = "/api/device-maintenance/firmware";
const char UPDATE_NOTE_PATH[] = "/ftm-update.txt";
const size_t CHECK_IN_REPLY_MAX_BYTES = 2048;
// Waktu tulis flash dan hitung SHA-256 satu potongan, disisihkan dari batas
// membaca isi supaya satu potongan tetap muat dalam batas satu kiriman.
const uint32_t CHUNK_FLASH_ALLOWANCE_MS = 500;
// Buffer Updater satu sektor flash (4 KB) dipesan saat pembaruan dimulai.
const uint32_t UPDATER_BUFFER_BYTES = 4096;

ftm::CheckInSchedule checkInSchedule;
ftm::DownloadSession download;
ftm::UpdateNote updateNote;  // hasil pembaruan yang belum dilaporkan
char rejectedConfigId[ftm::MAINT_ID_MAX] = "";
const char *rejectedConfigReason = "";
uint8_t *chunkBuffer = nullptr;
br_sha256_context downloadHash;
ftm::StampMatcher downloadStamp;
char downloadSha256[ftm::MAINT_SHA256_HEX + 1] = "";

bool remoteOtaReady() { return SOLARTANK_REMOTE_OTA_ENABLED == 1 && updateSigningReady; }

/* ===================== Catatan pembaruan (LittleFS) ===================== */
void loadUpdateNote() {
  memset(&updateNote, 0, sizeof(updateNote));
  if (!storageReady || !LittleFS.exists(UPDATE_NOTE_PATH)) return;
  File file = LittleFS.open(UPDATE_NOTE_PATH, "r");
  if (!file) return;
  char text[128];
  size_t length = file.readBytes(text, sizeof(text) - 1);
  file.close();
  text[length] = '\0';
  updateNote = ftm::parseUpdateNote(text);
  // Unduhan yang terputus karena restart atau listrik padam: program lama tetap
  // jalan (program baru hanya dipasang setelah Update.end() sukses).
  if (updateNote.state == ftm::NOTE_DOWNLOADING) {
    updateNote.state = ftm::NOTE_FAILED;
    strcpy(updateNote.reason, "restart");
    Serial.println(F("Pembaruan program sebelumnya terputus. Program lama tetap dipakai."));
  }
}

bool saveUpdateNote(const ftm::UpdateNote &note) {
  if (!storageReady) return false;
  char text[128];
  if (!ftm::formatUpdateNote(note, text, sizeof(text))) return false;
  File file = LittleFS.open(UPDATE_NOTE_PATH, "w");
  if (!file) return false;
  size_t written = file.print(text);
  file.close();
  return written == strlen(text);
}

void clearUpdateNote() {
  memset(&updateNote, 0, sizeof(updateNote));
  if (storageReady && LittleFS.exists(UPDATE_NOTE_PATH)) LittleFS.remove(UPDATE_NOTE_PATH);
}

void recordUpdateFailure(const char *updateId, const char *reason) {
  ftm::UpdateNote note;
  memset(&note, 0, sizeof(note));
  note.state = ftm::NOTE_FAILED;
  strncpy(note.updateId, updateId, sizeof(note.updateId) - 1);
  strncpy(note.reason, reason, sizeof(note.reason) - 1);
  updateNote = note;
  saveUpdateNote(note);
  ftm::requestCheckInSoon(checkInSchedule, millis());
  Serial.print(F("Pembaruan program tidak dipasang: "));
  Serial.println(reason);
}

/* ===================== Koneksi ===================== */
// Satu permintaan HTTP(S) ke server dengan klien yang sudah disiapkan.
// Hasilnya kode HTTP (<= 0 = gagal sebelum ada jawaban).
template <typename ClientType>
int maintenanceRequest(ClientType &client, const char *url, const char *body, HTTPClient &http) {
  http.setTimeout((uint16_t)SOLARTANK_HTTP_STEP_TIMEOUT_MS);
  http.setReuse(false);
  if (!http.begin(client, url)) return -1;
  http.addHeader("X-Device-Id", deviceIdActive);
  http.addHeader("X-Api-Key", apiKey);
  if (body == nullptr) return http.GET();
  http.addHeader("Content-Type", "text/plain");
  return http.POST((uint8_t *)body, strlen(body));
}

/* ===================== Check-in ===================== */
void buildCheckInReport(char *out, size_t outSize) {
  const char *installedId = updateNote.state == ftm::NOTE_INSTALLED ? updateNote.updateId : "";
  const char *failedId = updateNote.state == ftm::NOTE_FAILED ? updateNote.updateId : "";
  ftm::CheckInReportInputs in = {SOLARTANK_FIRMWARE_RELEASE,
                                 SOLARTANK_HARDWARE_PROFILE_CODE,
                                 remoteOtaReady(),
                                 activeSettings.sampleIntervalMs / 1000UL,
                                 activeSettings.heartbeatIntervalMs / 1000UL,
                                 activeSettings.changePercentTenths,
                                 activeSettings.changeThresholdLiter,
                                 activeSettings.appliedConfigId,
                                 rejectedConfigId,
                                 rejectedConfigReason,
                                 installedId,
                                 failedId,
                                 updateNote.reason};
  if (!ftm::formatCheckInReport(in, out, outSize)) out[0] = '\0';
}

// Setelan dari server: periksa, SIMPAN, baru pakai. Gagal simpan = tolak.
void applyConfigFromReply(const ftm::CheckInReply &reply) {
  ftm::DeviceSettings next;
  ftm::RemoteConfigPlan plan = ftm::planRemoteConfig(activeSettings, reply, next);
  if (plan == ftm::REMOTE_CONFIG_NONE) return;

  if (plan == ftm::REMOTE_CONFIG_APPLY && saveSettingsValue(next)) {
    bool sampleChanged = next.sampleIntervalMs != activeSettings.sampleIntervalMs;
    activeSettings = next;
    applySettingsToPolicy();
    if (sampleChanged) ftm::resetSampleSchedule(sampleSchedule);
    rejectedConfigId[0] = '\0';
    Serial.println(F("Setelan dari server dipasang dan disimpan. Dilaporkan di check-in berikutnya."));
  } else {
    strncpy(rejectedConfigId, reply.configId, sizeof(rejectedConfigId) - 1);
    rejectedConfigReason = plan == ftm::REMOTE_CONFIG_APPLY ? "storage" : "invalid";
    Serial.print(F("Setelan dari server ditolak ("));
    Serial.print(rejectedConfigReason);
    Serial.println(F("). Setelan lama tetap dipakai."));
  }
  ftm::requestCheckInSoon(checkInSchedule, millis());
}

void handleCheckInReply(const char *text) {
  ftm::CheckInReply reply;
  if (!ftm::parseCheckInReply(text, reply)) {
    Serial.println(F("Jawaban check-in tidak bisa dibaca. Dicoba lagi nanti."));
    ftm::recordCheckIn(checkInSchedule, millis(), false);
    return;
  }
  ftm::recordCheckIn(checkInSchedule, millis(), true);
  // Hasil yang sudah dilaporkan sudah tersimpan di server (satu transaksi
  // dengan jawaban ini), jadi catatannya boleh dihapus.
  if (updateNote.state != ftm::NOTE_NONE) clearUpdateNote();
  rejectedConfigId[0] = '\0';
  ftm::applyServerCheckInInterval(checkInSchedule, reply.checkInSec);
  Serial.println(F("Check-in OK."));

  applyConfigFromReply(reply);
  if (reply.hasUpdate && !download.active) startDownload(reply);
}

bool checkInOnce(ftm::ConnectionMode mode, uint32_t epochNow) {
  char url[ftm::API_URL_MAX_LENGTH + 32];
  if (!ftm::buildMaintenanceUrl(activeSettings.apiUrl, CHECK_IN_PATH, url, sizeof(url))) return false;
  if (!resolveServerHost()) return false;
  char report[512];
  buildCheckInReport(report, sizeof(report));
  if (report[0] == '\0') return false;

  HTTPClient http;
  int code = -1;
  String body;
  if (mode == ftm::CONNECTION_HTTP_LAB) {
    printLabConnectionWarning(mode);
    WiFiClient client;
    code = maintenanceRequest(client, url, report, http);
    if (code == 200 && http.getSize() <= (int)CHECK_IN_REPLY_MAX_BYTES) body = http.getString();
    http.end();
  } else {
    if (mode == ftm::CONNECTION_HTTPS_INSECURE_LAB) printLabConnectionWarning(mode);
    BearSSL::WiFiClientSecure client;
    if (!httpsConnection.prepare(client, url, mode == ftm::CONNECTION_HTTPS_VERIFIED, epochNow,
                                 SOLARTANK_HTTP_STEP_TIMEOUT_MS)) {
      return false;
    }
    code = maintenanceRequest(client, url, report, http);
    if (code == 200 && http.getSize() <= (int)CHECK_IN_REPLY_MAX_BYTES) body = http.getString();
    http.end();
    httpsConnection.finish(code == 200);
  }

  Serial.print(F("Check-in -> "));
  Serial.println(code);
  if (code != 200 || body.length() == 0 || body.length() > CHECK_IN_REPLY_MAX_BYTES) {
    ftm::recordCheckIn(checkInSchedule, millis(), false);
    return false;
  }
  handleCheckInReply(body.c_str());
  return true;
}

/* ===================== Pembaruan program ===================== */
void freeChunkBuffer() {
  if (chunkBuffer != nullptr) {
    free(chunkBuffer);
    chunkBuffer = nullptr;
  }
}

// Batal aman: Update.end() tanpa semua byte hanya mengosongkan Updater; program
// lama tetap dipakai.
void abortDownload(const char *reason) {
  if (Update.isRunning()) Update.end(false);
  freeChunkBuffer();
  download.active = false;
  recordUpdateFailure(download.updateId, reason);
}

void startDownload(const ftm::CheckInReply &offer) {
  ftm::ConnectionMode mode = ftm::connectionModeFor(activeSettings.apiUrl, SOLARTANK_TLS_INSECURE_LAB);
  bool smallRecords = !httpsConnection.needsProbe(activeSettings.apiUrl);
  ftm::TlsBufferPlan plan = ftm::planTlsBuffers(smallRecords, SOLARTANK_TLS_FULL_RECEIVE_BUFFER);
  uint32_t chunk = offer.updateChunk < (uint32_t)SOLARTANK_UPDATE_CHUNK_BYTES ? offer.updateChunk
                                                                             : SOLARTANK_UPDATE_CHUNK_BYTES;
  uint32_t tlsNeed = mode == ftm::CONNECTION_HTTP_LAB ? 0 : ftm::tlsHeapNeeded(plan);
  ftm::UpdateEnvironment env = {remoteOtaReady(),
                                deviceIdActive.c_str(),
                                SOLARTANK_HARDWARE_PROFILE_CODE,
                                (uint32_t)ESP.getFreeSketchSpace(),
                                (uint32_t)ESP.getFreeHeap(),
                                (uint32_t)ESP.getMaxFreeBlockSize(),
                                tlsNeed + chunk + UPDATER_BUFFER_BYTES + SOLARTANK_TLS_HEAP_RESERVE_BYTES,
                                chunk,
                                retryState.consecutiveFailures};
  ftm::UpdateRefusal refusal = ftm::decideUpdateStart(offer, env);
  if (refusal == ftm::UPDATE_REFUSE_NETWORK) {
    Serial.println(F("Pembaruan program ditunda: kiriman terakhir gagal."));
    return;
  }
  if (refusal != ftm::UPDATE_START_OK) {
    recordUpdateFailure(offer.updateId, ftm::updateRefusalCode(refusal));
    return;
  }

  char stamp[ftm::STAMP_MAX_LENGTH + 1];
  if (!ftm::buildTargetStamp(deviceIdActive.c_str(), SOLARTANK_HARDWARE_PROFILE_CODE, offer.updateRelease, stamp,
                             sizeof(stamp)) ||
      !ftm::startStampMatcher(downloadStamp, stamp)) {
    recordUpdateFailure(offer.updateId, "target");
    return;
  }
  chunkBuffer = (uint8_t *)malloc(chunk);
  if (chunkBuffer == nullptr) {
    recordUpdateFailure(offer.updateId, "heap");
    return;
  }
  if (!Update.begin(offer.updateSize)) {
    freeChunkBuffer();
    recordUpdateFailure(offer.updateId, "begin");
    return;
  }

  ftm::startDownloadSession(download, offer, chunk);
  strcpy(downloadSha256, offer.updateSha256);
  br_sha256_init(&downloadHash);
  ftm::UpdateNote note;
  memset(&note, 0, sizeof(note));
  note.state = ftm::NOTE_DOWNLOADING;
  strcpy(note.updateId, offer.updateId);
  saveUpdateNote(note);  // supaya restart di tengah unduhan tetap dilaporkan
  Serial.print(F("Pembaruan program "));
  Serial.print(offer.updateRelease);
  Serial.print(F(" dimulai: "));
  Serial.print(offer.updateSize);
  Serial.println(F(" B, satu potongan per siklus ukur yang tidak mengirim bacaan."));
}

void finishDownload() {
  uint8_t digest[32];
  br_sha256_out(&downloadHash, digest);
  char hex[ftm::MAINT_SHA256_HEX + 1];
  for (int i = 0; i < 32; i++) snprintf(hex + i * 2, 3, "%02x", digest[i]);
  freeChunkBuffer();

  if (strcmp(hex, downloadSha256) != 0) {
    abortDownload("sha256");
    return;
  }
  if (!downloadStamp.found) {
    abortDownload("target");
    return;
  }
  // Update.end() memeriksa tanda tangan dengan public.key yang dikompilasi.
  if (!Update.end()) {
    download.active = false;
    recordUpdateFailure(download.updateId,
                        Update.getError() == UPDATE_ERROR_SIGN ? "signature" : "end");
    return;
  }

  ftm::UpdateNote note;
  memset(&note, 0, sizeof(note));
  note.state = ftm::NOTE_INSTALLED;
  strcpy(note.updateId, download.updateId);
  saveUpdateNote(note);
  Serial.println(F("Program baru lolos SHA-256, cap target, dan tanda tangan. Alat menyala ulang."));
  delay(200);
  ESP.restart();
}

// Satu potongan: diterima UTUH ke memori dulu, baru dihitung dan ditulis.
template <typename ClientType>
bool fetchChunkWithClient(ClientType &client, const char *url, uint32_t length) {
  HTTPClient http;
  int code = maintenanceRequest(client, url, nullptr, http);
  if (code != 200 || http.getSize() != (int)length) {
    Serial.print(F("Potongan -> "));
    Serial.println(code);
    http.end();
    // 404/409/410: pembaruan dibatalkan atau diganti di server.
    if (code == 404 || code == 409 || code == 410) download.chunkFailures = ftm::UPDATE_MAX_CHUNK_FAILURES;
    return false;
  }
  WiFiClient *stream = http.getStreamPtr();
  uint32_t received = 0;
  unsigned long startMs = millis();
  const uint32_t limitMs = SOLARTANK_HTTP_STEP_TIMEOUT_MS - CHUNK_FLASH_ALLOWANCE_MS;
  while (received < length && millis() - startMs < limitMs) {
    size_t available = stream->available();
    if (available == 0) {
      if (!stream->connected()) break;
      delay(1);
      continue;
    }
    size_t want = length - received;
    if (available < want) want = available;
    received += stream->readBytes(chunkBuffer + received, want);
  }
  http.end();
  return received == length;
}

bool downloadChunkOnce(ftm::ConnectionMode mode, uint32_t epochNow) {
  char base[ftm::API_URL_MAX_LENGTH + 32];
  if (!ftm::buildMaintenanceUrl(activeSettings.apiUrl, FIRMWARE_PATH, base, sizeof(base))) return false;
  uint32_t length = ftm::nextChunkLength(download);
  char url[ftm::API_URL_MAX_LENGTH + 160];
  snprintf(url, sizeof(url), "%s?update=%s&offset=%lu&length=%lu", base, download.updateId,
           (unsigned long)download.offset, (unsigned long)length);
  if (!resolveServerHost()) return false;

  bool ok = false;
  if (mode == ftm::CONNECTION_HTTP_LAB) {
    printLabConnectionWarning(mode);
    WiFiClient client;
    ok = fetchChunkWithClient(client, url, length);
  } else {
    if (mode == ftm::CONNECTION_HTTPS_INSECURE_LAB) printLabConnectionWarning(mode);
    BearSSL::WiFiClientSecure client;
    if (!httpsConnection.prepare(client, url, mode == ftm::CONNECTION_HTTPS_VERIFIED, epochNow,
                                 SOLARTANK_HTTP_STEP_TIMEOUT_MS)) {
      return false;
    }
    ok = fetchChunkWithClient(client, url, length);
    httpsConnection.finish(ok);
  }
  if (!ok) return false;

  br_sha256_update(&downloadHash, chunkBuffer, length);
  ftm::feedStampMatcher(downloadStamp, chunkBuffer, length);
  if (Update.write(chunkBuffer, length) != length) {
    abortDownload("write");
    return true;  // jaringan sendiri berhasil
  }
  ftm::recordChunkOk(download, length);
  Serial.print(F("Potongan OK: "));
  Serial.print(download.offset);
  Serial.print(F("/"));
  Serial.println(download.size);
  if (ftm::downloadComplete(download)) finishDownload();
  return true;
}

/* ===================== Satu langkah pemeliharaan per siklus ===================== */
// Dipanggil dari runMeasurementCycle() hanya pada siklus yang tidak mengirim
// bacaan. Paling banyak satu operasi jaringan, dengan syarat yang sama dengan
// kiriman bacaan: Wi-Fi tersambung, jam dan sertifikat siap, ukuran rekaman
// TLS sudah diketahui, dan operasinya muat sebelum pengukuran berikutnya.
void maintenanceOnce(unsigned long nowMs) {
  if (!download.active && !ftm::checkInDue(checkInSchedule, nowMs)) return;
  if (WiFi.status() != WL_CONNECTED) return;

  ftm::ConnectionMode mode = ftm::connectionModeFor(activeSettings.apiUrl, SOLARTANK_TLS_INSECURE_LAB);
  uint32_t epochNow = (uint32_t)time(nullptr);
  if (ftm::checkBeforeSend(mode, epochNow, SOLARTANK_CLOCK_MIN_EPOCH, httpsConnection.trustAnchorsReady()) !=
      ftm::SEND_ALLOWED) {
    return;
  }
  bool https = mode == ftm::CONNECTION_HTTPS_VERIFIED || mode == ftm::CONNECTION_HTTPS_INSECURE_LAB;
  if (https && httpsConnection.needsProbe(activeSettings.apiUrl)) return;  // kiriman bacaan yang bertanya
  uint32_t allowedDelayMs = ftm::worstMeasurementDelayMs(
    ftm::worstOperationMs(NETWORK_LIMITS), activeSettings.sampleIntervalMs, measurementWorstMs());
  if (!ftm::operationFits((uint32_t)millis(), sampleSchedule.nextDueMs, ftm::sendWorstCaseMs(NETWORK_LIMITS),
                          allowedDelayMs)) {
    return;
  }

  unsigned long startMs = millis();
  if (download.active) {
    if (!downloadChunkOnce(mode, epochNow) && download.active && ftm::recordChunkFailure(download)) {
      abortDownload("download");
    }
  } else {
    checkInOnce(mode, epochNow);
  }
  printNetworkDuration(startMs);
}

void beginRemoteMaintenance() {
  memset(&download, 0, sizeof(download));
  ftm::resetCheckInSchedule(checkInSchedule, millis(), SOLARTANK_CHECKIN_INTERVAL_MS);
  loadUpdateNote();
}

void printRemoteMaintenance() {
  Serial.print(F("  Versi program: "));
  Serial.println(SOLARTANK_FIRMWARE_RELEASE);
  Serial.print(F("  Cap target: "));
  Serial.println(FPSTR(FTM_TARGET_STAMP));
  Serial.print(F("  Check-in tiap: "));
  Serial.print(checkInSchedule.intervalMs / 60000UL);
  Serial.println(F(" menit"));
  Serial.print(F("  Pembaruan program jarak jauh: "));
  Serial.println(remoteOtaReady() ? "AKTIF (hanya program bertanda tangan)"
                                  : "MATI (tanpa public.key atau dimatikan)");
  Serial.print(F("  Setelan jarak jauh terakhir: "));
  Serial.println(activeSettings.appliedConfigId[0] ? activeSettings.appliedConfigId : "(belum ada)");
}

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
// Jawaban check-in terbesar: setelan + tawaran pembaruan, sekitar 450 B.
const size_t CHECK_IN_REPLY_MAX_BYTES = 1024;
// Waktu tulis flash dan hitung SHA-256 satu potongan, disisihkan dari batas
// membaca isi supaya satu potongan tetap muat dalam batas satu kiriman.
const uint32_t CHUNK_FLASH_ALLOWANCE_MS = 500;
const uint32_t FINAL_CHECK_ALLOWANCE_MS = 1500;
// Batas membaca satu potongan paling sedikit ini, berapa pun batas langkah HTTP.
const uint32_t CHUNK_MIN_READ_MS = 500;
static_assert(SOLARTANK_HTTP_STEP_TIMEOUT_MS >= CHUNK_FLASH_ALLOWANCE_MS + FINAL_CHECK_ALLOWANCE_MS + CHUNK_MIN_READ_MS,
              "Pemeliharaan jarak jauh butuh SOLARTANK_HTTP_STEP_TIMEOUT_MS minimal 2500.");
ftm::CheckInSchedule checkInSchedule;
ftm::DownloadSession download;
ftm::UpdateNote updateNote;  // hasil pembaruan yang belum dilaporkan
char rejectedConfigId[ftm::MAINT_ID_MAX] = "";
const char *rejectedConfigReason = "";
uint8_t *chunkBuffer = nullptr;  // hanya dipesan selama satu permintaan potongan
br_sha256_context downloadHash;
ftm::StampMatcher downloadStamp;
ftm::FlashLayoutMatcher downloadLayout;
char downloadSha256[ftm::MAINT_SHA256_HEX + 1] = "";

bool remoteOtaReady() { return SOLARTANK_REMOTE_OTA_ENABLED == 1 && updateSigningReady; }

/* ===================== Catatan pembaruan (LittleFS) ===================== */
void loadUpdateNote() {
  memset(&updateNote, 0, sizeof(updateNote));
  char text[160];
  int length = readSmallFile(UPDATE_NOTE_PATH, text, sizeof(text));
  if (length < 0) return;
  if (length < (int)sizeof(text)) updateNote = ftm::parseUpdateNoteFile(text);
  if (updateNote.state == ftm::NOTE_NONE) {
    Serial.println(F("Catatan pembaruan rusak atau kosong: diabaikan."));
    return;
  }
  // Unduhan yang terputus karena restart atau listrik padam: program lama tetap
  // jalan (program baru hanya dipasang setelah Update.end() sukses).
  if (updateNote.state == ftm::NOTE_DOWNLOADING) {
    updateNote.state = ftm::NOTE_FAILED;
    strcpy(updateNote.reason, "restart");
    Serial.println(F("Pembaruan program sebelumnya terputus. Program lama tetap dipakai."));
  }
}

bool saveUpdateNote(const ftm::UpdateNote &note) {
  char text[160];
  return ftm::formatUpdateNoteFile(note, text, sizeof(text)) && writeFileAtomic(UPDATE_NOTE_PATH, text);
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
// Penampung jawaban dengan batas ukuran DAN batas waktu. Dipakai dengan
// HTTPClient::writeToPrint(), yang juga membaca jawaban "chunked" (server
// Next.js tidak selalu mengirim Content-Length). Begitu penuh atau lewat
// waktu, write() mengembalikan 0 sehingga pembacaan berhenti dengan galat:
// jawaban tidak pernah dibaca tanpa batas.
class BoundedSink : public Print {
 public:
  BoundedSink(uint8_t *buffer, size_t capacity, uint32_t limitMs)
      : buffer_(buffer), capacity_(capacity), limitMs_(limitMs), startMs_(millis()) {}
  size_t write(uint8_t c) override {
    if (length_ >= capacity_ || millis() - startMs_ >= limitMs_) return 0;
    buffer_[length_++] = c;
    return 1;
  }
  size_t write(const uint8_t *data, size_t size) override {
    size_t n = 0;
    while (n < size && write(data[n]) == 1) n++;
    return n;
  }
  int availableForWrite() override { return (int)(capacity_ - length_); }
  bool outputCanTimeout() override { return length_ < capacity_; }
  size_t length() const { return length_; }

 private:
  uint8_t *buffer_;
  size_t capacity_;
  uint32_t limitMs_;
  uint32_t startMs_;
  size_t length_ = 0;
};

// Membaca isi jawaban ke buffer. Hasil: jumlah byte, atau -1 bila gagal,
// terlalu besar, atau lewat waktu.
int readBody(HTTPClient &http, uint8_t *buffer, size_t capacity, uint32_t limitMs) {
  BoundedSink sink(buffer, capacity, limitMs);
  int written = http.writeToPrint(&sink);
  if (written < 0 || (size_t)written != sink.length()) return -1;
  return written;
}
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
// Yang disimpan = nilai tersimpan + tiga setelan baru; yang dipakai = nilai
// berjalan + tiga setelan baru (alamat server dan lainnya tidak disentuh).
void applyConfigFromReply(const ftm::CheckInReply &reply) {
  ftm::DeviceSettings next;
  ftm::RemoteConfigPlan plan = ftm::planRemoteConfig(savedSettings, reply, next);
  if (plan == ftm::REMOTE_CONFIG_NONE) return;  // tidak ada, atau sudah tersimpan

  if (plan == ftm::REMOTE_CONFIG_APPLY && saveSettingsValue(next)) {
    savedSettings = next;
    bool sampleChanged = next.sampleIntervalMs != activeSettings.sampleIntervalMs;
    activeSettings.sampleIntervalMs = next.sampleIntervalMs;
    activeSettings.heartbeatIntervalMs = next.heartbeatIntervalMs;
    activeSettings.changePercentTenths = next.changePercentTenths;
    activeSettings.changeThresholdLiter = next.changeThresholdLiter;
    strcpy(activeSettings.appliedConfigId, next.appliedConfigId);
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
  static ftm::CheckInReply reply;  // statis: tumpukan ESP8266 hanya 4 KB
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

bool checkInFailed() {
  ftm::recordCheckIn(checkInSchedule, millis(), false);  // jeda 5, 10, 20, 40, 60 menit
  return false;
}

bool checkInOnce(ftm::ConnectionMode mode, uint32_t epochNow) {
  char url[ftm::API_URL_MAX_LENGTH + 32];
  if (!ftm::buildMaintenanceUrl(activeSettings.apiUrl, CHECK_IN_PATH, url, sizeof(url))) return checkInFailed();
  if (!resolveServerHost(mode)) return checkInFailed();
  char report[512];
  buildCheckInReport(report, sizeof(report));
  if (report[0] == '\0') return checkInFailed();

  // Buffer jawaban hanya dipesan selama check-in ini (bukan memori tetap).
  uint8_t *body = (uint8_t *)malloc(CHECK_IN_REPLY_MAX_BYTES + 1);
  if (body == nullptr) return checkInFailed();
  HTTPClient http;
  int code = -1;
  int bodyLength = -1;
  if (mode == ftm::CONNECTION_HTTP_LAB) {
    printLabConnectionWarning(mode);
    WiFiClient client;
    code = maintenanceRequest(client, url, report, http);
    if (code == 200) bodyLength = readBody(http, body, CHECK_IN_REPLY_MAX_BYTES, SOLARTANK_HTTP_STEP_TIMEOUT_MS);
    http.end();
  } else {
    if (mode == ftm::CONNECTION_HTTPS_INSECURE_LAB) printLabConnectionWarning(mode);
    ftm::ServerTlsClient client;
    if (!httpsConnection.prepare(client, url, mode == ftm::CONNECTION_HTTPS_VERIFIED, epochNow,
                                 SOLARTANK_HTTP_STEP_TIMEOUT_MS)) {
      free(body);
      return checkInFailed();
    }
    code = maintenanceRequest(client, url, report, http);
    // Jawaban paling besar 1 KB dan harus selesai dalam satu batas langkah.
    if (code == 200) bodyLength = readBody(http, body, CHECK_IN_REPLY_MAX_BYTES, SOLARTANK_HTTP_STEP_TIMEOUT_MS);
    const bool cutOff = code <= 0 || (code == 200 && bodyLength < 0);
    if (cutOff) noteTransportFailure(client);
    http.end();
    // Hanya galat sambungan yang dihitung sebagai kegagalan alamat server.
    httpsConnection.finish(!cutOff);
  }

  Serial.print(F("Check-in -> "));
  Serial.println(code);
  if (code != 200 || bodyLength <= 0) {
    free(body);
    ftm::recordCheckIn(checkInSchedule, millis(), false);
    return false;
  }
  body[bodyLength] = '\0';
  handleCheckInReply((const char *)body);
  free(body);
  return true;
}

/* ===================== Pembaruan program ===================== */
void freeChunkBuffer() {
  if (chunkBuffer != nullptr) {
    free(chunkBuffer);
    chunkBuffer = nullptr;
  }
}

// Batal aman: Update.end(false) pada Updater yang BELUM menerima semua byte
// hanya mengosongkannya; program lama tetap dipakai. Pemeriksaan akhir dibuat
// sebelum byte terakhir ditulis (isFinalChunk), jadi Updater yang sudah
// lengkap tidak pernah sampai ke sini. Bila tetap terjadi, end() TIDAK
// dipanggil (end() akan memasangnya) dan alat menyala ulang: tanpa end(),
// perintah pasang tidak pernah ditulis dan program lama yang menyala.
void abortDownload(const char *reason) {
  bool complete = Update.isRunning() && Update.isFinished();
  if (Update.isRunning() && !complete) Update.end(false);
  freeChunkBuffer();
  download.active = false;
  recordUpdateFailure(download.updateId, reason);
  if (complete) {
    Serial.println(F("Program lengkap ditolak sebelum dipasang. Alat menyala ulang dengan program lama."));
    delay(200);
    ESP.restart();
  }
}

// Kiriman bacaan tidak muat di memori selama unduhan: batalkan unduhannya dan
// laporkan ke server (alasan "heap"). true = ada unduhan yang dibatalkan.
bool releaseDownloadMemory() {
  if (!download.active) return false;
  Serial.println(F("Bacaan didahulukan: unduhan program dibatalkan karena memori tidak cukup untuk keduanya."));
  abortDownload("heap");
  return true;
}

void startDownload(const ftm::CheckInReply &offer) {
  ftm::ConnectionMode mode = ftm::connectionModeFor(activeSettings.apiUrl, SOLARTANK_TLS_INSECURE_LAB);
  const bool usesTls = mode != ftm::CONNECTION_HTTP_LAB;
  ftm::TlsBufferPlan plan = httpsConnection.bufferPlan(activeSettings.apiUrl);
  uint32_t chunk = offer.updateChunk < (uint32_t)SOLARTANK_UPDATE_CHUNK_BYTES ? offer.updateChunk
                                                                             : SOLARTANK_UPDATE_CHUNK_BYTES;
  ftm::UpdateMemoryNeed need = ftm::updateMemoryNeed(usesTls, plan, chunk, SOLARTANK_TLS_HEAP_RESERVE_BYTES);
  ftm::UpdateEnvironment env = {remoteOtaReady(),
                                deviceIdActive.c_str(),
                                SOLARTANK_HARDWARE_PROFILE_CODE,
                                runningFlashLayout(),
                                storedIdentityVerified(),
                                (uint32_t)ESP.getFreeSketchSpace(),
                                (uint32_t)ESP.getFreeHeap(),
                                (uint32_t)ESP.getMaxFreeBlockSize(),
                                need.freeHeap,
                                need.largestBlock,
                                retryState.consecutiveFailures};
  ftm::UpdateRefusal refusal = ftm::decideUpdateStart(offer, env);
  if (refusal == ftm::UPDATE_REFUSE_NETWORK) {
    Serial.println(F("Pembaruan program ditunda: kiriman terakhir gagal."));
    return;
  }
  if (refusal == ftm::UPDATE_REFUSE_HEAP) {
    ftm::printHeap("Memori untuk pembaruan program");
    Serial.print(F("  Yang dibutuhkan: bebas "));
    Serial.print(need.freeHeap);
    Serial.print(F(" B, blok terbesar "));
    Serial.print(need.largestBlock);
    Serial.println(F(" B"));
  }
  if (refusal != ftm::UPDATE_START_OK) {
    recordUpdateFailure(offer.updateId, ftm::updateRefusalCode(refusal));
    return;
  }

  char stamp[ftm::STAMP_MAX_LENGTH + 1];
  if (!ftm::buildTargetStamp(deviceIdActive.c_str(), SOLARTANK_HARDWARE_PROFILE_CODE, offer.updateRelease,
                             ftm::STAMP_KIND_UPDATE, stamp,
                             sizeof(stamp)) ||
      !ftm::startStampMatcher(downloadStamp, stamp)) {
    recordUpdateFailure(offer.updateId, "target");
    return;
  }
  char layoutMark[ftm::FLASH_LAYOUT_MARK_BYTES];
  memcpy_P(layoutMark, &FTM_FLASH_LAYOUT_MARK, sizeof(layoutMark));
  ftm::startStreamMatcher(downloadLayout, layoutMark, sizeof(layoutMark));
  if (!Update.begin(offer.updateSize)) {
    recordUpdateFailure(offer.updateId, "begin");
    return;
  }
  // Setelah buffer Updater dipesan, satu potongan dan satu koneksi TLS masih
  // harus muat bersamaan. Bila tidak, batal sekarang.
  uint32_t freeAfterChunk = ESP.getFreeHeap() > chunk ? ESP.getFreeHeap() - chunk : 0;
  if (usesTls && !ftm::enoughHeapForTls(plan, freeAfterChunk, ESP.getMaxFreeBlockSize(),
                                        SOLARTANK_TLS_HEAP_RESERVE_BYTES)) {
    Update.end(false);
    recordUpdateFailure(offer.updateId, "heap");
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

// SHA-256 seluruh program (sampai potongan yang sedang diperiksa), cap target,
// tata letak flash, dan identitas tersimpan. br_sha256_out tidak mengubah
// hitungan berjalan. Identitas dibaca ulang di sini juga, karena unduhan bisa
// berlangsung berjam-jam sejak pemeriksaan pertama.
const char *checkDownloadedImage() {
  uint8_t digest[32];
  br_sha256_out(&downloadHash, digest);
  char hex[ftm::MAINT_SHA256_HEX + 1];
  for (int i = 0; i < 32; i++) snprintf(hex + i * 2, 3, "%02x", digest[i]);
  return ftm::finalCheckFailure(hex, downloadSha256, downloadStamp.found, downloadLayout.found,
                                storedIdentityVerified());
}

// Semua byte sudah ditulis dan sudah lolos semua pemeriksaan di atas.
void finishDownload() {
  freeChunkBuffer();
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
  Serial.println(F("Program baru lolos SHA-256, cap target, tata letak flash, dan tanda tangan. Alat menyala ulang."));
  delay(200);
  ESP.restart();
}

// Satu potongan: diterima UTUH ke memori dulu, baru dihitung dan ditulis.
template <typename ClientType>
bool fetchChunkWithClient(ClientType &client, const char *url, uint32_t length, int &code) {
  HTTPClient http;
  code = maintenanceRequest(client, url, nullptr, http);
  if (code != 200) {
    Serial.print(F("Potongan -> "));
    Serial.println(code);
    if (code <= 0) noteTransportFailure(client);
    http.end();
    // 404/409/410: pembaruan dibatalkan atau diganti di server.
    if (code == 404 || code == 409 || code == 410) download.chunkFailures = ftm::UPDATE_MAX_CHUNK_FAILURES;
    return false;
  }
  // Potongan terakhir juga menyisakan waktu untuk Update.end() (hitung ulang
  // isi flash dan periksa tanda tangan RSA).
  const uint32_t reserveMs =
    CHUNK_FLASH_ALLOWANCE_MS + (ftm::isFinalChunk(download, length) ? FINAL_CHECK_ALLOWANCE_MS : 0);
  const uint32_t limitMs = SOLARTANK_HTTP_STEP_TIMEOUT_MS > reserveMs + CHUNK_MIN_READ_MS
                             ? SOLARTANK_HTTP_STEP_TIMEOUT_MS - reserveMs
                             : CHUNK_MIN_READ_MS;
  // Harus tepat `length` byte: lebih (penampung penuh) atau kurang = gagal.
  int received = readBody(http, chunkBuffer, length, limitMs);
  if (received != (int)length) noteTransportFailure(client);
  http.end();
  return received == (int)length;
}

// Buffer potongan dipesan hanya selama satu permintaan, supaya di antara dua
// potongan memorinya bebas untuk kiriman bacaan.
bool downloadChunkOnce(ftm::ConnectionMode mode, uint32_t epochNow) {
  chunkBuffer = (uint8_t *)malloc(ftm::nextChunkLength(download));
  if (chunkBuffer == nullptr) {
    Serial.println(F("Potongan ditunda: memori tidak cukup untuk menampungnya."));
    return false;
  }
  bool ok = downloadChunkToBuffer(mode, epochNow);
  freeChunkBuffer();
  return ok;
}

bool downloadChunkToBuffer(ftm::ConnectionMode mode, uint32_t epochNow) {
  char base[ftm::API_URL_MAX_LENGTH + 32];
  if (!ftm::buildMaintenanceUrl(activeSettings.apiUrl, FIRMWARE_PATH, base, sizeof(base))) return false;
  uint32_t length = ftm::nextChunkLength(download);
  char url[ftm::API_URL_MAX_LENGTH + 160];
  snprintf(url, sizeof(url), "%s?update=%s&offset=%lu&length=%lu", base, download.updateId,
           (unsigned long)download.offset, (unsigned long)length);
  if (!resolveServerHost(mode)) return false;

  bool ok = false;
  int code = -1;
  if (mode == ftm::CONNECTION_HTTP_LAB) {
    printLabConnectionWarning(mode);
    WiFiClient client;
    ok = fetchChunkWithClient(client, url, length, code);
  } else {
    if (mode == ftm::CONNECTION_HTTPS_INSECURE_LAB) printLabConnectionWarning(mode);
    ftm::ServerTlsClient client;
    if (!httpsConnection.prepare(client, url, mode == ftm::CONNECTION_HTTPS_VERIFIED, epochNow,
                                 SOLARTANK_HTTP_STEP_TIMEOUT_MS)) {
      return false;
    }
    ok = fetchChunkWithClient(client, url, length, code);
    // Potongan yang terputus di tengah juga kegagalan alamat ini. Jawaban galat
    // dari server (404, 409, 429, ...) bukan.
    httpsConnection.finish(ok || (code > 0 && code != 200));
  }
  if (!ok) return false;

  br_sha256_update(&downloadHash, chunkBuffer, length);
  ftm::feedStreamMatcher(downloadStamp, chunkBuffer, length);
  ftm::feedStreamMatcher(downloadLayout, chunkBuffer, length);
  // Byte terakhir hanya ditulis setelah semua pemeriksaan lolos.
  if (ftm::isFinalChunk(download, length)) {
    const char *failure = checkDownloadedImage();
    if (failure != nullptr) {
      abortDownload(failure);
      return true;  // jaringan sendiri berhasil
    }
  }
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
// true bila jaringan siap untuk satu operasi pemeliharaan sekarang.
bool maintenanceNetworkReady(ftm::ConnectionMode mode, uint32_t epochNow) {
  if (WiFi.status() != WL_CONNECTED) return false;
  if (ftm::checkBeforeSend(mode, epochNow, SOLARTANK_CLOCK_MIN_EPOCH, httpsConnection.trustAnchorsReady()) !=
      ftm::SEND_ALLOWED) {
    return false;
  }
  bool https = mode == ftm::CONNECTION_HTTPS_VERIFIED || mode == ftm::CONNECTION_HTTPS_INSECURE_LAB;
  if (https && httpsConnection.needsProbe(activeSettings.apiUrl)) return false;  // kiriman bacaan yang bertanya
  uint32_t allowedDelayMs = ftm::worstMeasurementDelayMs(
    ftm::worstOperationMs(NETWORK_LIMITS), activeSettings.sampleIntervalMs, measurementWorstMs());
  return ftm::operationFits((uint32_t)millis(), sampleSchedule.nextDueMs, ftm::sendWorstCaseMs(NETWORK_LIMITS),
                            allowedDelayMs);
}

// R-01: check-in yang sudah terlambat 10 menit boleh mengambil siklus yang
// alasannya hanya tanda hidup atau mode cepat (remote_maintenance.h). true =
// siklus ini dipakai check-in; kiriman bacaan siklus ini digeser.
bool checkInTakesThisCycle(unsigned long nowMs, ftm::ReportReason reason) {
  if (!ftm::checkInTakesCycle(reason, checkInSchedule, nowMs, download.active)) return false;
  ftm::ConnectionMode mode = ftm::connectionModeFor(activeSettings.apiUrl, SOLARTANK_TLS_INSECURE_LAB);
  return maintenanceNetworkReady(mode, (uint32_t)time(nullptr));
}

void maintenanceOnce(unsigned long nowMs) {
  if (!download.active && !ftm::checkInDue(checkInSchedule, nowMs)) return;
  ftm::ConnectionMode mode = ftm::connectionModeFor(activeSettings.apiUrl, SOLARTANK_TLS_INSECURE_LAB);
  uint32_t epochNow = (uint32_t)time(nullptr);
  if (!maintenanceNetworkReady(mode, epochNow)) return;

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
  char layoutText[ftm::FLASH_LAYOUT_TEXT_MAX];
  ftm::formatFlashLayout(runningFlashLayout(), layoutText, sizeof(layoutText));
  Serial.print(F("  Tata letak flash: "));
  Serial.println(layoutText);
  Serial.print(F("  Check-in tiap: "));
  Serial.print(checkInSchedule.intervalMs / 60000UL);
  Serial.println(F(" menit"));
  Serial.print(F("  Pembaruan program jarak jauh: "));
  Serial.println(remoteOtaReady() ? "AKTIF (hanya program bertanda tangan)"
                                  : "MATI (tanpa public.key atau dimatikan)");
  Serial.print(F("  Setelan jarak jauh terakhir: "));
  Serial.println(activeSettings.appliedConfigId[0] ? activeSettings.appliedConfigId : "(belum ada)");
}

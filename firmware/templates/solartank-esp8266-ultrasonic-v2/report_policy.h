#pragma once

/*
  Aturan kapan alat mengirim bacaan ke server.

  Alat tetap mengukur sesering v1, tetapi hanya mengirim bila ada alasan:

    BOOT       pengukuran valid pertama setelah alat menyala (listrik kembali,
               genset berpindah, atau alat di-restart).
    CHANGE     volume berbeda dari kiriman sukses terakhir sebesar ambang atau
               lebih, dan itu terlihat pada beberapa pengukuran valid berturut-
               turut ke arah yang sama (bawaan 3), supaya riak sensor tidak
               dianggap perubahan.
    FAST       setelah CHANGE terkirim, setiap pengukuran ikut dikirim selama
               beberapa menit (bawaan 5) supaya pengisian atau pengurasan
               tampil sebagai kurva yang halus.
    HEARTBEAT  tidak ada kiriman sukses selama interval tanda hidup (bawaan
               2 menit), jadi server tahu alat masih hidup.

  Aturan pengaman:
  - Pengukuran yang tidak valid TIDAK PERNAH dikirim. Server lama mengartikan
    jarak yang hilang sebagai 0 cm (tangki penuh), jadi lebih baik diam.
  - BOOT atau CHANGE yang belum terkirim (gagal, ditahan, atau menunggu
    giliran percobaan ulang di network_schedule.h) tidak dilupakan. Alasan itu
    dikirim lagi pada pengukuran valid berikutnya, dengan angka terbaru. Tanda
    hidup yang belum terkirim otomatis dicoba lagi karena waktunya belum
    diperbarui.

  Berkas ini tidak memanggil fungsi Arduino, jadi bisa diuji di komputer.
  Waktu memakai millis() dalam milidetik; pengurangan unsigned tetap benar
  saat millis() kembali ke nol (kira-kira tiap 49 hari).
*/

#include <stdint.h>

namespace ftm {

enum ReportReason : uint8_t {
  REPORT_NONE = 0,
  REPORT_BOOT,
  REPORT_CHANGE,
  REPORT_FAST,
  REPORT_HEARTBEAT,
};

inline const char *reportReasonName(ReportReason reason) {
  switch (reason) {
    case REPORT_BOOT: return "BOOT";
    case REPORT_CHANGE: return "CHANGE";
    case REPORT_FAST: return "FAST";
    case REPORT_HEARTBEAT: return "HEARTBEAT";
    default: return "NONE";
  }
}

struct ReportPolicyConfig {
  uint32_t heartbeatIntervalMs;
  uint32_t fastModeDurationMs;
  float changeThresholdLiter;
  uint8_t changeConfirmCount;
};

struct ReportPolicyState {
  bool hasReported;          // sudah ada kiriman sukses sejak alat menyala
  float lastReportedLiter;   // volume pada kiriman sukses terakhir
  uint32_t lastReportMs;     // waktu kiriman sukses terakhir
  uint8_t changeStreak;      // jumlah pengukuran valid berturut-turut di luar ambang
  int8_t changeDirection;    // +1 naik, -1 turun, 0 belum ada
  bool fastMode;
  uint32_t fastModeStartMs;
  bool changePending;        // CHANGE gagal terkirim, coba lagi
};

inline void resetReportPolicy(ReportPolicyState &state) {
  state.hasReported = false;
  state.lastReportedLiter = 0.0f;
  state.lastReportMs = 0;
  state.changeStreak = 0;
  state.changeDirection = 0;
  state.fastMode = false;
  state.fastModeStartMs = 0;
  state.changePending = false;
}

// Menghitung berapa pengukuran berturut-turut yang sudah melewati ambang.
// Pengukuran yang kembali ke dalam ambang mengulang hitungan dari nol, dan
// pengukuran ke arah berlawanan memulai hitungan baru.
inline void updateChangeStreak(ReportPolicyState &state,
                               const ReportPolicyConfig &config, float liter) {
  float delta = liter - state.lastReportedLiter;
  int8_t direction = 0;
  if (delta >= config.changeThresholdLiter) direction = 1;
  if (delta <= -config.changeThresholdLiter) direction = -1;

  if (direction == 0) {
    state.changeStreak = 0;
    state.changeDirection = 0;
  } else if (direction == state.changeDirection) {
    if (state.changeStreak < 255) state.changeStreak++;
  } else {
    state.changeDirection = direction;
    state.changeStreak = 1;
  }
}

// Dipanggil sekali untuk setiap pengukuran. Mengembalikan alasan kirim, atau
// REPORT_NONE bila tidak perlu mengirim. Pengukuran yang tidak valid tidak
// mengubah apa pun dan tidak pernah menghasilkan kiriman.
inline ReportReason decideReport(ReportPolicyState &state,
                                 const ReportPolicyConfig &config,
                                 uint32_t nowMs, bool measurementValid,
                                 float liter) {
  if (!measurementValid) return REPORT_NONE;

  if (state.fastMode &&
      (uint32_t)(nowMs - state.fastModeStartMs) >= config.fastModeDurationMs) {
    state.fastMode = false;
  }

  if (!state.hasReported) return REPORT_BOOT;

  updateChangeStreak(state, config, liter);

  if (state.changePending) return REPORT_CHANGE;
  if (state.changeStreak >= config.changeConfirmCount) return REPORT_CHANGE;
  if (state.fastMode) return REPORT_FAST;
  if ((uint32_t)(nowMs - state.lastReportMs) >= config.heartbeatIntervalMs) {
    return REPORT_HEARTBEAT;
  }
  return REPORT_NONE;
}

// Dipanggil sekali per alasan kirim: sukses, atau belum terkirim di siklus ini.
inline void recordReportResult(ReportPolicyState &state,
                               const ReportPolicyConfig &config,
                               uint32_t nowMs, ReportReason reason,
                               bool success, float liter) {
  (void)config;
  if (reason == REPORT_NONE) return;

  if (!success) {
    // BOOT otomatis dicoba lagi karena hasReported masih false.
    if (reason == REPORT_CHANGE) state.changePending = true;
    return;
  }

  state.hasReported = true;
  state.lastReportedLiter = liter;
  state.lastReportMs = nowMs;
  state.changeStreak = 0;
  state.changeDirection = 0;
  state.changePending = false;

  if (reason == REPORT_CHANGE) {
    state.fastMode = true;
    state.fastModeStartMs = nowMs;
  }
}

}  // namespace ftm

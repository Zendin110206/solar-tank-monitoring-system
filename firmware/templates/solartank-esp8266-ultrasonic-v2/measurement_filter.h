#pragma once

/*
  Penyaring pantulan sensor ultrasonik.

  Satu pengukuran = beberapa pantulan (bawaan 5). Pantulan yang gagal (tidak
  ada gema) atau jaraknya tidak masuk akal dibuang. Pengukuran hanya valid
  bila sisa pantulan yang valid cukup banyak (bawaan minimal 3), lalu nilainya
  diambil dari median. Median dipakai karena satu pantulan nyasar tidak bisa
  menggeser hasilnya, beda dengan rata-rata.

  Berkas ini tidak memanggil fungsi Arduino, jadi bisa diuji di komputer.
*/

#include <stdint.h>

namespace ftm {

const uint8_t MAX_ECHO_SAMPLES = 9;

struct EchoSummary {
  bool valid;                 // true bila pantulan valid >= minimal
  float distanceRawCm;        // median pantulan valid (hanya berarti bila valid)
  uint8_t validSamples;
  uint8_t timeoutSamples;     // tidak ada gema sama sekali
  uint8_t outOfRangeSamples;  // ada gema, tetapi jaraknya di luar batas
};

// Rumus jarak sama dengan v1: waktu bolak-balik dibagi dua, lalu dibagi
// 29,1 mikrodetik per cm (kecepatan suara pada suhu ruang).
inline float echoDurationToCm(unsigned long durationUs) {
  return (durationUs / 2.0f) / 29.1f;
}

// Mengurutkan sedikit angka (paling banyak 9) dengan insertion sort, lalu
// mengambil nilai tengah. Untuk jumlah genap dipakai rata-rata dua nilai tengah.
inline float medianOf(float *values, uint8_t count) {
  for (uint8_t i = 1; i < count; i++) {
    float key = values[i];
    int8_t j = i - 1;
    while (j >= 0 && values[j] > key) {
      values[j + 1] = values[j];
      j--;
    }
    values[j + 1] = key;
  }
  if (count % 2 == 1) return values[count / 2];
  return (values[count / 2 - 1] + values[count / 2]) / 2.0f;
}

// durationsUs berisi hasil pulseIn per pantulan (0 = tidak ada gema).
inline EchoSummary summarizeEchoes(const unsigned long *durationsUs,
                                   uint8_t count, float minRawCm,
                                   float maxRawCm, uint8_t minValidSamples) {
  EchoSummary summary = {false, 0.0f, 0, 0, 0};
  float validCm[MAX_ECHO_SAMPLES];
  if (count > MAX_ECHO_SAMPLES) count = MAX_ECHO_SAMPLES;

  for (uint8_t i = 0; i < count; i++) {
    if (durationsUs[i] == 0) {
      summary.timeoutSamples++;
      continue;
    }
    float cm = echoDurationToCm(durationsUs[i]);
    if (cm < minRawCm || cm > maxRawCm) {
      summary.outOfRangeSamples++;
      continue;
    }
    validCm[summary.validSamples++] = cm;
  }

  if (summary.validSamples < minValidSamples || summary.validSamples == 0) {
    return summary;
  }

  summary.distanceRawCm = medianOf(validCm, summary.validSamples);
  summary.valid = true;
  return summary;
}

}  // namespace ftm

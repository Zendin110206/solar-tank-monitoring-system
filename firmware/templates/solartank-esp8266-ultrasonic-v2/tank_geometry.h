#pragma once

/*
  Rumus tangki: dari jarak sensor ke tinggi cairan, volume, dan persen isi.

  Rumusnya sengaja ditulis sama persis dengan v1 (updateMeasurement dan
  calculateVolumeLiter), supaya angka yang dikirim v2 sama dengan v1 untuk
  jarak yang sama. Tes di komputer membandingkan keduanya.

  Berkas ini tidak memanggil fungsi Arduino, jadi bisa diuji di komputer.
*/

#include <math.h>
#include <string.h>

namespace ftm {

const double TANK_PI = 3.1415926535897932384626433832795;  // sama dengan PI Arduino

struct TankGeometry {
  bool horizontalCylinder;  // false = balok (rectangular)
  float lengthCm;
  float widthCm;
  float heightCm;
  float diameterCm;
  float capacityLiter;
  float sensorTopOffsetCm;  // jarak sensor ke batas atas cairan maksimum
};

struct LevelReading {
  float distanceRawCm;  // jarak mentah dari sensor
  float distanceCm;     // ruang kosong di atas cairan (dikirim sebagai distance_cm)
  float fuelHeightCm;   // tinggi cairan
  float volumeLiter;
  float volumeMinus10Liter;
  int fillPercent;
};

inline bool isHorizontalCylinderShape(const char *shape) {
  return strcmp(shape, "horizontal-cylinder") == 0;
}

inline float maxFuelHeightCm(const TankGeometry &tank) {
  return tank.horizontalCylinder ? tank.diameterCm : tank.heightCm;
}

// Batas jarak mentah yang masih masuk akal, sama dengan v1: offset sensor +
// tinggi maksimum cairan + 25 cm cadangan.
inline float maxRawDistanceCm(const TankGeometry &tank) {
  return tank.sensorTopOffsetCm + maxFuelHeightCm(tank) + 25.0f;
}

inline float volumeLiterAtHeight(const TankGeometry &tank, float heightCm) {
  if (tank.horizontalCylinder) {
    float radiusCm = tank.diameterCm / 2.0f;
    float h = heightCm < 0.0f ? 0.0f
              : (heightCm > tank.diameterCm ? tank.diameterCm : heightCm);

    if (h <= 0.0f) return 0.0f;
    if (h >= tank.diameterCm) {
      return (TANK_PI * radiusCm * radiusCm * tank.lengthCm) / 1000.0f;
    }

    float underRoot = 2.0f * radiusCm * h - h * h;
    float areaCm2 = radiusCm * radiusCm * acos((radiusCm - h) / radiusCm) -
                    (radiusCm - h) * sqrt(underRoot > 0.0f ? underRoot : 0.0f);
    return (areaCm2 * tank.lengthCm) / 1000.0f;
  }

  return (tank.lengthCm * tank.widthCm * heightCm) / 1000.0f;
}

// Mengubah jarak mentah menjadi angka tangki, langkah demi langkah seperti v1.
inline LevelReading levelFromRawDistance(const TankGeometry &tank, float rawCm) {
  LevelReading level;
  const float maxFuelHeight = maxFuelHeightCm(tank);

  level.distanceRawCm = rawCm;
  level.distanceCm = rawCm - tank.sensorTopOffsetCm;
  if (level.distanceCm < 0.0f) level.distanceCm = 0.0f;
  if (level.distanceCm > maxFuelHeight) level.distanceCm = maxFuelHeight;

  level.fuelHeightCm = maxFuelHeight - level.distanceCm;
  if (level.fuelHeightCm < 0.0f) level.fuelHeightCm = 0.0f;
  if (level.fuelHeightCm > maxFuelHeight) level.fuelHeightCm = maxFuelHeight;

  level.volumeLiter =
    roundf(volumeLiterAtHeight(tank, level.fuelHeightCm) * 100.0f) / 100.0f;
  if (level.volumeLiter < 0.0f) level.volumeLiter = 0.0f;
  if (level.volumeLiter > tank.capacityLiter) level.volumeLiter = tank.capacityLiter;

  level.volumeMinus10Liter = level.volumeLiter - 10.0f;
  if (level.volumeMinus10Liter < 0.0f) level.volumeMinus10Liter = 0.0f;

  level.fillPercent = tank.capacityLiter > 0.0f
    ? (int)roundf((level.volumeLiter / tank.capacityLiter) * 100.0f)
    : 0;
  if (level.fillPercent < 0) level.fillPercent = 0;
  if (level.fillPercent > 100) level.fillPercent = 100;

  return level;
}

// Volume per 1 cm tinggi cairan di bagian tangki yang paling lebar.
// Balok: panjang x lebar. Silinder rebah: paling lebar di tengah (panjang x diameter).
inline float litersPerCmAtWidest(const TankGeometry &tank) {
  float widestCm = tank.horizontalCylinder ? tank.diameterCm : tank.widthCm;
  return (tank.lengthCm * widestCm) / 1000.0f;
}

// Ambang perubahan bawaan: nilai terbesar dari persentase kapasitas dan volume
// setara tinggi minimal. fixedLiter > 0 memaksa angka tertentu.
inline float defaultChangeThresholdLiter(const TankGeometry &tank,
                                         float percentOfCapacity,
                                         float minHeightCm, float fixedLiter) {
  if (fixedLiter > 0.0f) return fixedLiter;
  float byPercent = tank.capacityLiter * percentOfCapacity / 100.0f;
  float byHeight = litersPerCmAtWidest(tank) * minHeightCm;
  float threshold = byPercent > byHeight ? byPercent : byHeight;
  return threshold > 0.5f ? threshold : 0.5f;
}

}  // namespace ftm

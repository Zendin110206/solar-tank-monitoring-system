#pragma once

/*
  Pembanding: fungsi ASLI firmware v1, diambil langsung dari
  firmware/templates/solartank-esp8266-ultrasonic-v1/solar_tank_firmware.ino
  oleh scripts/firmware-host-test.mjs (berkas v1_extracted.inc dibuat saat tes,
  tidak disimpan di repositori). Dengan begitu tes membandingkan v2 dengan kode
  v1 yang benar-benar terpasang, bukan dengan salinan tulisan ulang.

  Variabel global di bawah memakai nama yang sama dengan v1 supaya fungsi v1
  bisa dikompilasi apa adanya.
*/

#include <cstddef>

#include "arduino_shim.h"

namespace v1ref {

String deviceIdActive;
String deviceLabel;
String siteCode;
String siteName;
String areaLabel;
String regionalLabel;
String wilayahLabel;
String tankShape;
unsigned long EXPECTED_REPORT_INTERVAL_SEC = 20;
float LAT_FIXED = 0.0f;
float LNG_FIXED = 0.0f;
float TANK_LENGTH_CM = 0.0f;
float TANK_WIDTH_CM = 0.0f;
float TANK_HEIGHT_CM = 0.0f;
float TANK_DIAMETER_CM = 0.0f;
float SENSOR_MOUNT_HEIGHT_CM = 0.0f;
float SENSOR_TOP_OFFSET_CM = 0.0f;
float TANK_CAPACITY_LITER = 0.0f;
float LOW_LEVEL_PERCENT = 0.0f;
float CRITICAL_LEVEL_PERCENT = 0.0f;
float CONSUMPTION_LITER_PER_HOUR = 0.0f;
const uint8_t ULTRA_SAMPLES = 5;
const float ULTRA_MAX_EXTRA_CM = 25.0f;

float distanceRawCm = NAN;
float distanceCm = NAN;
float fuelHeightCm = 0.0f;
float volumeLiter = 0.0f;
float volumeMinus10Liter = 0.0f;
float capacityLiter = 0.0f;
int fillPercent = 0;
uint8_t lastUltraValidSamples = 0;
uint8_t lastUltraTimeoutSamples = 0;
uint8_t lastUltraOutOfRangeSamples = 0;

// Pengganti pembacaan sensor dan jam untuk tes.
float fakeRawCm = 0.0f;
bool fakeSensorValid = true;
uint32_t fakeEpochSeconds = 0;

inline uint32_t time(std::nullptr_t) { return fakeEpochSeconds; }

inline bool readDistanceRawMedianCm(float &outCm) {
  if (!fakeSensorValid) return false;
  outCm = fakeRawCm;
  return true;
}

#include "v1_extracted.inc"

}  // namespace v1ref

#pragma once

// CONTOH untuk kompilasi uji. Semua nilai di sini fiktif.
// Paket asli berisi device_config.h buatan server dengan alamat dan kunci
// perangkat yang sebenarnya; jangan pernah menyimpan berkas asli itu ke Git.

#define SOLARTANK_API_BASE_URL "https://server.example.test"
#define SOLARTANK_DEVICE_CODE "device-contoh-v2-000001"
#define SOLARTANK_DEVICE_LABEL "Sensor fuel STO Contoh Satu"
#define SOLARTANK_DEVICE_SENSOR_TYPE "fuel"
#define SOLARTANK_DEVICE_KEY "ganti-dengan-kunci-perangkat"

#define SOLARTANK_SITE_CODE "CONTOH-SATU"
#define SOLARTANK_SITE_NAME "STO Contoh Satu"
#define SOLARTANK_AREA_LABEL "Area Contoh"
#define SOLARTANK_REGIONAL_LABEL "TREG 5"
#define SOLARTANK_WILAYAH_LABEL "TIF 3"
#define SOLARTANK_SITE_LATITUDE 0
#define SOLARTANK_SITE_LONGITUDE 0
#define SOLARTANK_TANK_SHAPE "rectangular"
#define SOLARTANK_TANK_CAPACITY_LITER 1200
#define SOLARTANK_TANK_LENGTH_CM 150
#define SOLARTANK_TANK_WIDTH_CM 80
#define SOLARTANK_TANK_HEIGHT_CM 100
#define SOLARTANK_TANK_DIAMETER_CM 0
#define SOLARTANK_SENSOR_MOUNT_HEIGHT_CM 10
#define SOLARTANK_LOW_LEVEL_PERCENT 30
#define SOLARTANK_CRITICAL_LEVEL_PERCENT 15
#define SOLARTANK_CONSUMPTION_LITER_PER_HOUR 5.25
#define SOLARTANK_LOAD_VALUE 20
#define SOLARTANK_LOAD_UNIT "kw"
#define SOLARTANK_DIESEL_ENGINE_CAPACITY_KVA 40
#define SOLARTANK_COS_PHI 0.8

// Firmware v2 selalu memeriksa sertifikat server untuk alamat https://. Jangan
// menambahkan SOLARTANK_TLS_INSECURE_LAB di sini: saklar itu hanya untuk uji lab,
// dan `pnpm firmware:compile` menolaknya kecuali diminta dengan sengaja.

// Firmware v2 menolak kompilasi tanpa sandi OTA. Ganti dengan sandi sungguhan
// (minimal 8 karakter) di komputer teknisi, jangan disimpan ke Git.
#define SOLARTANK_OTA_PASSWORD "ganti-sandi-ota"

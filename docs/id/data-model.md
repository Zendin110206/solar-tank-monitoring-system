# Model Data

> **Status dokumen:** dicocokkan dengan tipe data (`src/features/monitoring/types/monitoring.ts`),
> migrasi 001–009, dan repositori pada 31 Oktober 2026.

Dokumen ini menjelaskan data utama yang dipakai dalam sistem monitoring.

## Gambaran Awam

Sistem ini memiliki beberapa objek utama:

```text
Lokasi
  -> Regional
  -> Wilayah
  -> Area
  -> STO
  -> Tangki
  -> Device
  -> Reading
```

Artinya:

- satu lokasi bisa memiliki satu atau beberapa tangki;
- satu tangki dipantau oleh device;
- device mengirim banyak reading;
- reading dipakai untuk membuat status dan grafik.

Alur onboarding perangkat saat ini adalah:

```text
User mengajukan perangkat
  -> Admin meninjau
  -> Sistem membuat device key dan paket firmware
  -> User download firmware
  -> Device kirim data pertama
  -> Site, tangki, dan device aktif di dashboard
```

## Site

Site adalah lokasi operasional.

Contoh:

```text
STO Contoh A
STO Contoh B
STO Contoh C
```

Field penting:

| Field                    | Arti                                          |
| ------------------------ | --------------------------------------------- |
| `id`                     | ID internal lokasi                            |
| `code`                   | kode pendek lokasi                            |
| `name`                   | nama lokasi                                   |
| `regionalLabel`          | kelompok lokasi paling besar, contoh `TREG 5` |
| `wilayahLabel`           | kelompok di bawah Regional, contoh `TIF 3`    |
| `areaLabel`              | label area                                    |
| `latitude` / `longitude` | koordinat manual (boleh kosong)               |
| `isActive`               | lokasi aktif atau tidak                       |

## Tank

Tank adalah tangki bahan bakar.

Field penting:

| Field                     | Arti                            |
| ------------------------- | ------------------------------- |
| `id`                      | ID tangki                       |
| `siteId`                  | lokasi tangki                   |
| `name`                    | nama tangki                     |
| `shape`                   | bentuk tangki                   |
| `capacityLiter`           | kapasitas maksimum              |
| `diameterCm`              | diameter jika tabung horizontal |
| `lengthCm`                | panjang tangki                  |
| `widthCm` / `heightCm`    | lebar dan tinggi jika balok     |
| `sensorMountHeightCm`     | tinggi referensi sensor         |
| `consumptionLiterPerHour` | asumsi konsumsi per jam         |
| `lowLevelPercent`         | batas level rendah              |
| `criticalLevelPercent`    | batas level kritis              |
| `isActive`                | tangki aktif atau tidak         |

## Device

Device adalah perangkat yang mengirim data.

Field penting:

| Field                       | Arti                                  |
| --------------------------- | ------------------------------------- |
| `id`                        | ID internal device                    |
| `code`                      | kode device yang dipakai di header    |
| `siteId`                    | lokasi device                         |
| `tankId`                    | tangki yang dipantau                  |
| `label`                     | nama device                           |
| `expectedReportIntervalSec` | interval kirim yang diharapkan        |
| `apiKeyHash`                | hash key device untuk validasi ingest |
| `isActive`                  | device aktif atau tidak               |

Contoh device demo di seed:

```text
code: demo-tph-01
tankId: tank-tph-main
expectedReportIntervalSec: 300
```

Perangkat pilot mengirim data kira-kira setiap 20 detik. Interval ini dipakai untuk
menentukan status online/terlambat/offline, tetapi tidak menentukan jumlah row history
karena history tetap di-rollup per 5 menit.

Posisi titik di peta dihitung aplikasi dari `latitude`/`longitude`; tidak ada kolom posisi
peta tersendiri.

## Pengajuan Perangkat

Pengajuan perangkat adalah data sementara sebelum device benar-benar aktif.
Tujuannya agar user lapangan tidak perlu membuat kode device dan key manual.

Field penting:

| Field                                                        | Arti                                                                            |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| `requestCode`                                                | kode pengajuan yang mudah dilacak admin                                         |
| `requesterEmail`                                             | email user yang mengajukan                                                      |
| `status`                                                     | status review dan provisioning                                                  |
| `siteName`                                                   | nama STO yang tampil di dashboard                                               |
| `regionalLabel` / `wilayahLabel` / `areaLabel`               | urutan kelompok lokasi dari paling besar ke paling dekat dengan STO             |
| `latitude` / `longitude`                                     | koordinat manual untuk peta                                                     |
| `deviceCode`                                                 | kode device yang dibuat sistem                                                  |
| `deviceSensorType`                                           | tipe sensor, saat ini fokus ke sensor fuel                                      |
| `tankShape`                                                  | bentuk tangki, balok atau silinder horizontal                                   |
| `capacityLiter`                                              | kapasitas tangki hasil hitung sistem dari dimensi, bukan input manual user      |
| `lengthCm`, `widthCm`, `heightCm`, `diameterCm`              | dimensi fisik tangki sesuai bentuk                                              |
| `sensorMountHeightCm`                                        | acuan tinggi sensor yang harus diisi konsisten dengan panduan firmware/lapangan |
| `loadValue`, `loadUnit`, `dieselEngineCapacityKva`, `cosPhi` | parameter beban genset untuk menghitung konsumsi solar per jam                  |
| `hardwareProfileId`                                          | profile board, sensor, dan pin yang dipakai firmware                            |
| `firmwareTemplateId`                                         | template firmware yang dipakai untuk membuat ZIP                                |

Catatan penting:

- user tidak mengisi kode STO, kode device, device key, kapasitas liter, konsumsi liter per jam, low level, critical level, atau interval kirim secara bebas;
- kode dan key dibuat oleh sistem;
- kapasitas dihitung dari dimensi tangki;
- konsumsi dihitung dari beban lokasi, kapasitas diesel engine, dan cos phi;
- low/critical level dan interval kirim mengikuti standar sistem atau hardware profile.

Status penting:

| Status                             | Arti                                                           |
| ---------------------------------- | -------------------------------------------------------------- |
| `pending_admin_review`             | menunggu admin approve/reject                                  |
| `approved_package_ready`           | paket firmware sudah dibuat                                    |
| `waiting_firmware_download`        | link firmware sudah dikirim dan menunggu download              |
| `waiting_first_valid_ping`         | firmware sudah didownload, menunggu device mengirim data valid |
| `active`                           | device sudah aktif dan tampil di dashboard                     |
| `rejected` / `revoked` / `expired` | pengajuan tidak bisa dipakai lagi                              |

## Paket Firmware

Paket firmware adalah ZIP yang dibuat setelah admin menyetujui pengajuan.

Isi paket:

```text
solar_tank_firmware.ino
device_config.h
hardware_profile.h
README_LANGKAH_UPLOAD.md
manifest.json
```

Paket firmware berisi device key dan konfigurasi yang sudah dibuat dari data
pengajuan. Di database, isi ZIP disimpan terenkripsi memakai
`DEVICE_PACKAGE_ENCRYPTION_KEY`. Link download punya masa berlaku dan batas
jumlah download supaya device key tidak tersebar terlalu bebas.

## Maintenance Data Device/Uji

Data device/uji boleh dibersihkan dari halaman admin ketika tim memang ingin
mulai ulang pengujian perangkat. Per Oktober 2026, halaman admin hanya menyediakan
pembersihan **satu** pengajuan (dengan mengetik `BERSIHKAN ITEM DEVICE`). Formulir
"bersihkan pengajuan terpilih" dan "bersihkan semua data perangkat" sudah dicabut dari
halaman pada Juli 2026; kode server di belakangnya masih ada tanpa pemakai (lihat
penyimpangan di [arsitektur](id/architecture.md)). Pembersihan hanya menyentuh data
operasional monitoring, bukan data akun.

Tabel yang termasuk data operasional monitoring:

| Tabel                                   | Isi                                                     |
| --------------------------------------- | ------------------------------------------------------- |
| `monitoring_sites`                      | lokasi STO                                              |
| `monitoring_tanks`                      | konfigurasi tangki                                      |
| `monitoring_devices`                    | device yang aktif atau disiapkan                        |
| `monitoring_latest_readings`            | snapshot pembacaan terbaru per device                   |
| `monitoring_readings`                   | histori pembacaan sensor                                |
| `monitoring_device_requests`            | pengajuan perangkat dari user                           |
| `monitoring_device_packages`            | paket firmware yang dibuat dari approval                |
| `monitoring_device_provisioning_events` | event approve, reject, reissue, revoke, dan email paket |
| `monitoring_ingest_events`              | event ingest device                                     |

Sejak migrasi 010 (21 Desember 2026), `monitoring_firmware_templates` punya kolom
`expected_report_interval_sec` (kosong = ikut profil hardware, seperti firmware v1; firmware v2
= 120 detik) dan baris firmware v2. `monitoring_device_packages` punya kolom `package_purpose`:
`initial` untuk paket saat pengajuan disetujui, `firmware_change` untuk paket ganti firmware
perangkat yang sudah aktif. Lihat [firmware v2](firmware-v2.md).

Untuk pembersihan satu atau beberapa pengajuan, sistem hanya menghapus site,
tangki, dan device yang terkait dengan pilihan tersebut. Jika site atau tangki
masih dipakai data lain, data itu tidak ikut dihapus.

Tabel yang sengaja tidak ikut dihapus:

| Tabel                           | Alasan                                                                         |
| ------------------------------- | ------------------------------------------------------------------------------ |
| `auth_*`                        | akun admin/user, session, OTP, audit auth, dan reset password harus tetap aman |
| `monitoring_firmware_templates` | template firmware masih dibutuhkan untuk membuat paket baru                    |
| `monitoring_hardware_profiles`  | profil board, sensor, dan pin masih dibutuhkan oleh pengajuan berikutnya       |

Setelah data operasional dibersihkan, dashboard akan kosong sampai ada pengajuan
perangkat baru yang disetujui atau registry monitoring disiapkan ulang.

## Reading

Reading adalah satu catatan pembacaan.

Field penting:

| Field                              | Arti                                                                                  |
| ---------------------------------- | ------------------------------------------------------------------------------------- |
| `id`                               | ID reading                                                                            |
| `deviceId`                         | device pengirim                                                                       |
| `tankId`                           | tangki yang dibaca                                                                    |
| `measuredAt`                       | waktu pengukuran dari device atau fallback server                                     |
| `receivedAt`                       | waktu server menerima data                                                            |
| `sensorDistanceCm`                 | tinggi ruang kosong: jarak dari sensor di bagian atas tangki ke permukaan bahan bakar |
| `fuelHeightCm`                     | tinggi bahan bakar                                                                    |
| `volumeLiter`                      | estimasi volume                                                                       |
| `fillPercent`                      | persentase isi                                                                        |
| `runtimeHour`                      | estimasi durasi operasional                                                           |
| `batteryVolt`                      | tegangan device jika ada                                                              |
| `rssiDbm`                          | sinyal WiFi jika ada                                                                  |
| `rawPayload`                       | payload mentah untuk audit development                                                |
| `quality`                          | catatan sumber angka dan status review config jika payload membawa config tangki      |
| `resolution`                       | `raw`, `5m`, atau `latest` pada model baca aplikasi                                   |
| `bucketStart`, `bucketEnd`         | batas waktu bucket agregat                                                            |
| `sampleCount`                      | jumlah sampel yang diwakili satu row agregat                                          |
| `volumeLiterMin`, `volumeLiterMax` | volume minimum dan maksimum dalam bucket                                              |
| `fillPercentMin`, `fillPercentMax` | persentase minimum dan maksimum dalam bucket                                          |

`quality` membantu menjawab:

- waktu ukur berasal dari device atau fallback server;
- volume berasal dari device atau dihitung backend;
- persen berasal dari device atau dihitung backend;
- runtime berasal dari device atau dihitung backend;
- config payload cocok atau berbeda dari registry.

Jika config payload berbeda jauh dari registry, reading bisa membawa status:

```text
config_mismatch
```

Dashboard/detail kemudian dapat memberi tanda bahwa data perlu review, bukan diam-diam dianggap aman.

Catatan waktu:

- `measuredAt` dan `receivedAt` disimpan sebagai waktu UTC dan keluar dari API sebagai ISO string berakhiran `Z`;
- UI operasional menampilkan label jam dalam WIB/Asia Jakarta supaya hasil lokal dan Vercel tidak bergeser;
- jika device mengirim timestamp terlalu jauh dari waktu server, sistem memakai waktu server dan menambahkan warning di `quality`.

## Status

Status dibuat dari data reading dan konfigurasi.

Jenis status:

| Status              | Berdasarkan           |
| ------------------- | --------------------- |
| `runtimeStatus`     | estimasi runtime      |
| `levelStatus`       | persentase isi        |
| `deviceStatus`      | umur data terakhir    |
| `operationalStatus` | gabungan status utama |

## Catatan Penyimpanan Saat Ini

Saat ini aplikasi memiliki dua mode penyimpanan reading:

| Mode     | Fungsi                                               |
| -------- | ---------------------------------------------------- |
| `memory` | Default development, data hilang saat server restart |
| `mysql`  | Reading disimpan ke MySQL lewat repository opsional  |

Karakteristik memory store:

- cepat untuk development;
- tidak butuh database;
- saat server start, data demo digeser relatif ke waktu berjalan agar status awal tidak basi;
- hilang saat dev server restart;
- tidak cocok untuk production;
- cocok untuk membuktikan alur simulator dan API.

Karakteristik MySQL saat ini:

- sudah memiliki migration dan seed demo;
- `monitoring_latest_readings` menyimpan tepat satu snapshot terbaru per device untuk dashboard live;
- `monitoring_readings` menyimpan raw lama dan history agregat 5 menit baru;
- setiap ingest baru meng-upsert snapshot dan bucket 5 menit dalam satu transaksi;
- nilai utama row `5m` adalah mean berjalan, didampingi min, max, dan `sample_count`;
- raw payload lengkap hanya berada pada snapshot terbaru; row rollup baru tidak menumpuk raw payload;
- query history tangki mengambil riwayat per tangki;
- query overview mengambil reading terbaru per tangki agar tank yang jarang mengirim tidak tersisih oleh data tank lain yang lebih sering masuk;
- selama transisi deployment, query overview membandingkan snapshot dengan history terbaru dan memilih `receivedAt` paling baru;
- nilai `DATETIME` MySQL diperlakukan sebagai UTC oleh repository aplikasi;
- sudah dapat membaca registry site, tank, device, dan hash key dari database;
- dapat diisi registry pilot melalui file lokal yang tidak di-commit;
- tetap membutuhkan SOP production seperti backup, restore, rotasi key, dan monitoring database.

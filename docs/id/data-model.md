# Model Data

[English](../data-model.md) | **Bahasa Indonesia**

> **Dicocokkan dengan migrasi 001–012, tipe data (`src/features/monitoring/types/monitoring.ts`), dan repositori pada 22 Desember 2026.** Rilis 0.4.0 punya migrasi 001–009; 010, 011, dan 012 baru ada sejak rilis 0.5.0.

Halaman ini menjelaskan data apa yang disimpan FTM, arti isian pentingnya, dan di tabel mana letaknya.

## Gambaran awam

```text
Lokasi (dengan wilayahnya: Regional -> Wilayah -> area)
  -> Tangki
    -> Perangkat
      -> Bacaan
```

Artinya:

- lokasi adalah sebuah tempat, misalnya gedung STO, dan termasuk dalam sebuah wilayah;
- satu lokasi bisa punya satu tangki atau lebih;
- satu perangkat memantau satu tangki;
- satu perangkat mengirim banyak bacaan;
- status dan grafik dibuat dari bacaan.

Cara perangkat baru masuk:

```text
Pengguna mengajukan perangkat
  -> admin meninjau pengajuannya
  -> FTM membuat kunci perangkat dan paket firmware
  -> pengguna mengunduh firmware
  -> perangkat mengirim kiriman pertamanya
  -> lokasi, tangki, dan perangkat menjadi aktif di dashboard
```

## Lokasi (site)

Lokasi adalah tempat operasional. Contoh dari data contoh:

```text
STO Contoh A
STO Contoh B
STO Contoh C
```

| Isian                    | Arti                                            |
| ------------------------ | ----------------------------------------------- |
| `id`                     | Nama internal lokasi                            |
| `code`                   | Kode pendek lokasi                              |
| `name`                   | Nama lokasi                                     |
| `regionalLabel`          | Kelompok lokasi paling besar, misalnya `TREG 5` |
| `wilayahLabel`           | Kelompok di bawahnya, misalnya `TIF 3`          |
| `areaLabel`              | Nama area                                       |
| `latitude` / `longitude` | Koordinat, diketik manual (boleh kosong)        |
| `isActive`               | Apakah lokasinya aktif                          |

Nilai yang mungkin untuk `regionalLabel` dan `wilayahLabel` tertanam di kode (`location-taxonomy.ts`). Titik di peta dihitung aplikasi dari koordinatnya; tidak ada isian tersendiri untuk itu.

## Tangki

| Isian                     | Arti                                                                          |
| ------------------------- | ----------------------------------------------------------------------------- |
| `id`                      | Nama internal tangki                                                          |
| `siteId`                  | Lokasi tangki                                                                 |
| `name`                    | Nama tangki                                                                   |
| `shape`                   | `horizontal-cylinder` (silinder tidur) atau `rectangular` (balok)             |
| `capacityLiter`           | Kapasitas                                                                     |
| `diameterCm`              | Diameter silinder tidur                                                       |
| `lengthCm`                | Panjang                                                                       |
| `widthCm` / `heightCm`    | Lebar dan tinggi tangki balok                                                 |
| `sensorMountHeightCm`     | Jarak dari sensor ke garis tangki penuh, yang dikurangkan firmware            |
| `consumptionLiterPerHour` | Perkiraan konsumsi per jam                                                    |
| `lowLevelPercent`         | Batas rendah; ditampilkan dan dibandingkan, tetapi tidak dipakai untuk status |
| `criticalLevelPercent`    | Batas kritis; ditampilkan dan dibandingkan, tetapi tidak dipakai untuk status |
| `isActive`                | Apakah tangkinya aktif                                                        |

[Model domain dan perhitungan](domain-model.md#acuan-sensor) menjelaskan kenapa `sensorMountHeightCm` yang salah membuat tangki terlihat terlalu penuh. Situs web dan server menolak angka yang kosong, 0, atau tidak lebih kecil dari tinggi tangki. Untuk perangkat aktif, angkanya baru berganti pada kiriman pertama program baru ([aturan jarak sensor](firmware-v2-packages.md#aturan-jarak-sensor)).

## Perangkat

| Isian                       | Arti                                                            |
| --------------------------- | --------------------------------------------------------------- |
| `id`                        | Nama internal perangkat                                         |
| `code`                      | Nama perangkat yang dikirimnya di header                        |
| `siteId`                    | Lokasi perangkat                                                |
| `tankId`                    | Tangki yang dipantaunya                                         |
| `label`                     | Nama perangkat untuk orang                                      |
| `expectedReportIntervalSec` | Jeda kirim yang diharapkan                                      |
| `apiKeyHash`                | Hash kunci perangkat (bentuk acak yang tidak bisa dikembalikan) |
| `isActive`                  | Apakah perangkatnya aktif                                       |

Satu perangkat dari data contoh:

```text
code: demo-tph-01
tankId: tank-tph-main
expectedReportIntervalSec: 300
```

Perangkat terpasang mengirim kira-kira setiap 20 detik. Jeda ini menentukan kapan perangkat dianggap online, terlambat, atau offline. Jeda ini tidak mengubah jumlah baris di riwayat, karena riwayat selalu punya satu baris untuk 5 menit.

## Pengajuan perangkat

Pengajuan perangkat menyimpan datanya sebelum perangkat benar-benar aktif. Berkat itu, orang di lapangan tidak perlu mengarang nama perangkat atau kunci.

| Isian                                                        | Arti                                                                                 |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| `requestCode`                                                | Kode pengajuan, mudah dicari admin                                                   |
| `requesterEmail`                                             | Alamat email orang yang mengajukan                                                   |
| `status`                                                     | Keadaan peninjauan dan pemasangannya                                                 |
| `siteName`                                                   | Nama STO di dashboard                                                                |
| `regionalLabel` / `wilayahLabel` / `areaLabel`               | Wilayah, dari kelompok paling besar sampai yang paling dekat dengan STO              |
| `latitude` / `longitude`                                     | Koordinat untuk peta, diketik manual                                                 |
| `deviceCode`                                                 | Nama perangkat, dibuat FTM                                                           |
| `deviceSensorType`                                           | Jenis sensor; sekarang hanya untuk solar                                             |
| `tankShape`                                                  | Bentuk tangki                                                                        |
| `capacityLiter`                                              | Kapasitas yang dihitung FTM dari ukurannya; tidak ada yang mengetiknya               |
| `lengthCm`, `widthCm`, `heightCm`, `diameterCm`              | Ukuran tangki, tergantung bentuknya                                                  |
| `sensorMountHeightCm`                                        | Jarak dari sensor ke garis tangki penuh (isian **Jarak sensor ke garis penuh (cm)**) |
| `loadValue`, `loadUnit`, `dieselEngineCapacityKva`, `cosPhi` | Beban genset, yang dipakai untuk memperkirakan konsumsi                              |
| `hardwareProfileId`                                          | Model ESP8266, sensor, dan pin yang dipakai firmware                                 |
| `firmwareTemplateId`                                         | Templat firmware untuk paketnya                                                      |

Penting:

- Pengguna tidak bisa bebas mengisi kode lokasi, nama perangkat, kunci perangkat, kapasitas, konsumsi, batas rendah dan kritis, atau jeda kirim.
- FTM yang membuat kode dan kuncinya.
- Kapasitasnya berasal dari ukuran tangki.
- Konsumsinya berasal dari beban, kapasitas mesin diesel, dan cos phi ([rumusnya](domain-model.md#dari-mana-konsumsinya)).
- Batasnya 30% dan 15%. Jeda kirimnya berasal dari templat firmware, atau dari profil perangkat keras bila templatnya tidak punya.

| Status                                               | Arti                                                            |
| ---------------------------------------------------- | --------------------------------------------------------------- |
| `pending_admin_review`                               | Menunggu admin                                                  |
| `approved_waiting_package`, `approved_package_ready` | Disetujui; paketnya sedang dibuat atau sudah siap               |
| `waiting_firmware_download`                          | Tautannya sudah dikirim; menunggu diunduh                       |
| `waiting_first_valid_ping`                           | Sudah diunduh; menunggu kiriman pertama dengan kunci yang benar |
| `active`                                             | Perangkatnya aktif dan tampil di dashboard                      |
| `rejected`, `revoked`, `expired`                     | Pengajuannya tidak bisa dipakai lagi                            |

## Paket firmware

Paket firmware adalah berkas ZIP yang dibuat FTM setelah admin menyetujui pengajuan. Paket untuk firmware v1 berisi:

```text
solar_tank_firmware.ino
device_config.h
hardware_profile.h
README_LANGKAH_UPLOAD.md
manifest.json
```

Paket untuk firmware v2 berisi lebih banyak berkas sumber ([firmware v2](firmware-v2.md)).

Paket memuat kunci perangkat dan pengaturan dari pengajuannya. Di database, isi ZIP-nya dienkripsi dengan `DEVICE_PACKAGE_ENCRYPTION_KEY`. Tautan unduhnya dibatasi waktu dan jumlah unduhan, supaya kuncinya tidak menyebar.

Isian `package_purpose` menyebut kegunaan paketnya: `initial` untuk perangkat baru, atau `firmware_change` untuk firmware baru di perangkat aktif.

## Bacaan (reading)

| Isian                              | Arti                                                                                                                       |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `id`                               | Nama bacaan                                                                                                                |
| `deviceId`                         | Perangkat pengirimnya                                                                                                      |
| `tankId`                           | Tangki yang diukur                                                                                                         |
| `measuredAt`                       | Waktu pengukuran, dari perangkat atau dari server                                                                          |
| `receivedAt`                       | Waktu server menerimanya                                                                                                   |
| `sensorDistanceCm`                 | Tinggi ruang kosong: dari garis tangki penuh ke permukaan solar. Jarak negatif atau yang tidak dikirim tersimpan sebagai 0 |
| `fuelHeightCm`                     | Tinggi solar                                                                                                               |
| `volumeLiter`                      | Perkiraan volume                                                                                                           |
| `fillPercent`                      | Isi dalam persen                                                                                                           |
| `runtimeHour`                      | Perkiraan sisa jam                                                                                                         |
| `batteryVolt`                      | Tegangan perangkat, bila dikirim                                                                                           |
| `rssiDbm`                          | Kekuatan sinyal Wi-Fi, bila dikirim                                                                                        |
| `rawPayload`                       | Kiriman lengkapnya, untuk mencari kesalahan                                                                                |
| `quality`                          | Asal setiap angka, dan apakah pengaturan tangkinya perlu ditinjau                                                          |
| `resolution`                       | `raw` (bacaan tunggal), `5m` (ringkasan 5 menit), atau `latest` (snapshot terbaru)                                         |
| `bucketStart`, `bucketEnd`         | Awal dan akhir 5 menitnya                                                                                                  |
| `sampleCount`                      | Jumlah bacaan dalam satu ringkasan                                                                                         |
| `volumeLiterMin`, `volumeLiterMax` | Volume terendah dan tertinggi dalam 5 menit itu                                                                            |
| `fillPercentMin`, `fillPercentMax` | Persen terendah dan tertinggi dalam 5 menit itu                                                                            |

`quality` menjawab pertanyaan ini:

- apakah waktunya berasal dari perangkat atau dari server?
- apakah tinggi, volume, dan persennya berasal dari perangkat, atau dihitung backend?
- sisa jam selalu berasal dari backend;
- apakah pengaturan tangki di kiriman cocok dengan registry?

Bila jauh berbeda, bacaannya punya status ini, dan halaman untuk admin menunjukkan bahwa ada yang perlu dilihat:

```text
config_mismatch
```

Tentang waktunya:

- `measuredAt` dan `receivedAt` disimpan dalam UTC (waktu universal). API mengembalikannya sebagai teks ISO yang diakhiri `Z`;
- halaman menampilkan waktu Jakarta, supaya hasilnya sama di setiap server;
- bila waktu perangkat terlalu jauh dari waktu server, FTM memakai waktu server dan menambahkan peringatan di `quality`.

## Status

Status tidak disimpan. Status dihitung dari bacaan dan pengaturannya setiap kali halaman membutuhkannya:

| Status              | Berdasarkan        |
| ------------------- | ------------------ |
| `runtimeStatus`     | sisa jam           |
| `levelStatus`       | isi tangki         |
| `deviceStatus`      | umur data terakhir |
| `operationalStatus` | gabungan ketiganya |

Ambangnya ada di [Model domain dan perhitungan](domain-model.md#status-sisa-jam).

## Semua tabel

Ada 26 tabel. Migrasi adalah skrip bernomor yang mengubah struktur database.

| Tabel                                   | Isi                                                                                                                              | Migrasi       |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| `monitoring_sites`                      | Lokasi, dengan wilayah dan koordinatnya                                                                                          | 001, 009      |
| `monitoring_tanks`                      | Tangki dan pengaturannya                                                                                                         | 001           |
| `monitoring_devices`                    | Perangkat, aktif atau disiapkan, dengan hash kuncinya                                                                            | 001           |
| `monitoring_readings`                   | Riwayat: bacaan tunggal yang lama dan ringkasan 5 menit                                                                          | 001, 007      |
| `monitoring_latest_readings`            | Snapshot terbaru, satu baris per perangkat, dengan kiriman terakhir yang lengkap                                                 | 007           |
| `monitoring_firmware_templates`         | Firmware v1 dan v2, dengan jeda kirimnya (`expected_report_interval_sec`; v2: 120 detik)                                         | 004, 010      |
| `monitoring_hardware_profiles`          | Jenis perangkat keras: model ESP8266, sensor, dan pin                                                                            | 004           |
| `monitoring_device_requests`            | Pengajuan perangkat                                                                                                              | 004, 005, 009 |
| `monitoring_device_packages`            | Paket firmware, terenkripsi                                                                                                      | 004, 010      |
| `monitoring_device_provisioning_events` | Peristiwa pengajuan, paket, email, dan pemeliharaan jarak jauh; juga jarak sensor di paket yang menunggu                         | 004           |
| `monitoring_ingest_events`              | Disiapkan untuk kiriman yang tidak biasa; belum ada yang menulis ke sana                                                         | 004           |
| `monitoring_device_maintenance_state`   | Laporan terakhir sebuah perangkat: program dan setelannya                                                                        | 011           |
| `monitoring_device_config_changes`      | Setelan jarak jauh yang diminta admin, dan apakah perangkat sudah mengonfirmasi                                                  | 011           |
| `monitoring_firmware_images`            | Program bertanda tangan untuk satu perangkat. Berkasnya terenkripsi di folder di luar database                                   | 011           |
| `monitoring_device_firmware_updates`    | Pembaruan program: keadaan, percobaan, dan alasan kegagalannya                                                                   | 011           |
| `auth_users`                            | Akun                                                                                                                             | 002, 003, 008 |
| `auth_user_photos`                      | Foto profil: satu JPEG kecil (320 x 320 piksel, paling besar 60 KB) untuk setiap orang yang punya; ikut terhapus bersama akunnya | 012           |
| `auth_access_requests`                  | Pengajuan akses                                                                                                                  | 002           |
| `auth_sessions`                         | Sesi yang sudah masuk, dengan hash tokennya                                                                                      | 002           |
| `auth_otp_codes`                        | Kode sekali pakai, berupa hash                                                                                                   | 002           |
| `auth_audit_events`                     | Log audit akun, penghapusan, dan jarak sensor yang baru                                                                          | 002           |
| `auth_rate_limits`                      | Penghitung untuk batas permintaan                                                                                                | 002           |
| `auth_password_reset_tokens`            | Token untuk kata sandi baru, berupa hash                                                                                         | 003           |
| `auth_email_verification_tokens`        | Token untuk mengonfirmasi alamat email, berupa hash                                                                              | 003           |
| `auth_telegram_bind_tokens`             | Token untuk menghubungkan Telegram, berupa hash                                                                                  | 003           |
| `helpdesk_sessions`                     | Sesi jendela bantuan                                                                                                             | 006           |
| `helpdesk_messages`                     | Pesan di sesi itu                                                                                                                | 006           |

Setiap saat sebuah perangkat punya paling banyak satu setelan jarak jauh yang menunggu dan satu pembaruan program yang aktif. Databasenya sendiri yang menjamin ini.

Database hanya menerima nilai ini di isian status yang lain:

| Untuk apa                                           | Nilai yang mungkin                                                         |
| --------------------------------------------------- | -------------------------------------------------------------------------- |
| Paket firmware (`package_status`)                   | `ready`, `downloaded`, `activated`, `expired`, `revoked`, `failed`         |
| Setelan jarak jauh                                  | `pending`, `applied`, `rejected`, `replaced`                               |
| Pembaruan program, dengan paling banyak 3 percobaan | `pending`, `in_progress`, `success`, `failed`, `cancelled`                 |
| Akun                                                | `pending`, `active`, `suspended`, `disabled`; perannya `user` atau `admin` |
| Pengajuan akses                                     | `pending`, `approved`, `rejected`, `cancelled`                             |
| Sesi jendela bantuan                                | `open`, `closed`                                                           |

## Yang bisa dihapus admin

Penghapusan dimaksudkan untuk data uji, misalnya untuk memulai ulang pengujian sebuah perangkat dari nol. Server hanya menghapus bila permintaannya membawa sebuah kalimat tetap. Untuk aksi pada banyak lokasi sekaligus, admin harus mengetiknya; untuk satu STO, dialog konfirmasinya yang mengirimnya. Akun (dengan sesi, kode, dan log auditnya), templat firmware, dan profil perangkat keras selalu tetap ada.

| Aksi                                                      | Kalimat                 | Yang dihapus                                                                                                                              |
| --------------------------------------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Membersihkan satu pengajuan perangkat                     | `BERSIHKAN ITEM DEVICE` | Pengajuan itu dengan paket dan peristiwanya, dan perangkatnya dengan semua bacaan. Tangki dan lokasinya hanya bila tidak dipakai hal lain |
| Menghapus data satu STO, di dashboard (**Hapus STO ini**) | `HAPUS DATA STO`        | Tangkinya dengan perangkat, bacaan, pengajuan, paket, dan peristiwanya. Lokasinya hanya bila tidak dipakai hal lain                       |
| **Kosongkan riwayat bacaan** satu STO, di dashboard       | `RESET READING STO`     | Snapshot dan seluruh riwayat tangki itu. Tangki dan perangkatnya tetap ada                                                                |
| **Kosongkan riwayat semua STO**, di dashboard             | `RESET SEMUA READING`   | Semua snapshot dan seluruh riwayat semua tangki. Lokasi, tangki, dan perangkat tetap ada                                                  |

Yang sudah dihapus hilang selamanya; hanya [backup](database-backup.md) yang bisa mengembalikannya. Setiap aksi ini meninggalkan catatan di log audit: siapa yang melakukannya, kapan, lokasi, perangkat, dan pengajuan yang mana, berapa baris riwayat, dan rentang waktu dari bacaan pertama sampai terakhir yang dihapus. Isi bacaannya tidak ada di log. Catatannya ditulis dalam transaksi yang sama dengan penghapusannya, jadi bila catatannya tidak bisa ditulis, tidak ada yang dihapus.

Formulir untuk membersihkan beberapa pengajuan atau semua data perangkat sekaligus dicabut dari halaman pada Juli 2026. Kode server untuk "semua data perangkat" masih ada, tetapi tidak ada yang memakainya ([penyimpangan yang masih ada](architecture.md#penyimpangan-yang-masih-ada)). Bila semuanya sudah dihapus, dashboard kosong sampai ada perangkat baru yang disetujui atau registry diisi lagi.

## Cara bacaan disimpan

| Mode     | Fungsi                                                            |
| -------- | ----------------------------------------------------------------- |
| `memory` | Biasa untuk pengembangan; datanya hilang saat programnya berhenti |
| `mysql`  | Bacaan disimpan di MySQL                                          |

Penyimpanan di memori:

- cepat dan tidak butuh database;
- menggeser bacaan contohnya ke waktu sekarang saat dinyalakan, supaya tidak terlihat basi;
- melupakan semuanya saat backend dinyalakan ulang;
- cukup untuk mencoba simulator dan API, tetapi tidak untuk produksi.

Penyimpanan di MySQL:

- `monitoring_latest_readings` berisi tepat satu baris per perangkat, untuk tampilan langsung;
- `monitoring_readings` berisi bacaan tunggal yang lama dan ringkasan 5 menit yang baru;
- setiap kiriman memperbarui snapshot dan ringkasan 5 menit dalam satu transaksi;
- nilai utama baris `5m` adalah rata-rata berjalan, didampingi nilai terendah, tertinggi, dan `sample_count`;
- kiriman lengkapnya hanya ada di snapshot terbaru, tidak di setiap baris riwayat;
- riwayat sebuah tangki dibaca untuk tangki itu saja;
- ringkasan dashboard membaca bacaan terbaru setiap tangki, jadi tangki yang jarang mengirim tidak tersisih oleh yang lain;
- ringkasan dashboard membandingkan snapshot dengan baris riwayat terbaru dan memakai yang `receivedAt`-nya lebih baru;
- nilai `DATETIME` selalu dibaca sebagai UTC;
- registry juga bisa diisi dari berkas lokal yang tidak di-commit ([langkahnya](deployment.md#mendaftarkan-lokasi-dan-perangkat-sungguhan));
- bacaan lama tidak dihapus otomatis. Riwayatnya bertambah sampai 288 baris per hari untuk setiap perangkat;
- produksi tetap membutuhkan prosedur operasional untuk backup, pemulihan, kunci baru, dan pemantauan database.

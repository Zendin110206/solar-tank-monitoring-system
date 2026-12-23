# Kontrak API

[English](../api-contract.md) | **Bahasa Indonesia**

> **Dicocokkan dengan kode di branch `dev` pada 22 Desember 2026.** Jawaban `/api/ingest`, `/api/health`, dan aturan aksesnya dihasilkan kode yang sebenarnya dengan data contoh.

Halaman ini memuat alamat API FTM, siapa yang boleh memakainya, dan data apa yang diharapkan dan dikembalikan. API berarti yang memanggil alamat ini adalah program, bukan orang.

## Dua alamat dasar

FTM berjalan sebagai dua program, dan masing-masing punya alamatnya sendiri. Di komputer sendiri:

| Program      | Alamat                  | Siapa yang memakainya                                                       |
| ------------ | ----------------------- | --------------------------------------------------------------------------- |
| Aplikasi web | `http://localhost:3000` | Orang dan browsernya. Perantara meneruskan alamat yang diizinkan ke backend |
| Backend API  | `http://127.0.0.1:3001` | Perangkat dan simulator                                                     |

Backend menolak panggilan yang tidak berasal dari aplikasi web, kecuali pemeriksaan kesehatan dan tiga alamat untuk perangkat. Aplikasi web menolak alamat untuk perangkat dengan HTTP `404`. [Arsitektur](architecture.md#siapa-yang-boleh-berbicara-dengan-backend) menjelaskan aturan ini.

Untuk setiap permintaan ke aplikasi web yang mengubah sesuatu, header `Origin` harus berisi alamat aplikasi web itu sendiri. Browser mengirimnya otomatis; dengan `curl` harus ditambahkan sendiri. Tanpa itu jawabannya HTTP `403`.

## Semua alamat

Arti kolom "Akses": **publik** (tanpa masuk), **sesi** (user atau admin yang sudah masuk), **admin**, **perangkat** (kunci perangkat), **token** (token sekali pakai di alamat atau isinya), **Telegram** (rahasia yang hanya diketahui Telegram dan FTM).

| Method        | Alamat                                | Akses            | Fungsi                                                     |
| ------------- | ------------------------------------- | ---------------- | ---------------------------------------------------------- |
| `GET`         | `/api/health`                         | publik           | Menunjukkan aplikasi hidup, tanpa database                 |
| `GET`         | `/api/ready`                          | admin atau token | Menunjukkan apakah penyimpanan dan pengaturannya siap      |
| `GET`         | `/api/dashboard/overview`             | sesi             | Ringkasan semua lokasi dan tangki                          |
| `GET`         | `/api/tanks/[tankId]`                 | sesi             | Detail satu tangki                                         |
| `GET`         | `/api/tanks/[tankId]/readings`        | sesi             | Bacaan terbaru satu tangki                                 |
| `GET`         | `/api/tanks/[tankId]/readings/daily`  | sesi             | Memberikan satu rata-rata per tanggal sejak bacaan pertama |
| `GET`         | `/api/tanks/[tankId]/readings/export` | sesi             | Mengunduh bacaan satu tangki sebagai berkas CSV            |
| `GET`         | `/api/device-packages/download`       | token            | Mengunduh paket firmware (ZIP) dari tautan di email        |
| `POST`        | `/api/device-packages/admin-download` | admin            | Mengunduh paket terbaru sebuah pengajuan, tanpa tautan     |
| `POST`        | `/api/device-maintenance/images`      | admin            | Mengunggah pembaruan program untuk satu perangkat          |
| `POST`        | `/api/helpdesk/session`               | publik           | Membuka atau melanjutkan sesi helpdesk                     |
| `GET`, `POST` | `/api/helpdesk/messages`              | publik           | Membaca dan mengirim pesan helpdesk                        |

Alamat untuk perangkat, hanya di backend:

| Method | Alamat                             | Akses     | Fungsi                                                       |
| ------ | ---------------------------------- | --------- | ------------------------------------------------------------ |
| `POST` | `/api/ingest`                      | perangkat | Menerima bacaan dari perangkat atau simulator                |
| `POST` | `/api/device-maintenance/check-in` | perangkat | Firmware v2 melaporkan setelannya dan bisa mendapat perintah |
| `GET`  | `/api/device-maintenance/firmware` | perangkat | Firmware v2 mengunduh satu potongan pembaruan program        |

Alamat untuk akun, semuanya di bawah `/api/auth/`:

| Method          | Alamat                                | Akses    | Fungsi                                                    |
| --------------- | ------------------------------------- | -------- | --------------------------------------------------------- |
| `POST`          | `/api/auth/login`                     | publik   | Masuk dengan email atau nama pengguna dan kata sandi      |
| `POST`          | `/api/auth/login/verify-otp`          | publik   | Memeriksa kode sekali pakai admin                         |
| `POST`          | `/api/auth/logout`                    | publik   | Keluar dan mengakhiri sesi yang sekarang                  |
| `GET`           | `/api/auth/me`                        | sesi     | Menunjukkan siapa yang sedang masuk                       |
| `PUT`, `DELETE` | `/api/auth/me/photo`                  | sesi     | Menyimpan atau menghapus foto profil sendiri              |
| `GET`           | `/api/auth/photos/{userId}`           | sesi     | Menampilkan foto profil, hanya untuk pemiliknya dan admin |
| `POST`          | `/api/auth/register-request`          | publik   | Mengajukan akses sebagai pengguna baru                    |
| `GET`           | `/api/auth/email/verify`              | token    | Mengonfirmasi alamat email, lalu membuka halaman masuk    |
| `POST`          | `/api/auth/email/resend-verification` | publik   | Mengirim ulang email konfirmasi                           |
| `POST`          | `/api/auth/password/forgot`           | publik   | Meminta tautan untuk mereset kata sandi                   |
| `POST`          | `/api/auth/password/reset`            | token    | Memasang kata sandi baru dengan token dari tautan         |
| `POST`          | `/api/auth/password/change`           | sesi     | Mengganti kata sandi pengguna yang sedang masuk           |
| `GET`           | `/api/auth/sessions`                  | sesi     | Memuat daftar sesi aktif milik pengguna                   |
| `POST`          | `/api/auth/sessions/revoke`           | sesi     | Mengakhiri sesi lain milik pengguna                       |
| `POST`          | `/api/auth/telegram/bind/start`       | sesi     | Membuat token yang menghubungkan Telegram ke akun         |
| `POST`          | `/api/auth/telegram/webhook`          | Telegram | Penghubungan, perintah bot, dan jawaban helpdesk          |

Dua alamat lagi, `/api/internal/query` dan `/api/internal/action`, hanya ada untuk aplikasi web. Keduanya membutuhkan kunci rahasianya, dan isinya bisa berubah kapan saja. Jangan membangun apa pun di atasnya.

Hampir setiap jawaban punya salah satu dari dua bentuk ini. Teks galatnya berbahasa Indonesia dan ditujukan untuk pengguna:

```json
{ "ok": true, "data": {} }
```

```json
{ "ok": false, "error": "Autentikasi diperlukan." }
```

`Autentikasi diperlukan.` datang bersama HTTP `401` dan menjadi jawaban setiap alamat "sesi" bila belum masuk.

## GET /api/health

Menunjukkan bahwa aplikasi hidup. Databasenya tidak diperiksa, jadi alamat ini membantu mencari tahu apakah masalahnya di aplikasi atau di penyimpanan.

```sh
curl http://localhost:3000/api/health
```

Di Windows PowerShell yang lama, tulis `curl.exe`, bukan `curl`.

Jawaban (HTTP `200`):

```json
{
  "ok": true,
  "data": {
    "status": "ok",
    "service": "solar-tank-monitoring-system",
    "timestamp": "2026-12-22T07:03:53.563Z"
  }
}
```

Bila backend mati atau belum diatur, aplikasi web menjawab HTTP `503` dengan `Backend belum tersedia. Coba lagi beberapa saat.`.

## GET /api/ready

Menunjukkan apakah penyimpanan dan pengaturan pentingnya siap.

Jawabannya memuat rincian operasional, jadi aksesnya dibatasi:

- dengan token: header `x-solar-tank-readiness-token` atau `Authorization: Bearer <token>` berisi nilai `READINESS_CHECK_TOKEN`;
- atau dengan sesi **admin**;
- di luar produksi, tanpa nilai `READINESS_CHECK_TOKEN`, semua orang boleh membukanya.

Selain itu jawabannya HTTP `401` dengan `Readiness operasional hanya tersedia untuk admin.`.

`data` memuat `ok`, `status` (`ready`, `degraded`, atau `not_ready`), `service`, `timestamp`, `appEnv`, `nodeEnv`, `storageDriver`, dan daftar `checks`. Status HTTP-nya `200` bila `ok` bernilai `true`, dan `503` bila ada pemeriksaan yang gagal. Setiap pemeriksaan punya `name`, `ok`, `status` (`ok`, `degraded`, atau `error`), `message`, dan kadang `latencyMs`.

Pemeriksaannya: `mysql` (atau `memory-storage` bila penyimpanannya di memori), `auth-secret`, `app-base-url`, `admin-otp`, `auth-email-flow`, `auth-captcha`, `auth-telegram`, `device-key-policy`, `device-auto-provisioning`, `device-package-encryption`, `database-backup`, `mysql-reference-registry`, `mysql-reading-rollup`, `mysql-auth-telegram`, `mysql-location-taxonomy`, dan `mysql-migrations` (menyebut perintah migrasi yang terlupa).

Contoh (dipotong):

```json
{
  "ok": true,
  "data": {
    "ok": true,
    "status": "ready",
    "storageDriver": "mysql",
    "checks": [
      {
        "name": "mysql",
        "ok": true,
        "status": "ok",
        "message": "Koneksi MySQL aktif.",
        "latencyMs": 3
      }
    ]
  }
}
```

Bila sambungan ke MySQL gagal, pemeriksaan `mysql` berisi `Koneksi MySQL gagal. Cek MYSQL_DATABASE_URL, status database, SSL, network, dan allowlist provider.`, dan status HTTP-nya `503`.

## GET /api/dashboard/overview

Mengembalikan ringkasan dashboard. Butuh sesi. `curl` tanpa cookie masuk menerima HTTP `401`, jadi buka `http://localhost:3000/api/dashboard/overview` di browser yang sudah masuk.

Jawaban (dipotong):

```json
{
  "ok": true,
  "data": {
    "generatedAt": "2026-10-28T10:24:05.000Z",
    "summary": {
      "totalSites": 10,
      "totalTanks": 10,
      "criticalTanks": 0,
      "warningTanks": 2,
      "onlineDevices": 0,
      "delayedDevices": 2,
      "offlineDevices": 8,
      "averageIntervalLabel": "2 mnt",
      "syncLabel": "Sinkron 16 mnt lalu"
    },
    "rows": [],
    "priorityRows": [],
    "latestRow": null,
    "healthCards": [],
    "healthSegments": []
  },
  "meta": {
    "storage": {
      "configuredDriver": "mysql",
      "activeDriver": "mysql",
      "isFallback": false,
      "label": "Database MySQL"
    },
    "registry": {
      "configuredDriver": "mysql",
      "activeDriver": "mysql",
      "isFallback": false,
      "label": "Registry MySQL"
    }
  }
}
```

- `data` adalah isi dashboard, dengan satu entri di `rows` untuk setiap tangki.
- `hasUnusualReading` di sebuah entri bernilai `true` bila bacaan terbarunya [tidak wajar](domain-model.md#bacaan-tidak-wajar). `status`-nya lalu `warning`, atau `offline` bila perangkatnya offline. `fillPercent`, `volumeLiter`, dan `runtimeHour` tetap berisi angka yang tersimpan, tetapi tidak boleh ditampilkan sebagai isi tangki.
- `meta.storage` menunjukkan apakah bacaannya berasal dari MySQL atau dari memori, dan `meta.registry` menunjukkan hal yang sama untuk daftar lokasi, tangki, dan perangkat.
- Dengan MySQL yang belum punya bacaan, jawabannya tetap dari MySQL. Lokasi di registry tampil tanpa bacaan.
- Dengan MySQL, snapshot terbaru sebuah perangkat dan entri terbarunya di riwayat dibandingkan, dan yang `receivedAt`-nya lebih baru dipakai.

## GET /api/tanks/[tankId]

Mengembalikan detail satu tangki. Butuh sesi. Contoh: `http://localhost:3000/api/tanks/tank-tph-main`.

Jawabannya memuat:

- nama dan nama teknis tangki;
- lokasinya;
- statusnya;
- volume dalam liter;
- isi dalam persen;
- sisa jam;
- pengaturan sensor;
- data terbaru;
- `unusualReading`: `null` untuk bacaan biasa. Untuk [bacaan tidak wajar](domain-model.md#bacaan-tidak-wajar) isinya ukuran asli sensor (`measuredDistanceCm`, `null` bila tidak dikirim) dan jarak dari sensor ke garis tangki penuh (`fullLineDistanceCm`);
- riwayat singkat;
- posisinya di peta.

Bila `tankId`-nya tidak ada, jawabannya HTTP `404`:

```json
{
  "ok": false,
  "error": "Tangki tidak ditemukan."
}
```

## GET /api/tanks/[tankId]/readings

Mengembalikan bacaan terbaru satu tangki, paling banyak 24. Butuh sesi. Contoh: `http://localhost:3000/api/tanks/tank-tph-main/readings`.

- Dengan MySQL, satu entri adalah ringkasan 5 menit: setiap nilainya rata-rata dalam waktu itu.
- `measuredAt` dan `receivedAt` memakai UTC (waktu universal, format ISO). `timeLabel` adalah waktu Jakarta.
- `status` bernilai `critical` di bawah 15%, `low` di bawah 30%, dan selebihnya `received`.
- Tanpa bacaan sama sekali, jawabannya HTTP `404` dengan `Riwayat tangki tidak ditemukan.`.
- Parameter `range` (biasanya `24h`) hanya muncul kembali di jawaban. Parameter itu **tidak** menyaring apa pun.

Jawaban:

```json
{
  "ok": true,
  "data": {
    "tankId": "tank-tph-main",
    "range": "24h",
    "items": [
      {
        "measuredAt": "2026-10-25T04:54:33.000Z",
        "receivedAt": "2026-10-25T04:54:33.502Z",
        "timeLabel": "11.54",
        "sensorDistanceCm": 24,
        "fuelHeightCm": 126,
        "volumeLiter": 4200,
        "fillPercent": 84,
        "runtimeHour": 168,
        "status": "received"
      }
    ]
  }
}
```

## GET /api/tanks/[tankId]/readings/daily

Memberikan seluruh riwayat satu tangki sebagai satu rata-rata per tanggal menurut waktu Jakarta, mulai dari bacaan pertama. Butuh sesi. Tombol **Semua** di grafik memakainya.

```json
{
  "ok": true,
  "data": {
    "generatedAt": "2026-12-22T18:45:00.000Z",
    "items": [
      {
        "receivedAt": "2026-06-30T17:00:00.000Z",
        "sampleCount": 4320,
        "volumeLiter": 812.4
      }
    ],
    "tankId": "tank-tph-main"
  }
}
```

- `receivedAt` adalah awal tanggal itu (pukul 00.00 di Jakarta) dalam UTC, dan `sampleCount` jumlah bacaan pada tanggal itu.
- Tanggal tanpa bacaan tidak punya entri. Tangki tanpa bacaan memberi daftar kosong.
- Tangki yang tidak dikenal memberi HTTP `404`.

## GET /api/tanks/[tankId]/readings/export

Mengunduh bacaan satu tangki sebagai berkas CSV (tabel yang bisa dibuka di Excel). Butuh sesi.

| `range` | Periode, sama dengan grafiknya                               | Baris                               |
| ------- | ------------------------------------------------------------ | ----------------------------------- |
| `day`   | 24 jam terakhir. Ini yang dipakai bila `range` tidak diisi   | Satu untuk setiap 5 menit           |
| `week`  | 7 tanggal terakhir menurut waktu Jakarta, termasuk hari ini  | Satu untuk setiap 5 menit           |
| `month` | 30 tanggal terakhir menurut waktu Jakarta, termasuk hari ini | Satu untuk setiap 5 menit           |
| `all`   | Semuanya sejak bacaan pertama                                | Satu rata-rata untuk setiap tanggal |

Nama lain ini juga berlaku: `1d`, `24h`, `daily`, dan `harian` untuk `day`; `7d`, `weekly`, dan `mingguan` untuk `week`; `30d`, `monthly`, dan `bulanan` untuk `month`; `semua` untuk `all`.

**Periodenya berakhir sekarang**, bukan di bacaan terbaru. Bila perangkat sudah diam seminggu, berkas untuk `day` hanya berisi baris nama kolom.

Berkas untuk `all` punya 4 kolom: tanggal, volume rata-rata, persentase rata-rata, dan jumlah bacaan. Berkas lainnya punya 28 kolom dengan nama Indonesia. Isinya waktu dalam UTC dan waktu Jakarta, nilai-nilainya, resolusi, batas setiap 5 menit, jumlah bacaan, serta volume dan persen terendah dan tertinggi. Nilai utama satu baris 5 menit adalah rata-ratanya. Bacaan tunggal yang lama tampil berdampingan dengan baris 5 menit, dengan resolusi `raw`. Nama berkasnya memuat lokasi, tangki, rentang, dan tanggalnya:

```text
solartank_contoh-a_tangki-utama_reading_7-hari_2026-07-01_sampai_2026-07-07.csv
```

Tangki yang tidak dikenal menghasilkan HTTP `404`. `range` yang tidak dikenal menghasilkan HTTP `400`:

```json
{
  "ok": false,
  "error": "Range export tidak dikenal. Gunakan day, week, month, atau all."
}
```

## POST /api/ingest

Menerima bacaan dari perangkat, simulator, atau skrip uji. **Ini kontrak perangkat v1. Kontrak ini dibekukan**: alamat, header, cara membaca isinya, kode status, dan jawabannya tidak boleh berubah. Tes `ingest-route-contract.test.ts` menguncinya. Cara isinya diperiksa dan dirapikan dijelaskan di [Cara bacaan masuk](device-ingestion.md).

Header:

```http
Content-Type: application/json
X-Device-Id: demo-tph-01
X-Api-Key: demo-tph-key
```

`X-Device-Key` juga berlaku sebagai pengganti `X-Api-Key`.

Tentang kuncinya:

- setiap perangkat contoh punya kuncinya sendiri untuk pengembangan;
- kunci bersama `local-development-key` hanya untuk pekerjaan lokal;
- untuk hal yang lebih dekat ke pilot, matikan kunci bersama: `SOLAR_TANK_ALLOW_GLOBAL_DEVICE_KEY_FALLBACK="false"`.

Contoh pendek. Simpan ini sebagai `reading.json`:

```json
{
  "device": "demo-tph-01",
  "ts": 0,
  "distance": 40.5,
  "voltage": 3.86,
  "raw": {
    "H_cm": 109.5,
    "volume": 3650,
    "percent": 73,
    "wifi_rssi": -55
  }
}
```

Kirim ke **backend**:

```sh
curl -X POST http://127.0.0.1:3001/api/ingest -H "Content-Type: application/json" -H "X-Device-Id: demo-tph-01" -H "X-Api-Key: demo-tph-key" --data "@reading.json"
```

Jawaban (HTTP `201`):

```json
{
  "ok": true,
  "data": {
    "readingId": "reading-device-tph-main-1797923033508",
    "deviceId": "demo-tph-01",
    "deviceInternalId": "device-tph-main",
    "tankId": "tank-tph-main",
    "receivedAt": "2026-12-22T07:03:53.508Z",
    "measuredAt": "2026-12-22T07:03:53.508Z",
    "sensorDistanceCm": 40.5,
    "fuelHeightCm": 109.5,
    "volumeLiter": 3650,
    "fillPercent": 73,
    "runtimeHour": 146,
    "batteryVolt": 3.86,
    "rssiDbm": -55,
    "configStatus": "normal",
    "needsReview": false,
    "warnings": [
      "Volume dari device berbeda lebih dari 5% kapasitas terhadap hitungan backend."
    ],
    "storage": "mysql",
    "provisioned": false,
    "activated": false
  }
}
```

Peringatannya mengatakan bahwa volume dari perangkat berbeda lebih dari 5% kapasitas dari hitungan backend. Bacaannya tetap disimpan.

Dengan MySQL, satu bacaan memperbarui snapshot terbaru dan ringkasan 5 menit dalam satu transaksi. Jawaban `201` baru dikirim setelah keduanya tersimpan.

Perangkat sungguhan juga mengirim pengaturan tangkinya, misalnya:

```json
{
  "device": "pilot-contoh-a-01",
  "tank_shape": "rectangular",
  "capacity_liter": 540,
  "length_cm": 150,
  "width_cm": 60,
  "height_cm": 60,
  "sensor_mount_height_cm": 10,
  "consumption_liter_per_hour": 25,
  "distance": 10.2,
  "voltage": 3.7,
  "raw": {
    "local_H_cm": 49.8,
    "local_volume_l": 448.2,
    "local_percent": 83,
    "wifi_rssi": -54
  }
}
```

Firmware juga mengirim nama lokasi, wilayahnya (**Regional**, **Wilayah**, dan area), dan koordinatnya. Untuk perangkat terdaftar server **tidak** memakainya: semuanya selalu diambil dari registry. Jadi salah ketik di perangkat tidak bisa memindahkan lokasi ke wilayah lain.

`provisioned` bernilai `true` bila kiriman ini membuat perangkat baru secara otomatis. `activated` bernilai `true` bila kiriman ini mengaktifkan perangkat dari pengajuan yang disetujui.

Nilai `storage`:

| Nilai    | Arti                              |
| -------- | --------------------------------- |
| `memory` | Bacaan hanya disimpan di memori   |
| `mysql`  | Bacaan disimpan di database MySQL |

Nilai `configStatus` menunjukkan apakah pengaturan tangki di kiriman cocok dengan registry:

| Nilai                     | Arti                                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------- |
| `normal`                  | Kiriman tidak membawa pengaturan tangki, atau pengaturannya cocok dengan registry     |
| `minor_config_difference` | Ada beda kecil; pengaturan dari kiriman tetap dipakai                                 |
| `config_mismatch`         | Ada beda besar; server memakai registry, dan `needsReview` bernilai `true`            |
| `invalid_config`          | Pengaturannya tidak valid; server memakai registry, dan `needsReview` bernilai `true` |

Nilai `needs_review` ada di tipe data, tetapi sekarang tidak pernah dihasilkan server.

### Galat /api/ingest

| Status | Penyebab                                                                                                                                         |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `400`  | `X-Device-Id` tidak ada, isinya bukan objek JSON yang valid, nama di isi berbeda dari header, atau data untuk perangkat otomatis kurang          |
| `401`  | Kunci perangkat tidak ada atau salah, atau kunci untuk membuat perangkat otomatis salah                                                          |
| `403`  | Perangkat tidak aktif, paketnya belum diunduh, atau paket atau aksesnya sudah tidak berlaku                                                      |
| `404`  | Perangkat tidak terdaftar, atau tidak punya tangki                                                                                               |
| `405`  | Method selain `POST`                                                                                                                             |
| `429`  | Lebih dari 120 kiriman per menit untuk satu perangkat dan alamat (hanya dengan MySQL). Header `Retry-After` menyebut berapa detik harus menunggu |
| `500`  | Bacaan gagal disimpan, registry gagal dibaca, atau perangkat gagal dibuat otomatis                                                               |

Contoh:

```json
{
  "ok": false,
  "error": "Device key tidak valid."
}
```

## Pemeliharaan perangkat

Alamat ini baru ada sejak rilis 0.5.0 dan hanya untuk firmware v2. Semuanya membutuhkan MySQL; dengan penyimpanan di memori jawabannya HTTP `503`. Pada 22 Desember 2026 satu ESP8266 sungguhan memakai semuanya dengan server uji: alat itu mengambil pengaturan baru, lalu mengunduh dan memasang satu pembaruan program. [Firmware v2](firmware-v2.md) menjelaskan alur lengkapnya.

Kedua alamat perangkat memakai header yang sama dengan `/api/ingest`: `X-Device-Id` dan `X-Api-Key` (atau `X-Device-Key`).

**`POST /api/device-maintenance/check-in`** membaca dan mengembalikan teks biasa, satu `name=value` per baris, paling besar 2.048 byte.

| Arah                   | Nama                                                                                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Perangkat, wajib       | `release`, `profile`, `remote_ota` (`0` atau `1`), `sample_sec`, `heartbeat_sec`, `change_percent`                                                                                   |
| Perangkat, bila sesuai | `change_liter`, `config_id`, `config_rejected` dengan `config_reason`, `update_installed`, `update_failed` dengan `update_reason` dan, untuk alasan yang lebih baru, `update_detail` |
| Server, selalu         | `ftm_check_in=1`, `check_in_sec` (biasanya `3600`)                                                                                                                                   |
| Server, setelan baru   | `config_id`, `sample_sec`, `heartbeat_sec`, `change_percent`                                                                                                                         |
| Server, program baru   | `update_id`, `update_release`, `update_size`, `update_sha256`, `update_profile`, `update_device`, `update_chunk`, `update_layout`                                                    |

Server hanya menerima setelan di dalam batas ini: mengukur setiap 5 sampai 300 detik, tanda hidup setiap 30 sampai 600 detik dan minimal 2 kali interval ukur, dan ambang perubahan 1,0 sampai 20,0 persen kapasitas.

**`GET /api/device-maintenance/firmware?update=<id>&offset=<byte>&length=<byte>`** mengembalikan satu potongan program untuk perangkat ini, paling besar 16.384 byte. Header `X-Ftm-Image-Size` menyebut ukuran seluruh programnya.

**`POST /api/device-maintenance/images`** untuk admin di situs web, lewat aplikasi web. Isinya formulir dengan berkas `image` dan isian `requestId`, `release`, `sha256`, dan `csrfToken`. Server memeriksa ukurannya (paling besar 1 MB), nilai SHA-256 (sidik jari berkas), tanda tangannya, dan bahwa programnya dibuat khusus untuk perangkat ini.

| Status | Penyebab                                                                                         |
| ------ | ------------------------------------------------------------------------------------------------ |
| `400`  | Laporan, potongan, atau program yang diunggah tidak valid                                        |
| `401`  | Kunci perangkat salah, atau belum ada yang masuk                                                 |
| `403`  | Perangkat tidak aktif, penggunanya bukan admin, atau halamannya sudah terlalu lama (`csrfToken`) |
| `404`  | Pembaruan ini tidak ada untuk perangkat itu                                                      |
| `409`  | Pembaruannya tidak sedang berjalan, atau perangkat atau servernya belum siap                     |
| `413`  | Laporan atau programnya terlalu besar                                                            |
| `416`  | Potongannya di luar ukuran program                                                               |
| `429`  | Lebih dari 20 laporan atau 90 potongan per menit untuk satu perangkat dan alamat                 |
| `500`  | Server gagal membaca atau menyimpan sesuatu                                                      |
| `503`  | Penyimpanannya bukan MySQL, atau pengaturan di server belum lengkap                              |

## GET /api/device-packages/download

Mengunduh paket firmware (ZIP) dengan token dari email:

```text
/api/device-packages/download?token=<token>
```

- Hanya berfungsi dengan MySQL; dengan penyimpanan di memori jawabannya HTTP `503`.
- Berhasil: HTTP `200`, `Content-Type: application/zip`, `Cache-Control: no-store`, dan `X-Content-Type-Options: nosniff`.
- Gagal, dengan jawaban `{ "error": "..." }`: `400` tokennya tidak valid, `404` paketnya tidak ada, `410` tautannya sudah tidak berlaku atau kedaluwarsa, `429` jatah unduhannya habis, `500` paketnya tidak bisa dibuka, `503` databasenya belum siap. Orang yang membuka tautannya di browser (`Accept: text/html`) mendapat halaman kecil dengan status yang sama, yang menjelaskan langkah berikutnya.
- Tautan yang kedaluwarsa hanya mengakhiri paket yang belum pernah diunduh siapa pun. Paket yang sudah diunduh tetap berlaku, karena teknisi mungkin sudah memasangnya, dan alatnya mungkin sebentar lagi mengirim untuk pertama kali.

## POST /api/device-packages/admin-download

Mengunduh paket terbaru yang masih berguna dari sebuah pengajuan, untuk admin. Hanya untuk admin, dengan formulir berisi `requestId` dan `csrfToken`.

- Memakai `POST`, karena unduhan juga menandai paketnya terunduh; server baru menerima kunci di dalam paket sesudah itu. Tidak ada token di alamat atau di riwayat browser.
- Tautan di email tetap berlaku, dan jumlah unduhannya tidak berubah.
- Paket yang siap, sudah diunduh, atau sudah terpasang bisa diunduh. Paket yang sudah terpasang berguna bila alatnya harus diprogram ulang. Setelah pencabutan, penolakan, atau tautan yang kedaluwarsa, jawabannya HTTP `404`.
- Unduhannya dicatat di riwayat pengajuan, beserta admin yang melakukannya.
- Bentuk jawaban gagalnya sama seperti di atas, ditambah `401` tanpa sesi, `403` untuk orang yang bukan admin atau dengan `csrfToken` yang salah, dan `400` tanpa `requestId`.

## Helpdesk

- `POST /api/helpdesk/session` membuka sesi untuk jendela bantuan, atau melanjutkannya bila `sessionToken` dikirim. Jawabannya memuat sesi dan tokennya.
- `GET /api/helpdesk/messages?sessionToken=<token>` membaca pesan satu sesi. Tanpa token jawabannya HTTP `400`; dengan token yang tidak dikenal HTTP `404`, dan tidak ada sesi yang dibuat.
- `POST /api/helpdesk/messages` mengirim `message` (paling panjang 1.500 karakter) dengan `sessionToken`. Tanpa token, sesi baru dibuka. Pesan kosong atau sesi yang sudah ditutup menghasilkan HTTP `400` dengan penjelasannya.
- Ketiganya publik, juga untuk orang yang tidak bisa masuk. Sesi yang dibuka orang yang sudah masuk hanya diberikan kepada orang itu; bagi orang lain tokennya dianggap tidak dikenal.

## Akun

Isi permintaannya:

| Alamat                      | Isian                                                                                                                                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `login`                     | `identity` (email atau nama pengguna), `password`                                                                                                                        |
| `login/verify-otp`          | `challengeId` (dari jawaban `login`), `code` (6 angka)                                                                                                                   |
| `register-request`          | `fullName`, `username`, `email`, `phone` (nomor seluler Indonesia), `password`, `confirmPassword`, `requestedRole` (`user` atau `admin`), `accessReason`, `captchaToken` |
| `email/resend-verification` | `identity`, `captchaToken`                                                                                                                                               |
| `password/forgot`           | `identity`, `captchaToken`                                                                                                                                               |
| `password/reset`            | `token`, `password`, `confirmPassword`                                                                                                                                   |
| `password/change`           | `currentPassword`, `password`, `confirmPassword`                                                                                                                         |
| `sessions/revoke`           | `sessionId`                                                                                                                                                              |

Yang perlu diketahui:

- Kata sandi baru panjangnya 10 sampai 256 karakter, dengan minimal satu huruf dan satu angka.
- `login` menjawab `{ "requiresOtp": true, "challengeId": "...", "delivery": "email" }` untuk admin. Kodenya dikirim lewat email lalu diperiksa di `login/verify-otp`. Untuk user, dan untuk admin bila kode sekali pakai dimatikan, jawabannya `{ "requiresOtp": false, "redirectTo": "/dashboard" }`.
- Sesinya berupa cookie dengan sifat `httpOnly`, yang tidak bisa dibaca skrip di halaman.
- `register-request`, `password/forgot`, dan `email/resend-verification` bisa dilindungi Turnstile (`AUTH_CAPTCHA_PROVIDER="turnstile"`). Buktinya dikirim sebagai `captchaToken`.
- `password/forgot` dan `email/resend-verification` memberi jawaban yang sama, baik akunnya ada maupun tidak.
- Server memeriksa peran untuk setiap halaman dan aksi admin. Menyembunyikan tombol bukan pengamannya.
- `PUT /api/auth/me/photo` menerima fotonya langsung sebagai isi permintaan (`Content-Type: image/jpeg`). Halamannya sudah memotongnya menjadi 320 x 320 piksel; selain itu ditolak dengan `400`, `413`, atau `415`. Karena browser menggambar ulang fotonya, data tersembunyi di berkas aslinya, misalnya tempat pemotretan, tidak sampai ke server.
- `GET /api/auth/photos/{userId}?v=<versi>` boleh disimpan browser, karena foto baru punya versi baru dan berarti alamat baru. Foto orang lain menghasilkan `404`, sama seperti foto yang tidak ada.
- Token untuk mereset kata sandi, mengonfirmasi email, dan menghubungkan Telegram hanya berlaku sekali dan disimpan sebagai hash.
- Gagal masuk menghasilkan HTTP `401`, isi yang salah `400`, pendaftaran yang ditutup `403`, terlalu banyak percobaan `429`, dan Telegram yang belum diatur `503`.

Untuk masuk dengan `curl`, simpan `{ "identity": "admin@example.test", "password": "YOUR_PASSWORD" }` sebagai `login.json`. Header `Origin` wajib ada:

```sh
curl -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" -H "Origin: http://localhost:3000" --data "@login.json"
```

Contoh untuk `register-request`. Nomor teleponnya harus nomor seluler Indonesia:

```json
{
  "fullName": "Operator Contoh",
  "username": "operator_1",
  "email": "operator@example.com",
  "phone": "081234567890",
  "password": "YOUR_PASSWORD",
  "confirmPassword": "YOUR_PASSWORD",
  "requestedRole": "user",
  "accessReason": "STO Contoh A",
  "captchaToken": "token-turnstile"
}
```

## Batas jumlah permintaan

Permintaan di atas batas menerima HTTP `429`. Header `Retry-After` menyebut berapa detik harus menunggu. Batas ini membutuhkan MySQL.

| Alamat                                | Batas            | Dihitung untuk       |
| ------------------------------------- | ---------------- | -------------------- |
| `/api/ingest`                         | 120 per menit    | perangkat dan alamat |
| `/api/device-maintenance/check-in`    | 20 per menit     | perangkat dan alamat |
| `/api/device-maintenance/firmware`    | 90 per menit     | perangkat dan alamat |
| `/api/auth/login`                     | 8 dalam 15 menit | alamat dan akun      |
| `/api/auth/login/verify-otp`          | 8 dalam 15 menit | satu percobaan masuk |
| `/api/auth/register-request`          | 5 per jam        | alamat               |
| `/api/auth/password/forgot`           | 5 per jam        | alamat dan akun      |
| `/api/auth/email/resend-verification` | 5 per jam        | alamat dan akun      |
| `/api/auth/password/reset`            | 8 per jam        | alamat               |
| `/api/auth/password/change`           | 8 per jam        | pengguna             |
| `/api/auth/me/photo` (menyimpan)      | 20 per jam       | pengguna             |
| `/api/auth/telegram/bind/start`       | 5 per jam        | pengguna             |
| `/api/helpdesk/session`               | 60 per jam       | alamat               |
| `/api/helpdesk/messages` (mengirim)   | 30 per jam       | alamat               |

## Tentang versi

Hanya `/api/ingest` yang merupakan kontrak tetap (kontrak perangkat v1). Alamat lainnya dipakai untuk pengembangan dan pilot, dan masih bisa berubah. Alamat-alamat itu bukan janji permanen untuk perangkat di seluruh negeri.

Sebelum produksi penuh, ini masih harus ditambah atau dimatangkan:

- halaman untuk mengelola daftar lokasi, tangki, dan perangkat;
- aturan versi API, sebelum banyak jenis perangkat dipasang;
- perlindungan di jaringan, di samping batas di aplikasi;
- penggantian kunci perangkat secara berkala;
- latihan pemulihan database secara rutin;
- SMTP dan Turnstile untuk produksi.

# Cara bacaan masuk

[English](../device-ingestion.md) | **Bahasa Indonesia**

> **Dicocokkan dengan kode di branch `dev` pada 22 Desember 2026.** Kontrak perangkat v1 (alamat, header, bentuk kiriman, dan jawabannya) dibekukan dan dikunci tes `ingest-route-contract.test.ts`.

Halaman ini menjelaskan cara data dari perangkat atau simulator masuk ke FTM: apa isi kirimannya, bagaimana diperiksa dan dirapikan, dan cara mencobanya.

## Konsep dasar

Sensor tidak mengukur liter. Sensor mengukur jarak, dan semua yang lain dihitung dari situ:

```text
jarak ke permukaan solar
  -> tinggi solar
  -> volume dalam liter
  -> isi dalam persen
  -> sisa jam
  -> status
```

Firmware di perangkat sudah menghitung tinggi, liter, dan persennya. Semuanya dikirim bersama jaraknya dan pengaturan tangkinya. FTM mencocokkannya dengan hitungannya sendiri, dan sisa jam selalu dihitung FTM. [Model domain dan perhitungan](domain-model.md) memuat rumusnya.

## Alamat dan header

```http
POST /api/ingest
```

Perangkat mengirim ke **backend**. Di komputer sendiri itu `http://127.0.0.1:3001`. Aplikasi web (`http://localhost:3000`) tidak menerima bacaan dan menjawab HTTP `404`.

Header wajib:

```http
Content-Type: application/json
X-Device-Id: demo-tph-01
X-Api-Key: demo-tph-key
```

Sebagai pengganti `X-Api-Key` boleh dipakai:

```http
X-Device-Key: demo-tph-key
```

Data contoh berisi empat perangkat. Kuncinya hanya untuk pekerjaan lokal:

| Perangkat     | Kunci          | Tangki          |
| ------------- | -------------- | --------------- |
| `demo-tph-01` | `demo-tph-key` | `tank-tph-main` |
| `demo-nja-01` | `demo-nja-key` | `tank-nja-main` |
| `demo-jto-01` | `demo-jto-key` | `tank-jto-main` |
| `demo-skp-01` | `demo-skp-key` | `tank-skp-main` |

Ada juga kunci bersama, `local-development-key`, untuk percobaan awal. Kunci itu hanya berlaku selama `SOLAR_TANK_ALLOW_GLOBAL_DEVICE_KEY_FALLBACK` bukan `false`. Untuk hal yang lebih dekat ke pilot, pakai satu kunci per perangkat dan isi pengaturan itu dengan `false`.

## Isi kiriman

Bentuk pendeknya:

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

| Isian           | Arti                                                                                                                                |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `device`        | Nama perangkat                                                                                                                      |
| `ts`            | Waktu pengukuran; `0` berarti: pakai waktu server                                                                                   |
| `distance`      | Tinggi **ruang kosong** dalam cm: dari garis tangki penuh ke permukaan solar. `0` berarti penuh, tetapi hanya dengan bukti di bawah |
| `voltage`       | Tegangan perangkat                                                                                                                  |
| `raw.H_cm`      | Tinggi solar dalam cm                                                                                                               |
| `raw.volume`    | Volume dalam liter                                                                                                                  |
| `raw.percent`   | Isi dalam persen                                                                                                                    |
| `raw.wifi_rssi` | Kekuatan sinyal Wi-Fi dalam dBm; makin dekat ke 0 makin baik                                                                        |

Sensor biasanya tergantung sedikit di atas garis tangki penuh. Firmware mengurangkan bagian ini dari jarak yang terukur sebelum mengirim `distance`. Ukuran aslinya dikirim sebagai `raw.distance_raw_cm`. FTM menyimpannya dan tidak menghitung isi tangki dengannya, tetapi ukuran itu menjadi bukti bahwa tangki dengan jarak `0` memang penuh. Tanpa bukti ini halaman menampilkan tanda **Bacaan tidak wajar**, bukan tangki penuh ([aturannya](domain-model.md#bacaan-tidak-wajar)). Jadi perangkat dengan program sendiri sebaiknya juga mengirim `raw.distance_raw_cm`, beserta `sensor_mount_height_cm`.

Tentang waktunya:

- Bila firmware tahu waktu yang benar, firmware mengirim `measuredAt` atau `ts_iso` dalam format ISO dan UTC (waktu universal).
- Bila hanya punya waktu Unix (detik sejak 1970), firmware mengirim `ts` dalam detik atau milidetik.
- Bila waktu perangkatnya belum bisa dipercaya, firmware mengirim `ts: 0`, dan server memakai waktu saat kirimannya tiba.
- Bila waktunya tidak valid, atau berselisih lebih dari 24 jam dari waktu server, server memakai waktunya sendiri dan menambahkan peringatan di `warnings`.
- Dashboard menampilkan waktu Jakarta. API dan database selalu memakai UTC, supaya waktunya sama di setiap server.

Perangkat sungguhan mengirim jauh lebih banyak. Isian terpentingnya:

```json
{
  "device": "pilot-contoh-a-01",
  "ts": 1780000000,
  "tank_shape": "rectangular",
  "capacity_liter": 540,
  "length_cm": 150,
  "width_cm": 60,
  "height_cm": 60,
  "sensor_mount_height_cm": 10,
  "low_level_percent": 30,
  "critical_level_percent": 15,
  "consumption_liter_per_hour": 25,
  "distance": 10.2,
  "distance_cm": 10.2,
  "voltage": 3.7,
  "rssi": -54,
  "raw": {
    "local_H_cm": 49.8,
    "local_volume_l": 448.2,
    "local_percent": 83,
    "wifi_rssi": -54
  }
}
```

`sensor_mount_height_cm` adalah jarak dari sensor ke garis tangki penuh ([acuan sensor](domain-model.md#acuan-sensor)). Perangkat sudah mengurangkannya dari `distance_cm`.

**Registry yang menentukan siapa dan di mana sebuah perangkat.** Registry adalah daftar lokasi, tangki, dan perangkat milik FTM sendiri. Pengaturan tangki di kiriman hanya dibandingkan dengannya. Bila jauh berbeda, jawabannya memuat `needsReview: true`, dan halaman untuk admin menunjukkan bahwa ada yang perlu dilihat.

Firmware juga mengirim nama lokasi, wilayahnya (**Regional**, **Wilayah**, dan area), koordinatnya, dan alamat jaringan lokal perangkat. Untuk perangkat terdaftar FTM tidak memakainya. Wilayah dan titik di peta selalu diambil dari registry. Koordinat di kiriman pun diketik manual ke dalam programnya: perangkatnya tidak punya GPS. Jadi nilai yang salah di firmware tidak bisa memindahkan lokasi.

## Yang diperiksa FTM

Dengan urutan ini:

1. jumlah kiriman: lebih dari 120 per menit untuk satu perangkat dan alamat menghasilkan HTTP `429` (hanya dengan MySQL);
2. isinya JSON yang valid;
3. header `X-Device-Id` dan `X-Api-Key` (atau `X-Device-Key`) ada;
4. isinya sebuah objek JSON;
5. perangkatnya terdaftar. Perangkat yang sudah disetujui tetapi belum pernah mengirim diaktifkan pada saat ini, bila kuncinya benar. Perangkat lain yang tidak dikenal hanya dibuat otomatis bila itu dinyalakan dan header `X-Provisioning-Key` berisi kunci yang benar;
6. perangkatnya aktif;
7. kuncinya cocok dengan hash kunci perangkat yang tersimpan, kunci baru dari ganti firmware yang sudah disiapkan, atau kunci bersama untuk pengembangan bila masih diizinkan;
8. nama perangkat di isi sama dengan di header;
9. perangkatnya punya tangki.

Sesudah itu angkanya dirapikan. Pengaturan tangki yang terlalu berbeda dari registry tidak dipakai. Kode status semua kegagalan ada di [kontrak API](api-contract.md#galat-apiingest).

Tiga hal ditulis apa adanya, karena tes sengaja menguncinya:

- Kiriman **tanpa jarak** diterima. Jaraknya dihitung **0 cm**, jadi isi yang tersimpan 100%. Ada peringatan di `warnings`, tetapi kirimannya tidak ditolak. Hal yang sama terjadi pada jarak negatif. Halaman tidak menampilkan tangki seperti ini sebagai penuh, tetapi menandai bacaannya [tidak wajar](domain-model.md#bacaan-tidak-wajar).
- Perangkat yang disetujui diaktifkan di langkah 5, jadi sebelum isinya diperiksa. Kiriman pertama dengan nama yang salah di isinya ditolak, tetapi perangkatnya aktif sejak saat itu.
- Kiriman yang **tiba paling akhir** ditampilkan sebagai keadaan sekarang, walaupun diukur lebih awal.

## Yang disimpan FTM

Dengan MySQL, satu transaksi menulis dua hal: snapshot terbaru perangkat untuk tampilan langsung, dan ringkasan 5 menit untuk riwayat. Satu baris ringkasan berisi rata-rata, nilai terendah dan tertinggi, dan jumlah bacaan. Waktu saat server menerima kiriman menentukan 5 menitnya. Bila perangkat mengirim pengukuran yang sama sekali lagi, karena tidak mendapat jawaban, ringkasannya hanya menghitungnya sekali.

Kiriman terakhir sebuah perangkat disimpan lengkap di snapshot. Kiriman lengkap itu tidak disimpan lagi untuk setiap baris riwayat.

Untuk pengembangan, yang biasa dipakai adalah penyimpanan di memori. Semuanya dilupakan saat programnya berhenti.

## Mencoba dengan simulator

Nyalakan backend (`pnpm dev:backend`), seperti di [README](../../README.id.md#menjalankan-secara-lokal). Simulator mengirim ke `http://127.0.0.1:3001`. Bila backend-mu memakai port lain, tambahkan `--base-url` dengan alamatnya.

Satu bacaan:

```sh
pnpm simulate:device --once
```

Tangki yang hampir kosong:

```sh
pnpm simulate:device --critical --once
```

Perangkat lain:

```sh
pnpm simulate:device --device demo-nja-01 --once
```

Bacaan dengan tanda **Bacaan tidak wajar**, karena simulator mengirim jarak 0 tanpa ukuran asli sensor:

```sh
pnpm simulate:device --start-percent 100 --once
```

Semua pilihannya (juga tampil dengan `--help`):

| Pilihan            | Bila tidak diisi        | Arti                                                                                                                          |
| ------------------ | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `--base-url`       | `http://127.0.0.1:3001` | Alamat backend, bukan alamat aplikasi web                                                                                     |
| `--endpoint`       | `/api/ingest`           | Path alamatnya                                                                                                                |
| `--device`         | `demo-tph-01`           | Nama perangkat                                                                                                                |
| `--key`            | kunci contohnya         | Kunci perangkat; juga dibaca dari `SOLAR_TANK_DEVICE_KEY`                                                                     |
| `--interval-ms`    | `5000`                  | Milidetik di antara dua bacaan                                                                                                |
| `--start-percent`  | `84`                    | Isi tangki di awal                                                                                                            |
| `--step-percent`   | `1.5`                   | Berapa isinya turun setiap bacaan                                                                                             |
| `--min-percent`    | `5`                     | Isinya tidak turun di bawah ini                                                                                               |
| `--capacity-liter` | `5000`                  | Kapasitas tangki                                                                                                              |
| `--tank-height-cm` | `150`                   | Tinggi (atau diameter) tangki yang dipakai simulator untuk menghitung. Nama lamanya, `--sensor-height-cm`, tetap bisa dipakai |
| `--battery`        | `3.86`                  | Tegangan                                                                                                                      |
| `--rssi`           | `-55`                   | Kekuatan sinyal Wi-Fi                                                                                                         |
| `--once`           | mengirim terus          | Mengirim satu bacaan lalu berhenti                                                                                            |
| `--critical`       |                         | Mulai dari 9% dan tetap di sana                                                                                               |

## Mencoba format perangkat sungguhan

Skrip uji mengirim satu kiriman dengan format perangkat sungguhan, tanpa perangkatnya. Untuk komputer sendiri:

```sh
pnpm pilot:smoke --device demo-tph-01 --key demo-tph-key --allow-config-review
```

Tangki di kiriman ini berbeda dari tangki perangkat contoh, jadi `needsReview: true` di jawabannya wajar. Pilihan `--allow-config-review` membuat skrip menganggapnya berhasil. Skrip mengharapkan penyimpanannya MySQL; dengan penyimpanan di memori, tambahkan `--expect-storage memory`.

Hanya pemelihara yang berwenang yang menjalankan skrip ini ke alamat pilot, dengan perangkat yang memang disepakati untuk tes.

Untuk melihat kirimannya tanpa mengirim:

```sh
pnpm pilot:smoke --dry-run
```

Bila tesnya gagal:

| Jawaban             | Arti                                                                    |
| ------------------- | ----------------------------------------------------------------------- |
| `401`               | Kuncinya salah, atau hash-nya di registry tidak cocok                   |
| `404`               | Perangkatnya tidak ada di registry, atau alamatnya alamat aplikasi web  |
| `429`               | Terlalu banyak kiriman dalam satu menit                                 |
| `500`               | Bacaannya gagal disimpan, misalnya karena MySQL mati                    |
| `needsReview: true` | Kirimannya tersimpan, tetapi pengaturan tangkinya berbeda dari registry |

## Yang sudah tetap dan yang belum

Sudah tetap (keadaan per 22 Desember 2026):

- bentuk kiriman dan alamat `/api/ingest` (kontrak perangkat v1). Firmware v1 dan firmware v2 sama-sama memakainya;
- satu kunci per perangkat, disimpan di database sebagai hash;
- tinggi, volume, dan persen dari perangkat dipakai bila dikirim dan pengaturan tangkinya cocok; kalau tidak, server menghitungnya dari jarak.

Belum final:

- satu jeda kirim yang seragam. Perangkat terpasang mengirim kira-kira setiap 20 detik. Firmware v2 mengukur setiap 20 detik, tetapi hanya mengirim saat ada yang berubah dan selebihnya setiap 2 menit ([firmware v2](firmware-v2.md));
- cara mengalibrasi sensor, dan posisinya di setiap lokasi;
- cara mengganti kunci perangkat yang masih memakai firmware v1, saat perangkatnya ditukar atau kuncinya bocor.

## Keamanan

Jangan pernah menaruh kunci produksi di kode.

Sejak rilis 0.5.0, perangkat aktif bisa sementara punya dua kunci yang berlaku: kunci yang sekarang, dan kunci baru dari ganti firmware yang disiapkan dan paketnya sudah diunduh. Sesudah kiriman pertama dengan kunci baru tersimpan, kunci baru menggantikan yang lama, dan yang lama ditolak dengan HTTP `401`. Alamat, header, isi, kode status, dan jawaban `/api/ingest` tidak berubah. Rinciannya ada di [firmware v2](firmware-v2-packages.md#aturan-kunci-perangkat).

Yang sudah berjalan: hash kunci per perangkat di database, HTTPS, dan batas jumlah kiriman.

Yang masih dibutuhkan produksi:

- kunci bersama dimatikan (`SOLAR_TANK_ALLOW_GLOBAL_DEVICE_KEY_FALLBACK="false"`);
- kunci baru bila perangkat hilang atau kuncinya bocor;
- catatan kiriman yang ditolak atau tidak biasa. Tabelnya sudah ada, tetapi belum ada yang menulis ke sana.

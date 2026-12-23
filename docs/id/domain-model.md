# Model Domain dan Perhitungan

[English](../domain-model.md) | **Bahasa Indonesia**

> **Dicocokkan dengan kode di `src/features/monitoring/domain/` pada 22 Desember 2026.** Angka di contohnya dihitung oleh kode yang sebenarnya. Tes karakterisasi mengunci rumus dan ambangnya.

Halaman ini menjelaskan rumus dan status yang menjadi inti FTM.

## Konsep utama

Sensor mengukur jarak. Yang ingin dilihat orang adalah liter, persen, dan jam. Karena itu FTM menghitung selangkah demi selangkah:

```text
jarak -> tinggi solar -> volume -> persen -> sisa jam -> status
```

Contoh di bawah memakai silinder tidur dengan diameter 150 cm, panjang 283 cm, dan kapasitas 5.000 liter.

## Tinggi solar

`sensorDistanceCm` adalah tinggi ruang kosong: dari garis tangki penuh ke permukaan solar. Server mengurangkannya dari **tinggi terbesar yang mungkin**:

```text
tinggi terbesar = diameterCm   (silinder tidur)
                = heightCm     (tangki balok)
                (bila ukuran itu kosong: sensorMountHeightCm)

fuelHeightCm = tinggi terbesar - sensorDistanceCm
```

Hasilnya dibatasi antara 0 dan tinggi terbesar, lalu dibulatkan ke 2 angka desimal.

Contoh:

```text
sensorDistanceCm = 40.5
fuelHeightCm = 150 - 40.5 = 109.5
```

Bila kiriman membawa tingginya sendiri (misalnya `raw.local_H_cm`), nilai dari perangkat itu yang dipakai; lihat [merapikan kiriman](#merapikan-kiriman).

### Acuan sensor

Sensor sungguhan tergantung di atas garis tangki penuh. Firmware mengurangkan bagian ini sebelum mengirim jaraknya:

```text
jarak yang dikirim = jarak terukur - sensorMountHeightCm
```

Jadi `sensorMountHeightCm` di pengajuan perangkat (isian **Jarak sensor ke garis penuh (cm)** di situs web) adalah **jarak dari sensor ke garis tangki penuh**, bukan tinggi tangkinya. Bila nilainya terlalu besar, tangkinya terlihat lebih penuh dari yang sebenarnya. Karena itu FTM menolak angka yang kosong, 0, di bawah 2 cm, atau tidak lebih kecil dari tinggi (atau diameter) tangki. Mulai setengah tinggi tangki, FTM menerima angkanya tetapi meminta admin memeriksanya. Sampai 22 Desember 2026 isian kosong disimpan sebagai tinggi tangki; halaman perangkat seperti itu sekarang menampilkan peringatan. [Menyambungkan perangkat](connect-a-device.md) menunjukkan cara mengukurnya. Perangkat mengurangkan angkanya sendiri, jadi admin membetulkan angka perangkat yang sudah aktif bersama [paket firmware baru](firmware-v2-packages.md#aturan-jarak-sensor).

## Volume silinder tidur

Di silinder tidur, volume tidak bertambah rata dengan tingginya. Pada seperempat tingginya, tangki contoh berisi 977,71 liter, bukan seperempat dari 5.000.

Rumus luas sebagian lingkaran:

```text
r = jari-jari tangki
h = tinggi solar
L = panjang tangki

area = r^2 * acos((r - h) / r) - (r - h) * sqrt(2*r*h - h^2)
volumeLiter = area * L / 1000
```

Contoh: pada 109,5 cm tangkinya berisi 3.911,61 liter.

Kodenya ada di:

```text
src/features/monitoring/domain/tank-volume.ts
```

## Volume tangki balok

Untuk tangki balok hitungannya lebih sederhana:

```text
volumeLiter = lengthCm x widthCm x fuelHeightCm / 1000
```

Contoh dengan tangki lain:

```text
panjang = 150 cm
lebar   = 60 cm
tinggi solar = 49,8 cm

volume = 150 x 60 x 49,8 / 1000
       = 448,2 liter
```

Dengan kapasitas 540 liter:

```text
448,2 / 540 x 100 = 83%
```

Kedua rumus volume dibulatkan ke 2 angka desimal dan dibatasi antara 0 dan `capacityLiter`.

Perangkat bisa mengirim ukuran tangkinya. FTM tetap membandingkannya dengan registry, supaya perbedaan besar tidak tersembunyi.

## Isi tangki

```text
fillPercent = volumeLiter / capacityLiter * 100   (antara 0 dan 100, 2 angka desimal)
```

Dengan kapasitas 0 atau kurang, isinya 0.

Contoh:

```text
3911,61 / 5000 * 100 = 78,23%
```

## Sisa jam

Sisa jam (disebut _runtime_ di kode) adalah perkiraan: berapa lama solarnya cukup bila genset memakai sebanyak yang diasumsikan setiap jam.

```text
runtimeHour = max(0, volumeLiter) / consumptionLiterPerHour   (2 angka desimal)
```

Bila konsumsi per jamnya 0 atau kurang, tidak ada hasilnya (`null`).

Contoh dengan 25 liter per jam:

```text
3911,61 / 25 = 156,46 jam
```

Kodenya ada di:

```text
src/features/monitoring/domain/runtime.ts
```

### Dari mana konsumsinya

Untuk pengajuan perangkat, server memperkirakan konsumsi dari beban lokasinya:

```text
beban dalam kW = beban dalam kVA x cos phi   (atau beban dalam kW, bila itu yang diisi)
mesin dalam kW = kapasitas mesin dalam kVA x cos phi

consumptionLiterPerHour = kapasitas mesin dalam kVA x (beban dalam kW / mesin dalam kW) x 0,21
```

Contoh: 20 kW dengan cos phi 0,8 menghasilkan 5,25 liter per jam.

Sebuah tes mengunci satu akibat rumus ini seperti adanya sekarang: kapasitas mesinnya saling meniadakan. Hasilnya hanya bergantung pada beban, jadi mesin 40 kVA dan mesin 100 kVA memberi konsumsi yang sama (FTM-011). Konsumsi genset yang sebenarnya bisa berbeda, jadi periksa di lokasi.

## Status sisa jam

Aturan di `status.ts`, dipakai untuk halaman **Analisis Teknis** dan status keseluruhan:

|        Sisa jam | Status                        |
| --------------: | ----------------------------- |
|          `< 13` | **Kritis** (`critical`)       |
|     `13 – < 16` | **Waspada** (`warning`)       |
|     `16 – ≤ 24` | **Aman terbatas** (`limited`) |
|          `> 24` | **Aman panjang** (`safe`)     |
| tidak diketahui | `unknown`                     |

Kedua halaman tangki memakai tabelnya sendiri dengan 6 tingkat (`domain/runtime-levels.ts`):

|    Sisa jam | Label di halaman                                  |
| ----------: | ------------------------------------------------- |
|      `< 13` | **Kritis**                                        |
| `13 – < 14` | **Threshold Under** (mendekati batas bawah)       |
| `14 – < 16` | **Under** (di bawah zona ideal)                   |
| `16 – < 19` | **Threshold Upper** (sedikit di atas batas bawah) |
| `19 – < 24` | **Upper** (normal)                                |
|      `≥ 24` | **Overstock** (cadangan yang sangat panjang)      |

Jadi tepat 24 jam adalah `limited` di tabel pertama dan **Overstock** di tabel kedua. Perbedaan ini tercatat di [penyimpangan yang masih ada](architecture.md#penyimpangan-yang-masih-ada) dan menunggu keputusan pemilik.

## Status isi tangki

| Isi tangki   | Status     |
| ------------ | ---------- |
| `< 15%`      | `critical` |
| `15 – < 30%` | `low`      |
| `30 – < 50%` | `warning`  |
| `≥ 50%`      | `safe`     |

Ambang ini sama untuk setiap tangki. Registry juga menyimpan batas rendah dan batas kritis per tangki (`lowLevelPercent` dan `criticalLevelPercent`, biasanya 30 dan 15). Halaman teknis tangki menampilkannya, dan nilainya dibandingkan dengan isi kiriman. Tetapi mengubahnya sekarang **tidak** mengubah statusnya.

## Status perangkat

Perangkat dinilai dari umur data terakhirnya, dibandingkan dengan jeda kirim yang diharapkan (`expectedReportIntervalSec` di registry):

| Umur data terakhir                                               | Status    |
| ---------------------------------------------------------------- | --------- |
| `≤ 2 × interval`, tetapi paling sedikit 2 menit                  | `online`  |
| sesudah itu sampai `4 × interval`, tetapi paling sedikit 5 menit | `delayed` |
| lebih lama dari itu                                              | `offline` |
| tidak ada data, atau interval `≤ 0`                              | `unknown` |

Contoh: perangkat dengan jeda 20 detik dianggap online selama data terakhirnya berumur paling lama 2 menit, terlambat sampai 5 menit, dan offline sesudah itu. Tanpa dua batas terpendek ini, satu atau dua kiriman yang tertunda sudah terlihat seperti sambungan putus. Jeda firmware v2 adalah 120 detik: online sampai 4 menit, terlambat sampai 8 menit.

Dashboard utama menampilkan **Online** (`online`), **Terlambat** (`delayed`), dan **Offline** (`offline`, dan juga perangkat yang belum pernah mengirim apa pun).

## Bacaan tidak wajar

Jarak 0 cm berarti tangkinya penuh. Tetapi sensor yang rusak, atau perangkat dengan program lain, juga bisa melaporkan 0 cm atau kurang, dan server juga menyimpan jarak negatif atau jarak yang tidak dikirim sebagai 0 cm. Kalau halaman mempercayai setiap 0 cm, tangki yang hampir kosong bisa tampil penuh, dan tidak ada yang mengisinya.

Jadi FTM meminta bukti: ukuran asli sensor `raw.distance_raw_cm`, yang selalu dikirim firmware v1 dan v2. Di tangki yang sungguh penuh, pantulannya datang dari garis tangki penuh, jadi ukuran ini kira-kira sama dengan [acuan sensor](#acuan-sensor). Selisih sampai 3 cm diterima, karena sensor maupun meteran tidak pernah persis.

Di contoh ini garis tangki penuh berada 10 cm di bawah sensor:

| Jarak yang dikirim | Ukuran asli sensor | Jarak tersimpan | Tampil di halaman      |
| ------------------ | ------------------ | --------------- | ---------------------- |
| 40 cm              | 50 cm              | 40 cm           | Isinya, seperti biasa  |
| 0 cm               | 10 cm              | 0 cm            | 100%, seperti biasa    |
| 0 cm               | 2,6 cm             | 0 cm            | **Bacaan tidak wajar** |
| 0 cm               | tidak dikirim      | 0 cm            | **Bacaan tidak wajar** |
| -5 cm              | tidak dikirim      | 0 cm            | **Bacaan tidak wajar** |
| tidak dikirim      | tidak dikirim      | 0 cm            | **Bacaan tidak wajar** |

Yang terjadi pada tangki dengan tanda **Bacaan tidak wajar**:

- Sebagai ganti persen, liter, dan jam, halaman menampilkan **Isi belum diketahui** dan **Periksa sensor di lokasi**.
- Tangkinya dihitung sebagai yang perlu ditindak. Di daftar letaknya tepat setelah tangki yang kritis, dan dashboard utama menghitungnya di kotak sendiri selama ada.
- Yang tersimpan tidak berubah. `/api/ingest` menjawab seperti sebelumnya, dan grafik serta berkas CSV tetap memuat semua bacaan.

Dua batasnya:

- Bila sensornya tergantung 5 cm atau kurang di atas garis tangki penuh, FTM tidak bisa membedakan benda tepat di depan sensor dari tangki yang penuh.
- Yang dinilai hanya bacaan terbaru, karena riwayat 5 menit tidak menyimpan ukuran asli sensor.

Kodenya ada di:

```text
src/features/monitoring/domain/unusual-reading.ts
```

## Status keseluruhan

Status gabungannya (`operationalStatus`):

- `critical` bila sisa jamnya kritis, isi tangkinya kritis, atau perangkatnya offline;
- `warning` bila sisa jamnya tidak diketahui, `warning`, atau `limited`, bila isi tangkinya `low` atau `warning`, atau bila perangkatnya terlambat atau tidak diketahui;
- `safe` bila tidak ada yang berlaku.

Halaman **Analisis Teknis** menampilkannya begini: **Offline** bila perangkatnya offline, selebihnya **Kritis**, **Waspada**, atau **Online**. Tangki yang pengaturannya perlu ditinjau, atau yang bacaan terbarunya [tidak wajar](#bacaan-tidak-wajar), minimal **Waspada**.

## Merapikan kiriman

Perangkat bisa memakai nama yang berbeda untuk nilai yang sama. Kode menerjemahkannya ke satu bentuk. Aturan pentingnya:

- Tinggi, volume, dan persen **dari perangkat dipakai bila dikirim** dan pengaturan tangkinya cocok dengan registry. Kalau tidak, server menghitungnya dari jarak. `quality` mencatat asal setiap angka (`device` atau `backend`).
- Bila angka dari perangkat berbeda lebih dari 5% kapasitas dari hitungan server, ada peringatan di `warnings`.
- Jarak yang tidak dikirim dihitung 0 cm (ditulis apa adanya), jarak negatif menjadi 0, dan jarak di atas tinggi terbesar menjadi tinggi terbesar. Halaman menandai dua yang pertama sebagai [bacaan tidak wajar](#bacaan-tidak-wajar).
- Nilai persen di luar 0 sampai 100 diabaikan, dan server menghitungnya.
- Tegangan di luar 0 sampai 60 V dan sinyal Wi-Fi di luar `-120…0` dBm diabaikan, dengan peringatan.
- Waktu yang tidak valid, atau berselisih lebih dari 24 jam dari waktu server, diganti waktu server, dengan peringatan.

### Membandingkan pengaturan tangki

| Pengaturan              | Beda kecil, tetap dipakai | Beda besar, tidak dipakai |
| ----------------------- | ------------------------- | ------------------------- |
| Ukuran dan acuan sensor | lebih dari 2%             | lebih dari 10%            |
| Kapasitas               | lebih dari 2%             | lebih dari 10%            |
| Konsumsi per jam        | lebih dari 5%             | lebih dari 20%            |
| Batas rendah dan kritis | lebih dari 3%             | lebih dari 15%            |
| Bentuk tangki           | –                         | bentuk apa pun yang lain  |

Satu beda besar, atau satu nilai yang tidak valid (misalnya kapasitas di bawah 0), sudah cukup: server lalu memakai registry untuk seluruh kiriman itu dan mengisi `needsReview`.

### Nama di dalam kiriman

Yang dipakai adalah nama pertama yang ada:

| Nama di kiriman                                                                                        | Isian di FTM       |
| ------------------------------------------------------------------------------------------------------ | ------------------ |
| `dist_cm`, `distance_cm`, `dist`, `distance`                                                           | `sensorDistanceCm` |
| `local_H_cm`, `fuel_height_cm`, `fuelHeightCm`, `h_cm`, `H_cm`                                         | `fuelHeightCm`     |
| `local_volume_l`, `volume_liter`, `volume_l`, `volume`                                                 | `volumeLiter`      |
| `local_percent`, `fill_percent`, `percent`                                                             | `fillPercent`      |
| `voltage`, `vbatt`, `vbat`, `batteryVolt`                                                              | `batteryVolt`      |
| `rssi`, `wifi_rssi`                                                                                    | `rssiDbm`          |
| `measuredAt`, `measured_at`, `ts_iso` (waktu berupa teks), lalu `ts` (detik atau milidetik sejak 1970) | `measuredAt`       |

Semua nama ini juga boleh berada di dalam `raw`. Tinggi, volume, dan persen juga boleh berada di dalam `local_result` (`fuel_height_cm`, `volume_liter`, `fill_percent`).

Pengaturan tangki di dalam kiriman hanya dipakai untuk perbandingan di atas. Namanya `tank_shape` (atau `shape`), `capacity_liter`, `length_cm`, `width_cm`, `height_cm`, `diameter_cm`, `sensor_mount_height_cm`, `consumption_liter_per_hour`, `low_level_percent`, dan `critical_level_percent`. Pengaturan ini juga boleh berada di dalam `tank`, dan cara penulisan `capacityLiter` juga diterima.

Kodenya ada di:

```text
src/features/monitoring/domain/normalize-reading.ts
src/features/monitoring/domain/reading-tank-config.ts
```

## Kenapa perlu tes

Orang membuat keputusan operasional dengan volume, sisa jam, dan status. Karena itu logika ini harus dites.

Tesnya ada di:

```text
src/features/monitoring/tests
```

Jalankan dengan:

```sh
pnpm test
```

Tesnya memeriksa hitungan. Tes tidak memeriksa apakah sensornya terkalibrasi atau apakah ukuran tangki di registry benar.

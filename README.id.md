# FTM — Fuel Tank Management

[English](README.md) | **Bahasa Indonesia**

<div align="center">

<img src="apps/web/public/logo/android-icon-192x192.png" alt="Logo FTM" width="112" />

**Lihat sisa solar di tangki genset, tanpa harus datang ke lokasinya.**

[![CI](https://github.com/Zendin110206/solar-tank-monitoring-system/actions/workflows/ci.yml/badge.svg?branch=dev)](https://github.com/Zendin110206/solar-tank-monitoring-system/actions/workflows/ci.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-2563eb)](https://www.typescriptlang.org/)
[![Lisensi](https://img.shields.io/badge/lisensi-MIT-16a34a)](LICENSE)

[Menjalankan secara lokal](#menjalankan-secara-lokal) · [Mencoba tanpa perangkat](#mencoba-tanpa-perangkat) · [Menyambungkan ESP8266](#menyambungkan-esp8266) · [Dokumentasi](#dokumentasi) · [Kontribusi](docs/id/CONTRIBUTING.md)

</div>

> **"Solar" di sini berarti bahan bakar diesel.** Itu sebabnya repositori ini bernama `solar-tank-monitoring-system`. Dalam bahasa Inggris, _solar_ berarti tenaga surya, dan FTM tidak ada hubungannya dengan itu.

## Apa itu FTM

FTM menunjukkan sisa solar di tangki genset (generator listrik cadangan). FTM dibuat untuk gedung STO (Sentral Telepon Otomat, gedung perangkat telekomunikasi). Saat listrik padam, genset menjaga gedung seperti itu tetap menyala. Dengan FTM, tim catu daya melihat isi tangki setiap gedung lewat situs web, tanpa harus datang hanya untuk mengukur tangki.

Cara kerjanya:

1. Sensor ultrasonik di atas tangki mengukur jarak ke permukaan solar.
2. ESP8266, mikrokontroler kecil dengan Wi-Fi, mengubah jarak itu menjadi tinggi, liter, dan persen. Angkanya dikirim ke server lewat internet.
3. Server memeriksa kunci rahasia perangkat, mencocokkan pengaturan tangki dengan catatannya sendiri, lalu menyimpan bacaan di database.
4. Pengguna masuk ke situs web. Di sana terlihat semua lokasi dalam bentuk daftar dan peta, rincian setiap tangki, grafik, perkiraan berapa jam lagi genset bisa menyala, dan perangkat mana yang sedang online.

Situs webnya berbahasa Indonesia. Bila halaman ini menyebut tombol atau label, teks aslinya ditulis **tebal**, misalnya **Kritis**.

## Kenapa FTM dibuat

Genset hanya berguna bila ada solarnya, jadi tim catu daya harus tahu berapa sisanya. Sebelum ada FTM, seseorang harus datang ke tangki, mengukurnya, lalu melaporkan angkanya secara terpisah. Sebagian gedung ini jauh dan tidak punya petugas tetap, jadi ada orang yang datang ke sana hanya untuk memeriksa tangki.

Angkanya sering berupa perkiraan, datangnya terlambat, dan tidak ada riwayat yang bisa dilihat kembali. FTM berawal dari masalah ini. Perangkat kecil yang murah mengukur tangki, lalu situs web menampilkan angka terbaru dan menyimpan riwayatnya. FTM juga dirancang supaya bisa berjalan tanpa layanan pemantauan berbayar bulanan.

**FTM sedang menjalani uji coba lapangan (pilot) yang sungguhan.** Pilotnya dimulai pada Juli 2026 di gedung STO di sekitar Pasuruan, Jawa Timur, Indonesia, bersama tim lapangan PT Telkom Infrastruktur Indonesia (Infranexia), perusahaan di grup Telkom Indonesia. Target sekarang adalah menyelesaikan pengujian program perangkat yang baru di alat sungguhan, lalu membawa FTM ke lebih banyak lokasi secara bertahap. Paragraf ini menjelaskan tempat FTM diuji coba; artinya bukan dukungan resmi dari perusahaan. [Keadaan proyek sekarang](#keadaan-proyek-sekarang) menunjukkan kondisi terbarunya.

## Yang bisa dan tidak bisa dilakukan

FTM bisa:

- menerima bacaan dari perangkat, masing-masing dengan kunci rahasia sendiri;
- menampilkan bacaan terbaru setiap tangki, dan menandai tangki sebagai **Kritis** atau **Waspada**;
- menyimpan riwayat per 5 menit, dan mengekspor 1, 7, atau 30 hari riwayat itu sebagai berkas CSV (tabel yang bisa dibuka di Excel);
- memperkirakan berapa jam lagi genset bisa menyala;
- menyiapkan program untuk perangkat baru setelah disetujui admin;
- mengelola akun dengan dua peran, `user` dan `admin`;
- mengirim pemberitahuan ke admin dan meneruskan pesan bantuan lewat Telegram, bila bot Telegram disambungkan.

FTM **tidak**:

- menggantikan prosedur keselamatan atau pemeriksaan di lokasi. Angka liter dihitung dari jarak, jadi cocokkan dengan pengukuran sungguhan;
- memberi peringatan sendiri saat tangki hampir kosong atau perangkat berhenti mengirim. Alarm belum ada;
- membuat backup sendiri. Skrip backup sudah ada, tetapi harus dijalankan atau dijadwalkan sendiri;
- membatasi siapa yang boleh melihat lokasi mana. Setiap akun aktif melihat semua lokasi;
- disertai jaminan layanan (SLA) atau dukungan 24 jam.

### Keadaan proyek sekarang

Keadaan per 22 Desember 2026:

| Hal                   | Keadaan                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tahap                 | Pilot dengan perangkat sungguhan di lapangan: 9 lokasi terdaftar dan 8 perangkat aktif, dihitung pada 11 Oktober 2026. Belum siap untuk produksi penuh; kekurangan utamanya ada di daftar di atas.                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Server                | Sejak 19 Desember 2026 database dan backend pilot berjalan di server yang dikelola sendiri di lokasi. Aplikasi webnya berjalan di Vercel. Database awan terkelola yang lama sudah dihentikan.                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Perangkat di lapangan | Memakai firmware v1, yang mengirim bacaan kira-kira setiap 20 detik dan tidak bisa diperbarui lewat internet. Penyambungannya ke server baru belum selesai. Pemindahan ke firmware v2 menunggu uji lanjutan di alat sungguhan.                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Rilis terbaru         | 0.5.0 dari 24 Desember 2026, di branch `main`. Hanya rilis yang sudah disetujui yang masuk ke sana. Ini rilis pertama yang memisahkan aplikasi web dan backend API menjadi dua program. [CHANGELOG](docs/id/CHANGELOG.md) memuat apa yang berubah.                                                                                                                                                                                                                                                                                                                                                                                                   |
| Firmware v2           | Bagian dari rilis 0.5.0, dengan pengaturan jarak jauh dan pembaruan jarak jauh, tetapi belum ada di perangkat di lapangan. Pada 22 Desember 2026 ESP8266 sungguhan pertama dengan firmware v2 tersambung ke server uji. Bacaannya diterima, alat itu memakai pengaturan baru yang dikirim lewat internet, dan memasang satu pembaruan program bertanda tangan dengan cara yang sama. Pembaruan itu butuh lebih dari tiga jam, karena sambungannya lama terdiam. Yang belum terbukti di alat sungguhan: versi program 2.3.0 dengan perbaikan 23 Desember 2026, pemakaian memori, pembaruan lewat sambungan yang lemah, dan kestabilan jangka panjang. |

[Kondisi operasional](docs/id/current-operational-truth.md) memuat rincian lebih banyak, dengan tanggal setiap faktanya. Alasan di balik pilihan-pilihan besar ada di [catatan keputusan](docs/id/decisions/README.md).

## Yang dibutuhkan

Untuk menjalankan FTM di komputer sendiri:

- [Git](https://git-scm.com/);
- [Node.js](https://nodejs.org/) 24, versi yang tercatat di `.nvmrc` dan dipakai pemeriksaan otomatis;
- [pnpm](https://pnpm.io/) 9.15.3, alat yang memasang paket JavaScript (cara mendapatkannya ada di langkah 1);
- [Docker Desktop](https://www.docker.com/products/docker-desktop/), atau Docker Engine dengan Compose di Linux. Docker menjalankan database dan penangkap email.

Perangkat, sensor, server email, bot Telegram, dan akun layanan awan **tidak** dibutuhkan.

## Menjalankan secara lokal

Salinan lokal **selalu** memakai database lokal dan penangkap email lokalnya sendiri. Jangan pernah mengarahkan komputer sendiri ke database atau alamat produksi.

Perintahnya sama di PowerShell (Windows) dan di terminal macOS atau Linux. Terakhir dicoba dari awal sampai akhir di Windows 11 pada 22 Desember 2026.

### 1. Ambil kodenya

```sh
git clone --branch dev https://github.com/Zendin110206/solar-tank-monitoring-system.git
cd solar-tank-monitoring-system
corepack enable
pnpm install --frozen-lockfile
```

Perintah ini mengambil branch `dev`, tempat pengembangannya berlangsung. Versi yang sudah dirilis ada di branch `main` dan dinyalakan dengan cara yang sama.

`corepack enable` menyediakan pnpm dengan versi yang tepat. Di Windows perintah itu butuh terminal yang dibuka sebagai Administrator. Bila tidak mau, lewati perintah itu dan pasang pnpm dengan `npm install -g pnpm@9.15.3`.

### 2. Nyalakan database dan penangkap email

```sh
docker compose -f deploy/local/compose.yaml up -d --wait
```

Perintah ini menyalakan MySQL 8.4 dan Mailpit di komputer sendiri. Mailpit menangkap semua email yang dikirim FTM, jadi tidak ada yang sampai ke orang sungguhan. Perintahnya menunggu sampai keduanya siap. Pertama kali, keduanya diunduh dulu.

### 3. Tulis dua berkas pengaturan

Buat tiga teks acak. FTM memakainya sebagai rahasia:

```sh
node -e "for (let i = 0; i < 3; i++) console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Buat berkas bernama `.env.local` di folder utama dengan isi berikut. Ganti `RANDOM_TEXT_1`, `RANDOM_TEXT_2`, dan `RANDOM_TEXT_3` dengan ketiga teks tadi, dan `YOUR_PASSWORD` dengan kata sandi minimal 10 karakter:

```dotenv
SOLAR_TANK_STORAGE_DRIVER="mysql"
MYSQL_DATABASE_URL="mysql://ftm_local:ftm-local-pass@127.0.0.1:3307/ftm_local"
MYSQL_SSL_MODE="disabled"

APP_BASE_URL="http://localhost:3000"
FTM_RELAY_SECRET="RANDOM_TEXT_1"
AUTH_SECRET="RANDOM_TEXT_2"
AUTH_COOKIE_SECURE="false"
DEVICE_PACKAGE_ENCRYPTION_KEY="RANDOM_TEXT_3"

SMTP_HOST="127.0.0.1"
SMTP_PORT="1026"
SMTP_USER="local"
SMTP_PASS="local"
SMTP_FROM="FTM <noreply@example.test>"
SMTP_SECURE="false"

AUTH_BOOTSTRAP_ADMIN_EMAIL="admin@example.test"
AUTH_BOOTSTRAP_ADMIN_USERNAME="admin"
AUTH_BOOTSTRAP_ADMIN_PASSWORD="YOUR_PASSWORD"
```

Pakai kata sandi yang tidak dipakai di tempat lain, hanya dengan huruf, angka, `-`, dan `_`. Di berkas ini tanda `$` punya arti khusus, dan sebagian kata sandinya akan hilang.

Buat berkas kedua, `apps/web/.env.local`. Rahasianya harus **sama** dengan yang di berkas pertama:

```dotenv
FTM_BACKEND_URL="http://127.0.0.1:3001"
FTM_RELAY_SECRET="RANDOM_TEXT_1"
```

Pastikan editor tidak menambahkan `.txt` di belakang namanya. Git mengabaikan kedua berkas itu, jadi keduanya tetap di komputer sendiri. Semua pengaturan lain tercantum di `.env.example` dan `apps/web/.env.example`. Untuk sekarang itu belum diperlukan.

### 4. Buat tabel dan akun admin

```sh
pnpm db:setup:mysql
pnpm auth:create-admin
```

Perintah pertama membuat tabel dan empat lokasi contoh. Baris bertuliskan `object sudah ada, statement dilewati` itu wajar. Perintah kedua membuat akun admin dari tiga baris terakhir `.env.local`.

### 5. Nyalakan FTM

FTM terdiri dari dua program, jadi dibutuhkan dua terminal, keduanya di folder utama. Nyalakan backend API di terminal pertama:

```sh
pnpm dev:backend
```

Nyalakan aplikasi web di terminal kedua:

```sh
pnpm dev:web
```

### 6. Masuk

1. Buka `http://localhost:3000/login`. Pakai alamat ini persis. Dengan `127.0.0.1` sebagai pengganti `localhost`, halamannya terbuka tetapi masuknya ditolak. Pertama kali dibuka, halaman butuh beberapa detik sebelum bereaksi.
2. Isi `admin@example.test` dan kata sandinya, lalu klik **Masuk**.
3. FTM mengirim kode sekali pakai lewat email. Baca kodenya di penangkap email, `http://127.0.0.1:8026`, ketikkan, lalu klik **Verifikasi kode**.

Sekarang tampil dashboard dengan empat lokasi contoh, **STO Contoh A** sampai **STO Contoh D**. Semuanya masih **Offline**, karena belum ada perangkat yang mengirim apa pun. [Bagian berikutnya](#mencoba-tanpa-perangkat) mengubahnya.

### Bila ada yang menghalangi

<details>
<summary>Tampilkan masalah yang paling sering dan cara mengatasinya</summary>

| Yang terlihat                                          | Yang perlu dilakukan                                                                                                                                                                                                                                                                                                |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `running scripts is disabled on this system` (Windows) | PowerShell memblokir programnya. Tekan tombol Windows, ketik `cmd`, lalu tekan Enter. Jalankan perintah yang sama di jendela itu. Untuk memilih port lain di sana, ketik `set FTM_BACKEND_PORT=3011`.                                                                                                               |
| `failed to connect to the docker API`                  | Docker belum berjalan. Nyalakan Docker Desktop dan tunggu sampai siap.                                                                                                                                                                                                                                              |
| Port 3001 sudah dipakai                                | Pilih port lain, misalnya 3011. Ketik `$env:FTM_BACKEND_PORT="3011"` (PowerShell) atau `export FTM_BACKEND_PORT=3011` (macOS, Linux) sebelum `pnpm dev:backend`, lalu ganti `FTM_BACKEND_URL` di `apps/web/.env.local` menjadi `http://127.0.0.1:3011`. Pengaturan port itu sendiri tidak dibaca dari `.env.local`. |
| Port 3307, 1026, atau 8026 sudah dipakai               | Sebelum langkah 2, pilih port lain dengan cara yang sama lewat `FTM_LOCAL_MYSQL_PORT`, `FTM_LOCAL_SMTP_PORT`, atau `FTM_LOCAL_MAIL_UI_PORT`. Lalu pakai port baru itu di `MYSQL_DATABASE_URL` atau `SMTP_PORT`, atau di alamat penangkap email.                                                                     |
| Port 3000 sudah dipakai                                | Hentikan program lain itu. Aplikasi web selalu memakai port 3000.                                                                                                                                                                                                                                                   |
| `Backend belum tersedia`                               | Pastikan `pnpm dev:backend` berjalan, `FTM_BACKEND_URL` memakai port yang benar, dan `FTM_RELAY_SECRET` minimal 32 karakter.                                                                                                                                                                                        |
| `Akses backend tidak tersedia`                         | Di browser pada port 3001 ini wajar: backend tidak punya halaman. `http://127.0.0.1:3001/api/health` menunjukkan bahwa backend hidup. Saat masuk, artinya alamatnya bukan `http://localhost:3000`, atau `FTM_RELAY_SECRET` di kedua berkas tidak sama.                                                              |

</details>

### Mematikan, atau mulai lagi dari nol

Tekan `Ctrl+C` di kedua terminal. Databasenya tetap berjalan di belakang layar:

```sh
# Matikan database dan penangkap email, datanya tetap ada
docker compose -f deploy/local/compose.yaml stop

# Hapus database lokal beserta semua isinya
docker compose -f deploy/local/compose.yaml down -v
```

Tanpa Docker, isi `SOLAR_TANK_STORAGE_DRIVER="memory"`. FTM lalu menyimpan bacaan di memorinya dan melupakannya saat berhenti. Dengan cara ini hanya halaman publik dan penerimaan data yang berfungsi. Masuk dan seluruh dashboard membutuhkan MySQL.

## Mencoba tanpa perangkat

Repositori ini berisi simulator, program kecil yang mengirim bacaan seperti perangkat sungguhan. Biarkan FTM berjalan dan buka terminal ketiga di folder utama:

```sh
pnpm simulate:device --once
```

Simulator sekarang berperan sebagai perangkat `demo-tph-01` dan mengirim satu bacaan. `HTTP 201` di jawabannya berarti bacaan itu tersimpan. Dashboard memuat data baru dengan sendirinya setiap satu menit; muat ulang halamannya bila tidak mau menunggu. **STO Contoh A** sekarang **Online** dan menampilkan `84%` dan `4.200 dari 5.000 L`. Titik di sini memisahkan ribuan, jadi artinya 4.200 dari 5.000 liter. Setelah 10 menit tanpa bacaan baru, lokasinya **Terlambat**, dan setelah 20 menit **Offline**.

Hal lain yang bisa dicoba:

- Hilangkan `--once`. Simulator lalu mengirim bacaan setiap 5 detik, masing-masing sedikit lebih rendah (1,5% dari tangki). Hentikan dengan `Ctrl+C`.
- Tambahkan `--device demo-nja-01 --critical`. Ini mengirim tangki yang hampir kosong (9%) untuk **STO Contoh B**. Halaman **Analisis Teknis** menandainya **Kritis**.
- Baca tentang [semua pilihan simulator](docs/id/device-ingestion.md#mencoba-dengan-simulator), atau jalankan `pnpm simulate:device --help`.

Simulator mengirim ke **backend** di `http://127.0.0.1:3001`. Bila backend-mu memakai port lain, tambahkan `--base-url` dengan alamatnya. Aplikasi web tidak menerima bacaan dan menjawab `HTTP 404`.

## Menyambungkan ESP8266

Untuk perangkat sungguhan dibutuhkan NodeMCU dengan ESP8266, sensor ultrasonik HC-SR04, Arduino IDE, dan backend yang bisa dijangkau perangkat di alamat yang diawali `https://`. Cara lokal di atas tidak cukup, karena backendnya hanya mendengarkan komputer sendiri.

Singkatnya: seseorang mengajukan perangkat di situs web, admin menyetujuinya, lalu FTM mengirim tautan ke berkas ZIP berisi program khusus untuk perangkat itu. Isi jaringan Wi-Fi-nya dan unggah programnya lewat USB. Bacaan pertama dengan kunci yang benar mengaktifkan perangkat itu.

[Menyambungkan perangkat](docs/id/connect-a-device.md) menjelaskan setiap langkah, firmware mana yang dipilih, dan satu angka yang harus diukur sendiri.

> **Bekerja di dekat bahan bakar itu berbahaya.** Baca bagian keselamatan di halaman itu sebelum memasang apa pun di tangki sungguhan.

## Bagaimana bagian-bagiannya bekerja sama

FTM ditulis dengan Next.js (kerangka kerja untuk situs web beserta API-nya) dan TypeScript, dan menyimpan datanya di MySQL. Basis kodenya satu, dibagi menjadi modul dengan tugas yang jelas (_modular monolith_). Basis kode itu berjalan sebagai dua program:

- **Backend API**, di folder utama. Semua logika ada di sini: database, email, Telegram, paket firmware, dan `/api/ingest`, alamat tujuan kiriman perangkat. Bawaannya hanya mendengarkan `127.0.0.1:3001`.
- **Aplikasi web**, di `apps/web`. Isinya halaman, gambar, dan perantara yang meneruskan permintaan browser ke backend beserta kunci rahasia. Di dalamnya tidak ada penghubung database, pengolah kata sandi, maupun pengirim email. `pnpm build:web` memeriksanya otomatis.

```mermaid
flowchart LR
  subgraph Lapangan
    DEV[Perangkat ESP8266 + sensor ultrasonik]
  end
  subgraph Web[Aplikasi web - apps/web]
    UI[Halaman dashboard]
    RELAY[Perantara /api]
  end
  subgraph App[Backend API - Next.js]
    ING[/POST /api/ingest/]
    MON[Modul monitoring<br/>volume, status, riwayat]
    DEVMOD[Modul devices<br/>pengajuan dan paket firmware]
    AUTH[Modul akun<br/>masuk, peran, kode sekali pakai]
    HD[Modul helpdesk]
    ADM[Modul admin<br/>perawatan data]
  end
  DB[(MySQL)]
  MAIL[Email SMTP]
  TG[Telegram]
  USER[Pengguna dan admin]

  DEV -->|HTTPS, satu kunci per perangkat| ING
  ING --> MON
  MON --> DB
  UI --> RELAY
  RELAY -->|HTTPS, kunci perantara| MON
  RELAY --> DEVMOD
  RELAY --> AUTH
  RELAY --> ADM
  RELAY --> HD
  ADM --> DB
  DEVMOD --> DB
  DEVMOD --> MAIL
  AUTH --> DB
  AUTH --> MAIL
  AUTH --> TG
  HD --> TG
  USER --> UI
```

Tiga hal yang perlu diketahui:

- **Format kiriman perangkat dibekukan.** Perangkat mengirim datanya ke `/api/ingest`, dengan nama dan kunci rahasianya di header permintaan. Ini disebut **kontrak perangkat v1**. Perangkat yang sudah terpasang tidak bisa diperbarui lewat internet, jadi format, alamat, dan jawaban server tidak boleh berubah.
- **Setiap bacaan disimpan dengan dua cara**, dalam satu transaksi (sekelompok perubahan yang berhasil atau gagal bersama-sama): sebagai snapshot terbaru, satu baris per perangkat, dan di ringkasan 5 menit, berisi rata-rata, minimum, maksimum, dan jumlah bacaan per perangkat.
- **Akun harus disetujui.** Seseorang mendaftar, mengonfirmasi alamat email, menunggu persetujuan admin, lalu masuk. Admin juga membutuhkan kode sekali pakai yang dikirim lewat email. Kata sandi disimpan sebagai hash Argon2id, bentuk acak yang tidak bisa dikembalikan menjadi kata sandinya.

Cerita yang sama tanpa istilah pemrograman ada di [cara kerja FTM](docs/id/cara-kerja-ftm.md), dan rincian teknisnya ada di [arsitektur](docs/id/architecture.md). Untuk menjalankan aplikasi web di Vercel dan backend di PC sendiri, ikuti [panduan ini](docs/id/deploy-pc-vercel.md) dan isi Root Directory proyek Vercel dengan `apps/web`.

## Perintah yang sering dipakai

| Perintah                              | Fungsi                                                                                  |
| ------------------------------------- | --------------------------------------------------------------------------------------- |
| `pnpm dev:backend` dan `pnpm dev:web` | Menyalakan kedua program selama pengembangan                                            |
| `pnpm simulate:device`                | Mengirim bacaan contoh                                                                  |
| `pnpm test`                           | Menjalankan tes otomatis                                                                |
| `pnpm check`                          | Menjalankan semua pemeriksaan: format, dokumen, tipe, aturan kode, tes, dan kedua build |

Tes memeriksa logika. Tes tidak memeriksa kalibrasi sensor atau keamanan pemasangan.

[Perintah dan folder](docs/id/commands.md) memuat semua perintah dan menjelaskan isi setiap folder.

## Dokumentasi

Setiap dokumen lengkap dalam bahasa Inggris dan bahasa Indonesia. Baris pertama di bawah judul membuka bahasa yang lain.

[Indeks semua dokumen](docs/id/README.md) menunjukkan kapan masing-masing terakhir diperiksa, dan menjelaskan kata-kata yang akan sering ditemui.

**Mulai di sini**

- [Cara kerja FTM](docs/id/cara-kerja-ftm.md), tanpa istilah pemrograman
- [Memeriksa FTM di komputer sendiri](docs/id/reviewer-quickstart.md): halaman, akses, simulator, dan tes
- [Perintah dan folder](docs/id/commands.md)
- [Batasan dan keselamatan](docs/id/safety-and-limitations.md)
- [Kondisi operasional](docs/id/current-operational-truth.md): apa yang sungguh berjalan di pilot sekarang

**Perangkat**

- [Menyambungkan perangkat](docs/id/connect-a-device.md), langkah demi langkah
- [Firmware v2](docs/id/firmware-v2.md), program yang lebih baru untuk perangkat, dengan lima halaman rincian

**Susunan FTM**

- [Arsitektur](docs/id/architecture.md), dan [apa yang termasuk FTM dan apa yang tidak](docs/id/system-boundaries.md)
- [Kontrak API](docs/id/api-contract.md), dan [cara bacaan masuk](docs/id/device-ingestion.md)
- [Model data](docs/id/data-model.md), dan [model domain dan perhitungan](docs/id/domain-model.md)
- [Catatan keputusan](docs/id/decisions/README.md): alasan di balik pilihan-pilihan besar

**Untuk yang mengoperasikan FTM**

- [Memasang FTM di server](docs/id/deployment.md)
- [Aplikasi web di Vercel, dan backend di PC sendiri](docs/id/deploy-pc-vercel.md)
- [Backup database](docs/id/database-backup.md)

**Untuk kontributor**

- [CONTRIBUTING](docs/id/CONTRIBUTING.md), dan aturan teknis singkat ([AGENTS.md](docs/id/AGENTS.md))
- [CHANGELOG](docs/id/CHANGELOG.md): yang berubah, rilis demi rilis
- [SUPPORT](docs/id/SUPPORT.md), [SECURITY](docs/id/SECURITY.md), dan [kode etik](docs/id/CODE_OF_CONDUCT.md)

[Panduan pengguna](docs/panduan-user-manual-ftm.pdf) untuk dashboard (PDF) adalah satu-satunya pengecualian. Panduan itu berbahasa Indonesia, seperti dashboardnya sendiri.

## Kontribusi

Baca [CONTRIBUTING.md](docs/id/CONTRIBUTING.md). Singkatnya: buat branch dari `dev`, tulis pesan commit sebagai `type(scope): description`, buka pull request ke `dev`, dan pastikan semua pemeriksaan lulus. Branch `main` hanya menerima rilis yang sudah disetujui. Semua yang pernah berkontribusi tercatat di riwayat Git dan di halaman _Contributors_ GitHub.

## Keamanan

Menemukan dugaan celah keamanan? Laporkan secara privat lewat [Report a vulnerability](https://github.com/Zendin110206/solar-tank-monitoring-system/security/advisories/new) di GitHub, bukan lewat issue publik. [SECURITY.md](docs/id/SECURITY.md) menjelaskan apa yang perlu dikirim. Untuk hal lain, [SUPPORT.md](docs/id/SUPPORT.md) menunjukkan formulir mana yang dipakai.

## Lisensi

Kode sumbernya berlisensi [MIT](LICENSE). Lisensi itu tidak mencakup nama, logo, kredensial, data operasional, dan informasi milik pihak lain. Termasuk di dalamnya logo perusahaan di `apps/web/public/brand/`. Gantilah logo itu, dan data kontak di dalam aplikasi, sebelum menerbitkan versi sendiri.

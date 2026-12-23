# Perintah dan folder

[English](../commands.md) | **Bahasa Indonesia**

Halaman ini memuat semua perintah FTM dan menjelaskan isi setiap folder. Isinya dicocokkan dengan `package.json` pada 22 Desember 2026. Jalankan semua perintah di folder utama repositori. Cara menyalakan FTM untuk pertama kali dijelaskan di [README](../../README.id.md#menjalankan-secara-lokal).

## Menyalakan dan membangun

| Perintah                                                           | Fungsi                                                                                                                                                                             |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev:backend` (sama dengan `pnpm dev`)                        | Menyalakan backend API untuk pengembangan di `127.0.0.1:3001`. `FTM_BACKEND_PORT` mengubah portnya.                                                                                |
| `pnpm dev:web`                                                     | Menyalakan aplikasi web untuk pengembangan di `127.0.0.1:3000`.                                                                                                                    |
| `pnpm build`, lalu `pnpm start:backend` (sama dengan `pnpm start`) | Membuat versi produksi backend API, lalu menjalankannya.                                                                                                                           |
| `pnpm build:web`, lalu `pnpm start:web`                            | Membuat versi produksi aplikasi web, lalu menjalankannya. Pembuatannya juga memeriksa bahwa tidak ada pustaka backend yang masuk ke aplikasi web.                                  |
| `pnpm dev:lan`                                                     | Menyalakan backend API di port 3000 dan membukanya untuk seluruh jaringan. Aplikasi web memakai port yang sama, jadi keduanya tidak bisa berjalan bersama. Jarang dibutuhkan.      |
| `pnpm dev:webpack`                                                 | Menyalakan backend API di port 3000 dengan webpack, alat build lama Next.js. Hanya berguna untuk mencari tahu apakah sebuah masalah berasal dari alat build yang biasa, Turbopack. |

## Memeriksa pekerjaan

| Perintah                | Fungsi                                                                                                                                                     |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check`            | Menjalankan pemeriksaan lengkap: format, dokumen, tipe, aturan kode, tes, dan build kedua program.                                                         |
| `pnpm format`           | Merapikan semua berkas ke format yang disepakati dengan Prettier.                                                                                          |
| `pnpm format:check`     | Hanya melaporkan berkas yang formatnya salah.                                                                                                              |
| `pnpm docs:check`       | Memeriksa bahwa setiap tautan di dokumen ada tujuannya, dan bahwa halaman Inggris dan Indonesia punya judul, tabel, daftar, perintah, dan angka yang sama. |
| `pnpm typecheck`        | Memeriksa tipe TypeScript kedua program.                                                                                                                   |
| `pnpm lint`             | Memeriksa aturan kode dengan ESLint.                                                                                                                       |
| `pnpm test`             | Menjalankan tes otomatis dengan Vitest.                                                                                                                    |
| `pnpm test:watch`       | Menjalankan tes lagi setiap kali sebuah berkas berubah.                                                                                                    |
| `pnpm test:integration` | Menjalankan tes yang membutuhkan server MySQL lokal sungguhan. Butuh `FTM_TEST_MYSQL_URL`; caranya ada di [CONTRIBUTING](CONTRIBUTING.md#tes).             |
| `pnpm firmware:test`    | Menguji firmware v2 di komputer: aturannya, simulasi 24 jam, pemeriksaan sertifikat server, dan pemeriksaan tanda tangan. Butuh `g++` dan `openssl`.       |
| `pnpm firmware:compile` | Mengompilasi firmware v2 untuk NodeMCU dengan pengaturan contoh. Butuh `arduino-cli` dan paket ESP8266. Tidak ada yang diunggah ke alat.                   |

Jalankan ketiga perintah ini sebelum push:

```sh
pnpm check
pnpm audit --prod
git diff --check
```

`pnpm audit --prod` mencari celah keamanan yang sudah diketahui di pustaka yang dipakai aplikasi. `git diff --check` menemukan spasi yang tercecer dan sisa konflik penggabungan. GitHub menjalankan `pnpm check` lagi untuk setiap pull request, bersama tes integrasi, tes firmware, audit, dan pemeriksaan judulnya.

Tes memeriksa logika. Tes tidak memeriksa kalibrasi sensor atau keamanan pemasangan.

## Database, akun, dan data contoh

| Perintah                 | Fungsi                                                                                                                                           |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm db:setup:mysql`    | Membuat semua tabel dan data contoh di database lokal yang masih kosong.                                                                         |
| `pnpm db:migrate:*`      | Menjalankan satu migrasi (skrip yang mengubah struktur database). Setiap migrasi punya perintah sendiri, misalnya `pnpm db:migrate:firmware-v2`. |
| `pnpm db:seed:mysql`     | Menulis ulang data contoh. Perubahan pada lokasi contoh ikut tertimpa.                                                                           |
| `pnpm auth:create-admin` | Membuat akun admin pertama dari pengaturan yang diawali `AUTH_BOOTSTRAP_ADMIN_`.                                                                 |
| `pnpm simulate:device`   | Mengirim bacaan contoh ke server lokal. Caranya ada di [README](../../README.id.md#mencoba-tanpa-perangkat).                                     |

## Untuk yang mengoperasikan FTM

Tiga perintah terakhir di bawah ini bekerja pada **database atau alamat mana pun yang sedang diatur saat itu**. Untuk lokasi sungguhan, hanya pemelihara yang berwenang yang boleh memakainya, dan tujuannya diperiksa dulu.

| Perintah               | Fungsi                                                                                  |
| ---------------------- | --------------------------------------------------------------------------------------- |
| `pnpm pilot:hash-key`  | Membuat kunci untuk perangkat beserta hash-nya (bentuk acak yang disimpan di database). |
| `pnpm pilot:registry`  | Menulis lokasi, tangki, dan perangkat dari sebuah berkas ke database.                   |
| `pnpm pilot:smoke`     | Mengirim satu bacaan uji dengan format perangkat sungguhan.                             |
| `pnpm db:backup:mysql` | Membuat backup database. Butuh `mysqldump`.                                             |

## Folder

```text
.
├── .github/              # pemeriksaan otomatis, templat pull request dan issue, pemilik kode
├── apps/web/             # aplikasi web: halaman, gambar (public/), perantara ke backend API
├── config/               # contoh daftar lokasi, aman dipublikasikan
├── database/
│   ├── migrations/       # migrasi MySQL berurutan: 001–009 datang dengan rilis 0.4.0, 010 sampai 012 dengan 0.5.0
│   └── seeds/            # data contoh, hanya untuk pengembangan
├── deploy/local/         # MySQL dan penangkap email untuk komputer sendiri
├── docs/                 # dokumentasi; versi Indonesia ada di docs/id/
├── firmware/
│   ├── templates/        # firmware v1 (dibekukan) dan v2 (hanya mengirim bila perlu)
│   └── tests/            # tes dan simulasi firmware v2 di komputer
├── scripts/              # migrasi, simulator, peluncur backend, alat untuk pemelihara
└── src/
    ├── app/              # backend API (route handler Next.js), termasuk /api/ingest
    ├── backend/          # aturan akses backend, aksi dan kueri yang dipanggil aplikasi web
    ├── components/       # kerangka halaman bersama, halaman akun, dan kit UI (components/ui/)
    ├── features/         # modul; folder yang biasa ada: components/, domain/, server/, tests/, types/
    │   ├── monitoring/   # tangki, bacaan, status, dashboard, peta, penerimaan data perangkat
    │   ├── devices/      # pengajuan perangkat, kunci perangkat, paket firmware, pemeliharaan jarak jauh
    │   ├── auth/         # akun, sesi, kode sekali pakai, email, Telegram
    │   ├── helpdesk/     # bantuan di situs web yang terhubung ke Telegram
    │   └── admin/        # perawatan data (reset bacaan, pembersihan data uji)
    └── lib/              # pembantu bersama: format, pengaturan, koneksi database, HTTP
```

Alasan pembagian kode ini dijelaskan di [arsitektur](architecture.md).

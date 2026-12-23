# Memasang FTM di server (deployment)

[English](../deployment.md) | **Bahasa Indonesia**

> **Dicocokkan dengan kode di branch `dev` pada 22 Desember 2026.** Hari itu langkah databasenya dicoba di server MySQL 8.4 lokal. Halaman ini panduan umum. Isinya tidak menjelaskan bagaimana server pilot disusun.

Halaman ini menjelaskan apa yang dibutuhkan FTM di server, cara menyiapkan databasenya, pengaturan yang dimilikinya, dan cara memeriksanya. Untuk menjalankan FTM di komputer sendiri, pakai [Menjalankan secara lokal](../../README.id.md#menjalankan-secara-lokal). Untuk menaruh aplikasi web di Vercel dan backend di PC sendiri, baca halaman ini dulu, lalu [panduan Vercel dan PC](deploy-pc-vercel.md).

## Keadaan pilot

Keadaan per 22 Desember 2026:

- Sejak 19 Desember 2026 database dan backend pilot berjalan di server yang dikelola sendiri di lokasi. Database awan terkelola yang sebelumnya sudah dihentikan.
- Rilis terbaru adalah 0.5.2 dari 24 Desember 2026. Sejak rilis 0.5.0 FTM adalah dua program, seperti yang dijelaskan halaman ini. Dari 0.5.0 atau 0.5.1 ke 0.5.2 tidak perlu migrasi dan tidak ada setelan baru. Rilis 0.4.0 masih satu program (`pnpm build`, lalu `pnpm start`).
- Pilot belum dikeraskan untuk produksi penuh. Untuk itu dibutuhkan pemulihan backup yang teruji, perangkat yang terkalibrasi, pemantauan server, alarm, akses yang dibatasi per lokasi, dan cara kembali ke versi sebelumnya yang teruji.

## FTM terdiri dari apa saja

| Bagian                     | Yang dibutuhkan                                                                                                                                                                         |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backend API (folder utama) | Node.js 24 dan sambungan ke MySQL. Hanya mendengarkan komputernya sendiri, di `127.0.0.1:3001`. Perangkat dan aplikasi web membutuhkan alamat `https://` yang menuju ke sana            |
| Aplikasi web (`apps/web`)  | Node.js 24, atau layanan seperti Vercel. Bila dinyalakan dengan `pnpm start:web`, hanya mendengarkan `127.0.0.1:3000`. Menghubungi backend lewat HTTPS, atau HTTP di komputer yang sama |
| MySQL                      | Versi 8.4; tes otomatis memakai 8.4.8. Hanya backend yang tersambung ke sini                                                                                                            |
| Server email (SMTP)        | Untuk kode sekali pakai, konfirmasi email, reset kata sandi, dan tautan paket firmware                                                                                                  |
| Cloudflare Turnstile       | Pemeriksaan bahwa yang mengisi formulir publik adalah orang, bukan program. `/api/ready` mewajibkannya di produksi                                                                      |
| Bot Telegram               | Tidak wajib. Untuk pemberitahuan ke admin dan pesan bantuan                                                                                                                             |

Kedua program hanya mendengarkan komputernya sendiri. Harus ada sesuatu di depannya yang menyediakan HTTPS ke luar, misalnya reverse proxy (program yang menerima permintaan dari luar dan meneruskannya) atau tunnel.

Bila aplikasi web tidak berjalan di Vercel, backend melihat semua pengunjung dengan alamat internet yang sama (`127.0.0.1`). Batas per alamat lalu berlaku untuk semua pengunjung bersama-sama: misalnya, hanya 5 pendaftaran per jam secara keseluruhan.

## Menyiapkan database

Sebelum menjalankan perintah, pastikan host, port, dan nama databasenya benar. Bila databasenya berisi data sungguhan, [buat backup](database-backup.md) dulu.

`pnpm db:setup:mysql` hanya untuk pekerjaan lokal, karena perintah itu juga menulis lokasi contoh. Untuk database sungguhan, terapkan migrasinya satu per satu:

```sh
pnpm db:migrate:mysql
pnpm db:migrate:auth
pnpm db:migrate:auth-recovery
pnpm db:migrate:device-provisioning
pnpm db:migrate:device-request-fields
pnpm db:migrate:helpdesk
pnpm db:migrate:reading-rollup
pnpm db:migrate:auth-telegram
pnpm db:migrate:site-taxonomy
pnpm db:migrate:firmware-v2
pnpm db:migrate:remote-maintenance
pnpm db:migrate:user-photos
```

Itu migrasi 001–012 dalam urutan yang benar. Baris bertuliskan `object sudah ada, statement dilewati` itu wajar, juga di database baru.

Database rilis 0.4.0 sudah punya 001–009. Sebelum menyalakan rilis 0.5.0 dengannya, terapkan tiga yang terakhir: `pnpm db:migrate:firmware-v2`, `pnpm db:migrate:remote-maintenance`, dan `pnpm db:migrate:user-photos`.

`pnpm db:migrate:auth-telegram` memastikan satu chat Telegram hanya milik satu akun FTM. Bila di database lama satu chat tersambung ke beberapa akun, sambungan yang paling akhir dikonfirmasi dipertahankan, dan pelepasan yang lain dicatat di log audit. `/api/ready` memeriksa aturan ini.

Lalu buat admin pertama. Perintahnya membaca pengaturan yang diawali `AUTH_BOOTSTRAP_ADMIN_`; kata sandinya minimal 10 karakter. Bila email atau nama penggunanya sudah ada, tidak ada yang berubah:

```sh
pnpm auth:create-admin
```

## Pengaturan

Pengaturan adalah variabel lingkungan. Di server sendiri, tempatnya boleh di berkas `.env.local` di folder utama (backend) dan `apps/web/.env.local` (aplikasi web). Di layanan hosting, isi lewat halaman pengaturannya. Jangan pernah mengunggah `.env.local`, dan jangan pernah meng-commit-nya ke Git.

Semua pengaturan, beserta penjelasan dan nilai bawaannya, ada di dua tempat yang selalu sejalan:

- `.env.example` dan `apps/web/.env.example`: namanya dengan nilai kosong atau contoh;
- `src/lib/config/server-env.ts` (hanya di server) dan `src/lib/config/public-env.ts` (`NEXT_PUBLIC_*`, juga terlihat di browser). Kode hanya membaca pengaturan lewat berkas ini, dan ESLint menolak `process.env` di tempat lain.

| Kelompok               | Contoh                                                                                                                                             |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aplikasi               | `APP_BASE_URL`, `NEXT_PUBLIC_APP_ENV`, `NEXT_PUBLIC_MONITORING_REFRESH_INTERVAL_MS`                                                                |
| Aplikasi web ↔ backend | `FTM_RELAY_SECRET` (sama di keduanya), `FTM_BACKEND_URL` (hanya di aplikasi web), `FTM_BACKEND_PORT` (hanya dibaca dari terminal)                  |
| Penyimpanan, database  | `SOLAR_TANK_STORAGE_DRIVER`, `MYSQL_DATABASE_URL`, `MYSQL_CONNECTION_LIMIT`, `MYSQL_SSL_MODE`, `MYSQL_SSL_CA`                                      |
| Perangkat              | `DEVICE_INGEST_BASE_URL`, `SOLAR_TANK_ALLOW_GLOBAL_DEVICE_KEY_FALLBACK`, `SOLAR_TANK_AUTO_PROVISION_DEVICES`, `SOLAR_TANK_DEVICE_PROVISIONING_KEY` |
| Paket firmware         | `DEVICE_PACKAGE_ENCRYPTION_KEY`, `DEVICE_PACKAGE_DOWNLOAD_TTL_DAYS`, `DEVICE_PACKAGE_MAX_DOWNLOADS`                                                |
| Pemeliharaan jauh      | `FTM_FIRMWARE_SIGNING_PUBLIC_KEY` (kunci publik saja), `FTM_FIRMWARE_IMAGE_DIR`, `FTM_FIRMWARE_IMAGE_MAX_BYTES`                                    |
| Akun dan sesi          | `AUTH_SECRET`, `AUTH_REQUIRE_ADMIN_OTP`, `AUTH_ENABLE_REGISTER`, `AUTH_COOKIE_SECURE`, `AUTH_*_TTL_SECONDS`                                        |
| Email                  | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `SMTP_SECURE`                                                                     |
| Captcha                | `AUTH_CAPTCHA_PROVIDER`, `NEXT_PUBLIC_AUTH_CAPTCHA_SITE_KEY`, `AUTH_CAPTCHA_SECRET_KEY`                                                            |
| Telegram               | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_ADMIN_GROUP_CHAT_ID`, `TELEGRAM_TOPIC_*_THREAD_ID`             |
| Pemeriksaan kesiapan   | `READINESS_CHECK_TOKEN`                                                                                                                            |
| Backup                 | `MYSQL_BACKUP_OUTPUT_DIR`, `MYSQL_BACKUP_RETENTION_DAYS`                                                                                           |

Pengaturan yang diawali `PILOT_` hanya dipakai skrip operasional.

Contoh untuk backend di produksi:

```dotenv
NEXT_PUBLIC_APP_ENV="production"
APP_BASE_URL="https://web.example.test"
DEVICE_INGEST_BASE_URL="https://api.example.test"
FTM_RELAY_SECRET="..."

SOLAR_TANK_STORAGE_DRIVER="mysql"
MYSQL_DATABASE_URL="mysql://..."
MYSQL_SSL_MODE="required"
SOLAR_TANK_ALLOW_GLOBAL_DEVICE_KEY_FALLBACK="false"

AUTH_SECRET="..."
AUTH_REQUIRE_ADMIN_OTP="true"
AUTH_ENABLE_REGISTER="true"
AUTH_ALLOW_PASSWORD_RESET="true"
AUTH_REQUIRE_EMAIL_VERIFICATION_FOR_APPROVAL="true"
AUTH_COOKIE_SECURE="true"
AUTH_CAPTCHA_PROVIDER="turnstile"
NEXT_PUBLIC_AUTH_CAPTCHA_SITE_KEY="..."
AUTH_CAPTCHA_SECRET_KEY="..."

DEVICE_PACKAGE_ENCRYPTION_KEY="..."
DEVICE_PACKAGE_DOWNLOAD_TTL_DAYS="7"
DEVICE_PACKAGE_MAX_DOWNLOADS="3"

SMTP_HOST="..."
SMTP_PORT="587"
SMTP_USER="..."
SMTP_PASS="..."
SMTP_FROM="FTM <noreply@example.com>"
SMTP_SECURE="false"
```

Contoh untuk aplikasi web di produksi:

```dotenv
NEXT_PUBLIC_APP_ENV="production"
FTM_BACKEND_URL="https://api.example.test"
FTM_RELAY_SECRET="..."
NEXT_PUBLIC_AUTH_CAPTCHA_SITE_KEY="..."
```

Yang perlu diketahui tentang pengaturan itu:

- `APP_BASE_URL` adalah alamat aplikasi web. FTM menulisnya di email, misalnya untuk mengonfirmasi alamat atau mereset kata sandi, jadi di produksi tidak boleh `localhost`.
- `DEVICE_INGEST_BASE_URL` adalah alamat backend untuk perangkat. FTM menulisnya di paket firmware baru. Tanpa itu, paket memakai alamat aplikasi web, yang tidak menerima bacaan.
- `FTM_RELAY_SECRET` harus acak, minimal 32 karakter, dan sama di kedua program.
- `MYSQL_SSL_MODE="required"` mewajibkan sambungan terenkripsi ke database. Pakai `disabled` bila MySQL berjalan di komputer yang sama. Bila penyedia database memberi sertifikat CA, tulis teksnya di `MYSQL_SSL_CA`, dengan `\n` untuk setiap baris baru.
- `MYSQL_CONNECTION_LIMIT` bernilai 3 bila tidak diisi, dan paling banyak 10. Di layanan yang menyalakan banyak salinan kecil programnya, pakai 1 atau 2.
- `AUTH_CAPTCHA_PROVIDER` hanya menerima `disabled` atau `turnstile`. Salah ketik membuat pemeriksaan kesiapan gagal, supaya masalahnya terlihat sebelum dipakai pengguna.
- `DEVICE_PACKAGE_ENCRYPTION_KEY` wajib diisi di produksi, karena paket firmware disimpan terenkripsi. Buat nilainya sekali, simpan di pengelola kata sandi, dan jangan mengubahnya selama paket lama masih perlu dibuka.
- Pengaturan yang diawali `NEXT_PUBLIC_` ditetapkan saat build. Isi sebelum build, dan build ulang setelah mengubahnya. Setelah mengubah pengaturan lain, nyalakan ulang programnya.

Perintah ini membuat teks acak yang cocok untuk `FTM_RELAY_SECRET`, `AUTH_SECRET`, dan `DEVICE_PACKAGE_ENCRYPTION_KEY`. Jalankan sekali untuk masing-masing:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

## Build dan nyalakan

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm build:web
```

Build aplikasi web mengunduh hurufnya dari internet. Lalu nyalakan kedua program, masing-masing di terminalnya sendiri, atau lebih baik sebagai layanan yang menyala lagi dengan sendirinya sesudah server dinyalakan ulang:

```sh
pnpm start:backend
```

```sh
pnpm start:web
```

Selalu buat backup sebelum memasang versi baru, terapkan migrasi baru sebelum menyalakannya, dan beri tahu pengguna untuk memuat ulang halaman. Tab browser yang masih terbuka membawa kode lama. Bila formulir dikirim dari tab seperti itu, server tidak mengenali aksinya, isi formulirnya hilang, dan dashboard menampilkan halaman galat sampai dimuat ulang. Ini terjadi pada setiap versi baru.

## Mendaftarkan lokasi dan perangkat sungguhan

Cara biasanya adalah pengajuan perangkat di situs web; [Menyambungkan perangkat](connect-a-device.md) menunjukkan setiap langkahnya.

Untuk banyak lokasi sekaligus ada sebuah skrip. Skrip itu membaca daftar dari berkas yang tidak pernah masuk Git:

1. Jalankan `pnpm pilot:hash-key` untuk setiap perangkat. Perintah itu menampilkan kunci baru dan hash-nya. Simpan kuncinya di tempat aman; hanya hash-nya yang masuk ke daftar.
2. Salin contohnya: `cp config/pilot-registry.example.json config/pilot-registry.local.json`.
3. Isi salinannya dengan data yang sudah disetujui. Skrip menolak berkas itu sampai setiap lokasi punya `coordinateStatus` `approved` dan hash sungguhan. Skrip tidak bisa tahu apakah koordinatnya benar, jadi periksa sendiri. Untuk `sensorMountHeightCm`, isi nilai yang sama dengan di firmware perangkatnya: jarak dari sensor ke garis tangki penuh. Skrip menolak angka yang tidak lebih kecil dari tinggi tangki. Perbedaan besar dengan firmware menandai setiap kiriman untuk ditinjau.
4. Periksa berkasnya tanpa menulis apa pun: `pnpm pilot:registry --dry-run`.
5. Tulis ke database: `pnpm pilot:registry`.

Skrip itu mengharapkan minimal 5 lokasi. Untuk yang lebih sedikit, tambahkan misalnya `--min-sites 1`.

Sesudah itu satu bacaan uji dengan format perangkat sungguhan bisa dikirim. Taruh dulu kunci perangkatnya di terminal: `$env:PILOT_DEVICE_KEY="..."` di PowerShell, atau `export PILOT_DEVICE_KEY="..."` di macOS atau Linux.

```sh
pnpm pilot:smoke --base-url https://api.example.test --device pilot-contoh-a-01
```

Selalu beri `--base-url` alamat **backend**. Skrip ini hanya mengenal tangki berbentuk balok, dan bacaan ujinya disimpan seolah-olah perangkat itu yang mengirim. Dengan `--dry-run` skrip hanya menampilkan pesannya.

Catatan:

- jangan pernah meng-commit `config/pilot-registry.local.json`;
- `config/pilot-registry.example.json` hanya contoh yang aman, tanpa koordinat atau hash final;
- kunci asli perangkat tidak boleh ada di repositori;
- kunci bersama untuk semua perangkat harus mati di pilot: `SOLAR_TANK_ALLOW_GLOBAL_DEVICE_KEY_FALLBACK="false"`;
- bila `/api/ready` gagal, perbaiki penyimpanannya sebelum menguji perangkat.

## Memeriksa bahwa semuanya berfungsi

Tanyakan ke aplikasi web, misalnya di `https://web.example.test/api/health`:

- `/api/health` hanya membuktikan bahwa backend menjawab;
- `/api/ready` membuktikan bahwa penyimpanannya siap dan menampilkan rincian operasional. Di produksi alamat ini hanya menjawab admin yang sudah masuk, atau permintaan dengan token yang benar di header `x-solar-tank-readiness-token`.

Bila `/api/health` berhasil tetapi `/api/ready` gagal, penyebabnya biasanya database: alamatnya, enkripsinya, daftar alamat yang diizinkan penyedia, atau jaringannya. Pemeriksaan `mysql-reading-rollup` harus lulus sebelum riwayatnya diandalkan, dan `mysql-location-taxonomy` sebelum **Regional** dan **Wilayah** diandalkan. Pemeriksaan `mysql-migrations` menyebutkan perintah yang masih harus dijalankan. Lihatlah setiap selesai rilis: tanpa migrasi 010 atau 011 halamannya terbuka dan bacaan tetap masuk, tetapi menyetujui alat atau memperbaruinya dari jauh gagal.

## Demo terpisah tanpa data sensitif

Untuk demo, layanan seperti Vercel juga bisa dipakai.

Syaratnya:

- hanya data contoh karangan;
- tidak ada kredensial asli;
- tidak ada bacaan sungguhan;
- tidak ada lokasi sensitif;
- pengaturannya diisi di halaman pengaturan layanan itu, bukan di berkas Git.

Cocok untuk:

- memperlihatkan FTM ke peninjau dengan cepat;
- memeriksa tampilan halaman;
- demo awal.

Batasannya:

- tidak otomatis cocok untuk perangkat lapangan;
- penyimpanan di memori tidak bisa diandalkan di sana, karena layanannya terus menyalakan dan mematikan programnya;
- dibutuhkan database bila riwayatnya harus bertahan;
- `/api/ready` harus berhasil sebelum demonya disebut siap. Jangan membagikan alamat itu tanpa akun admin atau token.

## Yang masih kurang

- backup terenkripsi dengan prosedur pemulihan yang teruji;
- nama domain final untuk produksi;
- penyiapan HTTPS final di server yang akhirnya dipilih;
- pengaturan produksi final untuk akun, termasuk SMTP, captcha, rahasia sesi, dan cookie aman;
- backup yang berjalan dengan sendirinya;
- pemantauan server;
- kalibrasi dan persetujuan keselamatan perangkat untuk setiap lokasi.

Penyimpanan di memori hanya untuk pengembangan: saat programnya dinyalakan ulang, data simulatornya hilang.

## Daftar periksa sebelum produksi

- Databasenya ada, dan semua migrasi sudah diterapkan.
- Tidak ada rahasia di Git.
- Admin pertama sudah dibuat.
- SMTP sudah diuji untuk kode sekali pakai admin, konfirmasi alamat email, dan reset kata sandi.
- Turnstile aktif untuk formulir publik, dan domainnya terdaftar di Cloudflare.
- `FTM_RELAY_SECRET` acak dan sama di kedua program.
- Tidak ada perangkat yang memakai kunci pengembangan atau kunci contoh.
- Kunci bersama untuk semua perangkat dimatikan.
- HTTPS aktif, dan MySQL tidak bisa dijangkau dari internet.
- Batas kiriman perangkat di aplikasi (120 per menit untuk setiap perangkat dan alamat) aktif. Perlindungan jaringan tambahan di luar aplikasi belum ada.
- Proses masuk, peran, persetujuan admin, dan penonaktifan akun sudah diuji.
- Backup sudah disiapkan, dan pemulihannya sudah pernah dilatih.
- Daftar lokasi, tangki, perangkat, dan kunci berasal dari database yang sebenarnya, bukan dari data contoh.
- Rumus volumenya sudah dikalibrasi.
- Perangkatnya sudah diuji keamanannya.
- Data yang tampil sudah disetujui.
- `/api/health` menjawab HTTP 200.
- `/api/ready` menjawab HTTP 200 dengan penyimpanan produksi.

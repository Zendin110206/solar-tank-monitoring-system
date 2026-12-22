# Aplikasi web di Vercel, backend di PC sendiri

[English](../deploy-pc-vercel.md) | **Bahasa Indonesia**

> **Dicocokkan dengan kode di branch `dev` pada 22 Desember 2026.** Langkah lokalnya dicoba hari itu. Langkah di Vercel dan tunnel tidak dicoba ulang.

Panduan ini menunjukkan satu cara memasang FTM: Vercel (layanan hosting untuk situs web) menampilkan halamannya, dan PC sendiri menjalankan backend dan databasenya. Hal umum seperti semua pengaturan, migrasi, dan daftar periksa ada di [Memasang FTM di server](deployment.md). Baca halaman itu dulu.

Repositori ini berisi dua aplikasi Next.js. Folder utama menjalankan backend API. `apps/web` menjalankan halaman, gambar, dan perantara (bagian yang meneruskan permintaan) untuk browser. Aturan, tipe, dan bagian tampilan yang dipakai keduanya ada di `src/`; tidak disalin.

```text
Browser -> https://web.example.test -> tunnel HTTPS -> backend di PC :3001 -> MySQL di PC yang sama
ESP8266 -----------------------------> tunnel HTTPS /api/ingest
```

Aplikasi web tidak punya sambungan ke MySQL, akses email atau Telegram, kunci akun, maupun kunci paket firmware. Semua itu dikerjakan backend di PC. Browser hanya berbicara dengan alamat aplikasi web, dan cookie masuknya (`HttpOnly`, jadi skrip di halaman tidak bisa membacanya) milik alamat itu. Aplikasi web meneruskan cookie itu ke backend bersama `FTM_RELAY_SECRET`. Backend tetap memeriksa sesi dan hak pengguna setiap kali.

## Coba secara lokal dulu

Gunakan Node.js 24 dan pnpm 9.15.3. Di folder utama:

```sh
pnpm install --frozen-lockfile
```

Tulis sendiri berkas pengaturan `.env.local` milik backend, dengan `.env.example` sebagai panduan. Tulis `apps/web/.env.local` dengan `apps/web/.env.example` sebagai panduan. Jangan meng-commit berkas ini. Rahasia sambungannya harus acak, minimal 32 karakter, dan sama di kedua berkas. Jangan memakai nilai contoh sebagai rahasia sungguhan.

Backend:

```dotenv
FTM_RELAY_SECRET="a-random-secret-of-32-characters-or-more"
APP_BASE_URL="http://localhost:3000"
AUTH_COOKIE_SECURE="false"
SOLAR_TANK_STORAGE_DRIVER="memory"
```

Aplikasi web:

```dotenv
FTM_BACKEND_URL="http://127.0.0.1:3001"
FTM_RELAY_SECRET="a-random-secret-of-32-characters-or-more"
```

Nyalakan keduanya di folder utama, masing-masing di terminalnya sendiri:

```sh
pnpm dev:backend
```

```sh
pnpm dev:web
```

Backend selalu mendengarkan `127.0.0.1`, biasanya di port 3001. Bila port itu dipakai program lain di komputer, isi `FTM_BACKEND_PORT` di terminal sebelum `pnpm dev:backend`, misalnya `$env:FTM_BACKEND_PORT="3011"` di PowerShell atau `export FTM_BACKEND_PORT=3011` di macOS dan Linux, lalu ubah `FTM_BACKEND_URL` aplikasi web dengan cara yang sama. Pengaturan ini dibaca `scripts/start-backend.mjs`, bukan dari `.env.local`. Di PC yang menjadi server jangan diisi, supaya backend tetap di 3001.

Buka `http://localhost:3000`. Penyimpanan di memori hanya untuk latihan dengan data perangkat; masuk dan pengajuan akun atau perangkat membutuhkan MySQL. Untuk itu, pakai database lokal di `deploy/local/compose.yaml`, seperti ditunjukkan [README](../../README.id.md#menjalankan-secara-lokal), atau server MySQL lokal sendiri. Jangan pernah mengarahkan pengujian ke database pilot. Migrasi 001–011 tetap seperti adanya.

## Backend di PC

1. Pasang Node.js 24, pnpm 9.15.3, dan MySQL di PC itu.
2. Batasi MySQL supaya hanya mendengarkan PC itu sendiri (`127.0.0.1`). Pakai database dan akun MySQL yang khusus untuk FTM.
3. Tulis pengaturan privat backend, terapkan migrasi ke database baru, dan buat akun admin pertama ([langkahnya](deployment.md#menyiapkan-database)). Pilih tempat backup yang bukan di PC ini.
4. Siapkan SMTP dan pengamanan akun sebelum orang masuk untuk pekerjaan sungguhan.
5. Build backend dan jalankan sebagai layanan Windows, dengan folder utama repositori sebagai folder kerjanya:

   ```sh
   pnpm build
   pnpm start:backend
   ```

6. Arahkan tunnel HTTPS (program yang memberi PC alamat di internet) ke `http://127.0.0.1:3001`. Port MySQL tidak pernah perlu dibuka ke internet. Tanpa nama domain sendiri, tunnel dengan alamat HTTPS sudah cukup untuk pilot; periksa seberapa andal dan apa batasannya sebelum dipakai sehari-hari. Jangan menaruh alamat tunnel sementara, yang sering berubah, di perangkat.

Uji tunnelnya dengan perangkat sungguhan sebelum diandalkan. Firmware v1 hanya punya memori 512 byte untuk setiap potongan data terenkripsi. Bila tunnel mengirim potongan yang lebih besar, perangkat tidak bisa tersambung. [Firmware v2](../firmware-v2.md) bertanya dulu ke server dan bisa memakai memori lebih banyak.

Pengaturan backend yang membedakan kedua alamat:

```dotenv
APP_BASE_URL="https://web.example.test"
DEVICE_INGEST_BASE_URL="https://api.example.test"
FTM_RELAY_SECRET="a-random-secret-of-32-characters-or-more"
AUTH_COOKIE_SECURE="true"
SOLAR_TANK_STORAGE_DRIVER="mysql"
```

`APP_BASE_URL` adalah alamat aplikasi web. Alamat ini dipakai di email konfirmasi dan reset kata sandi, dan di tautan unduh paket. `DEVICE_INGEST_BASE_URL` adalah alamat server PC, yang ditanam di paket firmware baru. Tanpa itu, FTM mempertahankan perilaku lamanya dan memakai alamat aplikasi web; pada susunan terpisah ini perangkat lalu tidak bisa mencapai backend, jadi di sini wajib diisi. Path dan kontrak perangkat `/api/ingest` tidak berubah.

Database baru tidak membutuhkan lokasi contoh. Dashboard menampilkan **Belum ada perangkat terdaftar** sampai perangkat pertama ada, dan pemeriksaan kesiapan menyebut keadaan ini `degraded`. Daftar yang baru terisi sebagian tetap dihitung sebagai galat. Data contoh hanya untuk database uji.

Backend menolak setiap permintaan tanpa kunci rahasia aplikasi web, dengan empat pengecualian: `/api/health`, dan tiga alamat untuk perangkat, `/api/ingest`, `/api/device-maintenance/check-in`, dan `/api/device-maintenance/firmware`. Ketiganya memeriksa kunci perangkat. Webhook Telegram (alamat yang dipanggil Telegram) masuk lewat aplikasi web, `/api/auth/telegram/webhook`, dan tetap membutuhkan rahasianya sendiri. Pemeriksaan kesehatan yang publik tidak membuktikan bahwa database atau SMTP siap; untuk itu, buka `/api/ready` lewat aplikasi web sebagai admin atau dengan token kesiapan.

## Pengaturan di Vercel

Pakai versi yang sudah diuji:

| Pengaturan       | Nilai                                        |
| ---------------- | -------------------------------------------- |
| Project Name     | nama yang masih bebas, misalnya `ftm-contoh` |
| Framework        | Next.js                                      |
| Root Directory   | `apps/web`                                   |
| Node.js          | 24.x                                         |
| Install Command  | bawaan untuk workspace pnpm                  |
| Build Command    | `pnpm build`, dijalankan di `apps/web`       |
| Output Directory | bawaan Next.js                               |

Aktifkan opsi **Include source files outside of the Root Directory in the Build Step** di Vercel, karena aplikasi web memakai bagian tampilan, aturan, dan tipe dari folder utama.

Variabel lingkungan aplikasi web:

- `FTM_BACKEND_URL`: alamat HTTPS tunnel ke PC, tanpa path `/api`;
- `FTM_RELAY_SECRET`: rahasia yang sama dengan backend. Rahasia ini tetap di server, jadi jangan pernah memberinya nama yang diawali `NEXT_PUBLIC_`;
- `AUTH_SESSION_COOKIE_NAME`: hanya bila nama cookie di backend diubah;
- `NEXT_PUBLIC_APP_ENV=production`;
- `NEXT_PUBLIC_MONITORING_REFRESH_INTERVAL_MS=20000`;
- `NEXT_PUBLIC_AUTH_CAPTCHA_SITE_KEY`: kunci situs, bila captcha di backend diaktifkan.

Jangan menyalin seluruh `.env.local` backend ke Vercel. Jangan memberi versi pratinjau akses ke database sungguhan tanpa keputusan yang jelas tentang lingkungan seperti itu. Untuk setiap permintaan yang mengubah sesuatu, backend membandingkan alamat pengirimnya dengan `APP_BASE_URL`; jadi versi pratinjau membutuhkan backend ujinya sendiri dengan alamat yang cocok.

Sesudah mengubah pengaturan ini, buat deployment baru di Vercel, karena yang lama tetap memakai nilai lama.

## Periksa sebelum dipakai

```sh
pnpm check
pnpm audit --prod
git diff --check
```

Lalu jalankan tes dengan server MySQL lokal (`pnpm test:integration`), dan coba ini di browser:

- masuk dengan kode sekali pakai, dan keluar;
- mengubah profil, dan sesinya;
- peran user dan admin;
- menyetujui akun dan perangkat;
- mengunduh paket firmware;
- menerima bacaan, dan penyegaran halaman;
- backup beserta pemulihannya.

Pastikan pengguna biasa tidak bisa menjalankan aksi admin atau membaca data pengguna lain. Coba juga yang harus gagal:

- permintaan dari situs lain;
- rahasia perantara yang salah;
- backend yang dimatikan.

PC-nya harus menyala dan tersambung ke internet. Saat backend mati, aplikasi web mengatakan layanannya belum tersedia; aplikasi web tidak menampilkan data contoh sebagai gantinya. Firmware v1 tidak punya simpanan tetap untuk bacaan yang belum terkirim, jadi data yang gagal dikirim bisa hilang.

## Keterbatasan susunan ini

Susunan ini memisahkan kedua program. Susunan ini tidak menyelesaikan semua yang dibutuhkan untuk operasi penuh:

- Pembaruan bertanda tangan dan pemeriksaan sertifikat server hanya ada di firmware v2, yang belum ada di perangkat terpasang.
- Pemakaian token akun sekali pakai yang konsisten masih perlu dikerjakan.

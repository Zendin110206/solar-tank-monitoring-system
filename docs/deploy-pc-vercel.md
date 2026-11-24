# Menjalankan FTM dengan frontend Vercel dan backend PC

Repositori ini memiliki dua aplikasi Next.js. Root repositori menjalankan
backend API. `apps/web` menjalankan halaman, aset, SSR, dan perantara HTTP untuk
browser. Domain, tipe, dan komponen bersama di `src/` tidak disalin.

```text
Browser -> https://web.example.test -> HTTPS tunnel -> API PC :3001 -> MySQL loopback
ESP8266 -----------------------------> HTTPS tunnel /api/ingest
```

Frontend tidak mempunyai koneksi MySQL, SMTP, Telegram, kunci autentikasi, atau
kunci enkripsi firmware. Pekerjaan itu dilakukan backend PC. Browser menggunakan
API dengan origin frontend yang sama; cookie HttpOnly tetap milik frontend.
Frontend mengirim cookie tersebut ke backend lewat koneksi server dengan
`FTM_RELAY_SECRET`. Backend tetap memvalidasi sesi dan hak akses pengguna.

## Pengembangan lokal

Gunakan Node.js 24 dan pnpm 9.15.3. Dari root repositori:

```powershell
pnpm install --frozen-lockfile
```

Buat `.env.local` backend secara manual menggunakan `.env.example` sebagai acuan.
Buat `apps/web/.env.local` menggunakan `apps/web/.env.example`. Jangan commit
berkas tersebut. Rahasia koneksi harus acak, minimal 32 karakter, dan sama di
kedua aplikasi. Jangan memakai nilai contoh sebagai rahasia operasional.

Backend:

```dotenv
FTM_RELAY_SECRET="isi-rahasia-koneksi-acak"
APP_BASE_URL="http://localhost:3000"
AUTH_COOKIE_SECURE="false"
SOLAR_TANK_STORAGE_DRIVER="memory"
```

Frontend:

```dotenv
FTM_BACKEND_URL="http://127.0.0.1:3001"
FTM_RELAY_SECRET="isi-rahasia-koneksi-acak"
```

Jalankan dua terminal dari root repositori:

```powershell
pnpm dev:backend
```

```powershell
pnpm dev:web
```

Backend selalu mendengarkan `127.0.0.1` dengan port bawaan 3001. Kalau port itu sudah
dipakai aplikasi lain di komputer, isi `FTM_BACKEND_PORT` di terminal sebelum
`pnpm dev:backend` (misalnya `$env:FTM_BACKEND_PORT="3011"`) dan samakan
`FTM_BACKEND_URL` frontend. Variabel ini dibaca `scripts/start-backend.mjs`, bukan dari
`.env.local`. Di PC server jangan diisi, supaya backend tetap di 3001.

Buka `http://localhost:3000`. Mode memory hanya untuk latihan telemetri; login
dan pengajuan akun/perangkat membutuhkan MySQL. Untuk integrasi lokal, gunakan
stack di `deploy/local/compose.yaml` atau MySQL lokal yang disiapkan sendiri.
Jangan arahkan pengujian ke database pilot lama. Migrasi 001–009 tetap utuh.

## Backend PC operasional

1. Pasang Node.js 24, pnpm 9.15.3, dan MySQL pada PC server.
2. Batasi MySQL pada loopback. Gunakan database dan akun MySQL khusus FTM.
3. Buat konfigurasi privat backend, terapkan migrasi ke database baru, dan buat
   akun admin dengan skrip yang tersedia. Tentukan penyimpanan backup di luar PC.
4. Siapkan SMTP dan pengamanan akun sebelum mengaktifkan login operasional.
5. Build dan jalankan sebagai layanan Windows dengan direktori kerja root repo:

   ```powershell
   pnpm build
   pnpm start:backend
   ```

6. Tunnel HTTPS diarahkan ke `http://127.0.0.1:3001`. Tidak perlu membuka port
   MySQL ke internet. Tanpa domain sendiri, tunnel dengan alamat HTTPS tetap dapat
   dipakai untuk pilot; evaluasi ketersediaan dan batas layanannya sebelum
   operasional. Jangan memakai URL tunnel sementara yang sering berubah pada ESP.

Konfigurasi backend yang membedakan dua alamat:

```dotenv
APP_BASE_URL="https://web.example.test"
DEVICE_INGEST_BASE_URL="https://api.example.test"
FTM_RELAY_SECRET="isi-rahasia-koneksi-acak"
AUTH_COOKIE_SECURE="true"
SOLAR_TANK_STORAGE_DRIVER="mysql"
```

`APP_BASE_URL` adalah alamat frontend untuk email verifikasi/reset dan tautan
unduh paket. `DEVICE_INGEST_BASE_URL` adalah origin server PC yang ditanam ke
paket firmware baru. Jika tidak diisi, pembuatan firmware mempertahankan perilaku
lama dengan alamat aplikasi; pada sistem terpisah ini alamat ingest wajib diisi.
Path dan kontrak perangkat `/api/ingest` tidak berubah.

Database baru tidak perlu diisi seed lokasi contoh. Dashboard menampilkan
registry kosong sampai perangkat pertama didaftarkan; pemeriksaan kesiapan
menandainya sebagai kondisi `degraded`. Registry yang terisi sebagian tetap
ditolak sebagai inkonsistensi. Data contoh hanya dipakai dalam database uji.

Backend menolak permintaan API tanpa kunci relay, kecuali `/api/health` dan
`/api/ingest`. Ingest tetap memeriksa kunci perangkat memakai aturan yang ada.
Webhook Telegram masuk melalui URL frontend `/api/auth/telegram/webhook` dan
tetap memerlukan secret webhook Telegram. Pemeriksaan kesehatan publik tidak
menjamin database atau SMTP siap; gunakan `/api/ready` lewat frontend dengan
sesi admin atau token kesiapan yang sah.

## Konfigurasi Vercel

Gunakan revisi yang sudah diuji:

| Pengaturan       | Nilai                        |
| ---------------- | ---------------------------- |
| Project Name     | `ftm-contoh` jika tersedia   |
| Framework        | Next.js                      |
| Root Directory   | `apps/web`                   |
| Node.js          | 24.x                         |
| Install Command  | bawaan workspace pnpm        |
| Build Command    | `pnpm build` dari `apps/web` |
| Output Directory | bawaan Next.js               |

Aktifkan opsi Vercel **Include source files outside of the Root Directory in the
Build Step** karena frontend memakai komponen/domain/tipe bersama dari root.

Environment frontend:

- `FTM_BACKEND_URL`: origin HTTPS tunnel PC, tanpa path `/api`.
- `FTM_RELAY_SECRET`: rahasia koneksi yang sama dengan backend. Server-only;
  jangan beri awalan `NEXT_PUBLIC_`.
- `AUTH_SESSION_COOKIE_NAME`: hanya diperlukan jika nama cookie backend diubah.
- `NEXT_PUBLIC_APP_ENV=production`.
- `NEXT_PUBLIC_MONITORING_REFRESH_INTERVAL_MS=20000`.
- `NEXT_PUBLIC_AUTH_CAPTCHA_SITE_KEY`: kunci situs jika captcha backend diaktifkan.

Jangan salin seluruh `.env.local` backend ke Vercel. Jangan mengaktifkan preview
dengan akses ke database operasional tanpa kebijakan lingkungan tersendiri.
Backend memeriksa origin mutasi terhadap `APP_BASE_URL`; preview memerlukan
backend pengujian dengan alamat frontend preview yang cocok.

## Pemeriksaan sebelum digunakan

```powershell
pnpm check
pnpm audit --prod
git diff --check
```

Lanjutkan dengan pengujian MySQL lokal (`pnpm test:integration`) dan uji dari
browser: login/OTP, logout, pembaruan profil, sesi, peran user/admin, persetujuan
akun/perangkat, unduhan firmware, ingest, pembaruan dashboard, dan backup/restore.
Verifikasi bahwa user biasa tidak bisa memanggil aksi admin atau membaca data
pengguna lain. Uji penolakan Origin asing, kunci relay salah, dan backend mati.

PC harus menyala dan terhubung internet. Saat backend mati, frontend memberikan
respons layanan belum tersedia, bukan data contoh pengganti. Firmware lama belum
memiliki antrean offline persisten; data yang gagal dikirim dapat hilang.

Perubahan ini menyiapkan pemisahan deployment, bukan menyelesaikan seluruh
temuan audit awal. Pengamanan OTA/TLS firmware dan konsistensi konsumsi token
autentikasi perlu diselesaikan sebelum penggunaan operasional penuh.

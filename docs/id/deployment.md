# Deployment

> **Status dokumen:** perintah dan pengaturan dicocokkan dengan kode pada 31 Oktober 2026.
> Angka operasional di bagian "Status Saat Ini" adalah pemeriksaan bertanggal 14 Juli 2026;
> snapshot terbaru ada di README dan `docs/current-operational-truth.md`. Cara menjalankan lokal
> yang lengkap ada di README.

Dokumen ini menjelaskan deployment yang aktif, cara menyiapkan environment lain,
dan batas klaim operasionalnya.

## Status Saat Ini

Saat ini aplikasi aktif di Vercel dan memakai Aiven MySQL untuk pilot operasional
serta peninjauan tim. Pemeriksaan 14 Juli 2026 membuktikan landing page dan
`/api/health` merespons HTTP 200, sedangkan registry database berisi 3 site,
3 tangki, dan 3 device. Deployment tersebut belum boleh dianggap sebagai sistem
production-hardened sampai pemulihan backup, kalibrasi perangkat, observability,
alerting, pembatasan akses per lokasi, dan rollback selesai diuji.

Yang sudah aman dilakukan:

- menjalankan aplikasi lokal;
- menjalankan simulator lokal;
- menguji API lokal;
- mengecek aplikasi hidup lewat `/api/health`;
- mengecek kesiapan storage aktif lewat `/api/ready` memakai session admin atau token operasional di production;
- menguji mode memory store;
- menyiapkan migration dan seed MySQL untuk latihan registry monitoring dan persistent storage;
- menjalankan setup MySQL lewat `pnpm db:setup:mysql`;
- membuat hash key device pilot lewat `pnpm pilot:hash-key`;
- memvalidasi dan apply registry pilot lokal lewat `pnpm pilot:registry`;
- mengirim smoke payload real-format lewat `pnpm pilot:smoke`;
- membuat backup MySQL manual lewat `pnpm db:backup:mysql`;
- menjalankan migration auth lewat `pnpm db:migrate:auth` dan `pnpm db:migrate:auth-recovery`;
- membuat admin awal lewat `pnpm auth:create-admin`;
- menguji login, pengajuan akses, verifikasi email, reset password, dan halaman admin jika env auth lengkap;
- menjalankan `pnpm check`;
- membangun production build lokal.

Yang belum final:

- backup terenkripsi dengan SOP restore yang telah diuji;
- domain production final;
- HTTPS production final di server pilihan akhir;
- konfigurasi auth production final, termasuk SMTP, CAPTCHA, session secret, dan cookie secure;
- backup;
- monitoring server;
- kalibrasi serta persetujuan keselamatan device fisik per lokasi.

Untuk status operasional terbaru, baca juga:

```text
docs/current-operational-truth.md
docs/database-backup.md
```

## Menjalankan Lokal

```powershell
pnpm install
pnpm dev
```

Buka:

```text
http://localhost:3000
```

Cek aplikasi hidup:

```powershell
curl.exe http://localhost:3000/api/health
```

Cek storage aktif:

```powershell
curl.exe http://localhost:3000/api/ready
```

Perbedaan penting:

```text
/api/health hanya membuktikan aplikasi hidup.
/api/ready membuktikan storage aktif siap dan berisi detail operasional. Di production,
akses endpoint ini hanya untuk admin yang login atau request dengan header
`x-solar-tank-readiness-token`.
```

Jika `/api/health` sukses tetapi `/api/ready` gagal, biasanya masalah ada pada
database, connection string, SSL, allowlist, atau jaringan.

Build lokal:

```powershell
pnpm build
pnpm start
```

Jika ingin mencoba storage MySQL lokal atau cloud, isi `.env.local` dengan `MYSQL_DATABASE_URL`, jalankan `pnpm db:setup:mysql`, lalu set `SOLAR_TANK_STORAGE_DRIVER="mysql"`.

Untuk database lama yang sudah aktif, jalankan `pnpm db:migrate:auth-telegram`
sebelum men-deploy command Telegram baru. Migration ini menambahkan invariant
satu chat Telegram untuk satu akun FTM dan diperiksa oleh `/api/ready`. Jika ada
binding ganda dari versi lama, binding yang paling baru diverifikasi dipertahankan
dan pelepasan binding lama dicatat pada audit log.

Setelah mengubah `.env.local`, restart `pnpm dev`. Perubahan environment tidak
selalu terbaca hanya dengan menekan tombol refresh dashboard.

## Deployment Pilot Vercel + Aiven MySQL

Alur yang aktif dipakai saat ini:

```text
Device real atau smoke test
  -> Vercel URL
  -> /api/ingest
  -> Cloud MySQL
  -> dashboard/detail
```

Environment di Vercel harus diisi lewat dashboard Vercel, bukan file Git:

```env
SOLAR_TANK_STORAGE_DRIVER="mysql"
SOLAR_TANK_ALLOW_GLOBAL_DEVICE_KEY_FALLBACK="false"
MYSQL_DATABASE_URL="mysql://..."
MYSQL_CONNECTION_LIMIT="1"
MYSQL_SSL_MODE="required"
AUTH_SECRET="..."
AUTH_REQUIRE_ADMIN_OTP="true"
AUTH_ENABLE_REGISTER="true"
AUTH_ALLOW_PASSWORD_RESET="true"
AUTH_REQUIRE_EMAIL_VERIFICATION_FOR_APPROVAL="true"
AUTH_COOKIE_SECURE="true"
APP_BASE_URL="https://solar-tank-monitoring-system.vercel.app"
DEVICE_PACKAGE_ENCRYPTION_KEY="..."
DEVICE_PACKAGE_DOWNLOAD_TTL_DAYS="7"
DEVICE_PACKAGE_MAX_DOWNLOADS="3"
AUTH_CAPTCHA_PROVIDER="turnstile"
NEXT_PUBLIC_AUTH_CAPTCHA_SITE_KEY="..."
AUTH_CAPTCHA_SECRET_KEY="..."
SMTP_HOST="..."
SMTP_PORT="587"
SMTP_USER="..."
SMTP_PASS="..."
SMTP_FROM="FTM <noreply@example.com>"
SMTP_SECURE="false"
```

Jika provider memberi CA certificate, isi `MYSQL_SSL_CA` di environment Vercel.
Pastikan `APP_BASE_URL` memakai domain aplikasi yang benar. Production tidak
boleh memakai localhost karena URL ini dipakai untuk link verifikasi email dan
reset password. `AUTH_CAPTCHA_PROVIDER` hanya menerima `disabled` atau
`turnstile`; salah ketik akan membuat readiness gagal supaya masalah terlihat
sebelum dipakai user.

`DEVICE_PACKAGE_ENCRYPTION_KEY` wajib diisi di production karena paket firmware
disimpan terenkripsi. Buat nilainya sekali, simpan di password manager, lalu
pakai nilai yang sama selama paket firmware lama masih perlu bisa dibuka.
Contoh membuat key dari terminal:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Langkah pilot:

```powershell
pnpm db:setup:mysql
pnpm pilot:hash-key
Copy-Item config/pilot-registry.example.json config/pilot-registry.local.json
# edit config/pilot-registry.local.json sampai koordinat dan hash device sudah real/approved
pnpm pilot:registry --dry-run
pnpm pilot:registry
$env:PILOT_API_BASE_URL="https://solar-tank-monitoring-system.vercel.app"
$env:PILOT_DEVICE_ID="pilot-contoh-a-01"
$env:PILOT_DEVICE_KEY="key-asli-device"
pnpm pilot:smoke
```

Jika database production sudah ada dan tidak boleh di-seed ulang, jangan pakai
`pnpm db:setup:mysql`. Jalankan migration satu per satu, lalu apply registry
yang memang sudah disetujui:

```powershell
pnpm db:migrate:mysql
pnpm db:migrate:auth
pnpm db:migrate:auth-recovery
pnpm db:migrate:device-provisioning
pnpm db:migrate:device-request-fields
pnpm db:migrate:helpdesk
pnpm db:migrate:reading-rollup
pnpm db:migrate:auth-telegram
pnpm db:migrate:site-taxonomy
```

Catatan:

- `config/pilot-registry.local.json` tidak boleh di-commit;
- `config/pilot-registry.example.json` hanya template aman dan sengaja belum memakai koordinat/hash final;
- key asli device tidak boleh masuk repo;
- fallback global key harus `false` untuk pilot;
- jika `/api/ready` gagal, jangan lanjut uji device sebelum storage diperbaiki;
- jalankan `pnpm db:backup:mysql` sebelum migration pada database operasional;
- check readiness `mysql-reading-rollup` harus lulus sebelum writer rollup dianggap siap;
- check readiness `mysql-location-taxonomy` harus lulus agar Regional dan Wilayah aman dibaca aplikasi;
- setelah mengubah env Vercel, lakukan redeploy.

## Opsi Deployment Development/Demo Terpisah

Untuk demo tanpa data sensitif, aplikasi bisa diarahkan ke platform seperti Vercel.

Syarat:

- hanya data contoh public-safe;
- tidak ada credential asli;
- tidak ada payload real;
- tidak ada lokasi sensitif;
- env var diisi lewat dashboard platform, bukan file Git.

Kelebihan:

- mudah dibuka reviewer;
- cepat untuk validasi tampilan;
- cocok untuk demo awal.

Batasan:

- tidak otomatis cocok untuk perangkat lapangan;
- memory store tidak stabil di serverless;
- perlu database jika ingin history bertahan.
- `/api/ready` harus sukses sebelum URL demo dianggap siap dipakai reviewer. Jangan
  membuka endpoint ini sebagai URL publik tanpa session admin atau token readiness.

## Environment Variable

Jangan upload `.env.local`.

Gunakan `.env.example` sebagai referensi nama variabel.

Daftar lengkap variabel beserta penjelasan dan nilai bawaannya ada di dua tempat yang selalu
sejalan:

- `.env.example`: nama variabel dan contoh nilai kosong/placeholder;
- katalog pengaturan `src/lib/config/server-env.ts` (khusus server) dan
  `src/lib/config/public-env.ts` (`NEXT_PUBLIC_*`, ikut ke browser). Kode hanya membaca pengaturan
  lewat katalog ini, dan ESLint menolak `process.env` di tempat lain.

Kelompok utama:

| Kelompok             | Contoh variabel                                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Aplikasi             | `APP_BASE_URL`, `NEXT_PUBLIC_APP_ENV`, `NEXT_PUBLIC_MONITORING_REFRESH_INTERVAL_MS`                                      |
| Storage dan database | `SOLAR_TANK_STORAGE_DRIVER`, `MYSQL_DATABASE_URL`, `MYSQL_SSL_MODE`, `MYSQL_SSL_CA`                                      |
| Perangkat            | `SOLAR_TANK_ALLOW_GLOBAL_DEVICE_KEY_FALLBACK`, `SOLAR_TANK_AUTO_PROVISION_DEVICES`, `SOLAR_TANK_DEVICE_PROVISIONING_KEY` |
| Paket firmware       | `DEVICE_PACKAGE_ENCRYPTION_KEY`, `DEVICE_PACKAGE_DOWNLOAD_TTL_DAYS`, `DEVICE_PACKAGE_MAX_DOWNLOADS`                      |
| Pemeliharaan jauh    | `FTM_FIRMWARE_SIGNING_PUBLIC_KEY` (kunci publik saja), `FTM_FIRMWARE_IMAGE_DIR`, `FTM_FIRMWARE_IMAGE_MAX_BYTES`          |
| Akun dan sesi        | `AUTH_SECRET`, `AUTH_REQUIRE_ADMIN_OTP`, `AUTH_ENABLE_REGISTER`, `AUTH_COOKIE_SECURE`, `AUTH_*_TTL_SECONDS`              |
| Email                | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `SMTP_SECURE`                                           |
| Captcha              | `AUTH_CAPTCHA_PROVIDER`, `NEXT_PUBLIC_AUTH_CAPTCHA_SITE_KEY`, `AUTH_CAPTCHA_SECRET_KEY`                                  |
| Telegram             | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_ADMIN_GROUP_CHAT_ID`, `TELEGRAM_TOPIC_*_THREAD_ID`            |
| Pemeriksaan kesiapan | `READINESS_CHECK_TOKEN`                                                                                                  |
| Backup               | `MYSQL_BACKUP_OUTPUT_DIR`, `MYSQL_BACKUP_RETENTION_DAYS`                                                                 |

Variabel `PILOT_*` hanya dipakai skrip operasional pilot.

## Checklist Sebelum Production

- Database sudah tersedia.
- Secret tidak ada di Git.
- Migration monitoring dan auth sudah dijalankan.
- Admin awal sudah dibuat.
- SMTP sudah diuji untuk OTP admin, verifikasi email, dan reset password.
- Turnstile sudah aktif untuk form publik dan domain production sudah terdaftar di Cloudflare.
- API key device tidak memakai key development/contoh.
- Fallback global device key dimatikan.
- HTTPS aktif.
- Batas kiriman ingest aplikasi (120 per menit per perangkat dan alamat) sudah aktif; perlindungan
  jaringan tambahan di luar aplikasi belum ada.
- User login, role, approval admin, dan deaktivasi akun sudah diuji.
- Backup database disiapkan.
- Registry site, tank, device, dan key berasal dari database yang dikelola.
- Rumus volume sudah dikalibrasi.
- Device fisik diuji aman.
- Data yang ditampilkan sudah disetujui.
- `/api/health` mengembalikan HTTP 200.
- `/api/ready` mengembalikan HTTP 200 untuk storage production/pilot.

## Catatan Penting

Setelah deployment baru, tab yang masih terbuka membawa kode lama. Bila formulir dikirim dari tab itu, server tidak mengenali aksinya, isi formulir tidak tersimpan, dan dashboard menampilkan halaman error sampai halaman dimuat ulang. Ini terjadi pada setiap deployment, jadi beri tahu pengguna untuk memuat ulang halaman setelah rilis.

Memory store saat ini hanya untuk development.

Jika server restart, data hasil simulator hilang.

Untuk deployment yang perlu history, storage harus memakai database. Fondasi MySQL sudah tersedia untuk registry monitoring, reading, dan auth. Production tetap membutuhkan SMTP, Turnstile, HTTPS, backup/restore, rotasi key device, monitoring server, dan prosedur operasional. Detail deployment pilihan akhir ditunda sampai keputusan tim berikutnya.

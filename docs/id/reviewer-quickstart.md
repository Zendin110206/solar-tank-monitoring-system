# Memeriksa FTM di komputer sendiri

[English](../reviewer-quickstart.md) | **Bahasa Indonesia**

> **Dicocokkan dengan kode di branch `dev` pada 22 Desember 2026.** Panduan ini untuk orang yang ingin
> meninjau FTM di komputer sendiri dengan data karangan. Perubahan di `dev` belum dirilis; versi yang
> sudah dirilis ada di `main`.

## 1. Siapkan folder pemeriksaan

Yang dibutuhkan: Git, Node.js **24**, pnpm **9.15.3**, dan Docker Desktop yang sedang
berjalan. Versi Node.js tercatat di `.nvmrc`, sedangkan versi pnpm di `package.json`.

```sh
git clone --branch dev https://github.com/Zendin110206/solar-tank-monitoring-system.git
cd solar-tank-monitoring-system
corepack enable
node --version
pnpm --version
pnpm install --frozen-lockfile
```

Di Windows, `corepack enable` butuh terminal yang dibuka sebagai Administrator. Tanpa hak itu, lewati perintah itu dan pasang pnpm dengan
`npm install -g pnpm@9.15.3`.

`--frozen-lockfile` mempertahankan versi pustaka persis seperti yang sudah
dicatat. Untuk mengubah kode, buat branch kerja dari `origin/dev` sesuai
[panduan kontribusi](CONTRIBUTING.md#alur-kerja-harian).

Gunakan folder baru yang tidak memuat pengaturan produksi. Jangan menyalin
pengaturan dari aplikasi pilot atau folder kerja orang lain. Alamat aplikasi,
database, dan penangkap email harus mengarah ke komputer sendiri. Token Telegram
tidak diperlukan untuk pemeriksaan lokal.

## 2. Jalankan dengan database dan penangkap email lokal

Ikuti [Menjalankan secara lokal](../../README.id.md#menjalankan-secara-lokal) di README.
Bagian itu memuat pengaturan lokal, migrasi 001–011 (pembuatan tabel),
data contoh, akun admin `admin@example.test`, dan cara menyalakan kedua program.
Gunakan database lokal yang khusus disiapkan untuk pemeriksaan ini.

Sebelum menjalankan `pnpm db:setup:mysql` atau `pnpm auth:create-admin`, pastikan
host, port, dan nama database tujuannya sesuai. Contoh bawaan memakai
`127.0.0.1:3307/ftm_local`. Jika port itu sudah dipakai, ubah port kontainer
dan pengaturan aplikasi bersama-sama; jangan memakai database milik pekerjaan
lain.

| Alamat bawaan           | Kegunaan                                                                                                              |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `http://localhost:3000` | Aplikasi web. Alamat ini yang dibuka di browser                                                                       |
| `http://127.0.0.1:3001` | Backend API. Simulator dan perangkat mengirim ke alamat ini; tidak ada halamannya                                     |
| `http://127.0.0.1:8026` | Penangkap email Mailpit: kode sekali pakai admin, konfirmasi email, reset kata sandi, dan tautan unduh paket firmware |

Masuk lewat `/login` dengan akun lokal. Kode sekali pakainya dibaca di
Mailpit. Pengguna yang baru mendaftar tetap harus mengonfirmasi email dan menunggu
persetujuan admin. Jangan memakai akun atau alamat email sungguhan.

Tanpa MySQL, mode `memory` hanya cukup untuk halaman publik dan
penerimaan data perangkat. Data di memori hilang saat programnya dinyalakan
ulang. Masuk dan dashboard selalu membutuhkan tabel akun di MySQL.

## 3. Periksa siapa yang boleh membuka halaman mana

| Halaman                                                                                | Akses                                                                |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `/`, `/login`, `/register`, `/forgot-password`, `/reset-password`                      | Semua orang; tiga yang pertama mengalihkan pengguna yang sudah masuk |
| `/dashboard`                                                                           | Pengguna aktif dan admin                                             |
| `/dashboard/ringkas/tanks/<tankId>`                                                    | Pengguna aktif dan admin                                             |
| `/dashboard/detail`, `/dashboard/tanks/<tankId>`                                       | Admin                                                                |
| `/dashboard/devices/request`                                                           | Pengguna aktif dan admin                                             |
| `/dashboard/admin/device-requests`, `/dashboard/admin/users`, `/dashboard/admin/audit` | Admin                                                                |
| `/dashboard/profile`, `/dashboard/account/security`, `/dashboard/contact`              | Pengguna aktif dan admin                                             |

Pilih tangki lewat dashboard supaya `tankId` (nama tangki di sistem) sesuai dengan
data lokal. Pengunjung yang belum masuk diarahkan ke halaman masuk ketika membuka
dashboard. Pengguna biasa yang membuka halaman admin diarahkan ke
`/unauthorized`.

## 4. Hidup belum tentu siap

```sh
curl -i http://localhost:3000/api/health
curl -i http://localhost:3000/api/ready
```

Di Windows PowerShell yang lama, tulis `curl.exe`, bukan `curl`.

- `/api/health` terbuka untuk umum dan memeriksa bahwa aplikasi dapat menjawab.
  Hasilnya tidak membuktikan database tersambung.
- `/api/ready` memeriksa penyimpanan, tabel, serta pengaturan akun,
  email, captcha, Telegram, perangkat, paket firmware, dan backup. Daftar `checks`
  di jawabannya menunjukkan bagian yang belum siap.
- Tanpa masuk, `/api/ready` hanya menjawab bila aplikasi tidak berjalan dalam mode
  produksi dan `READINESS_CHECK_TOKEN` kosong. Selain itu diperlukan akun
  admin atau token yang cocok, dan permintaan tanpa keduanya menerima HTTP `401`.
- Jika tidak ada kesalahan, `/api/ready` membalas HTTP `200`, dengan status `ready`
  atau `degraded`. Jika ada kesalahan, balasannya HTTP `503` dan status
  `not_ready`. Pengaturan lokal yang belum lengkap dapat menghasilkan peringatan
  atau kesalahan; baca pemeriksaan mana yang dimaksud.

Jangan mengisi token layanan sungguhan hanya untuk melihat status `ready`, dan jangan menyimpulkan darinya
bahwa backup sudah teruji. Keterbatasan backup dijelaskan di
[database-backup.md](database-backup.md).

## 5. Kirim satu pembacaan lokal dan periksa hasilnya

Setelah data contoh ada di MySQL dan kedua program berjalan, buka terminal lain di
folder yang sama:

```sh
pnpm simulate:device --base-url http://127.0.0.1:3001 --device demo-tph-01 --key demo-tph-key --start-percent 73 --once
```

Nama dan kunci itu adalah contoh lokal dari data contoh. Simulator
(program yang mengirim data sebagai pengganti perangkat) mengirim satu kali lalu berhenti. Pastikan
alamatnya tetap lokal. Periksa keberhasilan kiriman, kemudian buka tangki yang
sesuai di dashboard untuk melihat pembacaan terbaru dan riwayatnya.

Jangan menyimpulkan bahwa nilai liter selalu sama dengan contoh perhitungan
simulator: server mencocokkan konfigurasi kiriman dengan registry (daftar tangki
dan perangkat) sebelum menentukan nilai yang disimpan.

Untuk melihat API satu tangki, buka alamat berikut **di browser yang sudah masuk**.
Ganti `<tankId>` dengan nama tangki lokal, misalnya `tank-tph-main`:

```text
http://localhost:3000/api/tanks/<tankId>
http://localhost:3000/api/tanks/<tankId>/readings?range=24h
```

Keduanya memerlukan sesi yang sudah masuk. `curl` tanpa cookie itu menerima HTTP `401`,
bukan data tangki. Tangki yang tidak ditemukan menerima HTTP `404`; API riwayat
juga membalas `404` bila belum ada pembacaan. Jawaban riwayat
mencantumkan kembali parameter `range`, tetapi parameter itu belum menyaring apa pun.
Perilaku itu perlu diperbaiki terpisah; di sini perilakunya dijelaskan seperti
adanya sekarang.

## 6. Jalankan pemeriksaan otomatis

```sh
pnpm check
pnpm audit --prod
git diff --check
```

`pnpm check` memeriksa format, tipe TypeScript, dan aturan kode, menjalankan
tes unit dan karakterisasi, lalu merakit (_build_) kedua program. Tes karakterisasi
mengunci perilaku sekarang, termasuk yang diketahui perlu diperbaiki.
Audit pustaka diperiksa terpisah; CI (pemeriksaan otomatis di GitHub) menolak
celah tingkat tinggi atau kritis pada pustaka produksi.

Tes integrasi dengan MySQL tidak termasuk dalam `pnpm check`. Ikuti
[bagian Tes](CONTRIBUTING.md#tes) untuk mengisi `FTM_TEST_MYSQL_URL` dengan
alamat MySQL lokal, lalu jalankan:

```sh
pnpm test:integration
```

Setiap berkas tes membuat database sementara `ftm_it_*`, menerapkan migrasi,
lalu menghapus database buatannya. Akun MySQL pengujian harus boleh membuat dan
menghapus database tersebut. Tesnya mencakup penyimpanan bacaan (juga yang terlambat),
pengajuan sampai aktivasi perangkat, ganti firmware perangkat aktif, pengaturan dan pembaruan jarak jauh,
batas jumlah permintaan, dan apa persisnya yang dihapus saat bacaan direset.

## 7. Bila pemeriksaan gagal

- Simulator tidak bisa mengirim: periksa alamat dan port backend, data perangkat lokal,
  dan kunci contohnya. [Tabel semua pilihan](device-ingestion.md#mencoba-dengan-simulator)
  menjelaskan arti masing-masing. Jangan melonggarkan pemeriksaan kunci.
- Dashboard tidak terbuka: pastikan MySQL berjalan dan migrasi akun sudah diterapkan. Lalu masuk
  dengan akun lokal yang aktif dan perannya sesuai.
- `/api/ready` membalas `401`: baca aturan akses di atas. Jika `503`, baca
  `checks` sebelum menyimpulkan semuanya rusak.
- Tes integrasi menolak koneksi: pastikan targetnya MySQL lokal dan akun pengujian
  memiliki izin membuat database sementara.
- Pemeriksaan kode gagal: perbaiki penyebabnya sebelum push. Jangan melewati
  pemeriksaan atau mengurangi ketatnya tes.

Skrip `pilot:registry`, `pilot:smoke`, dan `db:backup:mysql` adalah alat
operasional. Penjelasannya ada di [perintah dan folder](commands.md#untuk-yang-mengoperasikan-ftm), dan pemeriksaan lokal ini tidak
membutuhkannya. Langkah registrasi pilot yang dahulu dimuat di sini
tetap tersedia di [panduan lapangan Juli 2026](field-pilot-5-sto-guide.md);
dokumen itu berstatus riwayat dan perlu diperiksa ulang sebelum dipakai.
Pemeriksaan lokal tidak membuktikan kalibrasi sensor,
keamanan instalasi fisik, pemulihan backup, atau kesiapan produksi penuh.

# Aturan Kerja untuk Kontributor dan Alat Bantu

[English](../../AGENTS.md) | **Bahasa Indonesia**

Berkas ini merangkum aturan teknis yang wajib diikuti siapa pun yang mengubah
repositori ini, termasuk alat bantu pemrograman otomatis. Penjelasan lengkap ada
di [CONTRIBUTING.md](CONTRIBUTING.md) dan [docs/architecture.md](../architecture.md).

## Ringkasan proyek

FTM (Fuel Tank Management) menunjukkan sisa solar di tangki genset di gedung STO.
Perangkat ESP8266 mengirim data ke `POST /api/ingest`. Aplikasi yang ditulis dengan Next.js,
TypeScript, dan MySQL menyimpan dan menampilkannya. FTM adalah pilot
operasional yang sedang dipakai.

Basis kodenya satu, dan berjalan sebagai dua program: backend API di folder utama, dan aplikasi web di `apps/web`.

## Perintah

```text
pnpm install --frozen-lockfile
pnpm dev:backend         # backend API untuk pengembangan, http://127.0.0.1:3001
pnpm dev:web             # aplikasi web untuk pengembangan, http://localhost:3000
pnpm format              # rapikan format semua berkas (Prettier)
pnpm check               # format:check + typecheck + lint + test + build + build:web (wajib lulus)
pnpm typecheck | pnpm lint | pnpm test | pnpm build | pnpm build:web
pnpm test:integration    # butuh FTM_TEST_MYSQL_URL ke MySQL lokal (localhost saja)
pnpm audit --prod
git diff --check
docker compose -f deploy/local/compose.yaml up -d   # MySQL dan penangkap email lokal
```

Pakai Node.js 24 dan pnpm 9.15.3. Dokumentasi Next.js versi yang terpasang ada di
`node_modules/next/dist/docs/`; rujuk dokumen itu, bukan ingatan tentang versi lain.

## Struktur

- `apps/web/` — aplikasi web: halaman dan server action di `src/app/`, adaptor dan perantara ke backend di `src/backend/`, gambar di `public/`. Tidak berisi kode database.
- `src/app/api/` — route handler (`**/route.ts`) backend API. Dibuat tipis.
- `src/backend/` — aturan akses backend, serta kueri dan aksi yang dipanggil aplikasi web.
- `src/features/<module>/` — `monitoring`, `devices`, `admin`, `auth`, `helpdesk`. Bentuk folder (ADR 0011):
  `components/`, `domain/` (logika murni), `server/` (layanan), `server/repositories/`
  (SQL), `types/`, dan `tests/`. Impor dari modul lain memakai alias `@/features/<module>/...`; impor di dalam modul memakai jalur relatif (dicek ESLint). Koneksi database
  bersama ada di `src/lib/database/` dan hanya dipakai repositori.
- `src/components/` — kerangka halaman bersama dan kit UI.
- `database/migrations/` — migrasi MySQL berurutan; `database/seeds/` — data contoh karangan.
- `firmware/templates/` — templat firmware: v1 (dibekukan) dan v2.
- `scripts/` — migrasi, simulator, dan alat operasional.
- `docs/` — dokumentasi; keputusan ada di `docs/decisions/`. Bahasa Inggris adalah versi utama, dan versi
  Indonesianya di `docs/id/` sama lengkap (README: `README.id.md`). Keduanya diubah di pull request yang sama.

## Aturan lapisan

```text
apps/web/src/app → apps/web/src/backend → HTTP → src/app/api
src/app/api → layanan modul → repositori (SQL) → koneksi database
```

- Halaman, route handler, server action, dan komponen tidak memuat repositori,
  koneksi database, atau `mysql2`, juga lewat `import()` atau `require()`. Aturan ini
  dicek ESLint. Backend mengambil datanya lewat layanan di `server/` modul.
- Aplikasi web memanggil backend lewat `apps/web/src/backend/`. Dari kode backend hanya tipe yang boleh diimpor. Aturan ini dicek ESLint, dan `pnpm build:web` memeriksa bahwa tidak ada pustaka backend yang ikut masuk.
- Rumus operasional (volume, status, sisa jam genset, konsumsi) hanya di satu
  tempat, tanpa masukan atau keluaran data, dan diberi tes.
- Layanan di `server/` hanya memakai repositori modulnya sendiri (jalur relatif pendek).
  Data modul lain diakses lewat layanan modul itu. Aturan ini dicek ESLint.
- Client component tidak mengimpor kode khusus server.
- Tampilan baru memakai kit UI di `src/components/ui/` (`Card`, `StatusPill`,
  `FormErrorMessage`, `ActionMessage`, `SelectField`, kelas tombol) sebelum menulis markup sendiri.
- Setiap pilihan (dropdown) memakai `SelectField`, bukan `<select>` polos, agar ikon panahnya
  selalu di posisi yang sama. Sebagian formulir lama masih memakai yang polos.
- Halaman akun (masuk, lupa dan atur ulang kata sandi, pengajuan akses) memakai kerangka dan teks
  bersama di `src/components/auth/`; teksnya diubah di `auth-content.ts`.
- Halaman dashboard tidak membuat header atau menu sendiri. Menu baru ditambahkan di
  `src/components/dashboard/dashboard-navigation.ts`, dengan peran yang sama seperti pengaman
  halamannya di server.
- Warna status memakai `STATUS_BADGE_CLASS` dan `STATUS_DOT_CLASS` dari
  `src/components/ui/status-tone.ts`, bukan kelas warna yang ditulis ulang.
- Angka dan tanggal yang dilihat pengguna ditulis lewat `src/lib/format.ts`; jangan membuat
  `Intl.NumberFormat` atau format tanggal baru di halaman.
- Sebelum menulis pembantu kecil (batas angka, escape HTML, alamat IP klien, isian formulir), cek
  `src/lib/` dulu; jangan menyalin fungsi yang sudah ada.
- Route handler membalas JSON lewat `src/lib/http/json-response.ts` (`jsonOk`, `jsonError`,
  `jsonTooManyRequests`, `jsonCaughtError`) agar bentuk `{ ok, data | error }` seragam.
- Modul yang mengakses database, email, berkas, jaringan luar, rahasia, atau data permintaan
  (cookie/header) diawali `import "server-only";`. Build gagal bila modul seperti ini
  terimpor ke komponen browser.
- Pengaturan (variabel lingkungan) dibaca lewat `serverEnv` atau `publicEnv` di
  `src/lib/config/`, bukan `process.env` langsung. Daftarkan variabel baru di sana
  beserta penjelasan singkat, dan tulis contoh nilainya di `.env.example`.
- Kode memakai bahasa Inggris. Teks yang dilihat pengguna dan komentar kode memakai bahasa Indonesia.

## Aturan perilaku

- **Tanpa fitur baru dan tanpa perubahan perilaku** kecuali tugasnya menyebut
  perubahan itu secara eksplisit. Perapian kode harus mempertahankan angka,
  status, pesan, respons API, email, pesan Telegram, dan tampilan.
- **Kontrak perangkat v1 dibekukan**: path `/api/ingest`, header (`X-Device-Id`,
  `X-Api-Key`, `X-Device-Key`, `X-Provisioning-Key`), cara membaca isi kiriman,
  hasil validasi, kode status, isi balasan, dan paket firmware yang dibuat FTM.
- Tes ditulis sebelum perapian. Tes tidak boleh dihapus, dilewati, atau dilemahkan
  agar lulus. Tes yang mengunci perilaku keliru diberi nama yang menyebut hal itu.
- Ketidakkonsistenan yang ditemukan dicatat, bukan diperbaiki diam-diam.
- Migrasi yang sudah ada (001–011) tidak boleh diubah; perubahan struktur memakai migrasi baru.

## Git

- Branch dari `origin/dev` terbaru; pull request ke `dev`; squash merge.
- `main` adalah produksi dan hanya menerima rilis yang disetujui pemilik
  repositori. Tidak ada push langsung ke `main` atau `dev`.
- Format pesan commit dan judul pull request: `type(scope): description` (bahasa Inggris, huruf
  kecil, tanpa titik, judul maks. 100 karakter). Badan commit, isi pull request, dan
  komentarnya ditulis dalam bahasa Inggris, lalu bahasa Indonesia dengan isi yang sama.
- Tidak ada _force push_, penulisan ulang riwayat, atau melewati pemeriksaan
  (`--no-verify`).
- Jangan mengubah, menghapus, atau menimpa branch, worktree, atau perubahan yang
  bukan milik sendiri.

## Hal yang dilarang

- Membuka, menyalin, atau menampilkan isi `.env.local` atau rahasia apa pun.
- Menjalankan migrasi, seed, skrip, atau aplikasi terhadap database produksi.
- Mengirim permintaan ke alamat produksi, memasang versi baru, atau mengubah pengaturan
  hosting, database, atau GitHub.
- Mengirim email atau pesan Telegram ke orang sungguhan dari lingkungan
  pengembangan.
- Memasukkan rahasia, data pribadi, kode lokasi nyata, koordinat, path di komputer sendiri,
  atau catatan kerja lokal ke repositori.

## Aturan bawaan Next.js

Blok di bawah ini berisi aturan resmi Next.js untuk alat bantu pemrograman. Blok itu
dibuat dan diperbarui otomatis oleh `next dev` (opsi `agentRules`, aktif sejak Next.js
16.3) agar alat bantu membaca dokumentasi yang cocok dengan versi Next.js terpasang.
Jangan mengubah isi di antara penanda `BEGIN` dan `END` secara manual. Penanda itu hanya ada di versi Inggris; di sini isinya diterjemahkan.

<!-- Terjemahan blok Next.js. Blok aslinya ada di AGENTS.md. -->

## Ini BUKAN Next.js yang Anda kenal

Versi ini punya perubahan besar: API, kebiasaan, dan susunan berkasnya bisa berbeda dari yang pernah dipelajari alat bantu. Baca panduan yang sesuai di `node_modules/next/dist/docs/` (dihitung dari folder berkas ini; di repositori berisi beberapa aplikasi, paket `next` bisa saja tidak terlihat dari folder paling atas) sebelum menulis kode apa pun. Perhatikan pemberitahuan tentang bagian yang akan dihapus.

Blok ini ditulis dan ditambahkan lagi oleh `next dev`; buktinya ada di `node_modules/next/dist/server/lib/generate-agent-files.js`. Menghapusnya dari diff hanya memunculkan lagi perubahan yang belum di-commit; meng-commit-nya bersama pekerjaan menjaga folder kerja tetap bersih.

<!-- Akhir terjemahan blok Next.js. -->

# Panduan Kontribusi FTM

Panduan ini menjaga agar setiap perubahan jelas, aman bagi pilot yang sedang
berjalan, mudah ditinjau, dan tidak menimpa pekerjaan orang lain.

## Prinsip dasar

1. **`main` adalah produksi.** Setiap commit di `main` langsung terpasang ke
   aplikasi pilot yang dipakai tim lapangan. `main` hanya menerima rilis dari
   `dev` yang sudah disetujui pemilik repositori.
2. **Semua pekerjaan lewat pull request ke `dev`.** Tidak ada commit langsung ke
   `dev` maupun `main`.
3. **Satu perubahan, satu tujuan.** Jangan mencampur perapian format, penggantian
   nama, dan perubahan logika dalam satu commit.
4. **Perilaku tidak berubah tanpa disengaja.** Perapian kode (_refactor_) dan
   pembaruan dependensi harus membuktikan bahwa angka, status, pesan, respons API,
   dan tampilan tetap sama.
5. **Kontrak perangkat v1 dibekukan.** Alamat `/api/ingest`, header, isi kiriman,
   kode status, isi balasan, dan paket firmware v1 tidak boleh berubah. Perangkat
   yang terpasang tidak bisa diperbarui dari jauh.
6. **Seluruh diff dibaca sebelum commit.**
7. **Riwayat yang sudah dibagikan tidak ditulis ulang.** Tidak ada _force push_.

## Menyiapkan repositori

```powershell
git clone https://github.com/Zendin110206/solar-tank-monitoring-system.git
cd solar-tank-monitoring-system
corepack enable
pnpm install --frozen-lockfile
pnpm check
```

Di Windows, `corepack enable` butuh terminal Administrator. Tanpa hak itu, pasang pnpm dengan
`npm install -g pnpm@9.15.3` dan lewati `corepack enable`.

Untuk menjalankan aplikasi dengan database lokal, ikuti bagian
[Menjalankan secara lokal](README.id.md#menjalankan-secara-lokal) di README. Laptop
pengembang **tidak pernah** diarahkan ke database atau alamat produksi.

## Alur kerja harian

1. Ambil pembaruan terbaru: `git fetch origin`.
2. Buat branch dari `dev` terbaru:

   ```powershell
   git switch -c docs/contoh-perubahan origin/dev
   ```

   Bila beberapa orang atau alat bekerja bersamaan di satu laptop, pakai
   `git worktree` (folder kerja terpisah untuk setiap branch) supaya perubahan
   tidak saling menimpa:

   ```powershell
   git worktree add ..\ftm-contoh -b docs/contoh-perubahan origin/dev
   ```

3. Kerjakan perubahan dalam commit kecil yang jelas.
4. Sebelum push, ambil `dev` terbaru dan susun ulang branch di atasnya:

   ```powershell
   git fetch origin
   git rebase origin/dev
   ```

5. Jalankan [pemeriksaan sebelum push](#pemeriksaan-sebelum-push).
6. Push branch, lalu buka pull request ke `dev`.
7. Setelah pemeriksaan otomatis lulus dan peninjauan selesai, pull request
   digabung dengan **squash merge** (semua commit digabung menjadi satu, memakai
   judul pull request), lalu branch dihapus.

## Nama branch

Huruf kecil dan tanda hubung, diawali jenis perubahan:

```text
feat/pengajuan-perangkat
fix/scroll-tinjauan-mobile
docs/panduan-lokal
test/kontrak-ingest
refactor/modul-monitoring
chore/stack-lokal
ci/audit-dependensi
```

## Format commit

```text
type(scope): description
```

Sejak 22 Desember 2026 pesan commit ditulis dalam dua bahasa, supaya bisa dipahami
pembaca Inggris maupun Indonesia. Commit lama tidak ditulis ulang.

- `type` dan `scope` memakai istilah Inggris, huruf kecil. `scope` memakai
  tanda hubung bila lebih dari satu kata.
- **Judul** ditulis dalam bahasa Inggris saja: ringkas, mudah, huruf kecil, tanpa titik di
  akhir, dan tanpa singkatan yang sulit ditebak orang baru.
- **Badan** menjelaskan apa yang berubah dan **mengapa**: satu sampai tiga kalimat Inggris
  yang mudah, satu baris kosong, lalu isi yang sama dalam bahasa Indonesia.
- Baris judul paling panjang 100 karakter; baris badan juga paling panjang
  100 karakter.
- Jangan mengawali baris badan dengan pola `Kata:`, karena commitlint membacanya sebagai
  catatan kaki (_footer_).
- Aturan formatnya diperiksa otomatis oleh commitlint (`.commitlintrc.json`).

| Type       | Dipakai untuk                         |
| ---------- | ------------------------------------- |
| `feat`     | Kemampuan baru bagi pengguna          |
| `fix`      | Perbaikan perilaku yang salah         |
| `perf`     | Peningkatan kinerja                   |
| `refactor` | Perapian kode tanpa mengubah perilaku |
| `test`     | Tes                                   |
| `docs`     | Dokumentasi                           |
| `style`    | Format kode tanpa perubahan arti      |
| `build`    | Proses build dan dependensi           |
| `ci`       | Pemeriksaan otomatis GitHub           |
| `chore`    | Pemeliharaan lain (konfigurasi, alat) |
| `revert`   | Membatalkan commit sebelumnya         |

Scope yang dipakai: `ingest`, `monitoring`, `devices`, `firmware`, `auth`,
`helpdesk`, `admin`, `ui`, `db`, `deps`, `config`, `ci`, `docs`, `repo`.

Contoh judul:

```text
docs(repo): explain how to run the app locally
test(ingest): lock the answer for a wrong device key
refactor(monitoring): move the history query to the module service
fix(ui): repair scrolling of the device review on small screens
```

Contoh pesan lengkap:

```text
docs(repo): explain how to run the app locally

New readers could not start FTM without help. The steps now work from start to finish.

Pembaca baru tidak bisa menyalakan FTM tanpa bantuan. Langkahnya sekarang berhasil dari awal
sampai akhir.
```

Hindari pesan seperti `update`, `revisi`, `coba`, atau `fix lagi`.

## Pemeriksaan sebelum push

```powershell
pnpm format         # rapikan format dengan Prettier
pnpm check          # format, tipe TypeScript, lint, tes, build
pnpm audit --prod   # kerentanan dependensi
git diff --check    # spasi berlebih dan konflik yang tertinggal
git status
```

`pnpm check` juga dijalankan GitHub Actions untuk setiap pull request ke `dev`
dan `main`, dan wajib lulus sebelum digabung. GitHub Actions juga memeriksa
format judul pull request dan menjalankan `pnpm audit --prod`; kerentanan tingkat
tinggi atau kritis pada dependensi produksi membuat pull request gagal.

### Tes

- `pnpm test`: tes unit dan tes karakterisasi (tes yang mengunci perilaku sekarang,
  termasuk perilaku yang tercatat perlu diperbaiki; namanya menyebut nomor temuannya).
- `pnpm test:integration`: tes dengan MySQL sungguhan. Setiap berkas tes membuat
  database sementara, menerapkan migrasi 001–011, lalu menghapusnya. Tes ini hanya
  mau berjalan ke MySQL di `localhost`/`127.0.0.1`:

  ```powershell
  docker compose -f deploy/local/compose.yaml up -d
  $env:FTM_TEST_MYSQL_URL="mysql://root:ftm-local-root@127.0.0.1:3307"
  pnpm test:integration
  ```

  CI menjalankannya otomatis di job `Integration tests (MySQL)`.

- Tes tidak boleh dihapus, dilewati, atau dilemahkan agar lulus. Bila perilaku
  memang sengaja diubah, ubah tes karakterisasinya di pull request yang sama dan
  jelaskan alasannya.

### Hook git otomatis

`pnpm install` memasang hook git lewat lefthook (alat yang menjalankan
pemeriksaan otomatis saat commit dan push):

- sebelum commit: format Prettier dan ESLint untuk berkas yang di-_stage_;
- saat menulis pesan commit: commitlint memeriksa format `type(scope): deskripsi`;
- sebelum push: `pnpm typecheck` dan `pnpm test`.

Pada klon kedua di laptop yang sama, pnpm memakai hasil pemasangan yang tersimpan sehingga hook
tidak terpasang otomatis. Bila hook belum terpasang (tidak ada `pre-commit` di `.git/hooks`),
jalankan `pnpm exec lefthook install`. Jangan melewati hook dengan `--no-verify`; perbaiki
penyebab kegagalannya.

Pastikan tidak ada yang ikut ter-commit:

- file `.env` asli, kata sandi, token, kunci perangkat, atau sertifikat;
- data produksi, hasil backup, atau ekspor CSV;
- data pribadi, kode lokasi nyata, atau koordinat;
- catatan kerja lokal, path laptop, atau tangkapan layar berisi data internal.

## Pull request

Judul pull request memakai format dan bahasa yang sama dengan judul commit (bahasa
Inggris). Isinya ditulis lengkap dua kali: bagian `## English`, lalu bagian
`## Bahasa Indonesia` dengan isi dan rincian yang sama. Pakai kata yang sangat mudah, yang
bisa dipahami orang non-programmer. Komentar di pull request juga ditulis dalam bahasa
Inggris, lalu bahasa Indonesia.

Pakai susunan [template pull request](.github/pull_request_template.md) untuk kedua bagian.
Yang perlu dijelaskan:

- apa yang berubah dan mengapa;
- yang sengaja tidak diubah;
- **bukti paritas perilaku** untuk perapian kode dan pembaruan dependensi, yaitu
  tes, perbandingan respons API, dan screenshot halaman yang tersentuh pada lebar
  1440, 820, dan 390 px;
- cara verifikasi beserta hasilnya;
- dampak terhadap kontrak perangkat, database, keamanan, dan produksi.

Jelaskan istilah teknis singkat di tempat istilah itu muncul.

### Pull request ke `main`

`main` hanya menerima pull request rilis dari branch `dev` di repositori ini. Job CI
`Release source branch` menggagalkan pull request ke `main` yang berasal dari branch
lain atau dari fork.

Dependabot membuka pembaruan **keamanan** ke branch bawaan repositori (`main`), bukan ke
`dev`; pengaturan `target-branch: dev` di `.github/dependabot.yml` hanya berlaku untuk
pembaruan versi biasa. Pull request keamanan seperti itu jangan digabung. Buat ulang
perubahannya di branch baru dari `dev` (naikkan versi paket yang sama, perbarui
`pnpm-lock.yaml`, jalankan pemeriksaan), buka pull request ke `dev`, lalu tutup pull
request Dependabot tadi dengan tautan ke pull request pengganti.

## Dependensi baru

Sebelum menambah paket:

1. pastikan kebutuhannya belum bisa dipenuhi Next.js, React, atau paket yang ada;
2. periksa pemeliharaan, lisensi, dan riwayat keamanannya;
3. pastikan cocok dengan Node.js 24 (versi di `.nvmrc`);
4. pakai pnpm dan perbarui `pnpm-lock.yaml`;
5. tulis alasannya di pull request.

Pembaruan dependensi dikerjakan per kelompok, satu pull request per kelompok,
dan setiap pembaruan versi besar membaca catatan perubahan paketnya terlebih dulu.

Dependabot membuka pembaruan minor dan patch dalam dua kelompok: dependensi pengembangan
(`dev-minor-and-patch`) dan dependensi produksi (`prod-minor-and-patch`). Kelompok produksi mengubah
aplikasi yang berjalan di pilot, jadi baru digabung setelah perilakunya dibuktikan sama. Dependabot
membaca pengaturan ini dari branch `main`, jadi perubahannya berlaku setelah dirilis.

`pnpm.overrides` di `package.json` memaksa versi aman paket turunan (paket yang ditarik paket lain):

- Paket turunan Next.js: `browserslist`, `baseline-browser-mapping`, `source-map-js`. Per 31 Oktober
  2026 rentang versi dari Next.js sudah memilih versi aman tanpa paksaan, jadi paksaan ini bisa dilepas
  saat Next.js diperbarui lagi, setelah `pnpm audit --prod` dicek.
- Paket turunan alat pengembangan (8 November 2026): `postcss` (dipakai Tailwind saat build), `js-yaml`,
  `brace-expansion`, `minimatch`, dan `zod`. Setiap kunci hanya mengganti versi yang masih rentan dengan
  versi pertama yang sudah ditambal, jadi versi yang lebih baru tidak terhalang. `minimatch` 10 dipaksa
  ke 11 karena tambalannya hanya ada di 11; lint lulus dengan versi itu. Lepaskan paksaan setelah
  `pnpm audit` tetap bersih tanpa paksaan tersebut.

`vite` dicantumkan langsung di `devDependencies` karena vitest memakainya sebagai _peer dependency_
(paket yang harus disediakan proyek). Dengan begitu versinya bisa dijaga di versi yang aman.

## Menjaga riwayat

- Jangan _force push_ ke branch yang sudah dibagikan.
- Jangan menghapus atau membuat ulang repositori, dan jangan menjalankan
  `git init` di dalam hasil clone.
- Jangan menghapus branch, worktree, atau pull request milik orang lain.
- Bila ada konflik, baca perubahan orang lain dulu dan bangun di atasnya. Jangan
  asal memilih versi sendiri.

## Arsitektur dan lapisan

FTM adalah satu aplikasi Next.js yang dibagi per modul di `src/features/`
(lihat [arsitektur](docs/architecture.md) dan
[ADR 0002](docs/decisions/0002-satu-repositori-modular-monolith.md)).

- Halaman, route handler, dan server action di `src/app` dibuat tipis dan
  memanggil layanan modul. ESLint menolak impor repositori, koneksi database, atau
  `mysql2` dari `src/app` (ADR 0011).
- Kueri SQL hanya ada di repositori modul. Layanan hanya memakai repositori modulnya
  sendiri; ESLint menolak repositori atau koneksi database modul lain.
- Rumus operasional (volume, status, sisa jam genset) ada di satu tempat, tanpa
  akses database, dan diberi tes.
- Komponen yang berjalan di browser tidak mengimpor kode khusus server.
- Modul yang mengakses database, email, berkas, jaringan luar, rahasia, atau data permintaan
  (cookie/header) diawali `import "server-only";`. Build gagal bila modul seperti ini
  terimpor ke komponen browser.
- Pengaturan (variabel lingkungan) dibaca lewat `serverEnv` atau `publicEnv` di
  `src/lib/config/`, bukan `process.env` langsung. Variabel baru didaftarkan di sana
  beserta penjelasan singkat dan contoh nilainya di `.env.example`.
- Keputusan struktur yang penting dicatat sebagai ADR di `docs/decisions/`.

## Database

- Migrasi yang sudah dipakai produksi (001–009) tidak boleh diubah. Perubahan
  skema dibuat sebagai migrasi bernomor baru yang bersifat menambah lebih dulu.
- Seed dan data contoh hanya berisi data fiktif.
- Skrip yang menulis ke database (`db:*`, `auth:create-admin`, `pilot:*`) hanya
  dijalankan setelah memastikan targetnya database lokal, kecuali oleh pemelihara
  yang berwenang dalam prosedur operasional.

## Dokumentasi

- **Bahasa Inggris adalah versi utama**, dan yang menentukan bila keduanya tidak sengaja
  berbeda. Setiap dokumen juga punya versi Indonesia yang sama lengkapnya. Tidak satu pun
  hanya ringkasan dari yang lain.
- **Ubah kedua bahasa di pull request yang sama.** Bagian, tabel, langkah, perintah, contoh,
  dan peringatannya sama. Kalimatnya boleh berbeda, asal wajar menurut bahasanya
  masing-masing.
- Versi Inggris memakai nama berkas yang sudah ada, misalnya `docs/architecture.md`. Versi
  Indonesia ada di `docs/id/` dengan nama yang sama. Khusus README, versi Indonesianya
  `README.id.md`. Baris pertama di bawah judul menautkan keduanya.
- Per 22 Desember 2026 pemindahannya masih berjalan. Dokumen yang belum punya versi Inggris
  tetap berbahasa Indonesia di tempatnya sekarang.
- Kalimatnya pendek dan mudah; istilah teknis dijelaskan di tempatnya.
- Setiap pernyataan tentang pilot menyebut tanggal.
- Rencana tidak ditulis seolah sudah tercapai.
- Teks di aplikasi, email, pesan Telegram, dan komentar kode tetap berbahasa Indonesia.
- Perbarui `CHANGELOG.md` di setiap pull request yang mengubah sesuatu bagi
  pengguna, pengembang, atau operasi. Untuk sementara isinya berbahasa Indonesia. Setelah
  CHANGELOG diterjemahkan, setiap catatan baru ditulis dalam kedua bahasa.
- Daftar dokumen ada di [docs/README.md](docs/README.md).

## Keamanan

Dugaan kerentanan dilaporkan secara privat sesuai [SECURITY.md](SECURITY.md),
bukan lewat issue biasa.

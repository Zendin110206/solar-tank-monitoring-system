# Panduan Kontribusi FTM

[English](../../CONTRIBUTING.md) | **Bahasa Indonesia**

Panduan ini menjaga agar setiap perubahan jelas, aman bagi pilot yang sedang
berjalan, mudah ditinjau, dan tidak menimpa pekerjaan orang lain.

**Issue dan pull request boleh ditulis dalam bahasa Inggris atau bahasa Indonesia.** Bagi yang bukan anggota tim, satu bahasa sudah cukup. Hanya judul pull request yang harus berbahasa Inggris, karena judul itu menjadi judul commit. Saat pull request digabung, orang yang menggabungkannya menulis pesan commit akhirnya dalam kedua bahasa. Formulir issue berbahasa Indonesia; [SUPPORT.md](SUPPORT.md) menjelaskan setiap isiannya.

## Prinsip dasar

1. **`main` adalah produksi.** Isinya versi yang sudah dirilis, yaitu versi untuk
   pilot dan tim lapangan. Perlakukan setiap commit di `main` seperti commit yang
   langsung dipakai orang sungguhan. `main` hanya menerima rilis dari `dev` yang
   sudah disetujui pemilik repositori.
2. **Semua pekerjaan lewat pull request ke `dev`.** Tidak ada commit langsung ke
   `dev` maupun `main`.
3. **Satu perubahan, satu tujuan.** Jangan mencampur perapian format, penggantian
   nama, dan perubahan logika dalam satu commit.
4. **Perilaku tidak berubah tanpa disengaja.** Perapian kode (_refactor_) dan
   pembaruan versi pustaka harus membuktikan bahwa angka, status, pesan, respons API,
   dan tampilan tetap sama.
5. **Kontrak perangkat v1 dibekukan.** Alamat `/api/ingest`, header, isi kiriman,
   kode status, isi balasan, dan paket firmware v1 tidak boleh berubah. Perangkat
   yang terpasang tidak bisa diperbarui lewat internet.
6. **Seluruh diff dibaca sebelum commit.** Diff adalah daftar semua baris yang diubah.
7. **Riwayat yang sudah dibagikan tidak ditulis ulang.** Tidak ada _force push_.

## Menyiapkan repositori

```sh
git clone --branch dev https://github.com/Zendin110206/solar-tank-monitoring-system.git
cd solar-tank-monitoring-system
corepack enable
pnpm install --frozen-lockfile
pnpm check
```

Di Windows, `corepack enable` butuh terminal yang dibuka sebagai Administrator. Tanpa hak itu,
lewati perintah itu dan pasang pnpm dengan `npm install -g pnpm@9.15.3`.

Untuk menjalankan aplikasi dengan database lokal, ikuti bagian
[Menjalankan secara lokal](../../README.id.md#menjalankan-secara-lokal) di README. Komputer
pengembang **tidak pernah** diarahkan ke database atau alamat produksi.

## Alur kerja harian

1. Ambil pembaruan terbaru: `git fetch origin`.
2. Buat branch dari `dev` terbaru:

   ```sh
   git switch -c docs/example-change origin/dev
   ```

   Bila beberapa orang atau alat bekerja bersamaan di satu komputer, pakai
   `git worktree` (folder kerja terpisah untuk setiap branch) supaya perubahan
   tidak saling menimpa:

   ```sh
   git worktree add ../ftm-example -b docs/example-change origin/dev
   ```

3. Kerjakan perubahan dalam commit kecil yang jelas.
4. Sebelum push, ambil `dev` terbaru dan susun ulang branch di atasnya:

   ```sh
   git fetch origin
   git rebase origin/dev
   ```

5. Jalankan [pemeriksaan sebelum push](#pemeriksaan-sebelum-push).
6. Push branch, lalu buka pull request ke `dev`.
7. Setelah pemeriksaan otomatis lulus dan peninjauan selesai, pull request
   digabung dengan **squash merge** (semua commit digabung menjadi satu, memakai
   judul pull request), lalu branch dihapus.

**Tidak punya izin menulis ke repositori ini?** Buat [fork](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/working-with-forks/fork-a-repo) (salinan sendiri di GitHub), push branch ke sana, lalu buka pull request dari fork itu ke `dev`. Pada pull request pertama, pemelihara harus menjalankan pemeriksaan otomatisnya lebih dulu.

## Nama branch

Huruf kecil dan tanda hubung. Namanya diawali jenis perubahan:

```text
feat/pengajuan-perangkat
fix/scroll-tinjauan-mobile
docs/panduan-lokal
test/kontrak-ingest
refactor/modul-monitoring
chore/stack-lokal
ci/audit-dependensi
```

## Pesan commit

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
- Baris judul paling panjang 100 karakter. Begitu juga setiap baris badan.
- Jangan mengawali baris badan dengan pola seperti `Word:`, karena commitlint membacanya
  sebagai catatan kaki (_footer_).
- Formatnya diperiksa otomatis oleh commitlint (`.commitlintrc.json`).

| Type       | Dipakai untuk                         |
| ---------- | ------------------------------------- |
| `feat`     | Kemampuan baru bagi pengguna          |
| `fix`      | Perbaikan perilaku yang salah         |
| `perf`     | Peningkatan kinerja                   |
| `refactor` | Perapian kode tanpa mengubah perilaku |
| `test`     | Tes                                   |
| `docs`     | Dokumentasi                           |
| `style`    | Format kode tanpa perubahan arti      |
| `build`    | Proses build dan pustaka              |
| `ci`       | Pemeriksaan otomatis di GitHub        |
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

Hindari judul seperti `update`, `revision`, `try again`, atau `fix again`.

## Pemeriksaan sebelum push

```sh
pnpm format         # rapikan format semua berkas dengan Prettier
pnpm check          # format, dokumen, tipe TypeScript, aturan kode, tes, dan kedua build
pnpm audit --prod   # celah yang sudah diketahui di pustaka yang dipakai aplikasi
git diff --check    # spasi berlebih dan sisa konflik penggabungan
git status
```

GitHub Actions (pemeriksaan otomatis di GitHub) menjalankan lagi `pnpm check` untuk setiap pull
request ke `dev` dan `main`. GitHub Actions juga menjalankan tes integrasi, memeriksa format judul,
dan menjalankan `pnpm audit --prod`: celah tingkat tinggi atau kritis pada pustaka produksi membuat
pemeriksaan itu gagal. Keempatnya wajib lulus sebelum pull request bisa digabung. Tes firmware v2
juga dijalankan.

### Tes

- `pnpm test`: tes unit dan tes karakterisasi. Tes karakterisasi mengunci perilaku seperti
  sekarang, termasuk perilaku yang sudah diketahui perlu diperbaiki. Namanya lalu menyebut
  `mempertahankan perilaku saat ini` dan nomor temuannya bila ada, misalnya `FTM-010`.

  Bila memori bebas komputermu sedikit, lebih sedikit berkas berjalan pada saat yang sama; semua tes
  tetap berjalan. Bila masih berhenti dengan `Failed to start forks worker`, pilih sendiri angka
  yang lebih kecil. Di PowerShell: `$env:VITEST_MAX_WORKERS="2"`. Di macOS atau Linux:
  `export VITEST_MAX_WORKERS=2`.

- `pnpm test:integration`: tes dengan MySQL sungguhan. Setiap berkas tes membuat
  database sementara, menerapkan semua migrasi, lalu menghapus database itu di akhir. Tes ini
  hanya menerima server MySQL di komputer sendiri (`localhost` atau `127.0.0.1`).

  Di PowerShell:

  ```powershell
  docker compose -f deploy/local/compose.yaml up -d --wait
  $env:FTM_TEST_MYSQL_URL="mysql://root:ftm-local-root@127.0.0.1:3307"
  pnpm test:integration
  ```

  Di terminal macOS atau Linux:

  ```sh
  docker compose -f deploy/local/compose.yaml up -d --wait
  export FTM_TEST_MYSQL_URL="mysql://root:ftm-local-root@127.0.0.1:3307"
  pnpm test:integration
  ```

  Di GitHub, job `Integration tests (MySQL)` menjalankannya otomatis.

- Tes tidak boleh dihapus, dilewati, atau dilemahkan agar lulus. Bila perilaku
  memang sengaja diubah, ubah tes karakterisasinya di pull request yang sama dan
  jelaskan alasannya.

### Hook git otomatis

`pnpm install` juga memasang hook git lewat lefthook (alat yang menjalankan
pemeriksaan dengan sendirinya saat commit dan push):

- sebelum commit: Prettier memeriksa format dan ESLint memeriksa aturan kode pada berkas yang
  sudah ditandai dengan `git add`;
- saat menulis pesan commit: commitlint memeriksa format `type(scope): description`;
- sebelum push: `pnpm typecheck` dan `pnpm test`.

Pada klon kedua di komputer yang sama, pnpm memakai hasil pemasangan yang pertama, sehingga hook
tidak terpasang dengan sendirinya. Bila hook belum ada (tidak ada `pre-commit` di `.git/hooks`),
jalankan `pnpm exec lefthook install`. Jangan melewati hook dengan `--no-verify`; perbaiki
penyebab kegagalannya.

Pastikan tidak ada yang ikut ter-commit dari daftar ini:

- berkas `.env` asli, kata sandi, token, kunci perangkat, atau sertifikat;
- data produksi, hasil backup, atau ekspor CSV;
- data pribadi, kode lokasi nyata, atau koordinat;
- catatan kerja lokal, path di komputer sendiri, atau tangkapan layar berisi data internal.

## Pull request

Judul pull request memakai format dan bahasa yang sama dengan judul commit (bahasa
Inggris). Isinya ditulis lengkap dua kali: bagian `## English`, lalu bagian
`## Bahasa Indonesia` dengan isi dan rincian yang sama. Pakai kata yang sangat mudah, yang
bisa dipahami orang non-programmer. Komentar di pull request juga ditulis dalam bahasa
Inggris, lalu bahasa Indonesia. Bagi yang bukan anggota tim, satu dari kedua bahasa itu sudah cukup.

Pakai susunan [template pull request](../../.github/pull_request_template.md) untuk kedua bagian.
Yang perlu dijelaskan:

- apa yang berubah dan mengapa;
- yang sengaja tidak diubah;
- **bukti perilakunya tetap sama** untuk perapian kode atau pembaruan versi pustaka: tes,
  perbandingan respons API, dan screenshot halaman yang tersentuh pada lebar
  1440, 820, dan 390 px;
- cara memeriksa perubahannya beserta hasilnya;
- dampak terhadap kontrak perangkat, database, keamanan, dan produksi.

Jelaskan istilah teknis singkat di tempat istilah itu muncul.

### Pull request ke `main`

`main` hanya menerima pull request rilis dari branch `dev` di repositori ini. Job CI
`Release source branch` menggagalkan pull request ke `main` yang berasal dari branch
lain atau dari fork.

Dependabot (alat GitHub yang mengusulkan versi pustaka yang lebih baru) membuka pembaruan
**keamanan** ke branch bawaan repositori (`main`), bukan ke `dev`. Pengaturan
`target-branch: dev` di `.github/dependabot.yml` hanya berlaku untuk pembaruan versi biasa.
Pull request keamanan seperti itu jangan digabung. Buat ulang perubahannya di branch baru dari
`dev` (naikkan versi paket yang sama, perbarui `pnpm-lock.yaml`, jalankan pemeriksaan), buka
pull request ke `dev`, lalu tutup pull request Dependabot tadi dengan tautan ke pull request
penggantinya.

## Pustaka baru

Sebelum menambah paket:

1. pastikan kebutuhannya belum bisa dipenuhi Next.js, React, atau paket yang sudah ada;
2. periksa pemeliharaan, lisensi, dan riwayat keamanannya;
3. pastikan cocok dengan Node.js 24 (versi di `.nvmrc`);
4. pakai pnpm dan perbarui `pnpm-lock.yaml`;
5. tulis alasannya di pull request.

Pembaruan pustaka dikerjakan per kelompok, satu pull request per kelompok. Sebelum pindah ke
versi besar yang baru, baca dulu catatan perubahan paketnya.

Dependabot membuka pembaruan minor dan patch dalam dua kelompok: pustaka pengembangan
(`dev-minor-and-patch`) dan pustaka produksi (`prod-minor-and-patch`). Kelompok produksi mengubah
aplikasi yang dipakai pilot, jadi baru digabung setelah perilakunya dibuktikan sama. Dependabot
membaca pengaturan ini dari branch `main`, jadi perubahannya berlaku setelah dirilis.

`pnpm.overrides` di `package.json` memaksa versi aman paket turunan (paket yang ditarik paket lain):

- Paket turunan Next.js: `browserslist`, `baseline-browser-mapping`, dan `source-map-js`. Per 31 Oktober
  2026 rentang versi dari Next.js sudah memilih versi aman tanpa paksaan, jadi paksaan ini bisa dilepas
  saat Next.js diperbarui lagi, setelah dicek dengan `pnpm audit --prod`.
- Paket turunan alat pengembangan (8 November 2026): `postcss` (dipakai Tailwind saat build), `js-yaml`,
  `brace-expansion`, `minimatch`, dan `zod`. Setiap baris hanya mengganti versi yang masih punya celah
  dengan versi pertama yang sudah ditambal, jadi versi yang lebih baru tidak terhalang. `minimatch` 10
  dipaksa ke 11 karena tambalannya hanya ada di 11; aturan kode tetap lulus dengan versi itu.
- Paket turunan dari keduanya (20 Desember 2026): `cross-spawn`, yang ditarik argon2 dan ESLint, serta
  `semver`, yang ditarik Next.js dan alat pengembangan. `cross-spawn` dinaikkan ke 7.1.2, bukan 7.1.1,
  karena 7.1.1 merusak pemasangan baru di Windows.

Lepaskan satu baris bila `pnpm audit` tetap bersih tanpa baris itu.

`vite` dicantumkan langsung di `devDependencies` karena vitest memakainya sebagai _peer dependency_
(paket yang harus disediakan proyek sendiri). Dengan begitu versinya bisa dijaga di versi yang aman.

`mysql2` sengaja dibatasi ke 3.25.x (22 Desember 2026). Mulai 3.26.0 pustaka itu menolak masuk dengan kata sandi tanpa TLS (sambungan terenkripsi) saat cache kata sandi server MySQL kosong, misalnya sesudah server dinyalakan ulang. Tes otomatis tidak menangkapnya, jadi hasil hijau tidak membuktikan versi yang lebih baru aman dipakai.

## Menjaga riwayat

- Jangan _force push_ ke branch yang sudah dibagikan.
- Jangan menghapus atau membuat ulang repositori, dan jangan menjalankan
  `git init` di dalam hasil clone.
- Jangan menghapus branch, worktree, atau pull request milik orang lain.
- Bila ada konflik, baca perubahan orang lain dulu dan bangun di atasnya. Jangan
  asal memilih versi sendiri.

## Arsitektur dan lapisan

FTM punya satu basis kode yang dibagi per modul di `src/features/`. Basis kode itu berjalan sebagai
dua program Next.js: backend API di folder utama, dan aplikasi web di `apps/web`. Alasannya ada di
[arsitektur](architecture.md) dan [ADR 0002](decisions/0002-satu-repositori-modular-monolith.md).

- Halaman ada di `apps/web/src/app`. Halaman membaca dan mengubah data lewat adaptor di
  `apps/web/src/backend`, yang memanggil backend lewat HTTP. ESLint menolak impor kode backend di
  sana; hanya tipenya yang boleh diimpor. `pnpm build:web` juga gagal bila `mysql2`, `argon2`, atau
  `nodemailer` masuk ke aplikasi web.
- Route handler di `src/app`, serta kueri dan aksi untuk aplikasi web di `src/backend`, dibuat tipis
  dan memanggil layanan modul. ESLint menolak impor repositori, koneksi database, atau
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
  `src/lib/config/`, bukan `process.env` langsung. Daftarkan variabel baru di sana beserta
  penjelasan singkat, dan tulis contoh nilainya di `.env.example`. Bila aplikasi web juga
  membutuhkannya, tambahkan pula ke `apps/web/.env.example`.
- Keputusan struktur yang penting dicatat sebagai ADR (catatan keputusan singkat) di `docs/decisions/`.

## Database

- Migrasi yang sudah ada (001–011) tidak diubah. Produksi memakai 001–009; 010 dan 011 sudah ada di
  `dev` dan ikut rilis berikutnya. Perubahan struktur dibuat sebagai migrasi baru dengan nomor
  berikutnya, dan sifatnya menambah lebih dulu.
- Seed dan data contoh hanya berisi data karangan.
- Skrip yang menulis ke database (`db:*`, `auth:create-admin`, `pilot:*`) hanya
  dijalankan setelah memastikan targetnya database lokal. Satu-satunya pengecualian adalah pemelihara
  yang berwenang dalam prosedur operasional.

## Dokumentasi

- **Bahasa Inggris adalah versi utama**, dan yang menentukan bila keduanya tidak sengaja
  berbeda. Setiap dokumen juga punya versi Indonesia yang sama lengkapnya. Tidak satu pun
  hanya ringkasan dari yang lain.
- **Ubah kedua bahasa di pull request yang sama.** Bagian, tabel, langkah, perintah, contoh,
  dan peringatannya sama. Kalimatnya boleh berbeda, asal wajar menurut bahasanya
  masing-masing. `pnpm docs:check` membandingkan susunan, perintah, dan angkanya, serta menguji
  setiap tautan; kalimatnya hanya bisa dibandingkan manusia. Halaman baru butuh pasangannya dan
  baris berisi kedua bahasa di bawah judulnya.
- Versi Inggris memakai nama berkas yang sudah ada, misalnya `docs/architecture.md`. Versi
  Indonesia ada di `docs/id/` dengan nama yang sama. Beberapa nama berbeda:
  versi Indonesia README adalah `README.id.md`, versi Indonesia `docs/how-ftm-works.md` adalah
  `docs/id/cara-kerja-ftm.md`, dan catatan keputusan memakai nomor yang sama dengan nama dalam
  bahasa halamannya. Baris pertama di bawah judul menautkan keduanya.
- Panduan pengguna (`docs/panduan-user-manual-ftm.html` dan PDF-nya) adalah satu-satunya dokumen
  tanpa versi Inggris, karena menjelaskan layar dashboard yang berbahasa Indonesia.
- Kalimatnya pendek dan mudah; istilah teknis dijelaskan di tempatnya.
- Setiap pernyataan tentang pilot menyebut tanggal.
- Rencana tidak ditulis seolah sudah tercapai.
- Teks di aplikasi, email, pesan Telegram, dan komentar kode tetap berbahasa Indonesia.
- Perbarui changelog di setiap pull request yang mengubah sesuatu bagi pengguna, pengembang,
  atau operasi. Setiap catatan ditulis dalam kedua bahasa dengan isi yang sama: di
  `CHANGELOG.md` (Inggris) dan di `docs/id/CHANGELOG.md` (Indonesia).
- Daftar dokumen ada di [docs/id/README.md](README.md).

## Keamanan

Dugaan celah keamanan dilaporkan secara privat sesuai [SECURITY.md](SECURITY.md),
bukan lewat issue biasa.

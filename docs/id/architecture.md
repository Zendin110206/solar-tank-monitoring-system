# Arsitektur Sistem

[English](../architecture.md) | **Bahasa Indonesia**

Status: **terkini**, dicocokkan dengan kode di branch `dev` pada 22 Desember 2026. Arah jangka panjang dicatat di [catatan keputusan](decisions/README.md). Versi tanpa istilah pemrograman: [cara kerja FTM](cara-kerja-ftm.md).

## Ringkasan

FTM punya **satu basis kode dan berjalan sebagai dua program Next.js** (Next.js adalah kerangka kerja untuk situs web dan API-nya). Keduanya ditulis dalam TypeScript.

- **Backend API** di folder utama menerima data dari perangkat ESP8266 di lapangan, menyimpannya di MySQL, dan memegang semua logika: akun, email, Telegram, dan paket firmware.
- **Aplikasi web** di `apps/web` menampilkan halaman. Aplikasi ini tidak punya sambungan ke database dan menanyakan semuanya ke backend.

Sejak rilis 0.5.0 FTM adalah dua program. Sampai rilis 0.4.0 masih satu.

```mermaid
flowchart TB
  subgraph Lapangan
    DEV[Perangkat ESP8266 + HC-SR04<br/>firmware v1 atau v2]
  end
  BR[Browser]
  subgraph Web[Aplikasi web - apps/web]
    WPX[apps/web/src/proxy.ts<br/>cek cookie untuk /dashboard]
    PG[Halaman<br/>apps/web/src/app]
    AD[Adaptor<br/>apps/web/src/backend]
    RL[Perantara<br/>/api/*]
  end
  subgraph Api[Backend API - folder utama]
    PX[src/proxy.ts<br/>cek kunci perantara]
    RH[Route handler<br/>src/app/api]
    BQ[Kueri dan aksi<br/>src/backend]
    MOD[Modul di src/features<br/>monitoring, devices, auth, helpdesk, admin]
  end
  DB[(MySQL)]
  SMTP[Email SMTP]
  TG[Telegram Bot API]
  OSM[Tile peta OpenStreetMap]

  BR --> WPX
  WPX --> PG
  PG --> AD
  BR --> RL
  AD -->|/api/internal/*| PX
  RL --> PX
  DEV -->|HTTPS, kunci perangkat| PX
  PX --> RH
  RH --> BQ
  RH --> MOD
  BQ --> MOD
  MOD --> DB
  MOD --> SMTP
  MOD <-->|pesan dan webhook| TG
  BR -. browser memuat tile peta .-> OSM
```

Tugas bagian-bagiannya:

- **Route handler** (`src/app/api/**/route.ts`) adalah API backend: menerima data perangkat, proses masuk, data dashboard, ekspor CSV, unduhan paket firmware, pemeliharaan perangkat, helpdesk, serta pemeriksaan kesehatan dan kesiapan.
- **Halaman** (`apps/web/src/app/**/page.tsx`) dibuat di server aplikasi web. Datanya diambil lewat adaptor.
- **Server action** (`apps/web/src/app/**/actions.ts`) menerima formulir, misalnya aksi admin dan pengajuan perangkat, lalu meneruskannya ke backend.
- **Modul** di `src/features/` memuat logika dan akses database.
- FTM tidak punya proses latar belakang: tidak ada tugas terjadwal, backup otomatis, atau alarm.

## Siapa yang boleh berbicara dengan backend

`src/proxy.ts` berdiri di depan seluruh backend dan memakai aturan di `src/backend/access.ts`:

- `/api/health` terbuka.
- `/api/ingest`, `/api/device-maintenance/check-in`, dan `/api/device-maintenance/firmware` untuk perangkat. Ketiganya memeriksa kunci perangkat sendiri.
- Setiap alamat lain di bawah `/api/` membutuhkan header `x-ftm-relay-key` dengan nilai `FTM_RELAY_SECRET`. Kunci yang tidak ada atau salah menghasilkan HTTP 401. Bila rahasianya belum diisi atau kurang dari 32 karakter, jawabannya HTTP 503.
- Alamat di luar `/api/` menghasilkan HTTP 404, karena backend tidak punya halaman.
- Permintaan yang mengubah sesuatu harus berasal dari alamat web di `APP_BASE_URL` (header `Origin`), kalau tidak jawabannya HTTP 403. Dua alamat dikecualikan: `/api/internal/query`, yang hanya membaca, dan webhook Telegram, yang punya rahasianya sendiri.

Gerbang ini hanya memeriksa program yang memanggil. Sesi dan peran pengguna diperiksa lagi di setiap route, kueri, dan aksi.

Aplikasi web mencapai backend dengan dua cara:

- **Halaman dan formulir** memakai adaptor di `apps/web/src/backend/`. Adaptor memanggil `/api/internal/query` (membaca data) dan `/api/internal/action` (menjalankan aksi). Hanya nama yang terdaftar di `src/backend/queries.ts` dan `src/backend/action-registry.ts` yang bisa dipakai.
- **Panggilan dari browser** ke `/api/...` lewat perantara di `apps/web/src/backend/relay.ts`. Perantara hanya meneruskan daftar alamat yang tetap. `/api/ingest` dan dua alamat perangkat tidak ada di daftar itu, jadi di sana hasilnya HTTP 404. Sebuah permintaan paling besar 64 KB; hanya unggahan image firmware yang boleh 1 MB ditambah 64 KB. Bila backend tidak menjawab dalam 20 detik, browser mendapat HTTP 503 dengan `Backend belum tersedia. Coba lagi beberapa saat.`.

Perantara tidak pernah mengikuti pengalihan ke alamat lain, dan hanya meneruskan header yang dibutuhkan backend. Alamat internet pengunjung diambilnya dari Vercel. Di tempat lain, backend melihat `127.0.0.1` untuk setiap pengunjung, dan batas per alamat dihitung untuk semuanya bersama-sama.

## Modul

| Modul                     | Isi utama                                                                                                                                                                                                                                                                                        |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/features/monitoring` | Perhitungan (volume, status, sisa jam, membaca pengaturan tangki di kiriman), perapian kiriman perangkat, registry lokasi, tangki, dan perangkat, penyimpanan bacaan, penerimaan data perangkat, pemeriksaan kesiapan, ekspor CSV, komponen dashboard, peta, grafik, dan gambar 3D               |
| `src/features/devices`    | Pengajuan perangkat dan peninjauannya, kunci perangkat, paket firmware v1 dan v2, aktivasi, ganti firmware perangkat aktif, setelan jarak jauh, dan pembaruan jarak jauh                                                                                                                         |
| `src/features/auth`       | Akun, sesi, peran, kode sekali pakai admin, CSRF (pengaman terhadap aksi yang dipicu situs lain), captcha, email, batas jumlah permintaan, log audit, dan Telegram (penghubungan, perintah, pesan ke admin)                                                                                      |
| `src/features/helpdesk`   | Jendela bantuan di situs web dan penerusan pesannya ke topik Telegram                                                                                                                                                                                                                            |
| `src/features/admin`      | Perawatan data: menghapus bacaan dan membersihkan data uji                                                                                                                                                                                                                                       |
| `src/backend`             | Aturan akses, serta kueri dan aksi untuk aplikasi web                                                                                                                                                                                                                                            |
| `src/components`          | Kerangka halaman bersama (header, footer, menu, halaman akun), kit UI, dan logo                                                                                                                                                                                                                  |
| `src/lib`                 | Pembantu umum: angka dan tanggal (`format.ts`), angka (`math.ts`), HTML aman (`html.ts`), pesan galat yang aman ditampilkan, pembantu HTTP di `src/lib/http/`, pengaturan SMTP di `src/lib/email/`, katalog pengaturan di `src/lib/config/`, dan koneksi database bersama di `src/lib/database/` |

Di dalam modul, setiap jenis berkas punya foldernya sendiri (ADR 0011):

- **logika murni** (tanpa database) dan **view model** (data yang disiapkan untuk halaman) di `domain/`, misalnya `tank-volume.ts`, `status.ts`, `normalize-reading.ts`, `dashboard-view-model.ts`;
- **layanan** (alur kerja yang menggabungkan beberapa langkah) di `server/`, misalnya `monitoring/server/ingest-telemetry.ts` dan `auth/server/auth-service.ts`;
- **repositori** (kueri SQL) di `server/repositories/`;
- **komponen** tampilan di `components/`. Aplikasi web memakainya; komponen tidak memuat repositori atau koneksi database (dicek ESLint).

```text
src/features/helpdesk/
├── components/          tombol dan jendela bantuan, serta peristiwa kecilnya
├── server/              helpdesk-service.ts (pintu masuk), pemberitahuan, balasan dari Telegram
│   └── repositories/    mysql-helpdesk-repository.ts
└── types/helpdesk.ts

src/features/auth/
├── components/          jendela captcha dan pengaturannya
├── domain/              validasi formulir akun, aturan alamat tujuan sesudah masuk, nama peran
├── server/              akun, sesi, pengaman halaman, CSRF, kata sandi, pengaturan, email, captcha, Telegram,
│                        batas permintaan, kesiapan; auth-service.ts (pintu masuk) dan auth-flows/: masuk,
│                        pendaftaran, kata sandi, konfirmasi email, sesi, Telegram
│   └── repositories/    mysql-auth-repository.ts (pintu masuk), batas permintaan, cek skema, dan accounts/:
│                        pengguna, sesi, administrasi pengguna, pengajuan akses, token sekali pakai, Telegram, audit
├── tests/
└── types/auth.ts

src/features/monitoring/
├── components/          dashboard, peta, grafik, jam, kontrol muat ulang dan jedanya, gambar 3D
├── data/                data contoh untuk penyimpanan di memori
├── domain/              rumus volume, status, dan sisa jam, perapian kiriman,
│                        ringkasan 5 menit, view model dashboard dan halaman tangki, ekspor CSV
├── server/              penyimpanan, registry, penerimaan data perangkat, pemeriksaan kesiapan
│   └── repositories/    SQL untuk bacaan, registry, dan pemeriksaan database
├── tests/
└── types/monitoring.ts

src/features/devices/
├── components/          warna status pengajuan
├── domain/              device-request.ts (validasi, kapasitas, konsumsi, nama status, ambang awal),
│                        firmware-catalog.ts, remote-maintenance.ts (teks antara perangkat dan server)
├── server/              pengajuan, pembuatan perangkat dari kiriman pertama, kunci perangkat, paket firmware v1
│                        dan v2, email paket, pesan ke admin, pemeliharaan jarak jauh, image firmware tersimpan
│   └── repositories/    mysql-device-request-repository.ts (pintu masuk), device-requests/ (SQL per tugas),
│                        remote-maintenance.ts, mysql-device-provisioning-repository.ts
└── tests/               termasuk snapshot paket firmware v1 dan tes dengan MySQL

src/features/admin/
├── domain/              kalimat yang harus diketik admin sebagai konfirmasi
├── server/              penghapusan bacaan, pembersihan data uji, reset data perangkat
│   └── repositories/    mysql-maintenance-repository.ts
└── tests/               termasuk tes dengan MySQL tentang apa persisnya yang dihapus
```

Koneksi database bersama ada di `src/lib/database/mysql-connection.ts` karena dipakai semua modul. Hanya repositori yang boleh memakainya (dicek ESLint).

`devices` memakai tipe data dan rumus `monitoring` (tangki, lokasi, angka). `monitoring/server/ingest-telemetry.ts` mengaktifkan perangkat pada kiriman pertamanya lewat layanan `devices`, bukan langsung ke repositorinya. Impor dari modul lain selalu memakai alias `@/features/<module>/...`; impor di dalam modul memakai jalur relatif. ESLint menolak alias yang menunjuk ke modul sendiri.

Komponen yang hanya dipakai satu halaman ada di folder `_components/` di samping `page.tsx` halaman itu, misalnya `apps/web/src/app/dashboard/tanks/[tankId]/_components/`. Karena awalan `_`, Next.js tidak menjadikannya alamat halaman (_private folder_). Komponen yang dipakai beberapa halaman tetap di folder `components/` modulnya atau di `src/components/`.

## Lapisan dan arahnya

Arahnya ditetapkan di ADR [0002](decisions/0002-satu-repositori-modular-monolith.md) dan rinciannya di ADR [0011](decisions/0011-struktur-modul-dan-aturan-lapisan.md):

```text
apps/web/src/app (halaman, server action: tipis)
    → apps/web/src/backend (adaptor)
        → HTTP → src/app/api dan src/backend (tipis)
            → layanan modul
                → repositori (SQL)
                    → koneksi database
```

ESLint memeriksa aturan berikut, jadi `pnpm lint` dan CI gagal bila ada yang dilanggar (`eslint.config.mjs`):

- Aplikasi web hanya mengimpor tipe dari kode backend. Build aplikasi web juga gagal bila `mysql2`, `argon2`, atau `nodemailer` ikut masuk (`scripts/check-web-boundary.mjs`).
- `src/app` tidak mengimpor repositori, koneksi database, atau `mysql2`. Ini berlaku sejak Oktober 2026.
- Layanan di `server/` tidak memakai repositori atau koneksi database modul lain (aturan 2 ADR 0011). Repositori modulnya sendiri diimpor dengan jalur relatif pendek, misalnya `./repositories/...`.
- Berkas di `domain/` tidak memakai database, `server/`, email, berkas, data permintaan, jaringan, atau pengaturan. Logika murni hanya ada di satu tempat.

Modul yang hanya boleh ada di server (repositori, koneksi database, layanan di `server/`, email, Telegram, sesi, CSRF, kunci perangkat, paket firmware, dan pengaturan rahasia) diawali `import "server-only";`, sesuai panduan keamanan data Next.js. Bila salah satunya terimpor ke komponen browser, build gagal dan menyebut berkas penyebabnya. Di tes Vitest penanda ini diganti modul kosong.

### Pengajuan perangkat di kode

Pintu masuknya adalah layanan `src/features/devices/server/device-request-service.ts`. Aksi formulir pengguna dan admin, kueri untuk aplikasi web, dan route unduhan paket memanggil layanan ini. Layanan meneruskan pekerjaannya ke repositori lewat `server/repositories/mysql-device-request-repository.ts`. SQL-nya sendiri ada di `server/repositories/device-requests/`, dibagi menurut tugas:

| Berkas                                                                     | Tugas                                                                                                                     |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `requests.ts`                                                              | Daftar, pembuatan, dan pembacaan pengajuan, dengan penguncian baris                                                       |
| `review.ts`                                                                | Persetujuan dan penolakan pengajuan, serta pencabutan akses perangkat                                                     |
| `packages.ts`                                                              | Pencatatan email, pembaruan token, pembuatan ulang paket, dan unduhannya                                                  |
| `activation.ts`                                                            | Pemeriksaan kunci dan aktivasi perangkat pada kiriman pertamanya                                                          |
| `firmware-change.ts`, `firmware-status.ts`                                 | Paket firmware baru untuk perangkat aktif, dan firmware mana yang terpasang atau menunggu                                 |
| `sensor-reference-change.ts`                                               | Jarak sensor di paket yang menunggu, sampai FTM memakainya bersama kunci baru                                             |
| `catalog.ts`, `registry.ts`, `package-queries.ts`, `package-generation.ts` | Katalog perangkat keras dan templat, registry yang belum aktif, kueri paket, pembuatan paket di dalam transaksi pemanggil |
| `types.ts`, `row-mappers.ts`, `events.ts`, `shared.ts`                     | Tipe baris dan hasil, penerjemahan baris, pencatatan peristiwa, dan pengolahan teks bersama                               |

`index.ts` dan pintu lama mengekspor fungsi dan tipe yang sama secara eksplisit. Setiap alur tetap memakai satu koneksi transaksi, termasuk penguncian baris, commit, rollback, dan pelepasan koneksinya. Semua berkas repositori ditandai `server-only`. Pemeriksaan akun, CSRF, pengiriman email, dan penyegaran halaman tetap di pemanggilnya.

Layanan lain dengan pola yang sama:

- `src/features/auth/server/`: log audit akun, profil, dan manajemen pengguna;
- `src/features/helpdesk/server/helpdesk-service.ts`: route jendela bantuan;
- `src/features/admin/server/maintenance-service.ts`: perawatan data.

### Bentuk jawaban

Route handler menjawab lewat `src/lib/http/json-response.ts`: `jsonOk` (`{ ok: true, data }`), `jsonError` (`{ ok: false, error }`), `jsonTooManyRequests` (429 dengan `Retry-After`), dan `jsonCaughtError` (pesan aman untuk galat yang ditangkap). Alamat berikut menjawab dengan bentuk lain: `/api/ready`, `/api/dashboard/overview`, dua alamat internal untuk aplikasi web, unduhan (paket firmware, CSV), dua alamat perangkat untuk pemeliharaan (teks biasa dan potongan program), dan konfirmasi alamat email, yang mengalihkan browser ke halaman masuk. [Kontrak API](api-contract.md) menjelaskannya.

## Bagian bersama

### Kit UI

Bagian bersamanya ada di `src/components/ui/`:

| Berkas                  | Isi                                                                                                                                                                                                                                       |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `card.tsx`              | `Card`: kartu putih standar (`as` untuk `section`, `article`, atau `div`)                                                                                                                                                                 |
| `form-fields.tsx`       | `TextField` dan `NumberField` (satuan di dalam kotak, pesan server di bawah kotak), `Field` untuk isian lain                                                                                                                              |
| `password-field.tsx`    | `PasswordField`: kata sandi dengan tombol untuk menampilkannya                                                                                                                                                                            |
| `page-link.tsx`         | `PageLink`: tautan antarhalaman dashboard; halaman tujuannya baru disiapkan saat ditunjuk, disentuh, atau difokuskan                                                                                                                      |
| `form-action.ts`        | `keepInputs` (mengirim formulir tanpa mengosongkannya) dan `answerAlways` (mengubah jawaban server yang tidak datang menjadi pesan)                                                                                                       |
| `action-menu.tsx`       | `ActionMenu`: aksi yang jarang dipakai atau berisiko di balik titik tiga; membuka ke atas di dekat tepi bawah layar                                                                                                                       |
| `info-list.tsx`         | `InfoList`: nama di kiri, nilai di kanan                                                                                                                                                                                                  |
| `message.tsx`           | `ActionMessage` (hasil aksi di dialog)                                                                                                                                                                                                    |
| `button-class.ts`       | Kelas untuk `<button>` dan `<Link>`: `PRIMARY_BUTTON_CLASS` (aksi terpenting), `SECONDARY_BUTTON_CLASS`, `LIGHT_BUTTON_CLASS` (di atas navy), `APPROVE_BUTTON_CLASS` dan `REJECT_BUTTON_CLASS`, `BRAND_BLOCK_BUTTON_CLASS` (halaman akun) |
| `select-field.tsx`      | `SelectField`: pilihan standar dengan satu ikon panah di tempat yang tetap                                                                                                                                                                |
| `segmented-control.tsx` | `SegmentedControl`: deretan tombol pilihan dengan penanda yang bergeser                                                                                                                                                                   |
| `status-tone.ts`        | Peta warna status                                                                                                                                                                                                                         |

Tes `ui-kit.test.tsx` memastikan setiap bagian menghasilkan HTML yang sama persis dengan markup lama.

Setiap pilihan (dropdown) baru memakai `SelectField`, bukan `<select>` polos. Panah bawaan browser disembunyikan (`appearance-none`) dan diganti satu ikon panah, 16 px dari tepi kanan dan di tengah, supaya posisinya sama di semua browser.

Setiap halaman di bawah `/dashboard` memakai `DashboardPage` dan `PageHeader` (`src/components/dashboard/dashboard-page.tsx`). Judul halaman sama dengan nama menunya. Kartu yang berdampingan berakhir di garis yang sama: biarkan grid menariknya, jangan memakai `items-start`. Satu halaman boleh punya satu `BrandPanel` (navy dengan pita merah) untuk bagian terpentingnya. Bagian yang menunggu tindakan berwarna kuning, dan daftar panjang punya baris abu-abu berisi nama kolomnya.

Tautan antarhalaman di bawah `/dashboard` memakai `PageLink`, bukan `Link` dari Next.js. `Link` menyiapkan setiap halaman yang tautannya terlihat di layar, yaitu 22 permintaan untuk setiap dashboard yang dibuka. Komponen yang berjalan di browser tidak boleh mengimpor modul yang memakai Node.js, misalnya `node:crypto`: Next.js akan menyertakan tiruannya yang lebih dari 100 KB. `pnpm build:web` memeriksanya.

Warna status (lencana dan titik) diambil dari satu peta, `src/components/ui/status-tone.ts`: `success` hijau, `warning` kuning, `danger` merah, `neutral` abu-abu, `info` biru. Warna isi grafik dan hiasan tidak termasuk.

### Halaman akun

Halaman akun (`/login`, `/forgot-password`, `/reset-password`, `/register`) memakai kerangka bersama di `src/components/auth/`:

| Berkas                    | Isi                                                                                     |
| ------------------------- | --------------------------------------------------------------------------------------- |
| `auth-layout.tsx`         | `AuthLayout` (formulir di kiri, panel merek di kanan) dan `AuthNote` (kotak keterangan) |
| `auth-content.ts`         | Semua teks keempat halaman dalam satu objek                                             |
| `auth-brand-row.tsx`      | Logo perusahaan, sekaligus tautan ke halaman masuk                                      |
| `auth-brand-panel.tsx`    | Foto, gelombang merah, logo dan nama FTM, serta slogannya                               |
| `auth-photo.tsx`          | Foto latar; hanya dimuat di layar 1024 px atau lebih                                    |
| `auth-form-classes.ts`    | Kelas label, input, petunjuk, tombol, dan tautan formulir                               |
| `auth-password-input.tsx` | Input kata sandi dengan tombol tampil atau sembunyi                                     |
| `auth-notice.tsx`         | `AuthNotice` (pemberitahuan, `aria-live`) dan `AuthError` (galat, `role="alert"`)       |
| `auth-text-link.tsx`      | Tautan teks merah di bawah tombol formulir                                              |

Warna merek (`brand-*`) ada di `apps/web/src/app/globals.css`. Ukuran halaman akun memakai satu skala (`--auth-u` dari kelas `.auth-scale`): angka di kelas seperti `h-[calc(58*var(--auth-u))]` adalah piksel pada rancangan 1672 × 941, dan di layar lebar skalanya mengikuti ukuran jendela. Skala ini hanya dipakai halaman akun. Huruf Figtree dimuat sekali untuk seluruh aplikasi di `apps/web/src/app/app-font.ts` (dengan `next/font`, disajikan dari server FTM sendiri) dan dipasang di `apps/web/src/app/layout.tsx`.

### Kerangka dashboard

Semua halaman di bawah `/dashboard` memakai satu kerangka (menu di kiri, header di atas). Kerangka itu dipasang sekali, di `apps/web/src/app/dashboard/layout.tsx`. Halaman tidak membuat header atau menunya sendiri.

| Berkas di `src/components/dashboard/` | Isi                                                                                           |
| ------------------------------------- | --------------------------------------------------------------------------------------------- |
| `dashboard-navigation.ts`             | Satu-satunya daftar menu: kelompok, item, ikon, peran, dan alamat halaman anak                |
| `dashboard-shell.tsx`                 | Kerangka: menu, header, isi; bisa diciutkan di layar lebar dan bergeser masuk di layar sempit |
| `dashboard-sidebar.tsx`               | Logo FTM, menu per kelompok, tombol ciut, kartu bantuan                                       |
| `dashboard-sidebar-waves.tsx`         | Gelombang merah (SVG)                                                                         |
| `dashboard-topbar.tsx`                | Header: tombol menu, pencarian, bendera, lonceng, menu akun                                   |
| `dashboard-search.tsx`                | Pencarian menu dan halaman yang sesuai peran                                                  |
| `dashboard-notifications.tsx`         | Lonceng: pengingat Telegram, dan keterangan bahwa pusat notifikasi sedang dikembangkan        |
| `dashboard-user-menu.tsx`             | Tombol akun dan panelnya (profil, keamanan akun, keluar)                                      |
| `dashboard-language-switch.tsx`       | Bendera bahasa Indonesia (aktif) dan Inggris (belum tersedia)                                 |
| `dashboard-page.tsx`                  | Lebar halaman, dan kepala halaman berisi judul, jalan kembali, serta tombol halaman itu       |
| `brand-panel.tsx`                     | Panel biru tua dengan lambang Telkom, paling banyak satu per halaman                          |
| `dashboard-footer.tsx`                | Footer                                                                                        |
| `dashboard-route-loading.tsx`         | Yang tampil selama halaman dimuat                                                             |
| `dashboard-shell-content.ts`          | Semua teks kerangka dalam satu objek                                                          |
| `use-dashboard-popover.ts`            | Perilaku bersama panel di header (klik di luar, Escape, pindah halaman)                       |

Bila sebuah halaman gagal, `error.tsx` miliknya menampilkan `src/components/ui/page-error.tsx`. Bila sebuah alamat, tangki, atau pengajuan tidak ada, `not-found.tsx` menampilkan `src/components/ui/page-not-found.tsx`; tanpa berkas itu orang melihat halaman bahasa Inggris milik Next.js tanpa jalan kembali.

Peran di setiap item menu harus sama dengan pengaman halamannya di server (`requirePageUser` atau `requirePageAdmin` di `apps/web/src/backend/guards.ts`). Menu hanya menyembunyikan tautan yang tidak boleh dibuka; pengamannya tetap di server. Item aktif ditentukan dari alamat halaman: sama persis dengan `href`, atau diawali salah satu `matchPrefixes`. Pencarian di header membaca daftar yang sama, ditambah halaman profil dan keamanan akun. Tinggi header ada di variabel CSS `--dashboard-header-height` (`globals.css`), yang juga dipakai halaman yang memenuhi layar.

### Pembantu

Angka dan tanggal yang dilihat pengguna ditulis lewat `src/lib/format.ts` (`formatNumber`, `formatDateTimeJakarta`, `formatDateTimeOrDash`, `formatRuntimeHour`). Halaman, komponen, email, dan pesan Telegram memakainya.

Pembantu kecil yang dulu disalin kini hanya ada satu:

- `src/lib/math.ts`: `clamp`, `clampPercent`;
- `src/lib/html.ts`: `escapeHtml` untuk email;
- `src/lib/email/smtp-config.ts`: `hasSmtpConfig`, `getSmtpPort`;
- `src/lib/http/request.ts`: `getRequestIp`, `getClientKey`, `getStringPayloadValue`;
- `src/lib/http/form-data.ts`: `getRequiredFormValue` untuk aksi formulir;
- `src/lib/database/row-values.ts`: `toNumber`, `toBoolean` untuk repositori.

Di modul `monitoring`, hitungan ubin peta ada di `components/map-tiles.ts`, pembantu view model di `domain/view-model-helpers.ts`, hitungan hari di layar (zona waktu Jakarta) di `domain/display-day.ts`, dan bentuk tangki dari kolom database di `domain/tank-shape.ts`.

### Pengaturan

Semua pengaturan dibaca dari dua daftar di `src/lib/config/`:

- `server-env.ts`: pengaturan dan rahasia yang hanya boleh dibaca server (database, email, kunci, Telegram, aturan akun), dikelompokkan dan diberi penjelasan singkat;
- `public-env.ts`: tiga nilai `NEXT_PUBLIC_*` yang boleh terlihat di browser.

Nilai dibaca saat dipakai, sama seperti membaca `process.env` langsung. ESLint (`no-restricted-properties`) menolak `process.env` di luar daftar ini, kecuali di tes. Kedua program memakai daftar yang sama, tetapi aplikasi web hanya mendapat sedikit nilai di `apps/web/.env.example`.

## Penyimpangan yang masih ada

Butir berikut diperiksa ulang pada 22 Desember 2026. Semuanya menunggu keputusan pemilik, karena merapikannya mengubah tampilan atau perilaku:

- Ambang sisa jam ditulis di dua tempat dengan kelas yang berbeda: `status.ts`, dan `runtime-levels.ts` untuk halaman tangki.
- Formulir pengajuan perangkat memakai contoh nama lokasi, nama kota, dan koordinat di sekitar pilot. Itu teks yang dilihat pengguna (FTM-028).
- Nama teknis data contoh (`site-tph`, `tank-tph-main`, `demo-tph-01`) merujuk ke lokasi sungguhan. Nama itu dipakai seed, penyimpanan di memori, dan tes; menggantinya ikut mengubah alamat contoh (FTM-028).
- `pnpm pilot:smoke` memakai nama perangkat dengan kode lokasi pilot bila `--device` dan `PILOT_DEVICE_ID` kosong.
- Formulir admin **Bersihkan semua data perangkat** dan **Bersihkan pengajuan terpilih** dicabut dari halaman pada Juli 2026. Aksi `resetMonitoringDeviceDataAction`, layanan, dan SQL di belakangnya masih ada, tetapi tidak ada yang memakainya.

### Berkas yang panjangnya di atas 400 baris

Aturan proyek: berkas di atas kira-kira 400 baris butuh alasan tertulis, dan berkas di atas kira-kira 800 baris dipecah. Per 22 Desember 2026 dua berkas ada di atas 800 baris dan masih harus dipecah: `devices/server/repositories/remote-maintenance.ts` (kira-kira 1.200 baris) dan program utama firmware v2 (kira-kira 930 baris). Nama tanpa awalan berada di `src/features/`; nama yang diawali `dashboard/` berada di `apps/web/src/app/`.

| Berkas                                                                                                                                                                                                                                                                                                    | Kenapa satu berkas                                                                                                                                                                               |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `devices/domain/device-request.ts`                                                                                                                                                                                                                                                                        | Validasi pengajuan perangkat: `validateDeviceRequestDraft` (kira-kira 330 baris) memeriksa semua isian berurutan, dan memakai rumus kapasitas, konsumsi, dan kode pengajuan                      |
| `monitoring/domain/reading-tank-config.ts`                                                                                                                                                                                                                                                                | Membaca pengaturan tangki dari kiriman perangkat dan membandingkannya dengan registry. Perilakunya bagian dari kontrak perangkat v1                                                              |
| `monitoring/domain/normalize-reading.ts`                                                                                                                                                                                                                                                                  | Merapikan satu kiriman perangkat. Urutan langkahnya bagian dari kontrak perangkat v1                                                                                                             |
| `monitoring/server/ingest-telemetry.ts`, `devices/server/device-provisioning.ts`                                                                                                                                                                                                                          | Menerima data dan membuat perangkat otomatis, langkah demi langkah; juga bagian dari kontrak perangkat v1                                                                                        |
| `devices/server/firmware-package.ts`                                                                                                                                                                                                                                                                      | Satu alur pembuatan paket firmware: templat, ZIP, dan enkripsi. Tes snapshot mengunci keluarannya untuk v1                                                                                       |
| `devices/domain/remote-maintenance.ts`, `devices/server/repositories/remote-maintenance.ts`                                                                                                                                                                                                               | Pemeliharaan jarak jauh: teks yang dipertukarkan perangkat dan server, dan semua SQL-nya                                                                                                         |
| `firmware/templates/solartank-esp8266-ultrasonic-v1/solar_tank_firmware.ino`                                                                                                                                                                                                                              | Templat firmware v1 dibekukan                                                                                                                                                                    |
| `firmware/templates/solartank-esp8266-ultrasonic-v2/`: `solar_tank_firmware.ino`, `remote_maintenance.h`, `remote_maintenance.ino`                                                                                                                                                                        | Firmware v2: program utama (mengukur, perintah serial, halaman lokal; Wi-Fi dan pengiriman ada di `network_report.ino`), aturan pemeliharaan jarak jauh yang teruji, dan langkahnya di perangkat |
| `admin/server/repositories/mysql-maintenance-repository.ts`                                                                                                                                                                                                                                               | Empat transaksi perawatan data. Urutan pengosongan tabel lebih aman dibaca di satu tempat                                                                                                        |
| `auth/server/repositories/accounts/user-admin.ts`, `devices/server/repositories/device-requests/packages.ts`, `devices/server/repositories/device-requests/firmware-change.ts`, `monitoring/server/repositories/mysql-reading-repository.ts`, `helpdesk/server/repositories/mysql-helpdesk-repository.ts` | Sudah dipecah per tugas. Setiap fungsi berisi satu kueri atau satu transaksi                                                                                                                     |
| `monitoring/server/deployment-probes.ts`                                                                                                                                                                                                                                                                  | Daftar pemeriksaan untuk `/api/ready`. Setiap pemeriksaan pendek dan berdiri sendiri                                                                                                             |
| `monitoring/domain/tank-detail-view-model.ts`, `monitoring/domain/simple-tank-detail-model.ts`, `monitoring/domain/dashboard-view-model.ts`                                                                                                                                                               | View model murni: satu fungsi pembangun data dan pembantu kecilnya, dilindungi tes                                                                                                               |
| `scripts/apply-pilot-registry.mjs`, `scripts/smoke-pilot-ingest.mjs`, `scripts/firmware-compile.mjs`                                                                                                                                                                                                      | Skrip mandiri yang dijalankan `node` tanpa build, jadi sengaja satu berkas                                                                                                                       |
| `src/backend/actions/devices.ts`                                                                                                                                                                                                                                                                          | Semua aksi formulir satu halaman admin. Setiap aksi pendek                                                                                                                                       |
| `dashboard/detail/page.tsx`, `dashboard/ringkas/tanks/[tankId]/page.tsx`, `dashboard/tanks/[tankId]/page.tsx`, `dashboard/admin/users/page.tsx`                                                                                                                                                           | Masing-masing satu halaman dengan markup panjang. Bagian yang dipakai ulang sudah dipisah; pemecahan lanjutan berguna saat tampilannya dibenahi                                                  |
| `dashboard/devices/request/device-request-form.tsx`, `dashboard/admin/device-requests/[requestId]/_components/` (`request-actions.tsx`, `remote-maintenance.tsx`), `dashboard/admin/users/admin-action-controls.tsx`, `dashboard/account/security/security-panel.tsx`                                     | Masing-masing satu komponen interaktif beserta keadaannya. Pemecahannya menunggu tampilan dibenahi, supaya tidak ada yang berubah tanpa tes tampilan                                             |
| `monitoring/components/`: `simple-dashboard-cards.tsx`, `simple-tank-volume-chart.tsx`, `simple-dashboard-map.tsx`, `tank-3d/horizontal-cylinder-scene.tsx`                                                                                                                                               | Alasannya sama dengan baris di atas                                                                                                                                                              |

## Alur penerimaan data perangkat

```mermaid
sequenceDiagram
  participant D as Perangkat
  participant R as /api/ingest
  participant I as ingestTelemetry
  participant DB as MySQL
  D->>R: POST JSON + X-Device-Id + X-Api-Key atau X-Device-Key
  R->>DB: cek batas (120 per menit untuk setiap perangkat dan alamat)
  R->>I: nama, kunci, isi
  I->>DB: baca registry, cocokkan hash kunci
  I->>DB: aktifkan perangkat baru pada kiriman pertamanya
  I->>I: rapikan, cocokkan pengaturan tangki dengan registry
  I->>DB: satu transaksi: snapshot terbaru + ringkasan 5 menit
  I->>DB: sesudah ganti firmware: pindah ke kunci baru
  R-->>D: 201 (tersimpan) atau 400/401/403/404/429/500
```

- **Snapshot terbaru** (`monitoring_latest_readings`): satu baris per perangkat, selalu ditimpa kiriman yang tiba paling akhir. Halaman menampilkannya sebagai keadaan sekarang.
- **Ringkasan 5 menit** (`monitoring_readings`): satu baris per perangkat per 5 menit, dengan rata-rata berjalan, nilai terendah dan tertinggi, dan jumlah bacaan. Waktu **saat server menerima** kiriman menentukan 5 menitnya. Grafik dan ekspor memakainya.
- Pengaturan tangki di kiriman dibandingkan dengan registry. Bila terlalu berbeda, angka dari perangkat diabaikan, dan server menghitungnya lagi dengan registry.

Format ini adalah **kontrak perangkat v1**. Formatnya dibekukan (lihat [kontrak API](api-contract.md) dan [ADR 0006](decisions/0006-kontrak-perangkat-berversi.md)).

## Cara perangkat baru dipasang

1. Petugas mengisi formulir pengajuan (lokasi, ukuran tangki, beban genset).
2. Server menghitung kapasitas dan perkiraan konsumsi, lalu menyimpan pengajuannya.
3. Admin menyetujui. Paketnya berisi firmware terbaru yang cocok untuk perangkat itu. Dalam satu transaksi dengan penguncian baris, server membuat lokasi, tangki, dan perangkat (belum aktif), kunci perangkat, dan paket firmware berupa berkas ZIP, yang disimpan terenkripsi.
4. Tautan unduh dengan token dikirim ke alamat email petugas. Tautannya dibatasi waktu dan jumlah unduhan.
5. Petugas mengisi jaringan Wi-Fi, meng-_compile_ firmware, dan mengunggahnya ke perangkat.
6. Kiriman pertama dengan kunci yang benar mengaktifkan lokasi, tangki, dan perangkat itu.

## Cara perangkat aktif diubah

Dua alur ini baru ada sejak rilis 0.5.0 dan hanya bekerja dengan firmware v2. Pada 22 Desember 2026 satu ESP8266 sungguhan mengambil setelan baru dari server uji dan memasang satu pembaruan jarak jauh. Pemindahan perangkat dari firmware v1 ke v2 dengan paket baru belum terbukti di alat sungguhan. [Firmware v2](firmware-v2.md) menjelaskannya lengkap.

- **Ganti firmware.** Admin menyiapkan paket baru untuk perangkat aktif. Nama dan riwayatnya tetap. Kunci lama tetap berlaku sampai kiriman pertama dengan kunci baru tersimpan; sesudah itu kunci lama ditolak, dan jeda kirim yang diharapkan mengikuti firmware baru. Admin bisa membetulkan jarak sensor di langkah yang sama; FTM mulai memakai angka barunya bersama kunci baru.
- **Pemeliharaan jarak jauh.** Perangkat melapor ke `/api/device-maintenance/check-in`, menyebut program dan setelannya, dan bisa mendapat perintah: tiga setelan, atau program baru khusus untuk perangkat itu. Programnya dimuat sepotong demi sepotong dari `/api/device-maintenance/firmware` dan hanya dipasang bila tanda tangannya sah. Di situs web, keadaannya baru berubah sesudah perangkat mengonfirmasi.

## Akses dan peran

- Halaman di bawah `/dashboard` membutuhkan sesi yang sudah masuk. `apps/web/src/proxy.ts` mengalihkan pengunjung tanpa cookie sesi ke `/login`. Setiap halaman lalu memeriksa sesi dan perannya ke backend.
- Peran `admin` membuka analisis teknis, halaman teknis tangki, peninjauan pengajuan perangkat, manajemen pengguna, dan log audit. Peran `user` membuka dashboard, halaman tangki sederhana, pengajuan perangkat, profil, dan keamanan akun.
- Semua akun aktif melihat semua lokasi. Belum ada batas per lokasi ([ADR 0009](decisions/0009-akses-per-lokasi.md)).

## Penyimpanan di memori untuk pengembangan

Dengan `SOLAR_TANK_STORAGE_DRIVER="memory"`, registry dan bacaan disimpan di memori program, bersama data contoh. Mode ini hanya untuk mencoba halaman publik dan penerimaan data. Masuk dan dashboard membutuhkan MySQL.

## Alat di luar aplikasi

Skrip di `scripts/` (registry pilot, smoke test, backup, pembuatan admin) dijalankan di terminal dan menulis ke database atau alamat apa pun yang sedang diatur. [Memasang FTM di server](deployment.md) dan [Backup database](database-backup.md) menunjukkan cara memakainya. Versi dokumen ini sebelum 25 Oktober 2026 masih ada di riwayat Git.

## Prinsip desain

- Perangkat dan dashboard hanya bertemu lewat API.
- Rumus operasional ada di folder domain, bukan di komponen tampilan.
- Client component (bagian yang berjalan di browser) dibuat kecil dan hanya untuk interaksi, seperti penyegaran otomatis, jam, peta, dan formulir.
- Tidak ada kredensial dan tidak ada data operasional di repositori.
- Tidak ada yang menyebut FTM siap untuk produksi sebelum hal itu dibuktikan.

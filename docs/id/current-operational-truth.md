# Kondisi operasional

[English](../current-operational-truth.md) | **Bahasa Indonesia**

> **Keadaan per 22 Desember 2026.** Halaman ini menjawab satu pertanyaan: apa yang sungguh berjalan hari ini? Setiap fakta punya tanggal. Fakta tentang server dan perangkat di lapangan dikonfirmasi oleh pengelola FTM, karena tidak ada yang bisa memeriksanya dari repositori ini. Halaman ini diperbarui saat ukuran pilot, server, atau rilisnya berubah.

## Hari ini

| Hal                           | Keadaan                                                                                                                                                                                                                                                                                                                                                                                                                       | Tanggal faktanya                       |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| Tahap                         | Pilot dengan lokasi dan perangkat sungguhan. Belum dikeraskan untuk produksi penuh: tidak ada jaminan layanan (SLA) dan tidak ada dukungan 24 jam                                                                                                                                                                                                                                                                             | 22 Desember 2026                       |
| Ukuran                        | 9 lokasi terdaftar dan 8 perangkat aktif                                                                                                                                                                                                                                                                                                                                                                                      | Snapshot 11 Oktober 2026, hanya dibaca |
| Server                        | Database dan backend pilot berjalan di server yang dikelola sendiri di lokasi. Database awan terkelola yang lama sudah dihentikan. Aplikasi webnya berjalan di Vercel                                                                                                                                                                                                                                                         | Sejak 19 Desember 2026                 |
| Perangkat di lapangan         | Memakai firmware v1 dan mengirim kira-kira setiap 20 detik. Penyambungannya ke server baru belum selesai. Pemindahan ke firmware v2 menunggu uji lanjutan di alat sungguhan                                                                                                                                                                                                                                                   | 22 Desember 2026                       |
| Rilis terbaru                 | 0.4.0, di branch `main`, yang hanya menerima rilis yang sudah disetujui                                                                                                                                                                                                                                                                                                                                                       | 10 November 2026                       |
| Belum dirilis                 | Pemisahan menjadi aplikasi web dan backend API, serta firmware v2 dengan pengaturan jarak jauh dan pembaruan jarak jauh. Semuanya ada di branch `dev`                                                                                                                                                                                                                                                                         | 22 Desember 2026                       |
| Firmware v2 di alat sungguhan | ESP8266 sungguhan pertama dengan firmware v2 tersambung ke server **uji**. Bacaannya diterima, alat itu memakai pengaturan baru yang dikirim lewat internet, dan memasang satu pembaruan program bertanda tangan dengan cara yang sama. Pembaruan itu butuh lebih dari tiga jam, karena sambungannya lama terdiam. Yang belum terbukti: pemakaian memori, pembaruan lewat sambungan yang lemah, dan kestabilan jangka panjang | 22 Desember 2026                       |
| Perubahan pada repositori     | Masuk lewat pull request ke `dev`                                                                                                                                                                                                                                                                                                                                                                                             | Sejak 25 Oktober 2026                  |
| Backup                        | Server punya jadwal backup harian. Satu backup pilot dipulihkan ke database uji terpisah pada 7 dan 19 Desember 2026. Pemulihan belum diuji berkala                                                                                                                                                                                                                                                                           | Sejak 19 Desember 2026                 |
| Alarm                         | Tidak ada. Tidak ada yang diberi tahu otomatis tentang tangki kritis atau perangkat offline                                                                                                                                                                                                                                                                                                                                   | Kode pada 22 Desember 2026             |
| Akses per lokasi              | Tidak ada. Setiap akun aktif melihat semua lokasi                                                                                                                                                                                                                                                                                                                                                                             | Kode pada 22 Desember 2026             |
| Kerentanan yang diketahui     | `pnpm audit` tidak menemukannya pada dependensi di `dev`. Pemeriksaan ini hanya mengenal masalah yang sudah ada di daftar publiknya. Pilot baru mendapat pembaruan keamanan bila versi baru dipasang di sana                                                                                                                                                                                                                  | `pnpm audit` pada 22 Desember 2026     |

Alasan di balik arah proyek ada di [catatan keputusan](../decisions/README.md). [README](../../README.id.md#kenapa-ftm-dibuat) menyebut di mana pilotnya berjalan dan kenapa FTM dibuat.

## Yang bisa dilakukan FTM

Semua ini ada di rilis 0.4.0, kecuali kelompok terakhir.

**Akun**

- Masuk, mengajukan akses, mengonfirmasi alamat email, dan membuat kata sandi baru setelah lupa yang lama.
- Sesi di dalam cookie yang tidak bisa dibaca skrip di browser (`httpOnly`), dan dua peran `admin` dan `user`.
- Kode sekali pakai lewat email saat admin masuk. Hanya `AUTH_REQUIRE_ADMIN_OTP="false"` yang mematikannya.
- Cloudflare Turnstile, pemeriksaan terhadap robot, di formulir publik bila pengaturannya diisi.
- Admin menyetujui atau menolak pengajuan akses, mengubah peran, menyalakan atau mematikan akun, mengakhiri sesinya, dan mengirim tautan untuk kata sandi baru.
- Log audit (daftar peristiwa keamanan) untuk akun dan untuk apa yang dilakukan admin terhadapnya.
- Halaman keamanan untuk setiap akun: mengganti kata sandi, melihat sesi, mengakhiri sesi yang lain, dan menghubungkan Telegram.

**Perangkat baru**

- Pengguna mengajukan perangkat, dan admin meninjau pengajuannya di situs web.
- FTM membuat sendiri kode lokasi, nama perangkat, dan kunci perangkat.
- FTM menghitung kapasitas dari ukuran tangki, dan konsumsi per jam dari beban lokasi, kapasitas mesin diesel, dan cos phi. Tidak ada yang mengetiknya.
- Batas rendah, batas kritis, dan jeda kirim adalah nilai standar, bukan pilihan bebas pengguna.
- Setelah disetujui, FTM membuat paket firmware berupa berkas ZIP. Paketnya disimpan terenkripsi, dan tautan unduhnya dibatasi.
- Perangkat baru menjadi aktif hanya setelah kiriman pertamanya dengan kunci yang benar.

**Bacaan**

- `POST /api/ingest` menerima kiriman perangkat dan menyimpan bacaannya. Dengan MySQL, jumlah permintaannya dibatasi.
- Dengan MySQL, satu kiriman memperbarui satu snapshot langsung per perangkat dan satu ringkasan per 5 menit, dalam satu transaksi.
- Halaman ringkasan, halaman detail, dan API memilih bacaan terbaru dengan aturan yang sama, juga di samping bacaan lama yang tersimpan sebelum ringkasan 5 menit ada.

**Dashboard**

- Dashboard ringkas, dashboard detail, peta, dan halaman dengan grafik untuk setiap tangki.
- Lokasi dalam empat tingkat: Regional, Wilayah, Area, dan STO. Dashboard bisa mencari dan menyaring menurut setiap tingkat.
- Berkas CSV berisi bacaan sebuah tangki untuk 1 hari, 7 hari, atau 30 hari, periode yang sama dengan grafiknya.
- Admin bisa mereset bacaan satu STO atau semua STO tanpa menghapus lokasi, tangki, atau perangkat.
- Admin bisa menghapus data sebuah STO, perangkat, atau pengujian tanpa menghapus akun, templat firmware, atau profil perangkat keras.

**Operasional**

- Perintah backup `pnpm db:backup:mysql`, dan `scripts/run-mysql-backup-task.ps1` untuk Task Scheduler Windows.
- `/api/health` menunjukkan bahwa backend berjalan, dan `/api/ready` menunjukkan bahwa backend siap bekerja.
- Tes otomatis. GitHub menjalankan `pnpm check` untuk setiap pull request ke `dev` atau `main`.
- Jendela bantuan yang pertanyaannya bisa dijawab admin lewat Telegram.

**Hanya di branch `dev`**

- Situs web dan backend API sebagai dua program terpisah.
- Firmware v2, yang memeriksa sertifikat server dan lebih jarang mengirim.
- Pengaturan jarak jauh dan pembaruan jarak jauh bertanda tangan untuk satu perangkat.

## Yang belum selesai

- persetujuan akhir untuk produksi, dan prosedur operasional jangka panjang;
- pemulihan database yang diuji berkala;
- layanan yang mengawasi server dan menyimpan log-nya;
- alarm untuk tangki kritis atau perangkat offline;
- menyetujui atau menolak pengajuan perangkat lewat Telegram. Sekarang admin memutuskan di situs web; Telegram hanya untuk menghubungkan akun, notifikasi, dan jendela bantuan;
- sambungan ke sistem lain lewat RTU, Modbus, atau OPNIMUS. Ini langkah lanjutan, setelah pemasangan awal stabil;
- pemeriksaan sertifikat server di perangkat yang terpasang. Firmware v1 tidak melakukannya; firmware v2 melakukannya, tetapi belum dirilis;
- kompilasi dan unggah firmware dengan satu klik, untuk orang di lapangan;
- peran yang lebih rinci dari `admin` dan `user`, dan akses yang dibatasi ke lokasi tertentu;
- halaman untuk mengelola profil perangkat keras dan templat firmware;
- kalibrasi tangki dan perangkat sungguhan yang tercatat.

[Batasan dan keselamatan](safety-and-limitations.md) menjelaskan arti kekurangan ini bagi orang yang memakai FTM.

## Cara kerjanya hari ini

- **Perangkat baru:** pengguna mengajukannya, admin menyetujuinya di situs web, FTM membuat kunci dan paketnya, pengguna mengunggah firmware-nya, dan kiriman pertama dengan kunci yang benar mengaktifkan perangkatnya. [Menyambungkan perangkat](connect-a-device.md) menunjukkan setiap langkahnya.
- **Bacaan:** backend memeriksa perangkat dan kuncinya, merapikan kirimannya, membandingkan pengaturan tangkinya dengan registry, lalu menyimpannya di memori atau di MySQL. Dashboard membaca registry dan bacaannya. Bila pengaturan di kiriman jauh berbeda, registry tetap menjadi sumber kebenaran. [Cara bacaan masuk](device-ingestion.md) menunjukkan setiap langkahnya.

## Aturan menjalankan FTM

Untuk pengembangan, penyimpanan `memory` boleh dipakai. Datanya hilang saat backend dinyalakan ulang.

Untuk pilot dan setiap operasi sungguhan yang lain:

- pakai `SOLAR_TANK_STORAGE_DRIVER=mysql`;
- matikan kunci bersama untuk semua perangkat: `SOLAR_TANK_ALLOW_GLOBAL_DEVICE_KEY_FALLBACK="false"`;
- siapkan server email (SMTP), rahasia untuk akun, kunci untuk mengenkripsi paket, folder untuk backup, dan admin pertama;
- periksa `/api/ready` sebelum menyebut sistemnya siap;
- jalankan `pnpm db:backup:mysql` sebelum migrasi besar, pembersihan besar, atau versi baru;
- jalankan semua migrasi versi baru sebelum kodenya dinyalakan, misalnya `pnpm db:migrate:reading-rollup` sebelum versi pertama yang menyimpan ringkasan 5 menit. Ini juga berlaku untuk lingkungan baru yang masih kosong;
- pulihkan sebuah backup ke database uji lokal atau terpisah sebelum menyebut prosedur backup-nya selesai.

Server yang berjalan bukan bukti bahwa semua prosedur operasionalnya sudah selesai. [Memasang FTM di server](deployment.md) memuat langkah lengkap dan daftar periksanya.

## Aturan data

Data contoh, data pilot, dan data sungguhan yang lain tetap dipisahkan.

- `config/pilot-registry.example.json` hanya templat yang aman.
- `config/pilot-registry.local.json` bersifat pribadi bila ada, dan tidak boleh di-commit.
- Data contoh di MySQL tidak membuktikan apa pun tentang lapangan.
- Tangkapan layar dan obrolan lama bukan sumber data operasional sebelum ada yang memeriksanya.
- Angka di README atau di halaman depan situs web harus menyebut tanggal snapshot-nya. Target tidak boleh terlihat seperti sesuatu yang sudah tercapai.

## Perjalanan pilot ini

| Tanggal            | Yang terjadi                                                                                                                                                          |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 13–14 Juli 2026    | Snapshot pertama yang diperiksa (di bawah). Perangkat sungguhan sudah mengirim datanya ke FTM di Vercel, dengan database MySQL terkelola di Aiven                     |
| 11 Oktober 2026    | Database berisi 9 lokasi terdaftar dan 8 perangkat aktif                                                                                                              |
| 25 Oktober 2026    | Perubahan mulai masuk lewat pull request ke `dev`                                                                                                                     |
| 8 November 2026    | Rilis 0.2.0 dan 0.2.1 (commit `2ac4593`), di Node.js 24. Pada hari itu `pnpm audit` tidak menemukan kerentanan yang diketahui di `main`, dan ada 0 peringatan terbuka |
| 9–10 November 2026 | Rilis 0.3.0 dan 0.4.0. Perubahannya ada di [CHANGELOG](../../CHANGELOG.md)                                                                                            |
| 19 Desember 2026   | Database dan backend pindah ke server yang dikelola sendiri di lokasi                                                                                                 |
| 22 Desember 2026   | ESP8266 sungguhan pertama dengan firmware v2 tersambung ke server uji, memakai pengaturan baru dari sana, dan memasang satu pembaruan program                         |

### Snapshot 13–14 Juli 2026

| Yang diperiksa                          | Hasil                                                                                     |
| --------------------------------------- | ----------------------------------------------------------------------------------------- |
| Halaman depan dan pemeriksaan kesehatan | HTTP 200                                                                                  |
| Pemeriksaan kesiapan tanpa akses admin  | HTTP 401, sesuai rancangan                                                                |
| Penyimpanan                             | Database MySQL terkelola sedang dipakai                                                   |
| Registry                                | 3 lokasi, 3 tangki, 3 perangkat                                                           |
| Riwayat pada 13 Juli                    | 9.272 bacaan                                                                              |
| Perangkat                               | 2 mengirim data baru, 1 terlambat                                                         |
| Snapshot langsung dan ringkasan 5 menit | Siap dipakai                                                                              |
| Regional, Wilayah, Area, dan STO        | Migrasinya sudah dijalankan, dan pemeriksaan `mysql-location-taxonomy` lulus pada 14 Juli |

Angka ini menunjukkan satu saat. Angka ini tidak menjanjikan bahwa semua perangkat selalu online. Target awal 5 STO dan arah sampai 29 STO adalah rencana bertahap, bukan jumlah yang sudah tercapai.

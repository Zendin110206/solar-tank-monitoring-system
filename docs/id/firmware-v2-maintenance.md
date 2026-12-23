# Firmware v2: pemeliharaan jarak jauh

[English](../firmware-v2-maintenance.md) | **Bahasa Indonesia**

> **Dicocokkan dengan kode di branch `dev` (versi program 2.3.0) pada 23 Desember 2026.** [Firmware v2](firmware-v2.md) adalah halaman utamanya. Di sana ada tabel [apa yang sudah terbukti di alat sungguhan](firmware-v2.md#yang-sudah-terbukti-di-alat-sungguhan).

Sejak firmware v2 versi program `2.1.0`, alat yang sudah dipasang lewat kabel USB bisa dirawat
dari jauh, satu alat per perintah. Pembaruan program lewat internet butuh versi **`2.2.0` atau
lebih baru**, yang menyimpan identitas alat (lihat
[Identitas alat yang bertahan setelah pembaruan](#identitas-alat-yang-bertahan-setelah-pembaruan)):

- **tiga setelan**: interval ukur, interval tanda hidup, dan ambang perubahan (persen kapasitas);
- **pembaruan program** lewat internet, hanya program bertanda tangan untuk alat itu sendiri.

Alamat server dan Wi-Fi **tidak bisa** diubah dari jauh (lihat
[Bila nanti alamat server atau Wi-Fi perlu diubah dari jauh](#bila-nanti-alamat-server-atau-wi-fi-perlu-diubah-dari-jauh)).
Kiriman bacaan ke `/api/ingest` tidak berubah sama sekali.

## Check-in

| Hal             | Nilai                                                                                                                                                                                                 |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Alamat          | `POST /api/device-maintenance/check-in` di server yang sama dengan `/api/ingest`                                                                                                                      |
| Kunci           | `X-Device-Id` dan `X-Api-Key`, sama dengan kiriman bacaan                                                                                                                                             |
| Isi             | teks `name=value`, satu per baris (format sama dengan berkas pengaturan)                                                                                                                              |
| Kapan           | slot jaringan kosong pertama setelah kiriman BOOT, lalu tiap 60 menit (`SOLARTANK_CHECKIN_INTERVAL_MS`; server bisa mengirim jarak lain dari 15 menit sampai 24 jam, tetapi sekarang selalu 60 menit) |
| Segera          | di slot kosong berikutnya bila ada hasil yang harus dilaporkan (setelan dipasang atau ditolak, pembaruan gagal)                                                                                       |
| Gagal           | dicoba lagi setelah 5, 10, 20, 40 menit, lalu paling jauh 60 menit                                                                                                                                    |
| Jumlah per hari | 24 check-in + 720 kiriman bacaan = 744, dibanding 4.320 kiriman v1 (82,8% lebih sedikit; tanpa check-in 83,3%)                                                                                        |

Alat melapor apa yang **sedang** ia jalankan:

```text
release=2.3.0
profile=nodemcu-hcsr04-rectangular-v1
remote_ota=1
sample_sec=20
heartbeat_sec=120
change_percent=3.0
change_liter=0.00
config_id=cfg_...           (setelan jarak jauh terakhir yang dipasang)
update_installed=upd_...    (atau update_failed=upd_... dan update_reason=...)
```

Server menjawab `ftm_check_in=1`, `check_in_sec`, lalu bila ada: setelan baru (`config_id`,
`sample_sec`, `heartbeat_sec`, `change_percent`) dan tawaran pembaruan (`update_id`,
`update_release`, `update_size`, `update_sha256`, `update_profile`, `update_device`,
`update_chunk`, `update_layout`). Jawaban yang rusak atau tidak lengkap ditolak seluruhnya: alat tidak memakai
setelan atau pembaruan setengah.

Jawaban server dibaca ke penampung yang dibatasi ukuran (1 KB untuk check-in, tepat satu potongan
untuk unduhan) dan waktu (satu batas langkah HTTP), lewat pembaca HTTPClient yang juga mengerti
jawaban _chunked_. Server Next.js tidak selalu mengirim Content-Length, jadi alat tidak bergantung
padanya, dan jawaban tetap tidak pernah dibaca tanpa batas.

Kiriman bacaan selalu didahulukan. Check-in dan potongan unduhan hanya memakai siklus ukur yang
**tidak** mengirim bacaan, dengan syarat yang sama dengan kiriman bacaan:

- Wi-Fi tersambung;
- jam dan sertifikat akar siap;
- ukuran rekaman TLS sudah diketahui;
- operasinya muat sebelum pengukuran berikutnya.

Jadi satu siklus tetap memakai jaringan paling banyak satu kali, dan jadwal ukur 20 detik tetap.

**Check-in selalu mendapat giliran.** Interval tanda hidup minimal 2 × interval ukur (di server,
dashboard, perintah serial, dan alat), jadi selalu ada siklus tanpa kiriman bacaan. Sebagai
pengaman tambahan, check-in yang sudah terlambat **10 menit** boleh mengambil siklus yang alasannya
hanya tanda hidup atau mode cepat. Kiriman itu digeser satu siklus (20 detik). BOOT dan CHANGE
tidak pernah didahului. Hasilnya, check-in terjadi paling lambat sekitar 70 menit setelah
check-in sebelumnya, untuk semua setelan:

- tanda hidup = interval ukur (setelan lama yang tersimpan);
- interval ukur 5 detik;
- isi tangki yang berubah terus.

Ini dibuktikan simulasi 24 jam di `pnpm firmware:test`. Dengan aturan lama, setelan seperti itu
tidak pernah check-in lagi.

## Setelan jarak jauh

| Setelan              | Batas (sama di server dan alat)                                 |
| -------------------- | --------------------------------------------------------------- |
| Interval ukur        | 5–300 detik                                                     |
| Interval tanda hidup | 30–600 detik, minimal 2 × interval ukur                         |
| Ambang perubahan     | 1,0–20,0 % kapasitas; tetap minimal setara tinggi cairan 1,5 cm |

1. Admin menyimpan setelan. Statusnya **pending**, dan setelan pending yang lama diganti.
2. Alat menerima setelan itu saat check-in dan memeriksa batasnya.
3. Bila lolos, setelan disimpan ke LittleFS (`/ftm-settings.txt`, beserta `config_id`).
   Setelan baru **baru dipakai setelah penyimpanan berhasil**. Ambang liter tetap dari
   perintah serial `CHANGE` dikembalikan ke 0 (otomatis).
4. Di check-in berikutnya (segera), alat melapor setelan yang sedang berjalan.
5. Server menandai **applied** hanya bila id dan ketiga nilai yang dilaporkan sama persis.
   Saat itu juga interval status online/offline di server ikut berganti ke interval tanda
   hidup yang baru. Jadi tanda hidup yang pendek membuat alat lebih cepat tampil terlambat atau
   offline, tetapi tidak pernah sebelum 2 menit (**Terlambat**) dan 5 menit (**Offline**) tanpa kiriman.

Setelan di luar batas, atau yang gagal disimpan, ditolak alat. Setelan lama tetap dipakai, dan
penolakannya dilaporkan (`config_rejected`, alasan `invalid` atau `storage`).

## Pembaruan program lewat internet

Program disusun dan ditandatangani **di komputer pengembang**
([Membuat kunci dan menandatangani program](firmware-v2-signing.md#membuat-kunci-dan-menandatangani-program)). Server
hanya menyimpan dan melayani program, dan hanya memegang kunci **publik**.

Program yang dikirim lewat internet harus **image pembaruan**: dikompilasi TANPA identitas (nama
dan sandi Wi-Fi, ID alat, kunci alat, alamat server), karena alat memakai identitas yang sudah
tersimpan. Isi tangki dan lokasi tetap dari paket alat itu, jadi **setiap image pembaruan khusus
satu alat**. Pakai folder dari paket yang sekarang terpasang: paket yang lebih lama bisa masih
memuat [jarak sensor](firmware-v2-packages.md#aturan-jarak-sensor) yang lama. Cara membuatnya (di
komputer pengembang):

```sh
node scripts/firmware-update-image.mjs <folder solar_tank_firmware dari paket alat itu> \
  --versi 2.3.1 --keluaran <folder di luar repositori> --kunci-privat <private.key>
```

Skrip itu:

1. menyalin folder sketsa ke folder sementara;
2. mengosongkan identitas di `device_config.h` dan menyalakan `SOLARTANK_UPDATE_IMAGE 1`
   (kode alat hanya dipakai sebagai cap target);
3. mengompilasi;
4. memeriksa bahwa cap jenis `update` untuk alat itu ada, tata letak flash-nya yang biasa, dan kunci serta Wi-Fi asli **tidak** ada
   di program;
5. menandatangani, lalu mencetak ukuran dan SHA-256 untuk diisi admin.

Firmware menolak dikompilasi sebagai image pembaruan bila identitas ikut terisi (`pnpm
firmware:compile` membuktikan dua-duanya: tanpa identitas lulus, dengan identitas ditolak).

Versi image pembaruan harus:

- **minimal `2.2.0`** (skrip dan server menolak yang lebih rendah);
- lebih tinggi dari versi yang sedang berjalan.

`device_config.h` asli, yang berisi kunci, tidak pernah disalin ke folder sementara skrip.

Di dalam program ada cap target `FTM-TARGET|<kode perangkat>|<kode profil hardware>|<versi>|<jenis>|`.
Jenisnya `update` untuk image pembaruan dan `usb` untuk program biasa yang dipasang lewat kabel.

Server menolak program yang:

- capnya bukan untuk alat, profil, dan versi yang didaftarkan;
- capnya bukan jenis `update`;
- memuat sesuatu yang berbentuk kunci perangkat (`stk_` + 43 karakter);
- tidak punya tanda tata letak flash, atau tandanya berisi tata letak selain yang biasa;
- ditujukan ke alat yang masih melapor versi di bawah `2.2.0`.

Syarat versi ini juga diperiksa saat pembaruan **ditawarkan** dan saat potongan diunduh. Alat yang
dipasang ulang ke paket lama `2.1.0` sesudah target dibuat tidak akan menerima image itu.

Yang **tidak** bisa diperiksa server: nama dan sandi Wi-Fi di dalam program, karena bentuknya
bebas. Itu dijaga oleh kompilasi firmware dan skrip di atas. Alat juga hanya memasang cap jenis
`update` untuk dirinya sendiri.

## Identitas alat yang bertahan setelah pembaruan

Mulai `2.2.0`, alat menyimpan identitas operasionalnya di LittleFS (`/ftm-identity.txt`):

- nama dan sandi Wi-Fi;
- ID alat;
- kunci alat;
- alamat server.

Saat menyala, alat memilih identitas dengan aturan berikut:

| Program yang menyala                                                                  | Yang dipakai                                                                                                |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Image pembaruan (tanpa identitas)                                                     | identitas tersimpan, tidak ditulis ulang                                                                    |
| Program yang sama dengan pemasangan USB terakhir                                      | identitas tersimpan (perubahan serial yang di-`SAVE` tetap)                                                 |
| Program baru lewat kabel USB (paket baru atau paket ganti firmware dengan kunci baru) | nilai program yang terisi menimpa nilai tersimpan; nilai **kosong tidak pernah menimpa**; hasilnya disimpan |
| Berkas identitas tidak ada atau rusak                                                 | nilai program; disimpan bila lengkap                                                                        |
| Tidak ada identitas lengkap                                                           | alat tidak bisa mengirim; Serial menulis "TIDAK LENGKAP: pasang ulang lewat kabel USB"                      |

- **Lengkap** berarti nama Wi-Fi, ID alat, kunci alat, dan alamat server terisi. Sandi Wi-Fi boleh
  kosong untuk Wi-Fi terbuka.
- Identitas hanya disimpan bila pasti terbaca lagi:
  - nama dan sandi Wi-Fi boleh berisi spasi, `=`, dan huruf non-ASCII, tetapi tidak boleh
    karakter kontrol;
  - ID alat hanya huruf, angka, titik, garis bawah, atau tanda minus;
  - kunci tanpa spasi.

  Nilai yang tidak memenuhi aturan ditolak perintah serial dan tidak pernah disimpan.

- **Alamat server selalu dari identitas.** Pemasangan USB dengan alamat baru menimpanya, walaupun
  berkas setelan lama masih menyimpan `api_url`. `API` lalu `SAVE` lewat serial juga menyimpannya ke
  identitas.
- Perintah serial `WIFI`, `PASS`, `DEVICE`, dan `KEY` lalu `SAVE` menyimpan identitas secara
  permanen.
- `SHOW` menampilkan sumber identitas. Sandi dan kunci selalu disamarkan, misalnya `st****aa`.
- `RESET-CONFIG` menghapus setelan tersimpan, tetapi identitas tetap.

Alat yang masih `2.1.0` belum menyimpan identitas. Pasang `2.2.0` atau lebih baru lewat kabel USB
dulu (server menolak menargetkan pembaruan jarak jauh ke alat seperti itu).

## Berkas yang tahan listrik padam

Setelan (`/ftm-settings.txt`), identitas (`/ftm-identity.txt`), dan catatan pembaruan
(`/ftm-update.txt`) ditulis ke berkas `.tmp` lebih dulu. Ukurannya dicek, lalu nama berkasnya
diganti. `LittleFS.rename()` di core 3.1.2 memakai `lfs_rename` yang atomik, jadi setelah listrik
padam berkasnya berisi versi lama atau versi baru, tidak pernah setengah. Sisa `.tmp` dihapus saat
menyala.

Isi berkas diapit `v=2` dan `crc=` (CRC32). Saat membaca:

| Isi berkas                                | Hasil                                                                                    |
| ----------------------------------------- | ---------------------------------------------------------------------------------------- |
| utuh                                      | dipakai                                                                                  |
| kosong                                    | diabaikan                                                                                |
| terpotong atau checksum salah             | ditolak seluruhnya: nilai kompilasi dipakai, Serial menulis "rusak"                      |
| checksum cocok tetapi nilai di luar batas | ditolak seluruhnya: nilai kompilasi dipakai                                              |
| format lama `2.1.0` (tanpa `v=2`)         | tetap dibaca dan diperiksa batasnya; tanda hidup di bawah 2 × ukur dinaikkan ke 2 × ukur |

## Syarat dan jalannya unduhan

Alat mulai mengunduh hanya bila **semua** syarat ini terpenuhi (selain itu, pembaruan ditolak dan dilaporkan):

| Syarat                                                                                                           | Bila tidak terpenuhi            |
| ---------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Alat dikompilasi dengan `public.key` dan `SOLARTANK_REMOTE_OTA_ENABLED 1`                                        | ditolak (`signature`)           |
| `update_device` = ID alat ini                                                                                    | ditolak (`target`)              |
| `update_profile` = profil hardware alat ini                                                                      | ditolak (`board`)               |
| `update_layout` = tata letak flash program yang sedang berjalan (bila server mengirimnya)                        | ditolak (`layout`)              |
| Identitas (Wi-Fi, ID, kunci, alamat server) dibaca ulang dari penyimpanan, lengkap, dan sama dengan yang dipakai | ditolak (`identity`)            |
| Ruang flash kosong cukup                                                                                         | ditolak (`flash`)               |
| Memori bebas cukup untuk TLS + potongan 4 KB + buffer Updater 4 KB + cadangan                                    | ditolak (`heap`)                |
| Kiriman bacaan terakhir sukses                                                                                   | ditunda tanpa memakai percobaan |

Alur unduhan:

- Unduhan berjalan **satu potongan 4 KB per siklus kosong**. Program 529 KB butuh 130 potongan, kira-kira satu jam dalam simulasi. Di alat sungguhan satu pembaruan pada 22 Desember 2026 butuh lebih dari tiga jam, karena sambungannya lama terdiam.
- Setiap potongan diterima utuh ke memori dulu, baru dihitung SHA-256-nya, dicari capnya, dan
  ditulis ke flash. Potongan yang terputus tidak pernah tertulis setengah.
- Memori untuk satu potongan hanya dipesan selama potongan itu diunduh. **Bacaan selalu
  didahulukan:** bila satu bacaan tidak muat di memori selama mengunduh, unduhannya dibatalkan
  (`heap`) dan bacaannya dikirim.
- Potongan gagal dicoba lagi di siklus berikutnya. Setelah 5 gagal berturut-turut, unduhan
  dibatalkan dengan aman (`download`).
- Selama jaringan tidak memenuhi syarat (misalnya server mati), alat tidak meminta potongan, lalu
  melanjutkan setelah jaringan pulih.

Program baru dipasang hanya bila empat pemeriksaan ini lolos:

1. SHA-256 seluruh program sama dengan `update_sha256`.
2. Cap target untuk **alat ini** dan versi itu, dan tanda dengan **tata letak flash yang sama**,
   ditemukan di dalam program.
3. Identitas alat masih bisa dibaca dari penyimpanan, dan sama dengan yang sedang dipakai.
4. `Update.end()` di core ESP8266 mencocokkan tanda tangan dengan `public.key` yang dikompilasi.

Pemeriksaan 1 sampai 3 dilakukan **sebelum potongan terakhir ditulis** ke flash. Alasannya ada di
`Updater.cpp` core 3.1.2:

- Updater yang belum menerima semua byte selalu dibuang oleh `Update.end(false)`.
- Updater yang sudah lengkap justru dipasang, bila tanda tangannya sah, walaupun programnya
  bukan untuk alat ini.

Jadi program yang gagal di salah satu pemeriksaan ini dibuang selagi byte terakhirnya belum ditulis.

Bila semuanya lolos, alat menyala ulang dengan program baru. Pembaruan baru dianggap **berhasil**
di server ketika check-in program baru melaporkan versi target.

Hasil yang belum dilaporkan disimpan di `/ftm-update.txt`, jadi tetap ada setelah restart.
Unduhan yang terputus karena listrik padam dilaporkan sebagai `restart`.

**Server** membatasi 3 percobaan per pembaruan, dengan jeda 1 jam × jumlah percobaan. Jadi tidak
pernah ada pembaruan yang diulang tanpa akhir.

## Memori untuk pembaruan

Pembaruan butuh lebih banyak memori bebas daripada kiriman bacaan, karena potongan program dan buffer pemasangnya harus muat bersamaan dengan koneksi TLS. Bila server tidak mendukung rekaman TLS kecil (biasa di belakang tunnel HTTPS), hitungannya:

| Yang harus muat bersamaan           | Pengaturan bawaan sekarang | Pengaturan bawaan 2.2.0 |
| ----------------------------------- | -------------------------: | ----------------------: |
| Satu koneksi TLS dengan cadangannya |                   17.634 B |                27.874 B |
| Satu potongan program               |                    4.096 B |                 8.192 B |
| Buffer pemasang program (Updater)   |                    4.096 B |                 4.096 B |
| **Jumlah**                          |               **25.826 B** |            **40.162 B** |

Menurut perhitungan, program ini menyisakan paling banyak sekitar 34.500 B sebelum Wi-Fi menyala, jadi pembaruan muat dengan pengaturan bawaan. Angka ini dihitung dari ukuran program, belum diukur di alat. Pada 22 Desember 2026 satu pembaruan dengan ukuran yang sama berhasil di satu alat.

Pemeriksaan sebelum unduhan memakai persis buffer yang akan dipakai sambungannya. Bila memorinya tidak cukup, alat menolak pembaruan sebelum unduhan dimulai (`heap`), dan serial menuliskan berapa memori yang bebas dan berapa yang dibutuhkan.

**Alat yang dipasang dengan 2.2.0.** Pengaturan bawaannya butuh 40.162 B, jadi pembaruan lewat internet tidak muat bila server tidak mendukung rekaman TLS kecil. Server sekarang menawarinya potongan 4 KB, tetapi itu saja tidak cukup (36.066 B). Hanya alat yang dipasang dengan dua baris ini di `device_config.h`-nya yang bisa diperbarui lewat internet:

```cpp
#define SOLARTANK_TLS_FULL_RECEIVE_BUFFER 6144
#define SOLARTANK_UPDATE_CHUNK_BYTES 4096
```

Alat 2.2.0 lainnya perlu dipasangi program baru sekali lewat kabel USB. Paket baru tidak butuh baris ini lagi, karena sekarang sudah menjadi pengaturan bawaan.

## Periksa sebelum mengirim pembaruan

Image pembaruan tidak membawa Wi-Fi dan kunci. Dua kesalahan bisa membuat alat lupa keduanya, dan sesudah itu hanya kabel USB yang menolong. Sekarang alat memeriksa keduanya sendiri, sebelum mengunduh apa pun dan sekali lagi sebelum memasang programnya:

1. **Identitasnya sungguh tersimpan.** Alat membaca ulang `/ftm-identity.txt` dan membandingkannya dengan yang sedang dipakai. Bila berkasnya tidak ada atau rusak, atau Wi-Fi diganti lewat kabel serial tanpa `SAVE`, alat menolak pembaruan (`identity`).
2. **Flash Size sama.** Pilihan ini di Arduino IDE menentukan di mana penyimpanan alat dimulai. Program yang dibuat dengan Flash Size lain mencari penyimpanan di tempat lain dan memformatnya. Setiap program sekarang membawa tanda berisi dua alamat penyimpanannya, yang ditulis linker. Skrip pembuat image, server, dan alat membandingkan tanda ini. Bila berbeda, pembaruan ditolak (`layout`).

Admin melihat alasannya dalam kata biasa di halaman alat itu. Perbaikannya sama untuk keduanya: pasang program sekali lewat kabel USB, dengan paket dari dashboard dan **Tools → Flash Size → 4MB (FS:2MB OTA:~1019KB)**, yaitu pilihan bawaannya. Alat yang dikompilasi dengan Flash Size lain sudah menuliskannya di Serial Monitor saat menyala, jadi teknisi bisa memperbaikinya sebelum pulang.

**Alat yang masih menjalankan 2.2.0 tidak memeriksa dua hal ini.** Sebelum mengirim pembaruan ke alat seperti itu:

- saat alat dipasang, Serial Monitor tidak boleh menulis `PERINGATAN: identitas gagal disimpan ...`;
- kirim satu setelan jarak jauh, dan tunggu sampai statusnya **Terpasang (dilaporkan alat)**. Itu membuktikan bahwa penyimpanan di alat bekerja;
- program di alat harus dikompilasi dengan Flash Size bawaan.

Selama mengunduh, alat tidak check-in. Setelan baru yang disimpan pada saat itu baru diambil sesudah unduhannya selesai atau dibatalkan.

## Untuk admin: halaman pengajuan perangkat

Buka menu **Tinjau Pengajuan**, lalu pengajuan berstatus **Perangkat aktif**.
Kartu **Perawatan jarak jauh** menampilkan:

| Baris                                   | Arti                                                                                                                                            |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **Versi program**, **Terakhir melapor** | Dari laporan check-in terakhir alat ("Belum pernah melapor" untuk firmware lama)                                                                |
| **Setelan yang dipakai alat**           | Yang **sedang dipakai** alat, menurut alat itu sendiri                                                                                          |
| **Kiriman yang diharapkan**             | Dasar status online/terlambat/offline di server; berubah hanya saat setelan baru terbukti terpasang                                             |
| **Setelan yang diminta**                | Menunggu alat / Terpasang (dilaporkan alat) / Ditolak alat (dengan alasan) / Diganti setelan baru                                               |
| **Pembaruan program**                   | Versi lama, versi target, percobaan, dan: Menunggu alat / Sedang diunduh alat / Berhasil (dilaporkan alat) / Gagal (dengan alasan) / Dibatalkan |

Ubah setelan: isi tiga angka, klik **Simpan setelan**. Alat mengambilnya saat
check-in berikutnya: biasanya dalam sekitar 1 jam, bisa lebih lama bila jaringan atau server
bermasalah.

Kirim pembaruan program:

1. Pengembang membuat **image pembaruan** untuk alat itu dengan
   `scripts/firmware-update-image.mjs` (lihat
   [Pembaruan program lewat internet](#pembaruan-program-lewat-internet)) dan memberi admin berkas
   `.bin.signed`. Skripnya juga mencetak versi dan SHA-256, supaya admin bisa mencocokkannya.
2. Admin memilih berkasnya dengan **Pilih berkas**. Halamannya membaca versi, alat tujuan, dan SHA-256
   dari berkas itu sendiri lalu menampilkannya. Berkas untuk alat lain, atau program untuk kabel USB,
   langsung ditolak. Setelah itu admin klik **Kirim pembaruan**.
3. Server menolak program yang tanda tangannya tidak cocok dengan kunci publik server, yang capnya
   untuk alat/hardware/versi lain, yang SHA-256-nya beda, yang bukan program ESP8266, yang lebih
   besar dari batas, atau yang versinya sama dengan versi yang sedang berjalan.
4. Target lama yang belum selesai otomatis dibatalkan. **Hentikan pembaruan ini** hanya
   menghentikan tawaran di server. Program yang sudah terpasang di alat **tidak** dikembalikan ke
   versi sebelumnya; untuk kembali ke versi lama, kirim image pembaruan versi lama dengan nomor
   versi baru, atau pasang ulang lewat kabel USB.

Unggahan memakai rute admin khusus `/api/device-maintenance/images` dengan batas ukurannya sendiri
(1 MiB + 64 KB). Semua rute lain lewat web tetap dibatasi 64 KB, dan rute perangkat
pemeliharaan tidak tersedia lewat web (perangkat bicara langsung ke backend).

## Untuk pengelola server

1. Jalankan migrasi `011_add_device_remote_maintenance_mysql.sql` (`pnpm db:migrate:remote-maintenance`)
   setelah 010, dengan backup lebih dulu.
2. Untuk pembaruan program lewat internet: buat pasangan kunci di komputer pengembang
   (`node scripts/firmware-sign.mjs buat-kunci <folder-di-luar-repositori>`), isi
   `FTM_FIRMWARE_SIGNING_PUBLIC_KEY` dengan isi `public.key` (boleh satu baris dengan `\n`), dan
   `FTM_FIRMWARE_IMAGE_DIR` dengan folder di luar repositori. `FTM_FIRMWARE_IMAGE_MAX_BYTES`
   bawaannya 1 MiB. Kunci **privat** tidak pernah ditaruh di server.
3. **Kunci publik PRODUKSI wajib sudah diisi di server SEBELUM paket untuk pemasangan lapangan
   dibuat.** Hanya paket yang dibuat setelah kunci publik diisi yang membawa `public.key`. Alat yang
   dipasang dengan paket tanpa `public.key` tidak bisa menerima pembaruan program lewat internet
   sampai teknisi datang lagi dan memasang ulang lewat kabel USB. Setelan jarak jauh tetap jalan bila
   firmware-nya 2.1.0 atau lebih baru. Jangan begitu saja mengganti pasangan kunci setelah alat terpasang: alat hanya menerima program yang ditandatangani kunci privat pasangan `public.key`-nya ([ganti kunci terencana](firmware-v2-signing.md#pemegang-kunci)).

## Saklar kompilasi

| Saklar                           | Bawaan    | Arti                                                                                                                      |
| -------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------- |
| `SOLARTANK_FIRMWARE_RELEASE`     | `"2.3.0"` | versi program yang dilaporkan dan dicap                                                                                   |
| `SOLARTANK_UPDATE_IMAGE`         | 0         | 1 = image pembaruan: identitas WAJIB kosong (kompilasi ditolak bila terisi)                                               |
| `SOLARTANK_UPDATE_TARGET_DEVICE` | `""`      | kode alat tujuan untuk cap target image pembaruan (diisi skrip)                                                           |
| `SOLARTANK_CHECKIN_INTERVAL_MS`  | 3600000   | jarak check-in rutin                                                                                                      |
| `SOLARTANK_REMOTE_OTA_ENABLED`   | 1         | 0 = tolak semua pembaruan lewat internet                                                                                  |
| `SOLARTANK_LOCAL_OTA_ENABLED`    | 1         | 0 = tidak ada OTA lokal (ArduinoOTA) walau ada `public.key`; paket dashboard memakai 0                                    |
| `SOLARTANK_UPDATE_CHUNK_BYTES`   | 4096      | ukuran potongan unduhan (1024–16384); bersama 1 KB untuk kepala jawaban harus muat di `SOLARTANK_TLS_FULL_RECEIVE_BUFFER` |

Pemeliharaan jarak jauh butuh `SOLARTANK_HTTP_STEP_TIMEOUT_MS` minimal 2500 (bawaan 5000): kompilasi
ditolak bila lebih kecil, supaya potongan terakhir tetap punya waktu baca dan waktu pemeriksaan.

## Ruang di flash

Tata letak flash bawaan nodemcuv2 adalah **4M2M**: 2 MiB untuk program dan 2 MiB untuk LittleFS.

- Program dengan `public.key` berukuran 534.144 B, atau 534.404 B sesudah ditandatangani.
- Ruang kosong untuk program baru (rumus `ESP.getFreeSketchSpace()` di core 3.1.2) sekitar
  1.560.576 B.
- Jadi program sebesar ini **muat** (dicetak `pnpm firmware:compile`).
- Memori bebas selama unduhan dijelaskan di [Memori untuk pembaruan](#memori-untuk-pembaruan).

## Pemulihan lewat kabel USB

OTA standar ESP8266 tidak bisa kembali sendiri ke program lama. Bila program baru menyala tetapi
tidak pernah check-in, status pembaruan di server tetap **sedang berjalan**, tidak pernah
berhasil. Penyebabnya misalnya program rusak atau kunci salah. Pemulihannya:

1. Admin membatalkan pembaruan di halaman admin (supaya tidak ditawarkan lagi).
2. Admin menyiapkan **paket ganti firmware** baru untuk alat itu. Kunci barunya berlaku setelah
   kiriman pertama (aturan di [Ganti firmware perangkat yang sudah aktif](firmware-v2-packages.md#ganti-firmware-perangkat-yang-sudah-aktif)).
   Dengan begitu, paket tetap bisa dipakai walau program yang rusak membawa kunci yang lain.
   Teknisi datang membawa laptop dengan paket itu.
3. Upload lewat kabel USB seperti pemasangan pertama.

   LittleFS **tidak** terhapus oleh upload sketsa biasa: setelan tersimpan, `config_id`, dan
   catatan pembaruan tetap ada. Identitas dari paket baru menimpa identitas tersimpan (aturan di
   [Identitas alat yang bertahan setelah pembaruan](#identitas-alat-yang-bertahan-setelah-pembaruan)).
   Ketik `RESET-CONFIG` di Serial Monitor bila ingin mengembalikan setelan ke nilai kompilasi.

4. Pastikan `Kirim OK` dan `Check-in OK` muncul di Serial Monitor.

Aturan alat sengaja hati-hati:

- tidak mulai mengunduh bila memori atau flash kurang, atau bila kiriman terakhir gagal;
- tidak memasang program tanpa SHA-256, cap target, dan tanda tangan yang cocok;
- membatalkan unduhan setelah 5 potongan gagal.

## Bila nanti alamat server atau Wi-Fi perlu diubah dari jauh

Belum dibuat, dan sengaja tidak dibuat di paket ini. Alamat atau Wi-Fi yang salah memutus alat
dari server, sehingga perbaikannya hanya bisa lewat kabel USB. Fitur seperti itu butuh desain
pemulihan berikut:

1. Setelan baru disimpan sebagai **calon**. Setelan lama tetap tersimpan terpisah.
2. Alat mencoba calon itu: tersambung ke Wi-Fi baru, jam disetel, lalu check-in sukses ke alamat
   baru dalam batas waktu (misalnya 10 menit).
3. Bila gagal, alat **otomatis kembali** ke setelan lama dan melaporkan penolakan lewat alamat lama.
4. Calon baru menjadi tetap hanya setelah check-in sukses di alamat baru. Server menandainya
   applied setelah laporan itu.
5. Alamat server baru hanya boleh dari daftar origin yang dikenal (misalnya ditandatangani seperti
   program), supaya check-in tidak bisa diarahkan ke server palsu.

## Bukti

Semua aturan di halaman ini dibuktikan dengan:

- tes di komputer (`pnpm firmware:test`);
- simulasi 24 jam (check-in, setelan, dan unduhan yang tidak melewatkan jadwal ukur);
- tes server dengan database lokal.

Pada 22 Desember 2026 satu alat sungguhan memakai semua langkahnya dengan server uji: check-in, setelan baru, unduhan, tanda tangan, pemasangan, dan penyalaan ulang dengan identitas tersimpan. Yang belum terbukti di alat:

- lama menulis satu potongan ke flash;
- memori bebas selama unduhan;
- perilaku saat listrik padam di tengah unduhan atau saat menulis berkas;
- pembaruan lewat sambungan yang lemah.

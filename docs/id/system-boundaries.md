# Batas Sistem

[English](../system-boundaries.md) | **Bahasa Indonesia**

> **Dicocokkan dengan kode di branch `dev` pada 22 Desember 2026.** Arah pengembangan ada di
> [catatan keputusan](decisions/README.md).

Dokumen ini menjelaskan apa yang masuk ke repositori ini, apa yang tidak, dan pernyataan apa tentang FTM yang boleh dibuat.

## Yang sudah ada

- halaman untuk masuk, lupa kata sandi, dan mengajukan akses; alamat utamanya membuka halaman masuk, atau dashboard bagi yang sudah masuk;
- dashboard operasional, peta, filter lokasi, dan halaman detail tangki;
- data contoh yang aman untuk umum, khusus untuk pengembangan;
- API untuk membaca data dan untuk menerimanya;
- perapian kiriman perangkat;
- simulator di terminal;
- penyimpanan di memori untuk pengembangan;
- snapshot terbaru dan ringkasan 5 menit di MySQL;
- registry di MySQL: lokasi, tangki, perangkat, dan hash setiap kunci perangkat;
- templat registry pilot yang aman untuk umum;
- skrip yang memeriksa dan menerapkan registry pilot lokal;
- skrip uji yang mengirim satu bacaan dengan format perangkat sungguhan;
- kunci untuk setiap perangkat di data contoh;
- akun di database: masuk, sesi, kode sekali pakai admin, reset kata sandi, konfirmasi email, penghubungan Telegram, log audit, dan batas jumlah permintaan;
- pengajuan perangkat baru dari pengguna;
- peninjauan pengajuan itu oleh admin di situs web;
- kunci perangkat dan paket firmware berupa berkas ZIP setelah disetujui;
- aktivasi pada kiriman pertama dengan kunci yang benar;
- pembersihan satu pengajuan atau perangkat uji oleh admin, tanpa menghapus akun;
- ekspor CSV, penghapusan bacaan, backup MySQL, Telegram, dan helpdesk;
- tes unit, tes karakterisasi, dan tes integrasi dengan MySQL;
- di `dev`, belum ada di rilis 0.4.0: firmware v2, paket firmware baru untuk perangkat aktif, serta setelan dan pembaruan program lewat internet;
- dokumentasi dalam bahasa Inggris dan Indonesia.

## Yang belum ada

- semua yang dibutuhkan produksi penuh, misalnya pemulihan yang sudah dilatih dan prosedur pemulihan tertulis;
- peran yang lebih rinci dari `admin` dan `user`;
- firmware yang sudah terbukti lama di alat sungguhan, dan cara memasangnya dengan satu klik. Firmware v2 sudah memeriksa sertifikat server dan tanda tangan pembaruan, tetapi pemasangnya masih harus meng-compile di Arduino IDE;
- data sungguhan di Git;
- alarm saat tangki kritis atau perangkat offline;
- persetujuan atau penolakan perangkat lewat Telegram;
- perangkat keras dengan kalibrasi final;
- sambungan ke RTU, Modbus, atau OPNIMUS (sistem industri dan pemantauan lain);
- rincian tempat produksi yang final;
- aplikasi ponsel.

## Yang tidak boleh ada di repositori publik

- catatan kerja privat dan hal yang belum dipublikasikan;
- kredensial;
- kunci API asli;
- kata sandi;
- alamat IP internal;
- nama domain internal yang tidak ditujukan untuk umum;
- pengaturan jaringan privat;
- kiriman perangkat sungguhan yang sensitif;
- berkas registry lokal berisi koordinat atau hash asli;
- berkas backup;
- informasi sensitif tentang lokasi.

## Yang boleh dikatakan tentang FTM

Pernyataan ini aman:

```text
FTM adalah pilot operasional internal yang aktif dengan perangkat, akun, dan
database MySQL sungguhan, dalam cakupan kecil.
```

Pernyataan ini belum boleh:

```text
Sistem sudah siap untuk produksi.
Sistem sudah dipakai secara nasional.
Semua perangkat selalu online.
Sensor sudah aman untuk tangki sungguhan.
Data sungguhannya sudah final dan divalidasi di lapangan.
FTM sudah disetujui resmi sebagai sistem produksi sebuah perusahaan.
```

## Nama dan data organisasi

Dokumen publik memakai kata umum seperti:

- lokasi operasional;
- site;
- STO;
- perangkat;
- tangki;
- dashboard pemantauan.

Jangan menambahkan rincian tentang organisasi, jaringannya, atau data internal yang belum disetujui. Ada satu pengecualian, yang disetujui pemilik pada Desember 2026: README menyebut tempat pilot berlangsung dan bersama tim lapangan mana.

## Batas penyimpanan di memori

Penyimpanan di memori hanya untuk pengembangan. Artinya:

- datanya hilang saat server dinyalakan ulang;
- tidak cocok untuk audit;
- tidak cocok untuk lebih dari satu server;
- tidak cocok untuk produksi.

Penyimpanan final harus berupa database.

## Batas MySQL saat ini

Pilot sudah memakai MySQL, tetapi database yang aktif belum berarti seluruh sistem siap untuk produksi.

Yang sudah ada:

- migrasi untuk tabel monitoring dan akun;
- data contoh;
- snapshot terbaru dan riwayat 5 menit;
- kueri untuk dashboard, detail, dan ekspor CSV;
- registry lokasi, tangki, perangkat, dan hash kunci;
- skrip yang menerapkan registry pilot dari berkas lokal yang tidak di-commit;
- tabel untuk akun, sesi, kode sekali pakai, log audit, dan batas permintaan;
- tabel untuk pengajuan perangkat, paket firmware, profil perangkat keras, templat firmware, peristiwa perangkat, dan kiriman yang diterima;
- tabel untuk pemeliharaan jarak jauh (di `dev`);
- tabel untuk helpdesk (sesi dan pesan).

Yang belum final:

- penggantian kunci perangkat kapan saja dari halaman admin. Kunci baru hanya datang bersama paket firmware baru;
- backup terenkripsi dan pemulihan yang sudah dilatih;
- peran yang lebih rinci;
- prosedur tertulis yang memisahkan data contoh dan data sungguhan dalam pekerjaan sehari-hari;
- pemantauan server, dan alarm.

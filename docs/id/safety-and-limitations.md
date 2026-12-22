# Batasan dan Keselamatan

[English](../safety-and-limitations.md) | **Bahasa Indonesia**

> **Status:** daftar kemampuan dicocokkan dengan kode di branch `dev` pada 22 Desember 2026. Keadaan
> pilot terkini ada di [current-operational-truth.md](current-operational-truth.md).

Dokumen ini menjelaskan apa yang belum bisa dilakukan FTM dan aturan keselamatan yang harus diperhatikan.

## Keadaan keamanan

Repositori ini menopang pilot operasional internal yang sudah menerima data dari
perangkat sungguhan. Itu tidak sama dengan sudah dikeraskan untuk produksi.

FTM belum boleh dianggap:

- siap untuk produksi penuh;
- aman untuk menambah perangkat tanpa peninjauan keamanan dan keselamatan;
- sumber nilai sensor yang terkalibrasi untuk setiap tangki;
- satu-satunya dasar keputusan operasional;
- disetujui resmi untuk dipakai secara nasional.

## Batas perangkat lunak

Yang sudah ada:

- data contoh dan simulator, khusus untuk pengembangan;
- alamat penerima data perangkat (`/api/ingest`), secara lokal maupun di server;
- pemeriksaan hash kunci setiap perangkat;
- penyimpanan di memori untuk pengembangan;
- snapshot terbaru dan ringkasan riwayat di MySQL;
- daftar lokasi, tangki, dan perangkat di MySQL (registry), yang dipakai pilot;
- akun pengguna dan admin di MySQL;
- sesi, kode sekali pakai admin, konfirmasi email, reset kata sandi, dan catatan keamanan akun;
- batas jumlah permintaan untuk halaman akun dan penerimaan data perangkat, bila penyimpanannya MySQL;
- pengajuan perangkat, peninjauan admin, pembuatan kunci perangkat, dan paket firmware berupa berkas ZIP;
- aktivasi pada kiriman pertama dengan kunci yang benar, supaya perangkat baru tidak aktif sebelum itu;
- pembersihan perangkat dan data uji oleh admin, tanpa menghapus akun atau templat firmware;
- pemeriksaan registry pilot dari berkas lokal yang tidak di-commit;
- skrip uji yang mengirim satu bacaan dengan format perangkat sungguhan;
- tes untuk rumus dan aturan;
- di branch `dev`, belum ada di rilis 0.4.0: pengaturan dan pembaruan program bertanda tangan untuk satu perangkat lewat internet. Pada 22 Desember 2026 pengaturan baru dan satu pembaruan program berhasil di satu alat sungguhan dengan server uji. Satu alat belum cukup sebagai bukti untuk lapangan.

Yang belum ada:

- backup terenkripsi, dan pemulihan yang diuji rutin;
- peran selain `admin` dan `user`, dan akses yang dibatasi ke lokasi tertentu;
- pemantauan server itu sendiri;
- alarm saat tangki kritis atau perangkat offline;
- kalibrasi dan persetujuan keselamatan perangkat fisik untuk setiap lokasi;
- halaman admin yang lengkap untuk mengelola registry, profil perangkat keras, dan templat firmware;
- keputusan akhir tentang tempat produksi berjalan, dan perlindungan di sekeliling lingkungan akhir itu;
- persetujuan atau penolakan perangkat lewat Telegram. Bot hanya menerima perintah akun `/start`, `/help`, `/status`, dan `/dashboard`, perintah helpdesk `/reply` dan `/close`, serta `/topicid` untuk menyiapkan grup. Selain itu bot mengirim pemberitahuan ke admin;
- dashboard utama yang memperbarui dirinya sendiri: muat ulang halamannya untuk melihat angka terbaru;
- grafik 24 jam yang terukur di halaman **Analisis Teknis**: batang di bawah **Pergerakan stok 24 jam** dihitung hanya dari bacaan terbaru. Grafik di halaman satu tangki memang memakai bacaan yang tersimpan.

## Batas data

Semua isi repositori ini harus aman untuk umum.

Jangan masukkan:

- bacaan sungguhan dari lapangan;
- koordinat sensitif;
- nama domain internal;
- alamat IP internal;
- kredensial;
- tangkapan layar dashboard internal;
- pengaturan jaringan;
- kunci API produksi.

Data sungguhan milik pilot hanya boleh dipakai lewat:

- pengaturan lingkungan di komputer sendiri atau di server;
- database yang memang ditujukan untuk itu;
- `config/pilot-registry.local.json`, yang diabaikan Git.

Berkas contoh `config/pilot-registry.example.json` bukan data final
lapangan.

## Batas perangkat fisik

Pemasangan perangkat di dekat bahan bakar harus mengikuti prosedur resmi.

Jangan:

- memasang sensor sendiri tanpa izin;
- membuka atau mengebor tangki;
- membiarkan rangkaian terbuka di dekat bahan bakar;
- menguji perangkat di area berbahaya tanpa pendamping;
- mengklaim sensor aman sebelum diperiksa.

Pengujian awal sebaiknya memakai:

- simulator perangkat lunak;
- wadah berisi air;
- tempat yang aman;
- perangkat tegangan rendah;
- pendamping yang memahami prosedurnya.

## Batas rumus

Rumus silinder tidur sudah ada, tetapi hasil nyata tetap perlu kalibrasi.

Yang harus diperiksa:

- diameter tangki;
- panjang tangki;
- kapasitas sebenarnya;
- posisi sensor;
- titik buta sensor (jarak pendek yang tidak bisa diukur sensor);
- bentuk tangki yang tidak ideal;
- seberapa besar kesalahan yang bisa diterima;
- pengaruh permukaan solar yang bergerak.

## Batas untuk keputusan

Dashboard membantu membaca keadaan. Dashboard tidak menggantikan:

- pemeriksaan di lokasi;
- prosedur operasional standar (SOP);
- keputusan teknisi;
- prosedur keselamatan;
- konfirmasi penanggung jawab operasional.

## Sebelum FTM dianggap siap untuk produksi penuh

Daftar minimumnya:

- model data disetujui;
- format data perangkat disepakati (sudah: kontrak perangkat v1 dibekukan);
- peninjauan keamanan;
- database dan backup-nya;
- HTTPS;
- perlindungan di sekeliling lingkungan akhir;
- batas permintaan di proxy atau jaringan (batas di dalam aplikasi sudah ada);
- peran pengguna;
- log audit;
- penggantian kunci perangkat secara berkala;
- dokumen operasional;
- uji perangkat di tempat yang aman;
- pemeriksaan seberapa akurat volumenya.

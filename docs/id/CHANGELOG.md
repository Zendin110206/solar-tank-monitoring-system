# Changelog

[English](../../CHANGELOG.md) | **Bahasa Indonesia**

Semua perubahan penting pada FTM dicatat di sini.

Format mengikuti [Keep a Changelog](https://keepachangelog.com/id-ID/1.1.0/) dan
penomoran versi mengikuti [Semantic Versioning](https://semver.org/lang/id/).
Bagian **Belum dirilis** berisi perubahan yang sudah ada di `dev` tetapi belum
dirilis ke `main`.

## [Belum dirilis]

### Diubah

- Alat pengembangan Vite, yang dipakai Vitest untuk menjalankan tes, dinaikkan dari 8.4.4 ke 8.4.6. Aplikasi yang dipakai orang tidak terpengaruh.

## [0.5.2] - 2026-12-24

Admin bisa membetulkan jarak sensor alat yang sudah aktif, dan sensor yang rusak tidak lagi tampil sebagai tangki penuh.
Tanpa migrasi dan tanpa setelan baru; perbarui backend sebelum aplikasi web.

### Ditambahkan

- Admin bisa membetulkan jarak sensor ke garis penuh milik alat yang sudah aktif. Kartu **Firmware alat** punya kolom
  untuk itu: isi jarak yang diukur di lokasi, lalu siapkan paketnya. Alat mengurangkan jarak ini sendiri, jadi FTM tetap
  memakai angka lama sampai kiriman pertama program barunya tersimpan, lalu menggantinya bersama kunci alat. Bacaan yang
  sudah tersimpan tetap seperti semula. Angka yang tidak mungkin benar ditolak dengan pesan yang sama seperti di formulir
  pengajuan, juga bila itu angka yang sebelumnya tersimpan. Sampai sekarang jarak yang salah hanya bisa dibetulkan dengan
  mendaftarkan alatnya ulang. Tanpa migrasi; perbarui backend sebelum aplikasi web.

- Halaman **Audit Keamanan** menampilkan jarak sensor yang baru di bawah **Setelan tangki**: siapa yang menyiapkan
  angkanya, kapan FTM mulai memakainya, serta angka lama dan angka barunya.

### Diubah

- Catatan di dalam paket firmware v2 (`README_LANGKAH_UPLOAD.md`) menyebut jarak sensor paket itu, supaya teknisi bisa
  mencocokkannya dengan keadaan di lokasi sebelum upload.

### Diperbaiki

- Tangki yang sensornya melaporkan ruang kosong 0 cm atau kurang tidak lagi tampil penuh 100%. Semua halaman menandainya
  **Bacaan tidak wajar**, tidak menampilkan persen, liter, maupun jam, dan meminta sensornya diperiksa di lokasi. Tangkinya
  dihitung sebagai yang perlu ditindak: letaknya tepat setelah tangki yang kritis, dan dashboard utama menghitungnya di
  kotak sendiri selama ada. Tangki yang sungguh penuh tampil sama seperti sebelumnya. Firmware juga mengirim 0 cm untuknya,
  tetapi disertai ukuran asli sensornya, dan FTM kini membandingkannya dengan garis tangki penuh
  ([aturannya](domain-model.md#bacaan-tidak-wajar)). `GET /api/dashboard/overview` dan `GET /api/tanks/[tankId]` punya isian
  baru untuk tanda ini. `/api/ingest`, database, grafik, dan berkas CSV tidak berubah.

## [0.5.1] - 2026-12-23

Satu tempat yang jelas untuk firmware sebuah alat, dan paket yang selalu berisi versi terbaru. Tanpa migrasi dan tanpa
setelan baru; perbarui backend sebelum aplikasi web.

### Diubah

- Halaman pengajuan perangkat kini punya satu tempat untuk firmware alat yang aktif. Kartu baru **Firmware alat**
  menunjukkan yang terpasang dan punya satu tombol: **Siapkan paket firmware v2**, lalu **Unduh paket**. Sebelumnya
  paket yang sudah terpasang ada di atas, sedangkan jalan ke paket baru jauh di bawahnya.

- Paket selalu berisi firmware terbaru yang cocok untuk alatnya: untuk alat baru, untuk alat aktif, dan saat paket
  dibuat ulang. Tidak ada yang perlu memilih versi, dan v1 tidak ditawarkan lagi. Alat yang memakai v1 tidak
  terpengaruh.

### Diperbaiki

- Paket yang dibuat sebelum FTM pindah server tidak bisa dibuka server yang baru, karena setiap server punya kuncinya
  sendiri. Halamannya kini mengatakan itu dan menyebutkan langkah berikutnya. Sebelumnya yang tampil hanya "Paket
  firmware belum bisa dibuka.", seolah-olah mencoba lagi akan menolong.

## [0.5.0] - 2026-12-23

Rilis untuk alat pertama dengan firmware v2. FTM kini berjalan sebagai dua program, aplikasi web dan backend. Database 0.4.0
butuh migrasi 010, 011, dan 012 sebelum backend baru dinyalakan, dan backend harus diperbarui sebelum aplikasi web
([langkahnya](deployment.md#menyiapkan-database)). Firmware 2.3.0 lulus semua tes di komputer, tetapi belum pernah berjalan di
alat sungguhan.

### Ditambahkan

- `pnpm docs:check`, bagian dari `pnpm check` dan karenanya juga dari pemeriksaan di GitHub. Perintah ini gagal bila
  sebuah tautan di dokumen tidak ada tujuannya, bila sebuah halaman tidak punya pasangan dalam bahasa lain, atau bila
  judul, tabel, daftar, perintah, atau angka di halaman Inggris dan Indonesia berbeda.

- Alamat yang tidak ada, atau tautan ke tangki maupun pengajuan perangkat yang sudah dihapus, kini membuka halaman
  berbahasa Indonesia dengan tombol kembali ke dashboard. Sebelumnya orang melihat tulisan Inggris "This page could not
  be found." tanpa jalan kembali.

- `/api/ready` memberi tahu bila ada migrasi yang terlupa dan menyebutkan perintahnya (pemeriksaan `mysql-migrations`).
  Tanpa migrasi 010 atau 011 halamannya terbuka dan bacaan tetap masuk, jadi kesalahannya bisa tersembunyi sampai ada
  yang menyetujui alat.

- Setiap orang bisa punya foto profil. Di halaman **Profil** kamu memilih berkasnya, lalu menggeser, memperbesar, dan
  memutarnya sampai pas di lingkaran; bisa juga dengan dua jari atau dengan papan ketik. Fotonya tampil di header dan
  di manajemen pengguna, dan hanya bisa dilihat pemiliknya dan admin. Sebelum dikirim, browser memotongnya menjadi
  persegi kecil, jadi data tersembunyi di berkasnya, misalnya tempat pemotretan, tetap di perangkatmu. Fotonya butuh
  migrasi baru `012_add_user_photos_mysql.sql` (satu tabel baru). Tanpa itu semua yang lain tetap berjalan, dan yang
  tampil inisial nama.

- Setiap penghapusan meninggalkan catatan di log audit: mengosongkan riwayat satu atau semua tangki, menghapus tangki, dan
  menghapus pengajuan perangkat. Catatannya menyebutkan siapa yang melakukannya, kapan, lokasi dan perangkat yang mana,
  berapa baris riwayat, dan rentang waktunya, tetapi tidak memuat isi bacaannya. Catatan itu ditulis bersama
  penghapusannya, jadi tidak ada yang hilang tanpa catatan.

- Admin bisa mengunduh paket terbaru sebuah pengajuan tanpa tautan di email
  (`POST /api/device-packages/admin-download`). Tautannya tetap berlaku, dan unduhannya dicatat beserta nama adminnya.

- Grafik tangki bisa menampilkan seluruh riwayatnya. Tombol baru **Semua** menggambar satu rata-rata per tanggal sejak
  bacaan pertama, jadi isi ulang dan gangguan panjang selama setahun terlihat sekali pandang. Datanya baru dimuat saat
  tombolnya ditekan: bacaan 13 bulan butuh sekitar setengah detik dan 31 KB dalam pengujian. Berkas CSV-nya berisi satu
  baris per tanggal. Alamat barunya `GET /api/tanks/[tankId]/readings/daily`.

- README kini tersedia lengkap dalam bahasa Inggris (`README.md`) dan Indonesia (`README.id.md`), dengan isi yang sama.
  Isinya dicocokkan ulang dengan kode dan dicoba dari awal: cara menjalankan secara lokal dengan perintah yang sama di
  semua sistem operasi, cara mencoba FTM tanpa perangkat, dan keadaan pilot per 22 Desember 2026. Logo yang sebelumnya
  tidak tampil sudah diperbaiki. Dua halaman baru, juga dalam dua bahasa: menyambungkan perangkat
  (`docs/connect-a-device.md`) serta perintah dan folder (`docs/commands.md`, tempat tabel panjang README lama).

- Halaman admin pengajuan perangkat punya kartu **Pemeliharaan jarak jauh** untuk perangkat aktif: versi program dan
  setelan yang dilaporkan alat, setelan yang diminta beserta statusnya, formulir tiga setelan, unggah program
  bertanda tangan untuk alat itu, status pembaruan dengan alasan gagal, dan pembatalan. Unggahan memakai satu rute
  admin dengan batas ukurannya sendiri; rute lain lewat web tetap 64 KB. Paket firmware v2 dari dashboard kini
  mematikan OTA lokal dan membawa `public.key` bila server punya kunci publik tanda tangan. Skrip baru
  `pnpm db:migrate:remote-maintenance`, juga dijalankan `pnpm db:setup:mysql`. Paket v1 tidak berubah. Belum diuji
  di alat fisik.

- Firmware v2 versi program 2.1.0 bisa dirawat dari jauh. Alat check-in ke server tiap 60 menit (24 check-in per
  hari; bersama 720 kiriman bacaan tetap 82,8% lebih sedikit dari v1), menerima tiga setelan (interval ukur, interval
  tanda hidup, ambang perubahan dalam persen kapasitas) yang baru dipakai setelah tersimpan di LittleFS, dan pembaruan
  program bertanda tangan untuk alat itu saja. Program diunduh per potongan 8 KB di siklus yang tidak mengirim bacaan,
  jadi pengukuran tiap 20 detik tetap; program baru dipasang hanya bila SHA-256, cap target alat, dan tanda tangannya
  cocok. Alamat server dan Wi-Fi tidak bisa diubah dari jauh. Saklar baru `SOLARTANK_LOCAL_OTA_ENABLED` mematikan OTA
  lokal tanpa mematikan pembaruan lewat internet. Isi kiriman ke `/api/ingest` dan firmware v1 tidak berubah. Belum
  diuji di alat fisik.

- Server pemeliharaan perangkat jarak jauh untuk firmware v2 (migrasi `011_add_device_remote_maintenance_mysql.sql`,
  aditif: empat tabel baru). Endpoint perangkat baru `/api/device-maintenance/check-in` (perangkat melapor versi
  program dan setelan yang sedang berjalan, lalu menerima perintah) dan `/api/device-maintenance/firmware` (potongan
  program pembaruan, hanya untuk perangkat pemiliknya). Admin bisa menyimpan tiga setelan untuk satu perangkat
  (interval ukur, interval tanda hidup, ambang perubahan); setelan baru dianggap terpasang, dan interval status
  online ikut berubah, HANYA setelah perangkat melapor memakainya. Program pembaruan harus ditandatangani pengembang,
  memuat cap target perangkat itu, dan diperiksa server dengan kunci publik sebelum disimpan terenkripsi; pembaruan
  baru dianggap berhasil setelah perangkat melapor versi barunya, dengan batas 3 percobaan. `/api/ingest` tidak
  berubah. Belum diuji di alat fisik.

- Admin bisa memindahkan perangkat yang sudah aktif ke firmware lain (misalnya v1 ke v2) dari halaman pengajuan
  perangkat, tanpa mendaftarkannya ulang: ID perangkat, STO, tangki, dan riwayat bacaan tetap. Paket ganti firmware
  membawa kunci perangkat baru; kunci lama tetap berlaku sampai alat mengirim pertama kali dengan kunci baru, lalu
  ditolak. Pada kiriman itu juga interval lapor perangkat berganti ke interval firmware baru (v2: 120 detik), jadi
  perangkat v2 yang lapor tiap 2 menit tampil online. Halaman admin menampilkan firmware yang terpasang dan paket
  ganti firmware yang menunggu. Hanya admin yang bisa menyiapkan paket ini. Belum diuji di alat fisik.

- Firmware v2 masuk katalog template firmware (migrasi `010_add_firmware_v2_catalog_mysql.sql`, aditif: kolom
  interval lapor di template, baris firmware v2, dan kolom tujuan paket). Admin bisa memilih firmware v2 saat
  menyetujui perangkat baru; pilihan bawaan tetap v1 dan formulir pengajuan pengguna tidak berubah. Paket v2 berisi
  semua berkas sketsa v2 dalam satu folder yang langsung bisa dikompilasi Arduino IDE, konfigurasi perangkat yang
  sama dengan v1, tempat Wi-Fi yang diisi teknisi, dan sandi OTA acak per paket; paket dibuat tanpa kunci OTA, jadi
  pembaruan tetap lewat kabel USB. Perangkat baru v2 disimpan dengan interval lapor 120 detik. Paket v1 tetap sama
  persis. Belum diuji di alat fisik.

- Templat firmware v2 "hemat kirim" di samping v1 (`firmware/templates/solartank-esp8266-ultrasonic-v2/`). Alat tetap
  mengukur tiap 20 detik, tetapi hanya mengirim saat menyala, saat volume berubah, 5 menit setelah perubahan, dan
  tanda hidup tiap 2 menit (simulasi kondisi stabil: 720 kiriman per hari, 83% lebih sedikit dari v1). Pengukuran
  valid butuh minimal 3 dari 5 pantulan, pengaturan bisa disimpan di LittleFS, dan OTA wajib bersandi. Isi kiriman sama
  persis dengan v1, jadi server tidak berubah. Pembuat paket firmware masih v1, dan v2 belum diuji di alat fisik.
  Perintah baru: `pnpm firmware:test` (tes dan simulasi di komputer, juga dijalankan CI) dan `pnpm firmware:compile`
  (kompilasi ESP8266 lokal). Penjelasan di [docs/id/firmware-v2.md](firmware-v2.md).

### Diubah

- Halaman dashboard lebih ringan. Membuka dashboard utama mengirim 20 permintaan, bukan sekitar 50, dan memuat 170 KB
  skrip, bukan 473 KB, karena sebuah halaman baru disiapkan saat tautannya ditunjuk, disentuh, atau dicapai dengan
  papan ketik. Daftar pengajuan perangkat 132 KB lebih kecil. Gambar 3D tangki dimuat setelah halamannya bisa dipakai,
  dan hanya digambar ulang saat berubah; sebelumnya digambar 60 kali per detik sepanjang hari. Logo dan bendera
  disimpan browser selama seminggu. Halaman analisis dan halaman ringkas tangki memuat data baru setiap menit, bukan
  setiap 20 detik; halaman teknis tangki tetap 20 detik.

- Halaman **Profil**, **Keamanan Akun**, **Kontak**, **Manajemen Pengguna**, dan **Pengajuan Perangkat** dibangun ulang
  dengan gaya halaman lain dan kata-kata yang mudah. Orang yang meminta akses ada di bagian atas manajemen pengguna.
  Aksi untuk sebuah akun ada di menu kecil dengan nama lengkapnya, bukan lagi deretan ikon kecil, dan hasilnya tampil
  di tempat yang terlihat dari baris mana pun. Formulir pengajuan punya tiga langkah bernomor, menggambar tangki dengan
  angka yang diketik, dan menampilkan kapasitas, pemakaian solar, serta sisa jamnya sebelum dikirim. Kartu yang
  berdampingan kini berakhir di garis yang sama di semua halaman.

- Halaman teknis tangki dimulai dari peringatannya, lalu hitungan dari sensor sampai sisa jam dalam lima langkah.

- Halaman **Audit Keamanan** menampilkan nama dan kalimat biasa, bukan lagi nama teknis, nomor internal, dan data mentah.
  Catatannya bisa ditampilkan per kelompok: penghapusan data, akun, dan masuk. Dulu 100 catatan terbaru kebanyakan berisi
  kegiatan masuk, jadi catatan yang jarang tetapi penting cepat tidak terlihat.

- Halaman tinjau pengajuan dibuat ulang. Daftarnya mengelompokkan pengajuan menurut siapa yang harus bertindak: perlu
  ditinjau, menunggu dipasang, aktif, dan selesai. Setiap pengajuan punya halamannya sendiri dengan empat langkah
  (diajukan, disetujui, paket diunduh, alat mengirim), datanya, dan tindakan yang cocok dengan keadaannya. Tombol unduhnya
  tetap ada setelah persetujuan. Tindakan yang jarang atau berbahaya ada di menu kecil, dan menghapus alat aktif beserta
  riwayatnya meminta kode alat. Tautan di pesan Telegram membuka pengajuan yang tepat; dulu yang terbuka seluruh daftar.

- Admin tidak lagi mengetik versi dan nilai SHA-256 sebuah pembaruan program. Halamannya membaca keduanya dari berkas, dan
  menolak berkas untuk alat lain atau untuk kabel USB sebelum dikirim. Server dan alat tetap memeriksa semuanya lagi
  seperti sebelumnya.

- Email berisi paket perangkat menyebutkan yang benar untuk firmware yang dipilih: versinya, jumlah berkas, dan folder di
  dalam ZIP. Dulu email itu selalu menyebut lima berkas v1. Paket ganti firmware punya teksnya sendiri, karena alat itu
  sudah lama disetujui.

- Jendela bantuan berbahasa Indonesia dan memakai warna FTM. Isinya tiga awal kalimat untuk pertanyaan yang paling
  sering, Enter untuk mengirim, pesan yang dikelompokkan per hari, dan angka di tombol bulat saat admin sudah membalas.
  Titik di samping namanya hanya hijau selama server menjawab. Jendela yang terbuka menanyakan pesan baru setiap 5
  detik; yang tertutup hanya sekali semenit, dan hanya selama jawabannya masih ditunggu. Dulu jendela yang pernah dibuka
  sekali terus bertanya setiap 5 detik sampai halamannya ditutup.

- Alamat utama `/` langsung membuka halaman masuk, dan dashboard bagi yang sudah masuk. Halaman depan lama beserta
  gambar dan teksnya hilang. Logo perusahaan di halaman akun kini menuju halaman masuk, jadi tidak ada tautan yang
  berputar.

- Saat server tidak menjawab, halaman yang sudah terbuka tetap menampilkan angka terakhirnya dan menyebutkan sejak pukul
  berapa angka itu lama. Dulu satu penyegaran yang gagal mengganti seluruh dashboard dengan halaman galat, dan
  tidak pernah kembali. Halaman galat kini memakai kata yang sederhana dan mencoba lagi sendiri setiap 30 detik, jadi
  layar yang dibiarkan terbuka pulih dengan sendirinya. Tab yang lama tidak dilihat langsung diperbarui saat dibuka lagi.

- Semua grafik kini digambar dari bacaan yang tersimpan. Halaman **Analisis Teknis** dulu menampilkan batang
  "Pergerakan stok 24 jam" yang dihitung dari satu bacaan saja; sekarang halaman itu menampilkan riwayat nyata tangki
  yang dipilih. Rentang 24 jam, 7 hari, dan 30 hari berakhir sekarang, bukan di bacaan terbaru, dan waktu tanpa data
  diberi garis miring, jadi alat yang diam tidak lagi terlihat seperti alat yang bekerja. Unduhan CSV memakai rentang yang
  sama. Kolom `trendBars` yang berisi nilai karangan hilang dari `GET /api/dashboard/overview`.

- Kedua halaman tangki dibuat ulang. Keduanya dimulai dengan isi tangki dalam persen, gambar tangkinya selalu muat di
  bingkainya, dan grafiknya selebar halaman. Halaman untuk admin menampilkan ukuran tangki, alatnya, dan cara setiap angka
  didapat. Halaman itu memberi peringatan bila jarak sensor ke garis penuh yang tersimpan tidak mungkin benar, juga untuk
  alat yang sudah terpasang. Peta di halaman itu dulu hanya hiasan dengan jalan karangan; gantinya tautan ke peta
  sungguhan. Di HP, gambar tangki tidak lagi menahan geseran halaman.

- Halaman tangki memuat data jauh lebih sedikit: setiap penyegaran meminta sekitar 35 KB riwayat. Dulu sekitar 1.100 KB
  dengan bacaan 8 hari dan 4.100 KB dengan riwayat panjang, setiap 20 detik.

- Dashboard utama disusun ulang supaya yang penting terlihat lebih dulu. Setiap kartu menampilkan persen isi tangki,
  dengan gambar tangki yang terisi setinggi itu, dan tangki yang solarnya sedikit ada di paling atas. Kotak jumlah STO
  sekaligus menjadi saringannya. **Terlambat** sekarang menjadi status sendiri di kartu, peta, saringan, dan jumlahnya;
  sebelumnya alat yang terlambat tampil sebagai Offline. Halaman ini memuat data baru dengan sendirinya setiap satu menit
  selama tabnya terlihat. Tangki yang belum punya bacaan mengatakannya, bukan menampilkan 0 liter. Peta langsung memuat
  semua STO. Aksi yang menghapus data pindah dari setiap kartu ke sebuah menu kecil.

- Alat paling cepat dianggap terlambat setelah 2 menit dan offline setelah 5 menit, di semua halaman. Sebelumnya alat yang
  mengirim tiap 20 detik sudah offline setelah 80 detik, jadi satu atau dua kiriman yang tertunda terlihat seperti
  sambungan putus. Untuk firmware v2 tidak ada yang berubah (4 dan 8 menit).

- README dibaca ulang dari atas ke bawah dan dicocokkan dengan kode dan dengan keadaan 22 Desember 2026. Daftar dokumennya
  sudah selesai dan dikelompokkan menurut pembaca, dan tidak ada lagi halaman yang menulis bahwa terjemahannya masih
  berjalan. README kini juga menulis bahwa aplikasi web pilot berjalan di Vercel, dan bahwa penyambungan perangkat yang
  sudah terpasang ke server baru belum selesai. Halaman firmware v2 memuat satu batas lagi (alat hanya memakai satu
  alamat server) dan menjelaskan lebih tepat kapan sebuah alat tampil offline.

- Changelog ini kini tersedia lengkap dalam bahasa Inggris (`CHANGELOG.md`) dan Indonesia (`docs/id/CHANGELOG.md`), dengan
  setiap versi dan setiap catatan. Mulai sekarang setiap catatan baru ditulis dalam kedua bahasa.

- Keempat halaman rincian firmware v2 (paket, pemeliharaan jarak jauh, tanda tangan, tes) kini juga tersedia dalam bahasa
  Inggris. Tabel simulasinya diperbarui untuk versi 2.2.0, termasuk check-in dan pembaruan program, dan ukuran programnya
  dikumpulkan di satu tabel.

- Dokumen firmware v2 yang panjang dibagi menjadi enam halaman, dan dua yang pertama (halaman utama dan sambungan aman)
  kini tersedia dalam bahasa Inggris dan Indonesia. Isinya memuat tabel "apa yang sudah terbukti di alat sungguhan" per
  22 Desember 2026, perintah serial yang benar sejak versi 2.2.0 (Wi-Fi, ID, dan kunci tersimpan setelah `SAVE`), serta
  dua peringatan sebelum pembaruan jarak jauh: kebutuhan memorinya, dan identitas alat yang harus tersimpan.

- Dua panduan pilot Juli 2026 (target 5 STO dan panduan lapangannya) kini tersedia lengkap dalam bahasa Inggris dan
  Indonesia sebagai catatan riwayat. Keduanya memperingatkan bahwa beberapa langkah dan alamatnya sudah tidak berfungsi,
  dan menunjuk ke panduan yang berlaku sekarang.

- Catatan keputusan lama, catatan pengembangan, dan roadmap Juli 2026 kini tersedia lengkap dalam bahasa Inggris dan
  Indonesia. Ketiganya diberi tanda "catatan riwayat": isinya menggambarkan masa lalu dan tidak disesuaikan dengan
  keadaan sekarang.

- Semua catatan keputusan arsitektur (ADR) kini tersedia lengkap dalam bahasa Inggris (`docs/decisions/`) dan Indonesia
  (`docs/id/decisions/`). Keputusan, tanggal, dan alasannya tidak diubah. Catatan yang keadaannya sudah berubah mendapat
  pembaruan bertanggal 22 Desember 2026, misalnya tentang dua program, server pilot, dan beda "kontrak v2" dengan
  "firmware v2".

- Halaman kondisi operasional ditulis ulang dalam bahasa Inggris dan Indonesia dengan keadaan 22 Desember 2026: pilot berjalan
  di server yang dikelola sendiri sejak 19 Desember, rilis terbaru 0.4.0, dan setiap fakta punya tanggal. Snapshot Juli 2026
  tetap ada sebagai riwayat.

- Model data dan model perhitungan kini tersedia lengkap dalam bahasa Inggris dan Indonesia. Isinya memuat semua 26 tabel
  beserta migrasinya, apa persisnya yang dihapus setiap aksi admin, rumus perkiraan konsumsi, dan arti "Acuan sensor cm"
  yang sebenarnya: jarak dari sensor ke garis tangki penuh. Satu hal ditulis apa adanya: batas rendah dan batas kritis
  per tangki ditampilkan, tetapi belum memengaruhi statusnya.

- Kontrak API dan penjelasan cara bacaan masuk kini tersedia lengkap dalam bahasa Inggris dan Indonesia. Jawaban contohnya
  dihasilkan kode yang sebenarnya. Yang dikoreksi: perangkat mengirim ke backend, bukan ke aplikasi web; firmware memang
  ikut mengirim nama wilayah dan koordinat, tetapi server tidak memakainya; dan contoh `curl` untuk masuk butuh header
  `Origin`. Yang baru: alamat pemeliharaan perangkat, tabel batas permintaan, dan pilihan simulator. Kontraknya sendiri
  tidak berubah.

- Dokumen arsitektur dan batas sistem kini tersedia lengkap dalam bahasa Inggris dan Indonesia, dan ditulis ulang sesuai
  kode: dua program (aplikasi web dan backend API), siapa yang boleh berbicara dengan backend, modul `devices` dan
  `admin`, cara perangkat aktif diubah, serta daftar penyimpangan dan berkas panjang yang diperiksa ulang pada
  22 Desember 2026.

- Panduan bagi yang mengoperasikan FTM kini tersedia lengkap dalam bahasa Inggris dan Indonesia: memasang FTM di server,
  aplikasi web di Vercel dengan backend di PC sendiri, dan backup database. Isinya dicocokkan ulang dengan kode: migrasi
  001–011 satu per satu tanpa data contoh, pengaturan untuk kedua program, dan alamat pemeliharaan perangkat. Backup dan
  pemulihannya dicoba dengan data contoh; perintah pemulihan yang lama tidak bisa dijalankan di PowerShell dan sudah
  diganti.

- Panduan untuk memahami dan memeriksa FTM kini tersedia lengkap dalam bahasa Inggris dan Indonesia: indeks dokumen dengan
  arti kata Indonesia yang sering ditemui, cara kerja FTM (`docs/how-ftm-works.md`), pemeriksaan di komputer sendiri,
  batasan dan keselamatan, dan data contoh. Isinya dicocokkan ulang dengan kode. Dua hal sekarang ditulis apa adanya:
  dashboard utama tidak memperbarui dirinya sendiri, dan grafik "Pergerakan stok 24 jam" di halaman Analisis Teknis
  dihitung hanya dari bacaan terbaru, belum dari data terukur.

- Dokumen untuk kontributor kini tersedia lengkap dalam bahasa Inggris dan Indonesia: panduan kontribusi, kebijakan
  keamanan, dukungan, kode etik, dan aturan kerja (`AGENTS.md`). Versi Indonesianya ada di `docs/id/`, dan template pull
  request memuat kedua bahasa. Orang di luar tim boleh menulis issue dan pull request dalam satu bahasa saja. Isinya
  dicocokkan ulang dengan kode: dua program (backend API dan aplikasi web) beserta cara menyalakannya, migrasi 001–011,
  dan keadaan keamanan per 22 Desember 2026.

- Status firmware v2 di README dan dokumen perangkat diperbarui. Pada 22 Desember 2026 ESP8266 sungguhan pertama
  dengan firmware v2 tersambung ke server uji. Bacaannya diterima, alat itu memakai setelan baru yang dikirim lewat
  internet, dan memasang satu pembaruan program bertanda tangan. Yang belum terbukti di alat sungguhan: pemakaian memori,
  pembaruan lewat sambungan yang lemah, dan kestabilan jangka panjang. Kalimat "belum diuji di alat fisik" pada catatan lain di bagian ini berlaku sampai tanggal itu.

- Aturan bahasa baru. Dokumentasi ditulis dalam bahasa Inggris sebagai versi utama, dengan versi Indonesia yang sama
  lengkapnya, dan keduanya diubah bersama. Judul commit dan pull request berbahasa Inggris; isinya ditulis dalam bahasa
  Inggris, lalu bahasa Indonesia. Rinciannya di [CONTRIBUTING.md](CONTRIBUTING.md). Teks aplikasi tidak berubah.

- Firmware v2 kini tetap mengukur tiap 20 detik walau Wi-Fi putus atau server lambat, macet, atau mati. Jadwal ukur
  tetap (tidak bergeser), satu siklus ukur paling banyak memakai jaringan satu kali, setiap langkah jaringan dibatasi
  (DNS 2 detik, sambung/TLS/kirim/tunggu jawaban 5 detik, sebelumnya 15 detik), dan percobaan ulang pindah ke siklus
  berikutnya dengan jarak 1, 2, 4, lalu paling jauh 6 siklus. Wi-Fi tidak lagi ditunggu setelah alat menyala.
  Simulasi kini menghitung percobaan HTTP, koneksi, byte, dan keterlambatan pengukuran untuk empat belas keadaan
  (termasuk server mati 1 jam, server macet, server lambat, dan Wi-Fi putus-sambung). Akibatnya server yang butuh
  lebih dari 5 detik untuk menjawab dianggap gagal. Bacaan yang gagal terkirim tetap tidak disimpan di berkas: tes
  integrasi baru menunjukkan server sekarang menaruh bacaan susulan di ringkasan 5 menit waktu terima dan
  menimpakannya ke snapshot terbaru. Belum diuji di alat fisik.

- Database yang belum punya perangkat kini menampilkan petunjuk "Belum ada perangkat terdaftar" dengan tombol
  "Ajukan Perangkat" di dashboard, bukan layar galat. Ringkasan dashboard bernilai nol dan pemeriksaan kesiapan
  menandai registry kosong sebagai `degraded`; registry yang terisi sebagian tetap ditolak. Database yang sudah berisi
  tidak berubah.

- Aplikasi dipisah menjadi frontend web (`apps/web`: halaman, aset, dan perantara API) dan backend API di folder
  akar yang memegang database, email, Telegram, paket firmware, dan `/api/ingest`. Frontend meneruskan permintaan
  browser ke backend dengan kunci relay, dan perangkat tetap mengirim ke `/api/ingest` dengan kontrak v1 yang sama.
  Tampilan, rute halaman, dan isi balasan API tidak berubah. Perintah lokal kini dua: `pnpm dev:backend`
  (`127.0.0.1:3001`) dan `pnpm dev:web` (`127.0.0.1:3000`). Port backend lokal bisa dipindah lewat
  `FTM_BACKEND_PORT` tanpa mengubah bawaan 3001.

- Dua tes hash kata sandi (argon2id dan PBKDF2 lama) diberi batas waktu 30 detik. Saat semua berkas tes berjalan
  paralel di mesin yang sibuk, tes itu bisa melewati batas bawaan 5 detik walau sendirian selesai di bawah 1 detik.
  Isi pemeriksaannya tidak berubah.

- Perbarui alat pemeriksa pesan commit, format kode, dan tes, termasuk Vite 8.4.4 serta Vitest 5.1.2.
  Versi turunan cross-spawn, minimatch, dan semver dikunci ke rilis perbaikan keamanan.

- Alat pengembangan diperbarui: Prettier 3.9.10 ke 3.10.1 dan Vite (dipakai Vitest untuk menjalankan tes) 8.3.6 ke 8.3.8.
  Format kode tidak berubah, dan aplikasi yang dipakai pengguna tidak terpengaruh.

- Alat pengembangan diperbarui: Prettier 3.10.2 ke 3.10.3 (perapi kode), lefthook 2.2.4 ke 2.3.3 (pemeriksaan otomatis
  saat commit dan push), eslint-config-prettier 10.1.9 ke 10.2.0, dan `@types/node` 24.19.2 ke 24.19.5. Format kode tidak
  berubah, dan aplikasi yang dipakai pengguna tidak terpengaruh.

### Diperbaiki

- `pnpm simulate:device` dan `pnpm pilot:smoke` mengirim ke backend (`http://127.0.0.1:3001`) bila alamatnya tidak
  disebut. Sejak aplikasi web dan backend menjadi dua program, alamat lamanya menuju aplikasi web, yang menolak bacaan
  dengan HTTP 404. Teks bantuan `pnpm pilot:smoke` dan `pnpm pilot:registry` mencontohkan perintah yang berhasil, tanpa
  tambahan `--`. Bila memori bebas tinggal sedikit, `pnpm test` menjalankan lebih sedikit berkas pada saat yang sama,
  bukan gagal sebelum tes pertama.

- Dashboard menemukan bacaan terbaru setiap tangki tanpa mengurutkan seluruh riwayatnya. Dengan 125.000 bacaan
  tersimpan, ini butuh 0,58 detik untuk setiap penyegaran di setiap halaman yang terbuka, dan bertambah setiap hari.
  Sekarang 0,05 detik, sepanjang apa pun riwayatnya.

- Setelan alat dan alasan menolak pengajuan tetap ada di formulirnya saat server menolaknya. Sebelumnya angka lama
  muncul lagi tanpa pemberitahuan. Bila server tidak menjawab, semua formulir dan dialog dashboard kini menampilkan
  pesan, bukan halaman galat.

- Orang tidak lagi melihat teks mentah galat database, misalnya nama tabel. Galat dari database, jaringan, dan program
  dikenali dari kode atau jenisnya, lalu diganti kalimat biasa. Sebelumnya hanya sebagian teks yang dikenali.

- Teknisi yang membuka tautan unduhan lama melihat halaman yang menjelaskan langkah berikutnya, bukan JSON mentah.
  Program lain tetap mendapat JSON.

- Pesan kosong di chat bantuan dijawab 400, bukan 500, karena bukan kesalahan server.

- Formulir pengajuan menyimpan semua yang sudah diketik saat server menolaknya atau tidak menjawab. Kolom yang salah
  ditandai dan langsung dibuka. Sebelumnya nama lokasi, regional, dan koordinatnya hilang.

- Tanggal di kode pengajuan perangkat dan kode chat bantuan mengikuti kalender Jakarta. Sebelumnya pengajuan yang
  dikirim sebelum pukul 07.00 memuat tanggal hari sebelumnya.

- Halaman profil tidak lagi menulis bahwa semua orang bekerja di kantor yang sama.

- Membuka tautan unduh yang lama tidak lagi mengunci alat. Bila tautan sebuah paket sudah kedaluwarsa lalu dibuka
  sekali lagi, paketnya dulu ditandai kedaluwarsa walaupun teknisi sudah memasangnya. Server lalu menolak semua kiriman
  alat itu, baik alat baru maupun yang berganti firmware, sampai seseorang memprogramnya lagi dengan kabel. Sekarang
  tautan yang kedaluwarsa hanya mengakhiri paket yang belum pernah diunduh.

- Persetujuan tidak lagi terlihat gagal saat server email tidak menjawab. Paketnya disimpan sebelum email dikirim, jadi
  FTM kini mengatakan bahwa persetujuannya berhasil dan emailnya belum. FTM menunggu server email 10 detik, dulu sampai
  2 menit.

- Percakapan di jendela bantuan bersifat pribadi di komputer yang dipakai beberapa orang. Percakapan itu hanya tampil
  untuk orang yang memulainya, dan browser melupakannya saat orang itu keluar.

- Tombol **Coba lagi** di halaman galat berfungsi. Di 0.4.0 tombol itu tidak melakukan apa pun, karena sebuah fungsi
  Next.js berganti nama. Sekarang dipakai tipe yang disediakan Next.js untuk halaman galat, jadi nama yang berubah
  ketahuan saat pemeriksaan tipe.

- **Keluar** baru membuka halaman masuk setelah server mengakhiri sesinya. Dulu halaman masuk juga dibuka saat server
  tidak menjawab, padahal sesinya masih terbuka.

- Jarak sensor ke garis penuh tidak bisa lagi salah isi tanpa ketahuan. Dulu formulir memberi contoh `60`, dan isian
  kosong diam-diam menjadi tinggi tangki; akibatnya tangki kosong bisa tampil 92%. Sekarang kolomnya menyebutkan apa yang
  harus diukur, dengan gambar kecil, dan situs web serta server menolak isian kosong, 0, kurang dari 2 cm, dan angka yang
  tidak lebih kecil dari tinggi tangki. Angka setengah tinggi tangki atau lebih diterima dengan peringatan untuk admin,
  yang juga muncul untuk pengajuan dan perangkat lama. Pengajuan lama dengan angka yang tidak mungkin benar tidak bisa
  lagi disetujui. Contoh registry, skrip uji, dan simulator sekarang memakai arti yang sama. Kiriman perangkat tidak
  berubah.

- Alat dengan firmware v2 (sekarang versi program 2.3.0) tidak lagi diam bila satu alamat server macet. Alat menanyakan
  semua alamat server ke server DNS dan pindah ke alamat berikutnya setelah dua percobaan gagal berturut-turut.
  Sertifikat diperiksa persis seperti sebelumnya: yang berganti hanya alamat IP, bukan namanya. Dalam simulasi, gangguan
  94 menit pada satu dari dua alamat kini hanya berarti 2,7 menit tanpa bacaan, bukan 96,7. Batas waktu di dokumentasi
  sekarang batas yang sebenarnya: sambungan TCP dibatasi 5 detik, jabat tangan TLS 15 detik, dan pengukuran paling lama
  terlambat 17,3 detik. Catatan di dalam paket menyebut versi program dan pilihan yang benar di menu Arduino IDE.
  Dibuktikan dengan tes, simulasi, dan kompilasi; belum dicoba di alat.

- Alat dengan firmware v2 tidak bisa lagi kehilangan Wi-Fi dan kuncinya karena pembaruan lewat internet. Sebelum
  mengunduh dan sekali lagi sebelum memasang, alat membaca ulang identitas yang tersimpan dan membandingkannya dengan
  yang dipakai, dan hanya menerima program yang dibuat dengan Flash Size yang sama. Setiap program sekarang membawa
  tanda tata letak flash-nya; skrip pembuat image dan server juga memeriksanya. Halaman admin menjelaskan dua alasan
  baru itu dalam kata biasa, beserta apa yang harus dilakukan. Alat mengirim alasan baru dengan cara yang diterima
  server lama, dan server tidak lagi menolak check-in karena alasan yang tidak dikenalnya. Alat yang dikompilasi dengan
  Flash Size lain, atau dengan pilihan TLS yang tidak mungkin berfungsi, mengatakannya saat dipasang. Dibuktikan dengan
  tes dan kompilasi; belum dicoba di alat.

- Pembaruan program lewat internet kini muat di memori alat dengan firmware v2, tanpa baris tambahan di
  konfigurasinya. Buffer terima bawaan untuk server tanpa rekaman TLS kecil sekarang 6 KB, bukan 16 KB, dan programnya
  datang dalam potongan 4 KB, bukan 8 KB, jadi satu pembaruan butuh 25.826 byte memori bebas, bukan 40.162.
  Pemeriksaan sebelum unduhan sekarang menghitung buffer yang memang dipakai; sebelumnya unduhan bisa dimulai walaupun
  tidak muat, lalu bacaan ikut menunggu. Bacaan selalu didahulukan: bila keduanya tidak muat, unduhannya yang
  dibatalkan. Bila server mengirim rekaman TLS yang lebih besar dari perkiraan, serial menuliskannya dan alat memakai
  buffer yang lebih besar pada percobaan berikutnya. Dibuktikan dengan tes dan kompilasi; belum diukur di alat.

- Tes MySQL tentang ganti firmware tidak lagi kadang gagal sendiri. Tes itu mengirim waktu tetap di masa depan, jadi
  server memakai jamnya sendiri, dan dua kiriman bersamaan bisa dihitung satu kali. Sekarang waktunya dekat dengan saat
  tes berjalan. Kode aplikasi tidak berubah.

- Pemeliharaan jarak jauh firmware v2 (versi program 2.2.0):
  - **Identitas tersimpan.** Wi-Fi, ID alat, kunci alat, dan alamat server disimpan di alat, sehingga pembaruan
    program lewat internet tidak lagi bisa menghapusnya. Program pembaruan dibuat sebagai "image pembaruan" tanpa
    identitas (`scripts/firmware-update-image.mjs`); firmware menolak dikompilasi bila identitas ikut terisi.
  - **Pemeriksaan server.** Server menolak program yang bukan image pembaruan, yang memuat kunci perangkat, atau yang
    ditujukan ke alat versi di bawah 2.2.0.
  - **Check-in selalu dapat giliran.** Interval tanda hidup minimal 2 kali interval ukur, dan check-in yang terlambat
    10 menit boleh menggeser satu kiriman tanda hidup atau mode cepat.
  - **Berkas tahan listrik padam.** Setelan, identitas, dan catatan pembaruan ditulis aman (berkas sementara lalu
    ganti nama, dengan checksum); berkas rusak ditolak dan alat memakai nilai bawaan.
  - **Teks dashboard.** Tombol batal pembaruan menjelaskan bahwa program yang sudah terpasang tidak dikembalikan.

  Belum diuji di alat fisik.

- Ganti firmware perangkat aktif: kunci dan interval baru kini hanya tersimpan setelah kiriman pertama dengan kunci baru
  lolos semua pemeriksaan dan bacaannya tersimpan; kiriman yang ditolak tidak mengubah apa pun. Membuka ulang link unduh
  atau link yang kedaluwarsa tidak lagi menghapus status aktif paket yang sudah terpasang.

### Keamanan

- Next.js dinaikkan dari 16.4.6 ke 16.5.3 untuk menutup delapan celah keamanan yang diumumkan 15 Desember 2026: lima
  tingkat tinggi (high) dan tiga sedang (moderate). Isinya: menghentikan server dengan gambar atau permintaan yang sengaja
  disiapkan, menjalankan kode asing lewat tautan, melewati pemeriksaan di depan sebuah halaman, dan membocorkan kunci
  lewat pengalihan atau berkas hasil bangun yang salah tempat. Hampir semuanya butuh syarat yang tidak ada di FTM: FTM
  menolak gambar dari situs lain, hanya menerima JPEG kecil sebagai foto profil, dan hanya mengalihkan ke halamannya
  sendiri. Versi `@next/env` dan `eslint-config-next` kembali sama. Versi lama dan versi baru dibangun dari kode yang
  sama lalu dibandingkan berdampingan: gayanya sama per byte, dan halaman, permintaan data, serta kiriman alat mendapat
  jawaban yang sama. es-toolkit, paket yang hanya dipakai pemeriksa pesan commit, dikunci ke 1.53.2 yang menutup satu
  celah tingkat tinggi. `pnpm audit` kini juga bersih untuk alat pengembang.

- `pnpm dev` dan `pnpm build` tidak lagi berhenti untuk menawarkan pembaruan Next.js, dan `pnpm dev` tidak menulis
  tawaran itu ke `AGENTS.md` (`experimental.agentUpgrade: false`). Pembaruan tetap datang sebagai pull request yang diuji;
  Dependabot dan audit di CI tetap mengawasi celah keamanan.

- mysql2 (pustaka yang menghubungkan aplikasi ke MySQL) dinaikkan dari 3.23.4 ke 3.25.0 untuk menutup celah tingkat
  tinggi GHSA-f763-mv98-7rv9: teks buatan bisa mengubah perintah database bila server MySQL berjalan dalam mode
  `NO_BACKSLASH_ESCAPES`, yang bukan mode bawaan. Nilai dan tipe data yang dibaca, data yang ditulis, pesan galat, dan
  cara masuk ke database tetap sama. Versinya dibatasi ke 3.25.x karena mulai 3.26.0 mysql2 menolak masuk dengan kata
  sandi tanpa TLS saat cache kata sandi server MySQL kosong, misalnya sesudah server dinyalakan ulang.

- Pembaruan program firmware v2 lewat Wi-Fi lokasi (OTA) kini hanya menerima program yang ditandatangani kunci privat
  pasangan `public.key` yang tertanam saat kompilasi, selain tetap wajib bersandi. Firmware yang dikompilasi tanpa
  `public.key` mematikan OTA (pembaruan hanya lewat kabel USB); tidak ada lagi OTA dengan sandi saja. Skrip baru
  `scripts/firmware-sign.mjs` membuat pasangan kunci di luar repositori, menandatangani, dan memeriksa program dengan
  format yang sama seperti alat bawaan core ESP8266. Repositori tidak berisi kunci apa pun; `pnpm firmware:compile` dan
  `pnpm firmware:test` membuktikannya dengan kunci sekali pakai. Belum diuji di alat fisik.

- Firmware v2 kini memeriksa sertifikat server sebelum mengirim lewat `https://`, menggantikan `setInsecure()`.
  Rantai sertifikat harus berujung di salah satu dari tiga sertifikat akar di `trust_anchors.h` (ISRG Root X2, ISRG
  Root YE, GTS Root R1), nama server harus cocok, dan tanggalnya harus berlaku. Selama jam alat belum disetel lewat
  NTP, bacaan ditahan (pengukuran tetap jalan dan kiriman BOOT/CHANGE tetap menunggu). Buffer TLS kini 512 B untuk
  server yang mendukung rekaman kecil dan 16 KB untuk server yang tidak, dengan pemeriksaan memori sebelum setiap
  koneksi. Saklar lab `SOLARTANK_TLS_INSECURE_LAB` (bawaan mati) ditolak `pnpm firmware:compile` kecuali diminta
  dengan sengaja. `pnpm firmware:test` kini juga membuktikan pemeriksaan sertifikat dengan server HTTPS lokal dan CA uji
  sekali pakai (butuh `openssl`). Firmware v1, server, dan database tidak berubah. Belum diuji di alat fisik.

- Next.js dinaikkan dari 16.4.3 ke 16.4.6 untuk menutup 7 kerentanan tingkat sedang (moderate) yang diumumkan awal
  November 2026. Di antaranya kebocoran dan peracunan cache pada fitur `use cache` dan Cache Components, celah penolakan
  SVG pada optimasi gambar, dan header internal yang bisa membuka cookie HttpOnly pada runtime Edge. FTM tidak memakai
  `use cache`, Cache Components, maupun runtime Edge, jadi sebagian besar celah itu tidak menyentuh jalur yang dipakai.
  Meski begitu, versi lama tetap tercatat rentan oleh `pnpm audit --prod`. `@next/env` dan `eslint-config-next` ikut
  dinaikkan ke 16.4.6 supaya versi satu keluarga Next.js sama. `pnpm audit --prod` kini bersih, dan tampilan serta
  perilaku aplikasi tidak berubah.

## [0.4.0] - 2026-11-10

Rilis tampilan dashboard. Semua halaman dashboard kini memakai satu kerangka bergaya korporat yang sama dengan
halaman masuk: menu di kiri dan header di atas. Isi halaman, hak akses, data, database, firmware, kontrak perangkat,
dan dependensi tidak berubah, kecuali bagian atas halaman Manajemen Tangki yang dirapikan.

### Ditambahkan

- Sidebar (menu kiri) untuk semua halaman dashboard: logo FTM, menu yang dikelompokkan (Utama, Perangkat,
  Administrasi, Bantuan), gelombang merah, dan kartu "Butuh bantuan?" yang membuka obrolan layanan bantuan. Di
  layar lebar sidebar bisa diciutkan menjadi deretan ikon; di tablet dan ponsel sidebar menjadi panel geser yang
  dibuka lewat tombol menu dan ditutup dengan tombol tutup, klik di luar panel, atau tombol Escape.
- Header yang sama di semua halaman dashboard:
  - pencarian menu dan halaman (juga lewat Ctrl+K); hanya menampilkan halaman yang boleh dibuka peran pengguna;
  - bendera bahasa: Bahasa Indonesia aktif, bahasa Inggris tampil dengan keterangan "belum tersedia";
  - lonceng notifikasi: menampilkan pengingat bila Telegram belum terhubung, dan menjelaskan bahwa pusat
    notifikasi masih dikembangkan;
  - menu akun dengan nama, email, peran, Profil Saya, Keamanan Akun, dan Keluar.
- Banner "Ringkasan Operasional" di halaman Manajemen Tangki, dengan tombol Tambah Perangkat dan (untuk admin)
  Tinjau Pengajuan. Banner ini menggantikan kotak "Operasional perangkat"; tujuan kedua tombol tetap sama.
- Komponen `SegmentedControl` di kit UI: deretan tombol pilihan dengan penanda biru yang bergeser.

### Diubah

- Menu dashboard kini diatur di satu tempat (`src/components/dashboard/dashboard-navigation.ts`), sehingga menunjukkan
  menu yang sama di setiap halaman untuk peran yang sama. Menu yang sedang dibuka ditandai dari alamat halaman,
  termasuk halaman detail tangki.
- Tautan lompat di dalam halaman (Peta STO, Prioritas, Log Perangkat, Riwayat, Lokasi, Konfigurasi, Data perangkat)
  dan kontrol pembaruan otomatis pindah dari header lama ke bilah di atas isi halaman Analisis Teknis dan detail
  tangki.
- Huruf Figtree kini dipakai di seluruh aplikasi. Tampilan halaman akun tidak berubah.
- Bar filter halaman Manajemen Tangki menyesuaikan susunannya dengan ruang yang tersedia, sehingga tetap lega saat
  sidebar dibuka. Pilihan Status dan Kartu/Peta memakai `SegmentedControl`, dan keempat pilihan filter memakai
  `SelectField`.
- Data sesi pengguna dibaca sekali per permintaan halaman, karena kerangka dashboard dan halamannya sama-sama
  membutuhkannya.

### Diperbaiki

- Halaman Manajemen Pengguna tidak lagi melebar ke samping di layar laptop. Tabel pengguna tetap bisa digulir di
  dalam kotaknya sendiri, dan baris filter menyesuaikan diri dengan ruang yang tersedia.

### Dihapus

- Header dan menu ponsel lama yang dibuat terpisah di setiap halaman dashboard.
- Pemuat huruf khusus halaman akun (`auth-font.ts`), karena hurufnya kini dimuat sekali untuk seluruh aplikasi.

## [0.3.0] - 2026-11-09

Rilis tampilan. Halaman masuk, lupa kata sandi, buat kata sandi baru, dan pengajuan akses kini bergaya korporat
Telkom Indonesia dan Infranexia, dan layar kosong setelah masuk lewat tautan langsung sudah diperbaiki. Logika masuk,
database, firmware, kontrak perangkat, dan dependensi tidak berubah.

### Ditambahkan

- Kerangka bersama halaman akun di `src/components/auth/`: panel formulir di kiri, panel merek di kanan (foto
  tangki, gelombang merah, logo dan nama FTM, tagline), logo Telkom Indonesia dan Infranexia, serta semua teks
  halaman akun dalam satu objek.
- Warna merek Telkom/Infranexia sebagai token `brand-*`, tombol merah `BRAND_BLOCK_BUTTON_CLASS`, dan huruf
  Figtree lewat `next/font` (disajikan dari server FTM sendiri). Semuanya baru dipakai halaman akun.
- Komponen `SelectField` di kit UI: pilihan (dropdown) dengan ikon panah di posisi tetap.

### Diubah

- Tampilan baru untuk halaman masuk, lupa kata sandi, buat kata sandi baru, dan pengajuan akses, bergaya korporat
  Telkom/Infranexia dan bisa dipakai di ponsel, tablet, maupun desktop. Cara masuk, OTP admin, batas percobaan,
  cookie, dan pesan dari server tidak berubah.
- Halaman masuk kini menampilkan kotak keterangan bahwa akun dikelola administrator. Tautan "Belum punya akun?
  Ajukan akses" hanya tampil selama pengajuan akses dibuka (`AUTH_ENABLE_REGISTER`).
- Teks halaman akun dirapikan: "kata sandi" dipakai di semua tempat, contoh email `nama@infranexia.co.id`, dan
  contoh isian formulir pengajuan tidak lagi memuat nama lokasi.
- Langkah OTP admin kini punya label "Kode OTP" dan fokus langsung ke kolom kode; tombol tampil/sembunyi kata sandi
  memberi tahu keadaannya ke pembaca layar; pesan galat dihubungkan ke kolom isian.
- Warna sorot teks (saat teks diblok) kembali ke warna bawaan browser di seluruh aplikasi.
- `PRIMARY_BLOCK_BUTTON_CLASS` dan `AuthShell` dihapus karena tidak dipakai lagi.
- Dokumen status operasional mencatat keadaan pilot setelah rilis 0.2.1.

### Diperbaiki

- Setelah masuk lewat tautan dengan `?next=` (misalnya `/login?next=/dashboard/devices/request`), halaman tujuan
  kini langsung tampil. Sebelumnya layar bisa kosong sampai dimuat ulang, karena halaman tujuan sudah diambil
  lebih dulu sebelum sesi aktif.
- Vitest (alat untuk menjalankan tes) dinaikkan dari 4.1 ke 5.1. Tes dan konfigurasinya tidak perlu diubah.

## [0.2.1] - 2026-11-08

Rilis pemeliharaan. Isinya alat pengembangan, CI, dan dokumen. Kode aplikasi, database, firmware, dan kontrak
perangkat tidak berubah, dan dependensi produksi tetap sama dengan 0.2.0.

### Diubah

- Dokumen status operasional dan kebijakan keamanan mencatat keadaan pilot setelah rilis 0.2.0.
- Action `actions/setup-node` di CI dinaikkan dari v6 ke v7.
- Node.js untuk pengembangan dan CI dinaikkan dari 22 ke 24, sama dengan aplikasi pilot di Vercel. CI membaca versinya
  dari `.nvmrc`, `package.json` mencantumkan `engines`, dan `@types/node` mengikuti versi 24.
- Dependabot tidak lagi mengusulkan versi mayor `@types/node`, karena versinya harus mengikuti Node.js yang dipakai.
- TypeScript dinaikkan dari 5.9 ke 6.0. Kode tidak perlu diubah; pemeriksaan tipe, lint, tes, dan build lulus.
- commitlint dinaikkan ke 21.2.4 dan lefthook ke 2.2.2.
- Dependabot memisahkan pembaruan minor dan patch untuk dependensi pengembangan dan dependensi produksi, supaya pembaruan
  alat pengembangan tidak tertahan oleh dependensi produksi yang masih perlu pembuktian perilaku.

### Keamanan

- Celah yang diketahui pada alat pengembangan ditutup: vitest 4.1.12, `vite` 8.3.6 (kini dicantumkan langsung), dan versi
  aman `postcss`, `js-yaml`, `brace-expansion`, `minimatch`, serta `zod` lewat `pnpm.overrides`. `pnpm audit` untuk semua
  dependensi kini bersih. Dependensi produksi tidak berubah, dan CSS hasil build identik per byte.

## [0.2.0] - 2026-11-08

Rilis pertama dari branch `dev`. Isinya fondasi kerja (struktur modul, tes, dokumen, dan pemeriksaan
otomatis) dan pembaruan keamanan dependensi. Tidak ada fitur baru, migrasi database, perubahan firmware,
atau perubahan kontrak perangkat.

### Ditambahkan

- Tes rata-rata berjalan ringkasan 5 menit dengan tiga sampel, dan tes batas tinggi tangki balok saat
  kapasitas tercatat lebih besar dari dimensinya.
- Job CI `Release source branch`: pull request ke `main` yang tidak berasal dari branch `dev` di
  repositori ini dibuat gagal, termasuk pembaruan keamanan Dependabot yang selalu dibuka ke branch
  bawaan. CONTRIBUTING menjelaskan cara membuat ulang pembaruan seperti itu lewat `dev`.
- Tes integrasi MySQL untuk rate limit (batas, kunci ember di-hash, jendela waktu) dan pembuatan
  perangkat otomatis (pembuatan, kiriman ulang, pembatalan transaksi bila gagal).
- Kit UI dasar di `src/components/ui/`: `Card` (24 kartu), `StatusPill` (5 lencana status),
  `FormErrorMessage` dan `ActionMessage` (10 kotak pesan), serta kelas tombol utama dan
  sekunder (8 tombol). HTML yang dihasilkan sama persis; tampilan tidak berubah.
- Dokumen `docs/cara-kerja-ftm.md`: cara kerja FTM, bagian aplikasi, pagar pengaman
  otomatis, dan alur rilis dalam bahasa sehari-hari untuk pembaca yang tidak menulis kode.
- Alur kerja GitHub untuk branch `dev`: CI berjalan untuk `dev` dan `main`,
  template pull request, formulir issue (bug, fitur, tugas teknis), dan
  CODEOWNERS (#18).
- Stack pengembangan lokal `deploy/local/compose.yaml` (MySQL 8.4.8 dan penangkap
  email Mailpit) (#19).
- Indeks dokumentasi `docs/README.md`, catatan keputusan arsitektur ADR 0001–0010,
  dan dokumen arsitektur yang sesuai kode per Oktober 2026 (#20).
- `CODE_OF_CONDUCT.md`, `SUPPORT.md`, `CHANGELOG.md`, dan `AGENTS.md` (#21).
- ADR 0011: struktur modul (`monitoring`, `devices`, `auth`, `helpdesk`, `admin`),
  bentuk folder per modul, dan aturan lapisan.
- Katalog pengaturan `src/lib/config/server-env.ts` dan `public-env.ts`: semua 53
  variabel lingkungan yang dibaca aplikasi terdaftar di satu tempat dengan penjelasan
  singkat. Kode lain membaca lewat katalog ini; ESLint menolak `process.env` di luar
  katalog dan tes. Nilai dan cara pembacaan tidak berubah.
- Aturan ESLint `no-restricted-imports` untuk `src/app`: impor repositori, koneksi
  database, atau `mysql2` ditolak saat lint dan di CI (ADR 0011).
- Prettier sebagai pemformat kode (`pnpm format`, `pnpm format:check`) dan `.nvmrc`
  untuk Node.js 22 (#22).
- commitlint untuk format pesan commit dan judul pull request, hook git lefthook
  (format dan lint sebelum commit, commitlint, typecheck dan tes sebelum push),
  Dependabot mingguan untuk npm dan bulanan untuk GitHub Actions ke branch `dev`,
  serta laporan `pnpm audit --prod` di CI (#24).
- Tes karakterisasi yang mengunci perilaku sekarang sebelum kode dirapikan: kontrak
  `/api/ingest` v1, aktivasi kiriman pertama, normalisasi kiriman, ambang status di
  tiga tempat, volume, konsumsi, bucket 5 menit, paket firmware v1, serta hash sesi,
  OTP, dan CSRF. Konfigurasi Vitest kini mengenali alias `@/` dan memisahkan tes
  integrasi (#26).
- Tes integrasi dengan MySQL sungguhan (`pnpm test:integration`) untuk transaksi
  penyimpanan pembacaan, alur pengajuan sampai aktivasi kiriman pertama (termasuk
  dua kiriman bersamaan), dan cakupan reset pembacaan; dijalankan di CI dengan
  MySQL 8.4.8.

### Diubah

- Panduan deployment kini menjelaskan apa yang terjadi pada tab yang masih terbuka saat deployment
  baru.
- Tanggal periksa di kepala dokumen dan di indeks `docs/README.md` disamakan: semua dokumen acuan sudah dibaca
  ulang dan dicocokkan dengan kode pada 31 Oktober 2026.
- README, CONTRIBUTING, dan panduan pemeriksaan lokal menjelaskan pemasangan pnpm bila `corepack enable`
  ditolak di Windows, dan CONTRIBUTING menjelaskan kenapa hook git bisa belum terpasang pada klon kedua.
- Panduan pengguna (HTML dan PDF) menjadi versi 1.3: label `Unduh CSV`, `Kartu`, `Peta`,
  `Manajemen Tangki`, dan `Operator operasional` disamakan dengan tampilan, dan contoh lokasi
  diganti fiktif.
- Perintah `pnpm <skrip> -- --option` di dokumen diganti `pnpm <skrip> --option` karena bentuk lama
  ditolak skrip di pnpm 9. Contoh smoke test di `device-ingestion.md` dan panduan lapangan kini
  mengarah ke alamat lokal, bukan alamat pilot. Kode balasan saat penyimpanan gagal ditulis `500`,
  daftar perintah bot Telegram dilengkapi, jumlah rute di ADR 0001 dibetulkan, dan kontrol yang
  sudah dicabut di `pilot-readiness.md` diberi catatan.
- Dokumen dicocokkan lagi dengan kode: alasan berkas di atas 400 baris dicatat di
  `docs/architecture.md`, diagram README memuat modul admin, `NEXT_PUBLIC_APP_NAME` yang tidak dibaca
  kode dibuang dari `.env.example`, dan daftar migrasi di `docs/deployment.md` memuat migrasi helpdesk.
- Seluruh repositori diformat dengan Prettier supaya gaya penulisannya seragam; isi kode tidak
  berubah (#23).
- Job audit dependensi di CI tidak lagi memakai cache pnpm, karena job itu tidak memasang dependensi
  dan langkah penyimpanan cache-nya gagal (#29).
- Aturan lapisan ESLint diperketat: `import()` dinamis dan `require()` ke repositori atau koneksi
  database dari `src/app`, komponen yang mengimpor repositori, layanan yang mengimpor subfolder
  repositori modul lain, `globalThis.process`, dan akses jaringan di `domain/` kini ditolak. Tidak
  ada kode aplikasi yang berubah karena belum ada pelanggaran.
- Pesan Telegram `/status` memakai `formatDateTimeOrDash` bersama, menggantikan salinan lokalnya.
  Teks pesan tidak berubah.
- Ekspor yang hanya dipakai di berkasnya sendiri ditutup (88 deklarasi). Sebanyak 17 ekspor ulang tanpa
  pemakai dan fungsi `isPackageStatus` yang tidak pernah dipanggil dihapus. Penanda `prettier-ignore`
  di `accounts/users.ts` dibuang karena hasil Prettier 3.9.10 sudah stabil. Perilaku tidak berubah.
- Tes karakterisasi ambang sisa jam genset kini mengimpor modul sungguhan, bukan membaca teks sumber
  halaman. Ambang di halaman `/dashboard/ringkas/tanks/[id]` dipindah apa adanya ke
  `_components/runtime-levels.ts` milik halaman itu, lalu pembantu tes
  `load-source-declarations.ts` dihapus. Isi ambang dan tampilan tidak berubah.
- Pemanggil layanan di `src/app`, `monitoring/server/ingest-telemetry.ts`, dan dua tes integrasi
  kini memakai nama fungsi dan tipe layanan apa adanya. Alias lama seperti
  `approveDeviceRequest as approveDeviceRequestInMysql` dihapus karena namanya terkesan memanggil
  MySQL langsung. Komentar enam layanan tipis kini merujuk aturan 5 ADR 0011, bukan "untuk
  sementara". Hasil kompilasi tiap berkas tetap sama setelah nama lokal diseragamkan.
- Kode, nama, dan koordinat STO yang mirip lokasi sungguhan di tes, contoh registry
  (`config/pilot-registry.example.json`), `.env.example`, dan dokumen acuan diganti contoh fiktif
  (`CONTOH-A`, `STO Contoh A`, `pilot-contoh-a-01`, dan seterusnya). Koordinat contoh registry kini
  `0` sebagai penanda. Tes tetap memeriksa hal yang sama. Teks layar aplikasi dan kode perangkat
  bawaan `pnpm pilot:smoke` belum diubah karena mengubah tampilan atau perilaku; panduan pengguna
  (HTML/PDF) belum diubah karena PDF-nya perlu dibuat ulang bersamaan.
- Pemeriksaan indeks unik Telegram untuk `/api/ready` kini ada di repositori sendiri
  (`auth/server/repositories/mysql-auth-schema-repository.ts`) dan tidak lagi memuat repositori akun.
  Akibatnya paket serverless `/api/health` kembali tanpa pustaka `argon2`, sama seperti di produksi.
  Teks SQL dan balasan `/api/ready` tidak berubah.
- Delapan dokumen acuan teknis (kontrak API, penerimaan data perangkat, model data, model domain,
  backup, deployment, batasan, batas sistem) dicocokkan dengan kode dan kini berstatus terkini.
  Koreksi utama: tiga endpoint yang belum tercantum, aturan akses endpoint, bentuk balasan ingest dan
  nilai `configStatus`, rumus tinggi bahan bakar, ambang status, dan kemampuan pembersihan data yang
  benar-benar tersedia. Struktur repositori di README kini memuat modul `devices` dan `admin`.
- Impor di dalam satu modul kini selalu memakai jalur relatif (18 impor di modul monitoring
  diubah), dan ESLint menolak alias `@/features/<modul>/...` yang menunjuk ke modul sendiri.
- Fungsi dan konstanta yang disalin antara halaman, server action, dan komponen kini ada di modulnya:
  warna status pengajuan, pengenal error skema, alamat halaman, dan frasa konfirmasi (`devices`);
  pemeriksaan CSRF aksi admin, label peran, dan pengaturan captcha formulir (`auth`); frasa konfirmasi
  perawatan data (`admin`); ambang awal tangki baru dipakai bersama pengajuan dan pembuatan perangkat
  otomatis. Isi dan nilainya tidak berubah.
- Fungsi yang disalin di modul monitoring kini ada di satu tempat: hitungan ubin peta
  (`components/map-tiles.ts`), pembantu view model (`domain/view-model-helpers.ts`), hitungan hari
  tampilan (`domain/display-day.ts`), bentuk tangki (`domain/tank-shape.ts`), serta `toNumber`/
  `toBoolean` untuk repositori (`src/lib/database/row-values.ts`). Zona waktu tampilan diambil dari
  `src/lib/format.ts`. Isi fungsinya tidak berubah.
- Pembantu kecil yang tadinya disalin di beberapa berkas kini ada di satu tempat di `src/lib/`:
  `clamp`/`clampPercent`, `formatRuntimeHour`, `formatDateTimeOrDash`, `escapeHtml`, pengaturan SMTP,
  `getRequestIp`, `getClientKey`, `getStringPayloadValue`, dan `getRequiredFormValue`. Isi fungsinya
  tidak berubah.
- Data tes dan contoh di dokumen acuan tidak lagi memakai nama tempat dan domain email sungguhan;
  diganti "Area Contoh", "STO Contoh ...", dan `contoh.example`. Alias teknis seperti
  `tank-tph-main` tetap karena dipakai data contoh aplikasi.
- SQL yang masih dijalankan empat layanan (rate limit, notifikasi Telegram admin, pembuatan perangkat
  otomatis, pemeriksaan `/api/ready`) dipindah ke repositori. Pengecualian aturan lapisan di
  `eslint.config.mjs` dihapus. Teks SQL dan urutan langkah tidak berubah.
- Tampilan error dashboard dan detail tangki (`error.tsx`) yang kembar kecuali teksnya kini memakai satu
  komponen `src/components/dashboard/dashboard-route-error.tsx`, setara `dashboard-route-loading.tsx`. Teks
  dan HTML tidak berubah.
- Judul bagian halaman (label, judul, penjelasan) yang ditulis ulang di tiga tempat (dashboard detail, peta
  dashboard, detail tangki) kini memakai satu komponen kit UI `SectionHeader`. HTML yang dihasilkan tidak
  berubah.
- Halaman depan `src/app/page.tsx` (±860 baris) dipecah per bagian ke `src/app/_components/`
  (header, hero, fitur, cara kerja, ajakan masuk, footer). Isi setiap bagian dan data contohnya tidak
  berubah; `page.tsx` tinggal memeriksa sesi dan menyusun bagian-bagian itu.
- Visual 3D tangki (`tank-rectangular-scene-3d.tsx`, ±870 baris) dipecah ke `monitoring/components/tank-3d/`
  (tangki balok, tangki silinder horizontal, tampilan cadangan tanpa WebGL, pembantu three.js). Teks
  deklarasi tidak berubah; berkas lama menjadi pintu ekspor client dengan ekspor yang sama.
- `auth/server/auth-service.ts` (±860 baris) dipecah per alur ke `auth/server/auth-flows/` (login,
  pendaftaran, kata sandi, verifikasi email, sesi, Telegram). Teks deklarasi tidak berubah; berkas lama
  menjadi pintu ekspor dengan daftar ekspor yang sama.
- Data uji nomor telepon memakai nomor yang jelas fiktif (`0811-0000-0001`).
- Halaman detail tangki admin `/dashboard/tanks/[id]` (±1.500 baris) dipecah ke
  `tanks/[tankId]/_components/` (data detail, tabel ambang sisa jam, visual tangki, panel,
  tabel pembacaan, format). Teks komponen tidak berubah; tampilan sama.
- Halaman manajemen pengguna admin (±1.200 baris) dipecah: filter, lencana, tombol aksi, daftar
  pengajuan akses, dan pembacaan filter dari URL pindah ke `admin/users/_components/`. Halaman kini
  ±530 baris. Teks komponen tidak berubah; tampilan sama.
- Repositori akun (`mysql-auth-repository.ts`, ±1.700 baris) dipecah menurut tanggung jawab
  ke `auth/server/repositories/accounts/` (pengguna, sesi, administrasi pengguna, pengajuan akses,
  token, Telegram, audit). Teks deklarasi dan SQL tidak berubah; berkas lama menjadi pintu
  ekspor dengan daftar ekspor yang sama.
- Modul baru `admin` (`src/features/admin/`) berisi layanan dan repositori perawatan data
  beserta tesnya. Isi berkas tidak berubah selain alamat impor. Semua modul kini memakai
  bentuk folder ADR 0011.
- Modul baru `devices` (`src/features/devices/`) berisi pengajuan perangkat, pembuatan perangkat
  dari kiriman pertama, kunci perangkat, paket firmware, email paket, notifikasi admin, repositori
  pengajuan, dan tesnya. Isi berkas tidak berubah selain alamat impor. Penerimaan data kini
  mengaktifkan perangkat lewat layanan `devices`. Impor antar-modul memakai alias `@/features/...`.
- Modul `monitoring` memakai bentuk folder ADR 0011: rumus dan view model di `domain/`,
  layanan di `server/`, kueri SQL di `server/repositories/`. Koneksi database bersama pindah
  ke `src/lib/database/mysql-connection.ts`. Isi berkas tidak berubah selain alamat impor.
  ESLint kini menolak layanan dan `domain/` yang memakai koneksi database langsung.
- Repositori pengajuan perangkat dipecah ke `server/repositories/device-requests/`
  menurut pengajuan, peninjauan, paket, dan aktivasi. Pintu impor lama serta semua
  fungsi dan tipe publik tetap; SQL, transaksi, penguncian baris, dan firmware tidak berubah.
- Warna status (lencana dan titik penanda) diambil dari satu peta,
  `src/components/ui/status-tone.ts`, di 16 berkas. Kelas CSS hasil build identik; tampilan
  tidak berubah.
- Format angka dan tanggal-jam Jakarta disatukan di `src/lib/format.ts` (`formatNumber`,
  `formatDateTimeJakarta`) dan dipakai 15 berkas: halaman, komponen dashboard, email paket
  firmware, dan pesan Telegram. Teks yang tampil tidak berubah.
- Route handler membalas JSON lewat pembantu `src/lib/http/json-response.ts` (`jsonOk`,
  `jsonError`, `jsonTooManyRequests`, `jsonCaughtError`) di 21 route. Status, isi JSON, dan
  header tidak berubah. ADR 0011 dikoreksi karena pembantu ini sebelumnya dinyatakan batal.
- Modul `auth` memakai bentuk folder ADR 0011: validasi dan aturan alamat tujuan di
  `domain/`, layanan di `server/`, kueri SQL di `server/repositories/`, tipe di
  `types/auth.ts`. Isi berkas tidak berubah selain alamat impor. ESLint kini menolak I/O
  di `domain/` dan impor `server/repositories/` dari `src/app`.
- Modul `helpdesk` memakai bentuk folder ADR 0011: layanan, notifikasi, dan relay
  Telegram di `server/`, kueri SQL di `server/repositories/mysql-helpdesk-repository.ts`,
  tipe di `types/helpdesk.ts`. Isi berkas tidak berubah selain alamat impor. ESLint kini
  menolak layanan yang memakai repositori atau koneksi database modul lain.
- ADR 0011 diberi bagian **Pembaruan**: aturan lapisan `src/app` tercapai dan dicek
  otomatis, penanda `server-only` dan katalog pengaturan dibuat, serta pembantu balasan
  HTTP dibatalkan beserta alasannya.
- Lima lokasi contoh pada penyimpanan memori memakai nama, kode tampilan, dan
  area fiktif tanpa koordinat; ID, hubungan perangkat/tangki, serta angka
  operasional tetap sama.
- Lima pemanggil alur pengajuan perangkat kini memakai layanan modul untuk
  pengajuan, tinjauan, dan unduhan paket. Fungsi repositori, transaksi, pemeriksaan
  akses, email, dan tampilan tetap; tes integrasi pemasangan juga melewati layanan.
- Halaman audit, manajemen pengguna, dan aksi profil mengambil data lewat pintu
  layanan `src/features/auth/server/` (ADR 0011), bukan langsung dari repositori MySQL.
- Route bantuan web `/api/helpdesk/session` dan `/api/helpdesk/messages` memakai
  layanan `src/features/helpdesk/server/`; isi balasan, batas permintaan, dan notifikasi tetap.
- Aksi perawatan data di dashboard dan halaman pengajuan perangkat (reset pembacaan,
  pembersihan data uji) memakai layanan `src/features/admin/server/maintenance-service.ts`;
  konfirmasi, cakupan penghapusan, dan pesan tetap. Tidak ada lagi impor repositori di `src/app`.
- Panduan pemeriksaan lokal disesuaikan dengan Node.js 22, pnpm 9.15.3, aturan
  login, kesiapan layanan, simulator, dan tes MySQL; status audit keamanan dibatasi
  pada branch yang diperiksa dan diberi tanggal (#35).
- Data contoh MySQL memakai kode dan nama lokasi fiktif dengan koordinat kosong;
  identitas perangkat, hubungan data, dan angka operasional tetap sama.
- `.env.example` mencantumkan semua variabel yang dibaca kode; contoh alamat smoke
  test diarahkan ke `localhost` (#19).
- README, CONTRIBUTING, dan SECURITY ditulis ulang: status bertanggal, cara
  menjalankan lokal, alur branch `dev` → `main`, format commit, dan pelaporan
  kerentanan secara privat.
- Dokumen bulan Juli ditandai riwayat atau perlu diperiksa ulang tanpa menghapus
  isinya (#20).

### Dihapus

- Kode yang terbukti tidak dipakai dihapus (±300 baris): tombol keluar `LogoutButton`
  (tombol keluar yang aktif ada di menu pengguna), dua formulir admin yang tidak lagi dirender
  sejak penyederhanaan halaman tinjauan perangkat (Juli 2026), serta 9 fungsi dan 3 tipe tanpa
  pemakai. Tampilan dan perilaku tidak berubah.

### Keamanan

- Penanda `server-only` (paket resmi React) di 38 modul khusus server: repositori,
  koneksi database, layanan, email, Telegram, sesi, CSRF, kunci perangkat, paket
  firmware, dan konfigurasi rahasia. Build gagal bila modul ini terimpor ke kode
  browser. Perilaku aplikasi tidak berubah.
- Next.js dinaikkan dari 16.2.9 ke 16.4.3 untuk menutup 5 kerentanan kritis dan 6
  tinggi (antara lain eksekusi kode jarak jauh di optimasi gambar dan DoS pada server
  action). Perubahan perilaku yang terlihat: halaman alias `/dashboard/ringkasan` dan
  `/dashboard/locations` kini membalas pengalihan HTTP 307/308, bukan halaman 200 yang
  mengalihkan di browser; halaman tujuannya tetap sama. Di tingkat HTTP, server action
  yang mengalihkan kini membalas 200 dengan header `x-action-redirect` (sebelumnya 303),
  dan ID action yang tidak dikenal membalas 409 (sebelumnya 404); hasil di browser tetap
  sama. `AGENTS.md` memuat blok aturan bawaan Next.js.
- mysql2 dinaikkan dari 3.22.5 ke 3.23.4 untuk menutup kerentanan dekompresi paket
  tanpa batas; tidak ada perubahan data atau perilaku yang terlihat.
- nodemailer dinaikkan dari 9.0.3 ke 10.1.7 untuk menutup 2 kerentanan tinggi dan 9
  sedang; isi keempat jenis email (OTP admin, reset kata sandi, verifikasi email,
  paket firmware) tetap sama. `@types/nodemailer` dihapus karena tipe data kini ada
  di paket nodemailer.
- Versi aman dipaksa lewat `pnpm.overrides` untuk paket turunan Next.js:
  `browserslist` 4.28.9, `baseline-browser-mapping` 2.11.0, dan `source-map-js` 1.2.2.
  `pnpm audit --prod` kini tidak menemukan kerentanan.
- Job CI audit dependensi kini wajib lulus: kerentanan tinggi atau kritis pada
  dependensi produksi menggagalkan pull request.

## [0.1.0] - 2026-08-02

Versi yang berjalan di pilot sejak 2 Agustus 2026 (commit `4bda023`). Isinya
mencakup penerimaan data perangkat (`/api/ingest`) dengan kunci per perangkat,
snapshot terbaru dan ringkasan 5 menit, dashboard dengan peta dan filter
Regional/Wilayah/Area/STO, detail tangki dengan grafik dan ekspor CSV, pengajuan
perangkat sampai paket firmware dan aktivasi kiriman pertama, akun dengan
verifikasi email, persetujuan admin, OTP admin, integrasi Telegram, dan helpdesk.

[Belum dirilis]: https://github.com/Zendin110206/solar-tank-monitoring-system/compare/v0.5.2...dev
[0.5.2]: https://github.com/Zendin110206/solar-tank-monitoring-system/compare/v0.5.1...v0.5.2
[0.5.1]: https://github.com/Zendin110206/solar-tank-monitoring-system/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/Zendin110206/solar-tank-monitoring-system/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/Zendin110206/solar-tank-monitoring-system/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/Zendin110206/solar-tank-monitoring-system/compare/v0.2.1...v0.3.0
[0.2.1]: https://github.com/Zendin110206/solar-tank-monitoring-system/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/Zendin110206/solar-tank-monitoring-system/compare/4bda023...v0.2.0
[0.1.0]: https://github.com/Zendin110206/solar-tank-monitoring-system/tree/4bda023

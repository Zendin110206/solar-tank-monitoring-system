# Firmware v2: mengirim hanya bila perlu

[English](../firmware-v2.md) | **Bahasa Indonesia**

> **Keadaan per 23 Desember 2026, versi program 2.3.0, di branch `dev` (belum dirilis).** Dicocokkan dengan kode di `firmware/templates/solartank-esp8266-ultrasonic-v2/`; tes dan simulasi 24 jamnya dijalankan ulang pada hari itu. Satu alat sungguhan bekerja dengan firmware v2 di server **uji**. Perangkat di lapangan masih memakai firmware v1.

Firmware adalah program yang berjalan di alat di atas tangki. Firmware v2 adalah yang lebih baru. Halaman ini menjelaskan apa yang dilakukannya, bagaimana pengaturannya, dan apa yang sudah terbukti. Rinciannya ada di halaman lain:

| Yang ingin diketahui                                                                                                   | Halaman                                                          |
| ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Bagaimana v2 mengenali server yang benar, berapa memori yang dibutuhkan, dan apa yang terjadi saat jaringan bermasalah | [Sambungan aman dan masalah jaringan](firmware-v2-connection.md) |
| Cara mendapat paket v2, dan cara mengganti firmware perangkat yang sudah aktif                                         | [Paket dan ganti firmware](firmware-v2-packages.md)              |
| Cara mengubah setelan dan memperbarui program dari jauh, dan cara memulihkan alat lewat kabel USB                      | [Pemeliharaan jarak jauh](firmware-v2-maintenance.md)            |
| Cara menandatangani program, dan siapa yang menyimpan kuncinya                                                         | [Program bertanda tangan dan kuncinya](firmware-v2-signing.md)   |
| Cara menguji dan mengompilasi v2, dan hasil simulasinya                                                                | [Tes, simulasi, dan kompilasi](firmware-v2-tests.md)             |

## Kenapa ada v2

Firmware v1 mengirim bacaan ke server setiap 20 detik, yaitu 4.320 kiriman per alat per hari.
Padahal hampir semua rentang lima menit tidak menunjukkan perubahan isi tangki yang berarti.
Kiriman sebanyak itu menghabiskan kuota layanan hosting.

v2 tetap **mengukur** tangki setiap 20 detik, tetapi hanya **mengirim** bila ada alasan. Server
tidak perlu diubah untuk ini, karena isi kirimannya sama persis dengan v1.

Templat v2 berdiri di samping templat v1, yang tetap dibekukan. Admin bisa memilih v2 saat menyetujui perangkat baru; pilihan bawaannya tetap v1. Perangkat yang sudah aktif bisa pindah ke v2 tanpa didaftarkan ulang.

## Sebelum → sesudah

| Hal                                        | v1                                                 | v2                                                                                                                                                                | Dampak                                                                          |
| ------------------------------------------ | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Mengukur                                   | Setiap putaran program (kira-kira 0,3 detik)       | Setiap 20 detik                                                                                                                                                   | Sama cepat untuk melihat perubahan, lebih ringan untuk alat                     |
| Mengirim                                   | Setiap 20 detik, 4.320 kali per hari               | Saat menyala, saat volume berubah, 5 menit setelah perubahan, dan tanda hidup tiap 2 menit                                                                        | Simulasi kondisi stabil: 720 kiriman per hari (83% lebih sedikit)               |
| Pengukuran valid                           | Cukup 1 dari 5 pantulan, diambil nilai tengah atas | Minimal 3 dari 5 pantulan, diambil median                                                                                                                         | Satu pantulan nyasar tidak bisa dikirim sebagai isi tangki                      |
| Pengukuran tidak valid                     | Tidak dikirim                                      | Tidak pernah dikirim                                                                                                                                              | Server lama tidak menerima jarak kosong (yang akan dibaca sebagai tangki penuh) |
| Kiriman gagal                              | Dibuang setelah 3 percobaan                        | Kiriman saat menyala dan kiriman perubahan disimpan di RAM, lalu dicoba lagi pada pengukuran berikutnya                                                           | Kejadian penting tidak hilang karena jaringan putus sebentar                    |
| Jaringan bermasalah                        | Wi-Fi ditunggu sampai 15 s, 3 percobaan beruntun   | Satu operasi jaringan per siklus ukur, tiap langkah dibatasi, percobaan ulang di siklus berikutnya                                                                | Pengukuran tetap tiap 20 detik, server mati tidak dihubungi terus-menerus       |
| Pengaturan lewat kabel serial              | Hanya sampai alat restart                          | Tersimpan setelah `SAVE`: Wi-Fi, ID dan kunci perangkat, alamat server, interval ukur, interval tanda hidup, dan ambang perubahan                                 | Tetap ada setelah listrik padam                                                 |
| Perawatan dari jauh                        | Tidak bisa                                         | Tiga setelan dan pembaruan program bertanda tangan lewat internet, untuk satu alat per perintah                                                                   | Perubahan kecil tidak butuh kunjungan ke lokasi                                 |
| Pembaruan program lewat Wi-Fi lokasi (OTA) | Sandi boleh kosong                                 | Sandi wajib (minimal 8 karakter) dan program harus bertanda tangan; tanpa `public.key` OTA mati                                                                   | Hanya program resmi yang bisa dipasang lewat Wi-Fi lokasi                       |
| Isi kiriman ke `/api/ingest`               | Kontrak v1                                         | Kolom, urutan, dan desimal sama persis                                                                                                                            | Server dan database tidak perlu diubah                                          |
| TLS (koneksi terenkripsi)                  | Tanpa memeriksa sertifikat server                  | Sertifikat server diperiksa terhadap tiga sertifikat akar; tanpa jam yang benar tidak mengirim                                                                    | Server palsu di jaringan lokasi tidak menerima bacaan dan kunci perangkat       |
| Buffer TLS                                 | 512 B, hanya untuk server yang mendukung MFLN      | 512 B bila server mendukung rekaman kecil, 6 KB bila tidak (ditanyakan sekali per alamat); lebih besar hanya bila server memang mengirim rekaman yang lebih besar | Bisa tersambung juga ke server tanpa rekaman kecil, misalnya tunnel HTTPS       |

## Kapan v2 mengirim

```mermaid
stateDiagram-v2
  state "Menunggu pengukuran valid" as WAIT
  state "Memantau" as WATCH
  state "Mode cepat" as FAST
  [*] --> WAIT: alat menyala
  WAIT --> WATCH: kirim BOOT (gagal = coba lagi)
  WATCH --> WATCH: tanda hidup tiap 2 menit (HEARTBEAT)
  WATCH --> FAST: volume lewat ambang 3x berturut-turut, kirim CHANGE
  FAST --> FAST: kirim setiap pengukuran (FAST)
  FAST --> WATCH: 5 menit berlalu
```

Penjelasan sederhana:

1. **BOOT.** Begitu ada pengukuran valid pertama setelah alat menyala (listrik kembali, genset
   berpindah, atau alat restart), v2 langsung mengirim.
2. **CHANGE.** Volume dibandingkan dengan volume pada kiriman sukses terakhir. Bila selisihnya
   sama dengan ambang atau lebih pada 3 pengukuran valid berturut-turut ke arah yang sama, v2
   mengirim. Dengan ukur tiap 20 detik, perubahan terkirim sekitar 40 detik setelah pertama
   terlihat.
3. **FAST.** Setelah CHANGE terkirim, setiap pengukuran ikut dikirim selama 5 menit, supaya
   pengisian atau pengurasan tampil sebagai kurva yang halus.
4. **HEARTBEAT.** Bila tidak ada kiriman sukses selama 2 menit, v2 mengirim bacaan biasa supaya
   server tahu alat masih hidup. Perubahan pelan (misalnya genset menguras tangki sedikit demi
   sedikit) ikut terbawa di kiriman ini.

Aturan pengaman:

- Pengukuran yang tidak valid tidak pernah dikirim, termasuk saat tanda hidup sudah waktunya.
  Bila sensor rusak terus, alat diam. Situs web lalu menampilkannya terlambat dan kemudian offline. Dashboard
  utama hanya mengenal online dan offline, jadi alat yang terlambat sudah tampil offline di sana.
- Kiriman BOOT atau CHANGE yang belum terkirim (gagal, ditahan, atau menunggu giliran percobaan
  ulang) dicoba lagi pada pengukuran valid berikutnya, dengan angka terbaru. Tanda hidup yang
  belum terkirim otomatis dicoba lagi karena waktunya belum diperbarui. Kiriman FAST yang gagal
  tidak diulang; pengukuran berikutnya mengirim angka yang lebih baru.

## Pengaturan dan nilai bawaan

Semua nilai bawaan ada di satu berkas, `ftm_v2_config.h`. Setiap nilai bisa ditimpa dengan
`#define` sebelum kompilasi.

| Pengaturan                             | Bawaan       | Alasan                                                                                                                                             |
| -------------------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SOLARTANK_SAMPLE_INTERVAL_MS`         | 20.000 ms    | Sama dengan v1, perubahan tetap cepat terlihat                                                                                                     |
| `SOLARTANK_HEARTBEAT_INTERVAL_MS`      | 120.000 ms   | Setiap kotak ringkasan 5 menit di server tetap terisi minimal dua bacaan                                                                           |
| `SOLARTANK_FAST_MODE_DURATION_MS`      | 300.000 ms   | Cukup untuk pengisian ulang biasa                                                                                                                  |
| `SOLARTANK_CHANGE_CONFIRM_COUNT`       | 3            | Riak sensor tidak dianggap perubahan                                                                                                               |
| `SOLARTANK_CHANGE_PERCENT_OF_CAPACITY` | 3%           | Bagian pertama aturan ambang                                                                                                                       |
| `SOLARTANK_CHANGE_MIN_HEIGHT_CM`       | 1,5 cm       | Bagian kedua aturan ambang: riak sensor sekitar 1 cm dan pengaruh suhu bisa sampai sekitar 1,5 cm                                                  |
| `SOLARTANK_CHANGE_THRESHOLD_LITER`     | 0 (otomatis) | Isi angka liter untuk memaksa ambang tertentu                                                                                                      |
| `SOLARTANK_ECHO_SAMPLES`               | 5            | Jumlah pantulan per pengukuran                                                                                                                     |
| `SOLARTANK_ECHO_MIN_VALID`             | 3            | Minimal pantulan valid agar pengukuran valid                                                                                                       |
| `SOLARTANK_DNS_TIMEOUT_MS`             | 2.000 ms     | Batas mencari alamat IP server                                                                                                                     |
| `SOLARTANK_HTTP_STEP_TIMEOUT_MS`       | 5.000 ms     | Batas tiap langkah: sambung, kirim, tunggu jawaban, dan baca jawaban (v1: 15.000 ms). Jabat tangan TLS punya batas tetap 15.000 ms di core ESP8266 |
| `SOLARTANK_WIFI_RETRY_INTERVAL_MS`     | 30.000 ms    | Selang paling pendek antara dua kali memulai sambung ulang Wi-Fi                                                                                   |
| `SOLARTANK_TLS_INSECURE_LAB`           | 0            | Saklar lab: 1 = https tanpa pemeriksaan sertifikat. Jangan dipakai untuk alat lapangan                                                             |
| `SOLARTANK_CLOCK_MIN_EPOCH`            | 1796083200   | Jam alat dianggap benar setelah 1 Desember 2026 (angka ini dalam detik sejak 1970)                                                                 |
| `SOLARTANK_TLS_FULL_RECEIVE_BUFFER`    | 6.144 B      | Buffer terima untuk server tanpa rekaman TLS kecil; alat naik sendiri ke 16 KB bila server mengirim rekaman yang lebih besar                       |
| `SOLARTANK_TLS_HEAP_RESERVE_BYTES`     | 4.096 B      | Sisa memori yang harus tetap ada di luar kebutuhan TLS sebelum koneksi dimulai                                                                     |

Ambang perubahan otomatis adalah nilai terbesar dari 3% kapasitas dan volume setara tinggi
cairan 1,5 cm di bagian tangki yang paling lebar. Contoh:

| Tangki                                          | 3% kapasitas | 1,5 cm | Ambang         |
| ----------------------------------------------- | ------------ | ------ | -------------- |
| Balok 150 × 80 × 100 cm (1.200 L, 12 L per cm)  | 36 L         | 18 L   | 36 L (3 cm)    |
| Harian 97 × 50 × 50 cm (242,5 L, 4,85 L per cm) | 7,3 L        | 7,3 L  | 7,3 L (1,5 cm) |
| Silinder rebah Ø150 × 283 cm (5.000 L)          | 150 L        | 63,7 L | 150 L          |

Sebagian nilai juga bisa diubah lewat kabel serial, lalu disimpan di LittleFS (penyimpanan berkas kecil di dalam ESP8266) dengan `SAVE`. Nilai tersimpan dipakai setelah restart. Bila berkasnya rusak atau nilainya di luar batas, v2 kembali ke nilai kompilasi. Tiga nilai juga bisa diubah [dari jauh](firmware-v2-maintenance.md#setelan-jarak-jauh).

## Perintah serial (115200 baud)

| Perintah            | Fungsi                                                                                            | Tersimpan setelah restart |
| ------------------- | ------------------------------------------------------------------------------------------------- | ------------------------- |
| `SHOW`              | Tampilkan pengaturan; kata sandi dan kunci perangkat disamarkan                                   | —                         |
| `WIFI <ssid>`       | Ganti nama Wi-Fi                                                                                  | Ya, setelah `SAVE`        |
| `PASS <password>`   | Ganti kata sandi Wi-Fi                                                                            | Ya, setelah `SAVE`        |
| `DEVICE <id>`       | Ganti ID perangkat                                                                                | Ya, setelah `SAVE`        |
| `KEY <device-key>`  | Ganti kunci perangkat                                                                             | Ya, setelah `SAVE`        |
| `API <alamat>`      | Ganti alamat server; `/api/ingest` ditambahkan bila belum ada                                     | Ya, setelah `SAVE`        |
| `SAMPLE <detik>`    | Interval ukur, 5–300 detik, paling besar setengah tanda hidup                                     | Ya, setelah `SAVE`        |
| `HEARTBEAT <detik>` | Interval tanda hidup, 30–600 detik, minimal 2 × interval ukur                                     | Ya, setelah `SAVE`        |
| `CHANGE <liter>`    | Ambang perubahan; 0 = otomatis                                                                    | Ya, setelah `SAVE`        |
| `SAVE`              | Simpan semua nilai di atas di alat                                                                | —                         |
| `RESET-CONFIG`      | Hapus setelan tersimpan dan kembali ke nilai kompilasi. Wi-Fi, ID, kunci, dan alamat server tetap | —                         |

Sampai versi 2.1.0, Wi-Fi, ID, dan kunci belum bisa disimpan. Sejak 2.2.0 keempatnya (dengan alamat server) disebut [identitas alat](firmware-v2-maintenance.md#identitas-alat-yang-bertahan-setelah-pembaruan).

## Yang sudah terbukti di alat sungguhan

Semua aturan v2 dibuktikan dengan tes dan simulasi di komputer ([hasilnya](firmware-v2-tests.md)). Pada 22 Desember 2026 satu alat sungguhan mulai bekerja dengan v2 di server uji. Satu alat selama satu hari bukan bukti yang cukup untuk lapangan.

| Topik                        | Terbukti dengan satu alat                                                                                                                                                                                                                                                            | Belum terbukti di alat                                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Sambungan aman               | Tersambung ke alamat HTTPS server uji dengan pemeriksaan sertifikat menyala, dan bacaannya diterima                                                                                                                                                                                  | Server dengan sertifikat lain ditolak; kiriman ditahan selama jam belum disetel; lama jabat tangan TLS |
| Aturan kirim                 | Tanda hidup kira-kira setiap 2 menit. Saat isinya berubah, kiriman kira-kira setiap 20 detik selama sekitar 5 menit                                                                                                                                                                  | Kerja berminggu-minggu di tangki sungguhan                                                             |
| Setelan jarak jauh           | Setelan baru diambil dari server, disimpan di alat, dan dilaporkan kembali                                                                                                                                                                                                           | —                                                                                                      |
| Pembaruan lewat internet     | Satu pembaruan bertanda tangan terpasang. Wi-Fi, kunci, setelan, dan riwayatnya tetap ada. Programnya datang dalam 130 potongan; 16 di antaranya harus diminta lagi, dan unduhannya berlanjut dari tempat ia berhenti. Lamanya lebih dari tiga jam, karena sambungannya lama terdiam | Pembaruan lewat sambungan yang lemah; listrik padam saat mengunduh atau menulis berkas                 |
| Memori                       | Cukup untuk pembaruan itu, dengan potongan yang lebih kecil dari bawaannya (4.096 byte, bukan 8.192)                                                                                                                                                                                 | Angka memori bebas di alat; pembaruan dengan pengaturan bawaan                                         |
| Pembaruan lewat Wi-Fi lokasi | —                                                                                                                                                                                                                                                                                    | Program bertanda tangan yang dipasang dengan cara ini                                                  |
| Ganti firmware               | —                                                                                                                                                                                                                                                                                    | Memindahkan alat dari v1 ke v2 dengan paket dari dashboard                                             |
| Kestabilan                   | Alat tersambung lagi dengan sendirinya setelah sambungannya terputus                                                                                                                                                                                                                 | Kestabilan jangka panjang                                                                              |

Server juga menolak program yang tanda tangannya salah. Itu dicoba di server uji pada hari yang sama.

## Syarat sebelum alat dipasangi v2

Firmware v2 **belum boleh dipasang di alat lapangan** sampai tiga syarat ini terpenuhi:

1. **Pemeriksaan sertifikat terbukti di alat.** Sambungan ke alamat server uji sudah berhasil. Yang masih harus dibuktikan di alat: server dengan sertifikat lain ditolak, kiriman ditahan selama jam belum disetel, dan memorinya cukup (lihat [sambungan aman](firmware-v2-connection.md)).
2. **Uji meja dengan alat sungguhan lulus**: sensor, Wi-Fi, listrik padam, penyimpanan LittleFS, TLS, dan pembaruan program. Program bertanda tangan harus diterima; program tanpa tanda tangan atau dengan kunci lain harus ditolak.
3. **Interval tersimpan di daftar perangkat sudah 120 detik** untuk alat itu (lihat di bawah). Untuk perangkat baru yang disetujui dengan firmware v2, dan untuk perangkat aktif yang pindah ke v2 lewat paket ganti firmware, server mengisinya otomatis.

Dashboard menentukan status alat dari `expected_report_interval_sec` yang **tersimpan di daftar perangkat** (tabel `monitoring_devices`), bukan dari isi kiriman. Nilai itu diisi saat pengajuan perangkat disetujui: 120 detik dari templat firmware v2, atau 20 detik dari profil perangkat keras untuk v1. Aturannya ada di `src/features/monitoring/domain/status.ts`: online sampai 2 × interval (paling sedikit 2 menit), terlambat sampai 4 × interval (paling sedikit 5 menit), lalu offline.

| Interval tersimpan   | Online    | Terlambat | Offline   |
| -------------------- | --------- | --------- | --------- |
| 20 detik (untuk v1)  | ≤ 2 menit | ≤ 5 menit | > 5 menit |
| 120 detik (untuk v2) | ≤ 4 menit | ≤ 8 menit | > 8 menit |

Dengan nilai 20 detik, alat v2 yang sehat akan sering tampil terlambat, karena satu tanda hidup yang terlewat sudah lebih lama dari 2 menit. Perangkat baru yang disetujui dengan firmware v2 langsung disimpan dengan 120 detik. Perangkat aktif yang pindah ke v2 mendapat 120 detik pada kiriman pertama firmware barunya ([aturan interval](firmware-v2-packages.md#aturan-interval-lapor)).

## Batas yang diketahui

- **Pembaruan jarak jauh butuh lebih banyak memori daripada bacaan.** Bila server tidak mendukung rekaman TLS kecil, satu pembaruan butuh 25.826 byte memori bebas. Menurut perhitungan, program ini menyisakan paling banyak sekitar 34.500 byte, jadi pembaruannya muat; angka sebenarnya harus diukur di alat. Bila memorinya tidak cukup, pembaruan tidak dimulai dan bacaan tetap berjalan. Alat yang dipasang dengan program 2.2.0 dan pengaturan bawaannya tidak punya cukup memori untuk pembaruan: baca dulu [Memori untuk pembaruan](firmware-v2-maintenance.md#memori-untuk-pembaruan).
- **Alat yang masih menjalankan 2.2.0 tidak memeriksa semua hal sebelum memasang pembaruan.** Sejak versi 2.3.0 program menolak pembaruan bila Wi-Fi dan kunci alat tidak bisa dibaca ulang dari penyimpanannya, atau bila program barunya dibuat dengan Flash Size lain. Program 2.2.0 belum memeriksa dua hal itu. [Baca dulu](firmware-v2-maintenance.md#periksa-sebelum-mengirim-pembaruan) sebelum mengirim pembaruan ke alat seperti itu.
- **Program yang rusak setelah terpasang** hanya bisa dipulihkan lewat kabel USB. ESP8266 tidak bisa kembali sendiri ke program lama.
- **Pencabutan sertifikat tidak diperiksa.** Pustaka TLS di ESP8266 tidak mendukung daftar pencabutan (CRL/OCSP). Sertifikat server yang dicabut tetapi belum kedaluwarsa masih diterima sampai masa berlakunya habis.
- **Jam dari NTP tidak terautentikasi.** Orang di jaringan lokasi bisa memberi jam palsu. Akibatnya alat menolak mengirim, atau menerima sertifikat yang sudah kedaluwarsa. Sertifikat itu tetap harus berujung di sertifikat akar yang dipercaya dan cocok dengan nama server.
- **Tanya ukuran rekaman TLS butuh satu koneksi tambahan** ke setiap alamat server: sekali setelah alat menyala, dan lagi setelah kiriman gagal.
- **Dukungan rekaman kecil di Vercel hanya disimpulkan**, dari v1 yang sudah berjalan di sana dengan buffer 512 byte. Uji di alat harus memastikannya.
- **Memori bebas belum diukur di alat.** Satu kiriman bacaan ke server tanpa rekaman kecil butuh sekitar 18 KB memori bebas, atau sekitar 28 KB bila server itu mengirim rekaman yang sangat besar. Bila tidak cukup, kiriman ditahan, dan alat tidak berhenti.
- **Hanya tiga setelan yang bisa diubah dari jauh**: interval ukur, interval tanda hidup, dan ambang perubahan. Alamat server, Wi-Fi, ID, dan kunci tetap lewat kabel serial atau kompilasi ulang ([pemeliharaan jarak jauh](firmware-v2-maintenance.md)).
- **Kiriman yang gagal tidak disimpan di berkas**, karena server belum menyimpan bacaan susulan dengan benar ([kenapa belum ada antrean kiriman](firmware-v2-connection.md#kenapa-belum-ada-antrean-kiriman)). Selama server mati, hanya kiriman BOOT atau CHANGE terakhir yang diingat (di RAM, dengan angka terbaru). Tanda hidup yang terlewat tidak dikirim ulang, dan semuanya hilang bila listrik padam sebelum terkirim.
- **Lama jabat tangan TLS belum diukur di alat.** Batasnya 15 detik. Alat di uji butuh sekitar 5 sampai 10 detik untuk satu kiriman lengkap. Serial menampilkan kedua angkanya. Server yang butuh lebih dari 5 detik untuk menjawab setelah jabat tangan dianggap gagal.
- **Pindah ke alamat server yang lain belum terbukti di alat.** Sejak versi 2.3.0 alat menyimpan semua alamat server dan mencoba yang berikutnya setelah dua kali gagal berturut-turut ([Beberapa alamat untuk satu server](firmware-v2-connection.md#beberapa-alamat-untuk-satu-server)). Ini dibuktikan dengan tes dan dalam simulasi. Server yang hanya punya satu alamat tetap bisa tidak terjangkau.
- **Selama satu operasi jaringan, pembaruan lewat Wi-Fi lokasi, halaman lokal, dan perintah serial menunggu** (paling lama 37 detik pada server yang menahan setiap langkah, biasanya sekitar 5 sampai 10 detik).
- Tegangan baterai tetap dikirim 3,70 V dan kecepatan suara tetap 29,1 µs per cm, sama dengan v1.
- RSSI dibaca sekali per kiriman dan dipakai untuk ketiga kolom RSSI. Di v1 nilainya dibaca tiga kali, jadi bisa sedikit berbeda antarkolom.

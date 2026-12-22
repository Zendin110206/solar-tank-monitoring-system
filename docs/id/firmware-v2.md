# Firmware v2: hemat kirim

Per 21 Desember 2026. Templat firmware v2 ada di
`firmware/templates/solartank-esp8266-ultrasonic-v2/`, di samping v1 yang tetap dibekukan.
Admin bisa memilih firmware v2 saat menyetujui perangkat baru, dan server membuat paket v2
lengkap (lihat [Paket v2 dari dashboard](firmware-v2-packages.md#paket-v2-dari-dashboard)). Pilihan bawaan tetap v1.
Perangkat yang sudah aktif bisa dipindah ke v2 tanpa didaftarkan ulang (lihat
[Ganti firmware perangkat yang sudah aktif](firmware-v2-packages.md#ganti-firmware-perangkat-yang-sudah-aktif)).
v2 sudah dikompilasi dan diuji di komputer. Pada 22 Desember 2026 ESP8266 sungguhan pertama dengan v2
tersambung ke server uji. Bacaannya diterima, alat itu memakai setelan baru yang dikirim lewat
internet, dan memasang satu pembaruan program bertanda tangan. Pembaruan itu butuh lebih dari tiga
jam, karena sambungannya lama terdiam. **Belum terbukti di alat sungguhan:** pemakaian memori,
pembaruan lewat sambungan yang lemah, dan kestabilan jangka panjang. Kalimat "belum diuji di alat" dan
"belum terbukti" di bagian lain dokumen ini ditulis sebelum tanggal itu.

Sejak 20 Desember 2026, v2 juga **memeriksa sertifikat server** sebelum mengirim lewat
`https://` (lihat [Pemeriksaan sertifikat server](firmware-v2-connection.md#pemeriksaan-sertifikat-server-tls)), dan
pembaruan program lewat Wi-Fi hanya menerima **program bertanda tangan** (lihat
[Pembaruan program lewat jaringan](firmware-v2-signing.md#pembaruan-program-lewat-jaringan-ota-bertanda-tangan)).

Juga sejak 20 Desember 2026, pengukuran **tetap berjalan tiap 20 detik** walau Wi-Fi putus atau
server lambat, macet, atau mati (lihat [Saat jaringan bermasalah](firmware-v2-connection.md#saat-jaringan-bermasalah)).
Bacaan yang gagal terkirim **tidak** disimpan untuk dikirim belakangan, karena server sekarang
belum menyimpan bacaan susulan dengan benar (lihat
[Kenapa belum ada antrean kiriman](firmware-v2-connection.md#kenapa-belum-ada-antrean-kiriman)).

## Kenapa ada v2

Firmware v1 mengirim bacaan ke server setiap 20 detik, yaitu 4.320 kiriman per alat per hari.
Padahal hampir semua rentang lima menit tidak menunjukkan perubahan isi tangki yang berarti.
Kiriman sebanyak itu menghabiskan kuota layanan hosting.

v2 tetap **mengukur** tangki setiap 20 detik, tetapi hanya **mengirim** bila ada alasan. Server
tidak perlu diubah, karena isi kirimannya sama persis dengan v1.

## Sebelum → sesudah

| Hal                                        | v1                                                 | v2                                                                                                      | Dampak                                                                          |
| ------------------------------------------ | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Mengukur                                   | Setiap putaran program (kira-kira 0,3 detik)       | Setiap 20 detik                                                                                         | Sama cepat untuk melihat perubahan, lebih ringan untuk alat                     |
| Mengirim                                   | Setiap 20 detik, 4.320 kali per hari               | Saat menyala, saat volume berubah, 5 menit setelah perubahan, dan tanda hidup tiap 2 menit              | Simulasi kondisi stabil: 720 kiriman per hari (83% lebih sedikit)               |
| Pengukuran valid                           | Cukup 1 dari 5 pantulan, diambil nilai tengah atas | Minimal 3 dari 5 pantulan, diambil median                                                               | Satu pantulan nyasar tidak bisa dikirim sebagai isi tangki                      |
| Pengukuran tidak valid                     | Tidak dikirim                                      | Tidak pernah dikirim                                                                                    | Server lama tidak menerima jarak kosong (yang akan dibaca sebagai tangki penuh) |
| Kiriman gagal                              | Dibuang setelah 3 percobaan                        | Kiriman saat menyala dan kiriman perubahan disimpan di RAM, lalu dicoba lagi pada pengukuran berikutnya | Kejadian penting tidak hilang karena jaringan putus sebentar                    |
| Jaringan bermasalah                        | Wi-Fi ditunggu sampai 15 s, 3 percobaan beruntun   | Satu operasi jaringan per siklus ukur, tiap langkah dibatasi, percobaan ulang di siklus berikutnya      | Pengukuran tetap tiap 20 detik, server mati tidak dihubungi terus-menerus       |
| Pengaturan lewat kabel serial              | Hanya sampai alat restart                          | Alamat server, interval ukur, interval tanda hidup, dan ambang perubahan bisa disimpan (`SAVE`)         | Tetap ada setelah listrik padam                                                 |
| Pembaruan program lewat Wi-Fi lokasi (OTA) | Sandi boleh kosong                                 | Sandi wajib (minimal 8 karakter) dan program harus bertanda tangan; tanpa `public.key` OTA mati         | Hanya program resmi yang bisa dipasang lewat Wi-Fi lokasi                       |
| Isi kiriman ke `/api/ingest`               | Kontrak v1                                         | Kolom, urutan, dan desimal sama persis                                                                  | Server dan database tidak perlu diubah                                          |
| TLS (koneksi terenkripsi)                  | Tanpa memeriksa sertifikat server                  | Sertifikat server diperiksa terhadap tiga sertifikat akar; tanpa jam yang benar tidak mengirim          | Server palsu di jaringan lokasi tidak menerima bacaan dan kunci perangkat       |
| Buffer TLS                                 | 512 B, hanya untuk server yang mendukung MFLN      | 512 B bila server mendukung rekaman kecil, 16 KB bila tidak (ditanyakan sekali per alamat)              | Bisa tersambung juga ke server tanpa rekaman kecil, misalnya tunnel HTTPS       |

## Kapan v2 mengirim

```mermaid
stateDiagram-v2
  [*] --> MenungguUkurValid: alat menyala
  MenungguUkurValid --> Pantau: kirim BOOT (gagal = coba lagi)
  Pantau --> Pantau: tanda hidup tiap 2 menit (HEARTBEAT)
  Pantau --> ModeCepat: volume lewat ambang 3x berturut-turut, kirim CHANGE
  ModeCepat --> ModeCepat: kirim tiap pengukuran (FAST)
  ModeCepat --> Pantau: 5 menit berlalu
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
  Bila sensor rusak terus, alat diam dan dashboard menampilkannya terlambat lalu offline.
- Kiriman BOOT atau CHANGE yang belum terkirim (gagal, ditahan, atau menunggu giliran percobaan
  ulang) dicoba lagi pada pengukuran valid berikutnya, dengan angka terbaru. Tanda hidup yang
  belum terkirim otomatis dicoba lagi karena waktunya belum diperbarui. Kiriman FAST yang gagal
  tidak diulang; pengukuran berikutnya mengirim angka yang lebih baru.

## Pengaturan dan nilai bawaan

Semua nilai bawaan ada di satu berkas, `ftm_v2_config.h`. Setiap nilai bisa ditimpa dengan
`#define` sebelum kompilasi.

| Pengaturan                             | Bawaan       | Alasan                                                                                            |
| -------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------- |
| `SOLARTANK_SAMPLE_INTERVAL_MS`         | 20.000 ms    | Sama dengan v1, perubahan tetap cepat terlihat                                                    |
| `SOLARTANK_HEARTBEAT_INTERVAL_MS`      | 120.000 ms   | Setiap kotak ringkasan 5 menit di server tetap terisi minimal dua bacaan                          |
| `SOLARTANK_FAST_MODE_DURATION_MS`      | 300.000 ms   | Cukup untuk pengisian ulang biasa                                                                 |
| `SOLARTANK_CHANGE_CONFIRM_COUNT`       | 3            | Riak sensor tidak dianggap perubahan                                                              |
| `SOLARTANK_CHANGE_PERCENT_OF_CAPACITY` | 3%           | Bagian pertama aturan ambang                                                                      |
| `SOLARTANK_CHANGE_MIN_HEIGHT_CM`       | 1,5 cm       | Bagian kedua aturan ambang: riak sensor sekitar 1 cm dan pengaruh suhu bisa sampai sekitar 1,5 cm |
| `SOLARTANK_CHANGE_THRESHOLD_LITER`     | 0 (otomatis) | Isi angka liter untuk memaksa ambang tertentu                                                     |
| `SOLARTANK_ECHO_SAMPLES`               | 5            | Jumlah pantulan per pengukuran                                                                    |
| `SOLARTANK_ECHO_MIN_VALID`             | 3            | Minimal pantulan valid agar pengukuran valid                                                      |
| `SOLARTANK_DNS_TIMEOUT_MS`             | 2.000 ms     | Batas mencari alamat IP server sebelum setiap koneksi                                             |
| `SOLARTANK_HTTP_STEP_TIMEOUT_MS`       | 5.000 ms     | Batas setiap langkah sambung, TLS, kirim, dan tunggu jawaban (v1: 15.000 ms)                      |
| `SOLARTANK_WIFI_RETRY_INTERVAL_MS`     | 30.000 ms    | Selang paling pendek antara dua kali memulai sambung ulang Wi-Fi                                  |
| `SOLARTANK_TLS_INSECURE_LAB`           | 0            | Saklar lab: 1 = https tanpa pemeriksaan sertifikat. Jangan dipakai untuk alat lapangan            |
| `SOLARTANK_CLOCK_MIN_EPOCH`            | 1796083200   | Jam alat dianggap benar setelah 1 Desember 2026 (angka ini dalam detik sejak 1970)                |
| `SOLARTANK_TLS_FULL_RECEIVE_BUFFER`    | 16.384 B     | Buffer terima untuk server tanpa rekaman TLS kecil                                                |
| `SOLARTANK_TLS_HEAP_RESERVE_BYTES`     | 4.096 B      | Sisa memori yang harus tetap ada di luar kebutuhan TLS sebelum koneksi dimulai                    |

Ambang perubahan otomatis adalah nilai terbesar dari 3% kapasitas dan volume setara tinggi
cairan 1,5 cm di bagian tangki yang paling lebar. Contoh:

| Tangki                                          | 3% kapasitas | 1,5 cm | Ambang         |
| ----------------------------------------------- | ------------ | ------ | -------------- |
| Balok 150 × 80 × 100 cm (1.200 L, 12 L per cm)  | 36 L         | 18 L   | 36 L (3 cm)    |
| Harian 97 × 50 × 50 cm (242,5 L, 4,85 L per cm) | 7,3 L        | 7,3 L  | 7,3 L (1,5 cm) |
| Silinder rebah Ø150 × 283 cm (5.000 L)          | 150 L        | 63,7 L | 150 L          |

Alamat server, interval ukur, interval tanda hidup, dan ambang perubahan juga bisa diubah lewat
kabel serial, lalu disimpan di LittleFS (penyimpanan berkas kecil di dalam ESP8266) dengan
`SAVE`. Nilai tersimpan dipakai setelah restart. Bila berkasnya rusak atau nilainya di luar
batas, v2 kembali ke nilai kompilasi.

## Perintah serial (115200 baud)

| Perintah            | Fungsi                                                              | Tersimpan setelah restart |
| ------------------- | ------------------------------------------------------------------- | ------------------------- |
| `SHOW`              | Tampilkan pengaturan; kata sandi dan kunci perangkat disamarkan     | —                         |
| `WIFI <ssid>`       | Ganti nama Wi-Fi                                                    | Tidak (sama dengan v1)    |
| `PASS <password>`   | Ganti kata sandi Wi-Fi                                              | Tidak (sama dengan v1)    |
| `DEVICE <id>`       | Ganti ID perangkat                                                  | Tidak (sama dengan v1)    |
| `KEY <device-key>`  | Ganti kunci perangkat                                               | Tidak (sama dengan v1)    |
| `API <alamat>`      | Ganti alamat server; `/api/ingest` ditambahkan bila belum ada       | Ya, setelah `SAVE`        |
| `SAMPLE <detik>`    | Interval ukur, 5–300 detik, tidak lebih dari tanda hidup            | Ya, setelah `SAVE`        |
| `HEARTBEAT <detik>` | Interval tanda hidup, 30–600 detik, tidak kurang dari interval ukur | Ya, setelah `SAVE`        |
| `CHANGE <liter>`    | Ambang perubahan; 0 = otomatis                                      | Ya, setelah `SAVE`        |
| `SAVE`              | Simpan empat nilai di atas ke LittleFS                              | —                         |
| `RESET-CONFIG`      | Hapus simpanan, kembali ke nilai kompilasi                          | —                         |

## Syarat sebelum alat dipasangi v2

Firmware v2 **belum boleh dipasang di alat lapangan** sampai tiga syarat ini terpenuhi:

1. **Pemeriksaan sertifikat TLS: sudah ada di kode, belum diuji di alat.** Uji meja harus
   membuktikan koneksi ke alamat server sungguhan berhasil, server dengan sertifikat lain
   ditolak, kiriman ditahan selama jam belum disetel, dan memori cukup (lihat bagian
   pemeriksaan sertifikat).
2. **Uji meja dengan alat sungguhan lulus** (sensor, Wi-Fi, listrik padam, LittleFS, TLS, dan
   OTA: program bertanda tangan diterima, program tanpa tanda tangan atau dengan kunci lain
   ditolak).
3. **Interval tersimpan di daftar perangkat sudah 120 detik** untuk alat itu (lihat di bawah). Untuk
   perangkat baru yang disetujui dengan firmware v2, dan untuk perangkat aktif yang pindah ke v2
   lewat paket ganti firmware, server mengisinya otomatis.

Dashboard menentukan status alat dari `expected_report_interval_sec` yang **tersimpan di daftar
perangkat** (tabel `monitoring_devices`), bukan dari isi kiriman. Nilai itu diisi saat pengajuan
perangkat disetujui, dari profil perangkat keras (20 detik). Aturan di
`src/features/monitoring/domain/status.ts`: online sampai 2 × interval, terlambat sampai
4 × interval, lalu offline.

| Interval tersimpan   | Online      | Terlambat   | Offline     |
| -------------------- | ----------- | ----------- | ----------- |
| 20 detik (sekarang)  | ≤ 40 detik  | ≤ 80 detik  | > 80 detik  |
| 120 detik (untuk v2) | ≤ 240 detik | ≤ 480 detik | > 480 detik |

Dengan nilai 20 detik, alat v2 yang sehat akan tampil offline di antara dua tanda hidup.
Perangkat baru yang disetujui dengan firmware v2 langsung disimpan dengan 120 detik. Perangkat
aktif yang pindah ke v2 mendapat 120 detik pada kiriman pertama firmware barunya (lihat aturan
interval di atas).

## Batas yang diketahui

- **OTA bertanda tangan belum diuji di alat.** Format tanda tangan dan aturan pemeriksaannya
  dibuktikan di komputer dengan program ESP8266 hasil kompilasi, tetapi pemasangan sungguhan
  lewat Wi-Fi baru dibuktikan di uji meja.
- **Pemeriksaan sertifikat belum diuji di alat.** Semua bukti di atas berasal dari kompilasi, tes
  di komputer, dan bukti cara kerja dengan Node.js.
- **Pencabutan sertifikat tidak diperiksa.** Pustaka TLS di ESP8266 tidak mendukung daftar
  pencabutan (CRL/OCSP). Sertifikat server yang dicabut tetapi belum kedaluwarsa masih diterima
  sampai masa berlakunya habis.
- **Jam dari NTP tidak terautentikasi.** Orang di jaringan lokasi bisa memberi jam palsu.
  Akibatnya alat menolak mengirim, atau menerima sertifikat yang sudah kedaluwarsa. Sertifikat
  itu tetap harus berujung di sertifikat akar yang dipercaya dan cocok dengan nama server.
- **Tanya ukuran rekaman TLS butuh satu koneksi tambahan** ke setiap alamat server: sekali
  setelah alat menyala, dan lagi setelah kiriman gagal.
- **Dukungan rekaman kecil di Vercel hanya disimpulkan**, dari v1 yang sudah berjalan dengan
  buffer 512 B. Uji meja harus memastikannya.
- **Memori untuk server tanpa rekaman kecil ketat.** Koneksi seperti itu butuh sekitar 28 KB
  memori bebas. Bila tidak cukup, kiriman ditahan, bukan alat berhenti. Angka sebenarnya harus
  diukur di alat.
- **Konfigurasi jarak jauh hanya tiga setelan.** Interval ukur, interval tanda hidup, dan ambang
  perubahan bisa diubah dari jauh; alamat server, Wi-Fi, ID, dan kunci tetap lewat kabel serial
  atau kompilasi ulang (lihat [Pemeliharaan jarak jauh](firmware-v2-maintenance.md#pemeliharaan-jarak-jauh)).
- **Belum ada penyimpanan kiriman di berkas**, karena server belum menyimpan bacaan susulan dengan
  benar (lihat [Kenapa belum ada antrean kiriman](firmware-v2-connection.md#kenapa-belum-ada-antrean-kiriman)). Selama
  server mati, hanya kiriman BOOT atau CHANGE terakhir yang diingat (di RAM, dengan angka terbaru).
  Tanda hidup yang terlewat tidak dikirim ulang, dan semuanya hilang bila listrik padam sebelum
  terkirim.
- **Batas 5 detik per langkah jaringan belum diukur di alat.** Bila jabat tangan TLS di ESP8266
  ternyata lebih lama, kiriman https gagal terus sampai batasnya dinaikkan. Server yang butuh lebih
  dari 5 detik untuk menjawab juga dianggap gagal.
- **Cache DNS dianggap terisi.** Alat mencari alamat server sendiri (batas 2 detik) supaya pustaka
  TLS tidak perlu menunggu DNS sampai 10 detik. Bila cache DNS alat kosong lagi di antara dua
  langkah itu, satu percobaan bisa lebih lama dari angka terburuk di atas.
- **Selama satu operasi jaringan, OTA, halaman lokal, dan serial menunggu** (paling lama 27 detik
  pada server yang menahan setiap langkah, biasanya sekitar 2 detik).
- **Pembaruan lewat internet belum diuji di alat.** Program bertanda tangan untuk satu alat bisa
  dikirim dari jauh (lihat [Pemeliharaan jarak jauh](firmware-v2-maintenance.md#pemeliharaan-jarak-jauh)); program yang
  rusak setelah terpasang hanya bisa dipulihkan lewat kabel USB.
- Tegangan baterai tetap dikirim 3,70 V dan kecepatan suara tetap 29,1 µs per cm, sama dengan
  v1.
- RSSI dibaca sekali per kiriman dan dipakai untuk ketiga kolom RSSI. Di v1 nilainya dibaca tiga
  kali, jadi bisa sedikit berbeda antarkolom.

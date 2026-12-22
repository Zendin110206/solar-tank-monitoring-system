# Firmware v2: tes, simulasi, dan kompilasi

## Menguji di komputer

```powershell
pnpm firmware:test
```

Butuh `g++` dan `openssl` (atau isi variabel `CXX` dan `OPENSSL`). Perintah ini:

- menjalankan tes logika penyaring pantulan, rumus tangki, aturan kirim, pengaturan, dan
  keamanan koneksi (mode koneksi, aturan jam, host dan port alamat, ukuran buffer TLS, cukup
  tidaknya memori, isi `trust_anchors.h`);
- mengambil fungsi asli firmware v1 dari templatnya, lalu membuktikan bahwa rumus tangki, alamat
  ingest, dan isi kiriman v2 sama persis dengan v1 untuk masukan yang sama;
- menjalankan tes jadwal ukur dan pemakaian jaringan (`network_schedule.h`: jadwal tetap, jarak
  percobaan ulang, urutan keputusan, rumus waktu terburuk, sambung ulang Wi-Fi);
- menjalankan simulasi 24 jam untuk empat belas keadaan, termasuk server mati, macet, lambat, dan
  Wi-Fi putus-sambung, dengan waktu yang berjalan sungguhan (operasi jaringan yang lama mendorong
  pengukuran berikutnya). Simulasi yang sama dijalankan juga dengan model firmware sebelumnya
  sebagai pembanding, lalu gagal bila target tidak terpenuhi, misalnya bila ada jadwal ukur yang
  terlewat;
- menjalankan bukti pemeriksaan sertifikat (`scripts/firmware-tls-proof.mjs`, tanpa internet):
  komentar setiap sertifikat akar cocok dengan isinya, perantara yang dipakai server sekarang
  memang ditandatangani akar itu, lalu server HTTPS lokal dengan CA uji sekali pakai ditolak oleh
  klien yang hanya memercayai akar asli (tanpa data terkirim) dan diterima oleh klien yang
  memercayai CA uji. Nama server yang salah dan sertifikat dari CA lain juga ditolak. Bagian
  terakhir ini membuktikan cara kerja pemeriksaan dengan TLS milik Node.js, **bukan** bukti
  perilaku ESP8266; perilaku di alat dibuktikan lewat uji meja.

Contoh payload hasil tes disimpan di `firmware/tests/fixtures/`. Tes server
(`src/features/monitoring/tests/ingest-firmware-v2-payload.test.ts`) mengirim contoh itu ke
`/api/ingest` dan memastikan baris yang tersimpan sama dengan kiriman v1. Tes integrasi
`ingest-late-reading.integration.test.ts` (MySQL lokal, `pnpm test:integration`) mengunci cara
server menyimpan bacaan yang datang terlambat (lihat
[Kenapa belum ada antrean kiriman](firmware-v2-connection.md#kenapa-belum-ada-antrean-kiriman)).

Hasil simulasi per 20 Desember 2026 (tangki balok 1.200 L; tangki harian 242,5 L memberi angka
kiriman yang sama). Angka ini berlaku untuk keadaan buatan di bawah, bukan janji untuk semua
keadaan lapangan. Riak sensor nyata yang lebih besar dari ±1 cm, atau isi tangki yang sering
berubah, menambah jumlah kiriman; angka lapangan baru diketahui dari uji alat. Lama setiap
operasi jaringan memakai anggapan yang ditulis di `firmware/tests/host/simulator_model.h`
(misalnya jabat tangan TLS 1,5 detik), bukan hasil ukur alat.

Kolom "kiriman sukses" menghitung kiriman yang diterima server. Tabel versi sebelumnya
menghitung kiriman yang dicoba, termasuk yang gagal, sehingga keadaan (g) dulu tertulis 757.

| Keadaan                                                              | Kiriman sukses per hari | Dibanding v1 | Catatan                                                                                                  |
| -------------------------------------------------------------------- | ----------------------- | ------------ | -------------------------------------------------------------------------------------------------------- |
| (a) Stabil, riak ±1 cm                                               | 720                     | −83,3%       | 1 BOOT + 719 tanda hidup                                                                                 |
| (b) Isi ulang +30% dalam 5 menit                                     | 732                     | −83,1%       | CHANGE 40 detik sejak terlihat, lalu 14 kiriman cepat                                                    |
| (c) Genset 4 jam, turun pelan                                        | 720                     | −83,3%       | Terbawa tanda hidup; selisih terbesar dengan kiriman terakhir 1 L                                        |
| (d) Turun mendadak −20% dalam 1 menit                                | 733                     | −83,0%       | CHANGE 40 detik sejak terlihat                                                                           |
| (e) 30% pantulan hilang + sensor buta 3 × 10 menit                   | 684                     | −84,2%       | 768 pengukuran tidak valid, 0 dikirim                                                                    |
| (f) Restart dua kali                                                 | 720                     | −83,3%       | BOOT dikirim lagi setiap kali                                                                            |
| (g) Server mati 10 menit saat isi ulang                              | 727                     | −83,2%       | CHANGE yang tertunda terkirim 22 detik setelah server hidup                                              |
| (h) Jam belum disetel 10 menit setelah menyala, isi ulang menit ke-4 | 715                     | −83,4%       | 30 kiriman ditahan tanpa koneksi; BOOT terkirim di detik ke-600 dengan isi terbaru, 0 perubahan terlewat |
| (i) Server mati 1 jam (tidak menjawab), isi ulang di tengahnya       | 701                     | −83,8%       | CHANGE terkirim 102 detik setelah server hidup                                                           |
| (j) Server macet 1 jam (menerima sambungan lalu diam)                | 701                     | −83,8%       | Sama dengan (i); setiap percobaan berhenti sekitar 5 detik                                               |
| (k) Server lambat 2 jam (jawab 3 detik, di bawah batas)              | 732                     | −83,1%       | Sama dengan normal; satu kiriman sekitar 5 detik                                                         |
| (l) Server lambat 1 jam (jawab 8 detik, di atas batas 5 detik)       | 701                     | −83,8%       | Semua kiriman selama itu gagal (v1 dan versi sebelumnya masih menunggu sampai 15 detik)                  |
| (m) Server menahan setiap langkah sampai batasnya selama 1 jam       | 725                     | −83,2%       | Setiap kiriman 27 detik; pengukuran terlambat paling lama 7,3 detik, tidak ada yang terlewat             |
| (n) Wi-Fi putus 1 menit setiap 3 menit selama 4 jam                  | 689                     | −84,1%       | Kiriman cepat di menit Wi-Fi putus tidak diulang; CHANGE terkirim begitu tersambung lagi                 |

Angka jaringan untuk keadaan yang sama, **sebelum** paket ini (model firmware 20 Desember 2026
pagi: tiga percobaan beruntun, batas 15 detik, Wi-Fi ditunggu) → **sesudah**:

| Keadaan | Percobaan HTTP per hari (gagal) | Tanya ukuran rekaman TLS | Pengukuran per hari | Jadwal ukur terlewat | Pengukuran terlambat paling lama | Perubahan terlihat → terkirim |
| ------- | ------------------------------- | ------------------------ | ------------------- | -------------------- | -------------------------------- | ----------------------------- |
| (a)     | 720 → 720 (0 → 0)               | 1 → 1                    | 4.320 → 4.320       | 0 → 0                | 0 → 0 detik                      | –                             |
| (g)     | 754 → 733 (27 → 6)              | 28 → 7                   | 4.299 → 4.320       | 18 → 0               | 47,8 → 0 detik                   | 582 detik                     |
| (i)     | 862 → 729 (160 → 28)            | 161 → 29                 | 4.194 → 4.320       | 106 → 0              | 47,8 → 0 detik                   | 2.462 detik                   |
| (j)     | 859 → 729 (158 → 28)            | 159 → 29                 | 4.193 → 4.320       | 105 → 0              | 48,4 → 0 detik                   | 2.462 detik                   |
| (l)     | 732 → 729 (0 → 28)              | 1 → 29                   | 4.320 → 4.320       | 0 → 0                | 0 → 0 detik                      | 2.462 detik                   |
| (m)     | 720 → 725 (0 → 0)               | 1 → 1                    | 4.223 → 4.320       | 90 → 0               | 65,3 → 7,3 detik                 | 67 detik                      |
| (n)     | 730 → 689 (0 → 0)               | 1 → 1                    | 4.316 → 4.320       | 3 → 0                | 32,5 → 0 detik                   | 42 / 62 / 62 detik            |

Kolom terakhir adalah jeda dari pengukuran pertama yang melihat perubahan sampai kiriman sukses
berikutnya (paling cepat / tengah / paling lama bila ada lebih dari satu kejadian). Untuk (i),
(j), dan (l) jedanya panjang karena isi ulang terjadi 20 menit setelah server bermasalah.

Perkiraan byte di jaringan (anggapan: setiap kiriman membuka koneksi TLS baru sekitar 5,5 KB,
ditambah kepala HTTP persis seperti pustaka ESP8266, isi kiriman persis, dan jawaban server
sekitar 0,8 KB): v1 sekitar **35.600 KB per hari**, v2 keadaan stabil sekitar **5.900 KB per
hari**, dan isi kirimannya sendiri sekitar 1.050 KB. Angka ini **perkiraan**, bukan hasil ukur;
ukuran sebenarnya bergantung pada rantai sertifikat server dan dibuktikan di uji meja.

## Mengompilasi

```powershell
pnpm firmware:compile
```

Butuh `arduino-cli` dengan core `esp8266:esp8266` (isi variabel `ARDUINO_CLI` bila tidak ada di
PATH). Program tidak pernah diunggah ke alat. Perintah ini:

1. mengompilasi v2 untuk NodeMCU (`esp8266:esp8266:nodemcuv2`) memakai konfigurasi **contoh** di
   `contoh-konfigurasi/`, mencetak ukuran flash dan RAM, dan memastikan tidak ada peringatan
   kompilator, program contoh bukan mode lab, dan tanpa `public.key` OTA mati;
   - mengompilasi ulang dengan kunci publik **uji sekali pakai** (dibuat saat itu juga, tidak
     disimpan), memastikan kuncinya tertanam, lalu menandatangani program ESP8266 hasilnya dan
     memeriksanya dengan aturan Updater: yang bertanda tangan benar diterima; yang diubah satu
     byte, yang ditandatangani kunci lain, dan `.bin` tanpa tanda tangan ditolak. Pemeriksaan ini
     meniru alat, bukan bukti perilaku ESP8266;
2. memastikan konfigurasi yang menyalakan saklar lab `SOLARTANK_TLS_INSECURE_LAB` ditolak
   sebelum kompilasi, lalu dengan sengaja mengompilasi varian lab sebagai bukti bahwa varian itu
   memberi peringatan kompilator dan peringatan saat alat menyala;
3. memastikan kompilasi tanpa sandi OTA ditolak.

Hasil antara disimpan di folder sementara sistem (`ftm-firmware-compile`), jadi kompilasi
pertama sekitar 6 menit dan berikutnya lebih cepat. Folder itu aman dihapus.

Ukuran program dengan konfigurasi contoh (core ESP8266 3.1.2, dikompilasi 20 Desember 2026):

| Memori                     | v2 sebelum pemeriksaan sertifikat | Sebelum jadwal ukur tetap, tanpa `public.key` | Sekarang, tanpa `public.key` (OTA mati) | Sekarang, dengan `public.key` |
| -------------------------- | --------------------------------: | --------------------------------------------: | --------------------------------------: | ----------------------------: |
| RAM global (dari 80.192 B) |                    34.168 B (42%) |                                33.156 B (41%) |                          33.192 B (41%) |                34.080 B (42%) |
| IRAM (dari 65.536 B)       |                    61.339 B (93%) |                                61.327 B (93%) |                          61.327 B (93%) |                61.339 B (93%) |
| Flash (dari 1.048.576 B)   |                   451.036 B (43%) |                               468.796 B (44%) |                         470.604 B (44%) |               478.376 B (45%) |

Jadwal ukur tetap dan aturan jaringan menambah 36 B RAM global (variabel jadwal dan percobaan
ulang) dan sekitar 1,8 KB flash. Tidak ada buffer besar baru.

RAM global tidak naik walau ada kode TLS baru, karena teks pesan serial kini disimpan di flash
(`F("...")`). Sertifikat akar juga disimpan di flash dan baru disalin ke memori saat alat menyala
(lihat bagian memori di atas). Kunci publik OTA menambah sekitar 0,9 KB RAM global; pemeriksa tanda
tangannya ada dua (di core dan di sketsa, lihat bagian OTA), masing-masing memakai sekitar 0,3 KB
memori saat menyala. IRAM 93% sudah sama sejak v1 dan berasal dari core serta Wi-Fi.

Untuk alat sungguhan, gunakan `device_config.h` dan `hardware_profile.h` dari paket firmware
perangkat itu, lalu isi `SOLARTANK_WIFI_SSID`, `SOLARTANK_WIFI_PASSWORD`, dan
`SOLARTANK_OTA_PASSWORD` di komputer teknisi. Nilai itu tidak pernah disimpan ke Git.

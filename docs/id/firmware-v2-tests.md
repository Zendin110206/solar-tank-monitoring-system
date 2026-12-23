# Firmware v2: tes, simulasi, dan kompilasi

[English](../firmware-v2-tests.md) | **Bahasa Indonesia**

> **Dijalankan ulang pada 23 Desember 2026 dengan versi program 2.3.0 (branch `dev`).** 9.457 pemeriksaan dan semua target simulasinya lulus. [Firmware v2](firmware-v2.md) adalah halaman utamanya. Di sana tertulis apa yang sudah terbukti di alat sungguhan.

Halaman ini untuk orang yang mengubah atau memeriksa firmware v2: cara mengujinya di komputer, hasil simulasinya, dan cara mengompilasinya.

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
- menjalankan simulasi 24 jam untuk dua puluh dua keadaan, termasuk server mati, macet, lambat,
  server dengan dua alamat yang salah satunya macet, Wi-Fi putus-sambung, dan pembaruan program,
  dengan waktu yang berjalan sungguhan (operasi jaringan yang lama mendorong pengukuran berikutnya). Simulasi yang sama dijalankan juga dengan model firmware sebelumnya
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

### Hasil simulasi

Per 23 Desember 2026, untuk tangki balok 1.200 L; tangki harian 242,5 L memberi jumlah kiriman yang sama (satu lebih sedikit di keadaan (m)). Angka ini berlaku untuk keadaan buatan di bawah, bukan janji untuk semua keadaan lapangan. Riak sensor nyata yang lebih besar dari ±1 cm, atau isi tangki yang sering berubah, menambah jumlah kiriman; angka lapangan baru diketahui dari uji alat. Lama setiap operasi jaringan memakai anggapan yang ditulis di `firmware/tests/host/simulator_model.h`. Jumlahnya (sekitar 5,7 detik untuk satu kiriman, sebagian besar untuk jabat tangan TLS) dicocokkan dengan satu alat sungguhan; pembagiannya per langkah belum diukur.

v1 mengirim 4.320 kali per hari. Kolom "kiriman sukses" menghitung bacaan yang diterima server.

| Keadaan                                                              | Kiriman sukses per hari | Check-in per hari | Bersama check-in, dibanding v1 | Catatan                                                                                                                         |
| -------------------------------------------------------------------- | ----------------------- | ----------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| (a) Stabil, riak ±1 cm                                               | 720                     | 24                | −82,8%                         | 1 BOOT + 719 tanda hidup                                                                                                        |
| (b) Isi ulang +30% dalam 5 menit                                     | 732                     | 24                | −82,5%                         | CHANGE 40 detik sejak terlihat, lalu 14 kiriman cepat                                                                           |
| (c) Genset 4 jam, turun pelan                                        | 720                     | 24                | −82,8%                         | Terbawa tanda hidup; selisih terbesar dengan kiriman terakhir 1 L                                                               |
| (d) Turun mendadak −20% dalam 1 menit                                | 733                     | 24                | −82,5%                         | CHANGE 40 detik sejak terlihat                                                                                                  |
| (e) 30% pantulan hilang + sensor buta 3 × 10 menit                   | 684                     | 24                | −83,6%                         | 768 pengukuran tidak valid, 0 dikirim                                                                                           |
| (f) Restart dua kali                                                 | 720                     | 25                | −82,8%                         | BOOT dikirim lagi setiap kali                                                                                                   |
| (g) Server mati 10 menit saat isi ulang                              | 726                     | 24                | −82,6%                         | CHANGE yang tertunda terkirim 25 detik setelah server hidup                                                                     |
| (h) Jam belum disetel 10 menit setelah menyala, isi ulang menit ke-4 | 715                     | 24                | −82,9%                         | 30 kiriman ditahan tanpa koneksi; BOOT terkirim di detik ke-600 dengan isi terbaru, 0 perubahan terlewat                        |
| (i) Server mati 1 jam (tidak menjawab), isi ulang di tengahnya       | 701                     | 24                | −83,2%                         | CHANGE terkirim begitu server hidup lagi                                                                                        |
| (j) Server macet 1 jam (menerima sambungan lalu diam)                | 701                     | 24                | −83,2%                         | Sama dengan (i); setiap percobaan berhenti sekitar 15 detik                                                                     |
| (k) Server lambat 2 jam (jawab 3 detik, di bawah batas)              | 732                     | 24                | −82,5%                         | Sama dengan normal; satu kiriman sekitar 9 detik                                                                                |
| (l) Server lambat 1 jam (jawab 8 detik, di atas batas 5 detik)       | 701                     | 24                | −83,2%                         | Semua kiriman selama itu gagal (v1 masih menunggu sampai 15 detik)                                                              |
| (m) Server menahan setiap langkah sampai batasnya selama 1 jam       | 726                     | 24                | −82,6%                         | Setiap kiriman 37 detik; pengukuran terlambat paling lama 17,3 detik, tidak ada yang terlewat                                   |
| (n) Wi-Fi putus 1 menit setiap 3 menit selama 4 jam                  | 689                     | 24                | −83,5%                         | Kiriman cepat di menit Wi-Fi putus tidak diulang; CHANGE terkirim begitu tersambung lagi                                        |
| (o) Pembaruan program 529 KB, isi ulang saat mengunduh               | 733                     | 24                | −82,5%                         | 130 potongan dalam 56 menit, lalu dipasang; tidak ada pengukuran yang terlewat                                                  |
| (p) Pembaruan program, server mati 10 menit di tengah unduhan        | 716                     | 24                | −82,9%                         | 130 potongan dalam 62 menit, lalu dipasang                                                                                      |
| (q) Satu dari dua alamat macet 94 menit                              | 720                     | 24                | −82,8%                         | Alat memakai alamat lain setelah 2 percobaan gagal; paling lama 2,7 menit tanpa bacaan                                          |
| (r) Satu dari dua alamat tidak bisa dijangkau 94 menit               | 720                     | 24                | −82,8%                         | Sama dengan (q)                                                                                                                 |
| (s) Kedua alamat macet 94 menit                                      | 673                     | 26                | −83,8%                         | Selama itu tidak ada yang bisa dikirim; alat melanjutkan setelah 96,7 menit                                                     |
| (t) Hanya satu alamat, macet 94 menit                                | 673                     | 26                | −83,8%                         | Sama dengan (s), tanpa pindah alamat                                                                                            |
| (u) Alamat pertama macet sejak alat menyala                          | 720                     | 24                | −82,8%                         | Bacaan pertama terkirim dalam 2 menit                                                                                           |
| (v) Jawaban selambat yang pernah diukur, sepanjang hari              | 677                     | 25                | −83,8%                         | 131 dari 808 percobaan menunggu jawaban lebih dari 5 detik dan diulang di siklus berikutnya; paling lama 2,7 menit tanpa bacaan |

Angka jaringan untuk keadaan yang sama, **v2 yang pertama** (pagi 20 Desember 2026: tiga percobaan beruntun, batas 15 detik, Wi-Fi ditunggu) → **sekarang**:

| Keadaan | Percobaan HTTP per hari (gagal) | Tanya ukuran rekaman TLS | Pengukuran per hari | Jadwal ukur terlewat | Pengukuran terlambat paling lama | Perubahan terlihat → terkirim |
| ------- | ------------------------------- | ------------------------ | ------------------- | -------------------- | -------------------------------- | ----------------------------- |
| (a)     | 720 → 720 (0 → 0)               | 1 → 1                    | 4.320 → 4.320       | 0 → 0                | 0 → 0 detik                      | –                             |
| (g)     | 754 → 732 (27 → 6)              | 28 → 7                   | 4.299 → 4.320       | 18 → 0               | 47,8 → 0 detik                   | 585 detik                     |
| (i)     | 862 → 728 (160 → 27)            | 161 → 29                 | 4.194 → 4.320       | 106 → 0              | 47,8 → 0 detik                   | 2.365 detik                   |
| (j)     | 859 → 728 (158 → 27)            | 159 → 29                 | 4.193 → 4.320       | 105 → 0              | 48,4 → 0 detik                   | 2.365 detik                   |
| (l)     | 732 → 728 (0 → 27)              | 1 → 29                   | 4.320 → 4.320       | 0 → 0                | 0 → 0 detik                      | 2.365 detik                   |
| (m)     | 720 → 726 (0 → 0)               | 1 → 1                    | 4.223 → 4.320       | 90 → 0               | 65,3 → 17,3 detik                | 40 / 40 / 60 detik            |
| (n)     | 730 → 689 (0 → 0)               | 1 → 1                    | 4.316 → 4.320       | 3 → 0                | 32,5 → 0 detik                   | 45 / 65 / 65 detik            |
| (q)     | 922 → 721 (248 → 1)             | 249 → 2                  | 4.121 → 4.320       | 165 → 0              | 48,4 → 0 detik                   | –                             |
| (r)     | 924 → 721 (250 → 1)             | 251 → 2                  | 4.122 → 4.320       | 166 → 0              | 47,8 → 0 detik                   | –                             |
| (s)     | 922 → 714 (248 → 41)            | 249 → 46                 | 4.121 → 4.320       | 165 → 0              | 48,4 → 0 detik                   | –                             |
| (u)     | 3.792 → 721 (3.792 → 1)         | 3.792 → 1                | 1.264 → 4.320       | 2.526 → 0            | 48,4 → 0 detik                   | –                             |
| (v)     | 746 → 808 (28 → 131)            | 29 → 133                 | 4.308 → 4.320       | 0 → 0                | 9,0 → 0 detik                    | –                             |

Kolom terakhir adalah jeda dari pengukuran pertama yang melihat perubahan sampai kiriman sukses berikutnya (paling cepat / tengah / paling lama bila ada lebih dari satu kejadian). Untuk (i), (j), dan (l) jedanya panjang karena isi ulang terjadi 20 menit setelah server bermasalah.

Perkiraan byte di jaringan: v1 sekitar **35.600 KB per hari**, v2 keadaan stabil sekitar **6.100 KB per hari** termasuk check-in, dan isi kirimannya sendiri sekitar 1.050 KB. Anggapannya: setiap kiriman membuka koneksi TLS baru sekitar 5,5 KB, ditambah kepala HTTP persis seperti pustaka ESP8266, isi kiriman persis, dan jawaban server sekitar 0,8 KB. Angka ini **perkiraan**, bukan hasil ukur; ukuran sebenarnya bergantung pada rantai sertifikat server.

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
3. memastikan kompilasi tanpa sandi OTA ditolak;
4. mengompilasi image pembaruan (program tanpa identitas, untuk pembaruan lewat internet), lalu memastikan bahwa kompilasinya ditolak bila identitas ikut terisi.

Hasil antara disimpan di folder sementara sistem (`ftm-firmware-compile`), jadi kompilasi
pertama sekitar 6 menit dan berikutnya lebih cepat. Folder itu aman dihapus.

### Ukuran program

Dengan konfigurasi contoh dan core ESP8266 3.1.2, dikompilasi 20 sampai 23 Desember 2026:

| Memori                             | v2 yang pertama | + pemeriksaan sertifikat | + jadwal ukur tetap |     2.1.0 |     2.2.0 |     2.3.0 |
| ---------------------------------- | --------------: | -----------------------: | ------------------: | --------: | --------: | --------: |
| RAM global, tanpa `public.key`     |        34.168 B |                 33.156 B |            33.192 B |  35.668 B |  36.688 B |  36.804 B |
| RAM global, dengan `public.key`    |               – |                        – |            34.080 B |  36.540 B |  37.560 B |  37.684 B |
| IRAM                               |        61.339 B |                 61.327 B |            61.339 B |  61.339 B |  61.339 B |  61.339 B |
| Kode di flash, tanpa `public.key`  |       451.036 B |                468.796 B |           470.604 B | 480.664 B | 485.488 B | 492.708 B |
| Kode di flash, dengan `public.key` |               – |                        – |           478.376 B | 488.532 B | 493.340 B | 500.528 B |

Yang tersedia: RAM 80.192 B, IRAM 65.536 B, dan 1.048.576 B untuk kode. Versi 2.3.0 dengan `public.key` jadi memakai sekitar 47% RAM, 94% IRAM, dan 48% ruang kode. IRAM setinggi itu sudah sama sejak v1 dan berasal dari core serta Wi-Fi.

- Pemeriksaan sertifikat tidak menaikkan RAM, karena teks pesan serial kini disimpan di flash (`F("...")`). Sertifikat akar juga disimpan di flash dan baru disalin ke memori saat alat menyala.
- Kunci publik menambah sekitar 0,9 KB RAM. Pemeriksa tanda tangannya ada dua (di core dan di sketsa), masing-masing memakai sekitar 0,3 KB memori saat menyala.
- Jadwal ukur tetap dan aturan jaringan menambah 36 B RAM dan sekitar 1,8 KB kode.
- Tambahan 2.2.0 (sekitar 1 KB RAM) terutama identitas yang dipakai (472 B) dan aturan berkas aman. Buffer sekali pakai saat menyala dipesan dari heap, bukan dari tumpukan 4 KB.
- Tambahan 2.3.0 (124 B RAM dan sekitar 7 KB kode) adalah rencana buffer, pemeriksaan sebelum pembaruan, dan daftar alamat server.

Untuk alat sungguhan, gunakan `device_config.h` dan `hardware_profile.h` dari paket firmware perangkat itu, lalu isi `SOLARTANK_WIFI_SSID` dan `SOLARTANK_WIFI_PASSWORD` di komputer teknisi. `SOLARTANK_OTA_PASSWORD` sudah terisi di paket dari dashboard. Nilai-nilai ini tidak pernah disimpan ke Git.

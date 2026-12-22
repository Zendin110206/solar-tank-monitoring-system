# Firmware v2: hemat kirim

Per 21 Desember 2026. Templat firmware v2 ada di
`firmware/templates/solartank-esp8266-ultrasonic-v2/`, di samping v1 yang tetap dibekukan.
Admin bisa memilih firmware v2 saat menyetujui perangkat baru, dan server membuat paket v2
lengkap (lihat [Paket v2 dari dashboard](#paket-v2-dari-dashboard)). Pilihan bawaan tetap v1.
Perangkat yang sudah aktif bisa dipindah ke v2 tanpa didaftarkan ulang (lihat
[Ganti firmware perangkat yang sudah aktif](#ganti-firmware-perangkat-yang-sudah-aktif)).
v2 sudah dikompilasi dan diuji di komputer. Pada 22 Desember 2026 ESP8266 sungguhan pertama dengan v2
tersambung ke server uji. Bacaannya diterima, alat itu memakai setelan baru yang dikirim lewat
internet, dan memasang satu pembaruan program bertanda tangan. Pembaruan itu butuh lebih dari tiga
jam, karena sambungannya lama terdiam. **Belum terbukti di alat sungguhan:** pemakaian memori,
pembaruan lewat sambungan yang lemah, dan kestabilan jangka panjang. Kalimat "belum diuji di alat" dan
"belum terbukti" di bagian lain dokumen ini ditulis sebelum tanggal itu.

Sejak 20 Desember 2026, v2 juga **memeriksa sertifikat server** sebelum mengirim lewat
`https://` (lihat [Pemeriksaan sertifikat server](#pemeriksaan-sertifikat-server-tls)), dan
pembaruan program lewat Wi-Fi hanya menerima **program bertanda tangan** (lihat
[Pembaruan program lewat jaringan](#pembaruan-program-lewat-jaringan-ota-bertanda-tangan)).

Juga sejak 20 Desember 2026, pengukuran **tetap berjalan tiap 20 detik** walau Wi-Fi putus atau
server lambat, macet, atau mati (lihat [Saat jaringan bermasalah](#saat-jaringan-bermasalah)).
Bacaan yang gagal terkirim **tidak** disimpan untuk dikirim belakangan, karena server sekarang
belum menyimpan bacaan susulan dengan benar (lihat
[Kenapa belum ada antrean kiriman](#kenapa-belum-ada-antrean-kiriman)).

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

## Pemeriksaan sertifikat server (TLS)

TLS adalah lapisan yang mengenkripsi kiriman `https://`. Enkripsi saja belum cukup: alat juga
harus yakin lawan bicaranya server FTM, bukan server palsu yang dipasang orang di jaringan
lokasi. Tanpa pemeriksaan itu, server palsu bisa menerima bacaan sekaligus kunci perangkat.

Setiap kali tersambung ke alamat `https://`, v2 memeriksa tiga hal:

1. **Rantai sertifikat** server berujung di salah satu sertifikat akar (root CA, penerbit
   sertifikat tingkat teratas) di `trust_anchors.h`.
2. **Nama server** di sertifikat cocok dengan nama di alamat server.
3. **Tanggal**: semua sertifikat dalam rantai masih berlaku menurut jam alat.

Bila salah satu gagal, kiriman dibatalkan dan dicoba lagi nanti sesuai aturan kirim. Tidak ada
jalan pintas ke koneksi tanpa pemeriksaan, kecuali firmware sengaja dikompilasi dengan saklar
lab (lihat di bawah).

Yang dipercaya adalah **sertifikat akar**, bukan sertifikat server. Sertifikat server diganti
setiap beberapa bulan. Bila alat memegang sertifikat server (atau sidik jarinya), alat akan
berhenti mengirim setiap kali server memperbarui sertifikatnya.

### Sertifikat akar yang dipercaya

| Sertifikat akar | Pemilik                                          | Kunci       | Berlaku sampai    | Dipakai untuk                                                                                        |
| --------------- | ------------------------------------------------ | ----------- | ----------------- | ---------------------------------------------------------------------------------------------------- |
| ISRG Root X2    | Internet Security Research Group (Let's Encrypt) | ECDSA P-384 | 17 September 2040 | Tunnel HTTPS backend PC: sertifikat Let's Encrypt berkunci ECDSA, rantai bawaannya melewati akar ini |
| ISRG Root YE    | Internet Security Research Group (Let's Encrypt) | ECDSA P-384 | 2 September 2045  | Penerbit langsung perantara Let's Encrypt yang aktif (YE1, YE2); tetap cocok bila rantai dipendekkan |
| GTS Root R1     | Google Trust Services                            | RSA 4096    | 22 Juni 2036      | Alamat `*.vercel.app` (perantara WR1)                                                                |

Daftar ini dicek per Desember 2026 dari sumber publik: halaman rantai sertifikat Let's Encrypt,
repositori Google Trust Services, dan log Certificate Transparency (catatan publik semua
sertifikat yang diterbitkan). Isi setiap sertifikat disalin apa adanya dari penerbitnya, dengan
sidik jari SHA-256 di komentar `trust_anchors.h`.

Daftarnya sengaja kecil, karena setiap sertifikat akar memakai RAM alat: sekitar 0,7 KB untuk
kunci ECDSA dan 2 KB untuk kunci RSA 4096. ISRG Root X1, ISRG Root YR, dan GTS Root R4 tidak
dimasukkan karena tidak dipakai alamat server FTM saat ini.

Bila alamat server pindah (misalnya ke domain tetap) dan sertifikatnya dari penerbit lain, daftar
ini harus ditinjau dan firmware dipasang ulang **sebelum** alamat lama dimatikan.

### Jam alat

Sertifikat punya tanggal berlaku, jadi pemeriksaan butuh jam yang benar. Jam ESP8266 mulai dari
1 Januari 1970 setiap kali menyala, lalu disetel lewat NTP (layanan waktu di internet) setelah
Wi-Fi tersambung.

- Jam dianggap benar bila sudah lewat `SOLARTANK_CLOCK_MIN_EPOCH` (bawaan 1 Desember 2026).
- Selama jam belum benar, bacaan **tidak dikirim** lewat `https://`. Pengukuran tetap jalan,
  dan kiriman BOOT atau CHANGE yang tertunda tetap menunggu. Serial mencetak
  `Kirim ditahan: jam alat belum disetel lewat NTP ...`.
- Begitu jam benar, kiriman yang tertunda dikirim dengan angka terbaru. Lihat keadaan (h) di
  tabel simulasi.

### Ukuran buffer TLS dan memori

TLS mengirim data dalam "rekaman" (potongan). Alat harus bisa menampung satu rekaman utuh dari
server. Sebagian server mau memakai rekaman kecil bila diminta (MFLN, _Maximum Fragment Length
Negotiation_). Dengan server seperti itu buffer terima 512 B cukup. Server lain, misalnya yang
memakai pustaka TLS bahasa Go (umum di layanan tunnel HTTPS), tidak mendukung MFLN dan
mengirim rantai sertifikatnya dalam satu rekaman besar, jadi buffer terima harus 16 KB.

v1 selalu memakai 512 B, sehingga hanya cocok untuk server yang mendukung rekaman kecil. v2
menanyakannya sekali ke setiap alamat server (satu koneksi singkat), lalu memakai 512 B atau
16 KB. Jawabannya ditanyakan ulang bila kiriman gagal.

Kehabisan memori di tengah persiapan TLS bisa menghentikan alat. Karena itu v2:

- memesan tumpukan kedua pustaka TLS (6.200 B) sekali saat menyala, saat memori masih lega;
- sebelum setiap koneksi, memeriksa bahwa blok memori terbesar cukup untuk buffer terima dan
  sisa memori cukup untuk seluruh kebutuhan TLS ditambah cadangan 4.096 B. Bila tidak, kiriman
  ditahan dan dicoba lagi nanti;
- mencetak memori bebas, blok terbesar, dan pemakaian tumpukan TLS sebelum dan sesudah setiap
  koneksi, supaya angkanya bisa diukur di alat.

| Kebutuhan satu koneksi (perkiraan dari ukuran struktur di core ESP8266 3.1.2) | Server dengan rekaman kecil | Server tanpa rekaman kecil |
| ----------------------------------------------------------------------------- | --------------------------: | -------------------------: |
| Buffer terima (termasuk tambahan protokol)                                    |                       837 B |                   16.709 B |
| Buffer kirim (termasuk tambahan protokol)                                     |                       597 B |                      597 B |
| Konteks TLS dan pemeriksa sertifikat                                          |                     6.472 B |                    6.472 B |
| Cadangan wajib                                                                |                     4.096 B |                    4.096 B |
| **Memori bebas minimal sebelum koneksi**                                      |                **12.002 B** |               **27.874 B** |

Yang dipesan sekali saat menyala dan tidak dilepas: tumpukan TLS 6.200 B dan daftar sertifikat
akar (sekitar 3,5 KB). Memori bebas yang sebenarnya hanya bisa diukur di alat: lihat baris
`Memori setelah persiapan` dan `Memori sebelum TLS` di serial.

### Saklar lab dan `http://`

- **`SOLARTANK_TLS_INSECURE_LAB 1`** mematikan pemeriksaan sertifikat untuk uji di lab dengan
  server buatan sendiri. Bawaannya 0 dan konfigurasi contoh tidak menyalakannya.
  `pnpm firmware:compile` menolak konfigurasi yang menyalakannya kecuali dijalankan dengan
  `--izinkan-tls-lab`. Kompilator memberi peringatan, alat mencetak peringatan besar saat menyala,
  dan setiap kiriman diberi peringatan. Mode ini tidak menunggu jam.
- **`http://`** (tanpa enkripsi) tetap bisa dipakai untuk server uji di lab, misalnya backend
  lokal di komputer pengembang. Setiap kiriman diberi peringatan. Jangan dipakai untuk alat
  lapangan, karena kunci perangkat ikut terkirim tanpa enkripsi.

### Pesan serial yang berkaitan

| Pesan                                                                       | Artinya                                                                      |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `Sertifikat akar dimuat: 3 dari 3`                                          | Daftar sertifikat akar siap (saat menyala)                                   |
| `Kirim ditahan: jam alat belum disetel lewat NTP ...`                       | Menunggu NTP; dicoba lagi pada pengukuran berikutnya                         |
| `Server ... mendukung rekaman TLS kecil` / `tidak mendukung ...`            | Hasil tanya ukuran rekaman, menentukan buffer 512 B atau 16 KB               |
| `Memori sebelum TLS: bebas ... B, blok terbesar ... B`                      | Angka memori untuk uji meja                                                  |
| `Kirim ditahan: memori tidak cukup untuk TLS ...`                           | Koneksi tidak dimulai supaya alat tidak berhenti                             |
| `TLS gagal (kode 62) ...` / `Artinya: sertifikat server tidak berujung ...` | Sertifikat server tidak dipercaya: bisa server palsu, atau daftar akar usang |
| `TLS gagal (kode 56) ...`                                                   | Nama server tidak cocok dengan sertifikatnya                                 |
| `TLS gagal (kode 54) ...`                                                   | Sertifikat di luar masa berlaku, atau jam alat salah                         |
| `PERINGATAN: kiriman ini memakai ...`                                       | Mode lab atau `http://` sedang dipakai                                       |

## Pembaruan program lewat jaringan (OTA) bertanda tangan

OTA (_over the air_) artinya program baru dikirim ke alat lewat Wi-Fi lokasi, tanpa kabel USB.
Sebelumnya OTA hanya dijaga sandi: siapa pun yang tahu atau berhasil menebak sandinya bisa
memasang program apa saja. Sekarang OTA dijaga dua hal sekaligus:

1. **Sandi OTA** (`SOLARTANK_OTA_PASSWORD`, minimal 8 karakter, wajib saat kompilasi).
2. **Tanda tangan.** Alat hanya mau memasang program yang ditandatangani kunci privat
   (`private.key`) pasangan kunci publik (`public.key`) yang tertanam saat kompilasi. Program
   tanpa tanda tangan, yang diubah sedikit saja, atau yang ditandatangani kunci lain ditolak,
   dan program lama tetap berjalan.

| Saat kompilasi                    | Akibat                                                                                                                                              |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `public.key` ada di folder sketsa | OTA aktif, hanya menerima program bertanda tangan dengan sandi. Serial: `OTA lewat jaringan: aktif, hanya program bertanda tangan dan dengan sandi` |
| Tidak ada `public.key`            | OTA **mati**; pembaruan hanya lewat kabel USB. Serial: `OTA lewat jaringan: MATI (dikompilasi tanpa public.key) ...`                                |

Tidak ada mode OTA dengan sandi saja. Pembaruan lewat kabel USB tidak memeriksa tanda tangan:
siapa pun yang memegang alat secara fisik memang bisa memasang program apa pun.

Cara kerjanya memakai fitur bawaan core ESP8266. Saat kompilasi, core membaca `public.key` di
folder sketsa dan menanamkannya ke program. Sebelum program baru dipasang, pustaka pembaruan
(Updater) memeriksa tanda tangannya. Sketsa juga memasang pemeriksa itu sendiri, supaya tetap
aktif bila alat kompilasi memakai core hasil kompilasi lama yang dibuat tanpa kunci.

Pesan serial saat pembaruan: `OTA: menerima program baru ...`, lalu
`OTA: tanda tangan cocok, program baru dipasang` atau `OTA gagal: program DITOLAK: tidak
ditandatangani kunci pasangan public.key alat, program lama tetap dipakai`. Sandi yang salah
memberi `OTA gagal: sandi OTA salah`.

### Membuat kunci dan menandatangani program

`scripts/firmware-sign.mjs` hanya memakai Node.js (tanpa pustaka tambahan):

```powershell
node scripts/firmware-sign.mjs buat-kunci <folder-aman>
node scripts/firmware-sign.mjs tandatangani --kunci-privat <folder-aman>\private.key solar_tank_firmware.ino.bin
node scripts/firmware-sign.mjs periksa --kunci-publik <folder-aman>\public.key solar_tank_firmware.ino.bin.signed
```

1. Pemegang kunci membuat pasangan kunci sekali (RSA 2048 bit). Skrip menolak folder di dalam
   repositori dan tidak menimpa kunci yang sudah ada.
2. `public.key` disalin ke folder sketsa sebelum kompilasi, baik untuk pemasangan pertama lewat
   USB maupun untuk program OTA berikutnya. `private.key` **tidak pernah** masuk folder sketsa.
3. Program hasil kompilasi (`solar_tank_firmware.ino.bin` di folder build) ditandatangani pemegang
   kunci menjadi `solar_tank_firmware.ino.bin.signed`, lalu diperiksa dengan perintah `periksa`
   (aturannya sama dengan alat).
4. Berkas `.signed` dikirim dengan `espota.py` bawaan core ESP8266:
   `python espota.py -i <IP alat> -p 8266 --auth=<sandi OTA> -f solar_tank_firmware.ino.bin.signed`.
   Tombol upload lewat port jaringan di Arduino IDE mengirim `.bin` yang **belum** bertanda
   tangan, jadi ditolak alat. Itu perilaku yang benar.

Format tanda tangannya sama persis dengan alat bawaan core (`tools/signing.py`, yang memakai
`openssl dgst -sha256 -sign`), jadi program yang ditandatangani dengan cara itu juga diterima.

### Pemegang kunci

- Satu pasangan kunci untuk semua alat FTM. Kunci privat dipegang **satu penanggung jawab rilis
  firmware**, disimpan **offline** (misalnya di flashdisk terenkripsi), dengan satu salinan
  cadangan di tempat aman terpisah.
- Kunci privat tidak pernah disimpan di repositori, dikirim lewat chat atau email, disimpan di
  layanan awan, atau ditinggal di laptop teknisi. Teknisi hanya menerima `public.key` dan program
  yang sudah bertanda tangan. `.gitignore` repositori juga mengabaikan `*.key` sebagai pengaman
  tambahan.
- **Kunci privat hilang:** alat tidak bisa diperbarui lewat OTA lagi, tetapi tetap berjalan
  seperti biasa. Pembaruan dilakukan lewat kabel USB di setiap alat, dengan program yang memakai
  `public.key` baru.
- **Kunci privat bocor:** orang lain bisa membuat program yang diterima alat, tetapi tetap butuh
  sandi OTA dan akses ke Wi-Fi lokasi. Segera buat pasangan kunci baru, ganti sandi OTA, dan
  pasang program dengan `public.key` baru di setiap alat.
- **Ganti kunci terencana:** kirim lewat OTA program yang ditandatangani kunci lama tetapi berisi
  `public.key` baru. Setelah itu alat hanya menerima kunci baru.
- Repositori sengaja **tidak** berisi kunci apa pun, termasuk kunci publik contoh. Kunci publik
  contoh di templat akan ikut tertanam di setiap program yang dikompilasi dari templat, dan siapa
  pun yang punya pasangannya bisa memperbarui alat itu. Pembuktian di komputer memakai pasangan
  kunci sekali pakai yang dibuat saat itu juga dan langsung dibuang.

## Saat jaringan bermasalah

Sebelumnya satu kiriman bisa menahan alat cukup lama: Wi-Fi ditunggu sampai 15 detik, lalu
ada tiga percobaan beruntun dengan jeda 1,2, 2,4, dan 3,6 detik, dan setiap langkah HTTP/TLS
boleh menunggu 15 detik. Saat server mati, satu siklus bisa memakan lebih dari satu menit,
sehingga beberapa jadwal ukur 20 detik terlewat. Sekarang aturannya:

1. **Jadwal ukur tetap.** Pengukuran dilakukan pada 0, 20, 40, 60 detik, dan seterusnya sejak
   pengukuran pertama. Pengukuran yang sempat terlambat tidak menggeser jadwal berikutnya.
2. **Satu operasi jaringan per siklus.** Tepat setelah mengukur, alat memakai jaringan paling
   banyak sekali: satu percobaan kirim, atau satu kali menanyakan ukuran rekaman TLS ke server.
   Tidak ada lagi percobaan beruntun di dalam satu siklus.
3. **Setiap langkah dibatasi waktu** (tabel di bawah).
4. **Operasi hanya dimulai bila muat.** Operasi jaringan dimulai hanya bila, walau berjalan
   sampai batasnya, pengukuran berikutnya tidak lebih terlambat dari angka terburuk di bawah.
   Siklus yang pengukurannya sudah terlambat tidak memakai jaringan, jadi keterlambatan tidak
   bisa menumpuk.
5. **Percobaan ulang pindah ke siklus berikutnya** dengan jarak yang makin panjang: 1, 2, 4,
   lalu paling jauh 6 siklus (sama dengan interval tanda hidup, 2 menit). Kiriman sukses
   mengembalikan jaraknya ke setiap siklus.
6. **Wi-Fi tidak pernah ditunggu** setelah alat menyala. Bila putus, alat memulai sambung ulang
   tanpa menunggu, paling sering tiap 30 detik, dan pengukuran tetap berjalan.
7. **Ukuran rekaman TLS ditanyakan saat menyala**, sebelum pengukuran pertama. Bila perlu
   ditanyakan lagi (setelah kiriman gagal), pertanyaan itu memakai satu siklus dan bacaan dikirim
   di siklus berikutnya.

| Langkah                                       | Batas                   | Dari mana                                                  |
| --------------------------------------------- | ----------------------- | ---------------------------------------------------------- |
| Mencari alamat IP server (DNS)                | 2 s                     | `SOLARTANK_DNS_TIMEOUT_MS`, dicari sendiri sebelum koneksi |
| Sambung TCP                                   | 5 s                     | `SOLARTANK_HTTP_STEP_TIMEOUT_MS`                           |
| Jabat tangan TLS (memeriksa sertifikat)       | 5 s                     | sama                                                       |
| Mengirim permintaan                           | 5 s                     | sama                                                       |
| Menunggu jawaban (jeda tanpa data)            | 5 s                     | sama                                                       |
| Membaca isi jawaban                           | 5 s                     | sama                                                       |
| Tanya ukuran rekaman TLS                      | 5 s sambung + 5 s jawab | batas tetap fungsi bawaan core ESP8266 3.1.2               |
| Sambung ulang Wi-Fi                           | tidak ditunggu          | `SOLARTANK_WIFI_RETRY_INTERVAL_MS`                         |
| Menyala (Wi-Fi dan NTP, sebelum ukur pertama) | 15 s + 5 s              | sama dengan sebelumnya                                     |

Dengan nilai bawaan:

- Satu percobaan kirim paling lama **27 detik** (2 + 5 × 5), dan itu hanya terjadi bila server
  menahan **setiap** langkah hampir sampai batasnya. Server yang berhenti menjawab hanya menahan
  satu langkah, jadi percobaan berakhir sekitar 5 detik kemudian.
- Tanya ukuran rekaman TLS paling lama **12 detik**.
- Karena itu pengukuran paling lama **terlambat 7,3 detik** (27 detik dikurangi sisa waktu siklus
  19,7 detik), tidak pernah terlewat. Angka ini dicetak oleh `SHOW`.
- Selama satu operasi berjalan, OTA, halaman lokal, dan perintah serial menunggu (paling lama
  27 detik, biasanya sekitar 2 detik).

Harga yang dibayar: server yang butuh **lebih dari 5 detik** untuk menjawab dianggap gagal,
padahal v1 masih menunggunya sampai 15 detik. Jabat tangan TLS dengan pemeriksaan sertifikat juga
harus selesai dalam 5 detik. Lama jabat tangan di ESP8266 sungguhan belum diukur; serial mencetak
`Operasi jaringan selesai dalam ... ms` untuk setiap operasi supaya angkanya bisa diukur di uji
meja. Bila perlu, batasnya bisa dinaikkan (misalnya 8 detik), dengan akibat keterlambatan
terburuk ikut naik.

Pesan serial yang berkaitan:

| Pesan                                                        | Artinya                                                                 |
| ------------------------------------------------------------ | ----------------------------------------------------------------------- |
| `Operasi jaringan selesai dalam ... ms`                      | Lama satu percobaan kirim atau satu kali tanya ukuran rekaman TLS       |
| `Kirim ditunda: menunggu giliran percobaan ulang (...)`      | Server baru saja gagal; dicoba lagi setelah sejumlah pengukuran         |
| `Kirim ditunda: pengukuran ini terlambat ...`                | Operasi sebelumnya lama; jaringan dipakai lagi di pengukuran berikutnya |
| `Kirim dilewati: WiFi belum tersambung ...`                  | Wi-Fi putus; sambung ulang berjalan sendiri                             |
| `WiFi belum tersambung. Mulai sambung ulang tanpa menunggu.` | Alat memulai sambung ulang (paling sering tiap 30 detik)                |
| `Bacaan dikirim pada pengukuran berikutnya.`                 | Siklus ini dipakai untuk tanya ukuran rekaman TLS                       |
| `Pengukuran terlambat ... ms dari jadwal ...`                | Pengukuran mulai lebih dari 1 detik setelah jadwalnya                   |

## Kenapa belum ada antrean kiriman

Ide awalnya: bacaan BOOT, CHANGE, atau FAST yang gagal terkirim disimpan di LittleFS, lalu
dikirim belakangan saat server hidup lagi. Sebelum membangunnya, perilaku server diperiksa
dengan tes otomatis terhadap MySQL lokal
(`src/features/monitoring/tests/integration/ingest-late-reading.integration.test.ts`, tanpa
mengubah kode server). Hasilnya per 20 Desember 2026:

| Syarat agar kiriman susulan aman                           | Hasil                                                                                              |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Waktu ukur dari alat (`ts`) disimpan                       | Ya, bila selisihnya dengan waktu server di bawah 24 jam                                            |
| Bacaan lama tidak menimpa snapshot terbaru yang lebih baru | **Tidak.** Snapshot terbaru ikut kiriman yang paling akhir **diterima**, walau bacaannya lebih tua |
| Ringkasan 5 menit tetap benar                              | **Tidak.** Bacaan lama masuk kotak 5 menit **waktu terima** dan dirata-rata dengan bacaan sekarang |
| Pembatas jumlah permintaan tidak menolak rentetan kecil    | Ya, 10 kiriman beruntun diterima (batas 120 per menit per alat dan alamat)                         |

Jadi bila alat mengirim bacaan susulan, dashboard bisa menampilkan isi tangki yang sudah lama
sebagai isi sekarang, dan grafik riwayat ikut salah. Karena itu antrean **tidak** dibangun.
Yang tetap ada: kiriman BOOT atau CHANGE yang tertunda disimpan di RAM dan dikirim dengan angka
**terbaru**, bukan angka lama. Bacaan di antara itu tidak dikirim ulang, dan semuanya hilang bila
listrik padam sebelum terkirim.

Antrean baru masuk akal setelah kontrak perangkat v2 ada, misalnya: ringkasan 5 menit memakai
waktu ukur bila waktunya dari alat, snapshot terbaru dibandingkan dengan waktu ukur, kiriman
susulan diberi tanda, dan umur susulan dibatasi di bawah 24 jam.

## Paket v2 dari dashboard

Sejak 21 Desember 2026, firmware v2 terdaftar di katalog template firmware (migrasi
`010_add_firmware_v2_catalog_mysql.sql`) dan bisa dipilih admin saat **menyetujui** pengajuan
perangkat baru:

1. Admin membuka pengajuan di **Admin → Pengajuan perangkat**, memilih **Firmware untuk paket**
   (bawaannya firmware v1, sama seperti sebelumnya), lalu klik **Setujui**.
2. Server membuat paket ZIP, mengirim link unduhnya ke pengaju, dan mendaftarkan perangkat
   (belum aktif) dengan interval lapor sesuai firmware: **20 detik untuk v1, 120 detik untuk v2**.
3. Perangkat aktif seperti biasa pada kiriman pertama dengan kunci dari paket itu.

Formulir pengajuan untuk pengguna biasa **tidak berubah**: profil hardware tetap memakai v1, dan
pilihan firmware hanya ada di halaman admin.

Isi paket v2 (semua di dalam folder `solar_tank_firmware/`, supaya Arduino IDE langsung bisa
membuka dan mengompilasinya):

| Berkas                                   | Asal                                                                                              |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `solar_tank_firmware.ino` dan tab `.ino` | Salinan apa adanya dari templat v2                                                                |
| Semua berkas `.h` templat v2             | Salinan apa adanya (tanpa folder `contoh-konfigurasi`)                                            |
| `device_config.h`                        | Dibuat server: isi sama dengan paket v1 (alamat, ID, kunci perangkat, tangki), ditambah bagian v2 |
| `hardware_profile.h`                     | Dibuat server, sama dengan paket v1                                                               |
| `public.key`                             | Hanya bila server punya kunci publik tanda tangan (`FTM_FIRMWARE_SIGNING_PUBLIC_KEY`)             |
| `README_LANGKAH_UPLOAD.md`               | Catatan pemasangan singkat                                                                        |
| `manifest.json`                          | Ringkasan paket (tanpa kunci perangkat dan tanpa sandi OTA)                                       |

Bagian v2 di `device_config.h`:

- `SOLARTANK_WIFI_SSID` dan `SOLARTANK_WIFI_PASSWORD` **kosong**. Teknisi mengisinya di
  komputernya sendiri sebelum upload; server tidak pernah menyimpan nama atau sandi Wi-Fi lokasi.
- `SOLARTANK_LOCAL_OTA_ENABLED 0`: OTA **lokal** (lewat Wi-Fi lokasi) selalu mati di paket dari
  dashboard, jadi tidak ada port pembaruan di jaringan STO.
- `SOLARTANK_OTA_PASSWORD` berisi **sandi acak 24 karakter khusus paket itu** (syarat konfigurasi;
  OTA lokal tetap mati). Sandi ini hanya ada di `device_config.h` (yang memang rahasia karena berisi
  kunci perangkat), tidak di manifest, catatan audit, atau log.
- Bila server punya kunci publik tanda tangan, paket membawa `public.key` (kunci **publik** saja)
  dan alat bisa menerima pembaruan program bertanda tangan lewat internet
  ([Pemeliharaan jarak jauh](#pemeliharaan-jarak-jauh)). Tanpa kunci itu, pembaruan program tetap
  lewat kabel USB; setelan jarak jauh tetap jalan. `manifest.json` mencatatnya sebagai
  `remoteUpdateEnabled`.
- Server tidak pernah membuat, menyimpan, atau mengirim kunci tanda tangan **privat**.

Paket v1 tetap sama persis byte demi byte (tes snapshot paket v1).

## Ganti firmware perangkat yang sudah aktif

Sejak 21 Desember 2026, admin bisa memindahkan perangkat yang **sudah aktif** ke firmware lain
(misalnya dari v1 ke v2) tanpa mendaftarkannya ulang. ID perangkat, STO, tangki, dan semua
riwayat bacaan tetap sama; tidak ada yang dihapus atau dibuat ulang.

1. Admin membuka pengajuan berstatus **Perangkat aktif** di **Admin → Pengajuan perangkat**.
   Kotak **Firmware terpasang** menunjukkan firmware yang sekarang terbukti terpasang.
2. Admin memilih **Firmware baru**, klik **Siapkan paket ganti firmware**, lalu mengonfirmasi.
   Server membuat paket baru (dengan kunci perangkat baru) dan mengirim link unduhnya ke pengaju,
   sama seperti "Buat ulang paket". Status pengajuan tetap **Perangkat aktif**.
3. Teknisi mengunduh paket, mengisi Wi-Fi, dan meng-upload lewat kabel USB.
4. Kiriman pertama dari firmware baru menyelesaikan pergantian (aturan di bawah).

Hanya admin yang bisa menyiapkan paket ini; pengguna biasa mendapat penolakan yang sama seperti
aksi admin lain.

### Aturan kunci perangkat

| Saat                                                   | Kunci lama (firmware lama) | Kunci baru (paket ganti firmware)     |
| ------------------------------------------------------ | -------------------------- | ------------------------------------- |
| Paket ganti firmware baru disiapkan atau belum diunduh | Diterima                   | Ditolak                               |
| Paket sudah diunduh, alat belum mengirim               | Diterima                   | Diterima, dan menjadi kiriman pertama |
| Sesudah kiriman pertama dengan kunci baru              | **Ditolak**                | Diterima                              |

- Kiriman pertama dengan kunci baru mengganti kunci perangkat dalam satu transaksi database. Dua
  kiriman yang datang bersamaan tetap diterima, dan pergantian hanya dicatat sekali
  (`firmware_change_activated` di catatan provisioning).
- Bila upload gagal atau alat dengan firmware baru tidak pernah tersambung, firmware lama tetap
  bisa mengirim dengan kunci lama. Tidak ada yang terkunci.
- Jalan kembali: admin bisa menyiapkan paket ganti firmware lagi kapan saja, termasuk kembali ke
  v1. Paket ganti firmware sebelumnya yang belum terpasang otomatis dicabut, sehingga hanya
  kunci baru terakhir yang bisa berlaku. **Cabut akses** tetap ada seperti sebelumnya.

### Aturan interval lapor

Interval lapor perangkat (dasar status online / terlambat / offline) mengikuti firmware yang
**benar-benar terpasang**:

- mengunduh paket **tidak** mengubah apa pun;
- interval berganti tepat pada kiriman pertama yang sukses dengan kunci baru, dalam transaksi yang
  sama dengan pergantian kunci: **120 detik untuk v2**, 20 detik untuk v1;
- perangkat baru yang disetujui dengan v2 disimpan dengan 120 detik sejak awal (perangkat itu
  baru aktif pada kiriman pertamanya).

Firmware terpasang yang tampil di halaman admin diambil dari paket terakhir yang sudah aktif
(berurutan menurut waktu pembuatan paket di server).

### Yang masih perlu uji meja

Semua aturan di atas dibuktikan dengan tes otomatis dan uji di komputer dengan database lokal. Yang
belum terbukti: paket ganti firmware dari dashboard dipasang di ESP8266 sungguhan, lalu kiriman
pertamanya lewat TLS ke alamat server sungguhan mengganti kunci dan interval seperti di atas.

## Pemeliharaan jarak jauh

Sejak firmware v2 versi program `2.1.0`, alat yang sudah dipasang lewat kabel USB bisa dirawat
dari jauh, satu alat per perintah. Pembaruan program lewat internet butuh versi **`2.2.0` atau
lebih baru**, yang menyimpan identitas alat (lihat
[Identitas alat yang bertahan setelah pembaruan](#identitas-alat-yang-bertahan-setelah-pembaruan)):

- **tiga setelan**: interval ukur, interval tanda hidup, dan ambang perubahan (persen kapasitas);
- **pembaruan program** lewat internet, hanya program bertanda tangan untuk alat itu sendiri.

Alamat server dan Wi-Fi **tidak bisa** diubah dari jauh (lihat
[Bila nanti alamat server atau Wi-Fi perlu diubah dari jauh](#bila-nanti-alamat-server-atau-wi-fi-perlu-diubah-dari-jauh)).
Kiriman bacaan ke `/api/ingest` tidak berubah sama sekali.

### Check-in

| Hal             | Nilai                                                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Alamat          | `POST /api/device-maintenance/check-in` di server yang sama dengan `/api/ingest`                                                |
| Kunci           | `X-Device-Id` dan `X-Api-Key`, sama dengan kiriman bacaan                                                                       |
| Isi             | teks `kunci=nilai`, satu per baris (format sama dengan berkas pengaturan)                                                       |
| Kapan           | slot jaringan kosong pertama setelah kiriman BOOT, lalu tiap 60 menit (`SOLARTANK_CHECKIN_INTERVAL_MS`, 15 menit sampai 24 jam) |
| Segera          | di slot kosong berikutnya bila ada hasil yang harus dilaporkan (setelan dipasang atau ditolak, pembaruan gagal)                 |
| Gagal           | dicoba lagi setelah 5, 10, 20, 40 menit, lalu paling jauh 60 menit                                                              |
| Jumlah per hari | 24 check-in + 720 kiriman bacaan = 744, dibanding 4.320 kiriman v1 (82,8% lebih sedikit; tanpa check-in 83,3%)                  |

Alat melapor apa yang **sedang** ia jalankan:

```
release=2.1.0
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
`update_chunk`). Jawaban yang rusak atau tidak lengkap ditolak seluruhnya: alat tidak memakai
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

### Setelan jarak jauh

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
   hidup yang baru.

Setelan di luar batas, atau yang gagal disimpan, ditolak alat. Setelan lama tetap dipakai, dan
penolakannya dilaporkan (`config_rejected`, alasan `invalid` atau `storage`).

### Pembaruan program lewat internet

Program disusun dan ditandatangani **di komputer pengembang**
([Membuat kunci dan menandatangani program](#membuat-kunci-dan-menandatangani-program)). Server
hanya menyimpan dan melayani program, dan hanya memegang kunci **publik**.

Program yang dikirim lewat internet harus **image pembaruan**: dikompilasi TANPA identitas (nama
dan sandi Wi-Fi, ID alat, kunci alat, alamat server), karena alat memakai identitas yang sudah
tersimpan. Isi tangki dan lokasi tetap dari paket alat itu, jadi **setiap image pembaruan khusus
satu alat**. Cara membuatnya (di komputer pengembang):

```
node scripts/firmware-update-image.mjs <folder solar_tank_firmware dari paket alat itu> \
  --versi 2.2.1 --keluaran <folder di luar repositori> --kunci-privat <private.key>
```

Skrip itu:

1. menyalin folder sketsa ke folder sementara;
2. mengosongkan identitas di `device_config.h` dan menyalakan `SOLARTANK_UPDATE_IMAGE 1`
   (kode alat hanya dipakai sebagai cap target);
3. mengompilasi;
4. memeriksa bahwa cap jenis `update` untuk alat itu ada, dan kunci serta Wi-Fi asli **tidak** ada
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
- ditujukan ke alat yang masih melapor versi di bawah `2.2.0`.

Syarat versi ini juga diperiksa saat pembaruan **ditawarkan** dan saat potongan diunduh. Alat yang
dipasang ulang ke paket lama `2.1.0` sesudah target dibuat tidak akan menerima image itu.

Yang **tidak** bisa diperiksa server: nama dan sandi Wi-Fi di dalam program, karena bentuknya
bebas. Itu dijaga oleh kompilasi firmware dan skrip di atas. Alat juga hanya memasang cap jenis
`update` untuk dirinya sendiri.

### Identitas alat yang bertahan setelah pembaruan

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

### Berkas yang tahan listrik padam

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

Alat mulai mengunduh hanya bila **semua** syarat ini terpenuhi (selain itu, pembaruan ditolak dan
dilaporkan):

| Syarat                                                                        | Bila tidak terpenuhi            |
| ----------------------------------------------------------------------------- | ------------------------------- |
| Alat dikompilasi dengan `public.key` dan `SOLARTANK_REMOTE_OTA_ENABLED 1`     | ditolak (`signature`)           |
| `update_device` = ID alat ini                                                 | ditolak (`target`)              |
| `update_profile` = profil hardware alat ini                                   | ditolak (`board`)               |
| Ruang flash kosong cukup                                                      | ditolak (`flash`)               |
| Memori bebas cukup untuk TLS + potongan 8 KB + buffer Updater 4 KB + cadangan | ditolak (`heap`)                |
| Kiriman bacaan terakhir sukses                                                | ditunda tanpa memakai percobaan |

Alur unduhan:

- Unduhan berjalan **satu potongan 8 KB per siklus kosong**. Program 529 KB butuh sekitar 65
  potongan, kira-kira 30 menit (simulasi).
- Setiap potongan diterima utuh ke memori dulu, baru dihitung SHA-256-nya, dicari capnya, dan
  ditulis ke flash. Potongan yang terputus tidak pernah tertulis setengah.
- Potongan gagal dicoba lagi di siklus berikutnya. Setelah 5 gagal berturut-turut, unduhan
  dibatalkan dengan aman (`download`).
- Selama jaringan tidak memenuhi syarat (misalnya server mati), alat tidak meminta potongan, lalu
  melanjutkan setelah jaringan pulih.

Program baru dipasang hanya bila tiga pemeriksaan ini lolos:

1. SHA-256 seluruh program sama dengan `update_sha256`.
2. Cap target untuk **alat ini** dan versi itu ditemukan di dalam program.
3. `Update.end()` di core ESP8266 mencocokkan tanda tangan dengan `public.key` yang dikompilasi.

Pemeriksaan 1 dan 2 dilakukan **sebelum potongan terakhir ditulis** ke flash. Alasannya ada di
`Updater.cpp` core 3.1.2:

- Updater yang belum menerima semua byte selalu dibuang oleh `Update.end(false)`.
- Updater yang sudah lengkap justru dipasang, bila tanda tangannya sah, walaupun programnya
  bukan untuk alat ini.

Jadi program yang gagal di pemeriksaan 1 atau 2 dibuang selagi byte terakhirnya belum ditulis.

Bila semuanya lolos, alat menyala ulang dengan program baru. Pembaruan baru dianggap **berhasil**
di server ketika check-in program baru melaporkan versi target.

Hasil yang belum dilaporkan disimpan di `/ftm-update.txt`, jadi tetap ada setelah restart.
Unduhan yang terputus karena listrik padam dilaporkan sebagai `restart`.

**Server** membatasi 3 percobaan per pembaruan, dengan jeda 1 jam × jumlah percobaan. Jadi tidak
pernah ada pembaruan yang diulang tanpa akhir.

### Untuk admin: halaman pengajuan perangkat

Buka **Admin → Pengajuan perangkat**, lalu **Tinjau** pada perangkat berstatus **Perangkat aktif**.
Kartu **Pemeliharaan jarak jauh** menampilkan:

| Baris                            | Arti                                                                                                                                                    |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Versi program, Check-in terakhir | Dari laporan check-in terakhir alat ("Belum pernah check-in" untuk firmware lama)                                                                       |
| Setelan berjalan                 | Yang **sedang dipakai** alat, menurut alat itu sendiri                                                                                                  |
| Interval status online           | Dasar status online/terlambat/offline di server; berubah hanya saat setelan baru terbukti terpasang                                                     |
| Setelan terakhir diminta         | Menunggu alat / Terpasang (dilaporkan alat) / Ditolak alat (dengan alasan) / Diganti setelan baru                                                       |
| Pembaruan program                | Versi lama → versi target, ukuran, percobaan, dan Menunggu alat / Sedang diunduh alat / Berhasil (dilaporkan alat) / Gagal (dengan alasan) / Dibatalkan |

Ubah setelan: isi tiga angka, klik **Simpan setelan untuk alat ini**. Alat mengambilnya saat
check-in berikutnya: biasanya dalam sekitar 1 jam, bisa lebih lama bila jaringan atau server
bermasalah.

Kirim pembaruan program:

1. Pengembang membuat **image pembaruan** untuk alat itu dengan
   `scripts/firmware-update-image.mjs` (lihat
   [Pembaruan program lewat internet](#pembaruan-program-lewat-internet)). Pengembang memberi admin
   berkas `.bin.signed`, versinya, dan SHA-256 yang dicetak skrip.
2. Admin memilih berkas, mengisi versi dan SHA-256, lalu klik **Unggah dan jadikan target**.
3. Server menolak program yang tanda tangannya tidak cocok dengan kunci publik server, yang capnya
   untuk alat/hardware/versi lain, yang SHA-256-nya beda, yang bukan program ESP8266, yang lebih
   besar dari batas, atau yang versinya sama dengan versi yang sedang berjalan.
4. Target lama yang belum selesai otomatis dibatalkan. **Hentikan tawaran pembaruan** hanya
   menghentikan tawaran di server. Program yang sudah terpasang di alat **tidak** dikembalikan ke
   versi sebelumnya; untuk kembali ke versi lama, kirim image pembaruan versi lama dengan nomor
   versi baru, atau pasang ulang lewat kabel USB.

Unggahan memakai rute admin khusus `/api/device-maintenance/images` dengan batas ukurannya sendiri
(1 MiB + 64 KB). Semua rute lain lewat web tetap dibatasi 64 KB, dan rute perangkat
pemeliharaan tidak tersedia lewat web (perangkat bicara langsung ke backend).

### Untuk pengelola server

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
   firmware-nya 2.1.0 atau lebih baru. Jangan mengganti pasangan kunci setelah alat terpasang: alat
   hanya menerima program yang ditandatangani kunci privat pasangan `public.key`-nya.

### Saklar kompilasi

| Saklar                           | Bawaan    | Arti                                                                                   |
| -------------------------------- | --------- | -------------------------------------------------------------------------------------- |
| `SOLARTANK_FIRMWARE_RELEASE`     | `"2.2.0"` | versi program yang dilaporkan dan dicap                                                |
| `SOLARTANK_UPDATE_IMAGE`         | 0         | 1 = image pembaruan: identitas WAJIB kosong (kompilasi ditolak bila terisi)            |
| `SOLARTANK_UPDATE_TARGET_DEVICE` | `""`      | kode alat tujuan untuk cap target image pembaruan (diisi skrip)                        |
| `SOLARTANK_CHECKIN_INTERVAL_MS`  | 3600000   | jarak check-in rutin                                                                   |
| `SOLARTANK_REMOTE_OTA_ENABLED`   | 1         | 0 = tolak semua pembaruan lewat internet                                               |
| `SOLARTANK_LOCAL_OTA_ENABLED`    | 1         | 0 = tidak ada OTA lokal (ArduinoOTA) walau ada `public.key`; paket dashboard memakai 0 |
| `SOLARTANK_UPDATE_CHUNK_BYTES`   | 8192      | ukuran potongan unduhan (1024–16384)                                                   |

Pemeliharaan jarak jauh butuh `SOLARTANK_HTTP_STEP_TIMEOUT_MS` minimal 2500 (bawaan 5000): kompilasi
ditolak bila lebih kecil, supaya potongan terakhir tetap punya waktu baca dan waktu pemeriksaan.

### Memori dan flash (kompilasi `esp8266:esp8266:nodemcuv2`, konfigurasi contoh)

| Ukuran                             | d76e98b (sebelum FW-REMOTE) | a322022 (2.1.0) | Sekarang (2.2.0) |
| ---------------------------------- | --------------------------- | --------------- | ---------------- |
| RAM global, dengan `public.key`    | 34.080 B                    | 36.540 B        | 37.560 B         |
| IRAM, dengan `public.key`          | 61.339 B                    | 61.339 B        | 61.339 B         |
| Kode di flash, dengan `public.key` | 478.376 B                   | 488.532 B       | 493.340 B        |
| RAM global, tanpa `public.key`     | 33.192 B                    | 35.668 B        | 36.688 B         |
| Kode di flash, tanpa `public.key`  | 470.604 B                   | 480.664 B       | 485.488 B        |

Tambahan 2.2.0 (sekitar 1 KB RAM) terutama identitas yang dipakai (472 B) dan aturan berkas
aman. Buffer sekali pakai saat menyala dipesan dari heap, bukan tumpukan 4 KB.

Tata letak flash bawaan nodemcuv2 adalah **4M2M**: 2 MiB untuk program dan 2 MiB untuk LittleFS.

- Program dengan `public.key` berukuran 534.144 B, atau 534.404 B sesudah ditandatangani.
- Ruang kosong untuk program baru (rumus `ESP.getFreeSketchSpace()` di core 3.1.2) sekitar
  1.560.576 B.
- Jadi program sebesar ini **muat** (dicetak `pnpm firmware:compile`).
- Memori bebas sebenarnya selama unduhan baru bisa diukur di alat.

### Pemulihan lewat kabel USB

OTA standar ESP8266 tidak bisa kembali sendiri ke program lama. Bila program baru menyala tetapi
tidak pernah check-in, status pembaruan di server tetap **sedang berjalan**, tidak pernah
berhasil. Penyebabnya misalnya program rusak atau kunci salah. Pemulihannya:

1. Admin membatalkan pembaruan di halaman admin (supaya tidak ditawarkan lagi).
2. Admin menyiapkan **paket ganti firmware** baru untuk alat itu. Kunci barunya berlaku setelah
   kiriman pertama (aturan di [Ganti firmware perangkat yang sudah aktif](#ganti-firmware-perangkat-yang-sudah-aktif)).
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

### Bila nanti alamat server atau Wi-Fi perlu diubah dari jauh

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

### Yang belum terbukti tanpa alat

Semua aturan di atas sudah dibuktikan dengan:

- tes di komputer (`pnpm firmware:test`);
- simulasi 24 jam (check-in, setelan, dan unduhan yang tidak melewatkan jadwal ukur);
- tes server dengan database lokal.

Yang belum terbukti:

- lama jabat tangan TLS dan tulis flash per potongan di ESP8266 sungguhan;
- memori bebas selama unduhan;
- `Update.end()` dengan tanda tangan sungguhan;
- perilaku saat listrik padam di tengah unduhan atau saat menulis berkas;
- satu kali penyalaan ulang dengan image pembaruan, memakai identitas tersimpan.

Daftar uji mejanya ada di catatan uji alat FW-REMOTE.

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
[Kenapa belum ada antrean kiriman](#kenapa-belum-ada-antrean-kiriman)).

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
  atau kompilasi ulang (lihat [Pemeliharaan jarak jauh](#pemeliharaan-jarak-jauh)).
- **Belum ada penyimpanan kiriman di berkas**, karena server belum menyimpan bacaan susulan dengan
  benar (lihat [Kenapa belum ada antrean kiriman](#kenapa-belum-ada-antrean-kiriman)). Selama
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
  dikirim dari jauh (lihat [Pemeliharaan jarak jauh](#pemeliharaan-jarak-jauh)); program yang
  rusak setelah terpasang hanya bisa dipulihkan lewat kabel USB.
- Tegangan baterai tetap dikirim 3,70 V dan kecepatan suara tetap 29,1 µs per cm, sama dengan
  v1.
- RSSI dibaca sekali per kiriman dan dipakai untuk ketiga kolom RSSI. Di v1 nilainya dibaca tiga
  kali, jadi bisa sedikit berbeda antarkolom.

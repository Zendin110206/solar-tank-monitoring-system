# Firmware v2: hemat kirim

Per 20 Desember 2026. Templat firmware v2 ada di
`firmware/templates/solartank-esp8266-ultrasonic-v2/`, di samping v1 yang tetap dibekukan.
Pembuat paket firmware di server **masih** memakai v1. v2 sudah dikompilasi dan diuji di
komputer, tetapi **belum diuji di alat fisik**.

Sejak 20 Desember 2026, v2 juga **memeriksa sertifikat server** sebelum mengirim lewat
`https://` (lihat [Pemeriksaan sertifikat server](#pemeriksaan-sertifikat-server-tls)).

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
| Pengaturan lewat kabel serial              | Hanya sampai alat restart                          | Alamat server, interval ukur, interval tanda hidup, dan ambang perubahan bisa disimpan (`SAVE`)         | Tetap ada setelah listrik padam                                                 |
| Pembaruan program lewat Wi-Fi lokasi (OTA) | Sandi boleh kosong                                 | Sandi wajib; kompilasi gagal bila kosong atau kurang dari 8 karakter                                    | Orang lain di Wi-Fi lokasi tidak bisa mengganti program                         |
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
- Kiriman BOOT atau CHANGE yang gagal setelah 3 percobaan dicoba lagi pada pengukuran valid
  berikutnya, dengan angka terbaru. Tanda hidup yang gagal otomatis dicoba lagi karena
  waktunya belum diperbarui.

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
| `SOLARTANK_POST_RETRY_COUNT`           | 3            | Sama dengan v1                                                                                    |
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

## Syarat sebelum alat dipasangi v2

Firmware v2 **belum boleh dipasang di alat lapangan** sampai tiga syarat ini terpenuhi:

1. **Pemeriksaan sertifikat TLS: sudah ada di kode, belum diuji di alat.** Uji meja harus
   membuktikan koneksi ke alamat server sungguhan berhasil, server dengan sertifikat lain
   ditolak, kiriman ditahan selama jam belum disetel, dan memori cukup (lihat bagian
   pemeriksaan sertifikat).
2. **Uji meja dengan alat sungguhan lulus** (sensor, Wi-Fi, listrik padam, LittleFS, OTA, TLS).
3. **Interval tersimpan di daftar perangkat sudah 120 detik** untuk alat itu (lihat di bawah).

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
Karena itu, untuk setiap alat yang dipasangi v2, nilai interval tersimpan harus diubah ke 120
detik **sebelum** pemasangan. Langkah ini dilakukan petugas yang berwenang atas database
server; firmware dan kode server di paket ini tidak mengubahnya.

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
- menjalankan simulasi 24 jam untuk delapan keadaan, lalu gagal bila target tidak terpenuhi;
- menjalankan bukti pemeriksaan sertifikat (`scripts/firmware-tls-proof.mjs`, tanpa internet):
  komentar setiap sertifikat akar cocok dengan isinya, perantara yang dipakai server sekarang
  memang ditandatangani akar itu, lalu server HTTPS lokal dengan CA uji sekali pakai ditolak oleh
  klien yang hanya memercayai akar asli (tanpa data terkirim) dan diterima oleh klien yang
  memercayai CA uji. Nama server yang salah dan sertifikat dari CA lain juga ditolak. Bagian
  terakhir ini membuktikan cara kerja pemeriksaan dengan TLS milik Node.js, **bukan** bukti
  perilaku ESP8266; perilaku di alat dibuktikan lewat uji meja.

Contoh payload hasil tes disimpan di `firmware/tests/fixtures/`. Tes server
(`src/features/monitoring/tests/ingest-firmware-v2-payload.test.ts`) mengirim contoh itu ke
`/api/ingest` dan memastikan baris yang tersimpan sama dengan kiriman v1.

Hasil simulasi per 20 Desember 2026 (tangki balok 1.200 L; tangki harian 242,5 L memberi angka
kiriman yang sama). Angka ini berlaku untuk delapan keadaan buatan di bawah, bukan janji untuk semua
keadaan lapangan. Riak sensor nyata yang lebih besar dari ±1 cm, atau isi tangki yang sering
berubah, menambah jumlah kiriman; angka lapangan baru diketahui dari uji alat:

| Keadaan                                                             | Kiriman per hari | Dibanding v1 | Catatan                                                                                                  |
| ------------------------------------------------------------------- | ---------------- | ------------ | -------------------------------------------------------------------------------------------------------- |
| Stabil, riak ±1 cm                                                  | 720              | −83,3%       | 1 BOOT + 719 tanda hidup                                                                                 |
| Isi ulang +30% dalam 5 menit                                        | 732              | −83,1%       | CHANGE 40 detik sejak terlihat, lalu 14 kiriman cepat                                                    |
| Genset 4 jam, turun pelan                                           | 720              | −83,3%       | Terbawa tanda hidup; selisih terbesar dengan kiriman terakhir 1 L                                        |
| Turun mendadak −20% dalam 1 menit                                   | 733              | −83,0%       | CHANGE 40 detik sejak terlihat                                                                           |
| 30% pantulan hilang + sensor buta 3 × 10 menit                      | 684              | −84,2%       | 768 pengukuran tidak valid, 0 dikirim                                                                    |
| Restart dua kali                                                    | 720              | −83,3%       | BOOT dikirim lagi setiap kali                                                                            |
| Server mati 10 menit saat isi ulang                                 | 757              | −82,5%       | CHANGE yang gagal terkirim begitu server hidup                                                           |
| Jam belum disetel 10 menit setelah menyala, isi ulang di menit ke-4 | 715              | −83,4%       | 30 kiriman ditahan tanpa koneksi; BOOT terkirim di detik ke-600 dengan isi terbaru, 0 perubahan terlewat |

## Mengompilasi

```powershell
pnpm firmware:compile
```

Butuh `arduino-cli` dengan core `esp8266:esp8266` (isi variabel `ARDUINO_CLI` bila tidak ada di
PATH). Program tidak pernah diunggah ke alat. Perintah ini:

1. mengompilasi v2 untuk NodeMCU (`esp8266:esp8266:nodemcuv2`) memakai konfigurasi **contoh** di
   `contoh-konfigurasi/`, mencetak ukuran flash dan RAM, dan memastikan tidak ada peringatan
   kompilator serta program contoh bukan mode lab;
2. memastikan konfigurasi yang menyalakan saklar lab `SOLARTANK_TLS_INSECURE_LAB` ditolak
   sebelum kompilasi, lalu dengan sengaja mengompilasi varian lab sebagai bukti bahwa varian itu
   memberi peringatan kompilator dan peringatan saat alat menyala;
3. memastikan kompilasi tanpa sandi OTA ditolak.

Hasil antara disimpan di folder sementara sistem (`ftm-firmware-compile`), jadi kompilasi
pertama sekitar 6 menit dan berikutnya lebih cepat. Folder itu aman dihapus.

Ukuran program dengan konfigurasi contoh (core ESP8266 3.1.2, dikompilasi 20 Desember 2026):

| Memori                     | v2 sebelum pemeriksaan sertifikat | v2 dengan pemeriksaan sertifikat |
| -------------------------- | --------------------------------: | -------------------------------: |
| RAM global (dari 80.192 B) |                    34.168 B (42%) |                   33.160 B (41%) |
| IRAM (dari 65.536 B)       |                    61.339 B (93%) |                   61.339 B (93%) |
| Flash (dari 1.048.576 B)   |                   451.036 B (43%) |                  471.412 B (44%) |

RAM global turun walau ada kode TLS baru, karena teks pesan serial kini disimpan di flash
(`F("...")`). Sertifikat akar juga disimpan di flash dan baru disalin ke memori saat alat menyala
(lihat bagian memori di atas). IRAM 93% sudah sama sejak v1 dan berasal dari core serta Wi-Fi.

Untuk alat sungguhan, gunakan `device_config.h` dan `hardware_profile.h` dari paket firmware
perangkat itu, lalu isi `SOLARTANK_WIFI_SSID`, `SOLARTANK_WIFI_PASSWORD`, dan
`SOLARTANK_OTA_PASSWORD` di komputer teknisi. Nilai itu tidak pernah disimpan ke Git.

## Batas yang diketahui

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
- **Belum ada konfigurasi jarak jauh.** Pengaturan diubah lewat kabel serial atau kompilasi
  ulang.
- **Belum ada penyimpanan kiriman di berkas.** Selama server mati, hanya kiriman BOOT atau
  CHANGE terakhir yang diingat (di RAM). Tanda hidup yang terlewat tidak dikirim ulang, dan
  semuanya hilang bila listrik padam sebelum terkirim.
- **Pembuat paket firmware di server masih v1.** Paket v2 belum bisa diunduh dari dashboard.
- Tegangan baterai tetap dikirim 3,70 V dan kecepatan suara tetap 29,1 µs per cm, sama dengan
  v1.
- RSSI dibaca sekali per kiriman dan dipakai untuk ketiga kolom RSSI. Di v1 nilainya dibaca tiga
  kali, jadi bisa sedikit berbeda antarkolom.

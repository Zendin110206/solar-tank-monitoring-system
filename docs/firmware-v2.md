# Firmware v2: hemat kirim

Per 20 Desember 2026. Templat firmware v2 ada di
`firmware/templates/solartank-esp8266-ultrasonic-v2/`, di samping v1 yang tetap dibekukan.
Pembuat paket firmware di server **masih** memakai v1. v2 sudah dikompilasi dan diuji di
komputer, tetapi **belum diuji di alat fisik**.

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
| TLS (koneksi terenkripsi)                  | Tanpa memeriksa sertifikat server                  | Sama                                                                                                    | Batas yang diketahui, lihat bawah                                               |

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

1. **Pemeriksaan sertifikat TLS sudah ada.** v2 masih memakai `setInsecure()`, sama dengan v1,
   jadi alat belum memeriksa bahwa server yang dihubunginya benar. Ini penghambat rilis ke alat
   nyata, bukan sekadar catatan. Pengembangan dan uji logika dengan konfigurasi contoh yang
   terpisah tetap boleh.
2. **Uji meja dengan alat sungguhan lulus** (sensor, Wi-Fi, listrik padam, LittleFS, OTA).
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

Butuh `g++` (atau isi variabel `CXX`). Perintah ini:

- menjalankan tes logika penyaring pantulan, rumus tangki, aturan kirim, dan pengaturan;
- mengambil fungsi asli firmware v1 dari templatnya, lalu membuktikan bahwa rumus tangki, alamat
  ingest, dan isi kiriman v2 sama persis dengan v1 untuk masukan yang sama;
- menjalankan simulasi 24 jam untuk tujuh keadaan, lalu gagal bila target tidak terpenuhi.

Contoh payload hasil tes disimpan di `firmware/tests/fixtures/`. Tes server
(`src/features/monitoring/tests/ingest-firmware-v2-payload.test.ts`) mengirim contoh itu ke
`/api/ingest` dan memastikan baris yang tersimpan sama dengan kiriman v1.

Hasil simulasi per 20 Desember 2026 (tangki balok 1.200 L; tangki harian 242,5 L memberi angka
kiriman yang sama). Angka ini berlaku untuk tujuh keadaan buatan di bawah, bukan janji untuk semua
keadaan lapangan. Riak sensor nyata yang lebih besar dari ±1 cm, atau isi tangki yang sering
berubah, menambah jumlah kiriman; angka lapangan baru diketahui dari uji alat:

| Keadaan                                        | Kiriman per hari | Dibanding v1 | Catatan                                                           |
| ---------------------------------------------- | ---------------- | ------------ | ----------------------------------------------------------------- |
| Stabil, riak ±1 cm                             | 720              | −83,3%       | 1 BOOT + 719 tanda hidup                                          |
| Isi ulang +30% dalam 5 menit                   | 732              | −83,1%       | CHANGE 40 detik sejak terlihat, lalu 14 kiriman cepat             |
| Genset 4 jam, turun pelan                      | 720              | −83,3%       | Terbawa tanda hidup; selisih terbesar dengan kiriman terakhir 1 L |
| Turun mendadak −20% dalam 1 menit              | 733              | −83,0%       | CHANGE 40 detik sejak terlihat                                    |
| 30% pantulan hilang + sensor buta 3 × 10 menit | 684              | −84,2%       | 768 pengukuran tidak valid, 0 dikirim                             |
| Restart dua kali                               | 720              | −83,3%       | BOOT dikirim lagi setiap kali                                     |
| Server mati 10 menit saat isi ulang            | 757              | −82,5%       | CHANGE yang gagal terkirim begitu server hidup                    |

## Mengompilasi

```powershell
pnpm firmware:compile
```

Butuh `arduino-cli` dengan core `esp8266:esp8266` (isi variabel `ARDUINO_CLI` bila tidak ada di
PATH). Perintah ini mengompilasi v2 untuk NodeMCU (`esp8266:esp8266:nodemcuv2`) memakai
konfigurasi **contoh** di `contoh-konfigurasi/`, mencetak ukuran flash dan RAM, lalu memastikan
kompilasi tanpa sandi OTA ditolak. Program tidak pernah diunggah ke alat.

Untuk alat sungguhan, gunakan `device_config.h` dan `hardware_profile.h` dari paket firmware
perangkat itu, lalu isi `SOLARTANK_WIFI_SSID`, `SOLARTANK_WIFI_PASSWORD`, dan
`SOLARTANK_OTA_PASSWORD` di komputer teknisi. Nilai itu tidak pernah disimpan ke Git.

## Batas yang diketahui

- **TLS belum memeriksa sertifikat server**, sama dengan v1 (`setInsecure`). Koneksi tetap
  terenkripsi, tetapi alat belum bisa memastikan lawan bicaranya server yang benar.
  Pemeriksaan sertifikat direncanakan di paket berikutnya dan menjadi syarat sebelum v2 dipasang
  di alat lapangan.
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

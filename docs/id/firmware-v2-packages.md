# Firmware v2: paket dan ganti firmware

[English](../firmware-v2-packages.md) | **Bahasa Indonesia**

> **Dicocokkan dengan kode di branch `dev` (versi program 2.3.0) pada 24 Desember 2026.** [Firmware v2](firmware-v2.md) adalah halaman utamanya. Baca dulu di sana [syarat sebelum alat dipasangi v2](firmware-v2.md#syarat-sebelum-alat-dipasangi-v2).

Paket firmware adalah berkas ZIP berisi program untuk satu perangkat. Halaman ini menjelaskan cara mendapat paket v2 untuk perangkat baru, dan cara memindahkan perangkat yang sudah aktif ke firmware lain.

## Paket v2 dari dashboard

Sejak 21 Desember 2026, firmware v2 terdaftar di katalog template firmware (migrasi
`010_add_firmware_v2_catalog_mysql.sql`). Paket selalu berisi firmware terbaru yang cocok untuk
alatnya, jadi tidak ada yang perlu memilih versi. Sekarang itu berarti v2:

1. Admin membuka pengajuan di menu **Tinjau Pengajuan**, lalu klik **Setujui**.
2. Server membuat paket ZIP, mengirim link unduhnya ke pengaju, dan mendaftarkan perangkat
   (belum aktif) dengan interval lapor sesuai firmware: **20 detik untuk v1, 120 detik untuk v2**.
3. Perangkat aktif seperti biasa pada kiriman pertama dengan kunci dari paket itu.

Formulir pengajuan untuk pengguna biasa **tidak berubah**. Server masih menerima versi lama dari keluarga firmware yang sama, tetapi tidak ada halaman yang menawarkannya.

Isi paket v2 (semua di dalam folder `solar_tank_firmware/`, supaya Arduino IDE langsung bisa
membuka dan mengompilasinya):

| Berkas                                   | Asal                                                                                                                                  |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `solar_tank_firmware.ino` dan tab `.ino` | Salinan apa adanya dari templat v2                                                                                                    |
| Semua berkas `.h` templat v2             | Salinan apa adanya (tanpa folder `contoh-konfigurasi`)                                                                                |
| `device_config.h`                        | Dibuat server: isi sama dengan paket v1 (alamat, ID, kunci perangkat, tangki), ditambah bagian v2                                     |
| `hardware_profile.h`                     | Dibuat server, sama dengan paket v1                                                                                                   |
| `public.key`                             | Hanya bila server punya kunci publik tanda tangan (`FTM_FIRMWARE_SIGNING_PUBLIC_KEY`)                                                 |
| `README_LANGKAH_UPLOAD.md`               | Catatan pemasangan singkat: versi program, jarak sensor, pilihan di menu **Tools** Arduino IDE, dan apa yang harus terlihat di serial |
| `manifest.json`                          | Ringkasan paket dengan versi program (`programRelease`), tanpa kunci perangkat dan tanpa sandi OTA                                    |

Dengan `public.key` semuanya berjumlah 22 berkas. Email dengan tautan unduhnya menyebut firmware, jumlah berkas, dan folder paket ini.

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
  ([Pemeliharaan jarak jauh](firmware-v2-maintenance.md)). Tanpa kunci itu, pembaruan program tetap
  lewat kabel USB; setelan jarak jauh tetap jalan. `manifest.json` mencatatnya sebagai
  `remoteUpdateEnabled`.
- Server tidak pernah membuat, menyimpan, atau mengirim kunci tanda tangan **privat**.

Paket v1 tetap sama persis byte demi byte (tes snapshot paket v1).

## Ganti firmware perangkat yang sudah aktif

Sejak 21 Desember 2026, admin bisa memindahkan perangkat yang **sudah aktif** ke firmware lain
(misalnya dari v1 ke v2) tanpa mendaftarkannya ulang. ID perangkat, STO, tangki, dan semua
riwayat bacaan tetap sama; tidak ada yang dihapus atau dibuat ulang.

1. Admin membuka pengajuan berstatus **Perangkat aktif** di menu **Tinjau Pengajuan**. Kartu **Firmware alat** menunjukkan firmware yang sekarang terbukti terpasang.
2. Admin memeriksa jarak sensor di kartu itu ([aturannya](#aturan-jarak-sensor)), lalu klik **Siapkan paket firmware v2**.
   Server membuat paket baru (dengan kunci perangkat baru) dan mengirim link unduhnya ke pengaju.
   Kartu yang sama lalu menampilkan paketnya dengan tombol **Unduh paket**. Status pengajuan tetap **Perangkat aktif**.
3. Teknisi mengunduh paket, mengisi Wi-Fi, dan meng-upload lewat kabel USB.
4. Kiriman pertama dari firmware baru menyelesaikan pergantian (aturan di bawah).

Hanya admin yang bisa menyiapkan paket ini; pengguna biasa mendapat penolakan yang sama seperti
aksi admin lain.

Paket yang sudah terpasang tidak ditawarkan lagi. Untuk alat yang diganti, harus diprogram ulang,
atau jarak sensornya berubah, siapkan paket baru. **Buat ulang paket** di menu kecil kartu itu mengganti paket yang
masih menunggu dipasang.

Paket hanya bisa dibuka dengan `DEVICE_PACKAGE_ENCRYPTION_KEY` yang dipakai saat membuatnya.
Setelah pindah ke server dengan kunci lain, FTM menolak paket dari server lama dan menyebutkan
apa yang harus dilakukan. Alat yang sudah terpasang tidak terpengaruh.

### Aturan kunci perangkat

| Saat                                                   | Kunci lama (firmware lama) | Kunci baru (paket ganti firmware)     |
| ------------------------------------------------------ | -------------------------- | ------------------------------------- |
| Paket ganti firmware baru disiapkan atau belum diunduh | Diterima                   | Ditolak                               |
| Paket sudah diunduh, alat belum mengirim               | Diterima                   | Diterima, dan menjadi kiriman pertama |
| Sesudah kiriman pertama dengan kunci baru tersimpan    | **Ditolak**                | Diterima                              |

- Kunci berganti setelah kiriman pertama dengan kunci baru tersimpan, dalam satu transaksi database. Kiriman yang ditolak atau gagal disimpan tidak mengganti apa pun. Dua kiriman yang datang bersamaan tetap diterima, dan pergantian hanya dicatat sekali
  (`firmware_change_activated` di catatan provisioning).
- Bila upload gagal atau alat dengan firmware baru tidak pernah tersambung, firmware lama tetap
  bisa mengirim dengan kunci lama. Tidak ada yang terkunci.
- Admin bisa menyiapkan paket ganti firmware lagi kapan saja. Paket ganti firmware sebelumnya yang
  belum terpasang otomatis dicabut, sehingga hanya kunci baru terakhir yang bisa berlaku.
  **Cabut akses** tetap ada seperti sebelumnya.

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

### Aturan jarak sensor

Jarak sensor adalah jarak dari sensor ke garis tangki penuh ([acuan sensor](domain-model.md#acuan-sensor)). Alat mengurangkannya sendiri, dengan angka di dalam programnya. Jadi angka yang salah hanya bisa dibetulkan bersama program baru:

1. Seseorang mengukur jaraknya di lokasi, dari sensor ke permukaan solar saat tangki penuh.
2. Admin mengisinya di kartu **Firmware alat**, di kolom **Jarak sensor ke garis penuh**, lalu menyiapkan paketnya. Kolomnya dimulai dari angka yang dipakai FTM sekarang. Bila angka itu tidak mungkin benar, kolomnya dimulai kosong.
3. Teknisi memasang paketnya. Angka baru mulai berlaku pada kiriman pertama program barunya.

FTM menolak angka yang tidak mungkin benar, dengan pesan yang sama seperti di formulir pengajuan: isian kosong, kurang dari 2 cm, atau angka yang tidak lebih kecil dari tinggi (atau diameter) tangki. Mulai setengah tingginya, angkanya diterima tetapi admin diminta memeriksanya.

| Saat                                                               | Angka di program alat | Angka di FTM |
| ------------------------------------------------------------------ | --------------------- | ------------ |
| Paket baru disiapkan atau diunduh, dan program lama masih berjalan | Lama                  | Lama         |
| Kiriman pertama program baru ditolak atau gagal disimpan           | Baru                  | Lama         |
| Sesudah kiriman pertama program baru tersimpan                     | Baru                  | **Baru**     |

- FTM mengambil angka baru dalam transaksi yang sama dengan kunci dan interval, untuk tangkinya dan untuk pengajuannya. Semuanya berganti, atau tidak satu pun.
- Kiriman pertama program baru sudah dibandingkan dengan angkanya sendiri. Jadi kiriman itu tidak ditandai berbeda, walaupun saat itu yang tersimpan masih angka lama.
- Bacaan yang sudah tersimpan tetap seperti semula. Tidak ada yang dihitung ulang.
- **Buat ulang paket** dimulai dari angka di paket yang menunggu, jadi pembetulannya tidak hilang.
- Halaman **Audit Keamanan** punya dua catatan di bawah **Setelan tangki**: siapa yang menyiapkan angka baru, dan kapan FTM mulai memakainya. Keduanya menyebut angka lama dan angka baru.
- `README_LANGKAH_UPLOAD.md` di dalam paket menyebut angkanya, supaya teknisi bisa mencocokkannya dengan keadaan di lokasi sebelum upload.
- Selama paketnya menunggu, angkanya disimpan di catatan pembuatan paket itu (`firmware_change_package_created`), jadi database tidak butuh kolom baru. Paket buatan FTM versi sebelumnya tidak punya angka di sana, dan membiarkan angka di FTM seperti semula.

### Yang belum terbukti di alat sungguhan

Semua aturan di atas dibuktikan dengan tes otomatis dan uji di komputer dengan database lokal. Yang belum terbukti: paket ganti firmware dari dashboard dipasang di ESP8266 sungguhan, lalu kiriman pertamanya lewat TLS ke alamat server sungguhan mengganti kunci, interval, dan jarak sensor seperti di atas.

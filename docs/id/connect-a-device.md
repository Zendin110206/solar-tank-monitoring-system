# Menyambungkan perangkat

[English](../connect-a-device.md) | **Bahasa Indonesia**

Halaman ini menjelaskan cara menyambungkan perangkat sungguhan ke FTM: ESP8266 dengan sensor ultrasonik yang mengukur solar di dalam tangki. Isinya dicocokkan dengan kode pada 22 Desember 2026. Untuk mencoba FTM tanpa alat apa pun, pakai [simulator](../../README.id.md#mencoba-tanpa-perangkat).

## Keselamatan lebih dulu

- Bekerja di dekat bahan bakar hanya dengan izin, dan bersama orang yang memahami aturan keselamatannya.
- Jangan pernah mengebor atau membuka tangki sendiri.
- Jangan menaruh rangkaian terbuka di dekat bahan bakar.
- Uji dulu dengan wadah berisi air, di tempat yang aman.

FTM membantu membaca isi tangki. FTM tidak membuktikan bahwa sebuah sensor aman dipasang. Baca [batasan dan keselamatan](safety-and-limitations.md) sebelum mendekati tangki sungguhan.

## Yang dibutuhkan

| Bagian                              | Keterangan                                                                                                                               |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| NodeMCU 1.0 (ESP-12E)               | Komputer kecil dengan chip ESP8266 dan Wi-Fi.                                                                                            |
| Sensor ultrasonik HC-SR04           | Trigger ke pin D5, echo ke pin D6. Versi yang umum bekerja dengan 5 volt, sedangkan pin ESP8266 dengan 3,3 volt, jadi lindungi pin echo. |
| Kabel USB dan komputer              | Untuk mengunggah program.                                                                                                                |
| Arduino IDE dengan dukungan ESP8266 | Programnya hanya memakai pustaka bawaan dukungan itu. Sudah dikompilasi dengan paket ESP8266 versi 3.1.2.                                |
| Wi-Fi di lokasi tangki              | ESP8266 bekerja dengan jaringan 2,4 GHz.                                                                                                 |
| Backend FTM dengan alamat HTTPS     | Harus bisa dijangkau perangkat. Lihat bagian berikutnya.                                                                                 |

Repositori ini belum punya diagram kabel.

## Beri backend alamat yang bisa dijangkau perangkat

Backend yang dinyalakan dengan `pnpm dev:backend` hanya mendengarkan komputer sendiri, jadi tidak ada perangkat yang bisa menjangkaunya. Panduan [aplikasi web di Vercel, backend di PC sendiri](deploy-pc-vercel.md) menunjukkan salah satu cara mendapatkan alamat yang diawali `https://`.

Isi alamat itu di pengaturan backend `DEVICE_INGEST_BASE_URL`, misalnya `https://api.example.test`, **sebelum** membuat paket. FTM menuliskannya ke dalam program perangkat. Tanpa pengaturan ini, programnya berisi alamat situs web (`APP_BASE_URL`), dan situs web tidak menerima bacaan.

## Buat program untuk perangkat

1. Masuk dan buka **Pengajuan Perangkat**.
2. Isi lokasi, bentuk dan ukuran tangki, serta gensetnya. Daftar **Regional** dan **Wilayah** berisi kode organisasi yang menjalankan pilot; untuk percobaan boleh pilih yang mana saja. Kolom **Jarak sensor ke garis penuh (cm)** dijelaskan di bagian berikutnya. Klik **Ajukan perangkat**.
3. Sebagai admin, buka **Tinjau Pengajuan** dan klik nama STO-nya. Empat langkah di bagian atas menunjukkan sudah sampai mana pengajuannya.
4. Klik **Setujui**. Paketnya berisi firmware terbaru, yaitu program untuk perangkat.
5. Server membuat lokasi, tangki, dan perangkat, yang belum aktif. Server juga membuat kunci rahasia untuk perangkat itu dan berkas ZIP berisi programnya, yaitu paket firmware.
6. Orang yang mengajukan perangkat menerima email berisi tautan ke berkas ZIP. Selama pengaturannya tidak diubah, tautan itu berlaku 7 hari dan untuk 3 kali unduh. Admin juga bisa mengklik **Unduh paket** di halaman yang sama kapan saja; jatah tautannya tidak berkurang.

Berkas `device_config.h` di dalam paket berisi kunci rahasia perangkat. Jangan membagikan paketnya, dan jangan pernah memasukkannya ke Git.

## Angka yang harus diukur sendiri

Formulirnya meminta **Jarak sensor ke garis penuh (cm)**, yang juga disebut acuan sensor. Isi jarak dari sensor ke **batas solar tertinggi**, yaitu permukaan saat tangki penuh. Gambar kecil di formulir menunjukkan jarak yang dimaksud.

Jangan mengisi tinggi tangki. Bila angka ini terlalu besar, tangki terlihat lebih penuh daripada sebenarnya. Beginilah yang terjadi pada tangki setinggi 60 cm, bila sensornya 5 cm di atas batas tertinggi:

| Isi sebenarnya | Terbaca bila diisi `5` (benar) | Terbaca bila diisi `60` (salah) |
| -------------- | ------------------------------ | ------------------------------- |
| Penuh          | 100%                           | **Bacaan tidak wajar**          |
| Setengah       | 50%                            | **Bacaan tidak wajar**          |
| Kosong         | 0%                             | 92%                             |

**Bacaan tidak wajar** berarti sensornya melihat sesuatu yang jauh lebih dekat daripada garis tangki penuh. FTM lalu tidak menampilkan isinya dan meminta pemeriksaan di lokasi ([aturannya](domain-model.md#bacaan-tidak-wajar)).

Formulir menolak isian kosong, `0`, dan angka yang tidak lebih kecil dari tinggi tangki. Angka setengah tinggi tangki atau lebih diterima, tetapi admin diminta memeriksanya. Sisakan beberapa sentimeter antara sensor dan batas tertinggi: programnya mengabaikan semua yang lebih dekat dari 2 cm.

Bila angkanya belakangan ternyata salah, perangkatnya tidak perlu didaftarkan ulang. Ukur lagi, lalu minta admin mengisi angka barunya saat menyiapkan [paket firmware baru](firmware-v2-packages.md#aturan-jarak-sensor).

## Unggah programnya

1. Ekstrak berkas ZIP.
2. Buka `solar_tank_firmware.ino` di Arduino IDE.
3. Isi `SOLARTANK_WIFI_SSID` (nama jaringan Wi-Fi) dan `SOLARTANK_WIFI_PASSWORD`. Di firmware v1 keduanya ada di bagian atas `solar_tank_firmware.ino`, di firmware v2 di `device_config.h`.
4. Pilih **NodeMCU 1.0 (ESP-12E Module)** dan port USB yang benar, lalu klik **Upload**.
5. Buka Serial Monitor dengan kecepatan 115200 baud. Perangkat menampilkan hasil pengukurannya dan jawaban server.

Berkas `README_LANGKAH_UPLOAD.md` di dalam paket mengulang langkah-langkah ini.

## Periksa hasilnya

Bacaan pertama dengan kunci yang benar mengaktifkan perangkat di FTM. Sejak itu perangkatnya tampil di dashboard. Cocokkan isinya dengan pengukuran sungguhan di tangki, sebaiknya pada lebih dari satu ketinggian.

Ini jawaban yang mungkin muncul dari server:

| Jawaban | Arti                                                                              |
| ------- | --------------------------------------------------------------------------------- |
| `201`   | Bacaan tersimpan.                                                                 |
| `401`   | Kunci rahasianya salah. Pastikan paket yang diunggah memang milik perangkat ini.  |
| `403`   | Perangkat belum siap atau tidak aktif. Unduh dulu paketnya lewat tautan di email. |
| `404`   | FTM tidak mengenal perangkat itu, atau alamatnya milik situs web, bukan backend.  |
| `429`   | Terlalu banyak bacaan: lebih dari 120 dalam satu menit.                           |

Semua jawaban tercantum di [kontrak API](api-contract.md#post-apiingest).

Bila bacaannya tersimpan tetapi dashboard menampilkan **Bacaan tidak wajar**, periksa dua hal: apakah ada sesuatu tepat di depan sensor, misalnya tetesan atau kotoran, dan apakah jarak dari sensor ke garis penuh diisi dengan benar.

## Beda firmware v1 dan v2

Paket baru selalu berisi firmware terbaru, sekarang v2. Perangkat yang dipasang lebih dulu mungkin masih memakai v1.

- **Firmware v1** adalah yang dipakai perangkat terpasang. Firmware ini mengirim bacaan kira-kira setiap 20 detik. Koneksinya dienkripsi, tetapi tidak diperiksa apakah lawan bicaranya server yang benar, dan tidak bisa diperbarui lewat internet. Memorinya hanya 512 byte untuk setiap potongan data terenkripsi. Sebagian tunnel HTTPS mengirim potongan yang lebih besar, dan saat itu firmware v1 tidak bisa tersambung.
- **Firmware v2** juga mengukur setiap 20 detik, tetapi hanya mengirim bila ada alasan: saat menyala, saat isi tangki berubah, selama 5 menit setelah perubahan, dan selain itu setiap 2 menit. Dalam simulasi hari yang tenang jumlahnya 720 bacaan, bukan 4.320. Firmware ini memeriksa sertifikat server, dan juga bisa menerima potongan data yang lebih besar. Admin bisa mengubah tiga pengaturan dan mengirim pembaruan bertanda tangan lewat internet.

Firmware v2 masih baru. Pada 22 Desember 2026 ESP8266 sungguhan pertama yang memakainya tersambung ke server uji. Bacaannya diterima, alat itu memakai pengaturan baru yang dikirim lewat internet, dan memasang satu pembaruan program bertanda tangan dengan cara yang sama. Pembaruan itu butuh lebih dari tiga jam, karena sambungannya lama terdiam. Yang belum terbukti di alat sungguhan: pemakaian memori, pembaruan lewat sambungan yang lemah, dan kestabilan jangka panjang. Baca [firmware v2](firmware-v2.md) sebelum memakainya, dan uji dulu di atas meja sebelum dipasang di tangki.

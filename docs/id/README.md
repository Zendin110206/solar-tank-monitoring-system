# Dokumentasi FTM

[English](../README.md) | **Bahasa Indonesia**

Halaman ini memuat semua dokumen FTM: isinya, seberapa bisa dipercaya, dan kapan terakhir diperiksa. Di sini juga ada arti kata-kata yang akan sering ditemui, beserta padanan Inggrisnya.

Setiap dokumen lengkap dalam bahasa Inggris dan bahasa Indonesia. Bahasa Inggris adalah versi utama, dan versi Indonesianya ada di folder `id/`. Baris pertama di bawah judul membuka bahasa yang lain. Satu-satunya pengecualian adalah [panduan pengguna](#panduan-pengguna).

## Kata yang akan sering ditemui

Situs web FTM berbahasa Indonesia, dan sebagian kata Indonesia juga muncul di kode. Perhatikan kata yang pertama, karena kata itu menyesatkan pembaca Inggris.

| Indonesia                      | Inggris                     | Artinya di FTM                                                                                                                               |
| ------------------------------ | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| solar                          | diesel fuel                 | Bahan bakar genset. Tidak ada hubungannya dengan tenaga surya, juga tidak di nama `solar-tank-monitoring-system`                             |
| STO (_Sentral Telepon Otomat_) | telephone exchange building | Gedung tempat genset dan tangkinya berada                                                                                                    |
| genset                         | backup generator            | Menjaga gedung tetap menyala saat listrik padam                                                                                              |
| tangki                         | tank                        | Tangki solar genset                                                                                                                          |
| sisa jam                       | remaining runtime           | Perkiraan berapa jam lagi genset bisa menyala                                                                                                |
| pengajuan perangkat            | device request              | Formulir untuk meminta perangkat baru. Admin yang menyetujuinya                                                                              |
| ambang                         | threshold                   | Batas saat status berubah, misalnya 15%                                                                                                      |
| tanda hidup                    | heartbeat                   | Kiriman perangkat sesudah beberapa waktu walaupun tidak ada yang berubah, untuk menunjukkan bahwa perangkatnya masih bekerja                 |
| kontrak perangkat              | device contract             | Format tetap yang dipakai perangkat untuk mengirim data dan server untuk menjawab                                                            |
| **Kritis**, **Waspada**        | critical, needs attention   | Status di halaman **Analisis Teknis**                                                                                                        |
| **Terlambat**                  | late                        | Perangkat yang sudah beberapa waktu tidak mengirim, tetapi belum cukup lama untuk disebut **Offline**                                        |
| **Bacaan tidak wajar**         | unusual reading             | Sensornya melaporkan ruang kosong 0 cm atau kurang, dan tidak ada bukti tangkinya penuh. Isinya tidak ditampilkan sampai sensornya diperiksa |

Istilah teknis seperti API, branch, dan firmware dijelaskan di [cara kerja FTM](cara-kerja-ftm.md#istilah).

## Arti status

- **Terkini**: sudah dicocokkan dengan kode pada tanggal yang tertulis.
- **Perlu diperbarui**: sebagian sudah usang; keterangannya menyebut apa yang belum ada.
- **Riwayat**: catatan masa lalu yang disimpan apa adanya; jangan dipakai sebagai
  acuan kondisi sekarang.

## Mulai dari sini

| Dokumen                                                      | Isi                                                                                                     | Status  | Diperiksa   |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- | ------- | ----------- |
| [README](../../README.id.md)                                 | Apa itu FTM, cara menjalankan lokal, cara mencoba tanpa perangkat                                       | Terkini | 22 Des 2026 |
| [cara-kerja-ftm.md](cara-kerja-ftm.md)                       | Cara kerja FTM dalam bahasa sehari-hari                                                                 | Terkini | 22 Des 2026 |
| [connect-a-device.md](connect-a-device.md)                   | Menyambungkan perangkat ESP8266, langkah demi langkah                                                   | Terkini | 22 Des 2026 |
| [commands.md](commands.md)                                   | Semua perintah dan isi setiap folder                                                                    | Terkini | 22 Des 2026 |
| [reviewer-quickstart.md](reviewer-quickstart.md)             | Memeriksa FTM di komputer sendiri: halaman, akses, simulator, tes                                       | Terkini | 22 Des 2026 |
| [safety-and-limitations.md](safety-and-limitations.md)       | Batas perangkat lunak, data, dan perangkat fisik                                                        | Terkini | 22 Des 2026 |
| [current-operational-truth.md](current-operational-truth.md) | Apa yang sungguh berjalan hari ini, apa yang bisa dilakukan FTM, dan apa yang belum selesai, bertanggal | Terkini | 22 Des 2026 |

## Acuan teknis

| Dokumen                                                  | Isi                                                                                                  | Status  | Diperiksa   |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------- | ----------- |
| [architecture.md](architecture.md)                       | Kedua program, modul, lapisan, alur data, penyimpangan yang masih ada                                | Terkini | 22 Des 2026 |
| [api-contract.md](api-contract.md)                       | Alamat API, data dan galatnya, dan batas permintaan, termasuk kontrak perangkat v1                   | Terkini | 22 Des 2026 |
| [device-ingestion.md](device-ingestion.md)               | Cara bacaan masuk, diperiksa, dan disimpan; simulator dan skrip uji                                  | Terkini | 22 Des 2026 |
| [firmware-v2.md](firmware-v2.md)                         | Firmware v2: apa yang dilakukannya, pengaturannya, apa yang terbukti di alat sungguhan, dan batasnya | Terkini | 22 Des 2026 |
| [firmware-v2-connection.md](firmware-v2-connection.md)   | Firmware v2: cara mengenali server, memorinya, dan masalah jaringan                                  | Terkini | 22 Des 2026 |
| [firmware-v2-packages.md](firmware-v2-packages.md)       | Firmware v2: paket, dan mengganti firmware perangkat aktif                                           | Terkini | 22 Des 2026 |
| [firmware-v2-maintenance.md](firmware-v2-maintenance.md) | Firmware v2: setelan jarak jauh, pembaruan jarak jauh, dan pemulihan lewat kabel USB                 | Terkini | 22 Des 2026 |
| [firmware-v2-signing.md](firmware-v2-signing.md)         | Firmware v2: menandatangani program, dan menyimpan kuncinya                                          | Terkini | 22 Des 2026 |
| [firmware-v2-tests.md](firmware-v2-tests.md)             | Firmware v2: tes, simulasi, dan kompilasi                                                            | Terkini | 22 Des 2026 |
| [data-model.md](data-model.md)                           | Semua 26 tabel, isian pentingnya, dan apa yang bisa dihapus admin                                    | Terkini | 22 Des 2026 |
| [domain-model.md](domain-model.md)                       | Rumus volume dan sisa jam, ambang setiap status, merapikan kiriman                                   | Terkini | 22 Des 2026 |
| [system-boundaries.md](system-boundaries.md)             | Yang masuk dan tidak masuk repositori                                                                | Terkini | 22 Des 2026 |
| [decisions/](decisions/README.md)                        | Catatan keputusan arsitektur (ADR): alasan di balik pilihan-pilihan besar                            | Terkini | 22 Des 2026 |

## Untuk yang mengoperasikan FTM

| Dokumen                                    | Isi                                                              | Status  | Diperiksa   |
| ------------------------------------------ | ---------------------------------------------------------------- | ------- | ----------- |
| [deployment.md](deployment.md)             | Yang dibutuhkan FTM di server: database, pengaturan, pemeriksaan | Terkini | 22 Des 2026 |
| [deploy-pc-vercel.md](deploy-pc-vercel.md) | Aplikasi web di Vercel, backend di PC sendiri                    | Terkini | 22 Des 2026 |
| [database-backup.md](database-backup.md)   | Membuat backup, jadwalnya, dan latihan pemulihan                 | Terkini | 22 Des 2026 |

## Untuk kontributor

| Dokumen                                              | Isi                                                           | Status  | Diperiksa   |
| ---------------------------------------------------- | ------------------------------------------------------------- | ------- | ----------- |
| [CONTRIBUTING.md](CONTRIBUTING.md)                   | Aturan untuk perubahan, commit, pull request, dan dokumentasi | Terkini | 22 Des 2026 |
| [AGENTS.md](AGENTS.md)                               | Aturan teknis singkat                                         | Terkini | 22 Des 2026 |
| [SUPPORT.md](SUPPORT.md)                             | Tempat melaporkan masalah, usulan, atau pertanyaan            | Terkini | 22 Des 2026 |
| [SECURITY.md](SECURITY.md)                           | Melaporkan celah keamanan, perlindungan, keterbatasan         | Terkini | 22 Des 2026 |
| [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)             | Cara kita memperlakukan satu sama lain                        | Terkini | 22 Des 2026 |
| [CHANGELOG.md](CHANGELOG.md)                         | Yang berubah, rilis demi rilis                                | Terkini | 22 Des 2026 |
| [database/seeds/README.md](database/seeds/README.md) | Data contoh untuk pekerjaan lokal                             | Terkini | 22 Des 2026 |

## Panduan pengguna

| Dokumen                                                                                                  | Isi                             | Status                  | Diperiksa   |
| -------------------------------------------------------------------------------------------------------- | ------------------------------- | ----------------------- | ----------- |
| [panduan-user-manual-ftm.pdf](../panduan-user-manual-ftm.pdf) / [.html](../panduan-user-manual-ftm.html) | Panduan bagi pengguna dashboard | Terkini (lihat catatan) | 31 Okt 2026 |

Catatan panduan pengguna: panduan ini berbahasa Indonesia, karena menjelaskan layar dashboard yang
berbahasa Indonesia. Label, rumus, dan alur di versi 1.3 dicocokkan dengan teks tampilan dan
kode pada 31 Oktober 2026. Contoh lokasinya fiktif. PDF dicetak dari berkas HTML, jadi perubahan isi
ditulis di HTML lalu PDF-nya dicetak ulang. Panduan belum memuat tangkapan layar.

## Riwayat

| Dokumen                                                  | Isi                                                                        | Status  | Tanggal     |
| -------------------------------------------------------- | -------------------------------------------------------------------------- | ------- | ----------- |
| [decision-log.md](decision-log.md)                       | Keputusan teknis Juni–Juli 2026 (penggantinya: [ADR](decisions/README.md)) | Riwayat | 14 Jul 2026 |
| [development-log.md](development-log.md)                 | Catatan perkembangan aplikasi                                              | Riwayat | 14 Jul 2026 |
| [roadmap.md](roadmap.md)                                 | Rencana versi Juli beserta fasenya                                         | Riwayat | 14 Jul 2026 |
| [pilot-readiness.md](pilot-readiness.md)                 | Rencana perluasan pilot menuju 5 STO                                       | Riwayat | 14 Jul 2026 |
| [field-pilot-5-sto-guide.md](field-pilot-5-sto-guide.md) | Panduan lapangan perluasan itu                                             | Riwayat | 14 Jul 2026 |

## Aturan dokumentasi

- Bahasa Inggris adalah versi utama. Setiap dokumen juga punya versi Indonesia yang sama lengkapnya, dan
  keduanya diubah di pull request yang sama. Aturan lengkapnya ada di
  [CONTRIBUTING](CONTRIBUTING.md#dokumentasi).
- Kalimatnya pendek dan wajar; istilah teknis dijelaskan singkat di tempat munculnya.
- Setiap pernyataan tentang pilot menyebut tanggal ("per 22 Desember 2026").
- Rencana tidak ditulis seolah sudah tercapai.
- Dokumen basi diperbarui atau ditandai riwayat; informasi tidak dihapus tanpa
  penunjuk ke tempat barunya.
- Tidak ada data pribadi, kredensial, kode lokasi, atau koordinat.

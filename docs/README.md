# Dokumentasi FTM

Indeks semua dokumen di folder ini: tujuan, status, dan tanggal terakhir diperiksa.

Per 22 Desember 2026 dokumen FTM sedang dipindahkan ke bahasa Inggris sebagai versi utama, dengan
versi Indonesia yang sama lengkapnya di folder `id/`. Dokumen tanpa keterangan bahasa di bawah ini
masih berbahasa Indonesia saja.

Arti status:

- **Terkini**: sudah dicocokkan dengan kode pada tanggal yang tertulis.
- **Perlu diperiksa ulang**: isinya kemungkinan besar masih benar, tetapi belum
  dicocokkan lagi dengan kode terbaru.
- **Riwayat**: catatan masa lalu yang disimpan apa adanya; jangan dipakai sebagai
  acuan kondisi sekarang.

## Mulai dari sini

| Dokumen                                                                                                            | Isi                                                                | Status                                                                                                          | Diperiksa   |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- | ----------- |
| [../README.md](../README.md) (Inggris), [../README.id.md](../README.id.md) (Indonesia)                             | Gambaran FTM, cara menjalankan lokal, cara mencoba tanpa perangkat | Terkini                                                                                                         | 22 Des 2026 |
| [connect-a-device.md](connect-a-device.md) (Inggris), [id/connect-a-device.md](id/connect-a-device.md) (Indonesia) | Menyambungkan perangkat ESP8266, langkah demi langkah              | Terkini                                                                                                         | 22 Des 2026 |
| [commands.md](commands.md) (Inggris), [id/commands.md](id/commands.md) (Indonesia)                                 | Semua perintah dan isi setiap folder                               | Terkini                                                                                                         | 22 Des 2026 |
| [current-operational-truth.md](current-operational-truth.md)                                                       | Status operasional bertanggal                                      | Perlu diperbarui: belum memuat perpindahan server pilot (19 Des 2026)                                           | 31 Okt 2026 |
| [cara-kerja-ftm.md](cara-kerja-ftm.md)                                                                             | Cara kerja FTM dalam bahasa sehari-hari                            | Perlu diperbarui: belum memuat pemisahan web dan backend; dashboard utama tidak memuat ulang sendiri (Des 2026) | 31 Okt 2026 |
| [architecture.md](architecture.md)                                                                                 | Arsitektur, modul, lapisan, alur data                              | Perlu diperbarui: belum memuat pemisahan web dan backend API (Des 2026)                                         | 31 Okt 2026 |
| [decisions/](decisions/README.md)                                                                                  | Catatan keputusan arsitektur (ADR)                                 | Terkini                                                                                                         | 31 Okt 2026 |

## Acuan teknis

| Dokumen                                                | Isi                                                            | Status                                                                  | Diperiksa   |
| ------------------------------------------------------ | -------------------------------------------------------------- | ----------------------------------------------------------------------- | ----------- |
| [api-contract.md](api-contract.md)                     | Endpoint API dan bentuk datanya, termasuk kontrak perangkat v1 | Perlu diperbarui: belum memuat pemisahan web dan backend API (Des 2026) | 31 Okt 2026 |
| [device-ingestion.md](device-ingestion.md)             | Cara data perangkat masuk, autentikasi, normalisasi            | Perlu diperbarui: belum memuat pemisahan web dan backend API (Des 2026) | 31 Okt 2026 |
| [firmware-v2.md](firmware-v2.md)                       | Firmware v2: aturan kirim, paket dari dashboard, uji, batas    | Terkini                                                                 | 21 Des 2026 |
| [data-model.md](data-model.md)                         | Tabel dan hubungan data                                        | Perlu diperbarui: belum memuat tabel dari migrasi 011 (Des 2026)        | 31 Okt 2026 |
| [domain-model.md](domain-model.md)                     | Rumus volume, status, dan sisa jam genset                      | Terkini                                                                 | 31 Okt 2026 |
| [database-backup.md](database-backup.md)               | Skrip backup dan batas pemulihan                               | Terkini                                                                 | 31 Okt 2026 |
| [deployment.md](deployment.md)                         | Variabel lingkungan, migrasi, kesiapan                         | Perlu diperbarui: belum memuat pemisahan web dan backend API (Des 2026) | 31 Okt 2026 |
| [deploy-pc-vercel.md](deploy-pc-vercel.md)             | Menjalankan frontend di Vercel dan backend API di PC           | Perlu diperbarui: belum memuat alamat pemeliharaan perangkat (Des 2026) | 20 Des 2026 |
| [safety-and-limitations.md](safety-and-limitations.md) | Batas perangkat lunak, data, dan perangkat fisik               | Terkini                                                                 | 31 Okt 2026 |
| [system-boundaries.md](system-boundaries.md)           | Yang masuk dan tidak masuk repositori                          | Terkini                                                                 | 31 Okt 2026 |
| [reviewer-quickstart.md](reviewer-quickstart.md)       | Pemeriksaan lokal, aturan akses, simulator, dan tes MySQL      | Perlu diperbarui: belum memuat pemisahan web dan backend API (Des 2026) | 31 Okt 2026 |

## Panduan pengguna

| Dokumen                                                                                            | Isi                             | Status                  | Diperiksa   |
| -------------------------------------------------------------------------------------------------- | ------------------------------- | ----------------------- | ----------- |
| [panduan-user-manual-ftm.pdf](panduan-user-manual-ftm.pdf) / [.html](panduan-user-manual-ftm.html) | Panduan bagi pengguna dashboard | Terkini (lihat catatan) | 31 Okt 2026 |

Catatan panduan pengguna: label, rumus, dan alur di versi 1.3 dicocokkan dengan teks tampilan dan
kode pada 31 Oktober 2026. Contoh lokasinya fiktif. PDF dicetak dari berkas HTML, jadi perubahan isi
ditulis di HTML lalu PDF-nya dicetak ulang. Panduan belum memuat tangkapan layar.

## Riwayat

| Dokumen                                                  | Isi                                                                        | Status  | Tanggal     |
| -------------------------------------------------------- | -------------------------------------------------------------------------- | ------- | ----------- |
| [decision-log.md](decision-log.md)                       | Keputusan teknis Juni–Juli 2026 (penggantinya: [ADR](decisions/README.md)) | Riwayat | 14 Jul 2026 |
| [development-log.md](development-log.md)                 | Catatan perkembangan implementasi                                          | Riwayat | 14 Jul 2026 |
| [roadmap.md](roadmap.md)                                 | Rencana fase pengembangan versi Juli                                       | Riwayat | 14 Jul 2026 |
| [pilot-readiness.md](pilot-readiness.md)                 | Rencana perluasan pilot menuju 5 STO                                       | Riwayat | 14 Jul 2026 |
| [field-pilot-5-sto-guide.md](field-pilot-5-sto-guide.md) | Panduan lapangan perluasan pilot                                           | Riwayat | 14 Jul 2026 |

## Aturan dokumentasi

- Bahasa Inggris adalah versi utama. Setiap dokumen juga punya versi Indonesia yang sama lengkapnya, dan
  keduanya diubah di pull request yang sama. Aturan lengkapnya ada di
  [CONTRIBUTING](../CONTRIBUTING.md#dokumentasi).
- Kalimatnya pendek dan wajar; istilah teknis dijelaskan singkat di tempat munculnya.
- Setiap pernyataan tentang pilot menyebut tanggal ("per Oktober 2026").
- Rencana tidak ditulis seolah sudah tercapai.
- Dokumen basi diperbarui atau ditandai riwayat; informasi tidak dihapus tanpa
  penunjuk ke tempat barunya.
- Tidak ada data pribadi, kredensial, kode lokasi, atau koordinat.

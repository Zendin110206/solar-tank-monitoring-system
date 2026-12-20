# Dokumentasi FTM

Indeks semua dokumen di folder ini: tujuan, status, dan tanggal terakhir diperiksa.

Arti status:

- **Terkini**: sudah dicocokkan dengan kode pada tanggal yang tertulis.
- **Perlu diperiksa ulang**: isinya kemungkinan besar masih benar, tetapi belum
  dicocokkan lagi dengan kode terbaru.
- **Riwayat**: catatan masa lalu yang disimpan apa adanya; jangan dipakai sebagai
  acuan kondisi sekarang.

## Mulai dari sini

| Dokumen                                                      | Isi                                            | Status                                                                  | Diperiksa   |
| ------------------------------------------------------------ | ---------------------------------------------- | ----------------------------------------------------------------------- | ----------- |
| [../README.md](../README.md)                                 | Gambaran FTM, cara menjalankan lokal, perintah | Terkini                                                                 | 31 Okt 2026 |
| [current-operational-truth.md](current-operational-truth.md) | Status operasional bertanggal                  | Terkini (bagian Oktober 2026)                                           | 31 Okt 2026 |
| [cara-kerja-ftm.md](cara-kerja-ftm.md)                       | Cara kerja FTM dalam bahasa sehari-hari        | Terkini                                                                 | 31 Okt 2026 |
| [architecture.md](architecture.md)                           | Arsitektur, modul, lapisan, alur data          | Perlu diperbarui: belum memuat pemisahan web dan backend API (Des 2026) | 31 Okt 2026 |
| [decisions/](decisions/README.md)                            | Catatan keputusan arsitektur (ADR)             | Terkini                                                                 | 31 Okt 2026 |

## Acuan teknis

| Dokumen                                                | Isi                                                            | Status                                                                  | Diperiksa   |
| ------------------------------------------------------ | -------------------------------------------------------------- | ----------------------------------------------------------------------- | ----------- |
| [api-contract.md](api-contract.md)                     | Endpoint API dan bentuk datanya, termasuk kontrak perangkat v1 | Perlu diperbarui: belum memuat pemisahan web dan backend API (Des 2026) | 31 Okt 2026 |
| [device-ingestion.md](device-ingestion.md)             | Cara data perangkat masuk, autentikasi, normalisasi            | Perlu diperbarui: belum memuat pemisahan web dan backend API (Des 2026) | 31 Okt 2026 |
| [firmware-v2.md](firmware-v2.md)                       | Firmware v2 hemat kirim: aturan kirim, pengaturan, uji, batas  | Terkini                                                                 | 20 Des 2026 |
| [data-model.md](data-model.md)                         | Tabel dan hubungan data                                        | Terkini                                                                 | 31 Okt 2026 |
| [domain-model.md](domain-model.md)                     | Rumus volume, status, dan sisa jam genset                      | Terkini                                                                 | 31 Okt 2026 |
| [database-backup.md](database-backup.md)               | Skrip backup dan batas pemulihan                               | Terkini                                                                 | 31 Okt 2026 |
| [deployment.md](deployment.md)                         | Variabel lingkungan, migrasi, kesiapan                         | Perlu diperbarui: belum memuat pemisahan web dan backend API (Des 2026) | 31 Okt 2026 |
| [deploy-pc-vercel.md](deploy-pc-vercel.md)             | Menjalankan frontend di Vercel dan backend API di PC           | Terkini                                                                 | 20 Des 2026 |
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

- Bahasa Indonesia yang wajar; istilah teknis dijelaskan singkat di tempat munculnya.
- Setiap pernyataan tentang pilot menyebut tanggal ("per Oktober 2026").
- Rencana tidak ditulis seolah sudah tercapai.
- Dokumen basi diperbarui atau ditandai riwayat; informasi tidak dihapus tanpa
  penunjuk ke tempat barunya.
- Tidak ada data pribadi, kredensial, kode lokasi, atau koordinat.

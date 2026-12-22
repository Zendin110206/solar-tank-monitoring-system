# Catatan keputusan arsitektur (ADR)

[English](../../decisions/README.md) | **Bahasa Indonesia**

ADR (_Architecture Decision Record_) adalah catatan singkat tentang satu keputusan penting: konteksnya, keputusan yang diambil, pilihan lain yang dipertimbangkan, dan akibatnya. Tujuannya agar alasan sebuah keputusan tidak hilang di percakapan.

Keputusan baru ditulis dengan [templat](0000-template.md). Status:

- **Diterima**: berlaku dan wajib diikuti.
- **Diusulkan — belum disetujui**: arah yang direkomendasikan. Belum boleh dianggap keputusan final sebelum disetujui pemilik layanan.

| ADR                                                | Judul                                                        | Status                      | Pembaruan terakhir |
| -------------------------------------------------- | ------------------------------------------------------------ | --------------------------- | ------------------ |
| [0001](0001-evolusi-bertahap.md)                   | Evolusi bertahap, bukan membangun ulang dari nol             | Diterima                    | –                  |
| [0002](0002-satu-repositori-modular-monolith.md)   | Satu repositori dan satu aplikasi modular                    | Diterima                    | 22 Des 2026        |
| [0003](0003-tetap-nextjs-react-typescript.md)      | Tetap memakai Next.js, React, dan TypeScript                 | Diterima                    | 22 Des 2026        |
| [0004](0004-tetap-mysql-retensi-bertingkat.md)     | Tetap MySQL dengan retensi data bertingkat                   | Diusulkan — belum disetujui | 22 Des 2026        |
| [0005](0005-hosting-portabel-disetujui-pemilik.md) | Aplikasi portabel dan hosting yang disetujui pemilik layanan | Diusulkan — belum disetujui | 22 Des 2026        |
| [0006](0006-kontrak-perangkat-berversi.md)         | Kontrak perangkat berversi: v1 dibekukan, v2 ditambahkan     | Diusulkan — belum disetujui | 22 Des 2026        |
| [0007](0007-tetap-https.md)                        | Tetap HTTPS; MQTT hanya bila terbukti perlu                  | Diusulkan — belum disetujui | 22 Des 2026        |
| [0008](0008-backup-berbeda-dari-arsip.md)          | Backup berbeda dari arsip                                    | Diusulkan — belum disetujui | 22 Des 2026        |
| [0009](0009-akses-per-lokasi.md)                   | Akses data dibatasi per lokasi                               | Diusulkan — belum disetujui | –                  |
| [0010](0010-alarm-operasional-dan-sistem.md)       | Alarm operasional dipisah dari alarm sistem                  | Diusulkan — belum disetujui | –                  |
| [0011](0011-struktur-modul-dan-aturan-lapisan.md)  | Struktur modul dan aturan lapisan                            | Diterima                    | 22 Des 2026        |

Semua keputusan ini berasal dari 25 Oktober 2026. Keputusan yang sudah diambil tidak ditulis ulang. Bila keadaannya berubah, catatannya mendapat pembaruan bertanggal di bagian akhir, atau diganti catatan baru.

Setiap catatan ada dalam bahasa Inggris dan Indonesia dengan nomor yang sama. Nama berkasnya berbeda, karena masing-masing ditulis dalam bahasa halamannya.

Catatan keputusan sebelum Oktober 2026 tersimpan sebagai riwayat di [decision-log.md](../../decision-log.md).

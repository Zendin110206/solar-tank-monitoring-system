# ADR 0007 — Tetap HTTPS; MQTT hanya bila terbukti perlu

[English](../../decisions/0007-keep-https.md) | **Bahasa Indonesia**

> Keadaannya sudah berubah sejak usulan ini. Baca [pembaruan 22 Desember 2026](#pembaruan-22-desember-2026) di bagian akhir.

- **Status:** Diusulkan — belum disetujui
- **Tanggal:** 2026-10-25 (diusulkan)
- **Pemilik keputusan:** pemelihara repositori bersama pemilik layanan
- **Terkait:** [indeks keputusan](README.md)

## Konteks

- Perangkat mengirim lewat HTTPS. MQTT (protokol pesan untuk IoT) butuh _broker_ yang selalu menyala.
- Belum ada bukti terukur bahwa MQTT lebih hemat untuk pola kirim FTM.

## Keputusan

Tetap HTTPS. Pengiriman berkelompok dan adaptif ditambahkan lewat kontrak v2. MQTT hanya dipertimbangkan bila pengukuran membuktikan manfaatnya dan ada host _broker_ yang disetujui.

## Pilihan yang dipertimbangkan

### MQTT sekarang

- Kelebihan: Koneksi ringan untuk banyak perangkat.
- Kekurangan: Butuh broker selalu aktif; belum terbukti hemat.
- Hasil: Tidak dipilih sekarang.

### Tetap HTTPS + v2

- Kelebihan: Tidak butuh komponen baru.
- Kekurangan: Setiap kiriman tetap satu permintaan HTTP.
- Hasil: Diusulkan.

## Konsekuensi

- Tidak ada komponen broker di arsitektur sampai pemicu tercapai.

## Risiko dan mitigasi

- Risiko: Kuota permintaan hosting habis bila perangkat bertambah.
  - Mitigasi: Kiriman berkelompok dan interval yang diatur server di v2.

## Cara meninjau ulang

Bila pengukuran energi menunjukkan MQTT jauh lebih hemat dan ada host broker yang sah.

## Pembaruan 22 Desember 2026

Usulan di atas tidak diubah dan belum disetujui. Yang sekarang berbeda:

- Firmware v2 di branch `dev` sudah mengirim hanya bila perlu, lewat HTTPS dan dengan kontrak v1: saat isi tangki berubah, dan selain itu setiap 2 menit. Dalam simulasi hari yang tenang jumlahnya 720 kiriman, bukan 4.320.
- Admin bisa mengubah jeda ukur, tanda hidup, dan ambang perubahannya lewat internet.
- Kiriman berkelompok belum ada. Perangkat terpasang masih memakai firmware v1 dan mengirim kira-kira setiap 20 detik.

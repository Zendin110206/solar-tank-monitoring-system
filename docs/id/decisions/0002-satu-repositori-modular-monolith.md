# ADR 0002 — Satu repositori dan satu aplikasi modular

[English](../../decisions/0002-one-repository-modular-monolith.md) | **Bahasa Indonesia**

> Keadaannya sudah berubah sejak keputusan ini. Baca [pembaruan 22 Desember 2026](#pembaruan-22-desember-2026) di bagian akhir.

- **Status:** Diterima
- **Tanggal:** 2026-10-25 (diterima)
- **Pemilik keputusan:** pemelihara repositori bersama pemilik layanan
- **Terkait:** [indeks keputusan](README.md)

## Konteks

- FTM dirawat oleh tim kecil (1–2 pengembang aktif) dan hanya punya satu aplikasi web plus satu templat firmware.
- Beban data rendah: puluhan perangkat × satu kiriman per 20 detik.
- Kerapian bisa dicapai dengan batas modul di dalam satu aplikasi tanpa memecah repositori.

## Keputusan

FTM tetap satu repositori dan satu aplikasi Next.js yang isinya dipisah per modul (_modular monolith_). Modul berada di `src/features/<modul>/`. Arah ketergantungan: halaman/route handler → layanan modul → repositori → koneksi database. Proses pekerja terjadwal di masa depan memakai modul yang sama dari repositori yang sama.

## Pilihan yang dipertimbangkan

### Monorepo dengan beberapa paket (misalnya pnpm workspace + Turborepo)

- Kelebihan: Siap untuk banyak aplikasi.
- Kekurangan: Alat tambahan belum sepadan untuk satu aplikasi dan tim kecil.
- Hasil: Ditunda.

### Repositori terpisah untuk tampilan dan server

- Kelebihan: Batas tim jelas.
- Kekurangan: Dua deployment, dua CI, sinkronisasi versi, dan autentikasi antaraplikasi.
- Hasil: Tidak dipilih.

### Satu repositori, satu aplikasi modular

- Kelebihan: Sederhana; batas tetap jelas lewat struktur folder dan aturan lint.
- Kekurangan: Disiplin lapisan harus dijaga dengan aturan otomatis.
- Hasil: Dipilih.

## Konsekuensi

- Aturan lapisan dicek otomatis dengan ESLint (`no-restricted-imports`).
- Struktur modul rinci dicatat di ADR tersendiri sebelum file dipindah.

## Risiko dan mitigasi

- Risiko: Batas modul kembali kabur seiring waktu.
  - Mitigasi: Aturan lint yang gagal di CI bila halaman mengimpor repositori atau database langsung.

## Cara meninjau ulang

Dibahas ulang bila ada ≥ 2 aplikasi yang berbagi kode atau ≥ 3 pengembang bekerja paralel.

## Pembaruan 22 Desember 2026

Keputusan di atas tidak diubah. Bagian ini hanya mencatat apa yang sekarang berbeda:

- FTM tetap satu repositori dengan modul yang sama di `src/features/`.
- Sejak 20 Desember 2026 FTM berjalan sebagai **dua** program Next.js: aplikasi web di `apps/web` dan backend API di folder utama (#132, di branch `dev`, belum dirilis). Dengan begitu halamannya bisa berjalan di layanan hosting, sedangkan backend berjalan di dekat database-nya.
- Repositorinya memakai pnpm workspace dengan kedua paket ini, tetapi tidak memakai Turborepo.
- Arah ketergantungannya sekarang: halaman → adaptor di `apps/web/src/backend` → HTTP → route handler → layanan modul → repositori → koneksi database. Aplikasi web menunjukkan rahasia bersama ke backend di setiap permintaan.
- Jadi keadaan "≥ 2 aplikasi yang berbagi kode" sudah tercapai. Belum ada catatan keputusan tersendiri tentang pemisahan ini.

[Arsitektur](../architecture.md) menjelaskan keadaan sekarang.

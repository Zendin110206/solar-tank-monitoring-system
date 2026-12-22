# Kebijakan Keamanan FTM

[English](../../SECURITY.md) | **Bahasa Indonesia**

FTM dipakai sebagai pilot operasional dan repositori ini bersifat publik. Semua
isi repositori harus aman dibaca siapa pun.

## Versi yang didukung

| Branch      | Peran                         | Dukungan keamanan                                       |
| ----------- | ----------------------------- | ------------------------------------------------------- |
| `main`      | Versi yang sudah dirilis      | Ya                                                      |
| `dev`       | Perubahan yang menunggu rilis | Ya: perbaikan dikerjakan di sini lalu dirilis ke `main` |
| branch lain | Pekerjaan sementara           | Tidak                                                   |

Hanya rilis terbaru yang didukung; per 22 Desember 2026 itu 0.4.0. Rilis lama tidak mendapat perbaikan tersendiri. Semua perubahan tercatat di [CHANGELOG](../../CHANGELOG.md).

## Melaporkan celah keamanan

**Jangan membuat issue publik** untuk dugaan celah keamanan.

Gunakan [Report a vulnerability](https://github.com/Zendin110206/solar-tank-monitoring-system/security/advisories/new) pada tab **Security** repositori ini. Laporan itu hanya bisa dibaca pelapor dan pemelihara. Bila formulirnya tidak berfungsi dan pelapor termasuk tim pilot, hubungi pemilik repositori melalui kanal internal tim yang sudah disepakati.

Laporan sebaiknya memuat:

- ringkasan masalah dan bagian FTM yang terdampak;
- langkah paling sedikit yang menunjukkan masalahnya;
- kemungkinan dampaknya;
- bukti tanpa informasi rahasia apa pun.

Jangan mengirim kata sandi, token aktif, kunci perangkat, data pribadi, atau
data operasional sebagai bukti. Uji hanya di salinan lokal sendiri; jangan menguji
celah pada aplikasi pilot atau perangkat lapangan.

Laporan boleh ditulis dalam bahasa Inggris atau Indonesia. Targetnya: konfirmasi penerimaan dalam dua hari kerja dan penilaian awal
dalam lima hari kerja. Rincian celah tidak dipublikasikan sebelum perbaikannya
tersedia.

## Menangani rahasia

- Rahasia (alamat database, kata sandi, token bot, kunci SMTP, kunci enkripsi paket,
  kunci perangkat) hanya disimpan di pengaturan lingkungan server atau di berkas
  `.env.local` di komputer masing-masing. Git mengabaikan semua berkas `.env*` kecuali contohnya,
  `.env.example` dan `apps/web/.env.example`.
- Berkas contoh hanya berisi nama pengaturan dan nilai contoh.
- Rahasia tidak boleh dibagikan lewat chat, issue, pull request, atau tangkapan
  layar. Rahasia yang pernah tersebar dianggap bocor dan harus diganti pada
  layanan penerbitnya.
- Kunci perangkat disimpan di database sebagai hash (bentuk acak yang tidak bisa dikembalikan), bukan nilai asli.
- Backup database, ekspor CSV, dan daftar lokasi operasional tidak pernah di-commit.

Bila rahasia terlanjur masuk Git:

1. cabut atau ganti rahasia itu pada layanan penerbitnya;
2. beri tahu pemilik repositori lewat kanal privat;
3. periksa kemungkinan penyalahgunaan;
4. tentukan perlu tidaknya pembersihan riwayat Git;
5. catat penyebab dan pencegahannya tanpa menuliskan nilai rahasianya.

Menghapus rahasia dari commit terbaru tidak menghapusnya dari riwayat.

## Perlindungan yang sudah ada

Dicocokkan dengan kode di branch `dev` pada 22 Desember 2026:

- Kata sandi disimpan sebagai hash Argon2id.
- Sesi memakai cookie `httpOnly`; peran `admin` dan `user` membatasi halaman.
- Admin butuh kode sekali pakai dari email untuk masuk, kecuali pengaturan `AUTH_REQUIRE_ADMIN_OTP` mematikannya.
- Token sekali pakai (verifikasi email, reset kata sandi) disimpan sebagai hash.
- Aksi admin dilindungi token CSRF, yang mencegah situs lain mengirim aksi atas nama admin.
- Jumlah permintaan dibatasi untuk masuk, pendaftaran, lupa kata sandi, dan
  penerimaan data perangkat.
- Setiap perangkat memakai kunci sendiri. Perangkat baru belum aktif sebelum bacaan pertamanya tiba dengan
  kunci yang benar.
- Paket firmware disimpan terenkripsi. Paket diunduh lewat token berbatas waktu dan
  jumlah unduhan.
- Webhook Telegram diperiksa dengan header rahasia.
- Kegiatan masuk, perubahan akun, dan aksi admin pada akun dicatat di log audit. Pengajuan perangkat dan paket firmware punya log sendiri.

Bagian berikut juga sudah ada di `dev`, tetapi belum ada di rilis 0.4.0:

- Backend hanya menjawab permintaan yang membawa kunci rahasia aplikasi web. Tanpa kunci itu yang terbuka hanya pemeriksaan kesehatan dan alamat untuk perangkat, dan perangkat menunjukkan kuncinya sendiri.
- Firmware v2 memeriksa sertifikat server dan hanya memasang pembaruan jarak jauh yang tanda tangannya sah. Satu pembaruan jarak jauh berhasil di satu alat sungguhan dengan server uji pada 22 Desember 2026; masih perlu uji lagi sebelum dipakai perangkat di lapangan.

## Keterbatasan yang diketahui

Ringkasan ini sengaja tidak memuat rincian teknis yang bisa disalahgunakan. Keadaan per 22 Desember 2026:

- Pilot belum dikeraskan untuk produksi penuh, dan belum ada uji penetrasi (serangan terencana untuk mencari titik lemah).
- `pnpm audit --prod` tidak menemukan celah yang diketahui pada pustaka produksi di `dev`. Rilis 0.4.0, dari 10 November 2026, masih memakai versi lama dari sebagian pustaka. Versi yang lebih baru tercatat di [CHANGELOG](../../CHANGELOG.md) dan ikut rilis berikutnya. Pemeriksaan pustaka seperti ini tidak menggantikan uji keamanan aplikasi.
- FTM tidak membuat backup sendiri: skrip backup harus dijalankan atau dijadwalkan. Sejak 19 Desember 2026 server pilot punya jadwal backup harian. Pemulihannya belum diuji secara berkala.
- Akses data belum dibatasi per lokasi: setiap akun aktif melihat semua lokasi.
- Saat admin menghapus bacaan atau membersihkan data uji, aksi itu tidak dicatat di log audit.
- Firmware v1, yang dipakai perangkat terpasang, tidak memeriksa sertifikat server dan tidak bisa diperbarui lewat internet. Firmware v2 menutup kedua kekurangan itu, tetapi belum ada di perangkat terpasang.
- Header keamanan browser belum lengkap.

Arah perbaikannya dicatat di [catatan keputusan](../decisions/README.md).

# Roadmap

[English](../roadmap.md) | **Bahasa Indonesia**

> **Catatan riwayat per 14 Juli 2026.** Halaman ini menggambarkan masa lalu dan tidak diperbarui lagi. Keadaan sekarang ada di [kondisi operasional](current-operational-truth.md), dan arah pengembangannya di [catatan keputusan](decisions/README.md).

Roadmap ini menjelaskan rencana pengembangan bertahap.

## Fase 1 - Fondasi Repositori

Status: selesai.

Isi:

- Next.js project;
- TypeScript;
- Tailwind CSS;
- struktur dokumentasi;
- aturan keamanan publik;
- CI dasar.

## Fase 2 - Landing Page

Status: selesai untuk versi awal.

Isi:

- landing page Bahasa Indonesia;
- gaya visual bersih;
- konteks monitoring tangki;
- tombol masuk dashboard.

## Fase 3 - Dashboard dan Detail Awal

Status: selesai untuk versi awal.

Isi:

- halaman dashboard;
- halaman detail tangki;
- peta ilustratif;
- kartu status;
- tabel monitoring;
- visual tangki.

Catatan:

```text
UI monitoring dan detail sudah membaca storage aktif yang sama dengan endpoint API. Registry MySQL, alat bantu pilot, dan fondasi auth database sudah tersedia, tetapi hardening production masih perlu dimatangkan.
```

## Fase 4 - Domain Logic dan Test

Status: selesai untuk versi awal.

Isi:

- model data monitoring;
- perhitungan volume;
- runtime;
- status;
- normalisasi payload;
- unit test.

## Fase 5 - API dan Simulator Lokal

Status: selesai untuk versi awal.

Isi:

- API read-only;
- API ingest;
- memory store;
- simulator terminal;
- verifikasi payload masuk;
- history bertambah.

## Fase 6 - Sambungkan UI ke Storage Aktif/API Lokal

Status: selesai untuk versi awal.

Isi:

- dashboard membaca data terbaru dari storage aktif;
- detail membaca data terbaru dari storage aktif;
- grafik memakai riwayat yang sama dengan endpoint readings;
- UI berubah saat simulator mengirim data lalu halaman dirender ulang;
- endpoint API tetap tersedia untuk kontrak integrasi.

## Fase 7 - Storage Permanen dan Registry

Status: dipakai pada pilot operasional, hardening production belum selesai.

Sudah ada:

- migration MySQL;
- seed demo MySQL;
- repository reading MySQL;
- repository registry MySQL untuk site, tangki, device, dan hash key;
- storage facade `memory` atau `mysql`;
- query mengambil data terbaru terlebih dahulu;
- script apply registry pilot dari file lokal.

Yang belum selesai:

- rotasi key device;
- backup terenkripsi dan restore drill;
- test integrasi database nyata;
- audit berkala agar data contoh tetap hanya aktif di mode development lokal.

## Fase 8 - Auth dan Role

Status: fondasi utama tersedia, production hardening berlanjut.

Yang sudah tersedia:

- login;
- role `admin` dan `user`;
- proteksi dashboard dan halaman admin;
- pengajuan akses pending review admin;
- OTP admin, reset password, verifikasi email, session management, dan audit log auth.

Yang masih perlu dimatangkan:

- SMTP production;
- Turnstile production;
- role operasional lebih rinci jika memang diperlukan;
- prosedur recovery akun;
- audit review berkala.

## Fase 9 - Integrasi Device Fisik

Status: perangkat fisik sudah mengirim data pada pilot; kalibrasi dan hardening
lapangan tetap perlu validasi.

Sudah ada:

- perangkat fisik yang terhubung ke deployment pilot;
- normalisasi payload real-format;
- review config payload vs registry;
- script smoke test ingest;
- panduan firmware payload minimal;
- alur pengajuan perangkat oleh user;
- review admin untuk approve/reject pengajuan;
- pembuatan device key dan paket firmware ZIP;
- link download firmware dengan masa berlaku dan batas download;
- aktivasi device setelah first valid ping.

Target berikutnya:

- validasi firmware final bersama tim lapangan;
- validasi pin dan hardware profile final;
- uji di lingkungan aman;
- validasi akurasi sensor;
- dokumentasi operasional provisioning device setelah flow final disetujui.

Catatan:

Endpoint ingest dan key per device sudah disiapkan untuk latihan dan pilot awal. Perangkat fisik tetap harus mengikuti validasi payload, jaringan, keamanan, dan safety lapangan.

## Fase 10 - Deployment Pilot

Status: Vercel + Aiven MySQL aktif untuk pilot terbatas. Kesiapan produksi final,
kapasitas target ekspansi, dan SOP jangka panjang belum disetujui.

Sudah ada:

- health check;
- readiness check;
- panduan MySQL cloud;
- alat registry pilot;
- smoke ingest ke URL lokal atau Vercel;
- dokumen kebenaran operasional terkini.
- registry 3 site, 3 tangki, dan 3 device pada verifikasi 14 Juli 2026.

Target berikutnya:

- uji backup dan restore MySQL ke database staging/lokal;
- prosedur update aplikasi tanpa menghapus data;
- monitoring dasar untuk health, readiness, disk, CPU, RAM, dan log error;
- checklist go-live 5 device/STO.

## Prinsip Roadmap

- Jangan menambah fitur besar sebelum alur data inti stabil.
- Jangan memakai data real sebelum keamanan siap.
- Jangan mengklaim production-ready sebelum validasi lapangan.
- Setiap fase harus bisa diuji dari terminal.

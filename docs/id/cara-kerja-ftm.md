# Cara Kerja FTM dalam Bahasa Sehari-hari

[English](../how-ftm-works.md) | **Bahasa Indonesia**

Status: **terkini**, dicocokkan dengan kode di branch `dev` pada 22 Desember 2026.

Dokumen ini untuk pembaca yang tidak menulis kode: pengelola, peninjau, atau anggota
tim baru. Isinya menjelaskan apa yang dikerjakan FTM, bagian-bagiannya, dan pagar
pengaman yang menjaga kode tetap rapi. Rincian teknis ada di
[arsitektur](architecture.md) dan [catatan keputusan](decisions/README.md).

## FTM dalam satu paragraf

FTM (Fuel Tank Management) memantau sisa solar di tangki genset di gedung STO. Sebuah
perangkat kecil di atas tangki mengukur jarak ke permukaan solar, mengubahnya menjadi liter dan persen,
lalu mengirim angkanya lewat internet. FTM memeriksa dan menyimpannya, dan memperkirakan
berapa jam lagi genset bisa menyala. Hasilnya tampil di dashboard bagi
petugas lapangan dan admin.

## Perjalanan satu angka, dari tangki sampai layar

```mermaid
flowchart TB
  A[Sensor di atas tangki<br/>mengukur jarak] --> B[Perangkat ESP8266<br/>menghitung dan mengirim lewat internet]
  B --> C[Pintu penerima data<br/>/api/ingest]
  C --> D[Periksa kunci perangkat<br/>dan rapikan angka]
  D --> E[Cocokkan liter dan persen,<br/>hitung sisa jam genset]
  E --> F[(Database MySQL)]
  F --> G[Dashboard<br/>petugas dan admin]
```

1. **Mengukur.** Sensor ultrasonik mengukur jarak dari atas tangki ke permukaan solar.
   Makin jauh jaraknya, makin sedikit solarnya.
2. **Mengirim.** Perangkat mengubah jarak itu menjadi tinggi, liter, dan persen. Semuanya dikirim ke FTM,
   disertai kunci perangkat (seperti kata sandi khusus perangkat itu). Perangkat yang terpasang mengirim kira-kira setiap 20 detik.
3. **Memeriksa.** FTM menolak kiriman yang kuncinya salah. Angka di luar batas wajar
   dirapikan. Perbedaan besar antara angka dari perangkat dan hitungan FTM ditandai.
4. **Menghitung.** FTM memakai liter dan persen dari perangkat. FTM menghitungnya sendiri dari ukuran tangki
   bila angka itu tidak dikirim, atau bila ukuran tangki di dalam kiriman terlalu berbeda dari catatan FTM. Sisa jam
   selalu dihitung FTM: liter dibagi konsumsi genset (liter per jam).
5. **Menyimpan.** Database menyimpan dua hal: angka terbaru, dan ringkasan setiap
   5 menit (rata-rata, terendah, tertinggi) untuk grafik riwayat.
6. **Menampilkan.** Dashboard menampilkan angka itu dengan status. Semua halaman yang memuat bacaan
   memperbarui dirinya sendiri selama tab browsernya terlihat: setiap satu menit, dan halaman teknis tangki biasanya setiap 20 detik, karena di situ orang sering menunggu kiriman alat berikutnya.

### Arti status

| Yang dinilai       | Aturan                                                                                                                                                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Perangkat          | **Online** bila data terakhir tidak lebih tua dari 2× jeda kirim (paling sedikit 2 menit), **Terlambat** sampai 4× (paling sedikit 5 menit), dan **Offline** sesudah itu. Semua halaman memakai aturan yang sama               |
| Isi tangki         | Di bawah 15% kritis, di bawah 30% rendah, di bawah 50% perlu perhatian, selebihnya aman                                                                                                                                        |
| Sisa jam genset    | Di bawah 13 jam kritis, di bawah 16 jam peringatan, sampai 24 jam terbatas, lebih dari 24 jam aman                                                                                                                             |
| Bacaan terbaru     | **Bacaan tidak wajar** bila sensornya melaporkan 0 cm atau kurang dan tidak ada bukti bahwa tangkinya sungguh penuh. Halaman lalu tidak menampilkan persen, liter, dan jam, dan meminta sensornya diperiksa di lokasi          |
| Status keseluruhan | Di halaman **Analisis Teknis**, yang hanya bisa dibuka admin: **Offline** bila perangkatnya offline, **Kritis** bila isi tangki atau sisa jam kritis, **Waspada** bila ada hal lain yang belum aman, dan selebihnya **Online** |

Semua grafik digambar dari bacaan yang tersimpan, bukan dari perkiraan. Rentang **24 jam**, **7 hari**, dan **30 hari** berakhir sekarang, sedangkan **Semua** dimulai dari bacaan pertama dan menampilkan satu rata-rata per tanggal. Waktu tanpa data diberi garis miring, jadi alat yang berhenti mengirim langsung terlihat.

## Bagian-bagian FTM, diibaratkan sebuah kantor

FTM terdiri dari dua program, keduanya dibuat dengan Next.js. **Aplikasi web** adalah kantor depan: isinya
halaman yang dilihat orang. **Backend API** adalah kantor belakang, tempat pekerjaannya dilakukan. Susunannya
seperti kantor yang tertib: setiap bagian punya tugas sendiri dan hanya berurusan
dengan bagian yang memang ditentukan.

```mermaid
flowchart TB
  P[Orang dengan browser] --> W[Kantor depan<br/>aplikasi web<br/>apps/web]
  W -->|dengan kunci kantor depan| S
  D[Perangkat di tangki] -->|dengan kuncinya sendiri| S
  S[Satpam<br/>cek kunci, login, dan peran] --> R[Loket<br/>pintu API<br/>src/app/api]
  R --> L[Petugas layanan<br/>server/ tiap modul]
  L --> AR[Petugas arsip<br/>repositori SQL]
  AR --> DB[(Lemari arsip<br/>database MySQL)]
  K[Daftar pengaturan<br/>src/lib/config] -. dibaca oleh .-> L
  K -. dibaca oleh .-> AR
```

| Bagian kantor     | Di kode                                                                | Tugasnya                                                                                                |
| ----------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Kantor depan      | `apps/web/`                                                            | Menampilkan halaman dan meneruskan setiap permintaan ke kantor belakang. Tidak punya kunci lemari arsip |
| Satpam            | `src/proxy.ts`, `src/backend/access.ts`, sesi, CSRF, kode sekali pakai | Hanya mengizinkan kantor depan, perangkat yang dikenal, dan orang yang sudah masuk dengan peran sesuai  |
| Loket             | `src/app/api/` dan `src/backend/` (API, kueri, aksi formulir)          | Menerima permintaan dan mengembalikan hasil; tidak boleh membuka lemari arsip sendiri                   |
| Petugas layanan   | `src/features/<module>/server/`                                        | Menjalankan pekerjaan: menyetujui pengajuan, meneruskan pesan bantuan, menghapus data uji               |
| Petugas arsip     | Berkas di `server/repositories/`                                       | Satu-satunya yang menulis dan membaca database (perintah SQL)                                           |
| Rumus             | Berkas hitungan murni, misalnya `tank-volume.ts`, `status.ts`          | Menghitung liter, persen, dan status; tidak menyentuh database, mudah dites                             |
| Daftar pengaturan | `src/lib/config/`                                                      | Semua pengaturan di satu tempat (alamat database, email, kunci), masing-masing dengan penjelasannya     |

### Modul (divisi)

| Modul        | Mengurus                                                                                                              |
| ------------ | --------------------------------------------------------------------------------------------------------------------- |
| `monitoring` | Data tangki, perhitungan, dashboard, penerimaan data perangkat                                                        |
| `devices`    | Pengajuan perangkat baru, persetujuan, kunci perangkat, paket firmware, aktivasi, pengaturan dan pembaruan jarak jauh |
| `admin`      | Perawatan data: menghapus bacaan dan membersihkan data uji                                                            |
| `auth`       | Akun, masuk, kode sekali pakai admin, sesi, catatan keamanan, Telegram                                                |
| `helpdesk`   | Tombol bantuan di web, dan penerusan pesan ke admin di Telegram                                                       |

Pembagian modul ini ditetapkan di [ADR 0011](decisions/0011-struktur-modul-dan-aturan-lapisan.md).

### Contoh: perangkat baru dipasang

1. Petugas mengisi formulir pengajuan (nama STO, ukuran tangki, beban genset).
2. Admin meninjau, lalu menyetujui.
3. FTM membuat nama perangkat, kunci perangkat, dan paket firmware, lalu mengirim
   tautan unduh ke email petugas.
4. Petugas mengunduh paket dan memasangnya ke perangkat.
5. Kiriman pertama dari perangkat dengan kunci yang benar mengaktifkan perangkat itu, dan perangkatnya tampil di dashboard.

[Menyambungkan perangkat](connect-a-device.md) menjelaskan setiap langkahnya.

## Pagar pengaman yang bekerja otomatis

Aturan di atas tidak hanya ditulis. **Mesin memeriksanya** setiap kali kode
diubah. Kalau ada yang melanggar, perubahan ditolak sebelum sampai ke pengguna.

| Pagar                                   | Apa yang dicegah                                                             |
| --------------------------------------- | ---------------------------------------------------------------------------- |
| Aturan lapisan (ESLint)                 | Halaman atau pintu API membuka database langsung tanpa lewat petugas layanan |
| Batas aplikasi web (ESLint dan build)   | Kode database, kata sandi, atau email masuk ke kantor depan                  |
| Penanda `server-only`                   | Kode database atau rahasia ikut terkirim ke browser pengunjung               |
| Aturan pengaturan (ESLint)              | Pengaturan dibaca sembarangan di luar daftar pengaturan                      |
| Aturan impor modul (ESLint)             | Batas antar-modul kabur karena kode di dalam modul memakai jalur modul lain  |
| Prettier                                | Gaya penulisan kode yang tidak seragam                                       |
| TypeScript                              | Data yang salah bentuk, misalnya teks di tempat yang meminta angka           |
| Tes otomatis (316, dan 75 dengan MySQL) | Rumus, kontrak perangkat, atau langkah penting berubah tanpa disadari        |
| Tes firmware                            | Aturan firmware v2 berubah tanpa disadari                                    |
| Audit dependensi                        | Pustaka dengan celah keamanan yang sudah diketahui                           |
| Format pesan commit                     | Riwayat perubahan yang sulit dibaca                                          |
| Sumber pull request ke `main`           | Perubahan selain rilis dari `dev` langsung masuk ke produksi                 |

Jumlah tesnya dihitung pada 22 Desember 2026.

## Dari perubahan kode sampai ke pengguna

```mermaid
flowchart TB
  A[Branch kerja<br/>salinan untuk satu perubahan] --> B[Pull request ke dev<br/>usulan perubahan]
  B --> C{Pemeriksaan otomatis<br/>CI}
  C -- gagal --> A
  C -- lulus --> D[Ditinjau, lalu digabung ke dev]
  D --> E{Rilis disetujui<br/>pemilik}
  E --> F[main = produksi<br/>versi yang sudah dirilis]
```

- Setiap perubahan dikerjakan di branch sendiri, lalu diusulkan lewat pull request.
- `dev` adalah tempat mengumpulkan perubahan yang sudah lulus pemeriksaan.
- `main` adalah versi yang sudah dirilis. Perubahan baru masuk ke sana setelah
  pemilik menyetujui rilis.
- Setiap perubahan disertai bukti bahwa perilaku aplikasi tetap sama, kecuali memang
  disebutkan berbeda.

## Istilah

| Istilah                 | Arti singkat                                                                                  |
| ----------------------- | --------------------------------------------------------------------------------------------- |
| API / pintu API         | Alamat yang dipanggil program lain (misalnya perangkat) untuk mengirim atau meminta data      |
| Backend API             | Kantor belakang FTM: program yang berisi logika dan sambungan ke database                     |
| Branch                  | Salinan kode untuk mengerjakan satu perubahan tanpa mengganggu yang lain                      |
| CI                      | Pemeriksaan otomatis di GitHub setiap kali ada usulan perubahan                               |
| CSRF                    | Pengaman agar aksi di FTM tidak bisa dipicu diam-diam dari situs lain                         |
| Database / MySQL        | Tempat menyimpan data secara permanen                                                         |
| Firmware                | Program yang berjalan di perangkat ESP8266                                                    |
| Modul                   | Kelompok kode untuk satu urusan (monitoring, auth, helpdesk)                                  |
| Kode sekali pakai (OTP) | Kode yang hanya berlaku sekali, dikirim ke email admin saat masuk                             |
| Pull request (PR)       | Usulan perubahan yang ditinjau dan dicek sebelum digabung                                     |
| Repositori (di kode)    | Bagian kode yang berisi perintah ke database                                                  |
| Server / browser        | Server adalah komputer tempat FTM berjalan; browser adalah aplikasi web di perangkat pengguna |
| Variabel lingkungan     | Pengaturan yang diisi di server (misalnya alamat database), bukan ditulis di kode             |
| Aplikasi web            | Kantor depan FTM: program yang berisi halaman                                                 |

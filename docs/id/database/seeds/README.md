# Data contoh MySQL

[English](../../../../database/seeds/README.md) | **Bahasa Indonesia**

Berkas `001_seed_demo_monitoring_reference_mysql.sql` mengisi empat lokasi karangan beserta
tangki dan perangkatnya. Berkas ini hanya untuk pengembangan dengan database
lokal, bukan untuk mengisi atau memperbarui data pilot.

Kode lokasi `CONTOH-A` sampai `CONTOH-D`, nama `STO Contoh A` sampai
`STO Contoh D`, dan area `Area Contoh` tidak mewakili lokasi sungguhan.
Koordinatnya dikosongkan (`NULL`) agar data contoh tidak menunjuk ke tempat
nyata pada peta. Pilihan **Regional** dan **Wilayah** memakai nilai yang diterima
aplikasi.

Nama internal, nama perangkat contoh, kunci contoh, serta hubungan lokasi, tangki,
dan perangkat memakai identitas yang dikenal simulator. Kapasitas,
ukuran, konsumsi, ambang status, dan jeda kirim juga tetap sama.

## Menjalankan

Siapkan dulu database dan pengaturannya seperti di [Menjalankan secara lokal](../../../../README.id.md#menjalankan-secara-lokal).
Sebelum menjalankan perintah database,
pastikan host, port, dan nama database menunjuk ke komputer sendiri.

Untuk database lokal kosong:

```sh
pnpm db:setup:mysql
```

Untuk menulis ulang data contoh setelah migrasi diterapkan:

```sh
pnpm db:seed:mysql
```

Berkasnya memakai `INSERT ... ON DUPLICATE KEY UPDATE`: jika namanya sudah ada, nilainya
diperbarui. Menjalankannya dua kali tidak menambah lokasi, tangki, atau perangkat
yang sama. Tetapi perintah ini dapat menimpa pengaturan contoh yang telah diubah
secara manual, jadi pakailah hanya pada database pengembangan.

Perubahan berkas ini tidak mengubah database yang sudah berjalan sampai perintahnya
dijalankan. Cara memakai simulator beserta alamatnya dijelaskan di
[Mencoba tanpa perangkat](../../../../README.id.md#mencoba-tanpa-perangkat) di README.

## Data contoh dalam memori

Mode `SOLAR_TANK_STORAGE_DRIVER="memory"` memakai lima lokasi contoh dari
`src/features/monitoring/data/mock-sites.ts`, bukan empat lokasi dari folder ini.
Nama, kode tampilan, dan areanya `STO Contoh A` sampai `STO Contoh E`,
`CONTOH-A` sampai `CONTOH-E`, serta `Area Contoh`. Koordinat tidak diisi.
Empat lokasi yang nama internalnya sama dengan data MySQL juga memakai nama dan kode karangan yang
sama; satu lokasi tambahan hanya ada di memori.

Nama internal dan nama perangkat contoh dipertahankan untuk simulator dan
hubungan antar data. Nilai tangki, bacaan, konsumsi, ambang, jeda kirim, dan kunci contoh
juga tetap. Nama teknis lama itu bukan daftar lokasi pilot. Perubahan
berkas contoh untuk memori tidak mengubah registry atau data di MySQL.

# Backup Database

[English](../database-backup.md) | **Bahasa Indonesia**

> **Dicocokkan dengan `scripts/backup-mysql.mjs` dan `scripts/run-mysql-backup-task.ps1` pada 22 Desember 2026.** Hari itu backup, skrip terjadwal, dan pemulihannya dicoba dengan data contoh di Windows 11 dan MySQL 8.4: ke-26 tabel kembali sama. Server pilot punya jadwal backup harian sejak 19 Desember 2026, dan satu backup pilot dipulihkan ke database uji terpisah pada 7 dan 19 Desember 2026. Latihan pemulihan secara berkala **belum** berjalan.

Siapkan backup sebelum FTM dipakai untuk pekerjaan sungguhan. FTM tidak membuat backup sendiri.

## Prinsip

- Backup dibuat dari MySQL, bukan dari browser.
- Perangkat tidak pernah diberi kata sandi database.
- Berkas backup tidak pernah di-commit ke Git.
- Berkas backup **tidak terenkripsi**. Isinya seluruh database, termasuk nama, alamat email, serta hash kata sandi dan kunci perangkat. Simpan di tempat yang hanya bisa dibuka penanggung jawabnya.
- Pemulihan harus pernah dicoba di database lokal atau database uji.
- Untuk Google Drive, gunakan folder Google Drive Desktop atau program `rclone` di server, bukan masuk ke Drive di dalam aplikasi web.
- Vercel tidak cocok untuk membuat backup berkala: programnya hanya berjalan sebentar, tidak punya penyimpanan permanen, dan tidak bisa menjaga jadwal dalam jangka panjang.
- Backup otomatis berjalan di server atau komputer yang punya `MYSQL_DATABASE_URL`, perintah `mysqldump`, dan akses ke folder backup.

## Pengaturan

Contoh untuk server atau komputer sendiri:

```dotenv
MYSQL_DATABASE_URL="mysql://user:password@host:3306/database"
MYSQL_SSL_MODE="required"
MYSQL_BACKUP_OUTPUT_DIR="backups/mysql"
MYSQL_BACKUP_RETENTION_DAYS="90"
```

`MYSQL_SSL_MODE="required"` mewajibkan sambungan terenkripsi ke database. Bila databasenya berjalan di komputer yang sama tanpa enkripsi, pakai `disabled`.

Bila tidak diisi, `MYSQL_BACKUP_OUTPUT_DIR` bernilai `backups/mysql` (folder `backups/` diabaikan Git),
dan `MYSQL_BACKUP_RETENTION_DAYS` bernilai 90. Sesudah setiap backup, skrip menghapus berkas buatannya sendiri di folder itu yang lebih tua dari jumlah hari tersebut. Nilai `0` berarti backup lama tidak pernah dihapus.

Dengan dua backup per bulan, 90 hari menyimpan kira-kira 6 berkas terakhir. Jika penyimpanannya kecil, gunakan 45 atau 60 hari.

Dengan Google Drive Desktop di komputer Windows, arahkan `MYSQL_BACKUP_OUTPUT_DIR` ke folder yang tersinkronisasi, misalnya:

```dotenv
MYSQL_BACKUP_OUTPUT_DIR="C:/Users/SolarTank/Google Drive/SolarTank Backups/mysql"
```

Tulis `/`, bukan `\`, di path ini: di berkas pengaturan, `\n` berarti baris baru, jadi folder seperti `\new` akan salah dibaca. Pastikan juga folder itu tidak berada di dalam repositori, supaya Git tidak pernah melihat berkas `.sql`.

## Membuat backup manual

Pasang dulu program klien MySQL, supaya terminal mengenal perintah `mysqldump`. Lalu jalankan:

```sh
pnpm db:backup:mysql
```

Hasilnya berkas dengan waktu UTC (waktu universal) di namanya:

```text
solar_tank_mysql_YYYYMMDDTHHMMSSZ.sql
```

## Backup otomatis dengan Google Drive Desktop

Cara ini paling mudah di Windows karena Google Drive Desktop mengunggah berkasnya sendiri.

1. Pasang program klien MySQL sampai PowerShell mengenal perintah `mysqldump`.
2. Pasang Google Drive Desktop dan masuk memakai akun Google yang khusus untuk operasional.
3. Buat folder Drive khusus, misalnya `SolarTank Backups/mysql`.
4. Di `.env.local` server, arahkan `MYSQL_BACKUP_OUTPUT_DIR` ke folder itu.
5. Jalankan `pnpm db:backup:mysql` sekali.
6. Pastikan berkas `solar_tank_mysql_YYYYMMDDTHHMMSSZ.sql` muncul di folder Drive.
7. Tunggu sampai Google Drive Desktop melaporkan berkasnya sudah tersinkron.
8. Baru sesudah itu buat jadwalnya di Task Scheduler Windows.

Task Scheduler memakai skrip ini:

```text
scripts/run-mysql-backup-task.ps1
```

Contoh isian Task Scheduler:

```text
Program/script:
powershell.exe

Arguments:
-NoProfile -ExecutionPolicy Bypass -File "D:\path\solar-tank-monitoring-system\scripts\run-mysql-backup-task.ps1"

Start in:
D:\path\solar-tank-monitoring-system
```

Jadwal yang disarankan:

- tanggal 1 pukul 02:00;
- tanggal 15 pukul 02:00;
- ditambah manual sebelum migrasi besar, sebelum menghapus banyak bacaan, atau sebelum pembersihan besar.

Setiap kali berjalan, skrip menulis berkas log. Bila backup gagal, skrip berhenti dengan kode galat, dan Task Scheduler menampilkannya sebagai gagal:

```text
backups/logs/mysql_backup_YYYYMMDDTHHMMSSZ.log
```

## Backup otomatis ke Google Drive dengan rclone

Gunakan `rclone` bila backup berjalan di server tanpa Google Drive Desktop. Perintah di bagian ini belum dicoba ulang pada Desember 2026.

1. Pasang `rclone`.
2. Buat sambungan ke Google Drive dengan `rclone config`.
3. Isi folder lokal untuk berkasnya, misalnya `MYSQL_BACKUP_OUTPUT_DIR="backups/mysql"`.
4. Jadwalkan backup, lalu salin hasilnya ke Drive:

```sh
pnpm db:backup:mysql
rclone copy ./backups/mysql "gdrive:SolarTank Backups/mysql" --include "solar_tank_mysql_*.sql" --drive-use-trash=false
```

Di server Linux, gunakan cron:

```text
0 2 1,15 * * cd /srv/solar-tank-monitoring-system && pnpm db:backup:mysql && rclone copy ./backups/mysql "gdrive:SolarTank Backups/mysql" --include "solar_tank_mysql_*.sql" --drive-use-trash=false
```

## Memeriksa bahwa backup berhasil

Backup belum aman hanya karena berkas `.sql` ada. Periksa minimal ini:

- berkas baru muncul di setiap waktu yang dijadwalkan;
- ukuran berkasnya masuk akal dan bukan 0 byte;
- Google Drive Desktop atau rclone sudah selesai mengunggah;
- berkas lama terhapus sesudah jumlah hari yang dipilih;
- pemulihan pernah berhasil minimal sekali di database lokal atau database uji;
- berkas backup tidak muncul di `git status`.

## Latihan pemulihan

Jangan pernah memulihkan langsung ke database produksi sebelum dicoba di tempat lain.

Contoh ini memulihkan ke database baru yang kosong di komputer sendiri. Perintahnya berlaku di PowerShell dan di terminal macOS atau Linux. Ganti `root`, port, dan nama berkasnya dengan milik sendiri:

```sh
mysql -h 127.0.0.1 -P 3306 -u root -p -e "CREATE DATABASE solar_tank_restore CHARACTER SET utf8mb4"
mysql -h 127.0.0.1 -P 3306 -u root -p solar_tank_restore -e "source backups/mysql/solar_tank_mysql_YYYYMMDDTHHMMSSZ.sql"
```

PowerShell tidak menerima bentuk yang sering terlihat, dengan tanda `<` sebelum nama berkas.

Sesudah pemulihan, arahkan salinan lokal FTM ke database ini dan periksa:

- bisa masuk;
- `/api/ready` tidak menampilkan galat;
- daftar lokasi, tangki, dan perangkat terbaca;
- dashboard tampil;
- riwayat bacaan sesuai dengan backup;
- tidak ada kata sandi backup yang masuk Git.

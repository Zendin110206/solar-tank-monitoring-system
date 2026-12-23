# Back up the database

**English** | [Bahasa Indonesia](id/database-backup.md)

> **Compared with `scripts/backup-mysql.mjs` and `scripts/run-mysql-backup-task.ps1` on 22 December 2026.** On that day the backup, the scheduled script, and the restore were tried with example data on Windows 11 and MySQL 8.4: all 26 tables came back the same. The server of the pilot has had a daily schedule for backups since 19 December 2026, and a backup of the pilot was restored into a separate test database on 7 and 19 December 2026. Regular practice of a restore is not in place yet.

Set up a backup before you use FTM for real work. FTM does not make backups by itself.

## Principles

- A backup is made from MySQL, not from a browser.
- A device never gets the password of the database.
- A backup file is never committed to Git.
- A backup file is **not encrypted**. It holds everything in the database, also names, email addresses, and the hashes of passwords and device keys. Keep it in a place that only the people in charge can open.
- A restore must have been tried on a local database or a test database.
- For Google Drive, use a folder of Google Drive Desktop or the program `rclone` on the server, not a sign-in to Drive inside the web application.
- Vercel is not the right place to make regular backups: its programs run only for a moment, have no permanent storage, and cannot keep a schedule running for a long time.
- Automatic backups run on the server or computer that has `MYSQL_DATABASE_URL`, the command `mysqldump`, and access to the backup folder.

## Settings

An example for the server or for your own computer:

```dotenv
MYSQL_DATABASE_URL="mysql://user:password@host:3306/database"
MYSQL_SSL_MODE="required"
MYSQL_BACKUP_OUTPUT_DIR="backups/mysql"
MYSQL_BACKUP_RETENTION_DAYS="90"
```

`MYSQL_SSL_MODE="required"` demands an encrypted connection to the database. If the database runs on the same computer without encryption, use `disabled`.

Without a value, `MYSQL_BACKUP_OUTPUT_DIR` is `backups/mysql` (Git ignores the folder `backups/`), and `MYSQL_BACKUP_RETENTION_DAYS` is 90. After each backup the script deletes its own files in that folder that are older than this number of days. The value `0` means that old backups are never deleted.

With two backups a month, 90 days keep about the last 6 files. If the storage is small, use 45 or 60 days.

With Google Drive Desktop on a Windows computer, let `MYSQL_BACKUP_OUTPUT_DIR` point to the synchronized folder, for example:

```dotenv
MYSQL_BACKUP_OUTPUT_DIR="C:/Users/SolarTank/Google Drive/SolarTank Backups/mysql"
```

Write `/` and not `\` in this path: in a settings file, `\n` means a new line, so a folder such as `\new` would be read wrongly. Also make sure that this folder is not inside the repository, so that Git never sees the `.sql` files.

## Make a backup by hand

Install the MySQL client programs first, so that the terminal knows the command `mysqldump`. Then run:

```sh
pnpm db:backup:mysql
```

The result is a file with the time in UTC (universal time) in its name:

```text
solar_tank_mysql_YYYYMMDDTHHMMSSZ.sql
```

## Automatic backup with Google Drive Desktop

This is the easiest way on Windows, because Google Drive Desktop uploads the files by itself.

1. Install the MySQL client programs, until PowerShell knows the command `mysqldump`.
2. Install Google Drive Desktop and sign in with the Google account that is meant for the operation.
3. Make a folder in Drive only for this, for example `SolarTank Backups/mysql`.
4. In `.env.local` on the server, let `MYSQL_BACKUP_OUTPUT_DIR` point to that folder.
5. Run `pnpm db:backup:mysql` once.
6. Check that the file `solar_tank_mysql_YYYYMMDDTHHMMSSZ.sql` appears in the Drive folder.
7. Wait until Google Drive Desktop reports that the file has been synchronized.
8. Only then set up the schedule in the Task Scheduler of Windows.

The Task Scheduler uses this script:

```text
scripts/run-mysql-backup-task.ps1
```

Example for the Task Scheduler:

```text
Program/script:
powershell.exe

Arguments:
-NoProfile -ExecutionPolicy Bypass -File "D:\path\solar-tank-monitoring-system\scripts\run-mysql-backup-task.ps1"

Start in:
D:\path\solar-tank-monitoring-system
```

Suggested schedule:

- day 1 of the month at 02:00;
- day 15 of the month at 02:00;
- in addition by hand before a large migration, before deleting many readings, or before a large cleanup.

Every run writes a log file. If the backup fails, the script ends with an error code, and the Task Scheduler shows it as failed:

```text
backups/logs/mysql_backup_YYYYMMDDTHHMMSSZ.log
```

## Automatic backup to Google Drive with rclone

Use `rclone` when the backup runs on a server without Google Drive Desktop. The commands in this part have not been tried again in December 2026.

1. Install `rclone`.
2. Make a connection to Google Drive with `rclone config`.
3. Set a local folder for the files, for example `MYSQL_BACKUP_OUTPUT_DIR="backups/mysql"`.
4. Schedule the backup, and then copy the result to Drive:

```sh
pnpm db:backup:mysql
rclone copy ./backups/mysql "gdrive:SolarTank Backups/mysql" --include "solar_tank_mysql_*.sql" --drive-use-trash=false
```

On a Linux server, use cron:

```text
0 2 1,15 * * cd /srv/solar-tank-monitoring-system && pnpm db:backup:mysql && rclone copy ./backups/mysql "gdrive:SolarTank Backups/mysql" --include "solar_tank_mysql_*.sql" --drive-use-trash=false
```

## Check that a backup worked

A backup is not safe only because an `.sql` file exists. Check at least this:

- a new file appears at every scheduled time;
- the size of the file makes sense and is not 0 bytes;
- Google Drive Desktop or rclone has finished the upload;
- old files are deleted after the chosen number of days;
- a restore has worked at least once on a local or test database;
- the backup file does not show up in `git status`.

## Practice a restore

Never restore directly into the production database before you have tried it somewhere else.

This example restores into a new, empty database on your own computer. The commands work in PowerShell and in a terminal on macOS or Linux. Replace `root`, the port, and the file name with your own:

```sh
mysql -h 127.0.0.1 -P 3306 -u root -p -e "CREATE DATABASE solar_tank_restore CHARACTER SET utf8mb4"
mysql -h 127.0.0.1 -P 3306 -u root -p solar_tank_restore -e "source backups/mysql/solar_tank_mysql_YYYYMMDDTHHMMSSZ.sql"
```

PowerShell does not accept the often seen form with `<` before the file name.

After the restore, let a local copy of FTM use this database and check:

- you can sign in;
- `/api/ready` shows no error;
- the list of sites, tanks, and devices can be read;
- the dashboard appears;
- the history of the readings matches the backup;
- no password of the backup has entered Git.

# Changelog

**English** | [Bahasa Indonesia](docs/id/CHANGELOG.md)

This page records all important changes of FTM.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the version numbers follow [Semantic Versioning](https://semver.org/). The part **Unreleased** holds changes that are already on `dev` but have not been released to `main` yet.

## [Unreleased]

### Changed

- The development tool Vite, which Vitest uses to run the tests, was updated from 8.4.4 to 8.4.6. The application that people use is not affected.

## [0.5.2] - 2026-12-24

An admin can correct the sensor distance of an active device, and a broken sensor is no longer shown as a full tank. No migration and no new setting; update the backend before the web application.

### Added

- An admin can correct the distance from the sensor to the line of a full tank for a device that is already active. The card **Firmware alat** has a field for it: enter the distance that was measured at the site, and prepare the package. The device takes this distance off by itself, so FTM keeps the old number until the first message of the new program has been stored, and changes it together with the device key. Readings that are already stored stay as they are. A value that cannot be right is refused with the same messages as in the request form, also when it is the number that was stored before. Until now, a wrong distance could only be repaired by registering the device again. No migration; update the backend before the web application.

- The page **Audit Keamanan** (security audit) shows new sensor distances under **Setelan tangki** (tank settings): who prepared the number, when FTM started to use it, and the old and the new value.

### Changed

- The notes in a firmware v2 package (`README_LANGKAH_UPLOAD.md`) name the sensor distance of this package, so that the technician can compare it with the site before the upload.

### Fixed

- A tank whose sensor reports an empty space of 0 cm or less is no longer shown as 100% full. All pages mark it as **Bacaan tidak wajar** (unusual reading), show no percent, liters, or hours, and ask to check the sensor on site. The tank counts as one that needs action: it stands right after the critical tanks, and the main dashboard counts such tanks in a box of their own while there are any. A tank that is really full looks the same as before. The firmware sends 0 cm for it too, but also the untouched measurement of the sensor, and FTM now compares that with the line of a full tank ([the rule](docs/domain-model.md#unusual-readings)). `GET /api/dashboard/overview` and `GET /api/tanks/[tankId]` have a new field for the mark. `/api/ingest`, the database, the charts, and the CSV files do not change.

## [0.5.1] - 2026-12-23

One clear place for the firmware of a device, and packages that always hold the newest version. No migration and no new setting; update the backend before the web application.

### Changed

- The page of a device request has one place for the firmware of an active device. The new card **Firmware alat** shows what is installed and has one button: **Siapkan paket firmware v2** (prepare the package), and after that **Unduh paket** (download the package). Before, the package that was already installed stood at the top, and the way to a new package far below it.

- A package always holds the newest firmware that fits the device: for a new device, for an active device, and when a package is made again. Nobody has to choose a version, and v1 is not offered any more. Devices that run v1 are not affected.

### Fixed

- A package that was made before FTM moved to another server cannot be opened by the new server, because every server has its own key. The page now says so and names the next step. Before, it only said "Paket firmware belum bisa dibuka.", as if trying again could help.

## [0.5.0] - 2026-12-23

Release for the first devices with firmware v2. FTM now runs as two programs, a web application and a backend. A database of 0.4.0 needs the migrations 010, 011, and 012 before the new backend starts, and the backend has to be updated before the web application ([steps](docs/deployment.md#prepare-the-database)). Firmware 2.3.0 has passed all tests on a computer, but it has not run on a real device yet.

### Added

- `pnpm docs:check`, a part of `pnpm check` and therefore of the checks on GitHub. It fails when a link in a document leads nowhere, when a page has no counterpart in the other language, or when the English and the Indonesian page differ in their headings, tables, lists, commands, or numbers.

- An address that does not exist, or a link to a tank or device request that was deleted, now opens a page in Indonesian with a button back to the dashboard. Before, people saw the English text "This page could not be found." and no way back.

- `/api/ready` says when a migration was forgotten and names the command (check `mysql-migrations`). Without migration 010 or 011 the pages open and readings arrive, so the mistake could stay hidden until somebody approves a device.

- Everybody can have a profile photo. On the page **Profil** you choose a file, move it, make it larger, and turn it until it fits the circle; this also works with two fingers and with the keyboard. The photo is shown in the header and in the user management, and only its owner and admins can see it. Before it is sent, the browser cuts it to a small square, so that hidden data of the file, such as the place where it was taken, stays on your device. The photos need the new migration `012_add_user_photos_mysql.sql` (one new table). Without it everything else works, and the initials are shown.

- Every deletion leaves an entry in the audit log: emptying the history of one or all tanks, deleting a tank, and deleting a device request. The entry says who did it, when, which sites and devices, how many rows of the history, and which time they covered, but nothing of the content of the readings. It is written together with the deletion, so nothing disappears without an entry.

- An admin can download the newest package of a device request without the link in the email (`POST /api/device-packages/admin-download`). The link stays valid, and the download is written down with the name of the admin.

- The chart of a tank can show its whole history. The new button **Semua** (all) draws one average per day since the first reading, so refills and longer interruptions of a whole year can be seen at a glance. The data is only loaded when the button is pressed: 13 months of readings took about half a second and 31 KB in a test. Its CSV file has one row per day. The new address is `GET /api/tanks/[tankId]/readings/daily`.

- The README is now complete in English (`README.md`) and in Indonesian (`README.id.md`), with the same content. It was compared with the code again and tried from the beginning: running FTM locally with the same commands on every operating system, trying FTM without a device, and the state of the pilot on 22 December 2026. The logo that did not appear before is repaired. There are two new pages, also in two languages: connecting a device (`docs/connect-a-device.md`), and commands and folders (`docs/commands.md`, where the long tables of the old README are now).

- The admin page for device requests has a card **Pemeliharaan jarak jauh** (remote maintenance) for an active device. It shows the program version and the settings that the device reports, the settings that were asked for with their state, and the state of an update with the reason of a failure. It also has a form for the three settings, the upload of a signed program for this device, and a way to cancel an update. The upload uses one admin route with a size limit of its own; other routes through the web application stay at 64 KB. A firmware v2 package from the dashboard now switches off local OTA and carries `public.key` if the server has a public key for signatures. The new script `pnpm db:migrate:remote-maintenance` is also run by `pnpm db:setup:mysql`. Packages for v1 do not change. Not tested on a physical device yet.

- Firmware v2, program version 2.1.0, can be looked after from afar. The device checks in at the server every 60 minutes: 24 check-ins a day, and together with 720 readings still 82.8% fewer messages than v1. It receives three settings (measuring interval, heartbeat, change threshold in percent of the capacity), which are only used after they were stored in LittleFS. It also receives signed program updates that are for this device only. The program is downloaded in pieces of 8 KB in cycles that do not send a reading, so the device keeps measuring every 20 seconds; a new program is only installed if its SHA-256, the target stamp of the device, and its signature match. The server address and the Wi-Fi cannot be changed from afar. The new switch `SOLARTANK_LOCAL_OTA_ENABLED` switches off local OTA without switching off updates over the internet. The content of the messages to `/api/ingest` and firmware v1 do not change. Not tested on a physical device yet.

- The server for the remote maintenance of devices with firmware v2 (migration `011_add_device_remote_maintenance_mysql.sql`, which only adds things: four new tables). The new addresses for devices are `/api/device-maintenance/check-in` (the device reports the program version and the settings that are running, and then receives an order) and `/api/device-maintenance/firmware` (pieces of an update, only for the device it belongs to). An admin can save three settings for one device (measuring interval, heartbeat, change threshold); new settings only count as applied, and the interval for the online status only changes, AFTER the device has reported that it uses them. An update must be signed by a developer and must contain the target stamp of that device, and the server checks it with the public key before it is stored encrypted; an update only counts as successful after the device has reported its new version, with a limit of 3 attempts. `/api/ingest` does not change. Not tested on a physical device yet.

- An admin can move a device that is already active to another firmware (for example from v1 to v2) from the page with the device requests, without registering it again: the device ID, the STO, the tank, and the history of the readings stay. The package to change the firmware carries a new device key; the old key stays valid until the device sends its first message with the new key, and is refused after that. With that message the interval of the device also changes to the interval of the new firmware (v2: 120 seconds), so that a v2 device that reports every 2 minutes appears online. The admin page shows the installed firmware and a package that is waiting. Only an admin can prepare this package. Not tested on a physical device yet.

- Firmware v2 is in the catalog of firmware templates (migration `010_add_firmware_v2_catalog_mysql.sql`, which only adds things: a column for the interval in the template, a row for firmware v2, and a column for the purpose of a package). An admin can choose firmware v2 when approving a new device; the usual choice stays v1, and the request form for users does not change. A v2 package contains all files of the v2 sketch in one folder that the Arduino IDE can compile right away. It also has the same device configuration as v1, a place for the Wi-Fi that the technician fills in, and a random OTA password for each package. The package is made without an OTA key, so an update still needs a USB cable. A new v2 device is stored with an interval of 120 seconds. A v1 package stays exactly the same. Not tested on a physical device yet.

- The template of firmware v2, which "sends only when needed", next to v1 (`firmware/templates/solartank-esp8266-ultrasonic-v2/`). The device still measures every 20 seconds, but only sends when it starts, when the volume changes, for 5 minutes after a change, and a heartbeat every 2 minutes (simulation of a stable day: 720 messages, 83% fewer than v1). A valid measurement needs at least 3 of 5 echoes, the settings can be stored in LittleFS, and OTA needs a password. The content of a message is exactly the same as in v1, so the server does not change. The dashboard still makes v1 packages, and v2 has not been tested on a physical device yet. New commands: `pnpm firmware:test` (tests and a simulation on the computer, also run by CI) and `pnpm firmware:compile` (compiles for the ESP8266 locally). Explained in [docs/firmware-v2.md](docs/firmware-v2.md).

### Changed

- The pages of the dashboard are lighter. Opening the main dashboard sends 20 requests instead of about 50, and loads 170 KB of scripts instead of 473 KB, because a page is only prepared when its link is pointed at, touched, or reached with the keyboard. The list of device requests is 132 KB smaller. The 3D picture of a tank is loaded after the page can be used, and is only drawn again when it changes; before, it was drawn 60 times per second all day. Logos and flags are kept by the browser for a week. The analysis page and the simple page of a tank load new data every minute instead of every 20 seconds; the technical page of a tank keeps its 20 seconds.

- The pages **Profil**, **Keamanan Akun**, **Kontak**, **Manajemen Pengguna**, and **Pengajuan Perangkat** were rebuilt in the style of the other pages, with plain words. People who ask for access stand at the top of the user management. Actions on an account are in a small menu with their full names instead of a row of small icons, and the result is shown where it can be seen from every row. The request form has three numbered steps, draws the tank with the numbers that were typed, and shows the capacity, the fuel use, and the remaining hours before the request is sent. Cards that stand side by side now end at the same line on every page.

- The technical page of a tank starts with its warnings, followed by the calculation from the sensor to the remaining hours in five steps.

- The page **Audit Keamanan** (security audit) shows names and plain sentences instead of technical names, internal numbers, and raw data. Entries can be shown by group: deletions, accounts, and signing in. Before, the newest 100 entries were mostly sign-ins, so that a rare but important one was soon out of sight.

- The review of device requests was rebuilt. The list sorts requests by who has to act: to be reviewed, waiting for the installation, active, and closed. Each request has its own page with four steps (asked, approved, package downloaded, device sends), its data, and the actions that fit its state. The download button stays on the page after the approval. Rare or dangerous actions are in a small menu, and deleting an active device with its history asks for the code of the device. The link in a Telegram message opens the right request; before, it opened the whole list.

- An admin no longer types the version and the SHA-256 value of a program update. The page reads them from the file, and refuses a file for another device or for the USB cable before it is sent. The server and the device check everything again as before.

- The email with a device package says what is true for the chosen firmware: its version, the number of files, and the folder in the ZIP. Before, it always listed the five files of v1. A package to change the firmware has its own text, because that device was approved long ago.

- The help window speaks Indonesian and uses the colors of FTM. It offers three beginnings for the most common questions, sends with Enter, groups messages by day, and shows a number on the round button when an admin has answered. The dot next to the name is only green while the server answers. An open window asks for new messages every 5 seconds; a closed one only once a minute, and only while an answer is still missing. Before, a window that had been opened once kept asking every 5 seconds until the page was closed.

- The main address `/` opens the sign-in page right away, and the dashboard for people who are already signed in. The old front page with its pictures and texts is gone. The company logos on the pages for signing in now lead to the sign-in page, so no link goes round in a circle.

- When the server does not answer, a page that is already open keeps its last numbers and says since what time they are old. Before, one failed refresh replaced the whole dashboard with an error page, and it stayed there. The error pages now use plain words, and they try again by themselves every 30 seconds, so a screen that is left open recovers on its own. A tab that was in the background for a while is refreshed as soon as it is opened again.

- Every chart is now drawn from stored readings. The page **Analisis Teknis** (technical analysis) showed bars under "Pergerakan stok 24 jam" (movement of the stock over 24 hours) that were calculated from one single reading; now it shows the real history of a tank that you choose. The periods of 24 hours, 7 days, and 30 days end now instead of at the newest reading, and time without data is marked with diagonal lines, so a silent device no longer looks like a working one. The CSV download uses the same periods. The field `trendBars` with the invented values is gone from `GET /api/dashboard/overview`.

- The two pages of a tank were rebuilt. They begin with the fill level in percent, the drawing of the tank always fits in its frame, and the chart uses the full width. The page for admins shows the size of the tank, the device, and how each number is made. It warns when the stored distance from the sensor to the line of a full tank cannot be right, also for devices that are already installed. The map on that page was a decoration with invented roads; a link to the real map replaces it. On a phone, the drawing no longer holds the page when you scroll.

- A page of a tank loads much less data: each refresh asks for about 35 KB of history. Before, it was about 1,100 KB with 8 days of readings and 4,100 KB with a long history, every 20 seconds.

- The main dashboard was rebuilt so that the important things come first. Every card shows how full the tank is in percent, with a drawing that is filled to the same level, and tanks with little fuel are at the top. The boxes with the numbers of sites are also the filter. **Terlambat** (late) is now its own state in the cards, the map, the filter, and the numbers; before, a late device was shown as Offline. The page loads new data by itself every minute while its tab is visible. A tank without any reading says so instead of showing 0 liters. The map shows all sites at once. The actions that delete data moved from every card into a small menu.

- A device is judged late after 2 minutes and offline after 5 minutes at the earliest, on every page. Before, a device that sends every 20 seconds was offline after 80 seconds, so one or two delayed messages looked like a broken connection. For firmware v2 nothing changes (4 and 8 minutes).

- The README was read again from top to bottom and compared with the code and with the state of 22 December 2026. Its list of documents is finished and grouped by reader, and no page says anymore that the translation is still going on. The README now also says that the web application of the pilot runs on Vercel, and that connecting the installed devices to the new server is not finished yet. The pages about firmware v2 name one more limit (the device only uses one address of the server) and say more exactly when a device appears offline.

- This changelog is now complete in English (`CHANGELOG.md`) and in Indonesian (`docs/id/CHANGELOG.md`), with every version and every entry. From now on every new entry is written in both languages.

- The four detail pages about firmware v2 (packages, remote maintenance, signing, tests) are now also available in English. The tables of the simulation were updated for version 2.2.0, with check-ins and program updates, and the sizes of the program are in one table.

- The long document about firmware v2 is divided into six pages, and the first two (the main page and the secure connection) are now available in English and in Indonesian. They contain a table of "what is proven on a real device" on 22 December 2026, and the serial commands as they are since version 2.2.0 (the Wi-Fi, the ID, and the key are kept after `SAVE`). There are also two warnings before a remote update: how much memory it needs, and that the identity of the device must be stored.

- Two pilot guides of July 2026 (the target of 5 STOs and its field guide) are now complete in English and in Indonesian as historical records. Both warn that some of their steps and addresses no longer work, and point to the guides that are valid now.

- The old decision log, the development log, and the roadmap of July 2026 are now complete in English and in Indonesian. All three are marked as "historical record": they describe the past and are not adapted to the present state.

- All architecture decision records (ADR) are now complete in English (`docs/decisions/`) and in Indonesian (`docs/id/decisions/`). The decisions, dates, and reasons are not changed. Records whose situation has changed got an update dated 22 December 2026, for example about the two programs, the server of the pilot, and the difference between "contract v2" and "firmware v2".

- The page about the operational status was rewritten in English and in Indonesian with the state of 22 December 2026: the pilot runs on a self-managed server since 19 December, the latest release is 0.4.0, and every fact has a date. The snapshot of July 2026 stays as history.

- The data model and the page about the calculations are now complete in English and in Indonesian. They contain all 26 tables with their migrations, what exactly each delete action of an admin removes, the formula that estimates the consumption, and what "Acuan sensor cm" (sensor reference) really means: the distance from the sensor to the line of a full tank. One thing is written as it is: the low and the critical limit of each tank are shown, but do not change its status yet.

- The API contract and the page about how readings arrive are now complete in English and in Indonesian. Their example answers were made by the real code. What was corrected: devices send to the backend, not to the web application; the firmware does send the name of the region and the coordinates, but the server does not use them; and the `curl` example for signing in needs the header `Origin`. What is new: the addresses for device maintenance, a table of the request limits, and the options of the simulator. The contract itself does not change.

- The documents about the architecture and the system boundaries are now complete in English and in Indonesian, and were rewritten to match the code. They describe the two programs (web application and backend API), who may talk to the backend, the modules `devices` and `admin`, and how an active device is changed. The lists of deviations and long files were checked again on 22 December 2026.

- The guides for people who run FTM are now complete in English and in Indonesian: putting FTM on a server, the web application on Vercel with the backend on your own PC, and backing up the database. They were compared with the code again: the migrations 001–011 one by one without example data, the settings for both programs, and the addresses for device maintenance. A backup and its restore were tried with example data; the old command for a restore could not run in PowerShell and was replaced.

- The guides to understand and check FTM are now complete in English and in Indonesian: the index of the documents with the meaning of common Indonesian words, how FTM works (`docs/how-ftm-works.md`), checking it on your own computer, limits and safety, and the example data. They were compared with the code again. Two things are now written as they are: the main dashboard does not refresh by itself, and the chart "Pergerakan stok 24 jam" (movement of the stock over 24 hours) on the page Analisis Teknis (technical analysis) is calculated from the newest reading only, and not from measured data.

- The documents for contributors are now complete in English and in Indonesian: the contribution guide, the security policy, support, the code of conduct, and the working rules (`AGENTS.md`). The Indonesian versions are in `docs/id/`, and the template for pull requests holds both languages. People outside the team may write issues and pull requests in only one language. The content was compared with the code again: two programs (backend API and web application) and how to start them, the migrations 001–011, and the state of the security on 22 December 2026.

- The status of firmware v2 in the README and in the documents about devices was updated. On 22 December 2026 the first real ESP8266 with firmware v2 connected to a test server. Its readings were accepted, it took over new settings that were sent over the internet, and it installed one signed program update. Not proven on a real device yet: memory use, updates over a weak connection, and long-term stability. The sentence "not tested on a physical device yet" in other entries of this part was valid until that date.

- A new language rule. The documentation is written in English as the main version, with an Indonesian version that is just as complete, and both are changed together. The titles of commits and pull requests are in English; their text is in English and then in Indonesian. The details are in [CONTRIBUTING.md](CONTRIBUTING.md). The text of the application does not change.

- Firmware v2 now keeps measuring every 20 seconds even if the Wi-Fi is lost, or the server is slow, hangs, or is down. The measuring times are fixed (they do not move), and one measuring cycle uses the network at most once. Every network step has a limit (DNS 2 seconds; connecting/TLS/sending/waiting for the answer 5 seconds, before 15 seconds), and the next attempt moves to a later cycle with a distance of 1, 2, 4, and then at most 6 cycles. The device no longer waits for the Wi-Fi after its start. The simulation now counts HTTP attempts, connections, bytes, and the delay of measurements for fourteen cases (including a server that is down for 1 hour, one that hangs, a slow one, and a Wi-Fi that comes and goes). As a consequence, a server that needs more than 5 seconds to answer counts as failed. Readings that could not be sent are still not stored in a file: new integration tests show that the server now puts a late reading into the 5-minute summary of the time it was received, and writes it over the newest snapshot. Not tested on a physical device yet.

- A database without any device now shows the hint "Belum ada perangkat terdaftar" (no device registered yet) with the button "Ajukan Perangkat" (request a device) on the dashboard, and not an error page. The summary of the dashboard is zero, and the readiness check marks an empty registry as `degraded`; a registry that is only partly filled is still refused. A database that already holds data does not change.

- The application is split into a web frontend (`apps/web`: pages, assets, and the relay for the API) and a backend API in the main folder, which holds the database, email, Telegram, firmware packages, and `/api/ingest`. The frontend passes the requests of the browser on to the backend with a relay key, and devices still send to `/api/ingest` with the same contract v1. The look, the addresses of the pages, and the answers of the API do not change. There are now two local commands: `pnpm dev:backend` (`127.0.0.1:3001`) and `pnpm dev:web` (`127.0.0.1:3000`). The local backend port can be moved with `FTM_BACKEND_PORT` without changing the usual 3001.

- Two tests for password hashes (argon2id and the old PBKDF2) got a time limit of 30 seconds. When all test files run at the same time on a busy computer, they could pass the usual limit of 5 seconds, although each one alone finishes in less than 1 second. What they check does not change.

- Updated the tools that check commit messages, the code format, and the tests, including Vite 8.4.4 and Vitest 5.1.2. The indirect versions of cross-spawn, minimatch, and semver are locked to releases with security repairs.

- Development tools were updated: Prettier 3.9.10 to 3.10.1 and Vite (which Vitest uses to run the tests) 8.3.6 to 8.3.8. The code format does not change, and the application that people use is not affected.

- Development tools were updated: Prettier 3.10.2 to 3.10.3 (formats the code), lefthook 2.2.4 to 2.3.3 (automatic checks at a commit and a push), eslint-config-prettier 10.1.9 to 10.2.0, and `@types/node` 24.19.2 to 24.19.5. The code format does not change, and the application that people use is not affected.

### Fixed

- `pnpm simulate:device` and `pnpm pilot:smoke` send to the backend (`http://127.0.0.1:3001`) when no address is given. Since the web application and the backend became two programs, the old address led to the web application, which refuses readings with HTTP 404. The help texts of `pnpm pilot:smoke` and `pnpm pilot:registry` show commands that work, without the extra `--`. With little free memory `pnpm test` runs fewer files at the same time, instead of failing before the first test.

- The dashboard finds the newest reading of each tank without sorting its whole history. With 125,000 stored readings this took 0.58 seconds for every refresh of every open page, and it grew with every day of use. Now it takes 0.05 seconds, however long the history is.

- The settings of a device and the reason for refusing a request stay in the form when the server refuses them. Before, the old numbers came back without a word. When the server does not answer, all forms and dialogs of the dashboard now show a message instead of an error page.

- People no longer see the raw text of a database error, such as the name of a table. Errors of the database, the network, and the program are recognized by their code or kind and replaced by a plain sentence. Before, only some texts were recognized.

- A technician who opens an old download link sees a page that says what to do, instead of raw JSON. Programs still get JSON.

- An empty message in the help chat is answered with 400 instead of 500, because the server is not at fault.

- The request form keeps everything that was typed when the server refuses it or does not answer. It marks the field that is wrong and goes to it. Before, the name of the site, the region, and the coordinates were lost.

- The date in the code of a device request and of a help chat follows the calendar of Jakarta. Before, a request that was sent before 07:00 carried the date of the day before.

- The profile page no longer says that everyone works in the same office.

- Opening an old download link no longer locks out a device. When the link of a package had expired and somebody opened it once more, the package was marked as expired even if a technician had already installed it. The server then refused every message of that device, for a new device and for a change of firmware, until somebody programmed it again with a cable. Now an expired link only ends a package that was never downloaded.

- An approval no longer looks like a failure when the mail server does not answer. The package is saved before the email is sent, so FTM now says that the approval worked and the email did not. It waits 10 seconds for the mail server instead of up to 2 minutes.

- A conversation in the help window is private on a computer that several people use. It is only shown to the person who started it, and signing out makes the browser forget it.

- The button **Coba lagi** (try again) on the error pages works. In 0.4.0 it did nothing, because a function of Next.js had got a new name. The type that Next.js offers for error pages is used now, so a new name would be noticed by the type check.

- **Keluar** (sign out) only shows the sign-in page after the server has ended the session. Before, it also did so when the server did not answer, although the session was still open.

- The distance from the sensor to the full line can no longer be filled in wrongly without anybody noticing. The form showed `60` as an example, and an empty value silently became the height of the tank; then an empty tank could show 92%. The field now says what to measure, with a small drawing, and the website and the server refuse an empty value, 0, less than 2 cm, and a value that is not smaller than the height of the tank. A value of half the height or more is accepted with a warning for the admin, which also appears for older requests and devices. An old request with an impossible value can no longer be approved. The example registry, the test script, and the simulator now use the same meaning. The messages of the devices do not change.

- A device with firmware v2 (now program version 2.3.0) no longer stays silent when one address of the server hangs. It asks the DNS server for all addresses of the server and moves to the next one after two failed attempts in a row. The certificate is checked exactly as before: only the IP address changes, not the name. In the simulation, an outage of 94 minutes at one of two addresses now costs 2.7 minutes without a reading, instead of 96.7. The time limits in the documentation are now the real ones: the TCP connection is limited to 5 seconds, the TLS handshake to 15 seconds, and a measurement is at most 17.3 seconds late. The notes in the package name the program version and the right choices in the menu of the Arduino IDE. Proven with tests, with the simulation, and by compiling; not tried on a device yet.

- A device with firmware v2 can no longer lose its Wi-Fi and its key through an update over the internet. Before the download and once more before the installation, it reads its stored identity again and compares it with the one in use, and it only accepts a program that was made with the same Flash Size. Every program now carries a mark with its flash layout; the script that makes an update image and the server check it too. The admin page explains the two new reasons in plain words, and says what to do. The device sends a new reason in a way that older servers accept, and a server no longer refuses a check-in because of a reason that it does not know. A device that was compiled with another Flash Size, or with a TLS choice that cannot work, says so at the installation. Proven with tests and by compiling; not tried on a device yet.

- A program update over the internet now fits into the memory of a device with firmware v2, without extra lines in the configuration. The usual receive buffer for servers without small TLS records is 6 KB instead of 16 KB, and the program comes in pieces of 4 KB instead of 8 KB, so an update needs 25,826 bytes of free memory instead of 40,162. The check before a download now calculates with the buffer that is really used; before, a download could start although it did not fit, and then the readings waited too. A reading always goes first: if both do not fit, the download is cancelled. If a server sends a larger TLS record than expected, the serial output says so, and the device uses a larger buffer for the next attempt. Proven with tests and by compiling; not measured on a device yet.

- The MySQL test about changing the firmware no longer fails now and then. It sent a fixed time in the future, so the server used its own clock, and two messages at the same moment could count as one. Now its times are close to the moment when the test runs. The code of the application does not change.

- Remote maintenance of firmware v2 (program version 2.2.0):
  - **Stored identity.** The Wi-Fi, the device ID, the device key, and the server address are stored on the device, so a program update over the internet can no longer delete them. An update is made as an "update image" without an identity (`scripts/firmware-update-image.mjs`); the firmware refuses to be compiled if an identity is filled in.
  - **Check on the server.** The server refuses a program that is not an update image, that contains a device key, or that is meant for a device with a version below 2.2.0.
  - **A check-in always gets its turn.** The heartbeat is at least 2 times the measuring interval, and a check-in that is 10 minutes late may move one heartbeat or fast message.
  - **Files that survive a power failure.** The settings, the identity, and the note about an update are written safely (a temporary file that is then renamed, with a checksum); a broken file is refused, and the device uses the usual values.
  - **Text on the dashboard.** The button that cancels an update explains that a program that is already installed does not go back.

  Not tested on a physical device yet.

- Changing the firmware of an active device: the new key and the new interval are now only stored after the first message with the new key has passed all checks and its reading was stored; a message that is refused changes nothing. Opening a download link again, or a link that has expired, no longer deletes the active state of a package that is already installed.

### Security

- Next.js was raised from 16.4.6 to 16.5.3 to close eight security holes that were announced on 15 December 2026, five of the level high and three moderate. They are about stopping a server with prepared pictures or requests, running foreign code through a link, going around a check in front of a page, and leaking keys through redirects or badly placed build files. Almost all of them need a condition that FTM does not have: it refuses pictures from other websites, accepts only small JPEG files as profile photos, and redirects only to its own pages. `@next/env` and `eslint-config-next` have the same version again. The old and the new version were built from the same code and compared side by side: the styles are identical byte for byte, and pages, data requests, and device messages get the same answers. es-toolkit, a package that only the check of commit messages uses, is locked to 1.53.2, which closes a hole of the level high. `pnpm audit` is now clean for the tools of developers as well.

- `pnpm dev` and `pnpm build` no longer stop to offer an update of Next.js, and `pnpm dev` does not write such offers into `AGENTS.md` (`experimental.agentUpgrade: false`). Updates still come as a tested pull request; Dependabot and the audit in CI keep watching for security holes.

- mysql2 (the library that connects the application to MySQL) was raised from 3.23.4 to 3.25.0 to close a hole of the level high, GHSA-f763-mv98-7rv9: crafted text could change a database command if the MySQL server runs in the mode `NO_BACKSLASH_ESCAPES`, which is not the usual mode. The values and types that are read, the data that is written, the error messages, and the way to sign in to the database stay the same. Its version is limited to 3.25.x, because from 3.26.0 on mysql2 refuses a password sign-in without TLS when the password cache of the MySQL server is empty, for example after the server was restarted.

- Program updates of firmware v2 over the local Wi-Fi (OTA) now only accept a program that was signed with the private key that belongs to the `public.key` compiled into the device, and still need the password. Firmware that is compiled without `public.key` switches OTA off (updates only with a USB cable); OTA with only a password no longer exists. The new script `scripts/firmware-sign.mjs` makes a pair of keys outside the repository, signs a program, and checks it, in the same format as the tool of the ESP8266 core. The repository contains no key at all; `pnpm firmware:compile` and `pnpm firmware:test` prove it with keys that are used only once. Not tested on a physical device yet.

- Firmware v2 now checks the certificate of the server before it sends over `https://`, instead of `setInsecure()`. The certificate chain must lead to one of three root certificates in `trust_anchors.h` (ISRG Root X2, ISRG Root YE, GTS Root R1), the name of the server must match, and its dates must be valid. As long as the clock of the device is not set through NTP, readings are held back (measuring goes on, and a BOOT/CHANGE message keeps waiting). The TLS buffer is now 512 B for a server that supports small records and 16 KB for one that does not, with a check of the memory before each connection. `pnpm firmware:compile` refuses the lab switch `SOLARTANK_TLS_INSECURE_LAB` (usually off) unless it is asked for on purpose. `pnpm firmware:test` now also proves the check of certificates with a local HTTPS server and a test CA that is used only once (needs `openssl`). Firmware v1, the server, and the database do not change. Not tested on a physical device yet.

- Next.js was raised from 16.4.3 to 16.4.6 to close 7 security holes of the level moderate that were announced at the beginning of November 2026. Among them are leaking and poisoning of the cache in the features `use cache` and Cache Components, a gap in refusing SVG files in the image optimization, and an internal header that could open HttpOnly cookies in the Edge runtime. FTM uses neither `use cache` nor Cache Components nor the Edge runtime, so most of these holes do not touch the parts it uses. Even so, `pnpm audit --prod` still lists the old version as vulnerable. `@next/env` and `eslint-config-next` were also raised to 16.4.6, so that the whole Next.js family has the same version. `pnpm audit --prod` is now clean, and the look and behavior of the application do not change.

## [0.4.0] - 2026-11-10

Release for the look of the dashboard. All dashboard pages now use one frame in the same corporate style as the sign-in page: a menu on the left and a header at the top. The content of the pages, the access rights, the data, the database, the firmware, the device contract, and the libraries do not change, except for the top of the page Manajemen Tangki (tank management), which was tidied up.

### Added

- A sidebar (menu on the left) for all dashboard pages: the FTM logo, a menu in groups (Utama, Perangkat, Administrasi, Bantuan: main, devices, administration, help), red waves, and a card "Butuh bantuan?" (need help?) that opens the chat of the help desk. On a wide screen the sidebar can fold into a row of icons; on tablets and phones it becomes a panel that slides in with the menu button and closes with its close button, a click outside, or the Escape key.
- The same header on all dashboard pages:
  - a search for menu items and pages (also with Ctrl+K); it only shows pages that the role of the user may open;
  - flags for the language: Indonesian is active, English appears with the note "belum tersedia" (not available yet);
  - a bell for notifications: it shows a reminder if Telegram is not linked yet, and explains that the notification center is still being developed;
  - an account menu with the name, the email address, the role, Profil Saya (my profile), Keamanan Akun (account security), and Keluar (sign out).
- A banner "Ringkasan Operasional" (operational summary) on the page Manajemen Tangki, with the buttons Tambah Perangkat (add a device) and, for admins, Tinjau Pengajuan (review of requests). It replaces the box "Operasional perangkat"; both buttons lead to the same place as before.
- The part `SegmentedControl` in the UI kit: a row of choice buttons with a blue marker that moves.

### Changed

- The menu of the dashboard is now defined in one place (`src/components/dashboard/dashboard-navigation.ts`), so every page shows the same menu for the same role. The open menu item is marked by the address of the page, also on the pages with the details of a tank.
- The jump links inside a page (map of the STOs, priorities, device log, history, location, configuration, device data) and the control for the automatic refresh moved from the old header to a bar above the content of the pages Analisis Teknis (technical analysis) and the tank details.
- The font Figtree is now used in the whole application. The look of the account pages does not change.
- The filter bar of the page Manajemen Tangki adapts its order to the space that is there, so it stays clear when the sidebar is open. The choices Status and Kartu/Peta (cards/map) use `SegmentedControl`, and the four filter choices use `SelectField`.
- The session data of the user is read once for each request of a page, because the frame of the dashboard and its page both need it.

### Fixed

- The page Manajemen Pengguna (user management) is no longer wider than the screen of a laptop. The table of users can still be scrolled inside its own box, and the row of filters adapts to the space that is there.

### Removed

- The old headers and phone menus that were made separately for each dashboard page.
- The font loader that was only for the account pages (`auth-font.ts`), because the font is now loaded once for the whole application.

## [0.3.0] - 2026-11-09

Release for the look. The pages for signing in, a forgotten password, a new password, and an access request now have the corporate look of Telkom Indonesia and Infranexia, and the empty screen after signing in through a direct link is repaired. The logic of signing in, the database, the firmware, the device contract, and the libraries do not change.

### Added

- A shared frame for the account pages in `src/components/auth/`: the form on the left, a brand panel on the right (photo of a tank, red waves, logo and name of FTM, slogan), the logos of Telkom Indonesia and Infranexia, and all texts of the account pages in one object.
- The brand colors of Telkom/Infranexia as `brand-*` tokens, the red button `BRAND_BLOCK_BUTTON_CLASS`, and the font Figtree through `next/font` (served from FTM's own server). For now only the account pages use them.
- The part `SelectField` in the UI kit: a choice list (dropdown) with its arrow in a fixed place.

### Changed

- A new look for the pages for signing in, a forgotten password, a new password, and an access request, in the corporate style of Telkom/Infranexia, for phones, tablets, and desktops. The way to sign in, the one-time code for admins, the limit on attempts, the cookies, and the messages from the server do not change.
- The sign-in page now shows a box that says that accounts are managed by an administrator. The link "Belum punya akun? Ajukan akses" (no account yet? ask for access) only appears while access requests are open (`AUTH_ENABLE_REGISTER`).
- The texts of the account pages were tidied up: "kata sandi" (password) is used everywhere, the example email address is `nama@infranexia.co.id`, and the examples in the request form no longer contain the name of a place.
- The step with the one-time code for admins now has the label "Kode OTP" and puts the cursor into the field for the code; the button that shows or hides a password tells its state to screen readers; error messages are connected to their input field.
- The color of selected text is the usual one of the browser again in the whole application.
- `PRIMARY_BLOCK_BUTTON_CLASS` and `AuthShell` were removed, because nothing uses them anymore.
- The document about the operational status records the state of the pilot after release 0.2.1.

### Fixed

- After signing in through a link with `?next=` (for example `/login?next=/dashboard/devices/request`), the target page now appears right away. Before, the screen could stay empty until it was reloaded, because the target page was already fetched before the session was active.
- Vitest (the tool that runs the tests) was raised from 4.1 to 5.1. The tests and their configuration did not have to change.

## [0.2.1] - 2026-11-08

Maintenance release. It contains development tools, CI, and documents. The code of the application, the database, the firmware, and the device contract do not change, and the production libraries stay the same as in 0.2.0.

### Changed

- The documents about the operational status and the security policy record the state of the pilot after release 0.2.0.
- The action `actions/setup-node` in CI was raised from v6 to v7.
- Node.js for development and CI was raised from 22 to 24, the same as the pilot application on Vercel. CI reads the version from `.nvmrc`, `package.json` states `engines`, and `@types/node` follows version 24.
- Dependabot no longer proposes a new major version of `@types/node`, because its version must follow the Node.js in use.
- TypeScript was raised from 5.9 to 6.0. The code did not have to change; the type check, the lint, the tests, and the build pass.
- commitlint was raised to 21.2.4 and lefthook to 2.2.2.
- Dependabot separates minor and patch updates into libraries for development and libraries for production, so that an update of the development tools does not have to wait for production libraries that still need proof of their behavior.

### Security

- Known holes in the development tools are closed: vitest 4.1.12, `vite` 8.3.6 (now listed directly), and safe versions of `postcss`, `js-yaml`, `brace-expansion`, `minimatch`, and `zod` through `pnpm.overrides`. `pnpm audit` is now clean for all libraries. The production libraries do not change, and the CSS of the build is the same byte for byte.

## [0.2.0] - 2026-11-08

First release from the branch `dev`. It contains the base for the work (the structure of the modules, tests, documents, and automatic checks) and security updates of the libraries. There are no new features, no database migrations, no changes to the firmware, and no changes to the device contract.

### Added

- A test for the running average of the 5-minute summary with three samples, and a test for the height limit of a rectangular tank whose recorded capacity is larger than its dimensions.
- The CI job `Release source branch`: a pull request to `main` that does not come from the branch `dev` of this repository fails. This includes the security updates of Dependabot, which are always opened against the default branch. CONTRIBUTING explains how to make such an update again through `dev`.
- Integration tests with MySQL for the request limit (the limit, the hashed key of a bucket, the time window) and for the automatic creation of devices (creating, a repeated message, undoing the transaction after a failure).
- A basic UI kit in `src/components/ui/`: `Card` (24 cards), `StatusPill` (5 status badges), `FormErrorMessage` and `ActionMessage` (10 message boxes), and the classes for main and secondary buttons (8 buttons). The HTML it produces is exactly the same; the look does not change.
- The document `docs/cara-kerja-ftm.md`: how FTM works, the parts of the application, the automatic safety checks, and the way to a release, in everyday words for readers who do not write code.
- The way of working on GitHub with the branch `dev`: CI runs for `dev` and `main`, a template for pull requests, forms for issues (bug, feature, technical task), and CODEOWNERS (#18).
- The services for local development in `deploy/local/compose.yaml` (MySQL 8.4.8, and Mailpit, which catches the emails) (#19).
- The index of the documentation `docs/README.md`, the architecture decision records ADR 0001–0010, and a document about the architecture that matches the code of October 2026 (#20).
- `CODE_OF_CONDUCT.md`, `SUPPORT.md`, `CHANGELOG.md`, and `AGENTS.md` (#21).
- ADR 0011: the structure of the modules (`monitoring`, `devices`, `auth`, `helpdesk`, `admin`), the shape of the folders in each module, and the layer rules.
- The catalog of settings `src/lib/config/server-env.ts` and `public-env.ts`: all 53 environment variables that the application reads are listed in one place with a short explanation. Other code reads them through this catalog; ESLint refuses `process.env` outside the catalog and the tests. The values and the way they are read do not change.
- The ESLint rule `no-restricted-imports` for `src/app`: importing a database repository, the database connection, or `mysql2` is refused by the lint and in CI (ADR 0011).
- Prettier to format the code (`pnpm format`, `pnpm format:check`) and `.nvmrc` for Node.js 22 (#22).
- commitlint for the format of commit messages and the titles of pull requests, and the git hooks of lefthook (format and lint before a commit, commitlint, type check and tests before a push). Dependabot runs every week for npm and every month for GitHub Actions against the branch `dev`, and CI has a report of `pnpm audit --prod` (#24).
- Characterization tests, which lock the present behavior before the code is tidied up. They cover the contract `/api/ingest` v1, the activation with the first message, the normalization of a message, the status limits in three places, volume, consumption, the 5-minute buckets, the firmware package v1, and the hashes of sessions, one-time codes, and CSRF. The configuration of Vitest now knows the alias `@/` and separates the integration tests (#26).
- Integration tests with a real MySQL (`pnpm test:integration`) for the transaction that stores a reading, the way from a request to the activation with the first message (including two messages at the same moment), and what a reset of the readings covers; CI runs them with MySQL 8.4.8.

### Changed

- The deployment guide now explains what happens to a browser tab that is still open during a new deployment.
- The dates of the last check at the top of the documents and in the index `docs/README.md` are now the same: all reference documents were read again and compared with the code on 31 October 2026.
- README, CONTRIBUTING, and the guide for local checks explain how to install pnpm if Windows refuses `corepack enable`, and CONTRIBUTING explains why the git hooks can be missing in a second clone.
- The user manual (HTML and PDF) is now version 1.3: the labels `Unduh CSV`, `Kartu`, `Peta`, `Manajemen Tangki`, and `Operator operasional` match the screens, and the example places were replaced with invented ones.
- The command `pnpm <script> -- --option` in the documents was replaced with `pnpm <script> --option`, because the scripts refuse the old form with pnpm 9. The examples of the smoke test in `device-ingestion.md` and in the field guide now point to a local address, not to the address of the pilot. The answer code when storing fails is written as `500`, the list of commands of the Telegram bot is complete, the number of routes in ADR 0001 is corrected, and the controls in `pilot-readiness.md` that were removed have a note.
- The documents were compared with the code again. The reasons for files of more than 400 lines are recorded in `docs/architecture.md`, and the diagram in the README contains the admin module. `NEXT_PUBLIC_APP_NAME`, which the code does not read, was removed from `.env.example`, and the list of migrations in `docs/deployment.md` contains the migration for the help desk.
- The whole repository was formatted with Prettier, so that it is written in the same style everywhere; the content of the code does not change (#23).
- The CI job that audits the libraries no longer uses the pnpm cache, because this job does not install the libraries, and its step that stores the cache failed (#29).
- The layer rules of ESLint are stricter. They now refuse a dynamic `import()` and a `require()` of a repository or the database connection from `src/app`, components that import a repository, services that import a subfolder of the repositories of another module, `globalThis.process`, and network access in `domain/`. No code of the application changed, because nothing broke these rules.
- The Telegram message `/status` uses the shared `formatDateTimeOrDash` instead of its own copy. The text of the message does not change.
- Exports that are only used in their own file were closed (88 declarations). 17 re-exports that nothing used and the function `isPackageStatus`, which was never called, were removed. The mark `prettier-ignore` in `accounts/users.ts` was removed, because the result of Prettier 3.9.10 is stable. The behavior does not change.
- The characterization tests for the limits of the remaining generator hours now import the real module instead of reading the source text of the page. The limits on the page `/dashboard/ringkas/tanks/[id]` were moved as they are to `_components/runtime-levels.ts` of that page, and then the test helper `load-source-declarations.ts` was removed. The limits and the look do not change.
- The callers of services in `src/app`, `monitoring/server/ingest-telemetry.ts`, and two integration tests now use the names of the service functions and types as they are. Old aliases such as `approveDeviceRequest as approveDeviceRequestInMysql` were removed, because their names sound like a direct call to MySQL. The comments of six thin services now refer to rule 5 of ADR 0011 and no longer say "for now". The compiled result of each file stays the same once the local names are made equal.
- Codes, names, and coordinates of STOs that looked like real places were replaced with invented examples (`CONTOH-A`, `STO Contoh A`, `pilot-contoh-a-01`, and so on) in the tests, the example registry (`config/pilot-registry.example.json`), `.env.example`, and the reference documents. The coordinates in the example registry are now `0` as a placeholder. The tests still check the same things. The texts on the screens of the application and the usual device code of `pnpm pilot:smoke` have not been changed yet, because that changes the look or the behavior; the user manual (HTML/PDF) has not been changed yet, because its PDF must be made again at the same time.
- The check of the unique Telegram index for `/api/ready` is now in a repository of its own (`auth/server/repositories/mysql-auth-schema-repository.ts`) and no longer loads the account repository. As a result, the serverless package of `/api/health` is without the library `argon2` again, the same as in production. The SQL text and the answer of `/api/ready` do not change.
- Eight technical reference documents (API contract, receiving device data, data model, domain model, backup, deployment, limitations, system boundaries) were compared with the code and now have the status "current". The main corrections: three endpoints that were not listed, the access rules of the endpoints, the form of the ingest answer and the values of `configStatus`, the formula for the height of the fuel, the status limits, and which ways to clean up data really exist. The structure of the repository in the README now contains the modules `devices` and `admin`.
- Imports inside one module now always use a relative path (18 imports in the monitoring module were changed), and ESLint refuses an alias `@/features/<module>/...` that points to the module itself.
- Functions and constants that were copied between pages, server actions, and components are now in their module. `devices` has the status colors of requests, the recognition of schema errors, page addresses, and confirmation phrases. `auth` has the CSRF check of admin actions, the role labels, and the captcha settings of forms. `admin` has the confirmation phrases for data maintenance. Device requests and the automatic creation of devices share the first limits of a new tank. The content and the values do not change.
- Functions that were copied in the monitoring module are now in one place: the calculation of map tiles (`components/map-tiles.ts`), the helpers for view models (`domain/view-model-helpers.ts`), the calculation of the displayed day (`domain/display-day.ts`), the shape of a tank (`domain/tank-shape.ts`), and `toNumber`/`toBoolean` for the repositories (`src/lib/database/row-values.ts`). The displayed time zone comes from `src/lib/format.ts`. The content of the functions does not change.
- Small helpers that were copied in several files are now in one place in `src/lib/`: `clamp`/`clampPercent`, `formatRuntimeHour`, `formatDateTimeOrDash`, `escapeHtml`, the SMTP settings, `getRequestIp`, `getClientKey`, `getStringPayloadValue`, and `getRequiredFormValue`. The content of the functions does not change.
- The test data and the examples in the reference documents no longer use names of real places and real email domains; they were replaced with "Area Contoh", "STO Contoh ...", and `contoh.example` ("contoh" means "example"). Technical aliases such as `tank-tph-main` stay, because the example data of the application uses them.
- The SQL that four services still ran themselves (request limit, Telegram notifications for admins, automatic creation of devices, the check of `/api/ready`) was moved to repositories. The exceptions to the layer rules in `eslint.config.mjs` were removed. The SQL text and the order of the steps do not change.
- The error pages of the dashboard and of the tank details (`error.tsx`), which were the same except for their text, now use one component, `src/components/dashboard/dashboard-route-error.tsx`, just like `dashboard-route-loading.tsx`. The text and the HTML do not change.
- The heading of a page section (label, title, explanation), which was written again in three places (detailed dashboard, map of the dashboard, tank details), now uses one component of the UI kit, `SectionHeader`. The HTML it produces does not change.
- The front page `src/app/page.tsx` (about 860 lines) was split by section into `src/app/_components/` (header, hero, features, how it works, invitation to sign in, footer). The content of each section and its example data do not change; `page.tsx` only checks the session and puts these sections together.
- The 3D picture of a tank (`tank-rectangular-scene-3d.tsx`, about 870 lines) was split into `monitoring/components/tank-3d/` (rectangular tank, horizontal cylinder, a spare picture without WebGL, helpers for three.js). The text of the declarations does not change; the old file is now a client entry with the same exports.
- `auth/server/auth-service.ts` (about 860 lines) was split by flow into `auth/server/auth-flows/` (sign-in, registration, password, email verification, session, Telegram). The text of the declarations does not change; the old file is now an entry with the same list of exports.
- The test data for phone numbers uses a number that is clearly invented (`0811-0000-0001`).
- The admin page with the tank details `/dashboard/tanks/[id]` (about 1,500 lines) was split into `tanks/[tankId]/_components/` (detail data, table with the limits of the remaining hours, picture of the tank, panels, table of readings, formats). The text of the components does not change; the look is the same.
- The admin page for user management (about 1,200 lines) was split: the filter, the badges, the action buttons, the list of access requests, and the reading of the filter from the URL moved to `admin/users/_components/`. The page now has about 530 lines. The text of the components does not change; the look is the same.
- The account repository (`mysql-auth-repository.ts`, about 1,700 lines) was split by task into `auth/server/repositories/accounts/` (users, sessions, user administration, access requests, tokens, Telegram, audit). The text of the declarations and the SQL do not change; the old file is now an entry with the same list of exports.
- The new module `admin` (`src/features/admin/`) holds the service and the repository for data maintenance, with their tests. The content of the files does not change except for the import addresses. All modules now use the shape of the folders of ADR 0011.
- The new module `devices` (`src/features/devices/`) holds device requests, the creation of a device from its first message, device keys, firmware packages, the package email, notifications for admins, the repository for requests, and their tests. The content of the files does not change except for the import addresses. Receiving data now activates a device through the service of `devices`. Imports between modules use the alias `@/features/...`.
- The module `monitoring` uses the shape of the folders of ADR 0011: formulas and view models in `domain/`, services in `server/`, SQL queries in `server/repositories/`. The shared database connection moved to `src/lib/database/mysql-connection.ts`. The content of the files does not change except for the import addresses. ESLint now refuses services and `domain/` if they use the database connection directly.
- The repository for device requests was split into `server/repositories/device-requests/` by request, review, package, and activation. The old import entry and all public functions and types stay; the SQL, the transactions, the row locks, and the firmware do not change.
- The status colors (badges and marker dots) come from one map, `src/components/ui/status-tone.ts`, in 16 files. The CSS classes of the build are identical; the look does not change.
- The formats for numbers and for dates with times in Jakarta are together in `src/lib/format.ts` (`formatNumber`, `formatDateTimeJakarta`) and are used by 15 files: pages, dashboard components, the email with the firmware package, and Telegram messages. The displayed text does not change.
- The route handlers answer with JSON through the helpers in `src/lib/http/json-response.ts` (`jsonOk`, `jsonError`, `jsonTooManyRequests`, `jsonCaughtError`) in 21 routes. The status, the content of the JSON, and the headers do not change. ADR 0011 was corrected, because it had called these helpers cancelled before.
- The module `auth` uses the shape of the folders of ADR 0011: validation and the rules for target addresses in `domain/`, services in `server/`, SQL queries in `server/repositories/`, types in `types/auth.ts`. The content of the files does not change except for the import addresses. ESLint now refuses I/O in `domain/` and an import of `server/repositories/` from `src/app`.
- The module `helpdesk` uses the shape of the folders of ADR 0011: services, notifications, and the Telegram relay in `server/`, SQL queries in `server/repositories/mysql-helpdesk-repository.ts`, types in `types/helpdesk.ts`. The content of the files does not change except for the import addresses. ESLint now refuses services that use the repositories or the database connection of another module.
- ADR 0011 got a part **Updates** (Pembaruan): the layer rule for `src/app` is reached and checked automatically, the mark `server-only` and the catalog of settings were made, and the helpers for HTTP answers were cancelled, with the reason.
- The five example places of the storage in memory use invented names, display codes, and areas without coordinates; the IDs, the links between devices and tanks, and the operational numbers stay the same.
- The five callers of the flow for device requests now use the services of the module for requests, reviews, and package downloads. The functions of the repository, the transactions, the access checks, the emails, and the look stay the same; the integration test for the installation also goes through the services.
- The audit page, the user management, and the profile actions get their data through the services in `src/features/auth/server/` (ADR 0011), not directly from the MySQL repository.
- The routes of the web help desk, `/api/helpdesk/session` and `/api/helpdesk/messages`, use the services in `src/features/helpdesk/server/`; the content of the answers, the request limits, and the notifications stay the same.
- The actions for data maintenance on the dashboard and on the page for device requests (resetting readings, cleaning up test data) use the service `src/features/admin/server/maintenance-service.ts`; the confirmation, what is deleted, and the messages stay the same. `src/app` no longer imports any repository.
- The guide for local checks was adapted to Node.js 22, pnpm 9.15.3, the sign-in rules, the readiness of the services, the simulator, and the MySQL tests; the status of the security audit is limited to the branch that was checked and has a date (#35).
- The MySQL example data uses invented codes and names of places with empty coordinates; the identity of the devices, the links between the data, and the operational numbers stay the same.
- `.env.example` lists all variables that the code reads; the example address of the smoke test points to `localhost` (#19).
- README, CONTRIBUTING, and SECURITY were rewritten: a status with dates, how to run FTM locally, the way from the branch `dev` to `main`, the format of commits, and how to report a security hole in private.
- The documents of July were marked as history or as "to be checked again", without deleting their content (#20).

### Removed

- Code that was proven to be unused was removed (about 300 lines): the sign-out button `LogoutButton` (the active sign-out button is in the user menu), two admin forms that are no longer shown since the page for device reviews was simplified (July 2026), and 9 functions and 3 types that nothing used. The look and the behavior do not change.

### Security

- The mark `server-only` (an official package of React) in 38 modules that belong only on the server: repositories, the database connection, services, email, Telegram, sessions, CSRF, device keys, firmware packages, and secret settings. The build fails if browser code imports such a module. The behavior of the application does not change.
- Next.js was raised from 16.2.9 to 16.4.3 to close 5 critical and 6 high security holes (among them running code from afar through the image optimization, and blocking the service (DoS) through server actions). The visible change of behavior: the alias pages `/dashboard/ringkasan` and `/dashboard/locations` now answer with an HTTP redirect 307/308, not with a page 200 that redirects in the browser; the target pages stay the same. At the level of HTTP, a server action that redirects now answers 200 with the header `x-action-redirect` (before: 303), and an unknown action ID answers 409 (before: 404); the result in the browser stays the same. `AGENTS.md` contains the block of rules that comes with Next.js.
- mysql2 was raised from 3.22.5 to 3.23.4 to close a security hole in unpacking packets without a limit; there is no visible change of data or behavior.
- nodemailer was raised from 9.0.3 to 10.1.7 to close 2 high and 9 moderate security holes; the content of all four kinds of email (one-time code for admins, password reset, email verification, firmware package) stays the same. `@types/nodemailer` was removed, because its types are now in the nodemailer package.
- Safe versions are forced through `pnpm.overrides` for packages that come with Next.js: `browserslist` 4.28.9, `baseline-browser-mapping` 2.11.0, and `source-map-js` 1.2.2. `pnpm audit --prod` now finds no security hole.
- The CI job that audits the libraries must now pass: a high or critical security hole in a production library makes a pull request fail.

## [0.1.0] - 2026-08-02

The version that ran in the pilot from 2 August 2026 on (commit `4bda023`). It receives device data (`/api/ingest`) with a key for each device, and keeps the newest snapshot and the 5-minute summary. The dashboard has a map and the filters Regional/Wilayah/Area/STO (region, district, area, telephone exchange building), and the tank details have charts and CSV export. A device request leads to a firmware package and to the activation with the first message. Accounts have email verification, approval by an admin, and one-time codes for admins. The connection to Telegram and the help desk are part of it, too.

[Unreleased]: https://github.com/Zendin110206/solar-tank-monitoring-system/compare/v0.5.2...dev
[0.5.2]: https://github.com/Zendin110206/solar-tank-monitoring-system/compare/v0.5.1...v0.5.2
[0.5.1]: https://github.com/Zendin110206/solar-tank-monitoring-system/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/Zendin110206/solar-tank-monitoring-system/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/Zendin110206/solar-tank-monitoring-system/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/Zendin110206/solar-tank-monitoring-system/compare/v0.2.1...v0.3.0
[0.2.1]: https://github.com/Zendin110206/solar-tank-monitoring-system/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/Zendin110206/solar-tank-monitoring-system/compare/4bda023...v0.2.0
[0.1.0]: https://github.com/Zendin110206/solar-tank-monitoring-system/tree/4bda023

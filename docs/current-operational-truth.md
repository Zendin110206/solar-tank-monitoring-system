# Operational status

**English** | [Bahasa Indonesia](id/current-operational-truth.md)

> **State on 22 December 2026.** This page answers one question: what is really running today? Every fact has a date. The facts about the server and the devices in the field were confirmed by the maintainer of FTM, because nobody can check them from this repository. The page is updated when the size of the pilot, the server, or the release changes.

## Today

| Topic                        | State                                                                                                                                                                                                                                                                                                                                                                                                       | Date of the fact                       |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| Stage                        | A pilot with real sites and real devices. It is not hardened for full production: there is no service guarantee (SLA) and no 24-hour support                                                                                                                                                                                                                                                                | 22 December 2026                       |
| Size                         | 9 registered sites and 8 active devices                                                                                                                                                                                                                                                                                                                                                                     | Snapshot of 11 October 2026, only read |
| Server                       | The database and the backend of the pilot run on a self-managed server on site. The managed cloud database was retired. The web application runs on Vercel                                                                                                                                                                                                                                                  | Since 19 December 2026                 |
| Devices in the field         | They run firmware v1 and send about every 20 seconds. Connecting them to the new server is not finished yet. The move to firmware v2 waits for more tests on real hardware                                                                                                                                                                                                                                  | 22 December 2026                       |
| Latest release               | 0.4.0, on the branch `main`, which only receives approved releases                                                                                                                                                                                                                                                                                                                                          | 10 November 2026                       |
| Not released yet             | The split into a web application and a backend API, and firmware v2 with remote settings and remote updates. All of this is on the branch `dev`                                                                                                                                                                                                                                                             | 22 December 2026                       |
| Firmware v2 on real hardware | The first real ESP8266 with firmware v2 connected to a **test** server. Its readings were accepted, it took over new settings that were sent over the internet, and it installed one signed program update in the same way. That update took more than three hours, because the connection was silent for long periods. Not proven yet: memory use, updates over a weak connection, and long-term stability | 22 December 2026                       |
| Changes to the repository    | They arrive through pull requests into `dev`                                                                                                                                                                                                                                                                                                                                                                | Since 25 October 2026                  |
| Backups                      | The server has a daily schedule for backups. A backup of the pilot was restored into a separate test database on 7 and 19 December 2026. Restoring is not tested regularly yet                                                                                                                                                                                                                              | Since 19 December 2026                 |
| Alarms                       | None. Nobody is warned automatically about a critical tank or an offline device                                                                                                                                                                                                                                                                                                                             | Code on 22 December 2026               |
| Access for each site         | None. Every active account sees all sites                                                                                                                                                                                                                                                                                                                                                                   | Code on 22 December 2026               |
| Known vulnerabilities        | `pnpm audit` finds none in the dependencies on `dev`. This check only knows problems that are already on its public list. The pilot only gets a security update when a new version is installed there                                                                                                                                                                                                       | `pnpm audit` on 22 December 2026       |

The reasons behind the direction of the project are in the [decision records](decisions/README.md) (in Indonesian). The [README](../README.md#why-ftm-exists) says where the pilot runs and why FTM exists.

## What FTM can do

All of this is in release 0.4.0, except for the last group.

**Accounts**

- Sign in, request access, confirm an email address, and set a new password after forgetting the old one.
- Sessions in a cookie that scripts in the browser cannot read (`httpOnly`), and the two roles `admin` and `user`.
- A one-time code by email when an admin signs in. Only `AUTH_REQUIRE_ADMIN_OTP="false"` switches it off.
- Cloudflare Turnstile, a check against robots, in the public forms if its settings are filled in.
- Admins approve or reject requests for access, change a role, switch an account on or off, end its sessions, and send a link for a new password.
- An audit log (a list of security events) for the accounts and for what admins do with them.
- A security page for every account: change the password, see the sessions, end the other sessions, and link Telegram.

**New devices**

- A user requests a device, and an admin reviews the request on the website.
- FTM creates the site code, the device name, and the device key by itself.
- FTM calculates the capacity from the size of the tank, and the consumption per hour from the load of the site, the capacity of the diesel engine, and cos phi. Nobody types them in.
- The low limit, the critical limit, and the sending interval are standard values, and not a free choice of the user.
- After the approval FTM makes the firmware package as a ZIP file. It is stored encrypted, and the download link is limited.
- A new device only becomes active after its first message with the right key.

**Readings**

- `POST /api/ingest` accepts the messages of the devices and stores the readings. With MySQL there is a limit on the number of requests.
- With MySQL, one message updates one live snapshot for each device and one summary for each 5 minutes, in one transaction.
- The overview, the detailed pages, and the API choose the newest reading by the same rule, also next to older readings that were stored before the 5-minute summaries existed.

**Dashboard**

- A short dashboard, a detailed dashboard, a map, and pages with charts for each tank.
- Sites in four levels: Regional, Wilayah, Area, and STO. The dashboard can search and filter by each of them.
- A CSV file with the readings of a tank for 1 day, 7 days, or 30 days, the same period as the chart.
- Admins can reset the readings of one STO or of all STOs without deleting sites, tanks, or devices.
- Admins can delete the data of an STO, a device, or a test without deleting accounts, firmware templates, or hardware profiles.

**Operation**

- The backup command `pnpm db:backup:mysql`, and `scripts/run-mysql-backup-task.ps1` for the Windows Task Scheduler.
- `/api/health` shows that the backend runs, and `/api/ready` shows that it is ready to work.
- Automatic tests. GitHub runs `pnpm check` for every pull request into `dev` or `main`.
- A help window whose questions admins can answer through Telegram.

**Only on the branch `dev`**

- The website and the backend API as two separate programs.
- Firmware v2, which checks the certificate of the server and sends less often.
- Remote settings and signed remote updates for one device.

## What is not finished

- a final approval for production, and long-term operating procedures;
- a restore of the database that is tested regularly;
- a service that watches the server and keeps its logs;
- alarms for a critical tank or an offline device;
- approving or rejecting a device request through Telegram. Today admins decide on the website; Telegram is only for linking an account, notifications, and the help window;
- a connection to other systems through RTU, Modbus, or OPNIMUS. This is a later step, after the first installations are stable;
- a check of the server certificate on the installed devices. Firmware v1 does not do it; firmware v2 does, but is not released;
- compiling and uploading the firmware with one click, for people in the field;
- more detailed roles than `admin` and `user`, and access limited to certain sites;
- pages to manage the hardware profiles and the firmware templates;
- a documented calibration of the real tanks and devices.

[Limits and safety](safety-and-limitations.md) describes what these gaps mean for people who use FTM.

## How things run today

- **A new device:** the user requests it, an admin approves it on the website, FTM makes the key and the package, the user uploads the firmware, and the first message with the right key switches the device on. [Connect a device](connect-a-device.md) shows every step.
- **A reading:** the backend checks the device and its key, tidies up the message, compares its tank settings with the registry, and stores it in memory or in MySQL. The dashboard reads the registry and the readings. If the settings in a message are very different, the registry stays the source of truth. [How readings arrive](device-ingestion.md) shows every step.

## Rules for running FTM

For development, the storage `memory` is fine. Its data is gone when the backend starts again.

For the pilot and every other real operation:

- use `SOLAR_TANK_STORAGE_DRIVER=mysql`;
- switch off the common key for all devices: `SOLAR_TANK_ALLOW_GLOBAL_DEVICE_KEY_FALLBACK="false"`;
- prepare the email server (SMTP), the secret for the accounts, the key that encrypts the packages, the folder for the backups, and the first admin;
- check `/api/ready` before you call the system ready;
- run `pnpm db:backup:mysql` before a big migration, a big cleanup, or a new version;
- run all migrations of the new version before its code starts, for example `pnpm db:migrate:reading-rollup` before the first version that stores 5-minute summaries. This is also true for a new, empty environment;
- restore a backup into a local or separate test database before you call the backup procedure finished.

A server that works is not a proof that all operating procedures are finished. [Put FTM online](deployment.md) has the complete steps and the checklist.

## Rules for data

Example data, data of the pilot, and other real data stay apart.

- `config/pilot-registry.example.json` is only a safe template.
- `config/pilot-registry.local.json` is private if it exists, and must never be committed.
- The example data in MySQL proves nothing about the field.
- Old screenshots and chats are not a source for operational data until someone has checked them.
- A number in the README or on the home page of the website has to name the date of its snapshot. A target must never look like something that has already been reached.

## How the pilot got here

| Date               | What happened                                                                                                                                               |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 13–14 July 2026    | The first checked snapshot (below). Real devices already sent their data to FTM on Vercel, with a managed MySQL database at Aiven                           |
| 11 October 2026    | The database had 9 registered sites and 8 active devices                                                                                                    |
| 25 October 2026    | Changes started to arrive through pull requests into `dev`                                                                                                  |
| 8 November 2026    | Releases 0.2.0 and 0.2.1 (commit `2ac4593`), on Node.js 24. On that day `pnpm audit` found no known vulnerabilities on `main`, and there were 0 open alerts |
| 9–10 November 2026 | Releases 0.3.0 and 0.4.0. What changed is in the [CHANGELOG](../CHANGELOG.md) (in Indonesian)                                                               |
| 19 December 2026   | The database and the backend moved to a self-managed server on site                                                                                         |
| 22 December 2026   | The first real ESP8266 with firmware v2 connected to a test server, took over new settings from there, and installed one program update                     |

### The snapshot of 13–14 July 2026

| What was checked                     | Result                                                                            |
| ------------------------------------ | --------------------------------------------------------------------------------- |
| Home page and health check           | HTTP 200                                                                          |
| Readiness check without admin access | HTTP 401, as intended                                                             |
| Storage                              | The managed MySQL database was in use                                             |
| Registry                             | 3 sites, 3 tanks, 3 devices                                                       |
| History on 13 July                   | 9,272 readings                                                                    |
| Devices                              | 2 sent new data, 1 was late                                                       |
| Live snapshot and 5-minute summaries | Ready for use                                                                     |
| Regional, Wilayah, Area, and STO     | The migration was done, and the check `mysql-location-taxonomy` passed on 14 July |

These numbers show one moment. They do not promise that all devices are always online. The first target of 5 STOs and the direction of up to 29 STOs were a plan in steps, and not a number that had been reached.

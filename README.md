# FTM — Fuel Tank Management

**English** | [Bahasa Indonesia](README.id.md)

<div align="center">

<img src="apps/web/public/logo/android-icon-192x192.png" alt="FTM logo" width="112" />

**See how much diesel is left in a generator's tank, without going there.**

[![CI](https://github.com/Zendin110206/solar-tank-monitoring-system/actions/workflows/ci.yml/badge.svg?branch=dev)](https://github.com/Zendin110206/solar-tank-monitoring-system/actions/workflows/ci.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-2563eb)](https://www.typescriptlang.org/)
[![License](https://img.shields.io/badge/license-MIT-16a34a)](LICENSE)

[Run it locally](#run-it-locally) · [Try it without a device](#try-it-without-a-device) · [Connect an ESP8266](#connect-an-esp8266) · [Documentation](#documentation) · [Contributing](CONTRIBUTING.md)

</div>

> **"Solar" means diesel fuel here.** In Indonesian, _solar_ is the everyday word for diesel. The repository is called `solar-tank-monitoring-system`, but it has nothing to do with solar energy.

## What FTM is

FTM shows how much diesel is left in the tanks of backup generators. It is made for telephone exchange buildings, called STO in Indonesia (_Sentral Telepon Otomat_). When the power fails, a generator keeps such a building running. With FTM, the power team sees the fuel of every building on a website, instead of going there only to measure a tank.

How it works:

1. An ultrasonic sensor on top of the tank measures the distance down to the fuel.
2. An ESP8266, a small microcontroller with Wi-Fi, turns that distance into height, liters, and percent. It sends the numbers to the server over the internet.
3. The server checks the secret key of the device, compares the tank settings with its own records, and saves the reading in a database.
4. People sign in to the website. They see all sites in a list and on a map, the details of each tank, charts, an estimate of how many hours the generator can still run, and which devices are online.

The website itself is in Indonesian. When this page mentions a button or a label, it shows the real text in **bold** with the meaning behind it, for example **Kritis** (critical).

## Why FTM exists

A generator only helps when it has fuel, so the power team has to know how much is left. Before FTM, someone had to go to the tank, measure it, and report the number separately. Some of these buildings are far away and have no permanent staff, so a person travelled there only to check the tank.

The number was often an estimate, it arrived late, and there was no history to look back on. FTM started from this problem. A small, low-cost device measures the tank, and the website shows the latest number and keeps the history. FTM is also meant to work without a paid monthly monitoring service.

**FTM is in a real field pilot.** The pilot started in July 2026 in telephone exchange buildings around Pasuruan, East Java, Indonesia, together with the field team of PT Telkom Infrastruktur Indonesia (Infranexia), a company of the Telkom Indonesia group. The goal now is to finish the tests of the new device program on real hardware, and then to bring FTM to more sites step by step. This paragraph says where FTM is being tried; it does not mean that the company officially endorses it. [Where the project stands](#where-the-project-stands) shows the current state.

## What it can and cannot do

FTM can:

- receive readings from devices, each with its own secret key;
- show the latest reading of every tank, and mark a tank as **Kritis** (critical) or **Waspada** (needs attention);
- keep a history in steps of 5 minutes, and export 1, 7, or 30 days of it as a CSV file (a table that opens in Excel);
- estimate how many hours the generator can still run;
- prepare the program for a new device after an admin has approved it;
- manage accounts with two roles, `user` and `admin`;
- send notifications to admins and pass on help messages through Telegram, if you connect a Telegram bot.

FTM does **not**:

- replace safety procedures or a check on site. Liters are calculated from a distance, so compare them with a real measurement;
- warn you by itself when a tank is almost empty or a device stops sending. There is no alarm yet;
- make backups by itself. There is a backup script, but you have to run or schedule it;
- limit who sees which site. Every active account sees all sites;
- come with a service guarantee (SLA) or 24-hour support.

### Where the project stands

State on 22 December 2026:

| Topic                | State                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Stage                | A pilot with real devices in the field: 9 registered sites and 8 active devices, counted on 11 October 2026. It is not ready for full production use; the list above shows the main gaps.                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Server               | Since 19 December 2026 the database and the backend of the pilot run on a self-managed server on site. The web application runs on Vercel. The managed cloud database was retired.                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Devices in the field | They run firmware v1, which sends a reading about every 20 seconds and cannot be updated over the internet. Connecting them to the new server is not finished yet. Moving them to firmware v2 waits for more tests on real hardware.                                                                                                                                                                                                                                                                                                                                                                               |
| Latest release       | 0.5.2 of 24 December 2026, on the branch `main`. Only approved releases go there. Since 0.5.0 the web application and the backend API are two programs. The [CHANGELOG](CHANGELOG.md) shows what changed.                                                                                                                                                                                                                                                                                                                                                                                                          |
| Firmware v2          | Part of release 0.5.0, with remote settings and remote updates, but not on the devices in the field yet. On 22 December 2026 the first real ESP8266 with firmware v2 connected to a test server. Its readings were accepted, it took over new settings that were sent over the internet, and it installed one signed program update in the same way. That update took more than three hours, because the connection was silent for long periods. Not yet proven on real hardware: program version 2.3.0 with the repairs of 23 December 2026, memory use, updates over a weak connection, and long-term stability. |

[Operational status](docs/current-operational-truth.md) has more details, with the date of every fact. The reasons behind the big choices are in the [decision records](docs/decisions/README.md).

## What you need

To run FTM on your own computer:

- [Git](https://git-scm.com/);
- [Node.js](https://nodejs.org/) 24, the version recorded in `.nvmrc` and used by the automatic checks;
- [pnpm](https://pnpm.io/) 9.15.3, the tool that installs the JavaScript packages (step 1 shows how to get it);
- [Docker Desktop](https://www.docker.com/products/docker-desktop/), or Docker Engine with Compose on Linux. It runs the database and a mail catcher.

You do **not** need a device, a sensor, a mail server, a Telegram bot, or a cloud account.

## Run it locally

A local copy **always** uses its own local database and its own mail catcher. Never point your computer at a production database or a production address.

The commands are the same in PowerShell (Windows) and in a terminal on macOS or Linux. They were last tried from start to finish on Windows 11 on 22 December 2026.

### 1. Get the code

```sh
git clone --branch dev https://github.com/Zendin110206/solar-tank-monitoring-system.git
cd solar-tank-monitoring-system
corepack enable
pnpm install --frozen-lockfile
```

This takes the branch `dev`, where the development happens. The released version is on the branch `main` and starts in the same way.

`corepack enable` gives you the right version of pnpm. On Windows it needs a terminal that was opened as Administrator. If you do not want that, skip this command and install pnpm with `npm install -g pnpm@9.15.3`.

### 2. Start the database and the mail catcher

```sh
docker compose -f deploy/local/compose.yaml up -d --wait
```

This starts MySQL 8.4 and Mailpit on your own computer. Mailpit catches every email that FTM sends, so nothing reaches a real person. The command waits until both are ready. The first time it also downloads them.

### 3. Write two settings files

Make three random texts. FTM uses them as secrets:

```sh
node -e "for (let i = 0; i < 3; i++) console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

Create a file named `.env.local` in the main folder with this content. Replace `RANDOM_TEXT_1`, `RANDOM_TEXT_2`, and `RANDOM_TEXT_3` with your three texts, and `YOUR_PASSWORD` with a password of at least 10 characters:

```dotenv
SOLAR_TANK_STORAGE_DRIVER="mysql"
MYSQL_DATABASE_URL="mysql://ftm_local:ftm-local-pass@127.0.0.1:3307/ftm_local"
MYSQL_SSL_MODE="disabled"

APP_BASE_URL="http://localhost:3000"
FTM_RELAY_SECRET="RANDOM_TEXT_1"
AUTH_SECRET="RANDOM_TEXT_2"
AUTH_COOKIE_SECURE="false"
DEVICE_PACKAGE_ENCRYPTION_KEY="RANDOM_TEXT_3"

SMTP_HOST="127.0.0.1"
SMTP_PORT="1026"
SMTP_USER="local"
SMTP_PASS="local"
SMTP_FROM="FTM <noreply@example.test>"
SMTP_SECURE="false"

AUTH_BOOTSTRAP_ADMIN_EMAIL="admin@example.test"
AUTH_BOOTSTRAP_ADMIN_USERNAME="admin"
AUTH_BOOTSTRAP_ADMIN_PASSWORD="YOUR_PASSWORD"
```

Use a password that you use nowhere else, with only letters, numbers, `-`, and `_`. In this file a `$` sign has a special meaning, and part of the password would disappear.

Create a second file, `apps/web/.env.local`. Its secret must be **the same** as in the first file:

```dotenv
FTM_BACKEND_URL="http://127.0.0.1:3001"
FTM_RELAY_SECRET="RANDOM_TEXT_1"
```

Check that your editor did not add `.txt` to the names. Git ignores both files, so they stay on your computer. All other settings are listed in `.env.example` and `apps/web/.env.example`. You do not need them now.

### 4. Create the tables and your admin account

```sh
pnpm db:setup:mysql
pnpm auth:create-admin
```

The first command creates the tables and four example sites. Lines that say `object sudah ada, statement dilewati` (already there, skipped) are normal. The second command creates the admin account from the last three lines of `.env.local`.

### 5. Start FTM

FTM consists of two programs, so you need two terminals, both in the main folder. Start the backend API in the first one:

```sh
pnpm dev:backend
```

Start the web application in the second one:

```sh
pnpm dev:web
```

### 6. Sign in

1. Open `http://localhost:3000/login`. Use exactly this address. With `127.0.0.1` instead of `localhost` the page opens, but signing in is refused. The first time, a page needs a few seconds before it reacts.
2. Fill in `admin@example.test` and your password, then click **Masuk** (sign in).
3. FTM sends a one-time code by email. Read it in the mail catcher at `http://127.0.0.1:8026`, type it in, and click **Verifikasi kode** (check the code).

You now see the dashboard with four example sites, **STO Contoh A** to **STO Contoh D** (_contoh_ means example). All of them are **Offline**, because no device has sent anything yet. [The next part](#try-it-without-a-device) changes that.

### If something is in the way

<details>
<summary>Show the most common problems and what to do</summary>

| What you see                                              | What to do                                                                                                                                                                                                                                                                                                   |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `running scripts is disabled on this system` (Windows)    | PowerShell blocks the program. Press the Windows key, type `cmd`, and press Enter. Run the same commands in that window. To choose another port there, type `set FTM_BACKEND_PORT=3011`.                                                                                                                     |
| `failed to connect to the docker API`                     | Docker is not running. Start Docker Desktop and wait until it is ready.                                                                                                                                                                                                                                      |
| Port 3001 is already in use                               | Choose another port, for example 3011. Type `$env:FTM_BACKEND_PORT="3011"` (PowerShell) or `export FTM_BACKEND_PORT=3011` (macOS, Linux) before `pnpm dev:backend`, and change `FTM_BACKEND_URL` in `apps/web/.env.local` to `http://127.0.0.1:3011`. The port setting itself is not read from `.env.local`. |
| Port 3307, 1026, or 8026 is already in use                | Before step 2, choose another port in the same way with `FTM_LOCAL_MYSQL_PORT`, `FTM_LOCAL_SMTP_PORT`, or `FTM_LOCAL_MAIL_UI_PORT`. Then use the new port in `MYSQL_DATABASE_URL` or `SMTP_PORT`, or in the address of the mail catcher.                                                                     |
| Port 3000 is already in use                               | Stop the other program. The web application always uses port 3000.                                                                                                                                                                                                                                           |
| `Backend belum tersedia` (the backend is not available)   | Check that `pnpm dev:backend` is running, that `FTM_BACKEND_URL` has the right port, and that `FTM_RELAY_SECRET` has at least 32 characters.                                                                                                                                                                 |
| `Akses backend tidak tersedia` (no access to the backend) | In the browser at port 3001 this is normal: the backend has no pages. `http://127.0.0.1:3001/api/health` shows that it is alive. When you sign in, it means that you did not use `http://localhost:3000`, or that `FTM_RELAY_SECRET` is not the same in both files.                                          |

</details>

### Stop it, or start again from zero

Press `Ctrl+C` in both terminals. The database keeps running in the background:

```sh
# Stop the database and the mail catcher, and keep the data
docker compose -f deploy/local/compose.yaml stop

# Delete the local database with everything in it
docker compose -f deploy/local/compose.yaml down -v
```

Without Docker you can set `SOLAR_TANK_STORAGE_DRIVER="memory"`. FTM then keeps readings in its memory and forgets them when it stops. Only the public pages and receiving data work this way. Signing in and the whole dashboard need MySQL.

## Try it without a device

The repository contains a simulator, a small program that sends readings the way a device does. Leave FTM running and open a third terminal in the main folder:

```sh
pnpm simulate:device --once
```

The simulator now plays the device `demo-tph-01` and sends one reading. `HTTP 201` in its answer means that the reading was saved. The dashboard loads new data by itself every minute; reload the page if you do not want to wait. **STO Contoh A** is now **Online** and shows `84%` and `4.200 dari 5.000 L`. Indonesian writes a dot in large numbers, so this is 4,200 of 5,000 liters. After 10 minutes without a new reading, the site is **Terlambat** (late), and after 20 minutes **Offline**.

Other things to try:

- Leave out `--once`. The simulator then sends a reading every 5 seconds, each one a little lower (1.5% of the tank). Stop it with `Ctrl+C`.
- Add `--device demo-nja-01 --critical`. This sends an almost empty tank (9%) for **STO Contoh B**. The page **Analisis Teknis** (technical analysis) marks it as **Kritis** (critical).
- Read about [all options of the simulator](docs/device-ingestion.md#try-it-with-the-simulator), or run `pnpm simulate:device --help`.

The simulator sends to the **backend** at `http://127.0.0.1:3001`. If your backend uses another port, add `--base-url` with its address. The web application does not accept readings and answers `HTTP 404`.

## Connect an ESP8266

For a real device you need a NodeMCU with an ESP8266, an HC-SR04 ultrasonic sensor, the Arduino IDE, and a backend that the device can reach at an address that starts with `https://`. The local setup above is not enough, because its backend listens only to your own computer.

In short: someone requests the device on the website, an admin approves it, and FTM sends a link to a ZIP file with the program for exactly that device. You fill in the Wi-Fi network and upload the program over USB. The first reading with the right key switches the device on.

[Connect a device](docs/connect-a-device.md) explains every step, the difference between firmware v1 and v2, and the one number that you must measure yourself.

> **Working near fuel is dangerous.** Read the safety part of that page before you install anything on a real tank.

## How it fits together

FTM is written with Next.js (a framework for websites and their APIs) and TypeScript, and stores its data in MySQL. There is one code base, divided into modules with clear tasks (a _modular monolith_). It runs as two programs:

- **Backend API**, in the main folder. It holds all the logic: the database, email, Telegram, the firmware packages, and `/api/ingest`, the address that devices send to. By default it only listens at `127.0.0.1:3001`.
- **Web application**, in `apps/web`. It holds the pages, the images, and a relay that passes requests from the browser on to the backend, together with a secret key. It contains no database driver, no password handling, and no email sender. `pnpm build:web` checks this automatically.

```mermaid
flowchart LR
  subgraph Field
    DEV[ESP8266 device + ultrasonic sensor]
  end
  subgraph Web[Web application - apps/web]
    UI[Dashboard pages]
    RELAY[Relay /api]
  end
  subgraph App[Backend API - Next.js]
    ING[/POST /api/ingest/]
    MON[Monitoring module<br/>volume, status, history]
    DEVMOD[Devices module<br/>requests and firmware packages]
    AUTH[Accounts module<br/>sign-in, roles, one-time codes]
    HD[Helpdesk module]
    ADM[Admin module<br/>data maintenance]
  end
  DB[(MySQL)]
  MAIL[Email SMTP]
  TG[Telegram]
  USER[Users and admins]

  DEV -->|HTTPS, one key per device| ING
  ING --> MON
  MON --> DB
  UI --> RELAY
  RELAY -->|HTTPS, relay key| MON
  RELAY --> DEVMOD
  RELAY --> AUTH
  RELAY --> ADM
  RELAY --> HD
  ADM --> DB
  DEVMOD --> DB
  DEVMOD --> MAIL
  AUTH --> DB
  AUTH --> MAIL
  AUTH --> TG
  HD --> TG
  USER --> UI
```

Three things are good to know:

- **The format that devices use is frozen.** A device sends its data to `/api/ingest`, with its name and its secret key in the request headers. This is called **device contract v1**. The installed devices cannot be updated over the internet, so the format, the address, and the answers of the server must not change.
- **Every reading is stored in two ways**, in one transaction (a group of changes that succeed or fail together): as the latest snapshot, with one row per device, and in the 5-minute summary, with the average, the minimum, the maximum, and the number of readings per device.
- **An account has to be approved.** A person registers, confirms the email address, waits for an admin to approve, and signs in. Admins also need a one-time code, sent by email. Passwords are stored as an Argon2id hash, a scrambled form that cannot be turned back into the password.

The same story without programming terms is in [how FTM works](docs/how-ftm-works.md), and the technical details are in [architecture](docs/architecture.md). To run the web application on Vercel and the backend on your own PC, follow [this guide](docs/deploy-pc-vercel.md) and set the Root Directory of the Vercel project to `apps/web`.

## Useful commands

| Command                               | What it does                                                                  |
| ------------------------------------- | ----------------------------------------------------------------------------- |
| `pnpm dev:backend` and `pnpm dev:web` | Start the two programs while you work on them                                 |
| `pnpm simulate:device`                | Sends example readings                                                        |
| `pnpm test`                           | Runs the automatic tests                                                      |
| `pnpm check`                          | Runs all checks: format, documents, types, code rules, tests, and both builds |

The tests check the logic. They do not check the calibration of a sensor or the safety of an installation.

[Commands and folders](docs/commands.md) lists all commands and explains what is in which folder.

## Documentation

Every document is complete in English and in Indonesian. The first line under a title opens the other language.

The [index of all documents](docs/README.md) shows when each one was last checked, and explains the Indonesian words you will meet.

**Start here**

- [How FTM works](docs/how-ftm-works.md), without programming terms
- [Check FTM on your own computer](docs/reviewer-quickstart.md): pages, access, simulator, and tests
- [Commands and folders](docs/commands.md)
- [Limits and safety](docs/safety-and-limitations.md)
- [Operational status](docs/current-operational-truth.md): what really runs in the pilot today

**Devices**

- [Connect a device](docs/connect-a-device.md), step by step
- [Firmware v2](docs/firmware-v2.md), the newer program for the device, with five pages of details

**How FTM is built**

- [Architecture](docs/architecture.md), and [what belongs in FTM and what does not](docs/system-boundaries.md)
- [API contract](docs/api-contract.md), and [how readings arrive](docs/device-ingestion.md)
- [Data model](docs/data-model.md), and [domain model and calculations](docs/domain-model.md)
- [Decision records](docs/decisions/README.md): why the big choices were made

**For the people who run FTM**

- [Put FTM online](docs/deployment.md)
- [The web application on Vercel, and the backend on your own PC](docs/deploy-pc-vercel.md)
- [Back up the database](docs/database-backup.md)

**For contributors**

- [CONTRIBUTING](CONTRIBUTING.md), and the technical rules in short ([AGENTS.md](AGENTS.md))
- [CHANGELOG](CHANGELOG.md): what changed, release by release
- [SUPPORT](SUPPORT.md), [SECURITY](SECURITY.md), and the [code of conduct](CODE_OF_CONDUCT.md)

The [user manual](docs/panduan-user-manual-ftm.pdf) for the dashboard (PDF) is the only exception. It is in Indonesian, like the dashboard itself.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md). In short: start a branch from `dev`, write commit messages as `type(scope): description`, open a pull request into `dev`, and make sure that the checks pass. The branch `main` only receives approved releases. Everyone who contributed is listed in the Git history and on the _Contributors_ page of GitHub.

## Security

Did you find a possible security hole? Please report it privately with [Report a vulnerability](https://github.com/Zendin110206/solar-tank-monitoring-system/security/advisories/new) on GitHub, not in a public issue. [SECURITY.md](SECURITY.md) explains what to send. For everything else, [SUPPORT.md](SUPPORT.md) shows which form to use.

## License

The source code has the [MIT license](LICENSE). The license does not cover names, logos, credentials, operational data, and information that belongs to others. This includes the company logos in `apps/web/public/brand/`. Replace them, and the contact details in the application, before you publish your own version.

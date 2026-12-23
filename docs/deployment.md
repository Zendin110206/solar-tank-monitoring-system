# Put FTM online (deployment)

**English** | [Bahasa Indonesia](id/deployment.md)

> **Compared with the code on the branch `dev` on 22 December 2026.** On that day the database steps were tried on a local MySQL 8.4 server. This page is a general guide. It does not describe how the server of the pilot is set up.

This page explains what FTM needs on a server, how to prepare its database, which settings it has, and how to check it. To run FTM on your own computer, use [Run it locally](../README.md#run-it-locally). To put the web application on Vercel and the backend on your own PC, read this page first and then [the guide for Vercel and a PC](deploy-pc-vercel.md).

## State of the pilot

State on 22 December 2026:

- Since 19 December 2026 the database and the backend of the pilot run on a self-managed server on site. The managed cloud database from before was retired.
- The newest release is 0.5.2 of 24 December 2026. FTM is two programs since release 0.5.0, as this page describes. Going from 0.5.0 or 0.5.1 to 0.5.2 needs no migration and no new setting. Release 0.4.0 was still one program (`pnpm build`, then `pnpm start`).
- The pilot is not hardened for full production. That needs a tested restore of a backup, calibrated devices, monitoring of the server, alarms, access limited per site, and a tested way back to an earlier version.

## What FTM consists of

| Part                         | What it needs                                                                                                                                                                    |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backend API (main folder)    | Node.js 24 and a connection to MySQL. It only listens to its own computer, at `127.0.0.1:3001`. Devices and the web application need an `https://` address that leads to it      |
| Web application (`apps/web`) | Node.js 24, or a service such as Vercel. Started with `pnpm start:web` it only listens at `127.0.0.1:3000`. It reaches the backend over HTTPS, or over HTTP on the same computer |
| MySQL                        | Version 8.4; the automatic tests use 8.4.8. Only the backend connects to it                                                                                                      |
| Mail server (SMTP)           | For one-time codes, email confirmations, password resets, and links to firmware packages                                                                                         |
| Cloudflare Turnstile         | A check that a person, and not a program, fills in the public forms. `/api/ready` demands it in production                                                                       |
| Telegram bot                 | Not required. For notifications to admins and help messages                                                                                                                      |

Both programs only listen to their own computer. Something in front of them has to offer HTTPS to the outside, for example a reverse proxy (a program that receives requests from outside and passes them on) or a tunnel.

When the web application does not run on Vercel, the backend sees every visitor with the same internet address (`127.0.0.1`). The limits per address then count for all visitors together: for example, only 5 registrations per hour in total.

## Prepare the database

Before you run a command, make sure that the host, the port, and the name of the database are the right ones. If the database holds real data, [make a backup](database-backup.md) first.

`pnpm db:setup:mysql` is only for local work, because it also writes example sites. For a real database, apply the migrations one by one:

```sh
pnpm db:migrate:mysql
pnpm db:migrate:auth
pnpm db:migrate:auth-recovery
pnpm db:migrate:device-provisioning
pnpm db:migrate:device-request-fields
pnpm db:migrate:helpdesk
pnpm db:migrate:reading-rollup
pnpm db:migrate:auth-telegram
pnpm db:migrate:site-taxonomy
pnpm db:migrate:firmware-v2
pnpm db:migrate:remote-maintenance
pnpm db:migrate:user-photos
```

These are the migrations 001–012 in the right order. Lines that say `object sudah ada, statement dilewati` (already there, skipped) are normal, also in a new database.

A database of release 0.4.0 already has 001–009. Before you start release 0.5.0 with it, apply the last three: `pnpm db:migrate:firmware-v2`, `pnpm db:migrate:remote-maintenance`, and `pnpm db:migrate:user-photos`.

`pnpm db:migrate:auth-telegram` makes sure that one Telegram chat belongs to only one FTM account. If an older database has one chat linked to several accounts, the link that was confirmed last is kept, and the removal of the others is written to the audit log. `/api/ready` checks this rule.

Then create the first admin. The command reads the settings that start with `AUTH_BOOTSTRAP_ADMIN_`; the password needs at least 10 characters. If the email address or the username already exists, nothing changes:

```sh
pnpm auth:create-admin
```

## Settings

Settings are environment variables. On your own server they can be in the file `.env.local` in the main folder (backend) and in `apps/web/.env.local` (web application). On a hosting service, fill them in on its settings page. Never upload `.env.local`, and never commit it to Git.

All settings, with an explanation and the usual value, are in two places that always match:

- `.env.example` and `apps/web/.env.example`: the names with empty or example values;
- `src/lib/config/server-env.ts` (only on the server) and `src/lib/config/public-env.ts` (`NEXT_PUBLIC_*`, also visible in the browser). The code only reads settings through these files, and ESLint refuses `process.env` anywhere else.

| Group                     | Examples                                                                                                                                           |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Application               | `APP_BASE_URL`, `NEXT_PUBLIC_APP_ENV`, `NEXT_PUBLIC_MONITORING_REFRESH_INTERVAL_MS`                                                                |
| Web application ↔ backend | `FTM_RELAY_SECRET` (the same in both), `FTM_BACKEND_URL` (only in the web application), `FTM_BACKEND_PORT` (only read from the terminal)           |
| Storage and database      | `SOLAR_TANK_STORAGE_DRIVER`, `MYSQL_DATABASE_URL`, `MYSQL_CONNECTION_LIMIT`, `MYSQL_SSL_MODE`, `MYSQL_SSL_CA`                                      |
| Devices                   | `DEVICE_INGEST_BASE_URL`, `SOLAR_TANK_ALLOW_GLOBAL_DEVICE_KEY_FALLBACK`, `SOLAR_TANK_AUTO_PROVISION_DEVICES`, `SOLAR_TANK_DEVICE_PROVISIONING_KEY` |
| Firmware packages         | `DEVICE_PACKAGE_ENCRYPTION_KEY`, `DEVICE_PACKAGE_DOWNLOAD_TTL_DAYS`, `DEVICE_PACKAGE_MAX_DOWNLOADS`                                                |
| Remote maintenance        | `FTM_FIRMWARE_SIGNING_PUBLIC_KEY` (only the public key), `FTM_FIRMWARE_IMAGE_DIR`, `FTM_FIRMWARE_IMAGE_MAX_BYTES`                                  |
| Accounts and sessions     | `AUTH_SECRET`, `AUTH_REQUIRE_ADMIN_OTP`, `AUTH_ENABLE_REGISTER`, `AUTH_COOKIE_SECURE`, `AUTH_*_TTL_SECONDS`                                        |
| Email                     | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `SMTP_SECURE`                                                                     |
| Captcha                   | `AUTH_CAPTCHA_PROVIDER`, `NEXT_PUBLIC_AUTH_CAPTCHA_SITE_KEY`, `AUTH_CAPTCHA_SECRET_KEY`                                                            |
| Telegram                  | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_ADMIN_GROUP_CHAT_ID`, `TELEGRAM_TOPIC_*_THREAD_ID`             |
| Readiness check           | `READINESS_CHECK_TOKEN`                                                                                                                            |
| Backup                    | `MYSQL_BACKUP_OUTPUT_DIR`, `MYSQL_BACKUP_RETENTION_DAYS`                                                                                           |

Settings that start with `PILOT_` are only used by the scripts for the operation.

An example for the backend in production:

```dotenv
NEXT_PUBLIC_APP_ENV="production"
APP_BASE_URL="https://web.example.test"
DEVICE_INGEST_BASE_URL="https://api.example.test"
FTM_RELAY_SECRET="..."

SOLAR_TANK_STORAGE_DRIVER="mysql"
MYSQL_DATABASE_URL="mysql://..."
MYSQL_SSL_MODE="required"
SOLAR_TANK_ALLOW_GLOBAL_DEVICE_KEY_FALLBACK="false"

AUTH_SECRET="..."
AUTH_REQUIRE_ADMIN_OTP="true"
AUTH_ENABLE_REGISTER="true"
AUTH_ALLOW_PASSWORD_RESET="true"
AUTH_REQUIRE_EMAIL_VERIFICATION_FOR_APPROVAL="true"
AUTH_COOKIE_SECURE="true"
AUTH_CAPTCHA_PROVIDER="turnstile"
NEXT_PUBLIC_AUTH_CAPTCHA_SITE_KEY="..."
AUTH_CAPTCHA_SECRET_KEY="..."

DEVICE_PACKAGE_ENCRYPTION_KEY="..."
DEVICE_PACKAGE_DOWNLOAD_TTL_DAYS="7"
DEVICE_PACKAGE_MAX_DOWNLOADS="3"

SMTP_HOST="..."
SMTP_PORT="587"
SMTP_USER="..."
SMTP_PASS="..."
SMTP_FROM="FTM <noreply@example.com>"
SMTP_SECURE="false"
```

An example for the web application in production:

```dotenv
NEXT_PUBLIC_APP_ENV="production"
FTM_BACKEND_URL="https://api.example.test"
FTM_RELAY_SECRET="..."
NEXT_PUBLIC_AUTH_CAPTCHA_SITE_KEY="..."
```

What to know about them:

- `APP_BASE_URL` is the address of the web application. FTM writes it into emails, for example to confirm an address or to reset a password, so it must never be `localhost` in production.
- `DEVICE_INGEST_BASE_URL` is the address of the backend for devices. FTM writes it into new firmware packages. Without it, a package gets the address of the web application, which does not accept readings.
- `FTM_RELAY_SECRET` must be random, have at least 32 characters, and be the same in both programs.
- `MYSQL_SSL_MODE="required"` demands an encrypted connection to the database. Use `disabled` when MySQL runs on the same computer. If the provider of the database gives you a CA certificate, put its text into `MYSQL_SSL_CA`, with `\n` for every new line.
- `MYSQL_CONNECTION_LIMIT` is 3 if you leave it out, and at most 10. On a service that starts many small copies of the program, use 1 or 2.
- `AUTH_CAPTCHA_PROVIDER` only accepts `disabled` or `turnstile`. A typing mistake makes the readiness check fail, so that you see the problem before the users do.
- `DEVICE_PACKAGE_ENCRYPTION_KEY` is required in production, because firmware packages are stored encrypted. Create the value once, keep it in a password manager, and do not change it as long as older packages still have to be opened.
- Settings that start with `NEXT_PUBLIC_` are fixed during the build. Set them before you build, and build again after a change. After any other change, start the program again.

This command makes a random text that fits `FTM_RELAY_SECRET`, `AUTH_SECRET`, and `DEVICE_PACKAGE_ENCRYPTION_KEY`. Run it once for each of them:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

## Build and start

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm build:web
```

The build of the web application loads its font from the internet. Then start both programs, each in its own terminal, or better as a service that starts again by itself after a restart of the server:

```sh
pnpm start:backend
```

```sh
pnpm start:web
```

Always make a backup before you put a new version online, apply new migrations before you start it, and tell the users to reload the page. A browser tab that is still open holds the old code. If someone sends a form from such a tab, the server does not recognize the action, the content of the form is lost, and the dashboard shows an error page until it is reloaded. This happens with every new version.

## Register real sites and devices

The normal way is the device request on the website; [Connect a device](connect-a-device.md) shows every step.

For many sites at once there is a script. It reads a list from a file that never goes into Git:

1. Run `pnpm pilot:hash-key` for every device. It shows a new key and its hash. Keep the key in a safe place; only the hash goes into the list.
2. Copy the example: `cp config/pilot-registry.example.json config/pilot-registry.local.json`.
3. Fill in the copy with approved data. The script refuses the file until every site has `coordinateStatus` `approved` and a real hash. It cannot know whether the coordinates are right, so check them yourself. For `sensorMountHeightCm`, enter the same value as in the firmware of the device: the distance from the sensor to the line of a full tank. The script refuses a value that is not smaller than the height of the tank. A big difference from the firmware marks every message for a review.
4. Check the file without writing anything: `pnpm pilot:registry --dry-run`.
5. Write it to the database: `pnpm pilot:registry`.

The script expects at least 5 sites. For fewer, add for example `--min-sites 1`.

Then you can send one test reading in the format of a real device. Put the key of the device into the terminal first: `$env:PILOT_DEVICE_KEY="..."` in PowerShell, or `export PILOT_DEVICE_KEY="..."` on macOS or Linux.

```sh
pnpm pilot:smoke --base-url https://api.example.test --device pilot-contoh-a-01
```

Always give `--base-url` the address of the **backend**. The script only knows rectangular tanks, and the test reading is stored as if the device had sent it. With `--dry-run` it only shows the message.

Notes:

- never commit `config/pilot-registry.local.json`;
- `config/pilot-registry.example.json` is only a safe example, without final coordinates or hashes;
- the real key of a device never belongs in the repository;
- the common key for all devices must be off in the pilot: `SOLAR_TANK_ALLOW_GLOBAL_DEVICE_KEY_FALLBACK="false"`;
- if `/api/ready` fails, repair the storage before you test a device.

## Check that it works

Ask the web application, for example at `https://web.example.test/api/health`:

- `/api/health` only proves that the backend answers;
- `/api/ready` proves that the storage is ready and shows details of the operation. In production it only answers a signed-in admin, or a request with the right token in the header `x-solar-tank-readiness-token`.

If `/api/health` works but `/api/ready` fails, the cause is usually the database: its address, its encryption, a list of allowed addresses at the provider, or the network. The check `mysql-reading-rollup` must pass before you rely on the history, and `mysql-location-taxonomy` before you rely on **Regional** and **Wilayah** (two levels of regions). The check `mysql-migrations` names the commands that still have to run. Look at it after every release: without migration 010 or 011 the pages open and readings arrive, but approving a device or updating it from afar fails.

## A separate demo without sensitive data

For a demo you can also use a service such as Vercel.

Conditions:

- only invented example data;
- no real credentials;
- no real readings;
- no sensitive locations;
- the settings are filled in on the settings page of the service, not in a file in Git.

Good for:

- showing FTM to a reviewer quickly;
- checking how the pages look;
- a first demo.

Limits:

- it does not fit devices in the field without further work;
- the storage in memory is not reliable there, because the service starts and stops the program all the time;
- you need a database if the history has to stay;
- `/api/ready` has to succeed before you call the demo ready. Do not hand out this address without an admin sign-in or a token.

## What is still missing

- an encrypted backup with a restore procedure that has been tested;
- the final domain name for production;
- the final HTTPS setup on the server that is chosen in the end;
- the final production settings for accounts, including SMTP, captcha, the session secret, and secure cookies;
- backups that run by themselves;
- monitoring of the server;
- a calibration and a safety approval of the devices for every site.

The storage in memory is only for development: when the program starts again, the data of the simulator is gone.

## Checklist before production

- The database exists, and all migrations have been applied.
- No secret is in Git.
- The first admin has been created.
- SMTP has been tested for the one-time code of admins, the confirmation of an email address, and the password reset.
- Turnstile is active for the public forms, and the domain is registered at Cloudflare.
- `FTM_RELAY_SECRET` is random and the same in both programs.
- No device uses a key from development or from the examples.
- The common key for all devices is switched off.
- HTTPS is active, and MySQL cannot be reached from the internet.
- The limit for device messages in the application (120 per minute for each device and address) is active. There is no additional protection in the network outside the application yet.
- Signing in, the roles, the approval by an admin, and switching off an account have been tested.
- A backup is prepared, and a restore has been practiced.
- The list of sites, tanks, devices, and keys comes from the real database, and not from the example data.
- The volume formula has been calibrated.
- The devices have been tested for safety.
- The data on the screen has been approved.
- `/api/health` answers HTTP 200.
- `/api/ready` answers HTTP 200 with the storage of production.

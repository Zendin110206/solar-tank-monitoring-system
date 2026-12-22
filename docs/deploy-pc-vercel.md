# Web application on Vercel, backend on your own PC

**English** | [Bahasa Indonesia](id/deploy-pc-vercel.md)

> **Compared with the code on the branch `dev` on 22 December 2026.** The local steps were tried on that day. The steps on Vercel and the tunnel were not tried again.

This guide shows one way to put FTM online: Vercel (a hosting service for websites) shows the pages, and your own PC runs the backend and the database. General things such as all settings, the migrations, and the checklist are in [Put FTM online](deployment.md). Read that page first.

The repository contains two Next.js applications. The main folder runs the backend API. `apps/web` runs the pages, the images, and a relay (a part that passes requests on) for the browser. Rules, types, and screen parts that both need are in `src/`; they are not copied.

```text
Browser -> https://web.example.test -> HTTPS tunnel -> backend on the PC :3001 -> MySQL on the same PC
ESP8266 -----------------------------> HTTPS tunnel /api/ingest
```

The web application has no connection to MySQL, no mail or Telegram access, no key for accounts, and no key for firmware packages. The backend on the PC does all of that. The browser only talks to the address of the web application, and the sign-in cookie (`HttpOnly`, so scripts in the page cannot read it) belongs to that address. The web application passes the cookie on to the backend, together with `FTM_RELAY_SECRET`. The backend still checks the session and the rights of the user every time.

## Try it locally first

Use Node.js 24 and pnpm 9.15.3. In the main folder:

```sh
pnpm install --frozen-lockfile
```

Write the settings file `.env.local` of the backend by hand, with `.env.example` as a guide. Write `apps/web/.env.local` with `apps/web/.env.example` as a guide. Do not commit these files. The secret for the connection must be random, have at least 32 characters, and be the same in both files. Do not use an example value as a real secret.

Backend:

```dotenv
FTM_RELAY_SECRET="a-random-secret-of-32-characters-or-more"
APP_BASE_URL="http://localhost:3000"
AUTH_COOKIE_SECURE="false"
SOLAR_TANK_STORAGE_DRIVER="memory"
```

Web application:

```dotenv
FTM_BACKEND_URL="http://127.0.0.1:3001"
FTM_RELAY_SECRET="a-random-secret-of-32-characters-or-more"
```

Start both in the main folder, each in its own terminal:

```sh
pnpm dev:backend
```

```sh
pnpm dev:web
```

The backend always listens at `127.0.0.1`, normally on port 3001. If another program on your computer uses that port, set `FTM_BACKEND_PORT` in the terminal before `pnpm dev:backend`, for example `$env:FTM_BACKEND_PORT="3011"` in PowerShell or `export FTM_BACKEND_PORT=3011` on macOS and Linux, and change `FTM_BACKEND_URL` of the web application in the same way. `scripts/start-backend.mjs` reads this setting; it is not read from `.env.local`. Do not set it on the PC that is the server, so that the backend stays on 3001.

Open `http://localhost:3000`. The storage in memory is only for practicing with device data; signing in and requests for accounts or devices need MySQL. For that, use the local database in `deploy/local/compose.yaml`, as the [README](../README.md#run-it-locally) shows, or your own local MySQL server. Never point a test at the database of the pilot. The migrations 001–011 stay as they are.

## The backend on the PC

1. Install Node.js 24, pnpm 9.15.3, and MySQL on the PC.
2. Let MySQL listen only to the PC itself (`127.0.0.1`). Use a database and a MySQL account that are only for FTM.
3. Write the private settings of the backend, apply the migrations to the new database, and create the first admin account ([steps](deployment.md#prepare-the-database)). Choose a place for the backups that is not on this PC.
4. Set up SMTP and the protection of the accounts before people sign in for real work.
5. Build the backend and run it as a Windows service, with the main folder of the repository as its working folder:

   ```sh
   pnpm build
   pnpm start:backend
   ```

6. Let an HTTPS tunnel (a program that gives your PC an address on the internet) lead to `http://127.0.0.1:3001`. The MySQL port never has to be open to the internet. Without your own domain name, a tunnel with an HTTPS address is good enough for a pilot; check how reliable it is and which limits it has before you use it for daily work. Do not put the address of a temporary tunnel, which changes often, into a device.

Check the tunnel with a real device before you rely on it. Firmware v1 only has 512 bytes of memory for each piece of encrypted data. If the tunnel sends larger pieces, the device cannot connect. [Firmware v2](firmware-v2.md) (in Indonesian) asks the server first and can use more memory.

The backend settings that keep the two addresses apart:

```dotenv
APP_BASE_URL="https://web.example.test"
DEVICE_INGEST_BASE_URL="https://api.example.test"
FTM_RELAY_SECRET="a-random-secret-of-32-characters-or-more"
AUTH_COOKIE_SECURE="true"
SOLAR_TANK_STORAGE_DRIVER="mysql"
```

`APP_BASE_URL` is the address of the web application. It is used in emails that confirm an address or reset a password, and in download links for packages. `DEVICE_INGEST_BASE_URL` is the address of the PC server, which is built into new firmware packages. Without it, FTM keeps its older behavior and uses the address of the web application; in this split setup the devices would then not reach the backend, so it is required here. The path and the device contract `/api/ingest` do not change.

A new database does not need the example sites. The dashboard shows **Belum ada perangkat terdaftar** (no device registered yet) until the first device is there, and the readiness check calls this state `degraded`. A list that is only partly filled still counts as an error. Example data belongs only in a test database.

The backend refuses every request without the secret key of the web application, with four exceptions: `/api/health`, and the three addresses for devices, `/api/ingest`, `/api/device-maintenance/check-in`, and `/api/device-maintenance/firmware`. These three check the key of the device instead. The Telegram webhook (the address that Telegram calls) comes in through the web application, `/api/auth/telegram/webhook`, and still needs its own secret. The public health check does not prove that the database or SMTP is ready; for that, open `/api/ready` through the web application as an admin or with the readiness token.

## Settings on Vercel

Use a version that has been tested:

| Setting          | Value                                 |
| ---------------- | ------------------------------------- |
| Project Name     | a free name, for example `ftm-contoh` |
| Framework        | Next.js                               |
| Root Directory   | `apps/web`                            |
| Node.js          | 24.x                                  |
| Install Command  | the usual one for a pnpm workspace    |
| Build Command    | `pnpm build`, run in `apps/web`       |
| Output Directory | the usual one for Next.js             |

Switch on the option **Include source files outside of the Root Directory in the Build Step** in Vercel, because the web application uses screen parts, rules, and types from the main folder.

Environment variables of the web application:

- `FTM_BACKEND_URL`: the HTTPS address of the tunnel to the PC, without the path `/api`;
- `FTM_RELAY_SECRET`: the same secret as in the backend. It stays on the server, so never give it a name that starts with `NEXT_PUBLIC_`;
- `AUTH_SESSION_COOKIE_NAME`: only if you changed the name of the cookie in the backend;
- `NEXT_PUBLIC_APP_ENV=production`;
- `NEXT_PUBLIC_MONITORING_REFRESH_INTERVAL_MS=20000`;
- `NEXT_PUBLIC_AUTH_CAPTCHA_SITE_KEY`: the site key, if captcha is switched on in the backend.

Do not copy the whole `.env.local` of the backend to Vercel. Do not give preview versions access to the real database without a clear decision about such environments. For every request that changes something, the backend compares the address of the sender with `APP_BASE_URL`; a preview version therefore needs its own test backend with the matching address.

After a change of these settings, start a new deployment on Vercel, because the old one keeps the old values.

## Check before you use it

```sh
pnpm check
pnpm audit --prod
git diff --check
```

Then run the tests with a local MySQL server (`pnpm test:integration`), and try this in a browser:

- signing in with the one-time code, and signing out;
- changing the profile, and the sessions;
- the roles user and admin;
- approving accounts and devices;
- downloading a firmware package;
- receiving readings, and the refresh of the pages;
- a backup with a restore.

Make sure that a normal user cannot run an admin action or read the data of other users. Also try what must fail:

- a request from another website;
- a wrong relay secret;
- a backend that is switched off.

The PC must be on and connected to the internet. When the backend is off, the web application says that the service is not available; it does not show example data instead. Firmware v1 has no lasting store for unsent readings, so data that could not be sent can be lost.

## Known limits of this setup

This setup separates the two programs. It does not solve everything that is needed for full operation:

- Signed updates and the check of the server certificate only exist in firmware v2, which is not on the installed devices yet.
- The consistent use of one-time account tokens still needs work.

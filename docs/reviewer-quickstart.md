# Check FTM on your own computer

**English** | [Bahasa Indonesia](id/reviewer-quickstart.md)

> **Compared with the code on the branch `dev` on 22 December 2026.** This guide is for people who want to review FTM on their own computer with invented data. A change on `dev` has not been released yet; the released version is on `main`.

## 1. Prepare a folder for the review

You need Git, Node.js **24**, pnpm **9.15.3**, and Docker Desktop, which must be running. The version of Node.js is recorded in `.nvmrc`, and the version of pnpm in `package.json`.

```sh
git clone --branch dev https://github.com/Zendin110206/solar-tank-monitoring-system.git
cd solar-tank-monitoring-system
corepack enable
node --version
pnpm --version
pnpm install --frozen-lockfile
```

On Windows, `corepack enable` needs a terminal that was opened as Administrator. Without that right, skip the command and install pnpm with `npm install -g pnpm@9.15.3`.

`--frozen-lockfile` keeps the versions of the libraries exactly as they are recorded. If you want to change code, create a working branch from `origin/dev` as described in the [contribution guide](../CONTRIBUTING.md#daily-workflow).

Use a new folder that contains no production settings. Do not copy settings from the pilot application or from someone else's working folder. The addresses of the application, the database, and the mail catcher must point to your own computer. A Telegram token is not needed for a local check.

## 2. Run it with a local database and mail catcher

Follow [Run it locally](../README.md#run-it-locally) in the README. That part contains the local settings, the migrations 001–011 (they create the tables), the example data, the admin account `admin@example.test`, and how to start both programs. Use a local database that you made only for this check.

Before you run `pnpm db:setup:mysql` or `pnpm auth:create-admin`, make sure that the host, the port, and the name of the database are the right ones. The example uses `127.0.0.1:3307/ftm_local`. If that port is already in use, change the port of the container and the settings of the application together; do not use the database of other work.

| Usual address           | What it is for                                                                                                                         |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `http://localhost:3000` | The web application. Open this one in your browser                                                                                     |
| `http://127.0.0.1:3001` | The backend API. The simulator and devices send to this address; it has no pages                                                       |
| `http://127.0.0.1:8026` | The mail catcher Mailpit: one-time codes for admins, email confirmations, password resets, and the download links of firmware packages |

Sign in at `/login` with your local account. Read the one-time code in Mailpit. A newly registered user still has to confirm the email address and needs the approval of an admin. Do not use real accounts or real email addresses.

Without MySQL, the mode `memory` is only enough for the public pages and for receiving device data. Data in memory disappears when the program starts again. Signing in and the dashboard always need the account tables in MySQL.

## 3. Check who can open which page

| Page                                                                                   | Who can open it                                                    |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `/`, `/login`, `/register`, `/forgot-password`, `/reset-password`                      | Everyone; the first three send you on if you are already signed in |
| `/dashboard`                                                                           | Active users and admins                                            |
| `/dashboard/ringkas/tanks/<tankId>`                                                    | Active users and admins                                            |
| `/dashboard/detail`, `/dashboard/tanks/<tankId>`                                       | Admins                                                             |
| `/dashboard/devices/request`                                                           | Active users and admins                                            |
| `/dashboard/admin/device-requests`, `/dashboard/admin/users`, `/dashboard/admin/audit` | Admins                                                             |
| `/dashboard/profile`, `/dashboard/account/security`, `/dashboard/contact`              | Active users and admins                                            |

Choose a tank on the dashboard, so that `tankId` (the name of the tank in the system) matches your local data. A visitor who is not signed in is sent to the sign-in page when opening the dashboard. A normal user who opens an admin page is sent to `/unauthorized`.

## 4. Alive is not the same as ready

```sh
curl -i http://localhost:3000/api/health
curl -i http://localhost:3000/api/ready
```

In the older Windows PowerShell, write `curl.exe` instead of `curl`.

- `/api/health` is open to everyone and only shows that the application can answer. It does not prove that the database is connected.
- `/api/ready` checks the storage, the tables, and the settings for accounts, email, captcha, Telegram, devices, firmware packages, and backups. The list `checks` in the answer shows which part is not ready.
- Without signing in, `/api/ready` only answers when the application does not run in production mode and `READINESS_CHECK_TOKEN` is empty. Otherwise it needs an admin account or the right token, and a request without them gets HTTP `401`.
- Without errors, `/api/ready` answers HTTP `200` with the status `ready` or `degraded`. With an error it answers HTTP `503` with the status `not_ready`. Incomplete local settings can cause a warning or an error; read which check it belongs to.

Do not fill in the token of a real service only to see the status `ready`, and do not conclude from it that backups have been tested. The limits of the backup are described in [database-backup.md](database-backup.md).

## 5. Send one local reading and check the result

When the example data is in MySQL and both programs run, open another terminal in the same folder:

```sh
pnpm simulate:device --base-url http://127.0.0.1:3001 --device demo-tph-01 --key demo-tph-key --start-percent 73 --once
```

This name and this key are local examples that are part of the example data. The simulator (a program that sends data in place of a device) sends once and then stops. Make sure that the address stays local. Check that sending worked, then open the matching tank on the dashboard to see the newest reading and its history.

Do not expect the liters to be exactly the same as in the calculation of the simulator. The server compares the tank settings in the message with its registry (the list of tanks and devices) before it decides which numbers it stores.

To look at the API of a tank, open these addresses **in the browser in which you are signed in**. Replace `<tankId>` with the name of a local tank, for example `tank-tph-main`:

```text
http://localhost:3000/api/tanks/<tankId>
http://localhost:3000/api/tanks/<tankId>/readings?range=24h
```

Both need a signed-in session. `curl` without the sign-in cookie gets HTTP `401`, not the tank data. A tank that does not exist gives HTTP `404`; the history address also answers `404` when there is no reading yet. The answer of the history address repeats the parameter `range`, but the parameter does not filter anything yet. This needs a separate correction; the check here describes the behavior as it is now.

## 6. Run the automatic checks

```sh
pnpm check
pnpm audit --prod
git diff --check
```

`pnpm check` checks the format, the TypeScript types, and the code rules, runs the unit and characterization tests, and then builds both programs. Characterization tests lock the behavior as it is today, including behavior that is known to need a correction. The audit of the libraries is a separate check; CI (the automatic checks on GitHub) refuses a security hole of the level high or critical in a production library.

The integration tests with MySQL are not part of `pnpm check`. Follow [the part about tests](../CONTRIBUTING.md#tests) to fill `FTM_TEST_MYSQL_URL` with the address of your local MySQL server, and then run:

```sh
pnpm test:integration
```

Every test file creates a temporary database `ftm_it_*`, applies the migrations, and deletes its database at the end. The MySQL account for the tests must be allowed to create and delete these databases. The tests cover storing readings (also late ones), the way from a device request to an active device, changing the firmware of an active device, remote settings and updates, the limits on the number of requests, and what exactly is deleted when readings are reset.

## 7. When a check fails

- The simulator cannot send: check the address and port of the backend, the local device data, and the example key. The [table of all options](device-ingestion.md#try-it-with-the-simulator) explains what each one does. Do not loosen the check of the key.
- The dashboard does not open: make sure that MySQL runs and that the account migrations are applied. Then sign in with an active local account that has the right role.
- `/api/ready` answers `401`: read the access rule above. With `503`, read `checks` before you conclude that everything is broken.
- The integration tests refuse to connect: make sure that the target is a local MySQL server and that the test account may create temporary databases.
- A check of the code fails: repair the cause before you push. Do not skip a check or make a test less strict.

The scripts `pilot:registry`, `pilot:smoke`, and `db:backup:mysql` are tools for the operation. They are explained in [commands and folders](commands.md#for-the-people-who-run-ftm), and this local check does not need them. The steps to register pilot sites, which used to be here, are still available in the [field guide of July 2026](field-pilot-5-sto-guide.md); that document is history and has to be checked again before anyone uses it. A local check does not prove the calibration of a sensor, the safety of an installation, the restore of a backup, or that FTM is ready for full production.

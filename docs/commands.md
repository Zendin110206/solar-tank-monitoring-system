# Commands and folders

**English** | [Bahasa Indonesia](id/commands.md)

This page lists every command of FTM and explains what is in which folder. It was checked against `package.json` on 22 December 2026. Run all commands in the main folder of the repository. How to start FTM for the first time is explained in the [README](../README.md#run-it-locally).

## Start and build

| Command                                                            | What it does                                                                                                                                                             |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm dev:backend` (the same as `pnpm dev`)                        | Starts the backend API for development at `127.0.0.1:3001`. `FTM_BACKEND_PORT` changes the port.                                                                         |
| `pnpm dev:web`                                                     | Starts the web application for development at `127.0.0.1:3000`.                                                                                                          |
| `pnpm build`, then `pnpm start:backend` (the same as `pnpm start`) | Builds the production version of the backend API, then runs it.                                                                                                          |
| `pnpm build:web`, then `pnpm start:web`                            | Builds the production version of the web application, then runs it. The build also checks that no backend library got into the web application.                          |
| `pnpm dev:lan`                                                     | Starts the backend API on port 3000 and opens it to your whole network. The web application uses the same port, so the two cannot run together. You rarely need this.    |
| `pnpm dev:webpack`                                                 | Starts the backend API on port 3000 with webpack, the older build tool of Next.js. Only useful to find out whether a problem comes from the usual build tool, Turbopack. |

## Check your work

| Command                 | What it does                                                                                                                                                          |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check`            | Runs the complete check: format, documents, types, code rules, tests, and the builds of both programs.                                                                |
| `pnpm format`           | Puts all files into the agreed format with Prettier.                                                                                                                  |
| `pnpm format:check`     | Only reports the files with a wrong format.                                                                                                                           |
| `pnpm docs:check`       | Checks that every link in the documents leads somewhere, and that the English and the Indonesian page have the same headings, tables, lists, commands, and numbers.   |
| `pnpm typecheck`        | Checks the TypeScript types of both programs.                                                                                                                         |
| `pnpm lint`             | Checks the code rules with ESLint.                                                                                                                                    |
| `pnpm test`             | Runs the automatic tests with Vitest.                                                                                                                                 |
| `pnpm test:watch`       | Runs the tests again each time you change a file.                                                                                                                     |
| `pnpm test:integration` | Runs the tests that need a real local MySQL server. It needs `FTM_TEST_MYSQL_URL`; [CONTRIBUTING](../CONTRIBUTING.md#tests) shows how.                                |
| `pnpm firmware:test`    | Tests firmware v2 on your computer: its rules, a simulation of 24 hours, the check of server certificates, and the check of signatures. It needs `g++` and `openssl`. |
| `pnpm firmware:compile` | Compiles firmware v2 for a NodeMCU with example settings. It needs `arduino-cli` and the ESP8266 package. Nothing is uploaded to a device.                            |

Run these three before you push:

```sh
pnpm check
pnpm audit --prod
git diff --check
```

`pnpm audit --prod` looks for known security holes in the libraries that the application uses. `git diff --check` finds stray spaces and leftovers of a merge conflict. GitHub runs `pnpm check` again for every pull request, together with the integration tests, the firmware tests, the audit, and a check of the title.

The tests check the logic. They do not check the calibration of a sensor or the safety of an installation.

## Database, accounts, and example data

| Command                  | What it does                                                                                                                                              |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm db:setup:mysql`    | Creates all tables and the example data in an empty local database.                                                                                       |
| `pnpm db:migrate:*`      | Runs one migration (a script that changes the structure of the database). Every migration has its own command, for example `pnpm db:migrate:firmware-v2`. |
| `pnpm db:seed:mysql`     | Writes the example data again. This overwrites your changes to the example sites.                                                                         |
| `pnpm auth:create-admin` | Creates the first admin account from the settings that start with `AUTH_BOOTSTRAP_ADMIN_`.                                                                |
| `pnpm simulate:device`   | Sends example readings to a local server. The [README](../README.md#try-it-without-a-device) shows how.                                                   |

## For the people who run FTM

The last three commands below work with **whatever database or address is set at that moment**. Only maintainers who are allowed to do so may use them for real sites, and they check the target first.

| Command                | What it does                                                                                            |
| ---------------------- | ------------------------------------------------------------------------------------------------------- |
| `pnpm pilot:hash-key`  | Creates a key for a device, together with its hash (the scrambled form that is stored in the database). |
| `pnpm pilot:registry`  | Writes the sites, tanks, and devices from a file into the database.                                     |
| `pnpm pilot:smoke`     | Sends one test reading in the format of a real device.                                                  |
| `pnpm db:backup:mysql` | Makes a backup of the database. It needs `mysqldump`.                                                   |

## Folders

```text
.
├── .github/              # automatic checks, templates for pull requests and issues, code owners
├── apps/web/             # web application: pages, images (public/), relay to the backend API
├── config/               # example of the list of sites, safe to publish
├── database/
│   ├── migrations/       # MySQL migrations in order: 001–009 are in release 0.4.0, 010 to 012 are new on dev
│   └── seeds/            # example data, only for development
├── deploy/local/         # MySQL and mail catcher for your own computer
├── docs/                 # documentation; Indonesian versions are in docs/id/
├── firmware/
│   ├── templates/        # firmware v1 (frozen) and v2 (sends only when needed)
│   └── tests/            # tests and simulation of firmware v2 on a computer
├── scripts/              # migrations, simulator, start of the backend, tools for maintainers
└── src/
    ├── app/              # backend API (Next.js route handlers), including /api/ingest
    ├── backend/          # access rules of the backend, actions and queries that the web application calls
    ├── components/       # shared page frame, account pages, and the UI kit (components/ui/)
    ├── features/         # modules; the usual folders are components/, domain/, server/, tests/, types/
    │   ├── monitoring/   # tanks, readings, status, dashboard, map, receiving data from devices
    │   ├── devices/      # device requests, device keys, firmware packages, remote maintenance
    │   ├── auth/         # accounts, sessions, one-time codes, email, Telegram
    │   ├── helpdesk/     # help on the website, connected to Telegram
    │   └── admin/        # data maintenance (reset readings, clean up test data)
    └── lib/              # shared helpers: formats, settings, database connection, HTTP
```

Why the code is divided like this is explained in [architecture](architecture.md).

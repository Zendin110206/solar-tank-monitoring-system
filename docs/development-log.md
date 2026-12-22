# Development log

**English** | [Bahasa Indonesia](id/development-log.md)

> **Historical record of 14 July 2026.** This page describes the past and is no longer updated. The present state is in [operational status](current-operational-truth.md), and the direction of the development in the [decision records](decisions/README.md).

This document briefly records how the application was built.

## 2026-06-24 - Base of the repository and first documentation

Work:

- the first structure of the repository;
- the first README;
- the structure of the documentation;
- the limits for what is safe to publish;
- the configuration of Next.js, TypeScript, Tailwind, ESLint, and Vitest.

## 2026-06-25 - Landing page

Work:

- made a landing page in Indonesian;
- changed its subject to the monitoring of tanks;
- added the way to the dashboard;
- kept the look clean and professional.

## 2026-06-25 - Dashboard and detail pages

Work:

- made the page `/dashboard`;
- made the page `/dashboard/tanks/[tankId]`;
- showed an illustrated map;
- showed the status of the sites;
- showed a picture of the tank and the values of the sensor.

Note:

```text
The first pages use example data, so that the layout and the operational words can be checked before the ingest API is made.
```

## 2026-06-25 - Monitoring domain

Work:

- made the data types for monitoring;
- made example sites, tanks, devices, and readings;
- made the logic for the remaining hours;
- made the logic for the status;
- made the logic for the volume of a tank;
- made the part that tidies up messages;
- made the view models of the dashboard and the detail page;
- added unit tests.

## 2026-06-26 - Read-only API

Work:

- `GET /api/dashboard/overview`;
- `GET /api/tanks/[tankId]`;
- `GET /api/tanks/[tankId]/readings`;
- the addresses read their data from the domain and the view models.

## 2026-06-26 - Ingest API and memory store

Work:

- `POST /api/ingest`;
- a check of `X-Device-Id`;
- a check of `X-Api-Key`;
- tidying up messages in a format like that of the CAT devices;
- a local memory store;
- tests for receiving data and for errors.

## 2026-06-26 - Device simulator

Work:

- `scripts/simulate-device.mjs`;
- the script `pnpm simulate:device`;
- a mode that sends once;
- a mode that sends again and again;
- options for the device, the key, the interval, the percent at the start, and a critical mode;
- checked that the messages arrive at the API.

## 2026-06-26 - Documentation and maintenance of the repository

Work:

- brought the README in line with the real state;
- filled the documents in `docs/`;
- made CONTRIBUTING and SECURITY clearer;
- updated `.env.example`;
- added the CI with GitHub Actions;
- added templates for issues;
- cleaned up the `.gitkeep` placeholders.

## 2026-06-26 - Base for permanent storage

Work:

- a MySQL migration for sites, tanks, devices, and readings;
- example data for MySQL;
- a MySQL repository for readings;
- one entrance to the storage that chooses memory or MySQL;
- the first query for readings uses one limit for all tanks together, as a base for the storage;
- the memory store stays available for local development, but the MySQL mode shows no example data when the table of readings is empty.

## 2026-06-26 - Automatic refresh of the dashboard and the detail page

Work:

- a button to refresh by hand;
- pause and continue the automatic refresh;
- the automatic refresh stops while the tab is not active;
- the usual interval is 20 seconds, set through a setting;
- a live clock on the dashboard as a small client component.

## 2026-06-26 - A key for each device

Work:

- a hash of the key for each example device;
- the check of the key uses the hash;
- a common key stays available for development;
- the simulator uses the example key that belongs to the device;
- tests for the device keys were added.

## 2026-06-27 - Ready for deployment

Work:

- added `GET /api/health`, which checks that the application is alive without touching the database;
- added `GET /api/ready`, which checks whether the active storage is ready;
- added a direct test of MySQL, so that the storage in memory cannot hide a problem from the readiness check;
- added error pages for the dashboard and the tank details;
- made the error message clearer that a change in `.env.local` needs a restart of the development server;
- added tests for the readiness checks;
- brought the README, the API contract, the deployment guide, the architecture, and the quickstart for reviewers in line.

## 2026-06-28 - MySQL in the cloud and the way to the details of an STO

Work:

- moved the registry of sites, tanks, devices, and key hashes into a MySQL repository;
- made the dashboard, the detail page, and the API read the active registry from memory or MySQL;
- added the scripts `pnpm db:migrate:mysql`, `pnpm db:seed:mysql`, and `pnpm db:setup:mysql`;
- added the settings `MYSQL_CONNECTION_LIMIT`, `MYSQL_SSL_MODE`, and `MYSQL_SSL_CA` for MySQL in the cloud;
- made sure that the MySQL query for readings returns them in the order of time for the detail chart;
- made the STO markers and the table on the dashboard open the detail page of their tank;
- made the site markers on the detail page lead to the details of another STO;
- removed temporary messages from the working folder, so that they do not get into a commit.

## 2026-06-30 - Messages of real devices, and ready for the pilot

Work:

- added a comparison of the settings in a message with the registry, so that the system does not silently trust the settings of a device that are very different;
- added where the data of a reading comes from, for example the volume from the device or from the backend;
- added a panel on the tank details that shows this comparison;
- added `config/pilot-registry.example.json` as a template that is safe for the public;
- added `pnpm pilot:hash-key`, which makes a device key and its hash;
- added `pnpm pilot:registry`, which checks a local pilot registry and applies it to MySQL;
- added `pnpm pilot:smoke`, which sends a message in the real format to `/api/ingest`;
- added the document `docs/pilot-readiness.md`.

Note:

```text
Real data, real keys, sensitive coordinates, and the local registry file must not be committed. The pilot uses a .local.json file that Git ignores.
```

## 2026-06-30 - Real map and guide for the field

Work:

- replaced the illustrated map of the dashboard with a map made of tiles and the coordinates of the registry;
- added zooming, dragging, centering, search, a filter for the status, tooltips on the markers, and an interactive overview of the details;
- added the latitude and the longitude to the view model of the dashboard, so that the API and the interface carry the position from the registry;
- added `docs/field-pilot-5-sto-guide.md` as a guide for 5 STOs in the field;
- made clear that the markers on the map come from the registry, which is filled in by hand, and not from the GPS of a device.

## 2026-07-06 - Maintenance of device and test data

Work:

- added an admin panel to clean up the data of one device or test, of several chosen ones, or of all of them, before real tests are repeated;
- limited the cleanup to operational data of the monitoring and of creating devices;
- made sure that the cleanup of chosen items does not delete a site or tank that other data still uses;
- made sure that the accounts of admins and users, the audit log of the accounts, the firmware templates, and the hardware profiles stay stored;
- added a confirmation by hand, so that an admin does not delete data by accident;
- added tests for the repository that check that the order of the cleanup follows the relations in the database;
- updated the README, the pilot readiness document, and the data model.

## 2026-07-07 - Operational documentation brought in line

Work:

- added `docs/current-operational-truth.md` as a short source for the newest state of the project;
- brought the README, SECURITY, the deployment guide, the safety page, the system boundaries, the data model, and the roadmap in line, so that they do not call existing features missing;
- made clear that a device is still approved on the website by an admin, while Telegram is only for linking and messages;
- made clear that RTU/Modbus, alarms for production, a tested backup and restore, and the hardening of the final deployment are still later work;
- recorded that the capacity of a tank and the estimated consumption are calculated by the system, and are not a free input of the user.

Note:

```text
This change is only documentation. Details of the deployment that is chosen in the end are not published in the main repository at this stage.
```

## 2026-07-11 - Live snapshot and 5-minute summary of the readings

Work:

- added migration 007 for the data of the summary and the table of the newest snapshots;
- changed receiving data with MySQL into two writes that belong together: the live snapshot and the 5-minute summary;
- stored the average, the lowest value, the highest value, the number of readings, and the quality in the short history;
- made the overview, the detail page, and the API choose the freshest reading in the same way during the move to the new storage;
- updated the charts and the CSV file so that they understand the summaries;
- made sure that a reset or a cleanup also deletes the snapshot that belongs to it;
- added a readiness check for the structure of the summary;
- added regression tests for an old snapshot next to a newer single reading;
- updated the documentation about the storage, the deployment, the API, the data model, and the pilot.
- updated the CI actions to a stable major version that runs on Node 24, so that they do not depend on Node 20 actions that are already deprecated.

Checked before publishing:

```text
the MySQL backup worked and did not get into Git
migration 007 worked and is safe to repeat on objects that already exist
typecheck, lint, all tests, and the production build have to pass
```

## 2026-07-14 - Review of the grouping of sites and of the look of the dashboard

Work from PR #15 that was reviewed:

- added Regional and Wilayah above Area/STO;
- added search and filters for sites on the dashboard;
- carried the data of the location into the device request and the device package;
- made the word for the height of the empty space in a sensor reading clearer;
- added the identity of the company to the STO cards;
- made the message after linking Telegram clearer.

Improvements during the review:

- the readiness check of a deployment now notices an old database that has no Regional/Wilayah yet;
- the pilot registry can store Regional/Wilayah and still accepts old files;
- the spelling `TREG5`/`TIF3` is changed into the official form automatically;
- the order and the hints of the location form are easier to understand;
- tests guard the mapping of the database, the request, the firmware package, and the readiness check;
- the README, the deployment guide, the data model, the pilot document, the API, the user manual, and its PDF were brought in line.

## 2026-07-14 - Public status of the operational pilot brought in line

Work:

- based the README on proof from the real deployment and database;
- separated the checked state of 3 sites from the first target of 5 STOs and the direction of 29 STOs;
- removed internal batch numbers from the documentation and from messages to users;
- replaced claims about the number of sites and about monitoring without a pause with a snapshot of the pilot that can be proven;
- brought the operational status, the deployment guide, the safety page, the system boundaries, and the roadmap in line, without claiming that FTM is ready for production;
- kept the example data available only as a help for development.

## State of the last check

Command:

```powershell
pnpm check
```

Expected:

```text
typecheck passes
lint passes
test passes
build passes
```

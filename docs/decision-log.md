# Decision log

**English** | [Bahasa Indonesia](id/decision-log.md)

> **Historical record of 14 July 2026.** This page describes the past and is no longer updated. The present state is in [operational status](current-operational-truth.md), and new decisions are recorded as [ADRs](decisions/README.md).

This document records important technical decisions, so that the reason for a change can still be found.

## 2026-06-24 - Use the Next.js App Router

Decision:

```text
The pages and the API of the first version are made in one Next.js application.
```

Reasons:

- easy to run locally;
- good for quick steps;
- API routes are enough for a first version (MVP);
- a simpler deployment for development.

Note:

If the backend has to do much more later, it can become a separate service.

## 2026-06-25 - Separate the domain logic from the interface

Decision:

```text
The calculations of volume, remaining hours, and status, and the tidying up of messages are placed in src/features/monitoring/lib.
```

Reasons:

- operational numbers must be testable;
- the interface must not be the place of the main formulas;
- the API and the interface can both use the logic.

## 2026-06-25 - Use example data that is safe for the public

Decision:

```text
All data at the start is example data.
```

Reasons:

- safe for a public repository;
- shows no internal data;
- enough to build the interface and the API.

## 2026-06-26 - Add the ingest API and the memory store

Decision:

```text
POST /api/ingest receives the message of a device and stores the reading in the memory store.
```

Reasons:

- proves the flow of the data without a database;
- makes tests with the simulator easier;
- waiting for hardware blocks less work.

Limit:

The data is gone when the development server starts again.

## 2026-06-26 - Add a simulator for the terminal

Decision:

```text
The simulator is made as scripts/simulate-device.mjs without additional libraries.
```

Reasons:

- easy to run;
- needs no build step;
- light;
- good for learning to use a terminal.

## 2026-06-26 - Remove unneeded placeholders

Decision:

```text
Empty folders that only hold a .gitkeep file are removed from the Git structure.
```

Reasons:

- the repository is easier to read;
- the structure shows real files;
- the roadmap stays in the documentation, not in empty folders.

## 2026-06-26 - Separate the storage in memory and in MySQL

Decision:

```text
telemetry-store.ts stays for local development, while the MySQL queries move to mysql-reading-repository.ts and are chosen through monitoring-storage.ts. In MySQL mode, an empty table of readings is no longer filled with example data, so that the dashboard of the pilot or of production does not show simulated data as data from the field.
```

Reasons:

- the files do not become too large;
- the development mode stays simple;
- the database queries are easier to check;
- the storage can be changed through a setting, without changing a page.

Note:

At first the MySQL query took the newest readings of all tanks together and turned them around for the chart. When there was more real data, the overview changed to a query for the newest reading of each tank, and the history on the detail page to a query for that tank only, so that the data of other tanks does not cut it off.

## 2026-06-26 - Add a key for each device

Decision:

```text
The ingest API accepts a key for each device and compares it with a hash. A common key is only possible for development.
```

Reasons:

- closer to what real devices need;
- not all devices depend on one common key;
- the common key for local work still helps with the first tries.

Note:

For a mode that is closer to the pilot or to production, `SOLAR_TANK_ALLOW_GLOBAL_DEVICE_KEY_FALLBACK` must be set to `false`.

## 2026-06-26 - Use small client components for the live parts

Decision:

```text
The dashboard and the detail pages stay Server Components, while the refresh control and the live clock are small Client Components.
```

Reasons:

- the browser still has to load only little JavaScript;
- the data is still read on the server;
- things in the browser, such as timers and noticing whether the tab is visible, work correctly.

## 2026-07-11 - Separate the live snapshot from the 5-minute history

Decision:

```text
With MySQL, a message every ±20 seconds updates one newest snapshot for each device,
while the history only gets one summary for each 5 minutes.
```

Reasons:

- the dashboard still shows the newest data, without waiting until a summary is complete;
- the history grows about 15 times more slowly than with single readings every 20 seconds;
- the average is stored with the lowest value, the highest value, and the number of readings, so that a short jump is not lost;
- both writes are in one transaction, so that the snapshot and the history cannot differ without anyone noticing;
- the old single readings are not deleted automatically, so that the migration does not damage data for an audit.

Note about compatibility:

The overview and the detail page compare the snapshot with the newest history by `receivedAt`. This prevents different statuses when the database has already been migrated, but an old version of the application still writes single readings during the rollout.

## 2026-07-14 - Use the order Regional, Wilayah, Area, and STO

Decision:

```text
Every STO is grouped as Regional -> Wilayah -> Area -> STO.
```

Reasons:

- the list stays easy to search when there are more STOs in several areas;
- the words for the location are the same in the device request, the dashboard, the map, the firmware package, and the registry of the pilot;
- a device does not have to send the name of its location with every reading, because the server takes it from the registry;
- old pilot sites get the first values `TREG 5` and `TIF 3`, so that the change of the database does not lose existing data.

Note: the present list of choices follows what the approved pilot needs. A new Regional or Wilayah must come from official data of the organization, and not from a guess of a developer.

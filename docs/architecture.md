# Architecture

**English** | [Bahasa Indonesia](id/architecture.md)

Status: **current**, compared with the code on the branch `dev` on 22 December 2026. The long-term direction is in the [decision records](decisions/README.md). A version without programming terms is [how FTM works](how-ftm-works.md).

## In short

FTM has **one code base and runs as two Next.js programs** (Next.js is a framework for websites and their APIs). Both are written in TypeScript.

- The **backend API** in the main folder receives data from the ESP8266 devices in the field, stores it in MySQL, and holds all the logic: accounts, email, Telegram, and firmware packages.
- The **web application** in `apps/web` shows the pages. It has no connection to the database and asks the backend for everything.

FTM is two programs since release 0.5.0. Up to release 0.4.0 it was one.

```mermaid
flowchart TB
  subgraph Field
    DEV[ESP8266 device + HC-SR04<br/>firmware v1 or v2]
  end
  BR[Browser]
  subgraph Web[Web application - apps/web]
    WPX[apps/web/src/proxy.ts<br/>checks the cookie for /dashboard]
    PG[Pages<br/>apps/web/src/app]
    AD[Adapters<br/>apps/web/src/backend]
    RL[Relay<br/>/api/*]
  end
  subgraph Api[Backend API - main folder]
    PX[src/proxy.ts<br/>checks the relay key]
    RH[Route handlers<br/>src/app/api]
    BQ[Queries and actions<br/>src/backend]
    MOD[Modules in src/features<br/>monitoring, devices, auth, helpdesk, admin]
  end
  DB[(MySQL)]
  SMTP[Email SMTP]
  TG[Telegram Bot API]
  OSM[Map tiles from OpenStreetMap]

  BR --> WPX
  WPX --> PG
  PG --> AD
  BR --> RL
  AD -->|/api/internal/*| PX
  RL --> PX
  DEV -->|HTTPS, key of the device| PX
  PX --> RH
  RH --> BQ
  RH --> MOD
  BQ --> MOD
  MOD --> DB
  MOD --> SMTP
  MOD <-->|messages and webhook| TG
  BR -. the browser loads map tiles .-> OSM
```

What the parts do:

- **Route handlers** (`src/app/api/**/route.ts`) are the API of the backend: receiving device data, signing in, dashboard data, the CSV export, downloading firmware packages, device maintenance, the help desk, and the health and readiness checks.
- **Pages** (`apps/web/src/app/**/page.tsx`) are made on the server of the web application. They get their data through the adapters.
- **Server actions** (`apps/web/src/app/**/actions.ts`) receive forms, for example admin actions and device requests, and pass them on to the backend.
- **Modules** in `src/features/` hold the logic and the access to the database.
- FTM has no background process: there is no scheduled task, no automatic backup, and no alarm.

## Who may talk to the backend

`src/proxy.ts` stands in front of the whole backend and uses the rules in `src/backend/access.ts`:

- `/api/health` is open.
- `/api/ingest`, `/api/device-maintenance/check-in`, and `/api/device-maintenance/firmware` are for devices. They check the key of the device themselves.
- Every other address under `/api/` needs the header `x-ftm-relay-key` with the value of `FTM_RELAY_SECRET`. A missing or wrong key gives HTTP 401. If the secret is not set or shorter than 32 characters, the answer is HTTP 503.
- An address outside `/api/` gives HTTP 404, because the backend has no pages.
- A request that changes something must come from the web address in `APP_BASE_URL` (the header `Origin`), otherwise the answer is HTTP 403. Two addresses are exceptions: `/api/internal/query`, which only reads, and the Telegram webhook, which has its own secret.

This gate only checks the program that calls. The session and the role of the user are checked again in every route, query, and action.

The web application reaches the backend in two ways:

- **Pages and forms** use the adapters in `apps/web/src/backend/`. They call `/api/internal/query` (read data) and `/api/internal/action` (run an action). Only the names listed in `src/backend/queries.ts` and `src/backend/action-registry.ts` are possible.
- **Calls from the browser** to `/api/...` go through the relay in `apps/web/src/backend/relay.ts`. It only passes on a fixed list of addresses. `/api/ingest` and the two device addresses are not on that list, so they give HTTP 404 there. A request may have at most 64 KB; only the upload of a firmware image may have 1 MB plus 64 KB. If the backend does not answer within 20 seconds, the browser gets HTTP 503 with `Backend belum tersedia. Coba lagi beberapa saat.` (the backend is not available yet).

The relay never follows a redirect to another address, and it passes on only the headers that the backend needs. It takes the internet address of the visitor from Vercel. Anywhere else the backend sees `127.0.0.1` for every visitor, and the limits per address count for all of them together.

## Modules

| Module                    | Main content                                                                                                                                                                                                                                                                                         |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/features/monitoring` | Calculations (volume, status, remaining hours, reading the tank settings in a message), tidying up device messages, the registry of sites, tanks, and devices, storing readings, receiving device data, the readiness check, the CSV export, dashboard parts, maps, charts, and 3D pictures          |
| `src/features/devices`    | Device requests and their review, device keys, firmware packages for v1 and v2, activation, changing the firmware of an active device, remote settings, and remote updates                                                                                                                           |
| `src/features/auth`       | Accounts, sessions, roles, one-time codes for admins, CSRF (protection against actions that another website triggers), captcha, email, limits on the number of requests, audit log, and Telegram (linking, commands, messages to admins)                                                             |
| `src/features/helpdesk`   | The help window on the website and passing its messages on to a Telegram topic                                                                                                                                                                                                                       |
| `src/features/admin`      | Data maintenance: deleting readings and cleaning up test data                                                                                                                                                                                                                                        |
| `src/backend`             | The access rules, and the queries and actions for the web application                                                                                                                                                                                                                                |
| `src/components`          | The shared page frame (header, footer, menu, account pages), the UI kit, and the logo                                                                                                                                                                                                                |
| `src/lib`                 | General helpers: numbers and dates (`format.ts`), numbers (`math.ts`), safe HTML (`html.ts`), error messages that are safe to show, HTTP helpers in `src/lib/http/`, SMTP settings in `src/lib/email/`, the settings in `src/lib/config/`, and the shared database connection in `src/lib/database/` |

Inside a module, every kind of file has its own folder (ADR 0011):

- **pure logic** (without a database) and **view models** (data prepared for a page) in `domain/`, for example `tank-volume.ts`, `status.ts`, `normalize-reading.ts`, `dashboard-view-model.ts`;
- **services** (work that joins several steps) in `server/`, for example `monitoring/server/ingest-telemetry.ts` and `auth/server/auth-service.ts`;
- **repositories** (SQL queries) in `server/repositories/`;
- **screen parts** in `components/`. The web application uses them; they do not load a repository or a database connection (ESLint checks this).

```text
src/features/helpdesk/
├── components/          help button and window, and its small events
├── server/              helpdesk-service.ts (the entrance), notifications, answers from Telegram
│   └── repositories/    mysql-helpdesk-repository.ts
└── types/helpdesk.ts

src/features/auth/
├── components/          captcha window and its settings
├── domain/              checks of account forms, rules for the address after signing in, role names
├── server/              accounts, sessions, guards, CSRF, passwords, settings, email, captcha, Telegram,
│                        request limits, readiness; auth-service.ts (the entrance) and auth-flows/: signing in,
│                        registering, passwords, confirming an email address, sessions, Telegram
│   └── repositories/    mysql-auth-repository.ts (the entrance), request limits, schema check, and accounts/:
│                        users, sessions, user administration, access requests, one-time tokens, Telegram, audit
├── tests/
└── types/auth.ts

src/features/monitoring/
├── components/          dashboard, maps, charts, clock, refresh control and its interval, 3D pictures
├── data/                example data for the storage in memory
├── domain/              formulas for volume, status, and remaining hours, tidying up messages,
│                        5-minute summary, view models of the dashboard and tank pages, CSV export
├── server/              storage, registry, receiving device data, readiness check
│   └── repositories/    SQL for readings, the registry, and the database check
├── tests/
└── types/monitoring.ts

src/features/devices/
├── components/          colors of the request status
├── domain/              device-request.ts (checks, capacity, consumption, status names, first limits),
│                        firmware-catalog.ts, remote-maintenance.ts (the text between device and server)
├── server/              requests, creating a device from its first message, device keys, firmware packages v1
│                        and v2, package email, messages to admins, remote maintenance, stored firmware images
│   └── repositories/    mysql-device-request-repository.ts (the entrance), device-requests/ (SQL by task),
│                        remote-maintenance.ts, mysql-device-provisioning-repository.ts
└── tests/               also a snapshot of the firmware v1 package and tests with MySQL

src/features/admin/
├── domain/              sentences that an admin has to type to confirm
├── server/              deleting readings, cleaning up test data, resetting device data
│   └── repositories/    mysql-maintenance-repository.ts
└── tests/               also tests with MySQL of what exactly is deleted
```

The shared database connection is in `src/lib/database/mysql-connection.ts`, because all modules use it. Only repositories may use it (ESLint checks this).

`devices` uses data types and formulas of `monitoring` (tanks, sites, numbers). `monitoring/server/ingest-telemetry.ts` activates a device at its first message through the service of `devices`, not directly through its repository. An import from another module always uses the alias `@/features/<module>/...`; an import inside a module uses a relative path. ESLint refuses an alias that points to the own module.

A screen part that only one page uses is in the folder `_components/` next to its `page.tsx`, for example `apps/web/src/app/dashboard/tanks/[tankId]/_components/`. Because of the `_`, Next.js does not make a page address of it (_private folder_). Parts that several pages use stay in the `components/` folder of their module or in `src/components/`.

## Layers and their direction

The direction is laid down in ADR [0002](decisions/0002-one-repository-modular-monolith.md) and in detail in ADR [0011](decisions/0011-module-structure-and-layer-rules.md):

```text
apps/web/src/app (pages, server actions: thin)
    → apps/web/src/backend (adapters)
        → HTTP → src/app/api and src/backend (thin)
            → service of a module
                → repository (SQL)
                    → database connection
```

ESLint checks these rules, so `pnpm lint` and CI fail when one is broken (`eslint.config.mjs`):

- The web application imports only types from backend code. The build of the web application also fails when `mysql2`, `argon2`, or `nodemailer` gets into it (`scripts/check-web-boundary.mjs`).
- `src/app` does not import a repository, a database connection, or `mysql2`. This has been true since October 2026.
- A service in `server/` does not use the repository or the database connection of another module (rule 2 of ADR 0011). It imports the repositories of its own module with a short relative path, for example `./repositories/...`.
- A file in `domain/` does not use a database, `server/`, email, files, request data, the network, or settings. Pure logic exists in one place only.

Modules that belong only on the server (repositories, the database connection, services in `server/`, email, Telegram, sessions, CSRF, device keys, firmware packages, and secret settings) start with `import "server-only";`, as the Next.js guide for data security advises. When one of them gets into a browser component, the build fails and names the file that causes it. In the Vitest tests an empty module replaces this marker.

### Device requests in the code

The entrance is the service `src/features/devices/server/device-request-service.ts`. The form actions of users and admins, the queries of the web application, and the route for downloading a package all call it. The service passes the work on to the repository through `server/repositories/mysql-device-request-repository.ts`. The SQL itself is in `server/repositories/device-requests/`, divided by task:

| File                                                                       | Task                                                                                                                                                      |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `requests.ts`                                                              | Listing, creating, and reading requests, with row locks                                                                                                   |
| `review.ts`                                                                | Approving and rejecting a request, and withdrawing the access of a device                                                                                 |
| `packages.ts`                                                              | Recording the email, renewing the token, making a package again, and downloading it                                                                       |
| `activation.ts`                                                            | Checking the key and activating a device at its first message                                                                                             |
| `firmware-change.ts`, `firmware-status.ts`                                 | A new firmware package for an active device, and which firmware is installed or waiting                                                                   |
| `sensor-reference-change.ts`                                               | The sensor distance of a package that waits, until FTM takes it over together with the new key                                                            |
| `catalog.ts`, `registry.ts`, `package-queries.ts`, `package-generation.ts` | The catalog of hardware and templates, registry entries that are not active yet, package queries, building a package inside the transaction of the caller |
| `types.ts`, `row-mappers.ts`, `events.ts`, `shared.ts`                     | Types of rows and results, translating rows, recording events, and shared text handling                                                                   |

`index.ts` and the older entrance export the same functions and types by name. Every flow keeps using one transaction connection, including its row locks, commit, rollback, and the release of the connection. All repository files are marked `server-only`. Checking the account, CSRF, sending email, and refreshing the pages stay with the caller.

Other services with the same pattern:

- `src/features/auth/server/`: the audit log of accounts, profiles, and user management;
- `src/features/helpdesk/server/helpdesk-service.ts`: the routes of the help window;
- `src/features/admin/server/maintenance-service.ts`: data maintenance.

### Shape of the answers

Route handlers answer through `src/lib/http/json-response.ts`: `jsonOk` (`{ ok: true, data }`), `jsonError` (`{ ok: false, error }`), `jsonTooManyRequests` (429 with `Retry-After`), and `jsonCaughtError` (a safe message for a caught error). These addresses answer differently: `/api/ready`, `/api/dashboard/overview`, the two internal addresses for the web application, the downloads (firmware package, CSV), the two device addresses for maintenance (plain text and a part of a program), and the confirmation of an email address, which sends the browser on to the sign-in page. The [API contract](api-contract.md) describes them.

## Shared building blocks

### UI kit

The shared parts are in `src/components/ui/`:

| File                    | Content                                                                                                                                                                                                                                         |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `card.tsx`              | `Card`: the standard white card (`as` for `section`, `article`, or `div`)                                                                                                                                                                       |
| `form-fields.tsx`       | `TextField` and `NumberField` (unit inside the box, message of the server under the box), `Field` for any other control                                                                                                                         |
| `password-field.tsx`    | `PasswordField`: a password with a button to show it                                                                                                                                                                                            |
| `page-link.tsx`         | `PageLink`: the link between dashboard pages; it prepares the next page only when it is pointed at, touched, or focused                                                                                                                         |
| `form-action.ts`        | `keepInputs` (sends a form without clearing it) and `answerAlways` (turns a missing answer of the server into a message)                                                                                                                        |
| `action-menu.tsx`       | `ActionMenu`: rare or dangerous actions behind three dots; opens upward near the bottom of the screen                                                                                                                                           |
| `info-list.tsx`         | `InfoList`: names on the left, values on the right                                                                                                                                                                                              |
| `message.tsx`           | `ActionMessage` (result of an action in a dialog)                                                                                                                                                                                               |
| `button-class.ts`       | Classes for `<button>` and `<Link>`: `PRIMARY_BUTTON_CLASS` (the most important action), `SECONDARY_BUTTON_CLASS`, `LIGHT_BUTTON_CLASS` (on navy), `APPROVE_BUTTON_CLASS` and `REJECT_BUTTON_CLASS`, `BRAND_BLOCK_BUTTON_CLASS` (account pages) |
| `select-field.tsx`      | `SelectField`: the standard choice list with one arrow in a fixed place                                                                                                                                                                         |
| `segmented-control.tsx` | `SegmentedControl`: a row of choice buttons with a marker that moves                                                                                                                                                                            |
| `status-tone.ts`        | The map of status colors                                                                                                                                                                                                                        |

The test `ui-kit.test.tsx` makes sure that every part gives exactly the same HTML as the older markup.

Every new choice list (dropdown) uses `SelectField` instead of a plain `<select>`. The arrow of the browser is hidden (`appearance-none`) and replaced by one arrow, 16 px from the right edge and in the middle, so that it is in the same place in every browser.

Every page under `/dashboard` uses `DashboardPage` and `PageHeader` (`src/components/dashboard/dashboard-page.tsx`). The title of a page is the name of its menu item. Cards that stand side by side end at the same line: let the grid stretch them, and do not use `items-start`. A page may have one `BrandPanel` (navy with the red ribbon) for its most important part. A part that waits for someone is yellow, and a long list has a gray row with the names of its columns.

Links between pages under `/dashboard` use `PageLink`, not `Link` from Next.js. `Link` prepares every page whose link is on the screen, which was 22 requests for every opened dashboard. A component that runs in the browser must not import a module that uses Node.js, such as `node:crypto`: Next.js would add an imitation of more than 100 KB. `pnpm build:web` checks this.

Status colors (labels and dots) come from one map, `src/components/ui/status-tone.ts`: `success` green, `warning` yellow, `danger` red, `neutral` gray, `info` blue. The colors inside charts and decorations are not part of it.

### Account pages

The account pages (`/login`, `/forgot-password`, `/reset-password`, `/register`) use the shared frame in `src/components/auth/`:

| File                      | Content                                                                             |
| ------------------------- | ----------------------------------------------------------------------------------- |
| `auth-layout.tsx`         | `AuthLayout` (form on the left, brand panel on the right) and `AuthNote` (hint box) |
| `auth-content.ts`         | All texts of the four pages in one object                                           |
| `auth-brand-row.tsx`      | The company logos, which are also the link to the sign-in page                      |
| `auth-brand-panel.tsx`    | Photo, red waves, logo and name of FTM, and the slogan                              |
| `auth-photo.tsx`          | The background photo; only loaded on screens of 1024 px or more                     |
| `auth-form-classes.ts`    | Classes for labels, inputs, hints, buttons, and links of the forms                  |
| `auth-password-input.tsx` | Password input with a button to show or hide the text                               |
| `auth-notice.tsx`         | `AuthNotice` (message, `aria-live`) and `AuthError` (error, `role="alert"`)         |
| `auth-text-link.tsx`      | Red text link below the button of a form                                            |

The brand colors (`brand-*`) are in `apps/web/src/app/globals.css`. The sizes of the account pages use one scale (`--auth-u` of the class `.auth-scale`): a number in a class such as `h-[calc(58*var(--auth-u))]` is a pixel in the design of 1672 × 941, and on wide screens the scale follows the size of the window. Only the account pages use this scale. The font Figtree is loaded once for the whole application in `apps/web/src/app/app-font.ts` (with `next/font`, served from FTM's own server) and applied in `apps/web/src/app/layout.tsx`.

### Frame of the dashboard

All pages under `/dashboard` use one frame (menu on the left, header at the top). It is applied once, in `apps/web/src/app/dashboard/layout.tsx`. A page does not make its own header or menu.

| File in `src/components/dashboard/` | Content                                                                                         |
| ----------------------------------- | ----------------------------------------------------------------------------------------------- |
| `dashboard-navigation.ts`           | The only list of the menu: groups, items, icons, roles, and the addresses of subpages           |
| `dashboard-shell.tsx`               | The frame: menu, header, content; it can fold on wide screens and slides in on narrow ones      |
| `dashboard-sidebar.tsx`             | FTM logo, menu by group, fold button, help card                                                 |
| `dashboard-sidebar-waves.tsx`       | The red waves (SVG)                                                                             |
| `dashboard-topbar.tsx`              | The header: menu button, search, flag, bell, account menu                                       |
| `dashboard-search.tsx`              | Search for menu items and pages that fit the role                                               |
| `dashboard-notifications.tsx`       | The bell: a reminder about Telegram, and a note that the notification center is being developed |
| `dashboard-user-menu.tsx`           | The account button and its panel (profile, account security, sign out)                          |
| `dashboard-language-switch.tsx`     | The flags for Indonesian (active) and English (not available yet)                               |
| `dashboard-page.tsx`                | The width of a page, and its header with the title, the way back, and the buttons of that page  |
| `brand-panel.tsx`                   | The dark blue panel with the Telkom mark, at most one per page                                  |
| `dashboard-footer.tsx`              | The footer                                                                                      |
| `dashboard-route-loading.tsx`       | What a page shows while it loads                                                                |
| `dashboard-shell-content.ts`        | All texts of the frame in one object                                                            |
| `use-dashboard-popover.ts`          | The shared behavior of the panels in the header (click outside, Escape, change of page)         |

When a page fails, its `error.tsx` shows `src/components/ui/page-error.tsx`. When an address, a tank, or a request does not exist, `not-found.tsx` shows `src/components/ui/page-not-found.tsx`; without that file people see an English page of Next.js with no way back.

The roles of a menu item must be the same as the guard of its page on the server (`requirePageUser` or `requirePageAdmin` in `apps/web/src/backend/guards.ts`). The menu only hides links that a person may not open; the protection stays on the server. The active item follows from the address of the page: exactly the same as `href`, or starting with one of the `matchPrefixes`. The search in the header reads the same list, plus the pages for the profile and the account security. The height of the header is in the CSS variable `--dashboard-header-height` (`globals.css`), which pages that fill the screen also use.

### Helpers

Numbers and dates that users see are written through `src/lib/format.ts` (`formatNumber`, `formatDateTimeJakarta`, `formatDateTimeOrDash`, `formatRuntimeHour`). Pages, screen parts, emails, and Telegram messages use it.

Small helpers that used to be copied now exist once:

- `src/lib/math.ts`: `clamp`, `clampPercent`;
- `src/lib/html.ts`: `escapeHtml` for emails;
- `src/lib/email/smtp-config.ts`: `hasSmtpConfig`, `getSmtpPort`;
- `src/lib/http/request.ts`: `getRequestIp`, `getClientKey`, `getStringPayloadValue`;
- `src/lib/http/form-data.ts`: `getRequiredFormValue` for form actions;
- `src/lib/database/row-values.ts`: `toNumber`, `toBoolean` for repositories.

In the module `monitoring`, the calculation of the map tiles is in `components/map-tiles.ts`, the helpers of the view models in `domain/view-model-helpers.ts`, the calculation of a day on the screen (time zone Jakarta) in `domain/display-day.ts`, and the tank shape from a database column in `domain/tank-shape.ts`.

### Settings

All settings are read from two lists in `src/lib/config/`:

- `server-env.ts`: settings and secrets that only a server may read (database, email, keys, Telegram, account rules), in groups and with a short explanation;
- `public-env.ts`: three `NEXT_PUBLIC_*` values that the browser may see.

A value is read when it is used, just like reading `process.env` directly. ESLint (`no-restricted-properties`) refuses `process.env` outside these lists, except in tests. Both programs use the same lists, but the web application only gets the few values in `apps/web/.env.example`.

## Known deviations

These points were checked again on 22 December 2026. All of them wait for a decision of the owner, because tidying them up changes how something looks or behaves:

- The limits for the remaining hours are written in two places with different classes: `status.ts`, and `runtime-levels.ts` for the pages of a tank.
- The device request form uses examples for a site name, a town, and coordinates near the pilot. They are texts that users see (FTM-028).
- The technical names of the example data (`site-tph`, `tank-tph-main`, `demo-tph-01`) refer to a real location. They are used by the seed, the storage in memory, and tests; changing them also changes example addresses (FTM-028).
- `pnpm pilot:smoke` uses a device name with a pilot site code when `--device` and `PILOT_DEVICE_ID` are empty.
- The admin forms **Bersihkan semua data perangkat** (clean up all device data) and **Bersihkan pengajuan terpilih** (clean up the selected requests) were taken off the page in July 2026. The action `resetMonitoringDeviceDataAction`, its service, and the SQL behind it still exist, but nothing uses them.

### Files of more than 400 lines

The rule of the project: a file of more than about 400 lines needs a written reason, and a file of more than about 800 lines is split. On 22 December 2026 two files are above 800 lines and still have to be split: `devices/server/repositories/remote-maintenance.ts` (about 1,200 lines) and the main program of firmware v2 (about 930 lines). Names without a beginning are in `src/features/`; names that start with `dashboard/` are in `apps/web/src/app/`.

| File                                                                                                                                                                                                                                                                                                      | Why it is one file                                                                                                                                                                         |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `devices/domain/device-request.ts`                                                                                                                                                                                                                                                                        | Checks of a device request: `validateDeviceRequestDraft` (about 330 lines) checks all fields in order, and uses the formulas for capacity, consumption, and the request code               |
| `monitoring/domain/reading-tank-config.ts`                                                                                                                                                                                                                                                                | Reads the tank settings from a device message and compares them with the registry. Its behavior is part of device contract v1                                                              |
| `monitoring/domain/normalize-reading.ts`                                                                                                                                                                                                                                                                  | Tidies up one device message. The order of its steps is part of device contract v1                                                                                                         |
| `monitoring/server/ingest-telemetry.ts`, `devices/server/device-provisioning.ts`                                                                                                                                                                                                                          | Receiving data and creating a device automatically, step by step; also part of device contract v1                                                                                          |
| `devices/server/firmware-package.ts`                                                                                                                                                                                                                                                                      | One flow that builds a firmware package: templates, ZIP, and encryption. A snapshot test locks its output for v1                                                                           |
| `devices/domain/remote-maintenance.ts`, `devices/server/repositories/remote-maintenance.ts`                                                                                                                                                                                                               | Remote maintenance: the text that device and server exchange, and all its SQL                                                                                                              |
| `firmware/templates/solartank-esp8266-ultrasonic-v1/solar_tank_firmware.ino`                                                                                                                                                                                                                              | The template of firmware v1 is frozen                                                                                                                                                      |
| `firmware/templates/solartank-esp8266-ultrasonic-v2/`: `solar_tank_firmware.ino`, `remote_maintenance.h`, `remote_maintenance.ino`                                                                                                                                                                        | Firmware v2: the main program (measuring, serial commands, local page; Wi-Fi and sending are in `network_report.ino`), the tested rules of remote maintenance, and its steps on the device |
| `admin/server/repositories/mysql-maintenance-repository.ts`                                                                                                                                                                                                                                               | Four transactions of data maintenance. The order in which tables are emptied is safer to read in one place                                                                                 |
| `auth/server/repositories/accounts/user-admin.ts`, `devices/server/repositories/device-requests/packages.ts`, `devices/server/repositories/device-requests/firmware-change.ts`, `monitoring/server/repositories/mysql-reading-repository.ts`, `helpdesk/server/repositories/mysql-helpdesk-repository.ts` | Already split by task. Each function holds one query or one transaction                                                                                                                    |
| `monitoring/server/deployment-probes.ts`                                                                                                                                                                                                                                                                  | The list of checks for `/api/ready`. Each check is short and stands alone                                                                                                                  |
| `monitoring/domain/tank-detail-view-model.ts`, `monitoring/domain/simple-tank-detail-model.ts`, `monitoring/domain/dashboard-view-model.ts`                                                                                                                                                               | Pure view models: one function that builds the data and its small helpers, protected by tests                                                                                              |
| `scripts/apply-pilot-registry.mjs`, `scripts/smoke-pilot-ingest.mjs`, `scripts/firmware-compile.mjs`                                                                                                                                                                                                      | Independent scripts that `node` runs without a build, so they are one file on purpose                                                                                                      |
| `src/backend/actions/devices.ts`                                                                                                                                                                                                                                                                          | All form actions of one admin page. Each action is short                                                                                                                                   |
| `dashboard/detail/page.tsx`, `dashboard/ringkas/tanks/[tankId]/page.tsx`, `dashboard/tanks/[tankId]/page.tsx`, `dashboard/admin/users/page.tsx`                                                                                                                                                           | One page each, with long markup. Parts that are used again are already separate; splitting more makes sense when the look is reworked                                                      |
| `dashboard/devices/request/device-request-form.tsx`, `dashboard/admin/device-requests/[requestId]/_components/` (`request-actions.tsx`, `remote-maintenance.tsx`), `dashboard/admin/users/admin-action-controls.tsx`, `dashboard/account/security/security-panel.tsx`                                     | One interactive part each, with its state. Splitting waits until the look is reworked, so that nothing changes without a visual test                                                       |
| `monitoring/components/`: `simple-dashboard-cards.tsx`, `simple-tank-volume-chart.tsx`, `simple-dashboard-map.tsx`, `tank-3d/horizontal-cylinder-scene.tsx`                                                                                                                                               | The same reason as in the row above                                                                                                                                                        |

## How device data is received

```mermaid
sequenceDiagram
  participant D as Device
  participant R as /api/ingest
  participant I as ingestTelemetry
  participant DB as MySQL
  D->>R: POST JSON + X-Device-Id + X-Api-Key or X-Device-Key
  R->>DB: check the limit (120 per minute for each device and address)
  R->>I: name, key, content
  I->>DB: read the registry, compare the hash of the key
  I->>DB: activate a new device at its first message
  I->>I: tidy up, compare the tank settings with the registry
  I->>DB: one transaction: newest snapshot + 5-minute summary
  I->>DB: after a change of firmware: switch to the new key
  R-->>D: 201 (stored) or 400/401/403/404/429/500
```

- **Newest snapshot** (`monitoring_latest_readings`): one row for each device, always replaced by the message that arrived last. The pages show it as the present state.
- **5-minute summary** (`monitoring_readings`): one row for each device and each 5 minutes, with the running average, the lowest and highest value, and the number of readings. The time **when the server received** a message decides its 5 minutes. The charts and the export use it.
- The tank settings in a message are compared with the registry. When they differ too much, the numbers of the device are ignored, and the server calculates them again with the registry.

This format is **device contract v1**. It is frozen (see the [API contract](api-contract.md) and [ADR 0006](decisions/0006-versioned-device-contract.md)).

## How a new device is installed

1. A staff member fills in the request form (site, size of the tank, load of the generator).
2. The server calculates the capacity and an estimate of the consumption, and stores the request.
3. An admin approves. The package gets the newest firmware that fits the device. In one transaction with row locks, the server creates the site, the tank, and the device (not active yet), the key of the device, and the firmware package as a ZIP file, which is stored encrypted.
4. A download link with a token goes to the email address of the staff member. It is limited in time and in the number of downloads.
5. The staff member fills in the Wi-Fi network, compiles the firmware, and uploads it to the device.
6. The first message with the right key activates the site, the tank, and the device.

## How an active device is changed

These two flows are new in release 0.5.0 and only work with firmware v2. On 22 December 2026 one real ESP8266 took over new settings from a test server and installed one remote update. Moving a device from firmware v1 to v2 with a new package is not yet proven on real hardware. [Firmware v2](firmware-v2.md) describes them completely.

- **Changing the firmware.** An admin prepares a new package for an active device. Its name and history stay. The old key keeps working until the first message with the new key has been stored; after that the old key is refused, and the expected interval becomes the one of the new firmware. An admin can correct the sensor distance in the same step; FTM starts to use the new number together with the new key.
- **Remote maintenance.** The device checks in at `/api/device-maintenance/check-in`, reports its program and settings, and may get an order: three settings, or a new program for exactly this device. It loads the program piece by piece from `/api/device-maintenance/firmware` and only installs it when its signature is valid. On the website the state only changes after the device has confirmed it.

## Access and roles

- Pages under `/dashboard` need a signed-in session. `apps/web/src/proxy.ts` sends a visitor without a session cookie to `/login`. Each page then checks the session and the role with the backend.
- The role `admin` opens the technical analysis, the technical tank page, the review of device requests, the user management, and the audit log. The role `user` opens the dashboard, the simple tank page, device requests, the profile, and the account security.
- All active accounts see all sites. There is no limit per site yet ([ADR 0009](decisions/0009-access-per-site.md)).

## Storage in memory for development

With `SOLAR_TANK_STORAGE_DRIVER="memory"` the registry and the readings are kept in the memory of the program, together with example data. This mode is only for trying the public pages and receiving data. Signing in and the dashboard need MySQL.

## Tools outside the application

The scripts in `scripts/` (pilot registry, smoke test, backup, creating an admin) run in a terminal and write to whatever database or address is set at that moment. [Put FTM online](deployment.md) and [Back up the database](database-backup.md) show how to use them. The version of this document from before 25 October 2026 is still in the Git history.

## Design principles

- Devices and the dashboard only meet through the API.
- Operational formulas are in the domain folders, not in screen parts.
- Client components (parts that run in the browser) are kept small and only exist for interaction, such as the automatic refresh, the clock, the maps, and forms.
- There are no credentials and no operational data in the repository.
- Nobody claims that FTM is ready for production before it is proven.

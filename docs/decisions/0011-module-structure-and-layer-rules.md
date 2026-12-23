# ADR 0011 — Structure of the modules and layer rules

**English** | [Bahasa Indonesia](../id/decisions/0011-struktur-modul-dan-aturan-lapisan.md)

- **Status:** Accepted
- **Date:** 2026-10-25 (accepted; last update 2026-12-22)
- **Owner of the decision:** the maintainer of the repository
- **Related:** [ADR 0002](0002-one-repository-modular-monolith.md), [architecture](../architecture.md), [index of decisions](README.md)

## Context

- ADR 0002 decided on one Next.js application divided into modules, but not yet on the shape of the folders, the entrance of a module, and rules that can be checked automatically.
- On 25 October 2026 there are three modules in `src/features/`: `auth`, `monitoring`, and `helpdesk`. Almost all files with logic are in one folder `lib/` for each module, so pure logic, services, and SQL queries are mixed.
- 13 files in `src/app` (pages, server actions, route handlers) call functions of SQL repositories directly. As a result, the logic of the work is spread over the pages and is hard to test without a database.
- The module `monitoring` also contains the device requests, the firmware packages, and the actions for data maintenance. These three have other responsibilities than watching the content of a tank.
- Reading environment variables (16 files) and building JSON answers (23 route handlers) is written in many places.

## Decision

### List of modules

| Module       | Responsibility                                                                                                                                | State on 25 Oct 2026                          |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `monitoring` | Device readings, volume, status, remaining hours of the generator, registry of sites/tanks/devices, receiving data (`/api/ingest`), dashboard | Exists (still contains `devices` and `admin`) |
| `devices`    | Device requests, approval, device keys, firmware packages, download tokens, activation at the first message                                   | Taken out of `monitoring`                     |
| `auth`       | Accounts, sessions, roles, one-time codes, CSRF, request limits, audit, Telegram (linking and commands)                                       | Exists                                        |
| `helpdesk`   | Help on the website and passing it on to Telegram                                                                                             | Exists                                        |
| `admin`      | Actions for data maintenance (resetting readings, cleaning up test data)                                                                      | Taken out of `monitoring`                     |

Shared parts:

- `src/components/` for the shared page frame, and `src/components/ui/` for the UI kit (made in the work package for the UI kit);
- `src/lib/` for helpers that several modules use, including the configuration module (`src/lib/config/`) and the helpers for HTTP answers (`src/lib/http/`).

### Shape of the folders in every module

```text
src/features/<module>/
├── components/      what is shown (server components and client components)
├── domain/          pure logic without I/O: formulas, rules, validation, view models
├── server/          services (use cases): the only entrance to the data for src/app
│   └── repositories/   SQL queries (mysql-*-repository.ts)
├── types/           data types that are shared
└── tests/           unit and characterization tests; database tests *.integration.test.ts
```

The present `lib/` folders are moved into this shape **module by module**, one pull request for each module, in the order `monitoring` → `devices` → `auth` → `helpdesk` → `admin`. Moving files and changing logic are never mixed in one commit. Until the move is finished, the layer rules below recognize the layers by file name: `mysql-*-repository.ts`, `*-repository.ts`, and `mysql-connection.ts` are the repository layer.

### Direction of the dependencies

```text
src/app (pages, route handlers, server actions — thin)
    → server/  services of a module
        → server/repositories/  SQL
            → database connection
domain/ may be used by everyone; domain/ uses nothing but domain/ and types/
```

The rules:

1. `src/app` does not import a repository or the database connection. It gets data through the services in `server/` of the module.
2. A service may call the repositories of its own module and the services of other modules. A service does not call the repository of another module.
3. `domain/` does no I/O (database, network, files, or the system time, unless the time is passed in as a parameter).
4. A client component (`"use client"`) does not import `server/` or a repository.
5. A service may be a thin wrapper around a repository when the work really is simple. Work with several steps (for example approving a request, sending an email, and then recording that it was sent) is moved from the server action to a service in a later work package, after its tests exist.

### Names

- File names and identifiers are in English, and files use kebab-case (words with hyphens).
- Services: `<topic>-service.ts`. Repositories: `mysql-<topic>-repository.ts`.
- Text that users see is in Indonesian.
- Functions of a service are named after what the user does (for example `listDeviceRequestsForAdmin`), and not after a table.

### How the rules are enforced

ESLint enforces rule 1 with `no-restricted-imports` for the files in `src/app`. The other rules are added to ESLint each time a module has been moved into the folder shape above. No additional architecture framework is used.

## Options that were considered

### Move all files into the new folder shape at once

- Advantages: the structure is tidy after a single step.
- Disadvantages: hundreds of imports change at the same time, the diff is hard to review, and it may collide with other work.
- Result: not chosen.

### Only rules for file names, without a folder `server/`

- Advantages: no files are moved.
- Disadvantages: the borders of the layers stay hard to see for newcomers, and the ESLint rules depend on patterns in the names.
- Result: only used during the transition.

### First the entrance through services, then the folders module by module (chosen)

- Advantages: the behavior stays the same, every small step can be proven, and the rules can be enforced right away.
- Disadvantages: during the transition there are two styles (`lib/` and the new folder shape).
- Result: chosen.

## Consequences

- `src/app` becomes thin and depends on services, so the work can be tested without opening a page.
- Taking `devices` and `admin` out of `monitoring` makes it easier to split large files such as `mysql-device-request-repository.ts`.
- During the transition, developers have to read this ADR to know which file belongs to which layer.

## Risks and how to reduce them

- Risk: moving files changes the behavior by accident, or brings server code into the bundle for the browser.
  - Reduced by: pure moves (without logic) module by module; unit tests, integration tests with MySQL, a strict comparison of API answers, and screenshots from before and after; a comparison of the list of routes that the build makes.
- Risk: a service that only passes a call on is seen as bureaucracy.
  - Reduced by: thin wrappers are allowed and honestly called that; their benefit is one entrance that can be tested and that ESLint can check.

## When to look at it again

It is reviewed when a new module is added, when a second application uses the same modules (the trigger for a monorepo in ADR 0002), or when the ESLint rules need exceptions too often.

## Updates

This part records what happened after the decision was accepted. The content of the decision above is not changed.

### 25 October 2026 — rule 1 is reached, the helper for HTTP answers is cancelled

- **Rule 1 is reached and checked automatically.** All direct callers in `src/app` now use the services of the modules (#36, #38, #39, #40). ESLint `no-restricted-imports` now refuses an import of a repository, the database connection, or `mysql2` from `src/app` (#41).
- **Rule 4 is stronger.** 38 modules that belong only on the server are marked with `import "server-only";`. The build fails when such a module is imported into browser code (#42).
- **The configuration module exists.** `src/lib/config/server-env.ts` and `public-env.ts` are the only places that read environment variables; ESLint refuses `process.env` outside these lists and the tests (#43).
- **The helper for HTTP answers (`src/lib/http/`) is not made.** All 24 route handlers already use `NextResponse.json` of Next.js with the form `{ ok, data }` or `{ ok: false, error }`. Wrapping it in a function of our own adds no safety or clarity, but one more layer to learn. The form of the answers is guarded by characterization tests of the routes and by comparing API answers. This decision is reviewed when the answers of the routes start to differ in form.

### 26 October 2026 — correction: the helper for HTTP answers is made

The cancellation in the update before was a mistake and is corrected here. A closer look showed real repetition in the route handlers: the 429 answer with `Retry-After` was written again in 11 routes, the pattern "catch an error and answer with a safe message" in 10 routes, and the style `Response.json` was mixed with `NextResponse.json`. The work plan for the foundation also asks for one helper for JSON answers.

`src/lib/http/json-response.ts` now offers `jsonOk`, `jsonError`, `jsonTooManyRequests`, and `jsonCaughtError`. The status, the JSON content, and the headers stay exactly the same. Routes whose answer has another form (`/api/ready`, `/api/dashboard/overview`, and the download of a firmware package) keep using `Response.json` / `NextResponse.json` directly.

### 26 October 2026 — the modules helpdesk and auth are moved

The modules `helpdesk` (#46) and `auth` (#47) use the folder shape above. The order differs from the plan (monitoring first), because the module `monitoring` waits for the splitting of the device repository, which is in progress. ESLint now also checks rule 2 (a service does not use the repository of another module) and rule 3 (`domain/` without I/O).

### 27 October 2026 — all modules use the folder shape

The modules `monitoring` (#53), `devices` (#54), and `admin` follow helpdesk and auth. There is no `lib/` folder inside a module anymore. The shared database connection moves to `src/lib/database/mysql-connection.ts`, and only repositories may use it. An import from another module uses the alias `@/features/<module>/...`.

The written exceptions that remain in `eslint.config.mjs` (services that still run SQL themselves): `auth/server/rate-limit.ts`, `auth/server/admin-telegram-notifications.ts`, `devices/server/device-provisioning.ts`, and `monitoring/server/deployment-probes.ts`, which tests the database connection on purpose.

### 27 October 2026 — the exceptions for SQL in services are removed

The SQL that services still ran themselves is moved to repositories, so all services now follow rule 2 without exceptions:

- rate limit → `auth/server/repositories/mysql-rate-limit-repository.ts`;
- the list of Telegram chats of admins and the check of the unique Telegram index → `auth/server/repositories/accounts/telegram.ts`. The module `monitoring` calls this check through the service `auth/server/auth-readiness.ts`, because the table `auth_users` belongs to the module `auth`;
- storing devices that are created automatically → `devices/server/repositories/mysql-device-provisioning-repository.ts`;
- the check of the database connection for `/api/ready` → `monitoring/server/repositories/mysql-health-repository.ts`.

The SQL text and the order of the steps do not change. Before the move, the rate limit and the automatic creation of devices first got integration tests with MySQL.

### 28 October 2026 — ESLint checks the imports inside a module

An import inside one module uses a relative path, while the alias `@/features/<module>/...` is only for other modules. ESLint now checks this rule (`no-restricted-syntax`, one block for each module), so that it does not overwrite the options of `no-restricted-imports` for the layer rules.

### 29 October 2026 — the check of the Telegram schema has a repository of its own

The check of the unique Telegram index for `/api/ready` moves from `auth/server/repositories/accounts/telegram.ts` to `auth/server/repositories/mysql-auth-schema-repository.ts`, and `auth-readiness.ts` imports it directly from that file. The reason: through the entrance `mysql-auth-repository.ts`, this check also loaded the complete account repository with the crypto module of the accounts (`argon2`). Because of that, the route `/api/health` (which loads the same module with the checks) carried `argon2` in its serverless package, although it did not before the move of 27 October. The SQL text and the answer of `/api/ready` do not change.

### 31 October 2026 — gaps in the layer rules are closed

Negative tests showed that ESLint missed a few paths, although no code used them. It now also refuses: dynamic `import()` and `require()` of a repository or the database connection from `src/app`; components (`src/features/*/components`, `src/components`) that import a repository or the database connection; services that import a subfolder of the repositories of another module; `globalThis.process` outside the lists of settings; and `fetch`, `XMLHttpRequest`, `WebSocket`, `node:http`, `node:https`, and `node:net` in `domain/`. `node:crypto` stays allowed in `domain/`, because making a random number is not I/O.

### 22 December 2026 — the pages are in a program of their own

Since 20 December 2026 FTM runs as two programs (#132, on the branch `dev`; see [ADR 0002](0002-one-repository-modular-monolith.md#update-of-22-december-2026)). For the layers this means:

- The pages and server actions are in `apps/web/src/app`. They get and change data through the adapters in `apps/web/src/backend`, which call the backend over HTTP. ESLint only lets the web application import types from backend code, and its build fails when `mysql2`, `argon2`, or `nodemailer` gets into it.
- `src/app` only contains the route handlers of the backend API. The queries and actions for the web application are in `src/backend`.
- The five rules above still apply to the backend, and the modules in `src/features/` keep their folder shape.

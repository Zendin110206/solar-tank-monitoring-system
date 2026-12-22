# Working rules for contributors and coding tools

**English** | [Bahasa Indonesia](docs/id/AGENTS.md)

This file sums up the technical rules for everyone who changes this repository, including automatic coding tools. The full explanation is in [CONTRIBUTING.md](CONTRIBUTING.md) and in [docs/architecture.md](docs/architecture.md) (in Indonesian).

## The project in short

FTM (Fuel Tank Management) shows how much diesel is left in the tanks of backup generators in telephone exchange buildings (STO). An ESP8266 device sends its data to `POST /api/ingest`. An application written with Next.js, TypeScript, and MySQL stores the data and shows it. FTM is an operational pilot that people use.

There is one code base, and it runs as two programs: the backend API in the main folder, and the web application in `apps/web`.

## Commands

```text
pnpm install --frozen-lockfile
pnpm dev:backend         # backend API for development, http://127.0.0.1:3001
pnpm dev:web             # web application for development, http://localhost:3000
pnpm format              # format all files (Prettier)
pnpm check               # format:check + typecheck + lint + test + build + build:web (must pass)
pnpm typecheck | pnpm lint | pnpm test | pnpm build | pnpm build:web
pnpm test:integration    # needs FTM_TEST_MYSQL_URL for a local MySQL server (localhost only)
pnpm audit --prod
git diff --check
docker compose -f deploy/local/compose.yaml up -d   # local MySQL and mail catcher
```

Use Node.js 24 and pnpm 9.15.3. The documentation of the installed Next.js version is in `node_modules/next/dist/docs/`; rely on it, not on your memory of another version.

## Structure

- `apps/web/` — the web application: pages and server actions in `src/app/`, the adapters and the relay to the backend in `src/backend/`, images in `public/`. It contains no database code.
- `src/app/api/` — the route handlers (`**/route.ts`) of the backend API. They are kept thin.
- `src/backend/` — the access rules of the backend, and the queries and actions that the web application calls.
- `src/features/<module>/` — `monitoring`, `devices`, `admin`, `auth`, `helpdesk`. The folders (ADR 0011) are `components/`, `domain/` (pure logic), `server/` (services), `server/repositories/` (SQL), `types/`, and `tests/`. An import from another module uses the alias `@/features/<module>/...`; an import inside a module uses a relative path (ESLint checks this). The shared database connection is in `src/lib/database/`, and only repositories use it.
- `src/components/` — the shared page frame and the UI kit.
- `database/migrations/` — the MySQL migrations in order; `database/seeds/` — invented example data.
- `firmware/templates/` — the firmware templates: v1 (frozen) and v2.
- `scripts/` — migrations, the simulator, and tools for the operation.
- `docs/` — documentation; decisions are in `docs/decisions/`. English is the main version, and the Indonesian version in `docs/id/` is just as complete (README: `README.id.md`). Both are changed in the same pull request.

## Layer rules

```text
apps/web/src/app → apps/web/src/backend → HTTP → src/app/api
src/app/api → service of a module → repository (SQL) → database connection
```

- Pages, route handlers, server actions, and components do not load a repository, a database connection, or `mysql2`, not even through `import()` or `require()`. ESLint checks this rule. The backend gets its data through the services in `server/` of a module.
- The web application calls the backend through `apps/web/src/backend/`. It may only import types from backend code. ESLint checks this rule, and `pnpm build:web` checks that no backend library got in.
- The operational formulas (volume, status, remaining hours of the generator, consumption) are in one place only, without input or output, and they have tests.
- A service in `server/` only uses the repositories of its own module (with a short relative path). It reaches the data of another module through the service of that module. ESLint checks this rule.
- A client component does not import code that belongs only on the server.
- New screens use the UI kit in `src/components/ui/` (`Card`, `StatusPill`, `FormErrorMessage`, `ActionMessage`, `SelectField`, the button classes) before you write your own markup.
- Every choice list (dropdown) uses `SelectField` instead of a plain `<select>`, so that the arrow is always in the same place. Some older forms still have a plain one.
- The account pages (signing in, forgotten and new password, access request) use the shared frame and texts in `src/components/auth/`; change the texts in `auth-content.ts`.
- A dashboard page does not make its own header or menu. Add a new menu item in `src/components/dashboard/dashboard-navigation.ts`, with the same roles as the guard of that page on the server.
- Status colors use `STATUS_BADGE_CLASS` and `STATUS_DOT_CLASS` from `src/components/ui/status-tone.ts`, not color classes written again.
- Numbers and dates that users see are written through `src/lib/format.ts`; do not make a new `Intl.NumberFormat` or date format in a page.
- Before you write a small helper (limits of a number, escaping HTML, the IP address of a client, form fields), look in `src/lib/` first; do not copy a function that already exists.
- A route handler answers with JSON through `src/lib/http/json-response.ts` (`jsonOk`, `jsonError`, `jsonTooManyRequests`, `jsonCaughtError`), so that the shape `{ ok, data | error }` is always the same.
- A module that uses the database, email, files, an outside network, secrets, or data of a request (cookies or headers) starts with `import "server-only";`. The build fails when such a module gets into a browser component.
- Settings (environment variables) are read through `serverEnv` or `publicEnv` in `src/lib/config/`, not from `process.env` directly. Register a new variable there with a short explanation, and put an example value in `.env.example`.
- Code is written in English. Text that users see, and comments in the code, are in Indonesian.

## Behavior rules

- **No new features and no changed behavior**, unless the task names that change explicitly. A cleanup of the code keeps the numbers, statuses, messages, API answers, emails, Telegram messages, and the look.
- **Device contract v1 is frozen**: the path `/api/ingest`, the headers (`X-Device-Id`, `X-Api-Key`, `X-Device-Key`, `X-Provisioning-Key`), the way the content is read, the result of the validation, the status codes, the content of the answers, and the firmware packages that FTM creates.
- Write the tests before a cleanup. Tests must not be deleted, skipped, or weakened to make them pass. A test that locks a wrong behavior has a name that says so.
- Write down an inconsistency that you find; do not repair it silently.
- The existing migrations (001–011) are not changed; a change of the structure uses a new migration.

## Git

- Start a branch from the newest `origin/dev`, open the pull request into `dev`, and merge with a squash merge.
- `main` is production and only receives releases that the owner of the repository has approved. There is no direct push to `main` or `dev`.
- The format of a commit message and of a pull request title is `type(scope): description` (English, lowercase, no period, a title of at most 100 characters). The body of a commit, the text of a pull request, and its comments are written in English and then in Indonesian, with the same content.
- There is no _force push_, no rewriting of history, and no skipping of checks (`--no-verify`).
- Do not change, delete, or overwrite a branch, a worktree, or a change that is not your own.

## Not allowed

- Opening, copying, or showing the content of `.env.local` or of any secret.
- Running a migration, a seed, a script, or the application against a production database.
- Sending requests to a production address, putting a new version online, or changing the settings of the hosting, the database, or GitHub.
- Sending an email or a Telegram message to a real person from a development environment.
- Putting a secret, personal data, the code of a real site, coordinates, a path on your computer, or local working notes into the repository.

## Built-in rules of Next.js

The block below contains the official rules of Next.js for coding tools. `next dev` creates and updates it by itself (the option `agentRules`, active since Next.js 16.3), so that these tools read the documentation of the installed Next.js version. Do not change anything between the markers `BEGIN` and `END` by hand.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

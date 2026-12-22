# Contributing to FTM

**English** | [Bahasa Indonesia](docs/id/CONTRIBUTING.md)

This guide keeps every change clear, safe for the pilot that is running, easy to review, and out of the way of other people's work.

**You may write issues and pull requests in English or in Indonesian.** If you are not part of the team, one language is enough. Only the title of a pull request has to be in English, because it becomes the title of the commit. When the pull request is merged, the person who merges it writes the final commit message in both languages. The forms for issues are in Indonesian; [SUPPORT.md](SUPPORT.md) explains every field in English.

## Basic rules

1. **`main` is production.** It holds the released version, the one that is meant for the pilot and the field team. Treat every commit on `main` as one that real people use right away. `main` only receives releases from `dev` that the owner of the repository has approved.
2. **All work goes through a pull request into `dev`.** Nobody commits directly to `dev` or `main`.
3. **One change, one purpose.** Do not mix formatting, renaming, and changes of the logic in one commit.
4. **Behavior does not change by accident.** A cleanup of the code (_refactor_) or a newer version of a library has to prove that numbers, statuses, messages, API answers, and the look of the pages stay the same.
5. **Device contract v1 is frozen.** The address `/api/ingest`, the headers, the content of a reading, the status codes, the content of the answers, and the firmware v1 packages must not change. The installed devices cannot be updated over the internet.
6. **Read the whole diff before you commit.** The diff is the list of all lines you changed.
7. **Shared history is not rewritten.** There is no _force push_.

## Set up the repository

```sh
git clone --branch dev https://github.com/Zendin110206/solar-tank-monitoring-system.git
cd solar-tank-monitoring-system
corepack enable
pnpm install --frozen-lockfile
pnpm check
```

On Windows, `corepack enable` needs a terminal that was opened as Administrator. Without that right, skip the command and install pnpm with `npm install -g pnpm@9.15.3`.

To run the application with a local database, follow [Run it locally](README.md#run-it-locally) in the README. The computer of a developer is **never** pointed at a production database or a production address.

## Daily workflow

1. Get the newest state: `git fetch origin`.
2. Create a branch from the newest `dev`:

   ```sh
   git switch -c docs/example-change origin/dev
   ```

   When several people or tools work on one computer at the same time, use `git worktree` (a separate working folder for each branch), so that their changes do not overwrite each other:

   ```sh
   git worktree add ../ftm-example -b docs/example-change origin/dev
   ```

3. Make the change in small, clear commits.
4. Before you push, get the newest `dev` and put your branch on top of it:

   ```sh
   git fetch origin
   git rebase origin/dev
   ```

5. Run the [checks before you push](#checks-before-you-push).
6. Push the branch and open a pull request into `dev`.
7. After the automatic checks have passed and the review is finished, the pull request is merged with a **squash merge** (all commits become one, with the title of the pull request), and the branch is deleted.

**No write access to this repository?** Make a [fork](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/working-with-forks/fork-a-repo) (your own copy on GitHub), push your branch there, and open the pull request from your fork into `dev`. For your first pull request, a maintainer has to start the automatic checks.

## Branch names

Lowercase letters and hyphens. The name starts with the type of the change:

```text
feat/device-request
fix/review-scroll-on-phones
docs/local-setup
test/ingest-contract
refactor/monitoring-module
chore/local-stack
ci/dependency-audit
```

## Commit messages

```text
type(scope): description
```

Since 22 December 2026 commit messages are written in two languages, so that English and Indonesian readers can understand them. Older commits are not rewritten.

- `type` and `scope` are English words in lowercase. A `scope` of more than one word uses hyphens.
- The **title** is in English only: short, easy, lowercase, without a period at the end, and without abbreviations that a newcomer cannot guess.
- The **body** says what changes and **why**: one to three easy English sentences, an empty line, and then the same in Indonesian.
- The title has at most 100 characters. So does every line of the body.
- Do not start a line of the body with a pattern like `Word:`, because commitlint reads that as a footer.
- commitlint checks the format automatically (`.commitlintrc.json`).

| Type       | Used for                                      |
| ---------- | --------------------------------------------- |
| `feat`     | A new ability for users                       |
| `fix`      | A correction of wrong behavior                |
| `perf`     | Better performance                            |
| `refactor` | A cleanup of the code that keeps the behavior |
| `test`     | Tests                                         |
| `docs`     | Documentation                                 |
| `style`    | Code formatting that keeps the meaning        |
| `build`    | The build process and the libraries           |
| `ci`       | The automatic checks on GitHub                |
| `chore`    | Other maintenance (configuration, tools)      |
| `revert`   | Undoing an earlier commit                     |

Scopes in use: `ingest`, `monitoring`, `devices`, `firmware`, `auth`, `helpdesk`, `admin`, `ui`, `db`, `deps`, `config`, `ci`, `docs`, `repo`.

Examples of titles:

```text
docs(repo): explain how to run the app locally
test(ingest): lock the answer for a wrong device key
refactor(monitoring): move the history query to the module service
fix(ui): repair scrolling of the device review on small screens
```

Example of a complete message:

```text
docs(repo): explain how to run the app locally

New readers could not start FTM without help. The steps now work from start to finish.

Pembaca baru tidak bisa menyalakan FTM tanpa bantuan. Langkahnya sekarang berhasil dari awal
sampai akhir.
```

Avoid titles such as `update`, `revision`, `try again`, or `fix again`.

## Checks before you push

```sh
pnpm format         # format all files with Prettier
pnpm check          # format, documents, TypeScript types, code rules, tests, and both builds
pnpm audit --prod   # known security holes in the libraries that the application uses
git diff --check    # stray spaces and leftovers of a merge conflict
git status
```

GitHub Actions (the automatic checks on GitHub) runs `pnpm check` again for every pull request into `dev` and `main`. It also runs the integration tests, checks the format of the title, and runs `pnpm audit --prod`: a security hole of the level high or critical in a production library makes the check fail. All four must pass before a pull request can be merged. The tests of firmware v2 run as well.

### Tests

- `pnpm test`: unit tests and characterization tests. A characterization test locks the behavior as it is today, including behavior that is known to need a correction. Its name then says `mempertahankan perilaku saat ini` (keeps the present behavior) and, if there is one, the number of the finding, for example `FTM-010`.

  With little free memory, fewer files run at the same time; all tests still run. If they still stop with `Failed to start forks worker`, choose a smaller number yourself. In PowerShell: `$env:VITEST_MAX_WORKERS="2"`. On macOS or Linux: `export VITEST_MAX_WORKERS=2`.

- `pnpm test:integration`: tests with a real MySQL server. Every test file creates a temporary database, applies all migrations, and deletes the database at the end. These tests only accept a MySQL server on your own computer (`localhost` or `127.0.0.1`).

  In PowerShell:

  ```powershell
  docker compose -f deploy/local/compose.yaml up -d --wait
  $env:FTM_TEST_MYSQL_URL="mysql://root:ftm-local-root@127.0.0.1:3307"
  pnpm test:integration
  ```

  In a terminal on macOS or Linux:

  ```sh
  docker compose -f deploy/local/compose.yaml up -d --wait
  export FTM_TEST_MYSQL_URL="mysql://root:ftm-local-root@127.0.0.1:3307"
  pnpm test:integration
  ```

  On GitHub the job `Integration tests (MySQL)` runs them automatically.

- Tests must not be deleted, skipped, or weakened to make them pass. When a behavior really changes on purpose, change its characterization test in the same pull request and explain the reason.

### Automatic Git hooks

`pnpm install` also installs Git hooks through lefthook (a tool that runs checks by itself when you commit and push):

- before a commit: Prettier checks the format and ESLint checks the code rules of the files that you staged with `git add`;
- when you write the commit message: commitlint checks the format `type(scope): description`;
- before a push: `pnpm typecheck` and `pnpm test`.

In a second clone on the same computer, pnpm reuses the result of the first installation, so the hooks are not installed by themselves. If they are missing (there is no `pre-commit` in `.git/hooks`), run `pnpm exec lefthook install`. Do not skip the hooks with `--no-verify`; repair what makes them fail.

Make sure that nothing of this gets into a commit:

- a real `.env` file, a password, a token, a device key, or a certificate;
- production data, a backup, or a CSV export;
- personal data, the code of a real site, or coordinates;
- local working notes, a path on your computer, or a screenshot with internal data.

## Pull requests

The title of a pull request follows the same format and language as the title of a commit (English). The text is written completely twice: a part `## English`, and then a part `## Bahasa Indonesia` with the same content and the same detail. Use very easy words, so that people who do not program understand it too. Comments on a pull request are also written in English and then in Indonesian. If you are not part of the team, one of the two languages is enough.

Use the structure of the [pull request template](.github/pull_request_template.md) for both parts. Explain:

- what changes and why;
- what you left unchanged on purpose;
- **proof that the behavior is the same** for a cleanup of the code or a newer version of a library: tests, a comparison of API answers, and screenshots of the affected pages at a width of 1440, 820, and 390 px;
- how you checked the change, with the result;
- the effect on the device contract, the database, security, and production.

Explain technical terms in a few words where they appear.

### Pull requests into `main`

`main` only accepts release pull requests from the branch `dev` of this repository. The CI job `Release source branch` makes a pull request into `main` fail when it comes from another branch or from a fork.

Dependabot (the GitHub tool that proposes newer versions of libraries) opens **security** updates against the default branch of the repository (`main`), not against `dev`. The setting `target-branch: dev` in `.github/dependabot.yml` only applies to normal version updates. Do not merge a security pull request like that. Make the change again in a new branch from `dev` (raise the version of the same package, update `pnpm-lock.yaml`, run the checks), open a pull request into `dev`, and then close the pull request of Dependabot with a link to the new one.

## New libraries

Before you add a package:

1. make sure that Next.js, React, or a package that is already here cannot do the job;
2. check how it is maintained, its license, and its security history;
3. make sure that it works with Node.js 24 (the version in `.nvmrc`);
4. use pnpm and update `pnpm-lock.yaml`;
5. write the reason in the pull request.

Libraries are updated in groups, with one pull request for each group. Before you move to a new major version, read the release notes of the package.

Dependabot opens minor and patch updates in two groups: libraries for development (`dev-minor-and-patch`) and libraries for production (`prod-minor-and-patch`). The production group changes the application that the pilot uses, so it is only merged after proof that the behavior is the same. Dependabot reads these settings from the branch `main`, so a change to them takes effect after a release.

`pnpm.overrides` in `package.json` forces safe versions of indirect packages (packages that other packages bring along):

- Indirect packages of Next.js: `browserslist`, `baseline-browser-mapping`, and `source-map-js`. On 31 October 2026 the version ranges of Next.js already chose safe versions without being forced, so these can be removed the next time Next.js is updated, after a check with `pnpm audit --prod`.
- Indirect packages of the development tools (8 November 2026): `postcss` (used by Tailwind during the build), `js-yaml`, `brace-expansion`, `minimatch`, and `zod`. Each entry only replaces versions that still have the hole with the first repaired version, so newer versions are not held back. `minimatch` 10 is forced to 11, because the repair only exists in 11; the code rules still pass with that version.
- Indirect packages of both kinds (20 December 2026): `cross-spawn`, which argon2 and ESLint bring along, and `semver`, which Next.js and the development tools bring along. `cross-spawn` goes to 7.1.2 and not to 7.1.1, because 7.1.1 breaks a fresh installation on Windows.

Remove an entry when `pnpm audit` stays clean without it.

`vite` is listed directly in `devDependencies`, because vitest uses it as a _peer dependency_ (a package that the project itself has to provide). That way its version can be kept at a safe one.

`mysql2` is limited to 3.25.x on purpose (22 December 2026). From 3.26.0 on it refuses a password login without TLS (an encrypted connection) when the password cache of the MySQL server is empty, for example after the server was restarted. The automatic tests do not notice this, so a green result does not prove that a newer version is safe.

## Keep the history

- Do not _force push_ to a branch that is already shared.
- Do not delete the repository or create it again, and do not run `git init` inside a clone.
- Do not delete the branch, the worktree, or the pull request of someone else.
- When there is a conflict, read the change of the other person first and build on top of it. Do not simply choose your own version.

## Architecture and layers

FTM has one code base, divided into modules in `src/features/`. It runs as two Next.js programs: the backend API in the main folder, and the web application in `apps/web`. The reasons are in [architecture](docs/architecture.md) and in [ADR 0002](docs/decisions/0002-one-repository-modular-monolith.md).

- Pages are in `apps/web/src/app`. They get and change data through the adapters in `apps/web/src/backend`, which call the backend over HTTP. ESLint refuses an import of backend code there; only its types may be imported. `pnpm build:web` also fails when `mysql2`, `argon2`, or `nodemailer` gets into the web application.
- Route handlers in `src/app`, and the queries and actions for the web application in `src/backend`, are kept thin and call the services of the modules. ESLint refuses an import of a repository, a database connection, or `mysql2` from `src/app` (ADR 0011).
- SQL queries only exist in the repositories of a module. A service only uses the repositories of its own module; ESLint refuses the repository or the database connection of another module.
- The operational formulas (volume, status, remaining hours of the generator) are in one place, without access to the database, and they have tests.
- A component that runs in the browser does not import code that belongs only on the server.
- A module that uses the database, email, files, an outside network, secrets, or data of a request (cookies or headers) starts with `import "server-only";`. The build fails when such a module gets into a browser component.
- Settings (environment variables) are read through `serverEnv` or `publicEnv` in `src/lib/config/`, not from `process.env` directly. Register a new variable there with a short explanation, and put an example value in `.env.example`. If the web application needs it too, also add it to `apps/web/.env.example`.
- Important decisions about the structure are recorded as an ADR (a short decision record) in `docs/decisions/`.

## Database

- Migrations that already exist (001–011) are not changed. Production uses 001–009; 010 and 011 are on `dev` and come with the next release. A change of the structure is a new migration with the next number, and it first only adds things.
- Seeds and example data contain invented data only.
- Scripts that write to a database (`db:*`, `auth:create-admin`, `pilot:*`) are only run after you have made sure that the target is a local database. The only exception is a maintainer who is allowed to do so as part of an operating procedure.

## Documentation

- **English is the main version**, and it decides if the two versions ever differ by mistake. Every document also has an Indonesian version that is just as complete. Neither one is a summary of the other.
- **Change both languages in the same pull request.** The sections, tables, steps, commands, examples, and warnings are the same. The sentences may differ, as long as they read naturally in their own language. `pnpm docs:check` compares the structure, the commands, and the numbers, and tests every link; only a person can compare the sentences. A new page needs its pair and the line with both languages under the title.
- The English version keeps the existing file name, for example `docs/architecture.md`. The Indonesian version is in `docs/id/` with the same name. Some names differ: the Indonesian version of the README is `README.id.md`, the one of `docs/how-ftm-works.md` is `docs/id/cara-kerja-ftm.md`, and the decision records keep their number but have a name in the language of the page. The first line under the title links the two.
- The user manual (`docs/panduan-user-manual-ftm.html` and its PDF) is the only document without an English version, because it describes the screens of the dashboard, which are in Indonesian.
- Sentences are short and easy, and technical terms are explained where they appear.
- Every statement about the pilot has a date.
- A plan is not written as if it were already done.
- Text in the application, emails, Telegram messages, and comments in the code stay in Indonesian.
- Update the changelog in every pull request that changes something for users, developers, or the operation. Every entry is written in both languages with the same content: in `CHANGELOG.md` (English) and in `docs/id/CHANGELOG.md` (Indonesian).
- The list of documents is in [docs/README.md](docs/README.md).

## Security

Report a suspected security hole privately, as [SECURITY.md](SECURITY.md) describes, and not in a normal issue.

# ADR 0003 — Keep Next.js, React, and TypeScript

**English** | [Bahasa Indonesia](../id/decisions/0003-tetap-nextjs-react-typescript.md)

- **Status:** Accepted
- **Date:** 2026-10-25 (accepted)
- **Owner of the decision:** the maintainer of the repository together with the owner of the service
- **Related:** [index of decisions](README.md)

## Context

- The team knows Next.js, React, and TypeScript well; the present code is written in strict TypeScript and has tests.
- The route handlers of Next.js are good enough to receive the data of a few dozen devices; the speed of the framework does not hold FTM back.
- The other stacks that were discussed (Bun, ElysiaJS, Svelte, NestJS) would mean rewriting most of the system.
- The version of Next.js in use in October 2026 (16.2.9) has security holes that are already closed in later 16.x releases.

## Decision

FTM keeps Next.js (App Router), React, and TypeScript in strict mode, and Node.js to run it (version 24 since 8 November 2026; see the update below). Next.js is raised to a 16.x release with the repairs as part of the work package for the libraries.

## Options that were considered

### Bun + ElysiaJS + Svelte

- Advantages: Modern and fast.
- Disadvantages: The whole interface and the server would be rewritten; it has to be tested whether native modules (`argon2`) work; it does not remove the biggest risks.
- Result: Not chosen now.

### A separate NestJS backend

- Advantages: A mature structure for large backends.
- Disadvantages: The logic of the server would be rewritten, and the application split.
- Result: Not chosen now.

### Keep Next.js + React + TypeScript

- Advantages: No costs for a migration; the team already knows it well.
- Disadvantages: The version of the framework has to be updated regularly.
- Result: Chosen.

## Consequences

- Security updates of the libraries become routine work (Dependabot, and the audit in CI).
- The border between server and client in Next.js is guarded, so that server code does not get into the bundle for the browser.

## Risks and how to reduce them

- Risk: The framework behaves differently after an upgrade.
  - Reduced by: Upgrades for one group of libraries at a time, with tests and a local smoke test before the merge.

## When to look at it again

If the platform of the owner of the service requires another stack.

## Update of 8 November 2026

Node.js was raised from version 22 to 24, the same version that the pilot application uses on Vercel. On 8 November 2026 the settings of the Vercel project use Node.js 24, while the tests and checks before that ran on Node.js 22. According to the official schedule of Node.js, version 22 gets security repairs until 30 April 2027, and version 24 until 30 April 2028.

- `.nvmrc` contains 24, and CI reads the version from that file.
- `package.json` states `"engines": { "node": "24.x" }`.
- `@types/node` follows the same major version (24).

## Update of 22 December 2026

The decision still holds. Since 20 December 2026 FTM runs as two programs ([ADR 0002](0002-one-repository-modular-monolith.md#update-of-22-december-2026)), and both use Next.js, React, and TypeScript. The backend API was not rewritten in another framework. The version of Next.js on the branch `dev` is 16.4.6.

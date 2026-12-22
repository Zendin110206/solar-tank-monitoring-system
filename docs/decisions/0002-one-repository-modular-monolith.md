# ADR 0002 — One repository and one modular application

**English** | [Bahasa Indonesia](../id/decisions/0002-satu-repositori-modular-monolith.md)

> The situation has changed since this decision. Read the [update of 22 December 2026](#update-of-22-december-2026) at the end.

- **Status:** Accepted
- **Date:** 2026-10-25 (accepted)
- **Owner of the decision:** the maintainer of the repository together with the owner of the service
- **Related:** [index of decisions](README.md)

## Context

- FTM is maintained by a small team (1–2 active developers) and has only one web application and one firmware template.
- The amount of data is small: a few dozen devices × one message every 20 seconds.
- The code can be kept tidy with borders between modules inside one application, without splitting the repository.

## Decision

FTM stays one repository and one Next.js application whose content is divided into modules (a _modular monolith_). The modules are in `src/features/<module>/`. The direction of the dependencies is: page/route handler → service of a module → repository → database connection. A scheduled worker process in the future uses the same modules from the same repository.

## Options that were considered

### A monorepo with several packages (for example pnpm workspace + Turborepo)

- Advantages: Ready for many applications.
- Disadvantages: The additional tools are not worth it yet for one application and a small team.
- Result: Postponed.

### Separate repositories for the pages and the server

- Advantages: The borders between teams are clear.
- Disadvantages: Two deployments, two CI setups, versions that have to match, and a sign-in between the applications.
- Result: Not chosen.

### One repository, one modular application

- Advantages: Simple; the borders stay clear through the folder structure and lint rules.
- Disadvantages: Automatic rules have to guard the layers.
- Result: Chosen.

## Consequences

- ESLint checks the layer rules automatically (`no-restricted-imports`).
- The detailed structure of the modules is recorded in an ADR of its own before files are moved.

## Risks and how to reduce them

- Risk: The borders between the modules become unclear again over time.
  - Reduced by: Lint rules that fail in CI when a page imports a repository or the database directly.

## When to look at it again

It is discussed again when 2 or more applications share code, or when 3 or more developers work in parallel.

## Update of 22 December 2026

The decision above is not changed. This part only records what is different now:

- FTM is still one repository with the same modules in `src/features/`.
- Since 20 December 2026 it runs as **two** Next.js programs: the web application in `apps/web` and the backend API in the main folder (#132, on the branch `dev`, not released yet). That way the pages can run on a hosting service, while the backend runs next to its database.
- The repository uses a pnpm workspace with these two packages, but not Turborepo.
- The direction of the dependencies is now: page → adapter in `apps/web/src/backend` → HTTP → route handler → service of a module → repository → database connection. The web application shows the backend a shared secret with every request.
- So the case "2 or more applications share code" has been reached. No separate record about the split has been written yet.

[Architecture](../architecture.md) describes the present state.

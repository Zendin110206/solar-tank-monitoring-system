# ADR 0001 — Gradual evolution, not a rebuild from zero

**English** | [Bahasa Indonesia](../id/decisions/0001-evolusi-bertahap.md)

- **Status:** Accepted
- **Date:** 2026-10-25 (accepted)
- **Owner of the decision:** the maintainer of the repository together with the owner of the service
- **Related:** [index of decisions](README.md)

## Context

- FTM is already used as an operational pilot: devices in the field send data about every 20 seconds, and users open the dashboard every day.
- The base of the code is worth keeping: strict TypeScript, 160 automatic tests that pass, database transactions with row locks, Argon2id password hashes, HMAC tokens, and a secret key for each device.
- The biggest problems recorded in October 2026 are operational (backups, hosting, security of the devices, calibration). Changing the framework does not solve them.
- The problems in the code are local: a few very large files, markup that is repeated, some pages that skip a layer, and limits for the statuses that are written in several places.

## Decision

FTM is developed by tidying up the existing system little by little. Every cleanup is protected by tests and must not change the behavior that users or devices notice, unless its work package names that change explicitly. Only a module that has proven impossible to tidy up may be rewritten, and then only that one module.

## Options that were considered

### Rebuild from zero with a new stack

- Advantages: It can start with a clean structure.
- Disadvantages: It has to catch up with all features (44 routes, the flow of device requests, accounts, export, help desk, Telegram) while the old system still needs care; the biggest risks stay.
- Result: Not chosen.

### Split it into many small services (microservices)

- Advantages: Very clear borders between the parts.
- Disadvantages: FTM has little data (a few dozen devices); many services add deployments, networks, and sign-ins between the services.
- Result: Not chosen.

### Gradual evolution of the existing system

- Advantages: The smallest risk of a migration; the pilot keeps running; every step can be checked.
- Disadvantages: It needs discipline with tests and small steps.
- Result: Chosen.

## Consequences

- The work is divided into small work packages: understand → record the present behavior → change → prove that it is the same → merge.
- Characterization tests (tests that lock the present behavior) are written before code is moved.

## Risks and how to reduce them

- Risk: A cleanup changes a number or a status by accident.
  - Reduced by: Proof that the behavior is the same is required in every pull request: tests, recorded API answers, and screenshots from before and after.

## When to look at it again

If one core module still cannot get regression tests after two attempts, only that module is considered for a rewrite.

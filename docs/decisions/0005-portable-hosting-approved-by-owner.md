# ADR 0005 — A portable application, and hosting that the owner of the service has approved

**English** | [Bahasa Indonesia](../id/decisions/0005-hosting-portabel-disetujui-pemilik.md)

> The situation has changed since this proposal. Read the [update of 22 December 2026](#update-of-22-december-2026) at the end.

- **Status:** Proposed — not approved yet
- **Date:** 2026-10-25 (proposed)
- **Owner of the decision:** the maintainer of the repository together with the owner of the service
- **Related:** [index of decisions](README.md)

## Context

- The pilot application runs on a cloud hosting service, and its address is built into the firmware of the v1 devices.
- For the long term, the owner of the service has to own and approve the hosting, with accounts that do not depend on one person.
- The code of FTM uses no special feature of a hosting provider, so it can be packed into a container.

## Decision

The application is made portable: it can run as a Docker container on a host that the owner of the service has approved, with a host name that belongs to the institution. The present hosting is treated as a bridge with an end date, until the old devices have moved to another address. There are no new subscription costs without an official budget.

## Options that were considered

### Stay on the present hosting without a time limit

- Advantages: No work for a migration.
- Disadvantages: Depends on one account and one provider.
- Result: Not chosen.

### A host that the owner of the service has approved + a container

- Advantages: Lasting, and owned by the institution.
- Disadvantages: Needs a decision, and somebody has to provide the host.
- Result: Proposed.

## Consequences

- The work package for the hosting (container, scheduled worker, moving in steps) is done separately from the cleanup of the code.

## Risks and how to reduce them

- Risk: Data is interrupted during the move to another host.
  - Reduced by: Moving in steps: the dashboard first, v2 devices next; the old address stays alive until the last device has moved.

## When to look at it again

If the owner of the service provides a managed platform.

## Update of 22 December 2026

The proposal above is not changed and has not been approved yet. What is different now:

- Since 19 December 2026 the database and the backend of the pilot run on a self-managed server on site. The web application runs on Vercel, a cloud hosting service.
- Connecting the installed devices to the new server is not finished yet, because the old address is built into their firmware.
- The repository has no container image for FTM yet. Its only Docker file starts the local database and the mail catcher for development.

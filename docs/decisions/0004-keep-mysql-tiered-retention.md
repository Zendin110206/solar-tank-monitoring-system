# ADR 0004 — Keep MySQL, and keep data for different lengths of time

**English** | [Bahasa Indonesia](../id/decisions/0004-tetap-mysql-retensi-bertingkat.md)

> The situation has changed since this proposal. Read the [update of 22 December 2026](#update-of-22-december-2026) at the end.

- **Status:** Proposed — not approved yet
- **Date:** 2026-10-25 (proposed)
- **Owner of the decision:** the maintainer of the repository together with the owner of the service
- **Related:** [index of decisions](README.md)

## Context

- The history is stored as a 5-minute summary for each device, and it grows without a time limit.
- The database plan that the pilot uses is small (1 GB).
- A move to a time series database (for example PostgreSQL + TimescaleDB) brings compression and automatic summaries, but its migration would certainly be expensive.

## Decision

Keep MySQL. The proposal for the retention (how long data is kept): the 5-minute summary stays in the database for 30 days, and a 1-hour summary for 365 days. Old data is archived to an official storage before it is deleted. A scheduled worker process carries out the retention.

## Options that were considered

### PostgreSQL/TimescaleDB now

- Advantages: Built-in features for time series.
- Disadvantages: The SQL has to be rewritten and the data migrated; the benefit only shows with much more data.
- Result: Not chosen now.

### MySQL without retention

- Advantages: No additional work.
- Disadvantages: The database will become full.
- Result: Not chosen.

### MySQL + retention in steps

- Advantages: Fits into a small database; no migration.
- Disadvantages: Needs a scheduled worker and the approval of the owner of the data.
- Result: Proposed.

## Consequences

- The table for the 1-hour summary and the process for the archive are made in a work package of their own.

## Risks and how to reduce them

- Risk: Data is deleted before the archive has been verified.
  - Reduced by: Deleting only after the archive has been checked again and is complete.

## When to look at it again

If the history has more than a few dozen million rows, or if queries stay slow after indexes and summaries.

## Update of 22 December 2026

The proposal above is not changed and has not been approved yet. What is different now:

- Since 19 December 2026 the database of the pilot runs on a self-managed server on site. The managed cloud database with its limit of 1 GB was retired.
- The database is still MySQL, and the 5-minute history still grows without a time limit. There is no 1-hour summary, no archive, and no scheduled worker yet.

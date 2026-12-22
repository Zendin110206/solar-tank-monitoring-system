# ADR 0008 — A backup is not an archive

**English** | [Bahasa Indonesia](../id/decisions/0008-backup-berbeda-dari-arsip.md)

> The situation has changed since this proposal. Read the [update of 22 December 2026](#update-of-22-december-2026) at the end.

- **Status:** Proposed — not approved yet
- **Date:** 2026-10-25 (proposed)
- **Owner of the decision:** the maintainer of the repository together with the owner of the service
- **Related:** [index of decisions](README.md)

## Context

- The backup of the database does not run automatically yet, and restoring it has never been tested.
- An archive (moving old data out of the database) is often treated as the same thing as a backup, although its purpose is different.

## Decision

Backup = a complete copy for a restore: daily, encrypted, with a restore test every month (restore into a separate database, then compare the number of rows). Archive = old data that is moved to an official storage that the owner of the data has approved. No data is deleted before its archive has been verified as complete.

## Options that were considered

### Archive to private storage, then delete after the upload

- Advantages: Cheap.
- Disadvantages: Not legitimate, and a restore is not certain.
- Result: Not chosen.

### Encrypted backup + restore test + official archive

- Advantages: The restore is proven.
- Disadvantages: Needs a scheduled worker and the permission of the owner of the data.
- Result: Proposed.

## Consequences

- The procedure for the backup and the restore test is written as a _runbook_ (step-by-step instructions).

## Risks and how to reduce them

- Risk: A backup file contains personal data.
  - Reduced by: Encryption, and storage in an approved place.

## When to look at it again

If the owner of the service provides managed backups that are proven to be restorable.

## Update of 22 December 2026

The proposal above is not changed and has not been approved yet. What is different now:

- Since 19 December 2026 the server of the pilot has a daily schedule for backups.
- A backup of the pilot was restored into a separate test database on 7 and 19 December 2026. A restore test every month is not in place yet.
- The backup script of FTM does not encrypt its files. There is no archive yet.

[Back up the database](../database-backup.md) describes the steps.

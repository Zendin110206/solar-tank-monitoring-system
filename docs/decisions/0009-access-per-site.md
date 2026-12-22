# ADR 0009 — Access to data is limited per site

**English** | [Bahasa Indonesia](../id/decisions/0009-akses-per-lokasi.md)

- **Status:** Proposed — not approved yet
- **Date:** 2026-10-25 (proposed)
- **Owner of the decision:** the maintainer of the repository together with the owner of the service
- **Related:** [index of decisions](README.md)

## Context

- In October 2026 every active account can see and export the data of all sites; the only roles are `admin` and `user`.
- Growing into more areas needs limits that follow the area in which someone works.

## Decision

Every account is assigned to a Regional, a Wilayah, an Area, or an STO. The filter works in the repository layer (the place of the database queries), and not only on the page. This is done before FTM grows across areas.

## Options that were considered

### Filter only on the page

- Advantages: Fast.
- Disadvantages: The data can still be taken through the API.
- Result: Not chosen.

### Filter in the repository

- Advantages: Safe for pages and for the API.
- Disadvantages: Needs a migration for the assignments.
- Result: Proposed.

## Consequences

- Tests for access across sites are required.

## Risks and how to reduce them

- Risk: Because of a wrong assignment, staff cannot see their own site.
  - Reduced by: A page for admins to check the assignments, and an audit of the changes.

## When to look at it again

If the structure of the organization of the users changes.

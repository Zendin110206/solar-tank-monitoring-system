# ADR 0010 — Operational alarms are separate from system alarms

**English** | [Bahasa Indonesia](../id/decisions/0010-alarm-operasional-dan-sistem.md)

- **Status:** Proposed — not approved yet
- **Date:** 2026-10-25 (proposed)
- **Owner of the decision:** the maintainer of the repository together with the owner of the service
- **Related:** [index of decisions](README.md)

## Context

- There are no automatic alarms yet. A dashboard that nobody opens does not tell anyone anything.
- The Telegram messages that exist are only for new accounts, new devices, and the help desk.

## Decision

The alarms are divided in two. Operational alarms: diesel is low or critical, and a sudden drop. System alarms: a silent device, data that cannot be received, a database that is almost full, a failed backup, a worker that has stopped. A scheduled worker process runs the alarms. They are sent to different Telegram topics with a clear person in charge, and without a promise to respond 24 hours a day.

## Options that were considered

### Alarms from a web page

- Advantages: Needs no new process.
- Disadvantages: Only works while the page is open.
- Result: Not chosen.

### Alarms from a scheduled worker

- Advantages: Runs all the time.
- Disadvantages: Needs a host that is always on.
- Result: Proposed.

## Consequences

- It depends on the decision about the host (ADR 0005) and on who receives the alarms.

## Risks and how to reduce them

- Risk: There are so many alarms that people ignore them.
  - Reduced by: Limits and pauses between repeated alarms that are agreed with the people who receive them.

## When to look at it again

If someone has to respond outside working hours (this needs an official duty schedule).

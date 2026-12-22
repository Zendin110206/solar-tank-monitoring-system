# ADR 0007 — Keep HTTPS; use MQTT only if the need is proven

**English** | [Bahasa Indonesia](../id/decisions/0007-tetap-https.md)

> The situation has changed since this proposal. Read the [update of 22 December 2026](#update-of-22-december-2026) at the end.

- **Status:** Proposed — not approved yet
- **Date:** 2026-10-25 (proposed)
- **Owner of the decision:** the maintainer of the repository together with the owner of the service
- **Related:** [index of decisions](README.md)

## Context

- The devices send over HTTPS. MQTT (a messaging protocol for IoT) needs a _broker_ that is always running.
- There is no measured proof yet that MQTT saves anything for the way FTM sends its data.

## Decision

Keep HTTPS. Sending in groups and only when needed is added through contract v2. MQTT is only considered if a measurement proves its benefit and there is an approved host for the _broker_.

## Options that were considered

### MQTT now

- Advantages: A light connection for many devices.
- Disadvantages: Needs a broker that is always active; not proven to save anything.
- Result: Not chosen now.

### Keep HTTPS + v2

- Advantages: Needs no new part.
- Disadvantages: Every message is still one HTTP request.
- Result: Proposed.

## Consequences

- There is no broker in the architecture until one of the triggers below is reached.

## Risks and how to reduce them

- Risk: The quota of requests at the hosting service runs out when there are more devices.
  - Reduced by: Messages in groups, and an interval that the server sets, in v2.

## When to look at it again

If energy measurements show that MQTT saves much more, and there is a legitimate host for a broker.

## Update of 22 December 2026

The proposal above is not changed and has not been approved yet. What is different now:

- Firmware v2 on the branch `dev` already sends only when needed, over HTTPS and with contract v1: when the level changes, and otherwise every 2 minutes. In a simulation of a quiet day that made 720 messages instead of 4,320.
- An admin can change its measuring interval, its heartbeat, and its change threshold over the internet.
- Messages in groups do not exist yet. The installed devices still run firmware v1 and send about every 20 seconds.

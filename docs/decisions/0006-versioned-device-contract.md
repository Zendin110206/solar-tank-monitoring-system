# ADR 0006 — A device contract with versions: v1 is frozen, v2 is added

**English** | [Bahasa Indonesia](../id/decisions/0006-kontrak-perangkat-berversi.md)

> Do not mix up **contract v2** in this proposal with **firmware v2**. Read the [update of 22 December 2026](#update-of-22-december-2026) at the end.

- **Status:** Proposed — not approved yet
- **Date:** 2026-10-25 (proposed)
- **Owner of the decision:** the maintainer of the repository together with the owner of the service
- **Related:** [index of decisions](README.md)

## Context

- The installed devices send to `/api/ingest` in a format without a version number. Firmware v1 does not follow redirects, only treats HTTP 200/201 as success, and ignores the content of the answer.
- Changing the format or the address of v1 means visiting every site to install the firmware again.

## Decision

Contract v1 (the path, the headers, the content of a message, the status codes, the content of the answers, and the firmware packages that are made) is frozen and protected by tests. Contract v2 is added next to v1 and does not replace it. v2 carries `schema_version`, `firmware_version`, a sequence number `seq`, the time of the measurement `measured_at`, support for messages in groups, and an answer with settings (for example the sending interval). The server becomes the only one that calculates the volume.

## Options that were considered

### Change v1 in place

- Advantages: Only one format.
- Disadvantages: Breaks the devices that are already installed.
- Result: Not chosen.

### v1 frozen + v2 next to it

- Advantages: Old devices are safe; new devices get the features.
- Disadvantages: The server serves two versions during the transition.
- Result: Proposed.

## Consequences

- The tests of contract v1 become a condition for every change in the part that receives data.

## Risks and how to reduce them

- Risk: v2 does not fit the new firmware.
  - Reduced by: Tests in a lab before devices in the field are installed again.

## When to look at it again

Every time the format of the messages has to change.

## Update of 22 December 2026

The proposal above is not changed and has not been approved yet. What is different now:

- Contract v1 is frozen, and tests protect it.
- **Firmware v2** exists on the branch `dev`, but it still sends its readings in the format of **contract v1**. The contract v2 of this proposal does not exist yet: there is no `schema_version`, no `seq`, and no message with several readings.
- Settings do not come back in the answer of `/api/ingest`. Firmware v2 asks for them at an address of its own, `/api/device-maintenance/check-in` ([API contract](../api-contract.md#device-maintenance)).
- The server still uses the volume of a device if the device sends one and its tank settings match the registry.

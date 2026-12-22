# Architecture decision records (ADR)

**English** | [Bahasa Indonesia](../id/decisions/README.md)

An ADR (_Architecture Decision Record_) is a short note about one important decision: the situation, the decision that was made, the other options that were considered, and what follows from it. It keeps the reason for a decision from getting lost in conversations.

A new decision is written with the [template](0000-template.md). Status:

- **Accepted**: in force, and everyone has to follow it.
- **Proposed — not approved yet**: the recommended direction. It must not be treated as a final decision before the owner of the service has approved it.

| ADR                                                | Title                                                                          | Status                      | Last update |
| -------------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------- | ----------- |
| [0001](0001-gradual-evolution.md)                  | Gradual evolution, not a rebuild from zero                                     | Accepted                    | –           |
| [0002](0002-one-repository-modular-monolith.md)    | One repository and one modular application                                     | Accepted                    | 22 Dec 2026 |
| [0003](0003-keep-nextjs-react-typescript.md)       | Keep Next.js, React, and TypeScript                                            | Accepted                    | 22 Dec 2026 |
| [0004](0004-keep-mysql-tiered-retention.md)        | Keep MySQL, and keep data for different lengths of time                        | Proposed — not approved yet | 22 Dec 2026 |
| [0005](0005-portable-hosting-approved-by-owner.md) | A portable application, and hosting that the owner of the service has approved | Proposed — not approved yet | 22 Dec 2026 |
| [0006](0006-versioned-device-contract.md)          | A device contract with versions: v1 is frozen, v2 is added                     | Proposed — not approved yet | 22 Dec 2026 |
| [0007](0007-keep-https.md)                         | Keep HTTPS; use MQTT only if the need is proven                                | Proposed — not approved yet | 22 Dec 2026 |
| [0008](0008-backup-is-not-archive.md)              | A backup is not an archive                                                     | Proposed — not approved yet | 22 Dec 2026 |
| [0009](0009-access-per-site.md)                    | Access to data is limited per site                                             | Proposed — not approved yet | –           |
| [0010](0010-operational-and-system-alarms.md)      | Operational alarms are separate from system alarms                             | Proposed — not approved yet | –           |
| [0011](0011-module-structure-and-layer-rules.md)   | Structure of the modules and layer rules                                       | Accepted                    | 22 Dec 2026 |

All these decisions are from 25 October 2026. A decision that has been made is not rewritten later. When the situation changes, the record gets an update with a date at its end, or a new record replaces it.

Every record exists in English and in Indonesian with the same number. The file names differ, because each one is written in the language of its page.

Decisions from before October 2026 are kept as history in [decision-log.md](../decision-log.md) (in Indonesian).

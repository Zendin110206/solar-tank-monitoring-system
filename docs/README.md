# FTM documentation

**English** | [Bahasa Indonesia](id/README.md)

This page lists every document in this folder: what it is about, how reliable it is, and when it was last checked. It also explains the Indonesian words that you will meet.

On 22 December 2026 the documentation is moving to English as the main version, with an equally complete Indonesian version in the folder `id/`. A document that is still only in Indonesian says so below.

## Words you will meet

The website of FTM is in Indonesian, and some Indonesian words also appear in the code. Read the first one carefully, because it misleads English readers.

| Indonesian                     | English                     | What it means in FTM                                                                                                    |
| ------------------------------ | --------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| solar                          | diesel fuel                 | The fuel of the generators. It has nothing to do with solar energy, also not in the name `solar-tank-monitoring-system` |
| STO (_Sentral Telepon Otomat_) | telephone exchange building | The building where the generator and its tank are                                                                       |
| genset                         | backup generator            | Keeps the building running when the power fails                                                                         |
| tangki                         | tank                        | The diesel tank of the generator                                                                                        |
| sisa jam                       | remaining runtime           | An estimate of how many hours the generator can still run                                                               |
| pengajuan perangkat            | device request              | The form with which someone asks for a new device. An admin approves it                                                 |
| ambang                         | threshold                   | The limit at which a status changes, for example 15%                                                                    |
| tanda hidup                    | heartbeat                   | A message that a device sends after some time even when nothing has changed, to show that it still works                |
| kontrak perangkat              | device contract             | The fixed format in which devices send data and the server answers                                                      |
| **Kritis**, **Waspada**        | critical, needs attention   | Statuses on the page **Analisis Teknis** (technical analysis)                                                           |
| **Terlambat**                  | late                        | A device that has not sent anything for a while, but not long enough to be **Offline**                                  |

Technical words such as API, branch, and firmware are explained in [how FTM works](how-ftm-works.md#words).

## What the status means

- **Current**: compared with the code on the date shown.
- **Needs an update**: partly out of date; the note says what is missing.
- **History**: a record of the past that is kept as it was. Do not use it for the present state.

## Start here

| Document                                                                     | About                                                              | Status                                                                 | Checked     |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------- | ----------- |
| [README](../README.md)                                                       | What FTM is, running it locally, trying it without a device        | Current                                                                | 22 Dec 2026 |
| [how-ftm-works.md](how-ftm-works.md)                                         | How FTM works, in everyday words                                   | Current                                                                | 22 Dec 2026 |
| [connect-a-device.md](connect-a-device.md)                                   | Connecting an ESP8266 device, step by step                         | Current                                                                | 22 Dec 2026 |
| [commands.md](commands.md)                                                   | All commands, and what is in which folder                          | Current                                                                | 22 Dec 2026 |
| [reviewer-quickstart.md](reviewer-quickstart.md)                             | Checking FTM on your own computer: pages, access, simulator, tests | Current                                                                | 22 Dec 2026 |
| [safety-and-limitations.md](safety-and-limitations.md)                       | Limits of the software, the data, and the hardware                 | Current                                                                | 22 Dec 2026 |
| [current-operational-truth.md](current-operational-truth.md) (in Indonesian) | The state of the pilot, with dates                                 | Needs an update: the move of the pilot server (19 Dec 2026) is missing | 31 Oct 2026 |

## Technical reference

| Document                                                     | About                                                      | Status                                                                                | Checked     |
| ------------------------------------------------------------ | ---------------------------------------------------------- | ------------------------------------------------------------------------------------- | ----------- |
| [architecture.md](architecture.md) (in Indonesian)           | Architecture, modules, layers, flow of the data            | Needs an update: the split into web application and backend API is missing (Dec 2026) | 31 Oct 2026 |
| [api-contract.md](api-contract.md) (in Indonesian)           | API addresses and their data, including device contract v1 | Needs an update: the split into web application and backend API is missing (Dec 2026) | 31 Oct 2026 |
| [device-ingestion.md](device-ingestion.md) (in Indonesian)   | How device data arrives, is checked, and is tidied up      | Needs an update: the split into web application and backend API is missing (Dec 2026) | 31 Oct 2026 |
| [firmware-v2.md](firmware-v2.md) (in Indonesian)             | Firmware v2: sending rules, packages, tests, limits        | Current                                                                               | 22 Dec 2026 |
| [data-model.md](data-model.md) (in Indonesian)               | Tables and how they belong together                        | Needs an update: the tables of migration 011 are missing (Dec 2026)                   | 31 Oct 2026 |
| [domain-model.md](domain-model.md) (in Indonesian)           | Formulas for volume, status, and remaining runtime         | Current                                                                               | 31 Oct 2026 |
| [system-boundaries.md](system-boundaries.md) (in Indonesian) | What belongs in this repository and what does not          | Current                                                                               | 31 Oct 2026 |
| [decisions/](decisions/README.md) (in Indonesian)            | Architecture decision records (ADR)                        | Current                                                                               | 31 Oct 2026 |

## For the people who run FTM

| Document                                                   | About                                                 | Status                                                                                | Checked     |
| ---------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------- | ----------- |
| [deployment.md](deployment.md) (in Indonesian)             | Settings, migrations, readiness                       | Needs an update: the split into web application and backend API is missing (Dec 2026) | 31 Oct 2026 |
| [deploy-pc-vercel.md](deploy-pc-vercel.md) (in Indonesian) | Web application on Vercel, backend API on your own PC | Needs an update: the addresses for device maintenance are missing (Dec 2026)          | 20 Dec 2026 |
| [database-backup.md](database-backup.md) (in Indonesian)   | The backup script and the limits of a restore         | Current                                                                               | 31 Oct 2026 |

## For contributors

| Document                                                | About                                                        | Status  | Checked     |
| ------------------------------------------------------- | ------------------------------------------------------------ | ------- | ----------- |
| [CONTRIBUTING.md](../CONTRIBUTING.md)                   | Rules for changes, commits, pull requests, and documentation | Current | 22 Dec 2026 |
| [AGENTS.md](../AGENTS.md)                               | The technical rules in short                                 | Current | 22 Dec 2026 |
| [SUPPORT.md](../SUPPORT.md)                             | Where to report a problem, an idea, or a question            | Current | 22 Dec 2026 |
| [SECURITY.md](../SECURITY.md)                           | Reporting a security hole, protection, known limits          | Current | 22 Dec 2026 |
| [CODE_OF_CONDUCT.md](../CODE_OF_CONDUCT.md)             | How we treat each other                                      | Current | 22 Dec 2026 |
| [database/seeds/README.md](../database/seeds/README.md) | The example data for local work                              | Current | 22 Dec 2026 |

## User manual

| Document                                                                                                                | About                     | Status                 | Checked     |
| ----------------------------------------------------------------------------------------------------------------------- | ------------------------- | ---------------------- | ----------- |
| [panduan-user-manual-ftm.pdf](panduan-user-manual-ftm.pdf) / [.html](panduan-user-manual-ftm.html) (in Indonesian only) | Guide for dashboard users | Current (see the note) | 31 Oct 2026 |

Note on the user manual: the labels, formulas, and steps in version 1.3 were compared with the text on the screen and with the code on 31 October 2026. The sites in its examples are invented. The PDF is printed from the HTML file, so a change is written in the HTML file and then the PDF is printed again. The manual has no screenshots yet.

## History

| Document                                                                 | About                                                                               | Status  | Date        |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | ------- | ----------- |
| [decision-log.md](decision-log.md) (in Indonesian)                       | Technical decisions of June–July 2026 (replaced by the [ADRs](decisions/README.md)) | History | 14 Jul 2026 |
| [development-log.md](development-log.md) (in Indonesian)                 | Notes on how the application grew                                                   | History | 14 Jul 2026 |
| [roadmap.md](roadmap.md) (in Indonesian)                                 | The plan of July with its phases                                                    | History | 14 Jul 2026 |
| [pilot-readiness.md](pilot-readiness.md) (in Indonesian)                 | The plan to extend the pilot to 5 STO                                               | History | 14 Jul 2026 |
| [field-pilot-5-sto-guide.md](field-pilot-5-sto-guide.md) (in Indonesian) | Field guide for that extension                                                      | History | 14 Jul 2026 |

## Rules for the documentation

- English is the main version. Every document also has an equally complete Indonesian version, and both are changed in the same pull request. All rules are in [CONTRIBUTING](../CONTRIBUTING.md#documentation).
- Sentences are short and natural, and a technical term is explained in a few words where it appears.
- Every statement about the pilot has a date ("on 22 December 2026").
- A plan is not written as if it were already done.
- A document that is out of date is updated or marked as history. Information is not deleted without a pointer to its new place.
- There are no personal data, credentials, site codes, or coordinates.

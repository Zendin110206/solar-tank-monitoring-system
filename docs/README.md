# FTM documentation

**English** | [Bahasa Indonesia](id/README.md)

This page lists every document of FTM: what it is about, how reliable it is, and when it was last checked. It also explains the Indonesian words that you will meet.

Every document is complete in English and in Indonesian. English is the main version, and the Indonesian versions are in the folder `id/`. The first line under a title opens the other language. The only exception is the [user manual](#user-manual).

## Words you will meet

The website of FTM is in Indonesian, and some Indonesian words also appear in the code. Read the first one carefully, because it misleads English readers.

| Indonesian                     | English                     | What it means in FTM                                                                                                                                      |
| ------------------------------ | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| solar                          | diesel fuel                 | The fuel of the generators. It has nothing to do with solar energy, also not in the name `solar-tank-monitoring-system`                                   |
| STO (_Sentral Telepon Otomat_) | telephone exchange building | The building where the generator and its tank are                                                                                                         |
| genset                         | backup generator            | Keeps the building running when the power fails                                                                                                           |
| tangki                         | tank                        | The diesel tank of the generator                                                                                                                          |
| sisa jam                       | remaining runtime           | An estimate of how many hours the generator can still run                                                                                                 |
| pengajuan perangkat            | device request              | The form with which someone asks for a new device. An admin approves it                                                                                   |
| ambang                         | threshold                   | The limit at which a status changes, for example 15%                                                                                                      |
| tanda hidup                    | heartbeat                   | A message that a device sends after some time even when nothing has changed, to show that it still works                                                  |
| kontrak perangkat              | device contract             | The fixed format in which devices send data and the server answers                                                                                        |
| **Kritis**, **Waspada**        | critical, needs attention   | Statuses on the page **Analisis Teknis** (technical analysis)                                                                                             |
| **Terlambat**                  | late                        | A device that has not sent anything for a while, but not long enough to be **Offline**                                                                    |
| **Bacaan tidak wajar**         | unusual reading             | The sensor reports an empty space of 0 cm or less, and nothing proves that the tank is full. The level is not shown until somebody has checked the sensor |

Technical words such as API, branch, and firmware are explained in [how FTM works](how-ftm-works.md#words).

## What the status means

- **Current**: compared with the code on the date shown.
- **Needs an update**: partly out of date; the note says what is missing.
- **History**: a record of the past that is kept as it was. Do not use it for the present state.

## Start here

| Document                                                     | About                                                                         | Status  | Checked     |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------- | ------- | ----------- |
| [README](../README.md)                                       | What FTM is, running it locally, trying it without a device                   | Current | 22 Dec 2026 |
| [how-ftm-works.md](how-ftm-works.md)                         | How FTM works, in everyday words                                              | Current | 22 Dec 2026 |
| [connect-a-device.md](connect-a-device.md)                   | Connecting an ESP8266 device, step by step                                    | Current | 22 Dec 2026 |
| [commands.md](commands.md)                                   | All commands, and what is in which folder                                     | Current | 22 Dec 2026 |
| [reviewer-quickstart.md](reviewer-quickstart.md)             | Checking FTM on your own computer: pages, access, simulator, tests            | Current | 22 Dec 2026 |
| [safety-and-limitations.md](safety-and-limitations.md)       | Limits of the software, the data, and the hardware                            | Current | 22 Dec 2026 |
| [current-operational-truth.md](current-operational-truth.md) | What really runs today, what FTM can do, and what is not finished, with dates | Current | 22 Dec 2026 |

## Technical reference

| Document                                                 | About                                                                                      | Status  | Checked     |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------- | ----------- |
| [architecture.md](architecture.md)                       | The two programs, modules, layers, flow of the data, known deviations                      | Current | 22 Dec 2026 |
| [api-contract.md](api-contract.md)                       | API addresses, their data and errors, and the request limits, including device contract v1 | Current | 22 Dec 2026 |
| [device-ingestion.md](device-ingestion.md)               | How readings arrive, are checked, and are stored; simulator and test script                | Current | 22 Dec 2026 |
| [firmware-v2.md](firmware-v2.md)                         | Firmware v2: what it does, its settings, what is proven on a real device, and its limits   | Current | 22 Dec 2026 |
| [firmware-v2-connection.md](firmware-v2-connection.md)   | Firmware v2: how it recognizes the server, its memory, and network problems                | Current | 22 Dec 2026 |
| [firmware-v2-packages.md](firmware-v2-packages.md)       | Firmware v2: packages, and changing the firmware of an active device                       | Current | 22 Dec 2026 |
| [firmware-v2-maintenance.md](firmware-v2-maintenance.md) | Firmware v2: remote settings, remote updates, and recovery with a USB cable                | Current | 22 Dec 2026 |
| [firmware-v2-signing.md](firmware-v2-signing.md)         | Firmware v2: signing a program, and keeping the key                                        | Current | 22 Dec 2026 |
| [firmware-v2-tests.md](firmware-v2-tests.md)             | Firmware v2: tests, simulation, and compiling                                              | Current | 22 Dec 2026 |
| [data-model.md](data-model.md)                           | All 26 tables, the important fields, and what an admin can delete                          | Current | 22 Dec 2026 |
| [domain-model.md](domain-model.md)                       | Formulas for volume and remaining hours, the limits of each status, tidying up messages    | Current | 22 Dec 2026 |
| [system-boundaries.md](system-boundaries.md)             | What belongs in this repository and what does not                                          | Current | 22 Dec 2026 |
| [decisions/](decisions/README.md)                        | Architecture decision records (ADR): why the big choices were made                         | Current | 22 Dec 2026 |

## For the people who run FTM

| Document                                   | About                                                             | Status  | Checked     |
| ------------------------------------------ | ----------------------------------------------------------------- | ------- | ----------- |
| [deployment.md](deployment.md)             | What FTM needs on a server: database, settings, checks, checklist | Current | 22 Dec 2026 |
| [deploy-pc-vercel.md](deploy-pc-vercel.md) | Web application on Vercel, backend on your own PC                 | Current | 22 Dec 2026 |
| [database-backup.md](database-backup.md)   | Making a backup, a schedule, and practicing a restore             | Current | 22 Dec 2026 |

## For contributors

| Document                                                | About                                                        | Status  | Checked     |
| ------------------------------------------------------- | ------------------------------------------------------------ | ------- | ----------- |
| [CONTRIBUTING.md](../CONTRIBUTING.md)                   | Rules for changes, commits, pull requests, and documentation | Current | 22 Dec 2026 |
| [AGENTS.md](../AGENTS.md)                               | The technical rules in short                                 | Current | 22 Dec 2026 |
| [SUPPORT.md](../SUPPORT.md)                             | Where to report a problem, an idea, or a question            | Current | 22 Dec 2026 |
| [SECURITY.md](../SECURITY.md)                           | Reporting a security hole, protection, known limits          | Current | 22 Dec 2026 |
| [CODE_OF_CONDUCT.md](../CODE_OF_CONDUCT.md)             | How we treat each other                                      | Current | 22 Dec 2026 |
| [CHANGELOG.md](../CHANGELOG.md)                         | What changed, release by release                             | Current | 22 Dec 2026 |
| [database/seeds/README.md](../database/seeds/README.md) | The example data for local work                              | Current | 22 Dec 2026 |

## User manual

| Document                                                                                           | About                     | Status                 | Checked     |
| -------------------------------------------------------------------------------------------------- | ------------------------- | ---------------------- | ----------- |
| [panduan-user-manual-ftm.pdf](panduan-user-manual-ftm.pdf) / [.html](panduan-user-manual-ftm.html) | Guide for dashboard users | Current (see the note) | 31 Oct 2026 |

Note on the user manual: it is in Indonesian, because it describes the screens of the dashboard, which are in Indonesian. The labels, formulas, and steps in version 1.3 were compared with the text on the screen and with the code on 31 October 2026. The sites in its examples are invented. The PDF is printed from the HTML file, so a change is written in the HTML file and then the PDF is printed again. The manual has no screenshots yet.

## History

| Document                                                 | About                                                                               | Status  | Date        |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------- | ----------- |
| [decision-log.md](decision-log.md)                       | Technical decisions of June–July 2026 (replaced by the [ADRs](decisions/README.md)) | History | 14 Jul 2026 |
| [development-log.md](development-log.md)                 | Notes on how the application grew                                                   | History | 14 Jul 2026 |
| [roadmap.md](roadmap.md)                                 | The plan of July with its phases                                                    | History | 14 Jul 2026 |
| [pilot-readiness.md](pilot-readiness.md)                 | The plan to extend the pilot to 5 STO                                               | History | 14 Jul 2026 |
| [field-pilot-5-sto-guide.md](field-pilot-5-sto-guide.md) | Field guide for that extension                                                      | History | 14 Jul 2026 |

## Rules for the documentation

- English is the main version. Every document also has an equally complete Indonesian version, and both are changed in the same pull request. All rules are in [CONTRIBUTING](../CONTRIBUTING.md#documentation).
- Sentences are short and natural, and a technical term is explained in a few words where it appears.
- Every statement about the pilot has a date ("on 22 December 2026").
- A plan is not written as if it were already done.
- A document that is out of date is updated or marked as history. Information is not deleted without a pointer to its new place.
- There are no personal data, credentials, site codes, or coordinates.

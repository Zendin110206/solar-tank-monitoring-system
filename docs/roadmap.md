# Roadmap

**English** | [Bahasa Indonesia](id/roadmap.md)

> **Historical record of 14 July 2026.** This page describes the past and is no longer updated. The present state is in [operational status](current-operational-truth.md), and the direction of the development in the [decision records](decisions/README.md).

This roadmap explains the plan for developing FTM in phases.

## Phase 1 - Base of the repository

Status: finished.

Content:

- a Next.js project;
- TypeScript;
- Tailwind CSS;
- the structure of the documentation;
- rules for what is safe to publish;
- a basic CI.

## Phase 2 - Landing page

Status: finished for the first version.

Content:

- a landing page in Indonesian;
- a clean look;
- the monitoring of tanks as its subject;
- a button that leads to the dashboard.

## Phase 3 - First dashboard and detail page

Status: finished for the first version.

Content:

- the page of the dashboard;
- the page with the details of a tank;
- an illustrated map;
- status cards;
- a table for monitoring;
- a picture of the tank.

Note:

```text
The monitoring and detail pages already read the same active storage as the API. The MySQL registry, the tools for the pilot, and the base for accounts in the database exist, but the hardening for production is not finished.
```

## Phase 4 - Domain logic and tests

Status: finished for the first version.

Content:

- the data model for monitoring;
- the calculation of the volume;
- the remaining hours;
- the status;
- tidying up messages;
- unit tests.

## Phase 5 - API and local simulator

Status: finished for the first version.

Content:

- a read-only API;
- an ingest API;
- a memory store;
- a simulator for the terminal;
- a check that the messages arrive;
- a history that grows.

## Phase 6 - Connect the interface with the active storage and the local API

Status: finished for the first version.

Content:

- the dashboard reads the newest data from the active storage;
- the detail page reads the newest data from the active storage;
- the chart uses the same history as the address for readings;
- the pages change when the simulator sends data and the page is rendered again;
- the addresses of the API stay available as a contract for other systems.

## Phase 7 - Permanent storage and registry

Status: used in the operational pilot; the hardening for production is not finished.

What exists:

- MySQL migrations;
- example data for MySQL;
- a MySQL repository for readings;
- a MySQL repository for the registry of sites, tanks, devices, and key hashes;
- one entrance to the storage, `memory` or `mysql`;
- queries that take the newest data first;
- a script that applies the pilot registry from a local file.

What is not finished:

- replacing device keys regularly;
- an encrypted backup and a practiced restore;
- integration tests with a real database;
- a regular check that the example data is only active in local development.

## Phase 8 - Accounts and roles

Status: the main base exists; the hardening for production continues.

What exists:

- signing in;
- the roles `admin` and `user`;
- protection of the dashboard and of the admin pages;
- a request for access that waits for the review of an admin;
- one-time codes for admins, password reset, email confirmation, session management, and an audit log of the accounts.

What still needs work:

- SMTP for production;
- Turnstile for production;
- finer operational roles, if they are really needed;
- a procedure to get an account back;
- a regular review of the audit log.

## Phase 9 - Physical devices

Status: physical devices already send data in the pilot; the calibration and the hardening in the field still have to be checked.

What exists:

- physical devices that are connected to the deployment of the pilot;
- tidying up messages in the real format;
- a comparison of the settings in a message with the registry;
- a smoke test script for receiving data;
- a guide for the smallest message of a firmware;
- device requests by users;
- the review of an admin, who approves or rejects a request;
- device keys and firmware packages as a ZIP file;
- a download link for the firmware with a time limit and a limit on the number of downloads;
- the activation of a device after its first valid message.

Next targets:

- check the final firmware together with the field team;
- check the final pins and hardware profile;
- test in a safe place;
- check how accurate the sensor is;
- write operating instructions for new devices after the final flow has been approved.

Note:

The ingest address and a key for each device are ready for practice and for the first pilot. A physical device still has to pass the checks of its messages, the network, the security, and the safety in the field.

## Phase 10 - Deployment of the pilot

Status: Vercel + Aiven MySQL are active for a limited pilot. Being ready for final production, the capacity for the planned growth, and long-term operating procedures are not approved yet.

What exists:

- a health check;
- a readiness check;
- a guide for MySQL in the cloud;
- a tool for the pilot registry;
- a smoke test to a local address or to Vercel;
- a document with the newest operational truth.
- a registry with 3 sites, 3 tanks, and 3 devices in the check of 14 July 2026.

Next targets:

- test the MySQL backup and its restore into a staging or local database;
- a procedure to update the application without deleting data;
- basic monitoring of the health, the readiness, the disk, the CPU, the RAM, and the error logs;
- a checklist for starting with 5 devices/STOs.

## Principles of the roadmap

- Do not add a large feature before the main flow of the data is stable.
- Do not use real data before the security is ready.
- Do not claim that FTM is ready for production before it has been checked in the field.
- Every phase must be testable from the terminal.

# Limits and safety

**English** | [Bahasa Indonesia](id/safety-and-limitations.md)

> **Status:** the list of abilities was compared with the code on the branch `dev` on 22 December 2026. The present state of the pilot is in [current-operational-truth.md](current-operational-truth.md).

This page explains what FTM cannot do, and which safety rules matter when you work with it.

## State of the security

This repository supports an internal operational pilot that already receives data from real devices. That is not the same as being hardened for production.

Do not treat FTM as:

- ready for full production;
- safe for connecting more devices without a review of security and safety;
- a source of calibrated sensor values for every tank;
- the only basis for an operational decision;
- officially approved for use in the whole country.

## Limits of the software

What exists:

- example data and a simulator, only for development;
- an address that receives device data (`/api/ingest`), locally and on a server;
- a check of the key hash of every device;
- storage in memory for development;
- the newest snapshot and the history summary in MySQL;
- a list of sites, tanks, and devices in MySQL (the registry), which the pilot uses;
- user and admin accounts in MySQL;
- sessions, one-time codes for admins, email confirmation, password reset, and a security log of the accounts;
- limits on the number of requests for the account pages and for receiving device data, when the storage is MySQL;
- device requests, the review by an admin, the creation of device keys, and firmware packages as a ZIP file;
- activation at the first message with the right key, so that a new device is not active before that;
- cleaning up devices and test data by an admin, without deleting accounts or firmware templates;
- a check of the pilot registry from a local file that is not committed;
- a test script that sends one reading in the format of a real device;
- tests of the formulas and rules;
- on the branch `dev`, not in release 0.4.0: settings and signed program updates for one device over the internet. On 22 December 2026 new settings and one program update worked on one real device with a test server. One device is not enough proof for the field.

What does not exist yet:

- encrypted backups, and a restore that is tested regularly;
- roles other than `admin` and `user`, and access limited to certain sites;
- monitoring of the server itself;
- alarms when a tank is critical or a device is offline;
- a calibration and a safety approval of the hardware for every site;
- a complete admin page to manage the registry, the hardware profiles, and the firmware templates;
- a final decision about the place where production runs, and a protection around that final environment;
- approving or rejecting a device through Telegram. The bot only accepts the account commands `/start`, `/help`, `/status`, and `/dashboard`, the help desk commands `/reply` and `/close`, and `/topicid` for the setup of a group. Apart from that it sends notifications to admins;
- a main dashboard that refreshes by itself: reload the page to see the newest numbers;
- a measured 24-hour chart on the page **Analisis Teknis** (technical analysis): its bars under **Pergerakan stok 24 jam** are calculated from the newest reading only. The charts on the pages of a single tank do use stored readings.

## Limits of the data

Everything in this repository must be safe for the public.

Do not add:

- real readings from the field;
- sensitive coordinates;
- internal domain names;
- internal IP addresses;
- credentials;
- screenshots of an internal dashboard;
- network settings;
- production API keys.

Real data of the pilot may only be used through:

- the environment settings of your own computer or of the server;
- the database that is meant for it;
- `config/pilot-registry.local.json`, which Git ignores.

The example file `config/pilot-registry.example.json` is not the final data of the field.

## Limits of the hardware

Installing a device near fuel has to follow the official procedures.

Do not:

- install a sensor on your own without permission;
- open or drill into a tank;
- leave open electronics near fuel;
- test a device in a dangerous area without someone who accompanies you;
- claim that a sensor is safe before it has been checked.

For the first tests it is better to use:

- the software simulator;
- a container with water;
- a safe place;
- low-voltage devices;
- the help of someone who knows the procedures.

## Limits of the formulas

The formula for a lying cylinder exists, but real results still need a calibration.

These things have to be checked:

- the diameter of the tank;
- the length of the tank;
- the real capacity;
- the position of the sensor;
- the blind spot of the sensor (the short distance in which it cannot measure);
- a tank that does not have the ideal shape;
- how large an error is acceptable;
- the effect of a moving fuel surface.

## Limits for decisions

The dashboard helps to read the situation. It does not replace:

- a check on site;
- the standard operating procedures;
- the decision of a technician;
- the safety procedures;
- the confirmation of the person who is responsible for the operation.

## Before FTM counts as ready for full production

The minimum checklist:

- the data model is approved;
- the format of the device data is agreed (done: device contract v1 is frozen);
- a security review;
- the database and its backups;
- HTTPS;
- a protection around the final environment;
- a limit on requests in the proxy or the network (a limit inside the application already exists);
- user roles;
- an audit log;
- replacing device keys regularly;
- operating documents;
- a test of the devices in a safe place;
- a check of how accurate the volume is.

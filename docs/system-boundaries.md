# What belongs in FTM and in this repository

**English** | [Bahasa Indonesia](id/system-boundaries.md)

> **Compared with the code on the branch `dev` on 22 December 2026.** The direction of the work is in the [decision records](decisions/README.md).

This page says what belongs in this repository, what does not, and which statements about FTM are allowed.

## What is there

- pages for signing in, a forgotten password, and asking for access; the main address opens the sign-in page, or the dashboard for people who are signed in;
- a dashboard for the operation, a map, filters for the sites, and pages with the details of a tank;
- example data that is safe for the public, only for development;
- an API for reading data and one for receiving it;
- tidying up the messages of devices;
- a simulator for the terminal;
- storage in memory for development;
- the newest snapshot and the 5-minute summary in MySQL;
- the registry in MySQL: sites, tanks, devices, and the hash of each device key;
- a template for the registry of a pilot that is safe for the public;
- a script that checks and applies a local pilot registry;
- a test script that sends one reading in the format of a real device;
- a key for each device of the example data;
- accounts in the database: signing in, sessions, one-time codes for admins, password reset, email confirmation, linking Telegram, an audit log, and limits on the number of requests;
- requests for new devices from users;
- the review of these requests by an admin on the website;
- device keys and firmware packages as a ZIP file after the approval;
- activation at the first message with the right key;
- cleaning up a single request or test device by an admin, without deleting an account;
- the CSV export, deleting readings, the MySQL backup, Telegram, and the help desk;
- unit tests, characterization tests, and integration tests with MySQL;
- on `dev`, not in release 0.4.0: firmware v2, a new firmware package for an active device, and settings and program updates over the internet;
- documentation in English and in Indonesian.

## What is not there yet

- everything that full production needs, such as a practiced restore and a written procedure for a recovery;
- roles that are finer than `admin` and `user`;
- a firmware that has been proven on real hardware over a long time, and a way to install it with one click. Firmware v2 already checks the certificate of the server and the signature of an update, but the person who installs it still compiles it in the Arduino IDE;
- real data in Git;
- alarms when a tank is critical or a device is offline;
- approving or rejecting a device through Telegram;
- hardware with a final calibration;
- a connection to RTU, Modbus, or OPNIMUS (other industrial and monitoring systems);
- the details of the final place for production;
- a mobile app.

## What must never be in the public repository

- private working notes and things that have not been published;
- credentials;
- real API keys;
- passwords;
- internal IP addresses;
- internal domain names that are not meant for the public;
- private network settings;
- real, sensitive device messages;
- a local registry file with real coordinates or hashes;
- backup files;
- sensitive information about a site.

## What may be said about FTM

This statement is safe:

```text
FTM is an active internal operational pilot with real devices, accounts, and
a real MySQL database, on a small scale.
```

These statements are not allowed yet:

```text
The system is ready for production.
The system is used in the whole country.
All devices are always online.
The sensors are safe for real tanks.
The real data is final and has been validated in the field.
FTM has been formally approved as a production system of a company.
```

## Names and data of the organization

Public documents use general words such as:

- operational site;
- site;
- STO;
- device;
- tank;
- monitoring dashboard.

Do not add details about the organization, its network, or internal data that has not been approved. There is one exception, which the owner approved in December 2026: the README says where the pilot takes place and with which field team.

## Limits of the storage in memory

The storage in memory is only for development. That means:

- the data is gone when the server starts again;
- it is not suitable for an audit;
- it is not suitable for more than one server;
- it is not suitable for production.

The final storage has to be a database.

## Limits of MySQL now

The pilot already uses MySQL, but an active database does not mean that the whole system is ready for production.

What is there:

- migrations for the monitoring and account tables;
- example data;
- the newest snapshot and the 5-minute history;
- queries for the dashboard, the details, and the CSV export;
- the registry of sites, tanks, devices, and key hashes;
- a script that applies a pilot registry from a local file that is not committed;
- tables for accounts, sessions, one-time codes, the audit log, and request limits;
- tables for device requests, firmware packages, hardware profiles, firmware templates, device events, and received messages;
- tables for remote maintenance (on `dev`);
- tables for the help desk (sessions and messages).

What is not final:

- replacing a device key from the admin pages at any time. A new key only comes with a new firmware package;
- an encrypted backup and a practiced restore;
- finer roles;
- a written procedure that keeps example data and real data apart in daily work;
- monitoring of the server, and alarms.

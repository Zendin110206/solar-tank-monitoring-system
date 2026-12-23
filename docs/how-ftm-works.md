# How FTM works, in everyday words

**English** | [Bahasa Indonesia](id/cara-kerja-ftm.md)

Status: **current**, compared with the code on the branch `dev` on 22 December 2026.

This page is for readers who do not write code: managers, reviewers, and new members of the team. It explains what FTM does, which parts it has, and which safety rails keep the code in order. The technical details are in [architecture](architecture.md) and in the [decision records](decisions/README.md).

## FTM in one paragraph

FTM (Fuel Tank Management) watches how much diesel is left in the tanks of backup generators in telephone exchange buildings (STO). A small device on top of the tank measures the distance down to the fuel, turns it into liters and percent, and sends the numbers over the internet. FTM checks and stores them, and estimates for how many more hours the generator can run. The result appears on a dashboard for the field staff and the admins.

## The journey of one number, from the tank to the screen

```mermaid
flowchart TB
  A[Sensor on top of the tank<br/>measures the distance] --> B[ESP8266 device<br/>calculates and sends over the internet]
  B --> C[Entrance for device data<br/>/api/ingest]
  C --> D[Check the key of the device<br/>and tidy up the numbers]
  D --> E[Compare liters and percent,<br/>calculate the remaining hours]
  E --> F[(MySQL database)]
  F --> G[Dashboard<br/>field staff and admins]
```

1. **Measure.** An ultrasonic sensor measures the distance from the top of the tank down to the fuel. The larger the distance, the less fuel is left.
2. **Send.** The device turns the distance into a height, liters, and percent. It sends all of this to FTM, together with its key (a kind of password that only this device has). The installed devices send about every 20 seconds.
3. **Check.** FTM refuses a message with a wrong key. Numbers outside sensible limits are tidied up. Big differences between the numbers of the device and the calculation of FTM are marked.
4. **Calculate.** FTM uses the liters and the percent of the device. It calculates them itself from the size of the tank when they are missing, or when the size of the tank in the message differs too much from the size in FTM's own records. The remaining hours always come from FTM: the liters divided by the consumption of the generator (liters per hour).
5. **Store.** The database keeps two things: the newest numbers, and a summary of every 5 minutes (average, lowest, highest) for the history charts.
6. **Show.** The dashboard shows the numbers with a status. All pages with readings load new data by themselves while the browser tab is visible: every minute, and the technical page of a tank normally every 20 seconds, because there someone often waits for the next message of a device.

### What the statuses mean

| What is judged  | Rule                                                                                                                                                                                                                                                                       |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Device          | **Online** when the last data is not older than 2× the sending interval (at least 2 minutes), **Terlambat** (late) up to 4× (at least 5 minutes), and **Offline** after that. All pages use the same rule                                                                  |
| Fuel level      | Below 15% critical, below 30% low, below 50% needs attention, otherwise safe                                                                                                                                                                                               |
| Remaining hours | Below 13 hours critical, below 16 hours a warning, up to 24 hours limited, more than 24 hours safe                                                                                                                                                                         |
| Newest reading  | **Bacaan tidak wajar** (unusual reading) when the sensor reports 0 cm or less and nothing proves that the tank is really full. The pages then show no percent, liters, or hours, and ask for a check of the sensor on site                                                 |
| Overall status  | On the page **Analisis Teknis**, which only admins can open: **Offline** when the device is offline, **Kritis** (critical) when the fuel level or the remaining hours are critical, **Waspada** (needs attention) when anything else is not safe, and otherwise **Online** |

All charts are drawn from stored readings, never from an estimate. The periods **24 jam**, **7 hari**, and **30 hari** (24 hours, 7 days, 30 days) end now, and **Semua** (all) starts at the first reading and shows one average per day. Time without any data is marked with diagonal lines, so a device that stopped sending is visible right away.

## The parts of FTM, pictured as an office

FTM consists of two programs, both made with Next.js. The **web application** is the front office: it has the pages that people see. The **backend API** is the back office, where the work is done. It is organized like a tidy office: every part has its own task, and only deals with the parts that it is meant to deal with.

```mermaid
flowchart TB
  P[People with a browser] --> W[Front office<br/>web application<br/>apps/web]
  W -->|with the key of the front office| S
  D[Devices on the tanks] -->|with their own key| S
  S[Guard<br/>checks keys, sign-in, and roles] --> R[Counter<br/>API addresses<br/>src/app/api]
  R --> L[Service staff<br/>server/ of every module]
  L --> AR[Archive staff<br/>SQL repositories]
  AR --> DB[(Archive<br/>MySQL database)]
  K[List of settings<br/>src/lib/config] -. is read by .-> L
  K -. is read by .-> AR
```

| Part of the office | In the code                                                             | Its task                                                                                       |
| ------------------ | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Front office       | `apps/web/`                                                             | Shows the pages and passes every request on to the back office. It has no key to the archive   |
| Guard              | `src/proxy.ts`, `src/backend/access.ts`, sessions, CSRF, one-time codes | Only lets in the front office, known devices, and people who are signed in with the right role |
| Counter            | `src/app/api/` and `src/backend/` (API, queries, form actions)          | Receives requests and gives back results; it may not open the archive itself                   |
| Service staff      | `src/features/<module>/server/`                                         | Does the work: approves a request, passes on a help message, deletes test data                 |
| Archive staff      | The files in `server/repositories/`                                     | The only ones who write to the database and read from it (SQL commands)                        |
| Formulas           | Files with pure calculations, for example `tank-volume.ts`, `status.ts` | Calculate liters, percent, and status; they do not touch the database and are easy to test     |
| List of settings   | `src/lib/config/`                                                       | All settings in one place (address of the database, email, keys), each with an explanation     |

### Modules (departments)

| Module       | Takes care of                                                                                                  |
| ------------ | -------------------------------------------------------------------------------------------------------------- |
| `monitoring` | Tank data, calculations, dashboard, receiving data from devices                                                |
| `devices`    | Requests for new devices, approval, device keys, firmware packages, activation, settings and updates from afar |
| `admin`      | Data maintenance: deleting readings and cleaning up test data                                                  |
| `auth`       | Accounts, signing in, one-time codes for admins, sessions, the security log, Telegram                          |
| `helpdesk`   | The help button on the website, and passing messages on to the admins on Telegram                              |

This division is laid down in [ADR 0011](decisions/0011-module-structure-and-layer-rules.md).

### Example: a new device is installed

1. A staff member fills in the request form (name of the STO, size of the tank, load of the generator).
2. An admin reviews the request and approves it.
3. FTM creates the name of the device, its key, and its firmware package, and sends a download link to the email address of the staff member.
4. The staff member downloads the package and installs it on the device.
5. The first message from the device with the right key activates it, and it appears on the dashboard.

[Connect a device](connect-a-device.md) describes every step.

## Safety rails that work by themselves

The rules above are not only written down. A **machine checks them** every time the code changes. If something breaks a rule, the change is refused before it reaches the users.

| Safety rail                                      | What it prevents                                                                                         |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| Layer rules (ESLint)                             | A page or an API address opens the database directly, without the service staff                          |
| Border of the web application (ESLint and build) | Code for the database, passwords, or email gets into the front office                                    |
| The marker `server-only`                         | Database code or a secret is sent to the browser of a visitor                                            |
| Settings rule (ESLint)                           | Settings are read anywhere, outside the list of settings                                                 |
| Module import rule (ESLint)                      | The borders between modules become unclear, because code inside a module uses the path of another module |
| Prettier                                         | Code in many different writing styles                                                                    |
| TypeScript                                       | Data in the wrong shape, for example text in a place that needs a number                                 |
| Automatic tests (316, and 75 with MySQL)         | A formula, the device contract, or an important step changes without anyone noticing                     |
| Firmware tests                                   | The rules of firmware v2 change without anyone noticing                                                  |
| Dependency audit                                 | Libraries with a known security hole                                                                     |
| Format of commit messages                        | A history that is hard to read                                                                           |
| Source of pull requests into `main`              | A change that is not a release from `dev` goes straight into production                                  |

The numbers of tests were counted on 22 December 2026.

## From a change in the code to the users

```mermaid
flowchart TB
  A[Working branch<br/>a copy for one change] --> B[Pull request into dev<br/>a proposed change]
  B --> C{Automatic checks<br/>CI}
  C -- fail --> A
  C -- pass --> D[Reviewed, then merged into dev]
  D --> E{Release approved<br/>by the owner}
  E --> F[main = production<br/>the released version]
```

- Every change is made in its own branch and then proposed through a pull request.
- `dev` collects the changes that have passed the checks.
- `main` is the released version. A change only gets there after the owner has approved a release.
- Every change comes with proof that the application still behaves the same, unless a different behavior is announced.

## Words

| Word                 | Short meaning                                                                                        |
| -------------------- | ---------------------------------------------------------------------------------------------------- |
| API / API address    | An address that another program (for example a device) calls to send data or to ask for it           |
| Backend API          | The back office of FTM: the program with the logic and the connection to the database                |
| Branch               | A copy of the code for one change, so that nobody else is disturbed                                  |
| CI                   | The automatic checks on GitHub for every proposed change                                             |
| CSRF                 | Protection against another website that secretly triggers an action in FTM                           |
| Database / MySQL     | The place where data is stored permanently                                                           |
| Firmware             | The program that runs on the ESP8266 device                                                          |
| Module               | A group of code for one subject (monitoring, auth, helpdesk)                                         |
| One-time code (OTP)  | A code that works once, sent to the email address of an admin when signing in                        |
| Pull request (PR)    | A proposed change that is reviewed and checked before it is merged                                   |
| Repository (in code) | The part of the code that holds the commands to the database                                         |
| Server / browser     | A server is the computer on which FTM runs; a browser is the web program on the device of the user   |
| Environment variable | A setting that is filled in on the server (for example the address of the database), not in the code |
| Web application      | The front office of FTM: the program with the pages                                                  |

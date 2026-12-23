# Data model

**English** | [Bahasa Indonesia](id/data-model.md)

> **Compared with the migrations 001–012, the data types (`src/features/monitoring/types/monitoring.ts`), and the repositories on 22 December 2026.** Release 0.4.0 had the migrations 001–009; 010, 011, and 012 are new in release 0.5.0.

This page explains which data FTM keeps, what the important fields mean, and in which table they are.

## In simple words

```text
Site (with its region: Regional -> Wilayah -> area)
  -> Tank
    -> Device
      -> Reading
```

This means:

- a site is a place, for example a telephone exchange building (STO), and belongs to a region;
- a site can have one or more tanks;
- a device watches one tank;
- a device sends many readings;
- the status and the charts are made from the readings.

How a new device gets in:

```text
A user requests a device
  -> an admin reviews the request
  -> FTM creates the device key and the firmware package
  -> the user downloads the firmware
  -> the device sends its first message
  -> the site, the tank, and the device become active on the dashboard
```

## Site

A site is a place in the operation. Examples from the example data:

```text
STO Contoh A
STO Contoh B
STO Contoh C
```

| Field                    | Meaning                                      |
| ------------------------ | -------------------------------------------- |
| `id`                     | Internal name of the site                    |
| `code`                   | Short code of the site                       |
| `name`                   | Name of the site                             |
| `regionalLabel`          | Largest group of sites, for example `TREG 5` |
| `wilayahLabel`           | Group below it, for example `TIF 3`          |
| `areaLabel`              | Name of the area                             |
| `latitude` / `longitude` | Coordinates, typed in by hand (may be empty) |
| `isActive`               | Whether the site is active                   |

The possible values for `regionalLabel` and `wilayahLabel` are fixed in the code (`location-taxonomy.ts`). The application calculates the point on the map from the coordinates; there is no separate field for it.

## Tank

| Field                     | Meaning                                                                        |
| ------------------------- | ------------------------------------------------------------------------------ |
| `id`                      | Internal name of the tank                                                      |
| `siteId`                  | Site of the tank                                                               |
| `name`                    | Name of the tank                                                               |
| `shape`                   | `horizontal-cylinder` (lying cylinder) or `rectangular`                        |
| `capacityLiter`           | Capacity                                                                       |
| `diameterCm`              | Diameter of a lying cylinder                                                   |
| `lengthCm`                | Length                                                                         |
| `widthCm` / `heightCm`    | Width and height of a rectangular tank                                         |
| `sensorMountHeightCm`     | Distance from the sensor to the line of a full tank, taken off by the firmware |
| `consumptionLiterPerHour` | Assumed consumption per hour                                                   |
| `lowLevelPercent`         | Low limit; shown and compared, but not used for the status                     |
| `criticalLevelPercent`    | Critical limit; shown and compared, but not used for the status                |
| `isActive`                | Whether the tank is active                                                     |

[Domain model and calculations](domain-model.md#the-sensor-reference) explains why a wrong `sensorMountHeightCm` makes a tank look too full. The website and the server refuse a value that is empty, 0, or not smaller than the height of the tank. For an active device it only changes with the first message of a new program ([rules for the sensor distance](firmware-v2-packages.md#rules-for-the-sensor-distance)).

## Device

| Field                       | Meaning                                                              |
| --------------------------- | -------------------------------------------------------------------- |
| `id`                        | Internal name of the device                                          |
| `code`                      | Name of the device that it sends in the header                       |
| `siteId`                    | Site of the device                                                   |
| `tankId`                    | Tank that it watches                                                 |
| `label`                     | Name of the device for people                                        |
| `expectedReportIntervalSec` | Interval in which it should send                                     |
| `apiKeyHash`                | Hash of the device key (a scrambled form that cannot be turned back) |
| `isActive`                  | Whether the device is active                                         |

One device of the example data:

```text
code: demo-tph-01
tankId: tank-tph-main
expectedReportIntervalSec: 300
```

The installed devices send about every 20 seconds. The interval decides when a device counts as online, late, or offline. It does not change the number of rows in the history, because the history always has one row for 5 minutes.

## Device request

A device request holds the data before a device is really active. Thanks to it, nobody in the field has to invent a device name or a key.

| Field                                                        | Meaning                                                                                              |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `requestCode`                                                | Code of the request, easy to find for an admin                                                       |
| `requesterEmail`                                             | Email address of the person who asks                                                                 |
| `status`                                                     | State of the review and the installation                                                             |
| `siteName`                                                   | Name of the STO on the dashboard                                                                     |
| `regionalLabel` / `wilayahLabel` / `areaLabel`               | Region, from the largest group to the one closest to the STO                                         |
| `latitude` / `longitude`                                     | Coordinates for the map, typed in by hand                                                            |
| `deviceCode`                                                 | Name of the device, created by FTM                                                                   |
| `deviceSensorType`                                           | Type of sensor; at present only for fuel                                                             |
| `tankShape`                                                  | Shape of the tank                                                                                    |
| `capacityLiter`                                              | Capacity that FTM calculates from the size; nobody types it in                                       |
| `lengthCm`, `widthCm`, `heightCm`, `diameterCm`              | Size of the tank, depending on its shape                                                             |
| `sensorMountHeightCm`                                        | Distance from the sensor to the line of a full tank (the field **Jarak sensor ke garis penuh (cm)**) |
| `loadValue`, `loadUnit`, `dieselEngineCapacityKva`, `cosPhi` | Load of the generator, from which the consumption is estimated                                       |
| `hardwareProfileId`                                          | ESP8266 model, sensor, and pins that the firmware uses                                               |
| `firmwareTemplateId`                                         | Firmware template for the package                                                                    |

Important:

- A user cannot freely fill in the site code, the device name, the device key, the capacity, the consumption, the low and critical limits, or the sending interval.
- FTM creates the codes and the key.
- The capacity comes from the size of the tank.
- The consumption comes from the load, the capacity of the diesel engine, and cos phi ([formula](domain-model.md#where-the-consumption-comes-from)).
- The limits are 30% and 15%. The sending interval comes from the firmware template, or from the hardware profile if the template has none.

| Status                                               | Meaning                                                    |
| ---------------------------------------------------- | ---------------------------------------------------------- |
| `pending_admin_review`                               | Waits for an admin                                         |
| `approved_waiting_package`, `approved_package_ready` | Approved; the package is being made or is ready            |
| `waiting_firmware_download`                          | The link has been sent; waits for the download             |
| `waiting_first_valid_ping`                           | Downloaded; waits for the first message with the right key |
| `active`                                             | The device is active and visible on the dashboard          |
| `rejected`, `revoked`, `expired`                     | The request can no longer be used                          |

## Firmware package

A firmware package is a ZIP file that FTM makes after an admin has approved the request. The package for firmware v1 contains:

```text
solar_tank_firmware.ino
device_config.h
hardware_profile.h
README_LANGKAH_UPLOAD.md
manifest.json
```

The package for firmware v2 contains more source files ([firmware v2](firmware-v2.md)).

A package holds the device key and the settings from the request. In the database the content of the ZIP is encrypted with `DEVICE_PACKAGE_ENCRYPTION_KEY`. The download link is limited in time and in the number of downloads, so that the key does not spread.

The field `package_purpose` says what a package is for: `initial` for a new device, or `firmware_change` for a new firmware on an active device.

## Reading

| Field                              | Meaning                                                                                                                 |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `id`                               | Name of the reading                                                                                                     |
| `deviceId`                         | Device that sent it                                                                                                     |
| `tankId`                           | Tank that was measured                                                                                                  |
| `measuredAt`                       | Time of the measurement, from the device or from the server                                                             |
| `receivedAt`                       | Time at which the server received it                                                                                    |
| `sensorDistanceCm`                 | Height of the empty space: from the line of a full tank down to the fuel. A negative or missing distance is stored as 0 |
| `fuelHeightCm`                     | Height of the fuel                                                                                                      |
| `volumeLiter`                      | Estimated volume                                                                                                        |
| `fillPercent`                      | Fill level in percent                                                                                                   |
| `runtimeHour`                      | Estimated remaining hours                                                                                               |
| `batteryVolt`                      | Voltage of the device, if it was sent                                                                                   |
| `rssiDbm`                          | Strength of the Wi-Fi signal, if it was sent                                                                            |
| `rawPayload`                       | The complete message, for finding errors                                                                                |
| `quality`                          | Where each number comes from, and whether the tank settings need a review                                               |
| `resolution`                       | `raw` (single reading), `5m` (5-minute summary), or `latest` (newest snapshot)                                          |
| `bucketStart`, `bucketEnd`         | Start and end of the 5 minutes                                                                                          |
| `sampleCount`                      | Number of readings in one summary                                                                                       |
| `volumeLiterMin`, `volumeLiterMax` | Lowest and highest volume in these 5 minutes                                                                            |
| `fillPercentMin`, `fillPercentMax` | Lowest and highest percent in these 5 minutes                                                                           |

`quality` answers these questions:

- does the time come from the device or from the server?
- do the height, the volume, and the percent come from the device, or did the backend calculate them?
- the remaining hours always come from the backend;
- do the tank settings in the message match the registry?

If they differ a lot, the reading has this status, and the pages for admins show that someone should look at it:

```text
config_mismatch
```

About the times:

- `measuredAt` and `receivedAt` are stored in UTC (universal time). The API returns them as ISO text that ends with `Z`;
- the pages show Jakarta time, so that the result is the same on every server;
- if the time of a device is too far from the time of the server, FTM uses the time of the server and adds a warning to `quality`.

## Status

A status is not stored. It is calculated from the reading and the settings each time a page needs it:

| Status              | Based on                 |
| ------------------- | ------------------------ |
| `runtimeStatus`     | the remaining hours      |
| `levelStatus`       | the fill level           |
| `deviceStatus`      | the age of the last data |
| `operationalStatus` | the three above together |

The limits are in [Domain model and calculations](domain-model.md#status-of-the-remaining-hours).

## All tables

There are 26 tables. A migration is a numbered script that changes the structure of the database.

| Table                                   | Content                                                                                                                      | Migration     |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------- |
| `monitoring_sites`                      | Sites, with their region and coordinates                                                                                     | 001, 009      |
| `monitoring_tanks`                      | Tanks and their settings                                                                                                     | 001           |
| `monitoring_devices`                    | Devices, active or prepared, with the hash of their key                                                                      | 001           |
| `monitoring_readings`                   | History: older single readings and the 5-minute summaries                                                                    | 001, 007      |
| `monitoring_latest_readings`            | Newest snapshot, one row for each device, with the complete last message                                                     | 007           |
| `monitoring_firmware_templates`         | Firmware v1 and v2, with the interval that belongs to them (`expected_report_interval_sec`; v2: 120 seconds)                 | 004, 010      |
| `monitoring_hardware_profiles`          | Kinds of hardware: ESP8266 model, sensor, and pins                                                                           | 004           |
| `monitoring_device_requests`            | Device requests                                                                                                              | 004, 005, 009 |
| `monitoring_device_packages`            | Firmware packages, encrypted                                                                                                 | 004, 010      |
| `monitoring_device_provisioning_events` | Events of requests, packages, emails, and remote maintenance; also the sensor distance of a package that waits               | 004           |
| `monitoring_ingest_events`              | Meant for unusual messages; nothing writes to it yet                                                                         | 004           |
| `monitoring_device_maintenance_state`   | Last check-in of a device: its program and settings                                                                          | 011           |
| `monitoring_device_config_changes`      | Remote settings that an admin asked for, and whether the device confirmed them                                               | 011           |
| `monitoring_firmware_images`            | Signed programs for one device. The file itself is encrypted in a folder outside the database                                | 011           |
| `monitoring_device_firmware_updates`    | Program updates: state, attempts, and the reason of a failure                                                                | 011           |
| `auth_users`                            | Accounts                                                                                                                     | 002, 003, 008 |
| `auth_user_photos`                      | Profile photos: one small JPEG (320 x 320 pixels, at most 60 KB) for each person who has one; it is deleted with the account | 012           |
| `auth_access_requests`                  | Requests for access                                                                                                          | 002           |
| `auth_sessions`                         | Signed-in sessions, with the hash of their token                                                                             | 002           |
| `auth_otp_codes`                        | One-time codes, as a hash                                                                                                    | 002           |
| `auth_audit_events`                     | Audit log of the accounts, of deletions, and of new sensor distances                                                         | 002           |
| `auth_rate_limits`                      | Counters for the request limits                                                                                              | 002           |
| `auth_password_reset_tokens`            | Tokens for a new password, as a hash                                                                                         | 003           |
| `auth_email_verification_tokens`        | Tokens to confirm an email address, as a hash                                                                                | 003           |
| `auth_telegram_bind_tokens`             | Tokens to link Telegram, as a hash                                                                                           | 003           |
| `helpdesk_sessions`                     | Sessions of the help window                                                                                                  | 006           |
| `helpdesk_messages`                     | Messages in these sessions                                                                                                   | 006           |

At any time a device has at most one remote setting that waits and one active program update. The database itself makes sure of this.

The database only accepts these values in the other status fields:

| What                                    | Possible values                                                             |
| --------------------------------------- | --------------------------------------------------------------------------- |
| Firmware package (`package_status`)     | `ready`, `downloaded`, `activated`, `expired`, `revoked`, `failed`          |
| Remote setting                          | `pending`, `applied`, `rejected`, `replaced`                                |
| Program update, with at most 3 attempts | `pending`, `in_progress`, `success`, `failed`, `cancelled`                  |
| Account                                 | `pending`, `active`, `suspended`, `disabled`; the role is `user` or `admin` |
| Request for access                      | `pending`, `approved`, `rejected`, `cancelled`                              |
| Session of the help window              | `open`, `closed`                                                            |

## What an admin can delete

Deleting is meant for test data, for example to start the tests of a device again from zero. The server only deletes when the request carries a fixed sentence. For the actions on many sites at once, an admin has to type it; for one STO, the confirmation dialog sends it. Accounts (with their sessions, codes, and audit log), firmware templates, and hardware profiles always stay.

| Action                                                           | Sentence                | What is deleted                                                                                                                  |
| ---------------------------------------------------------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Clean up one device request                                      | `BERSIHKAN ITEM DEVICE` | The request with its packages and events, and its device with all readings. The tank and the site only if nothing else uses them |
| Delete the data of one STO, on the dashboard (**Hapus STO ini**) | `HAPUS DATA STO`        | The tank with its devices, readings, requests, packages, and events. The site only if nothing else uses it                       |
| **Kosongkan riwayat bacaan** of one STO, on the dashboard        | `RESET READING STO`     | The snapshot and the whole history of the tank. The tank and the device stay                                                     |
| **Kosongkan riwayat semua STO** (all), on the dashboard          | `RESET SEMUA READING`   | All snapshots and the whole history of all tanks. Sites, tanks, and devices stay                                                 |

What is deleted is gone for good; only a [backup](database-backup.md) can bring it back. Each of these actions leaves an entry in the audit log: who did it, when, which sites, devices, and requests, how many rows of the history, and the time from the first to the last deleted reading. The content of the readings is not in the log. The entry is written in the same transaction as the deletion, so if it cannot be written, nothing is deleted.

The forms to clean up several requests or all device data at once were taken off the page in July 2026. The server code for "all device data" still exists, but nothing uses it ([known deviations](architecture.md#known-deviations)). If everything has been deleted, the dashboard is empty until a new device is approved or the registry is filled again.

## How readings are stored

| Mode     | What it does                                                   |
| -------- | -------------------------------------------------------------- |
| `memory` | Usual for development; the data is gone when the program stops |
| `mysql`  | The readings are stored in MySQL                               |

The storage in memory:

- is fast and needs no database;
- moves its example readings to the present time at the start, so that they do not look old;
- forgets everything when the backend starts again;
- is good enough to try the simulator and the API, but not for production.

The storage in MySQL:

- `monitoring_latest_readings` holds exactly one row for each device, for the live view;
- `monitoring_readings` holds the older single readings and the new 5-minute summaries;
- each message updates the snapshot and the 5-minute summary in one transaction;
- the main value of a `5m` row is the running average, next to the lowest, the highest, and `sample_count`;
- the complete message is only in the newest snapshot, not in every row of the history;
- the history of a tank is read for that tank only;
- the overview reads the newest reading of each tank, so a tank that seldom sends is not pushed out by the others;
- the overview compares the snapshot with the newest row of the history and uses the one with the later `receivedAt`;
- `DATETIME` values are always read as UTC;
- the registry can also be filled from a local file that is not committed ([steps](deployment.md#register-real-sites-and-devices));
- no old readings are deleted automatically. The history grows by up to 288 rows a day for each device;
- production still needs operating procedures for backups, restores, new keys, and monitoring of the database.

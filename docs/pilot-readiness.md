# First rollout target of 5 STOs

**English** | [Bahasa Indonesia](id/pilot-readiness.md)

> **Historical record of 14 July 2026.** This page describes the past and is no longer updated. The present state is in [operational status](current-operational-truth.md), and the direction of the development in the [decision records](decisions/README.md). Several steps and addresses below no longer work. For today's steps, read [Put FTM online](deployment.md) and [Connect a device](connect-a-device.md).

This document explains how to extend the operational pilot to the first target of 5 STOs with approved data. On 13–14 July 2026 the checked state is 3 sites, 3 tanks, and 3 registered devices; the number 5 in this document is the target of the next step, and not a claim about sites that are already active. The goal is to prove this flow:

```text
real device or smoke test
  -> POST /api/ingest
  -> MySQL live snapshot + 5-minute summary
  -> dashboard
  -> tank details
```

This document goes slowly on purpose, so that readers outside IT can follow it.

## Status

What exists:

- a pilot deployment that is active on Vercel;
- MySQL in the cloud as a choice for the storage;
- the registry of sites/tanks/devices from MySQL;
- the grouping of sites into Regional, Wilayah, Area, and STO;
- a check of the key of each device;
- tidying up the messages of real devices;
- a comparison of the settings in a message with the registry;
- a script that applies the pilot registry;
- a script that makes a device key and its hash;
- a script for a smoke test of receiving data.
- a dashboard map based on the coordinates of the registry.
- signing in, requests for access, user sessions, the roles admin/user, one-time codes for admins, password reset, email confirmation, and an audit log of the accounts, based on MySQL.

What is not final yet:

- SMTP for production and an official email domain;
- Turnstile for production in the public forms;
- additional protection outside the application that limits dangerous traffic to the ingest address;
- an audit log only for failed ingest requests;
- a backup of the production database;
- the final decision about the server;
- the connection to RTU/Modbus;
- an MQTT broker.

## Safety rules

Do not commit:

- `config/pilot-registry.local.json`;
- `.env.local`;
- a real device key;
- the connection string of a database;
- an internal IP address;
- coordinates that may not be shared yet;
- a screenshot that shows a credential.

Only this safe template may be committed:

```text
config/pilot-registry.example.json
```

## Important files

| File                                 | What it is for                                                               |
| ------------------------------------ | ---------------------------------------------------------------------------- |
| `config/pilot-registry.example.json` | an example of the format of the pilot registry                               |
| `config/pilot-registry.local.json`   | the real local file; make it yourself, and never commit it                   |
| `scripts/generate-device-key.mjs`    | makes a device key and its hash                                              |
| `scripts/apply-pilot-registry.mjs`   | checks the registry and applies it to MySQL                                  |
| `scripts/smoke-pilot-ingest.mjs`     | sends a message in the real format for a quick test                          |
| `docs/field-pilot-5-sto-guide.md`    | the field guide for 5 STOs, from the coordinates to a device that sends data |

## The large steps

```text
1. Prepare the MySQL database.
2. Prepare .env.local for MySQL, accounts, SMTP, and CAPTCHA, depending on the target.
3. Make a key and a hash for each device.
4. Copy the registry template to a local file.
5. Fill in 5 STOs, approved coordinates, tanks, devices, and hashes.
6. Check the registry with a dry run.
7. Apply the registry to MySQL.
8. Check /api/ready.
9. Send a smoke test message.
10. Open the dashboard and the details.
```

## 1. Prepare the environment

For MySQL in the cloud such as Aiven, `.env.local` needs at least:

```env
SOLAR_TANK_STORAGE_DRIVER="mysql"
MYSQL_DATABASE_URL="mysql://user:password@host:port/database"
MYSQL_CONNECTION_LIMIT="1"
MYSQL_SSL_MODE="required"
SOLAR_TANK_ALLOW_GLOBAL_DEVICE_KEY_FALLBACK="false"
AUTH_SECRET="replace-with-a-secret-of-32-characters-or-more"
AUTH_REQUIRE_ADMIN_OTP="true"
AUTH_ENABLE_REGISTER="true"
AUTH_ALLOW_PASSWORD_RESET="true"
AUTH_REQUIRE_EMAIL_VERIFICATION_FOR_APPROVAL="true"
AUTH_CAPTCHA_PROVIDER="turnstile"
NEXT_PUBLIC_AUTH_CAPTCHA_SITE_KEY="site-key-turnstile"
AUTH_CAPTCHA_SECRET_KEY="secret-key-turnstile"
```

If the provider gives you a CA certificate:

```env
MYSQL_SSL_CA="-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----"
```

Note:

```text
After a change in .env.local, start the development server again.
The refresh button of the dashboard does not read the settings again.
```

## 2. Run the migrations

The migrations make the tables that the monitoring and the accounts need:

```powershell
pnpm db:setup:mysql
pnpm auth:create-admin
```

If the database was made before the operational fields of the device request existed, also run these migrations:

```powershell
pnpm db:migrate:device-provisioning
pnpm db:migrate:device-request-fields
pnpm db:migrate:reading-rollup
pnpm db:migrate:auth-telegram
pnpm db:migrate:site-taxonomy
```

For an operational database that already holds data, run `pnpm db:backup:mysql` before the migration. The migration for the summary does not delete the old single readings; it adds to the structure, fills in the newest snapshots, and prepares the 5-minute history for the new way of storing.

If it fails, check:

- `MYSQL_DATABASE_URL`;
- the encryption and the CA;
- the state of the database;
- the list of allowed addresses at the provider, if there is one;
- the internet connection.

## 2.1 Clean up device and test data if you have to start again

Use this step when the team wants to delete temporary device data, for example after testing a firmware template and before the data of real devices is entered.

> **Note of 31 October 2026:** steps 3, 6, and 7 below no longer match the pages. The boxes to tick several requests and the choice to reset everything were taken off the page **Tinjau Pengajuan** (review of requests) in July 2026. What exists now: **Hapus data** (delete the data) for each request, and on the dashboard cards of an admin the icons **Reset reading** and **Hapus data monitoring** (delete the monitoring data) for each STO, and **Reset semua reading** (reset all readings). See the [data model](data-model.md#what-an-admin-can-delete).

The safe steps:

1. Sign in as an admin.
2. Open the page **Tinjau Pengajuan** (review of requests):

```text
http://localhost:3000/dashboard/admin/device-requests
```

or the domain of the deployment that is in use.

3. If old data appears on the cards of the dashboard and does not come from a new request, open the dashboard and click the icon **X** on the card of that STO.
4. If only one device request has to be deleted, find its card and click **Hapus data** (delete the data).
5. If there are already many requests, use the search field or the filter for the status on the page **Tinjau Pengajuan**.
6. If several requests have to be deleted, tick **Pilih hapus** (choose for deletion) on their cards, enter the confirmation sentence at **Hapus pengajuan yang dicentang** (delete the ticked requests), and click **Bersihkan pilihan** (clean up the chosen ones).
7. If all monitoring data of the devices has to be emptied, open **Opsi lanjutan: reset semua data monitoring** (advanced option: reset all monitoring data) and type the confirmation sentence that is asked for.
8. Read the confirmation of the browser before you agree.
9. Check the message that it worked.
10. Open the dashboard to make sure that the application still works. After a reset of everything it is normal that `/api/ready` reports an incomplete registry, until device data is made again.

What is cleaned up:

- `monitoring_ingest_events`;
- `monitoring_device_provisioning_events`;
- `monitoring_device_packages`;
- `monitoring_device_requests`;
- `monitoring_readings`;
- `monitoring_devices`;
- `monitoring_tanks`;
- `monitoring_sites`, if no other device/tank uses them anymore.

What is not cleaned up:

- the accounts of admins and users;
- the sessions and the audit log of the accounts;
- the firmware templates;
- the hardware profiles;
- the settings of the environment.

After certain items have been cleaned up, only the data that belongs to them is gone. After a reset of everything, it is normal that the dashboard is empty until a new device request has been approved or the device registry has been made again.

## 3. Make a key and a hash for each device

Every device of the pilot must have a key of its own.

Run:

```powershell
pnpm pilot:hash-key
```

The output has two parts:

```text
DEVICE_KEY_ASLI_SIMPAN_AMAN
API_KEY_HASH_UNTUK_DATABASE
```

The first one is the real key: keep it safe. The second one is the hash for the database. The hash goes into the registry:

```text
sha256:...
```

The real key is only used in the firmware of the device, or for a smoke test.

If you already have a key from a device:

```powershell
$env:DEVICE_KEY="real-device-key"
pnpm pilot:hash-key
```

The script does not show the key from the environment again. It only shows the hash.

## 4. Make the local registry

Copy the template:

```powershell
Copy-Item config/pilot-registry.example.json config/pilot-registry.local.json
```

Edit:

```text
config/pilot-registry.local.json
```

What has to be replaced:

- the names of the 5 STOs, with data that may be used;
- the Regional, the Wilayah, and the Area of each STO, following the approved structure of the organization;
- the real, approved coordinates;
- `coordinateStatus` becomes `approved`;
- the final code of each device;
- the final hash of each device key;
- the capacity and the size of the tanks;
- the sending interval of the devices.

An example of the important part:

```json
{
  "id": "site-tph",
  "code": "CONTOH-A",
  "name": "STO Contoh A",
  "regionalLabel": "TREG 5",
  "wilayahLabel": "TIF 3",
  "areaLabel": "Area Contoh",
  "latitude": -0.123456,
  "longitude": 100.123456,
  "coordinateStatus": "approved",
  "tank": {
    "shape": "rectangular",
    "capacityLiter": 540,
    "lengthCm": 150,
    "widthCm": 60,
    "heightCm": 60,
    "sensorMountHeightCm": 60,
    "lowLevelPercent": 30,
    "criticalLevelPercent": 15,
    "consumptionLiterPerHour": 25
  },
  "device": {
    "code": "pilot-contoh-a-01",
    "expectedReportIntervalSec": 20,
    "apiKeyHash": "sha256:hasil_hash_di_sini"
  }
}
```

## 5. Check the registry without writing to the database

Run:

```powershell
pnpm pilot:registry --dry-run
```

If it works, the script shows a summary of 5 STOs.

If it fails, follow the error message. Examples:

| Error                                              | Meaning                                                  |
| -------------------------------------------------- | -------------------------------------------------------- |
| `coordinateStatus harus approved`                  | the coordinates are not marked as approved yet           |
| `apiKeyHash masih hash placeholder`                | no real hash of a key has been made yet                  |
| `criticalLevelPercent harus lebih kecil`           | the critical limit must not be higher than the low limit |
| `Registry pilot wajib berisi minimal 5 site aktif` | there are not enough STOs                                |

## 6. Apply the registry to MySQL

If the dry run worked:

```powershell
pnpm pilot:registry
```

The script does an upsert of:

- `monitoring_sites`;
- `monitoring_tanks`;
- `monitoring_devices`.

An upsert means:

```text
If the data does not exist yet, it is made.
If the data already exists, it is updated.
```

The script does not delete the history of the readings.

## 7. Check the readiness

Locally:

```powershell
curl.exe http://localhost:3000/api/ready
```

Vercel:

```powershell
curl.exe https://solar-tank-monitoring-system.vercel.app/api/ready
```

What to look for:

```text
ok: true
status: ready
storageDriver: mysql
mysql: ok
mysql-reference-registry: active
mysql-reading-rollup: active
mysql-location-taxonomy: active
```

## 8. Smoke test of a message

A smoke test sends a message without waiting for a physical device.

Locally:

```powershell
$env:PILOT_API_BASE_URL="http://localhost:3000"
$env:PILOT_DEVICE_ID="pilot-contoh-a-01"
$env:PILOT_DEVICE_KEY="real-key-of-device-contoh-a"
pnpm pilot:smoke
```

Vercel:

```powershell
$env:PILOT_API_BASE_URL="https://solar-tank-monitoring-system.vercel.app"
$env:PILOT_DEVICE_ID="pilot-contoh-a-01"
$env:PILOT_DEVICE_KEY="real-key-of-device-contoh-a"
pnpm pilot:smoke
```

Without other options, the message uses this technical example:

```text
rectangular tank 150 x 60 x 60 cm
capacity 540 L
distance 10.2 cm
height of the fuel 49.8 cm
volume 448.2 L
fill level 83%
consumption 25 L/hour
remaining time 17.93 hours
```

To see the message without sending it:

```powershell
pnpm pilot:smoke --dry-run
```

To change the distance:

```powershell
pnpm pilot:smoke --distance-cm 18.5
```

If the answer is `401`:

```text
The key is wrong, or the hash in the registry does not match.
```

If the answer is `404`:

```text
The device is not in the MySQL registry yet.
```

If the answer is `500`:

```text
Storing in the database failed. Check /api/ready.
```

If it works but `needsReview=true`:

```text
The message arrived, but its settings differ from the registry.
Check the size, the capacity, the shape, and the consumption per hour.
```

## 9. Check the dashboard

Open:

```text
https://solar-tank-monitoring-system.vercel.app/dashboard
```

What you should see:

- the dashboard shows at least 5 STOs after the pilot registry has been applied;
- the map of the dashboard shows points from the latitude and longitude of the registry;
- the search and the filter of the map find the STO you are looking for;
- the STO that just got a smoke test message has new data;
- the device is not offline, if new data arrived and the interval is right;
- the tank details show the volume, the percent, the remaining hours, and the state of the settings.

Details:

```text
https://solar-tank-monitoring-system.vercel.app/dashboard/tanks/tank-tph-main
```

## 10. Where a real device sends to

Address:

```text
POST https://solar-tank-monitoring-system.vercel.app/api/ingest
```

Headers:

```http
Content-Type: application/json
X-Device-Id: pilot-contoh-a-01
X-Device-Key: <real device key>
```

The smallest message that is recommended:

```json
{
  "device": "pilot-contoh-a-01",
  "ts": 1780000000,
  "tank_shape": "rectangular",
  "capacity_liter": 540,
  "length_cm": 150,
  "width_cm": 60,
  "height_cm": 60,
  "sensor_mount_height_cm": 60,
  "low_level_percent": 30,
  "critical_level_percent": 15,
  "consumption_liter_per_hour": 25,
  "distance": 10.2,
  "distance_cm": 10.2,
  "voltage": 3.7,
  "rssi": -54,
  "raw": {
    "local_H_cm": 49.8,
    "local_volume_l": 448.2,
    "local_percent": 83,
    "wifi_rssi": -54
  }
}
```

Notes for the firmware:

- do not show a key in a public screenshot;
- make sure that the device ID is the same as in the registry;
- make sure that the real key matches the hash in the database;
- use HTTPS;
- the sending interval follows `expectedReportIntervalSec`;
- if the address changes, the firmware has to be pointed to the new URL.
- the latitude and the longitude for the map come from the registry, which is filled in by hand, and not from the device.

A longer guide for the field is in:

```text
docs/field-pilot-5-sto-guide.md
```

## 11. Checklist for a demo to the team

Before the demo:

```powershell
curl.exe https://solar-tank-monitoring-system.vercel.app/api/health
curl.exe https://solar-tank-monitoring-system.vercel.app/api/ready
curl.exe https://solar-tank-monitoring-system.vercel.app/api/dashboard/overview
```

Make sure that:

- `/api/health` works;
- `/api/ready` works;
- the registry has the number that the pilot aims for;
- the smoke test message works;
- the dashboard changes;
- the numbers in the details match the message;
- no credential is on the screen;
- the data that is shown may be shared.

A safe sentence for a report:

```text
The flow of the web monitoring pilot can already be tried:
a registry of 5 STOs is prepared in MySQL,
a device sends a message to /api/ingest,
the API checks the device and its key,
the data goes into the database,
the dashboard reads the newest data,
and the tank details show the volume, the percent, the remaining hours, and the state of the settings.
```

## 12. Limits of the pilot

This pilot does not mean final production yet.

Before production, these are still needed:

- SMTP and Turnstile for production;
- additional protection in the network, outside the rate limit of the application;
- an audit log only for failed ingest requests;
- practicing the restore of a database backup;
- replacing device keys through the interface or an official procedure;
- monitoring of the server;
- an operating procedure for a device that is offline;
- a check of the safety of the devices;
- the approval of the site data;
- the final decision about the server.

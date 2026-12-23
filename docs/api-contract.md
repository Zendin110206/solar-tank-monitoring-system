# API contract

**English** | [Bahasa Indonesia](id/api-contract.md)

> **Compared with the code on the branch `dev` on 22 December 2026.** The answers for `/api/ingest`, `/api/health`, and the access rules were produced by the real code with the example data.

This page lists the addresses of the FTM API, who may use them, and which data they expect and return. API means that a program, and not a person, calls these addresses.

## Two base addresses

FTM runs as two programs, and each has its own address. On your own computer:

| Program         | Address                 | Who uses it                                                               |
| --------------- | ----------------------- | ------------------------------------------------------------------------- |
| Web application | `http://localhost:3000` | People and their browser. A relay passes allowed addresses to the backend |
| Backend API     | `http://127.0.0.1:3001` | Devices and the simulator                                                 |

The backend refuses calls that do not come from the web application, except the health check and the three addresses for devices. The web application refuses the addresses for devices with HTTP `404`. [Architecture](architecture.md#who-may-talk-to-the-backend) explains these rules.

For every request to the web application that changes something, the header `Origin` must be the address of the web application itself. A browser sends it automatically; with `curl` you have to add it. Without it the answer is HTTP `403`.

## All addresses

What the column "Access" means: **public** (no sign-in), **session** (a signed-in user or admin), **admin**, **device** (the key of a device), **token** (a one-time token in the address or the content), **Telegram** (a secret that only Telegram and FTM know).

| Method        | Address                               | Access         | What it does                                                     |
| ------------- | ------------------------------------- | -------------- | ---------------------------------------------------------------- |
| `GET`         | `/api/health`                         | public         | Shows that the application is alive, without the database        |
| `GET`         | `/api/ready`                          | admin or token | Shows whether the storage and the settings are ready             |
| `GET`         | `/api/dashboard/overview`             | session        | Summary of all sites and tanks                                   |
| `GET`         | `/api/tanks/[tankId]`                 | session        | Details of one tank                                              |
| `GET`         | `/api/tanks/[tankId]/readings`        | session        | Newest readings of one tank                                      |
| `GET`         | `/api/tanks/[tankId]/readings/daily`  | session        | Returns one average per day since the first reading              |
| `GET`         | `/api/tanks/[tankId]/readings/export` | session        | Downloads the readings of one tank as a CSV file                 |
| `GET`         | `/api/device-packages/download`       | token          | Downloads a firmware package (ZIP) from the link in the email    |
| `POST`        | `/api/device-packages/admin-download` | admin          | Downloads the newest package of a device request, without a link |
| `POST`        | `/api/device-maintenance/images`      | admin          | Uploads a program update for one device                          |
| `POST`        | `/api/helpdesk/session`               | public         | Opens or continues a help desk session                           |
| `GET`, `POST` | `/api/helpdesk/messages`              | public         | Reads and sends help desk messages                               |

Addresses for devices, only on the backend:

| Method | Address                            | Access | What it does                                              |
| ------ | ---------------------------------- | ------ | --------------------------------------------------------- |
| `POST` | `/api/ingest`                      | device | Receives a reading from a device or the simulator         |
| `POST` | `/api/device-maintenance/check-in` | device | Firmware v2 reports its settings and may receive an order |
| `GET`  | `/api/device-maintenance/firmware` | device | Firmware v2 downloads one piece of a program update       |

Addresses for accounts, all under `/api/auth/`:

| Method          | Address                               | Access   | What it does                                              |
| --------------- | ------------------------------------- | -------- | --------------------------------------------------------- |
| `POST`          | `/api/auth/login`                     | public   | Signs in with an email address or username and a password |
| `POST`          | `/api/auth/login/verify-otp`          | public   | Checks the one-time code of an admin                      |
| `POST`          | `/api/auth/logout`                    | public   | Signs out and ends the present session                    |
| `GET`           | `/api/auth/me`                        | session  | Shows who is signed in                                    |
| `PUT`, `DELETE` | `/api/auth/me/photo`                  | session  | Saves or deletes the own profile photo                    |
| `GET`           | `/api/auth/photos/{userId}`           | session  | Shows a profile photo, only to its owner and to admins    |
| `POST`          | `/api/auth/register-request`          | public   | Asks for access as a new user                             |
| `GET`           | `/api/auth/email/verify`              | token    | Confirms an email address, then opens the sign-in page    |
| `POST`          | `/api/auth/email/resend-verification` | public   | Sends the confirmation email again                        |
| `POST`          | `/api/auth/password/forgot`           | public   | Asks for a link to reset the password                     |
| `POST`          | `/api/auth/password/reset`            | token    | Sets a new password with the token from the link          |
| `POST`          | `/api/auth/password/change`           | session  | Changes the password of the signed-in user                |
| `GET`           | `/api/auth/sessions`                  | session  | Lists the active sessions of the user                     |
| `POST`          | `/api/auth/sessions/revoke`           | session  | Ends another session of the user                          |
| `POST`          | `/api/auth/telegram/bind/start`       | session  | Makes a token that links Telegram to the account          |
| `POST`          | `/api/auth/telegram/webhook`          | Telegram | Linking, bot commands, and help desk answers              |

Two more addresses, `/api/internal/query` and `/api/internal/action`, exist only for the web application. They need its secret key, and their content can change at any time. Do not build anything on them.

Almost every answer has one of these two forms. The error text is Indonesian and meant for the user:

```json
{ "ok": true, "data": {} }
```

```json
{ "ok": false, "error": "Autentikasi diperlukan." }
```

`Autentikasi diperlukan.` (please sign in) comes with HTTP `401` and is the answer of every "session" address without a sign-in.

## GET /api/health

Shows that the application is alive. It does not check the database, so it helps to find out whether a problem is in the application or in the storage.

```sh
curl http://localhost:3000/api/health
```

In the older Windows PowerShell, write `curl.exe` instead of `curl`.

Answer (HTTP `200`):

```json
{
  "ok": true,
  "data": {
    "status": "ok",
    "service": "solar-tank-monitoring-system",
    "timestamp": "2026-12-22T07:03:53.563Z"
  }
}
```

If the backend is off or not set up, the web application answers HTTP `503` with `Backend belum tersedia. Coba lagi beberapa saat.` (the backend is not available yet).

## GET /api/ready

Shows whether the storage and the important settings are ready.

The answer contains details of the operation, so the access is limited:

- with a token: the header `x-solar-tank-readiness-token` or `Authorization: Bearer <token>` with the value of `READINESS_CHECK_TOKEN`;
- or with the session of an **admin**;
- outside production, without a value for `READINESS_CHECK_TOKEN`, everyone may open it.

Otherwise the answer is HTTP `401` with `Readiness operasional hanya tersedia untuk admin.` (only for admins).

`data` contains `ok`, `status` (`ready`, `degraded`, or `not_ready`), `service`, `timestamp`, `appEnv`, `nodeEnv`, `storageDriver`, and the list `checks`. The HTTP status is `200` when `ok` is `true`, and `503` when a check has failed. Each check has a `name`, `ok`, `status` (`ok`, `degraded`, or `error`), a `message`, and sometimes `latencyMs`.

The checks are: `mysql` (or `memory-storage` when the storage is in memory), `auth-secret`, `app-base-url`, `admin-otp`, `auth-email-flow`, `auth-captcha`, `auth-telegram`, `device-key-policy`, `device-auto-provisioning`, `device-package-encryption`, `database-backup`, `mysql-reference-registry`, `mysql-reading-rollup`, `mysql-auth-telegram`, `mysql-location-taxonomy`, and `mysql-migrations` (names the commands of migrations that were forgotten).

Example (shortened):

```json
{
  "ok": true,
  "data": {
    "ok": true,
    "status": "ready",
    "storageDriver": "mysql",
    "checks": [
      {
        "name": "mysql",
        "ok": true,
        "status": "ok",
        "message": "Koneksi MySQL aktif.",
        "latencyMs": 3
      }
    ]
  }
}
```

When the connection to MySQL fails, the check `mysql` says `Koneksi MySQL gagal. Cek MYSQL_DATABASE_URL, status database, SSL, network, dan allowlist provider.` (connection failed; check the address, the database, its encryption, the network, and the list of allowed addresses), and the HTTP status is `503`.

## GET /api/dashboard/overview

Returns the summary of the dashboard. It needs a session. `curl` without the sign-in cookie gets HTTP `401`, so open `http://localhost:3000/api/dashboard/overview` in the browser in which you are signed in.

Answer (shortened):

```json
{
  "ok": true,
  "data": {
    "generatedAt": "2026-10-28T10:24:05.000Z",
    "summary": {
      "totalSites": 10,
      "totalTanks": 10,
      "criticalTanks": 0,
      "warningTanks": 2,
      "onlineDevices": 0,
      "delayedDevices": 2,
      "offlineDevices": 8,
      "averageIntervalLabel": "2 mnt",
      "syncLabel": "Sinkron 16 mnt lalu"
    },
    "rows": [],
    "priorityRows": [],
    "latestRow": null,
    "healthCards": [],
    "healthSegments": []
  },
  "meta": {
    "storage": {
      "configuredDriver": "mysql",
      "activeDriver": "mysql",
      "isFallback": false,
      "label": "Database MySQL"
    },
    "registry": {
      "configuredDriver": "mysql",
      "activeDriver": "mysql",
      "isFallback": false,
      "label": "Registry MySQL"
    }
  }
}
```

- `data` is the content of the dashboard, with one entry in `rows` for each tank.
- `hasUnusualReading` in an entry is `true` when its newest reading is [unusual](domain-model.md#unusual-readings). The `status` is then `warning`, or `offline` when the device is offline. `fillPercent`, `volumeLiter`, and `runtimeHour` still hold the stored numbers, but they must not be shown as the level of the tank.
- `meta.storage` shows whether the readings come from MySQL or from memory, and `meta.registry` shows the same for the list of sites, tanks, and devices.
- With MySQL and no readings yet, the answer still comes from MySQL. The sites of the registry appear without a reading.
- With MySQL, the newest snapshot of a device and its newest entry in the history are compared, and the one with the later `receivedAt` is used.

## GET /api/tanks/[tankId]

Returns the details of one tank. It needs a session. Example: `http://localhost:3000/api/tanks/tank-tph-main`.

The answer contains:

- the name and technical name of the tank;
- the site;
- the status;
- the volume in liters;
- the fill level in percent;
- the remaining hours;
- the settings of the sensor;
- the newest data;
- `unusualReading`: `null` for a normal reading. For an [unusual one](domain-model.md#unusual-readings) it holds the untouched measurement of the sensor (`measuredDistanceCm`, `null` if it was not sent) and the distance from the sensor to the line of a full tank (`fullLineDistanceCm`);
- a short history;
- the position on the map.

If the `tankId` does not exist, the answer is HTTP `404`:

```json
{
  "ok": false,
  "error": "Tangki tidak ditemukan."
}
```

## GET /api/tanks/[tankId]/readings

Returns the newest readings of one tank, at most 24. It needs a session. Example: `http://localhost:3000/api/tanks/tank-tph-main/readings`.

- With MySQL, one entry is the summary of 5 minutes: each value is the average of that time.
- `measuredAt` and `receivedAt` are in UTC (universal time, in ISO format). `timeLabel` is the time in Jakarta.
- `status` is `critical` below 15%, `low` below 30%, and otherwise `received`.
- Without any reading, the answer is HTTP `404` with `Riwayat tangki tidak ditemukan.` (no history found).
- The parameter `range` (usually `24h`) only comes back in the answer. It does **not** filter anything.

Answer:

```json
{
  "ok": true,
  "data": {
    "tankId": "tank-tph-main",
    "range": "24h",
    "items": [
      {
        "measuredAt": "2026-10-25T04:54:33.000Z",
        "receivedAt": "2026-10-25T04:54:33.502Z",
        "timeLabel": "11.54",
        "sensorDistanceCm": 24,
        "fuelHeightCm": 126,
        "volumeLiter": 4200,
        "fillPercent": 84,
        "runtimeHour": 168,
        "status": "received"
      }
    ]
  }
}
```

## GET /api/tanks/[tankId]/readings/daily

Returns the whole history of one tank as one average per day in Jakarta time, starting with the first reading. It needs a session. The button **Semua** (all) of the charts uses it.

```json
{
  "ok": true,
  "data": {
    "generatedAt": "2026-12-22T18:45:00.000Z",
    "items": [
      {
        "receivedAt": "2026-06-30T17:00:00.000Z",
        "sampleCount": 4320,
        "volumeLiter": 812.4
      }
    ],
    "tankId": "tank-tph-main"
  }
}
```

- `receivedAt` is the beginning of the day (00:00 in Jakarta) in UTC, and `sampleCount` is the number of readings on that day.
- A day without readings has no entry. A tank without readings gives an empty list.
- An unknown tank gives HTTP `404`.

## GET /api/tanks/[tankId]/readings/export

Downloads the readings of one tank as a CSV file (a table that opens in Excel). It needs a session.

| `range` | Period, the same as in the chart                         | Rows                     |
| ------- | -------------------------------------------------------- | ------------------------ |
| `day`   | The last 24 hours. This is used when there is no `range` | One for each 5 minutes   |
| `week`  | The last 7 days in Jakarta time, including today         | One for each 5 minutes   |
| `month` | The last 30 days in Jakarta time, including today        | One for each 5 minutes   |
| `all`   | Everything since the first reading                       | One average for each day |

These other names also work: `1d`, `24h`, `daily`, and `harian` for `day`; `7d`, `weekly`, and `mingguan` for `week`; `30d`, `monthly`, and `bulanan` for `month`; `semua` for `all`.

**The period ends now**, not at the newest reading. If a device has been silent for a week, the file for `day` only has the row with the names of the columns.

The file for `all` has 4 columns: the date, the average volume, the average percent, and the number of readings. The other files have 28 columns with Indonesian names. They hold the times in UTC and in Jakarta time, the values, the resolution, the limits of each 5 minutes, the number of readings, and the lowest and highest volume and percent. The main value of a 5-minute row is the average. Older single readings stand next to the 5-minute rows, with the resolution `raw`. The file name contains the site, the tank, the range, and the dates:

```text
solartank_contoh-a_tangki-utama_reading_7-hari_2026-07-01_sampai_2026-07-07.csv
```

An unknown tank gives HTTP `404`. An unknown `range` gives HTTP `400`:

```json
{
  "ok": false,
  "error": "Range export tidak dikenal. Gunakan day, week, month, atau all."
}
```

## POST /api/ingest

Receives a reading from a device, the simulator, or the test script. **This is device contract v1. It is frozen**: the address, the headers, the way the content is read, the status codes, and the answers must not change. The test `ingest-route-contract.test.ts` locks them. How the content is checked and tidied up is described in [How readings arrive](device-ingestion.md).

Headers:

```http
Content-Type: application/json
X-Device-Id: demo-tph-01
X-Api-Key: demo-tph-key
```

`X-Device-Key` also works instead of `X-Api-Key`.

About the keys:

- every example device has its own key for development;
- the common key `local-development-key` is only for local work;
- for anything closer to the pilot, switch the common key off: `SOLAR_TANK_ALLOW_GLOBAL_DEVICE_KEY_FALLBACK="false"`.

A short example. Save this as `reading.json`:

```json
{
  "device": "demo-tph-01",
  "ts": 0,
  "distance": 40.5,
  "voltage": 3.86,
  "raw": {
    "H_cm": 109.5,
    "volume": 3650,
    "percent": 73,
    "wifi_rssi": -55
  }
}
```

Send it to the **backend**:

```sh
curl -X POST http://127.0.0.1:3001/api/ingest -H "Content-Type: application/json" -H "X-Device-Id: demo-tph-01" -H "X-Api-Key: demo-tph-key" --data "@reading.json"
```

Answer (HTTP `201`):

```json
{
  "ok": true,
  "data": {
    "readingId": "reading-device-tph-main-1797923033508",
    "deviceId": "demo-tph-01",
    "deviceInternalId": "device-tph-main",
    "tankId": "tank-tph-main",
    "receivedAt": "2026-12-22T07:03:53.508Z",
    "measuredAt": "2026-12-22T07:03:53.508Z",
    "sensorDistanceCm": 40.5,
    "fuelHeightCm": 109.5,
    "volumeLiter": 3650,
    "fillPercent": 73,
    "runtimeHour": 146,
    "batteryVolt": 3.86,
    "rssiDbm": -55,
    "configStatus": "normal",
    "needsReview": false,
    "warnings": [
      "Volume dari device berbeda lebih dari 5% kapasitas terhadap hitungan backend."
    ],
    "storage": "mysql",
    "provisioned": false,
    "activated": false
  }
}
```

The warning says that the volume of the device differs by more than 5% of the capacity from the calculation of the backend. The reading is stored all the same.

With MySQL, one reading updates the newest snapshot and the 5-minute summary in one transaction. The answer `201` is only sent after both have been stored.

A real device also sends the settings of its tank, for example:

```json
{
  "device": "pilot-contoh-a-01",
  "tank_shape": "rectangular",
  "capacity_liter": 540,
  "length_cm": 150,
  "width_cm": 60,
  "height_cm": 60,
  "sensor_mount_height_cm": 10,
  "consumption_liter_per_hour": 25,
  "distance": 10.2,
  "voltage": 3.7,
  "raw": {
    "local_H_cm": 49.8,
    "local_volume_l": 448.2,
    "local_percent": 83,
    "wifi_rssi": -54
  }
}
```

The firmware also sends the name of the site, its region (**Regional**, **Wilayah**, and area), and its coordinates. For a registered device the server does **not** use them: they always come from the registry. So a typing mistake in a device cannot move a site to another region.

`provisioned` is `true` when this message created a new device automatically. `activated` is `true` when it activated a device that came from an approved request.

The value of `storage`:

| Value    | Meaning                                     |
| -------- | ------------------------------------------- |
| `memory` | The reading is only kept in the memory      |
| `mysql`  | The reading is stored in the MySQL database |

The value of `configStatus` shows whether the tank settings in the message match the registry:

| Value                     | Meaning                                                                               |
| ------------------------- | ------------------------------------------------------------------------------------- |
| `normal`                  | The message has no tank settings, or they match the registry                          |
| `minor_config_difference` | There is a small difference; the settings of the message are still used               |
| `config_mismatch`         | There is a big difference; the server uses the registry, and `needsReview` is `true`  |
| `invalid_config`          | The settings are not valid; the server uses the registry, and `needsReview` is `true` |

The value `needs_review` exists in the data type, but the server never produces it today.

### Errors of /api/ingest

| Status | Cause                                                                                                                                                         |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `400`  | `X-Device-Id` is missing, the content is not a valid JSON object, the name in the content differs from the header, or data for an automatic device is missing |
| `401`  | The key of the device is missing or wrong, or the key for creating devices automatically is wrong                                                             |
| `403`  | The device is not active, its package has not been downloaded yet, or its package or access is no longer valid                                                |
| `404`  | The device is not registered, or it has no tank                                                                                                               |
| `405`  | Another method than `POST`                                                                                                                                    |
| `429`  | More than 120 messages per minute for one device and address (only with MySQL). The header `Retry-After` says how many seconds to wait                        |
| `500`  | The reading could not be stored, the registry could not be read, or a device could not be created automatically                                               |

Example:

```json
{
  "ok": false,
  "error": "Device key tidak valid."
}
```

## Device maintenance

These addresses are new in release 0.5.0 and only for firmware v2. They need MySQL; with the storage in memory they answer HTTP `503`. On 22 December 2026 one real ESP8266 used all of them with a test server: it took over new settings, and it downloaded and installed one program update. [Firmware v2](firmware-v2.md) describes the whole flow.

Both device addresses use the same headers as `/api/ingest`: `X-Device-Id` and `X-Api-Key` (or `X-Device-Key`).

**`POST /api/device-maintenance/check-in`** reads and returns plain text, one `name=value` per line, with at most 2,048 bytes.

| Direction            | Names                                                                                                                                                                 |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Device, required     | `release`, `profile`, `remote_ota` (`0` or `1`), `sample_sec`, `heartbeat_sec`, `change_percent`                                                                      |
| Device, if it fits   | `change_liter`, `config_id`, `config_rejected` with `config_reason`, `update_installed`, `update_failed` with `update_reason` and, for newer reasons, `update_detail` |
| Server, always       | `ftm_check_in=1`, `check_in_sec` (normally `3600`)                                                                                                                    |
| Server, new settings | `config_id`, `sample_sec`, `heartbeat_sec`, `change_percent`                                                                                                          |
| Server, new program  | `update_id`, `update_release`, `update_size`, `update_sha256`, `update_profile`, `update_device`, `update_chunk`, `update_layout`                                     |

The server only accepts settings inside these limits: measuring every 5 to 300 seconds, a heartbeat every 30 to 600 seconds and at least 2 times the measuring interval, and a change threshold of 1.0 to 20.0 percent of the capacity.

**`GET /api/device-maintenance/firmware?update=<id>&offset=<byte>&length=<byte>`** returns one piece of the program for this device, at most 16,384 bytes. The header `X-Ftm-Image-Size` gives the size of the whole program.

**`POST /api/device-maintenance/images`** is for an admin on the website, through the web application. It takes a form with the file `image` and the fields `requestId`, `release`, `sha256`, and `csrfToken`. The server checks the size (at most 1 MB), the SHA-256 value (a fingerprint of the file), the signature, and that the program was made for exactly this device.

| Status | Cause                                                                                    |
| ------ | ---------------------------------------------------------------------------------------- |
| `400`  | The report, the piece, or the uploaded program is not valid                              |
| `401`  | The key of the device is wrong, or nobody is signed in                                   |
| `403`  | The device is not active, the user is not an admin, or the page is too old (`csrfToken`) |
| `404`  | This update does not exist for this device                                               |
| `409`  | The update is not running, or the device or the server is not ready for it               |
| `413`  | The report or the program is too large                                                   |
| `416`  | The piece lies outside the program                                                       |
| `429`  | More than 20 reports or 90 pieces per minute for one device and address                  |
| `500`  | The server could not read or store something                                             |
| `503`  | The storage is not MySQL, or the settings on the server are not complete                 |

## GET /api/device-packages/download

Downloads a firmware package (ZIP) with the token from the email:

```text
/api/device-packages/download?token=<token>
```

- It only works with MySQL; with the storage in memory the answer is HTTP `503`.
- Success: HTTP `200`, `Content-Type: application/zip`, `Cache-Control: no-store`, and `X-Content-Type-Options: nosniff`.
- Failure, with the answer `{ "error": "..." }`: `400` the token is not valid, `404` the package does not exist, `410` the link is no longer valid or has expired, `429` the number of downloads is used up, `500` the package cannot be opened, `503` the database is not ready. A person who opens the link in a browser (`Accept: text/html`) gets a small page with the same status, which says what to do.
- A link that has expired only ends a package that nobody has downloaded yet. A package that was already downloaded stays valid, because a technician may have installed it, and its device may be about to send for the first time.

## POST /api/device-packages/admin-download

Downloads the newest usable package of a device request for an admin. Only for admins, with a form that holds `requestId` and `csrfToken`.

- It is a `POST`, because a download also marks the package as downloaded; the server only accepts the key in a package after that. There is no token in the address or in the history of the browser.
- The link in the email stays valid, and its number of downloads does not change.
- A package that is ready, downloaded, or installed can be downloaded. An installed package is useful when a device has to be programmed again. After a withdrawal, a rejection, or an expired link the answer is HTTP `404`.
- The download is written to the events of the request, with the admin who made it.
- Failures have the same form as above, plus `401` without a session, `403` for people who are not admins or with a wrong `csrfToken`, and `400` without a `requestId`.

## Help desk

- `POST /api/helpdesk/session` opens a session for the help window, or continues one if `sessionToken` is sent. The answer contains the session and its token.
- `GET /api/helpdesk/messages?sessionToken=<token>` reads the messages of a session. Without a token the answer is HTTP `400`; with a token that is not known it is HTTP `404`, and no session is made.
- `POST /api/helpdesk/messages` sends `message` (up to 1,500 characters) with the `sessionToken`. Without a token a new session is opened. An empty message or a closed session gives HTTP `400` with an explanation.
- All three are public, also for people who cannot sign in. A session that was opened by a signed-in person is only given to that person; for everybody else its token counts as not known.

## Accounts

Content of the requests:

| Address                     | Fields                                                                                                                                                                     |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `login`                     | `identity` (email address or username), `password`                                                                                                                         |
| `login/verify-otp`          | `challengeId` (from the answer of `login`), `code` (6 digits)                                                                                                              |
| `register-request`          | `fullName`, `username`, `email`, `phone` (an Indonesian mobile number), `password`, `confirmPassword`, `requestedRole` (`user` or `admin`), `accessReason`, `captchaToken` |
| `email/resend-verification` | `identity`, `captchaToken`                                                                                                                                                 |
| `password/forgot`           | `identity`, `captchaToken`                                                                                                                                                 |
| `password/reset`            | `token`, `password`, `confirmPassword`                                                                                                                                     |
| `password/change`           | `currentPassword`, `password`, `confirmPassword`                                                                                                                           |
| `sessions/revoke`           | `sessionId`                                                                                                                                                                |

What to know:

- A new password has 10 to 256 characters, with at least one letter and one digit.
- `login` answers `{ "requiresOtp": true, "challengeId": "...", "delivery": "email" }` for an admin. The code goes out by email and is then checked at `login/verify-otp`. For a user, and for an admin when one-time codes are switched off, the answer is `{ "requiresOtp": false, "redirectTo": "/dashboard" }`.
- The session is a cookie with the property `httpOnly`, which scripts in the page cannot read.
- `register-request`, `password/forgot`, and `email/resend-verification` can be protected with Turnstile (`AUTH_CAPTCHA_PROVIDER="turnstile"`). The proof is sent as `captchaToken`.
- `password/forgot` and `email/resend-verification` give the same answer whether the account exists or not.
- The server checks the role for every admin page and action. Hiding a button is not the protection.
- `PUT /api/auth/me/photo` takes the photo itself as the body (`Content-Type: image/jpeg`). The page has already cut it to 320 x 320 pixels; anything else is refused with `400`, `413`, or `415`. Because the browser draws the photo again, hidden data of the original file, such as the place where it was taken, does not reach the server.
- `GET /api/auth/photos/{userId}?v=<version>` may be kept by the browser, because a new photo has a new version and so a new address. The photo of someone else gives `404`, just like a photo that does not exist.
- The tokens for resetting a password, confirming an email address, and linking Telegram work once and are stored as a hash.
- A wrong sign-in gives HTTP `401`, wrong content `400`, a closed registration `403`, too many tries `429`, and Telegram without settings `503`.

To sign in with `curl`, save `{ "identity": "admin@example.test", "password": "YOUR_PASSWORD" }` as `login.json`. The header `Origin` is required:

```sh
curl -X POST http://localhost:3000/api/auth/login -H "Content-Type: application/json" -H "Origin: http://localhost:3000" --data "@login.json"
```

An example for `register-request`. The phone number must be an Indonesian mobile number:

```json
{
  "fullName": "Operator Contoh",
  "username": "operator_1",
  "email": "operator@example.com",
  "phone": "081234567890",
  "password": "YOUR_PASSWORD",
  "confirmPassword": "YOUR_PASSWORD",
  "requestedRole": "user",
  "accessReason": "STO Contoh A",
  "captchaToken": "token-turnstile"
}
```

## Limits on the number of requests

A request above the limit gets HTTP `429`. The header `Retry-After` says how many seconds to wait. The limits need MySQL.

| Address                               | Limit           | Counted for         |
| ------------------------------------- | --------------- | ------------------- |
| `/api/ingest`                         | 120 per minute  | device and address  |
| `/api/device-maintenance/check-in`    | 20 per minute   | device and address  |
| `/api/device-maintenance/firmware`    | 90 per minute   | device and address  |
| `/api/auth/login`                     | 8 in 15 minutes | address and account |
| `/api/auth/login/verify-otp`          | 8 in 15 minutes | one sign-in attempt |
| `/api/auth/register-request`          | 5 per hour      | address             |
| `/api/auth/password/forgot`           | 5 per hour      | address and account |
| `/api/auth/email/resend-verification` | 5 per hour      | address and account |
| `/api/auth/password/reset`            | 8 per hour      | address             |
| `/api/auth/password/change`           | 8 per hour      | user                |
| `/api/auth/me/photo` (saving)         | 20 per hour     | user                |
| `/api/auth/telegram/bind/start`       | 5 per hour      | user                |
| `/api/helpdesk/session`               | 60 per hour     | address             |
| `/api/helpdesk/messages` (sending)    | 30 per hour     | address             |

## About versions

Only `/api/ingest` is a fixed contract (device contract v1). The other addresses are used for development and for the pilot, and can still change. They are not a lasting promise for devices in the whole country.

Before full production, this still has to be added or improved:

- pages to manage the list of sites, tanks, and devices;
- rules for versions of the API, before many kinds of devices are installed;
- a protection in the network, in addition to the limits in the application;
- replacing device keys regularly;
- practicing the restore of the database regularly;
- SMTP and Turnstile for production.

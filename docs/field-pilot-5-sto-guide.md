# Guide for extending the pilot to 5 STOs

**English** | [Bahasa Indonesia](id/field-pilot-5-sto-guide.md)

> **Historical record of 14 July 2026.** This page describes the past and is no longer updated. The present state is in [operational status](current-operational-truth.md), and the direction of the development in the [decision records](decisions/README.md). Several steps and addresses below no longer work. For today's steps, read [Put FTM online](deployment.md) and [Connect a device](connect-a-device.md).

This document explains how to extend the test in the field to the first target of 5 STOs, from the beginning until the data appears on the dashboard. On 13–14 July 2026 the checked state is 3 sites, 3 tanks, and 3 registered devices. The text goes slowly on purpose, for readers outside IT.

## The simplest picture

The flow to reach:

```text
1. The data of 5 STOs is entered into the database.
2. Every STO has one tank and one device.
3. Every device has a key of its own.
4. The device sends data to the URL of the application.
5. The API checks the device and its key.
6. The data goes into MySQL.
7. The dashboard shows the point on the map, the status, the volume, the fill level, the remaining hours, and the last update.
```

The dashboard uses a map based on coordinates. A point on the map does not come from the GPS of a device, because the present devices have no GPS module. It comes from the registry of sites, which is filled in by hand and stored in MySQL.

## Data to prepare for 5 STOs

Prepare a simple table like this one before you touch code or a device.

| Data                 | Example             | Note                                                                     |
| -------------------- | ------------------- | ------------------------------------------------------------------------ |
| Code of the STO      | `CONTOH-A`          | A short code that is easy to read                                        |
| Name of the site     | `STO Contoh A`      | The name on the dashboard                                                |
| Regional             | `TREG 5`            | The largest group of sites                                               |
| Wilayah              | `TIF 3`             | The group below Regional                                                 |
| Area                 | `Area Contoh`       | Label of the working area                                                |
| Latitude             | `0.0000000`         | Replace it with the approved coordinate                                  |
| Longitude            | `0.0000000`         | Replace it with the approved coordinate                                  |
| ID of the tank       | `tank-tph-main`     | Use one format everywhere                                                |
| Shape of the tank    | `rectangular`       | The first example uses a rectangular tank                                |
| Capacity             | `540`               | Liters                                                                   |
| Length               | `150`               | cm                                                                       |
| Width                | `60`                | cm                                                                       |
| Height               | `60`                | cm                                                                       |
| Height of the sensor | `60`                | cm from the base of the reference                                        |
| Low limit            | `30`                | percent                                                                  |
| Critical limit       | `15`                | percent                                                                  |
| Consumption          | `25`                | liters per hour                                                          |
| Code of the device   | `pilot-contoh-a-01` | Must be the same as in the firmware                                      |
| Sending interval     | `20`                | seconds for the live view; the history is still summarized per 5 minutes |
| Hash of the key      | `sha256:...`        | Not the real key                                                         |

## How to get the coordinates

The coordinates may come from the map application that the team uses, for example Google Maps, and are then copied into the registry.

The usual way in a browser:

1. Open Google Maps.
2. Find the location of the STO or the point of the generator.
3. Right-click the point that you consider the right one.
4. Copy the coordinates that appear.
5. Make sure that the format looks like this:

```text
-0.123456, 100.123456
```

The first number is the latitude. The second number is the longitude.

Enter them into the registry:

```json
{
  "latitude": -0.123456,
  "longitude": 100.123456,
  "coordinateStatus": "approved"
}
```

Important:

- do not use estimated coordinates for a demo with real data;
- do not commit sensitive coordinates to GitHub;
- the point on the map should be approved by the person in charge in the field;
- if you are not sure about a point, do not set `coordinateStatus` to `approved`.

## How to prepare the registry for 5 STOs

Copy the template:

```powershell
Copy-Item config/pilot-registry.example.json config/pilot-registry.local.json
```

Edit the local file:

```text
config/pilot-registry.local.json
```

Fill in for each STO:

- `id`;
- `code`;
- `name`;
- `regionalLabel`;
- `wilayahLabel`;
- `areaLabel`;
- `latitude`;
- `longitude`;
- `coordinateStatus`;
- `tank`;
- `device`.

This `.local.json` file must not be committed.

## How to make a device key

Every device must have a key of its own.

Run:

```powershell
pnpm pilot:hash-key
```

Keep both results:

```text
DEVICE_KEY_ASLI_SIMPAN_AMAN
API_KEY_HASH_UNTUK_DATABASE
```

What each one is for:

```text
Real key      -> goes into the firmware, or is used for a smoke test.
sha256 hash   -> goes into the registry/database.
```

Do not mix up these two values.

## Check and apply the registry

Check without writing to the database:

```powershell
pnpm pilot:registry --dry-run
```

If there is still an error, stop and repair the local registry file first.

If it works:

```powershell
pnpm pilot:registry
```

After that, check the readiness:

```powershell
curl.exe https://solar-tank-monitoring-system.vercel.app/api/ready
```

What to look for:

```text
ok: true
status: ready
storageDriver: mysql
MySQL registry active: 5 sites, 5 tanks, 5 devices
```

If the number of sites is below the target, the registry of 5 STOs is not completely in the MySQL database that Vercel uses.

## How to read the map of the dashboard

Open:

```text
https://solar-tank-monitoring-system.vercel.app/dashboard
```

The map can now:

- show a real map based on coordinates;
- show a marker for each STO;
- zoom in;
- zoom out;
- be moved;
- be centered again;
- search for an STO, the name of a site, a Regional, a Wilayah, an Area, or a device;
- filter by Regional, Wilayah, and Area, to show fewer sites;
- filter by all, online, needs attention, critical, or offline;
- change the card `Detail overview` when you hover over a marker, focus it with the keyboard, or click it;
- lead to the detail page with the button `Buka detail tangki` (open the tank details) on that card.

How to read the map:

1. Find an STO with the search field if there are already many points.
2. Choose a status if you only want to see devices that are online, need attention, are critical, or are offline.
3. Point the cursor at a marker to see a short summary.
4. Click a marker to make that STO the active choice.
5. Read the card `Detail overview` on the right, or below the map on the screen of a phone.
6. Click `Buka detail tangki` (open the tank details) if you need to see the sensor, the settings of the tank, the message, and the way of the reading in more detail.

If a marker does not appear:

1. Check the latitude and the longitude in the registry.
2. Check `coordinateStatus` when you apply the registry.
3. Check whether the registry is already in the MySQL database that Vercel uses.
4. Check the internet connection of the browser, because the map tiles come from OpenStreetMap.

## Address for real devices

A device sends to:

```text
POST https://solar-tank-monitoring-system.vercel.app/api/ingest
```

Headers:

```http
Content-Type: application/json
X-Device-Id: pilot-contoh-a-01
X-Device-Key: <real device key>
```

`X-Device-Id` must be the same as the code of the device in the registry.

`X-Device-Key` must be the real key whose hash has been entered into the database.

## Recommended message of a device

The smallest message:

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

What is needed most:

- the device ID;
- the distance from the sensor;
- the settings of the tank;
- the battery, if there is one;
- the RSSI, if it is known.

The latitude and the longitude are not required in the message, because the location on the map comes from the registry, which is filled in by hand.

## What to check in the firmware of the ESP8266/NodeMCU

The firmware has to make sure that:

1. The device is connected to the Wi-Fi.
2. The device knows the URL:

```text
https://solar-tank-monitoring-system.vercel.app/api/ingest
```

3. The device uses the method `POST`.
4. The device sends the headers:

```text
Content-Type: application/json
X-Device-Id: device-code
X-Device-Key: <real device key>
```

5. The device sends a JSON body.
6. The device sends at the agreed interval. The present operational profile uses 20 seconds, while the history in the database is summarized per 5 minutes.
7. The device records the HTTP answer.

What the usual answers mean:

| Answer | Meaning                                     |
| ------ | ------------------------------------------- |
| `201`  | the data was accepted                       |
| `400`  | the message is broken or a field is missing |
| `401`  | the key is wrong                            |
| `404`  | the device is not in the registry           |
| `500`  | storing in the database failed              |

Notes about HTTPS:

- the Vercel address uses HTTPS;
- an ESP8266 needs a suitable HTTPS client;
- do not switch off the check of the certificate for final use without a technical approval;
- if HTTPS causes trouble in the firmware, first do a smoke test, so that you know that the server works.

## Smoke test before a real device

A local smoke test:

```powershell
$env:PILOT_API_BASE_URL="http://localhost:3000"
$env:PILOT_DEVICE_ID="pilot-contoh-a-01"
$env:PILOT_DEVICE_KEY="real-device-key"
pnpm pilot:smoke
```

If the smoke test works but the device fails, the problem is probably in the firmware, the network of the device, a header, the key, or the JSON format.

## If the day of the real test is cancelled

Do not send practice data to the database of an official demo if that data can confuse people.

Safe choices:

1. Use local development with the storage `memory`.
2. Use a staging or practice database.
3. Use a device that is only for demos and clearly not a device in the field.
4. Write in the report that this data is a connection test and not operational data.

If you still need a smoke test to Vercel, use a pilot device that was agreed on for tests, and do not claim that it is operational data.

## Checklist before a demo with 5 STOs

Before the demo:

```powershell
curl.exe https://solar-tank-monitoring-system.vercel.app/api/health
curl.exe https://solar-tank-monitoring-system.vercel.app/api/ready
curl.exe https://solar-tank-monitoring-system.vercel.app/api/dashboard/overview
```

Make sure that:

- `/api/health` works;
- `/api/ready` works;
- the registry already has 5 sites, 5 tanks, and 5 devices;
- the dashboard shows 5 points;
- every marker on the map is in the right place;
- the search finds the code of an STO;
- the filter for the status works;
- the smoke test of at least one device works;
- at least one real device works;
- no credential is on the screen;
- the site data that is shown may be shared.

## Limits of this pilot phase

This phase extends the pilot from the present checked state to 5 STOs, for the dashboard and the flow of the data.

But this phase does not make these yet:

- the final SMTP and Turnstile settings for production;
- an admin page for the registry in the browser;
- a regular practice of restoring a backup;
- an audit log only for failed ingest requests;
- additional protection in the network for the ingest address;
- replacing keys automatically;
- MQTT;
- RTU/Modbus;
- the final firmware.

The goal is to make sure that the points on the map, the registry, the messages of the devices, and the dashboard can be used for the first real test.

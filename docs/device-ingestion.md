# How readings arrive

**English** | [Bahasa Indonesia](id/device-ingestion.md)

> **Compared with the code on the branch `dev` on 22 December 2026.** Device contract v1 (the address, the headers, the form of a message, and the answers) is frozen and locked by the test `ingest-route-contract.test.ts`.

This page explains how the data of a device or of the simulator gets into FTM: what a message contains, how it is checked and tidied up, and how you can try it.

## The basic idea

A sensor does not measure liters. It measures a distance, and everything else is calculated from it:

```text
distance to the fuel
  -> height of the fuel
  -> volume in liters
  -> fill level in percent
  -> remaining hours
  -> status
```

The firmware of a device already calculates the height, the liters, and the percent. It sends them together with the distance and the settings of its tank. FTM compares them with its own calculation and always calculates the remaining hours itself. [Domain model and calculations](domain-model.md) contains the formulas.

## The address and the headers

```http
POST /api/ingest
```

Devices send to the **backend**. On your own computer that is `http://127.0.0.1:3001`. The web application (`http://localhost:3000`) does not accept readings and answers HTTP `404`.

Required headers:

```http
Content-Type: application/json
X-Device-Id: demo-tph-01
X-Api-Key: demo-tph-key
```

Instead of `X-Api-Key` you may use:

```http
X-Device-Key: demo-tph-key
```

The example data contains four devices. Their keys are only for local work:

| Device        | Key            | Tank            |
| ------------- | -------------- | --------------- |
| `demo-tph-01` | `demo-tph-key` | `tank-tph-main` |
| `demo-nja-01` | `demo-nja-key` | `tank-nja-main` |
| `demo-jto-01` | `demo-jto-key` | `tank-jto-main` |
| `demo-skp-01` | `demo-skp-key` | `tank-skp-main` |

There is also a common key, `local-development-key`, for the first tries. It only works as long as `SOLAR_TANK_ALLOW_GLOBAL_DEVICE_KEY_FALLBACK` is not `false`. For anything closer to the pilot, use one key for each device and set it to `false`.

## The message

The short form:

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

| Field           | Meaning                                                                                                                           |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `device`        | Name of the device                                                                                                                |
| `ts`            | Time of the measurement; `0` means: use the time of the server                                                                    |
| `distance`      | Height of the **empty space** in cm: from the line of a full tank down to the fuel. `0` means full, but only with the proof below |
| `voltage`       | Voltage of the device                                                                                                             |
| `raw.H_cm`      | Height of the fuel in cm                                                                                                          |
| `raw.volume`    | Volume in liters                                                                                                                  |
| `raw.percent`   | Fill level in percent                                                                                                             |
| `raw.wifi_rssi` | Strength of the Wi-Fi signal in dBm; closer to 0 is better                                                                        |

A sensor usually hangs a little above the line of a full tank. The firmware takes this part off the measured distance before it sends `distance`. It sends the untouched measurement as `raw.distance_raw_cm`. FTM stores it and does not calculate the level with it, but it is the proof that a tank with a distance of `0` is really full. Without this proof the pages show the mark **Bacaan tidak wajar** (unusual reading) instead of a full tank ([the rule](domain-model.md#unusual-readings)). So a device with its own program should send `raw.distance_raw_cm` too, and `sensor_mount_height_cm` with it.

About the time:

- If the firmware knows the right time, it sends `measuredAt` or `ts_iso` in ISO format in UTC (universal time).
- With only a Unix time (seconds since 1970), it sends `ts` in seconds or milliseconds.
- If the time of the device is not reliable, it sends `ts: 0`, and the server uses the time at which the message arrived.
- If the time is not valid, or differs by more than 24 hours from the time of the server, the server uses its own time and adds a warning to `warnings`.
- The dashboard shows Jakarta time. The API and the database always use UTC, so that the times are the same on every server.

A real device sends much more. The most important fields:

```json
{
  "device": "pilot-contoh-a-01",
  "ts": 1780000000,
  "tank_shape": "rectangular",
  "capacity_liter": 540,
  "length_cm": 150,
  "width_cm": 60,
  "height_cm": 60,
  "sensor_mount_height_cm": 10,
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

`sensor_mount_height_cm` is the distance from the sensor to the line of a full tank ([the sensor reference](domain-model.md#the-sensor-reference)). The device has already taken it off from `distance_cm`.

**The registry decides who and where a device is.** The registry is FTM's own list of sites, tanks, and devices. The tank settings in a message are only compared with it. If they differ a lot, the answer contains `needsReview: true`, and the pages for admins show that someone should look at it.

The firmware also sends the name of the site, its region (**Regional**, **Wilayah**, and area), its coordinates, and the local network address of the device. For a registered device FTM does not use them. The region and the point on the map always come from the registry. The coordinates in a message are typed into the program by hand anyway: the devices have no GPS. So a wrong value in the firmware cannot move a site.

## What FTM checks

In this order:

1. the number of messages: more than 120 per minute for one device and address give HTTP `429` (only with MySQL);
2. the content is valid JSON;
3. the headers `X-Device-Id` and `X-Api-Key` (or `X-Device-Key`) are there;
4. the content is a JSON object;
5. the device is registered. An approved device that has not sent anything yet is activated at this moment, if its key is right. Any other unknown device is only created automatically when this is switched on and the header `X-Provisioning-Key` has the right key;
6. the device is active;
7. the key matches the stored hash of the device key, the new key of a prepared change of firmware, or the common key for development if it is still allowed;
8. the name of the device in the content is the same as in the header;
9. the device has a tank.

After that the numbers are tidied up. Tank settings that differ too much from the registry are not used. The status codes of all failures are in the [API contract](api-contract.md#errors-of-apiingest).

Three things are written down as they are, because tests lock them on purpose:

- A message **without a distance** is accepted. The distance counts as **0 cm**, so the stored level is 100%. There is a warning in `warnings`, but the message is not refused. The same happens with a negative distance. The pages do not show such a tank as full; they mark the reading as [unusual](domain-model.md#unusual-readings).
- An approved device is activated in step 5, so before its content is checked. A first message with a wrong name in the content is refused, but the device is active from then on.
- The message that **arrives last** is shown as the present state, even if it was measured earlier.

## What FTM stores

With MySQL, one transaction writes two things: the newest snapshot of the device for the live view, and the 5-minute summary for the history. A row of the summary holds the average, the lowest and highest value, and the number of readings. The time at which the server received a message decides its 5 minutes. If a device sends the same measurement again, because it did not get an answer, the summary counts it once.

The complete last message of a device is stored in the snapshot. It is not stored again for every row of the history.

For development, the storage in memory is the usual one. It forgets everything when the program stops.

## Try it with the simulator

Start the backend (`pnpm dev:backend`), as the [README](../README.md#run-it-locally) shows. The simulator sends to `http://127.0.0.1:3001`. If your backend uses another port, add `--base-url` with its address.

One reading:

```sh
pnpm simulate:device --once
```

An almost empty tank:

```sh
pnpm simulate:device --critical --once
```

Another device:

```sh
pnpm simulate:device --device demo-nja-01 --once
```

A reading with the mark **Bacaan tidak wajar**, because the simulator sends a distance of 0 without the untouched measurement:

```sh
pnpm simulate:device --start-percent 100 --once
```

All options (`--help` also lists them):

| Option             | Without it              | Meaning                                                                                                            |
| ------------------ | ----------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `--base-url`       | `http://127.0.0.1:3001` | Address of the backend, not of the web application                                                                 |
| `--endpoint`       | `/api/ingest`           | Path of the address                                                                                                |
| `--device`         | `demo-tph-01`           | Name of the device                                                                                                 |
| `--key`            | the example key         | Key of the device; also read from `SOLAR_TANK_DEVICE_KEY`                                                          |
| `--interval-ms`    | `5000`                  | Milliseconds between two readings                                                                                  |
| `--start-percent`  | `84`                    | Fill level at the start                                                                                            |
| `--step-percent`   | `1.5`                   | How much the level falls with every reading                                                                        |
| `--min-percent`    | `5`                     | The level does not fall below this                                                                                 |
| `--capacity-liter` | `5000`                  | Capacity of the tank                                                                                               |
| `--tank-height-cm` | `150`                   | Height (or diameter) of the tank that the simulator calculates with. The old name `--sensor-height-cm` still works |
| `--battery`        | `3.86`                  | Voltage                                                                                                            |
| `--rssi`           | `-55`                   | Strength of the Wi-Fi signal                                                                                       |
| `--once`           | sends again and again   | Sends one reading and stops                                                                                        |
| `--critical`       |                         | Starts at 9% and stays there                                                                                       |

## Try the format of a real device

The test script sends one message in the format of a real device, without a device. For your own computer:

```sh
pnpm pilot:smoke --device demo-tph-01 --key demo-tph-key --allow-config-review
```

The tank in this message is different from the tank of the example device, so `needsReview: true` in the answer is normal. The option `--allow-config-review` lets the script count this as a success. The script expects the storage to be MySQL; with the storage in memory, add `--expect-storage memory`.

Only an authorized maintainer runs this script against an address of the pilot, with a device that was agreed on for tests.

To see the message without sending it:

```sh
pnpm pilot:smoke --dry-run
```

If the test fails:

| Answer              | Meaning                                                                          |
| ------------------- | -------------------------------------------------------------------------------- |
| `401`               | The key is wrong, or its hash in the registry does not match                     |
| `404`               | The device is not in the registry, or the address is that of the web application |
| `429`               | Too many messages within one minute                                              |
| `500`               | The reading could not be stored, for example because MySQL is off                |
| `needsReview: true` | The message was stored, but its tank settings differ from the registry           |

## What is fixed and what is not

Fixed (state on 22 December 2026):

- the form of the message and the address `/api/ingest` (device contract v1). Firmware v1 and firmware v2 both use it;
- one key for each device, stored in the database as a hash;
- the height, the volume, and the percent of the device are used if it sends them and its tank settings match; otherwise the server calculates them from the distance.

Not final yet:

- one common sending interval. The installed devices send about every 20 seconds. Firmware v2 measures every 20 seconds, but only sends when something changes and otherwise every 2 minutes ([firmware v2](firmware-v2.md));
- the way to calibrate a sensor, and its position on each site;
- how to replace the key of a device that still runs firmware v1, when the device is exchanged or the key has leaked.

## Security

Never put a production key into the code.

Since release 0.5.0, an active device can have two valid keys for a while: the present one, and the new one from a prepared change of firmware whose package has been downloaded. After the first message with the new key has been stored, the new key replaces the old one, and the old one is refused with HTTP `401`. The address, the headers, the content, the status codes, and the answers of `/api/ingest` do not change. The details are in [firmware v2](firmware-v2-packages.md#rules-for-the-device-key).

What works: a key hash for each device in the database, HTTPS, and a limit on the number of messages.

What production still needs:

- the common key switched off (`SOLAR_TANK_ALLOW_GLOBAL_DEVICE_KEY_FALLBACK="false"`);
- a new key when a device is lost or a key has leaked;
- a record of refused and unusual messages. The table for it exists, but nothing writes to it yet.

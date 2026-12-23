# Domain model and calculations

**English** | [Bahasa Indonesia](id/domain-model.md)

> **Compared with the code in `src/features/monitoring/domain/` on 22 December 2026.** The numbers in the examples were calculated by the real code. Characterization tests lock the formulas and the limits.

This page explains the formulas and statuses at the heart of FTM.

## The basic idea

A sensor measures a distance. People want to see liters, percent, and hours. So FTM calculates step by step:

```text
distance -> height of the fuel -> volume -> percent -> remaining hours -> status
```

The examples below use a lying cylinder with a diameter of 150 cm, a length of 283 cm, and a capacity of 5,000 liters.

## Height of the fuel

`sensorDistanceCm` is the height of the empty space: from the line of a full tank down to the fuel. The server subtracts it from the **largest possible height**:

```text
largest height = diameterCm   (lying cylinder)
               = heightCm     (rectangular tank)
               (if that size is missing: sensorMountHeightCm)

fuelHeightCm = largest height - sensorDistanceCm
```

The result stays between 0 and the largest height and is rounded to 2 decimals.

Example:

```text
sensorDistanceCm = 40.5
fuelHeightCm = 150 - 40.5 = 109.5
```

If a message brings its own height (for example `raw.local_H_cm`), that value of the device is used; see [tidying up a message](#tidying-up-a-message).

### The sensor reference

A real sensor hangs above the line of a full tank. The firmware takes off this part before it sends the distance:

```text
distance that is sent = measured distance - sensorMountHeightCm
```

So `sensorMountHeightCm` in a device request (the field **Jarak sensor ke garis penuh (cm)** on the website) is the **distance from the sensor to the line of a full tank**, and not the height of the tank. If it is too large, the tank looks fuller than it is. So FTM refuses a value that is empty, 0, below 2 cm, or not smaller than the height (or diameter) of the tank. From half the height on, FTM accepts the value but asks the admin to check it. Until 22 December 2026 an empty value was stored as the height of the tank; the page of such a device shows a warning now. [Connect a device](connect-a-device.md) shows how to measure it. The device takes the value off by itself, so an admin corrects the value of an active device together with [a new firmware package](firmware-v2-packages.md#rules-for-the-sensor-distance).

## Volume of a lying cylinder

In a lying cylinder the volume does not grow evenly with the height. At a quarter of the height the example tank holds 977.71 liters, and not a quarter of 5,000.

The formula for the area of a part of a circle:

```text
r = radius of the tank
h = height of the fuel
L = length of the tank

area = r^2 * acos((r - h) / r) - (r - h) * sqrt(2*r*h - h^2)
volumeLiter = area * L / 1000
```

Example: at 109.5 cm the tank holds 3,911.61 liters.

The code is in:

```text
src/features/monitoring/domain/tank-volume.ts
```

## Volume of a rectangular tank

For a rectangular tank the calculation is simpler:

```text
volumeLiter = lengthCm x widthCm x fuelHeightCm / 1000
```

Example with another tank:

```text
length = 150 cm
width  = 60 cm
height of the fuel = 49.8 cm

volume = 150 x 60 x 49.8 / 1000
       = 448.2 liters
```

With a capacity of 540 liters:

```text
448.2 / 540 x 100 = 83%
```

Both volume formulas are rounded to 2 decimals and stay between 0 and `capacityLiter`.

A device can send the size of its tank. FTM still compares it with the registry, so that a big difference does not stay hidden.

## Fill level

```text
fillPercent = volumeLiter / capacityLiter * 100   (between 0 and 100, 2 decimals)
```

With a capacity of 0 or less, the fill level is 0.

Example:

```text
3911.61 / 5000 * 100 = 78.23%
```

## Remaining hours

The remaining hours (called _runtime_ in the code) are an estimate: how long the fuel lasts if the generator uses as much per hour as assumed.

```text
runtimeHour = max(0, volumeLiter) / consumptionLiterPerHour   (2 decimals)
```

If the consumption per hour is 0 or less, there is no result (`null`).

Example with 25 liters per hour:

```text
3911.61 / 25 = 156.46 hours
```

The code is in:

```text
src/features/monitoring/domain/runtime.ts
```

### Where the consumption comes from

For a device request the server estimates the consumption from the load of the site:

```text
load in kW = load in kVA x cos phi   (or the load in kW, if that was filled in)
engine in kW = engine capacity in kVA x cos phi

consumptionLiterPerHour = engine capacity in kVA x (load in kW / engine in kW) x 0.21
```

Example: 20 kW with cos phi 0.8 gives 5.25 liters per hour.

A test locks one effect of this formula as it is today: the capacity of the engine cancels itself out. The result only depends on the load, so an engine of 40 kVA and one of 100 kVA give the same consumption (FTM-011). The real consumption of a generator can be different, so check it on site.

## Status of the remaining hours

The rule in `status.ts`, used for the page **Analisis Teknis** (technical analysis) and the overall status:

| Remaining hours | Status                                          |
| --------------: | ----------------------------------------------- |
|          `< 13` | **Kritis** (critical, `critical`)               |
|     `13 – < 16` | **Waspada** (needs attention, `warning`)        |
|     `16 – ≤ 24` | **Aman terbatas** (safe but limited, `limited`) |
|          `> 24` | **Aman panjang** (safe for long, `safe`)        |
|       not known | `unknown`                                       |

The two pages of a tank use a table of their own with 6 levels (`domain/runtime-levels.ts`):

| Remaining hours | Label on the page                                |
| --------------: | ------------------------------------------------ |
|          `< 13` | **Kritis** (critical)                            |
|     `13 – < 14` | **Threshold Under** (close to the lower limit)   |
|     `14 – < 16` | **Under** (below the ideal zone)                 |
|     `16 – < 19` | **Threshold Upper** (just above the lower limit) |
|     `19 – < 24` | **Upper** (normal)                               |
|          `≥ 24` | **Overstock** (a very long reserve)              |

So exactly 24 hours is `limited` in the first table and **Overstock** in the second. This difference is listed under the [known deviations](architecture.md#known-deviations) and waits for a decision of the owner.

## Status of the fill level

| Fill level   | Status     |
| ------------ | ---------- |
| `< 15%`      | `critical` |
| `15 – < 30%` | `low`      |
| `30 – < 50%` | `warning`  |
| `≥ 50%`      | `safe`     |

These limits are the same for every tank. The registry also stores a low and a critical limit for each tank (`lowLevelPercent` and `criticalLevelPercent`, normally 30 and 15). The technical tank page shows them, and they are compared with the values in a message. But changing them does **not** change the status today.

## Status of a device

A device is judged by the age of its last data, compared with the interval in which it should send (`expectedReportIntervalSec` in the registry):

| Age of the last data                                | Status    |
| --------------------------------------------------- | --------- |
| `≤ 2 × interval`, but at least 2 minutes            | `online`  |
| later, up to `4 × interval`, but at least 5 minutes | `delayed` |
| later than that                                     | `offline` |
| no data, or an interval of `≤ 0`                    | `unknown` |

Example: a device with an interval of 20 seconds is online while its last data is at most 2 minutes old, late up to 5 minutes, and offline after that. Without these two minimums, one or two delayed messages would already look like a broken connection. Firmware v2 has an interval of 120 seconds: online up to 4 minutes, late up to 8 minutes.

The main dashboard shows **Online** (`online`), **Terlambat** (`delayed`), and **Offline** (`offline`, and also a device that has never sent anything).

## Unusual readings

A distance of 0 cm means that the tank is full. But a broken sensor, or a device with another program, can report 0 cm or less too, and the server also stores a negative or missing distance as 0 cm. If the pages believed every 0 cm, a tank that is almost empty could be shown as full, and nobody would refill it.

So FTM asks for a proof: the untouched measurement `raw.distance_raw_cm`, which firmware v1 and v2 always send. In a tank that is really full, the echo comes from the line of a full tank, so this measurement is about as large as the [sensor reference](#the-sensor-reference). A difference of up to 3 cm is accepted, because neither a sensor nor a tape measure is exact.

In this example the line of a full tank is 10 cm below the sensor:

| Distance that is sent | Untouched measurement | Stored distance | Shown on the pages     |
| --------------------- | --------------------- | --------------- | ---------------------- |
| 40 cm                 | 50 cm                 | 40 cm           | The level, as always   |
| 0 cm                  | 10 cm                 | 0 cm            | 100%, as always        |
| 0 cm                  | 2.6 cm                | 0 cm            | **Bacaan tidak wajar** |
| 0 cm                  | not sent              | 0 cm            | **Bacaan tidak wajar** |
| -5 cm                 | not sent              | 0 cm            | **Bacaan tidak wajar** |
| not sent              | not sent              | 0 cm            | **Bacaan tidak wajar** |

What happens with a tank that has the mark **Bacaan tidak wajar** (unusual reading):

- Instead of percent, liters, and hours, the pages show **Isi belum diketahui** (level not known) and **Periksa sensor di lokasi** (check the sensor on site).
- The tank counts as one that needs action. In the lists it stands right after the critical tanks, and the main dashboard counts such tanks in a box of their own while there are any.
- What is stored does not change. `/api/ingest` answers as before, and the charts and the CSV files still contain every reading.

Two limits:

- If the sensor hangs 5 cm or less above the line of a full tank, FTM cannot tell something right in front of the sensor from a full tank.
- Only the newest reading is judged, because the 5-minute history does not keep the untouched measurement.

The code is in:

```text
src/features/monitoring/domain/unusual-reading.ts
```

## Overall status

The combined status (`operationalStatus`):

- `critical` if the remaining hours are critical, the fill level is critical, or the device is offline;
- `warning` if the remaining hours are not known, `warning`, or `limited`, if the fill level is `low` or `warning`, or if the device is late or not known;
- `safe` if none of this is true.

The page **Analisis Teknis** shows it like this: **Offline** when the device is offline, otherwise **Kritis**, **Waspada**, or **Online**. A tank whose settings need a review, or whose newest reading is [unusual](#unusual-readings), is at least **Waspada**.

## Tidying up a message

Devices can use different names for the same value. The code translates them into one form. The important rules:

- The height, the volume, and the percent **of the device are used if it sends them** and its tank settings match the registry. Otherwise the server calculates them from the distance. `quality` records where each number comes from (`device` or `backend`).
- If a number of the device differs by more than 5% of the capacity from the calculation of the server, there is a warning in `warnings`.
- A missing distance counts as 0 cm (written down as it is), a negative distance becomes 0, and a distance above the largest height becomes the largest height. The pages mark the first two as [unusual readings](#unusual-readings).
- A percent value outside 0 to 100 is ignored, and the server calculates it.
- A voltage outside 0 to 60 V and a Wi-Fi signal outside `-120…0` dBm are ignored, with a warning.
- A time that is not valid, or more than 24 hours away from the time of the server, is replaced by the time of the server, with a warning.

### Comparing the tank settings

| Setting                    | Small difference, still used | Big difference, not used |
| -------------------------- | ---------------------------- | ------------------------ |
| Sizes and sensor reference | more than 2%                 | more than 10%            |
| Capacity                   | more than 2%                 | more than 10%            |
| Consumption per hour       | more than 5%                 | more than 20%            |
| Low and critical limit     | more than 3%                 | more than 15%            |
| Shape of the tank          | –                            | any other shape          |

One big difference, or one value that is not valid (for example a capacity below 0), is enough: then the server uses the registry for the whole message and sets `needsReview`.

### Names in a message

The first name that is there is used:

| Name in the message                                                                                  | Field in FTM       |
| ---------------------------------------------------------------------------------------------------- | ------------------ |
| `dist_cm`, `distance_cm`, `dist`, `distance`                                                         | `sensorDistanceCm` |
| `local_H_cm`, `fuel_height_cm`, `fuelHeightCm`, `h_cm`, `H_cm`                                       | `fuelHeightCm`     |
| `local_volume_l`, `volume_liter`, `volume_l`, `volume`                                               | `volumeLiter`      |
| `local_percent`, `fill_percent`, `percent`                                                           | `fillPercent`      |
| `voltage`, `vbatt`, `vbat`, `batteryVolt`                                                            | `batteryVolt`      |
| `rssi`, `wifi_rssi`                                                                                  | `rssiDbm`          |
| `measuredAt`, `measured_at`, `ts_iso` (time as text), then `ts` (seconds or milliseconds since 1970) | `measuredAt`       |

All these names may also be inside `raw`. The height, the volume, and the percent may also be inside `local_result` (`fuel_height_cm`, `volume_liter`, `fill_percent`).

The tank settings in a message are only used for the comparison above. Their names are `tank_shape` (or `shape`), `capacity_liter`, `length_cm`, `width_cm`, `height_cm`, `diameter_cm`, `sensor_mount_height_cm`, `consumption_liter_per_hour`, `low_level_percent`, and `critical_level_percent`. They may also be inside `tank`, and the way of writing `capacityLiter` works too.

The code is in:

```text
src/features/monitoring/domain/normalize-reading.ts
src/features/monitoring/domain/reading-tank-config.ts
```

## Why this needs tests

People make operational decisions with the volume, the remaining hours, and the status. That is why this logic has to be tested.

The tests are in:

```text
src/features/monitoring/tests
```

Run them with:

```sh
pnpm test
```

The tests check the calculation. They do not check whether a sensor is calibrated or whether the size of a tank in the registry is right.

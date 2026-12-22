# Firmware v2: send only when needed

**English** | [Bahasa Indonesia](id/firmware-v2.md)

> **State on 23 December 2026, program version 2.3.0, on the branch `dev` (not released).** Compared with the code in `firmware/templates/solartank-esp8266-ultrasonic-v2/`; the tests and the 24-hour simulation were run again on that day. One real device works with firmware v2 on a **test** server. The devices in the field still run firmware v1.

Firmware is the program that runs on the device on top of the tank. Firmware v2 is the newer one. This page explains what it does, how it is set up, and what has been proven. The details are on other pages:

| What you want to know                                                                                          | Page                                                                |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| How v2 recognizes the right server, how much memory that needs, and what happens when the network has problems | [Secure connection and network problems](firmware-v2-connection.md) |
| How to get a v2 package, and how to change the firmware of an active device                                    | [Packages and changing the firmware](firmware-v2-packages.md)       |
| How to change settings and update the program from afar, and how to recover a device with a USB cable          | [Remote maintenance](firmware-v2-maintenance.md)                    |
| How to sign a program, and who keeps the key                                                                   | [Signed programs and their key](firmware-v2-signing.md)             |
| How to test and compile v2, and the results of the simulation                                                  | [Tests, simulation, and compiling](firmware-v2-tests.md)            |

## Why there is a v2

Firmware v1 sends a reading to the server every 20 seconds, which is 4,320 messages a day for each device. But in almost every period of five minutes the content of the tank does not change in a way that matters. So many messages use up the quota of a hosting service.

v2 still **measures** the tank every 20 seconds, but only **sends** when there is a reason. The server did not have to change for this, because its messages have exactly the same content as those of v1.

The template of v2 stands next to the template of v1, which stays frozen. An admin can choose v2 when approving a new device; the usual choice is still v1. A device that is already active can move to v2 without being registered again.

## Before → after

| Topic                                     | v1                                                      | v2                                                                                                                                       | Effect                                                                       |
| ----------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Measuring                                 | In every loop of the program (about every 0.3 seconds)  | Every 20 seconds                                                                                                                         | Notices changes just as fast, and is lighter for the device                  |
| Sending                                   | Every 20 seconds, 4,320 times a day                     | When it starts, when the volume changes, for 5 minutes after a change, and a heartbeat every 2 minutes                                   | In a simulation of a stable day: 720 messages (83% fewer)                    |
| Valid measurement                         | 1 of 5 echoes is enough; takes the upper middle value   | At least 3 of 5 echoes; takes the median                                                                                                 | One stray echo cannot be sent as the content of the tank                     |
| Invalid measurement                       | Is not sent                                             | Is never sent                                                                                                                            | The server never gets an empty distance (which it would read as a full tank) |
| Failed message                            | Thrown away after 3 attempts                            | The messages at the start and after a change are kept in the memory and tried again at the next measurement                              | Important events do not get lost in a short network failure                  |
| Network problems                          | Waits for the Wi-Fi for up to 15 s, 3 attempts in a row | One network operation for each measuring cycle, every step has a limit, the next attempt is in a later cycle                             | Still measures every 20 seconds, and does not keep calling a dead server     |
| Settings through the serial cable         | Only until the device restarts                          | Kept after `SAVE`: Wi-Fi, device ID and key, server address, measuring interval, heartbeat, and change threshold                         | Still there after a power failure                                            |
| Care from afar                            | Not possible                                            | Three settings and signed program updates over the internet, for one device at a time                                                    | A small change needs no visit to the site                                    |
| Program update over the local Wi-Fi (OTA) | The password may be empty                               | A password is required (at least 8 characters), and the program must be signed; without `public.key`, OTA is off                         | Only official programs can be installed over the local Wi-Fi                 |
| Content of the messages to `/api/ingest`  | Contract v1                                             | Exactly the same columns, order, and decimals                                                                                            | The server and the database did not have to change                           |
| TLS (encrypted connection)                | Does not check the certificate of the server            | Checks the certificate against three root certificates; does not send without the right time                                             | A fake server in the local network does not get readings and the device key  |
| TLS buffer                                | 512 B, only for servers that support MFLN               | 512 B if the server supports small records, 6 KB if not (asked once for each address); more only if a server really sends larger records | Can also connect to servers without small records, for example HTTPS tunnels |

## When v2 sends

```mermaid
stateDiagram-v2
  state "Waiting for a valid measurement" as WAIT
  state "Watching" as WATCH
  state "Fast mode" as FAST
  [*] --> WAIT: the device starts
  WAIT --> WATCH: send BOOT (if it fails, try again)
  WATCH --> WATCH: heartbeat every 2 minutes (HEARTBEAT)
  WATCH --> FAST: volume passes the threshold 3x in a row, send CHANGE
  FAST --> FAST: send every measurement (FAST)
  FAST --> WATCH: after 5 minutes
```

In simple words:

1. **BOOT.** As soon as the first measurement after the start is valid (the power is back, the generator was switched over, or the device restarted), v2 sends it.
2. **CHANGE.** The volume is compared with the volume of the last successful message. If the difference reaches the threshold in 3 valid measurements in a row and in the same direction, v2 sends. With a measurement every 20 seconds, a change is sent about 40 seconds after it was first seen.
3. **FAST.** After a CHANGE was sent, every measurement is sent for 5 minutes, so that filling or draining appears as a smooth curve.
4. **HEARTBEAT.** If no message has succeeded for 2 minutes, v2 sends a normal reading, so that the server knows that the device is alive. Slow changes (for example a generator that empties the tank little by little) travel in this message.

Safety rules:

- An invalid measurement is never sent, not even when a heartbeat is due. If the sensor stays broken, the device is silent. The website then shows it as late and later as offline. The main dashboard only knows online and offline, so a late device is already offline there.
- A BOOT or CHANGE that was not sent yet (it failed, was held back, or waits for its next attempt) is tried again at the next valid measurement, with the newest numbers. A heartbeat that was not sent is tried again by itself, because its time was not renewed. A failed FAST message is not repeated; the next measurement sends newer numbers.

## Settings and their usual values

All usual values are in one file, `ftm_v2_config.h`. Each one can be replaced with a `#define` before compiling.

| Setting                                | Usual value   | Reason                                                                                                                                                                 |
| -------------------------------------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SOLARTANK_SAMPLE_INTERVAL_MS`         | 20,000 ms     | The same as v1, so changes are still seen quickly                                                                                                                      |
| `SOLARTANK_HEARTBEAT_INTERVAL_MS`      | 120,000 ms    | Every 5-minute summary on the server still gets at least two readings                                                                                                  |
| `SOLARTANK_FAST_MODE_DURATION_MS`      | 300,000 ms    | Enough for a normal refill                                                                                                                                             |
| `SOLARTANK_CHANGE_CONFIRM_COUNT`       | 3             | A ripple of the sensor does not count as a change                                                                                                                      |
| `SOLARTANK_CHANGE_PERCENT_OF_CAPACITY` | 3%            | First part of the rule for the threshold                                                                                                                               |
| `SOLARTANK_CHANGE_MIN_HEIGHT_CM`       | 1.5 cm        | Second part of the rule: the ripple of the sensor is about 1 cm, and the temperature can add up to about 1.5 cm                                                        |
| `SOLARTANK_CHANGE_THRESHOLD_LITER`     | 0 (automatic) | Enter liters to force a certain threshold                                                                                                                              |
| `SOLARTANK_ECHO_SAMPLES`               | 5             | Number of echoes for each measurement                                                                                                                                  |
| `SOLARTANK_ECHO_MIN_VALID`             | 3             | Valid echoes that a valid measurement needs                                                                                                                            |
| `SOLARTANK_DNS_TIMEOUT_MS`             | 2,000 ms      | Limit for finding the IP addresses of the server                                                                                                                       |
| `SOLARTANK_HTTP_STEP_TIMEOUT_MS`       | 5,000 ms      | Limit for each step: connecting, sending, waiting for the answer, and reading it (v1: 15,000 ms). The TLS handshake has a fixed limit of 15,000 ms in the ESP8266 core |
| `SOLARTANK_WIFI_RETRY_INTERVAL_MS`     | 30,000 ms     | Shortest time between two attempts to connect to the Wi-Fi again                                                                                                       |
| `SOLARTANK_TLS_INSECURE_LAB`           | 0             | Lab switch: 1 = https without checking the certificate. Never use it for a device in the field                                                                         |
| `SOLARTANK_CLOCK_MIN_EPOCH`            | 1796083200    | The clock of the device counts as right after 1 December 2026 (this number is in seconds since 1970)                                                                   |
| `SOLARTANK_TLS_FULL_RECEIVE_BUFFER`    | 6,144 B       | Receive buffer for servers without small TLS records; the device moves to 16 KB by itself if a server sends a larger record                                            |
| `SOLARTANK_TLS_HEAP_RESERVE_BYTES`     | 4,096 B       | Memory that has to stay free, in addition to what TLS needs, before a connection starts                                                                                |

The automatic change threshold is the larger one of these two: 3% of the capacity, or the volume of 1.5 cm of fuel at the widest part of the tank. Examples:

| Tank                                                 | 3% of the capacity | 1.5 cm | Threshold      |
| ---------------------------------------------------- | ------------------ | ------ | -------------- |
| Rectangular 150 × 80 × 100 cm (1,200 L, 12 L per cm) | 36 L               | 18 L   | 36 L (3 cm)    |
| Day tank 97 × 50 × 50 cm (242.5 L, 4.85 L per cm)    | 7.3 L              | 7.3 L  | 7.3 L (1.5 cm) |
| Lying cylinder Ø150 × 283 cm (5,000 L)               | 150 L              | 63.7 L | 150 L          |

Some values can also be changed through the serial cable and then stored in LittleFS (a small file storage inside the ESP8266) with `SAVE`. A stored value is used after a restart. If the file is broken or a value is outside its limits, v2 goes back to the compiled values. Three values can also be changed [from afar](firmware-v2-maintenance.md#remote-settings).

## Serial commands (115200 baud)

| Command               | What it does                                                                                                              | Kept after a restart |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `SHOW`                | Shows the settings; the password and the device key are masked                                                            | —                    |
| `WIFI <ssid>`         | Changes the name of the Wi-Fi network                                                                                     | Yes, after `SAVE`    |
| `PASS <password>`     | Changes the password of the Wi-Fi network                                                                                 | Yes, after `SAVE`    |
| `DEVICE <id>`         | Changes the device ID                                                                                                     | Yes, after `SAVE`    |
| `KEY <device-key>`    | Changes the device key                                                                                                    | Yes, after `SAVE`    |
| `API <address>`       | Changes the server address; `/api/ingest` is added if it is missing                                                       | Yes, after `SAVE`    |
| `SAMPLE <seconds>`    | Measuring interval, 5–300 seconds, at most half of the heartbeat                                                          | Yes, after `SAVE`    |
| `HEARTBEAT <seconds>` | Heartbeat, 30–600 seconds, at least 2 × the measuring interval                                                            | Yes, after `SAVE`    |
| `CHANGE <liters>`     | Change threshold; 0 = automatic                                                                                           | Yes, after `SAVE`    |
| `SAVE`                | Stores all values above on the device                                                                                     | —                    |
| `RESET-CONFIG`        | Deletes the stored settings and goes back to the compiled values. The Wi-Fi, the ID, the key, and the server address stay | —                    |

Up to version 2.1.0, the Wi-Fi, the ID, and the key could not be stored. Since 2.2.0 these four (with the server address) are called the [identity of the device](firmware-v2-maintenance.md#identity-of-the-device-that-stays-after-an-update).

## What is proven on a real device

All rules of v2 are proven by tests and by a simulation on a computer ([the results](firmware-v2-tests.md)). On 22 December 2026 one real device started to work with v2 on a test server. One device for one day is not enough proof for the field.

| Topic                       | Proven with one device                                                                                                                                                                                                                                                                            | Not proven on a device yet                                                                                                        |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Secure connection           | It connected to the HTTPS address of the test server with the check of the certificate switched on, and its readings were accepted                                                                                                                                                                | A server with another certificate is refused; messages are held back while the clock is not set; how long the TLS handshake takes |
| Rules for sending           | A heartbeat about every 2 minutes. When the content changed, a message about every 20 seconds for about 5 minutes                                                                                                                                                                                 | Working for weeks on a real tank                                                                                                  |
| Remote settings             | New settings were taken from the server, stored on the device, and reported back                                                                                                                                                                                                                  | —                                                                                                                                 |
| Update over the internet    | One signed update was installed. The Wi-Fi, the key, the settings, and the history stayed. The program came in 130 pieces; 16 of them had to be asked for again, and the download went on where it had stopped. It took more than three hours, because the connection was silent for long periods | An update over a weak connection; a power failure while it downloads or writes a file                                             |
| Memory                      | Enough for that update, with smaller pieces than usual (4,096 bytes instead of 8,192)                                                                                                                                                                                                             | The free memory measured on the device; an update with the usual settings                                                         |
| Update over the local Wi-Fi | —                                                                                                                                                                                                                                                                                                 | A signed program that is installed in this way                                                                                    |
| Changing the firmware       | —                                                                                                                                                                                                                                                                                                 | Moving a device from v1 to v2 with a package from the dashboard                                                                   |
| Stability                   | The device connected again by itself after its connection was lost                                                                                                                                                                                                                                | Long-term stability                                                                                                               |

The server also refuses a program with a wrong signature. That was tried on the test server on the same day.

## Conditions before a device gets v2

Firmware v2 **must not be installed on a device in the field** before these three conditions are met:

1. **The check of the certificate is proven on a device.** The connection to the address of the test server already works. Still to be proven on a device: a server with another certificate is refused, messages are held back while the clock is not set, and the memory is enough (see [secure connection](firmware-v2-connection.md)).
2. **A test on a table with a real device has passed**: the sensor, the Wi-Fi, a power failure, the LittleFS storage, TLS, and program updates. A signed program must be accepted; a program without a signature or with another key must be refused.
3. **The interval stored in the list of devices is 120 seconds** for this device (see below). For a new device that is approved with firmware v2, and for an active device that moves to v2 with a package for changing the firmware, the server fills it in automatically.

The dashboard decides the status of a device from the `expected_report_interval_sec` that is **stored in the list of devices** (table `monitoring_devices`), and not from the content of a message. The value is filled in when the device request is approved: 120 seconds from the template of firmware v2, or 20 seconds from the hardware profile for v1. The rule is in `src/features/monitoring/domain/status.ts`: online up to 2 × the interval (at least 2 minutes), late up to 4 × the interval (at least 5 minutes), and then offline.

| Stored interval      | Online      | Late        | Offline     |
| -------------------- | ----------- | ----------- | ----------- |
| 20 seconds (for v1)  | ≤ 2 minutes | ≤ 5 minutes | > 5 minutes |
| 120 seconds (for v2) | ≤ 4 minutes | ≤ 8 minutes | > 8 minutes |

With 20 seconds, a healthy v2 device would often appear late, because one missed heartbeat already takes longer than 2 minutes. A new device that is approved with firmware v2 is stored with 120 seconds right away. An active device that moves to v2 gets 120 seconds with the first message of its new firmware ([rule for the interval](firmware-v2-packages.md#rules-for-the-interval)).

## Known limits

- **A remote update needs more memory than a reading.** If the server does not support small TLS records, one update needs 25,826 bytes of free memory. By calculation this program leaves at most about 34,500 bytes, so the update fits; the real number has to be measured on a device. If the memory is not enough, the update does not start, and the readings go on. Devices that were installed with program 2.2.0 and its usual settings do not have enough memory for an update: read [Memory for updates](firmware-v2-maintenance.md#memory-for-updates) first.
- **A device that still runs 2.2.0 does not check everything before it installs an update.** Since version 2.3.0 the program refuses an update if the Wi-Fi and the key of the device cannot be read back from its storage, or if the new program was made with another Flash Size. Program 2.2.0 does not check these two things yet. [Read this first](firmware-v2-maintenance.md#check-this-before-you-send-an-update) before you send an update to such a device.
- **A program that turns out to be broken after it was installed** can only be replaced with a USB cable. The ESP8266 cannot go back to the old program by itself.
- **Withdrawn certificates are not noticed.** The TLS library of the ESP8266 does not support lists of withdrawn certificates (CRL/OCSP). A server certificate that was withdrawn but has not expired is still accepted until it expires.
- **The time from NTP is not authenticated.** Someone in the local network can give the device a false time. Then the device refuses to send, or accepts a certificate that has expired. That certificate still has to lead to a trusted root certificate and to match the name of the server.
- **Asking for the size of the TLS records needs one additional connection** to each server address: once after the device starts, and again after a failed message.
- **That Vercel supports small records is only a conclusion**, because v1 already works there with a buffer of 512 bytes. A test on a device has to confirm it.
- **The free memory has not been measured on a device.** One reading to a server without small records needs about 18 KB of free memory, or about 28 KB if that server sends very large records. If that is not there, the message is held back, and the device does not crash.
- **Only three settings can be changed from afar**: the measuring interval, the heartbeat, and the change threshold. The server address, the Wi-Fi, the ID, and the key still need the serial cable or a new compilation ([remote maintenance](firmware-v2-maintenance.md)).
- **Failed messages are not stored in a file**, because the server does not store late readings correctly yet ([why there is no queue for messages yet](firmware-v2-connection.md#why-there-is-no-queue-for-messages-yet)). While the server is down, only the last BOOT or CHANGE is remembered (in the memory, with the newest numbers). A missed heartbeat is not sent again, and all of it is lost if the power fails before it was sent.
- **How long the TLS handshake takes has not been measured on a device.** Its limit is 15 seconds. The device in the test needed about 5 to 10 seconds for a complete message. The serial output shows both numbers. A server that needs more than 5 seconds for its answer after the handshake counts as failed.
- **Moving to another address of the server has not been proven on a device.** Since version 2.3.0 the device stores all addresses of the server and tries the next one after two failures in a row ([Several addresses for one server](firmware-v2-connection.md#several-addresses-for-one-server)). This is proven with tests and in the simulation. A server with only one address can still be out of reach.
- **During one network operation, updates over the local Wi-Fi, the local page, and the serial commands wait** (at most 37 seconds with a server that delays every step, usually about 5 to 10 seconds).
- The battery voltage is always sent as 3.70 V, and the speed of sound is always 29.1 µs per cm, the same as in v1.
- The RSSI is read once for each message and used for all three RSSI columns. In v1 it is read three times, so the columns can differ a little.

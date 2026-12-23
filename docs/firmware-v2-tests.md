# Firmware v2: tests, simulation, and compiling

**English** | [Bahasa Indonesia](id/firmware-v2-tests.md)

> **Run again on 23 December 2026 with program version 2.3.0 (branch `dev`).** 9,457 checks and all targets of the simulation passed. [Firmware v2](firmware-v2.md) is the main page. It says what has been proven on a real device.

This page is for people who change or review firmware v2: how to test it on a computer, the results of the simulation, and how to compile it.

## Testing on a computer

```powershell
pnpm firmware:test
```

It needs `g++` and `openssl` (or fill the variables `CXX` and `OPENSSL`). The command:

- runs the tests for the filter of the echoes, the formulas for the tank, the rules for sending, the settings, and the security of the connection (kind of connection, rules for the clock, host and port of the address, size of the TLS buffer, whether the memory is enough, the content of `trust_anchors.h`);
- takes the real functions of firmware v1 from its template, and proves that the formulas for the tank, the ingest address, and the content of the messages of v2 are exactly the same as in v1 for the same input;
- runs the tests for the measuring times and the use of the network (`network_schedule.h`: fixed times, distance between attempts, order of the decisions, formulas for the worst time, connecting to the Wi-Fi again);
- runs a simulation of 24 hours for twenty-two cases, including a server that is down, hangs, or is slow, a server with two addresses of which one hangs, a Wi-Fi that comes and goes, and program updates, with a clock that really runs (a long network operation pushes the next measurement back). The same simulation also runs with the model of the earlier firmware for comparison, and fails if a target is not reached, for example if a measurement was missed;
- runs the proof for the check of certificates (`scripts/firmware-tls-proof.mjs`, without the internet): the comment of each root certificate matches its content, and the intermediate certificates that the servers use now really are signed by these roots. Then a local HTTPS server with a test CA that is used only once is refused by a client that only trusts the real roots (without any data being sent), and accepted by a client that trusts the test CA. A wrong server name and a certificate of another CA are refused, too. This last part proves how the check works with the TLS of Node.js, and is **not** a proof for the ESP8266; the behavior on a device is proven in a test on a table.

An example of a message from the tests is stored in `firmware/tests/fixtures/`. A server test (`src/features/monitoring/tests/ingest-firmware-v2-payload.test.ts`) sends this example to `/api/ingest` and makes sure that the stored row is the same as for a message of v1. The integration test `ingest-late-reading.integration.test.ts` (local MySQL, `pnpm test:integration`) locks how the server stores readings that arrive late (see [why there is no queue for messages yet](firmware-v2-connection.md#why-there-is-no-queue-for-messages-yet)).

### Results of the simulation

On 23 December 2026, for a rectangular tank of 1,200 L; a day tank of 242.5 L gives the same number of messages (one less in case (m)). These numbers are valid for the artificial cases below, and are not a promise for every situation in the field. A real sensor ripple of more than ±1 cm, or a tank whose content changes often, adds messages; only a test with devices shows the numbers in the field. How long each network operation takes is an assumption written in `firmware/tests/host/simulator_model.h`. The total (about 5.7 seconds for one message, most of it for the TLS handshake) was matched with one real device; how it is divided into the steps was not measured.

v1 sends 4,320 times a day. The column "successful messages" counts the readings that the server accepted.

| Case                                                                            | Successful messages per day | Check-ins per day | With check-ins, compared with v1 | Note                                                                                                                                               |
| ------------------------------------------------------------------------------- | --------------------------- | ----------------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| (a) Stable, ripple of ±1 cm                                                     | 720                         | 24                | −82.8%                           | 1 BOOT + 719 heartbeats                                                                                                                            |
| (b) Refill of +30% within 5 minutes                                             | 732                         | 24                | −82.5%                           | CHANGE 40 seconds after it was seen, then 14 fast messages                                                                                         |
| (c) Generator for 4 hours, falls slowly                                         | 720                         | 24                | −82.8%                           | Travels in the heartbeats; largest difference from the last message 1 L                                                                            |
| (d) Sudden drop of −20% within 1 minute                                         | 733                         | 24                | −82.5%                           | CHANGE 40 seconds after it was seen                                                                                                                |
| (e) 30% of the echoes lost + sensor blind for 3 × 10 minutes                    | 684                         | 24                | −83.6%                           | 768 invalid measurements, 0 sent                                                                                                                   |
| (f) Two restarts                                                                | 720                         | 25                | −82.8%                           | BOOT is sent again each time                                                                                                                       |
| (g) Server down for 10 minutes during a refill                                  | 726                         | 24                | −82.6%                           | The delayed CHANGE is sent 25 seconds after the server is back                                                                                     |
| (h) Clock not set for 10 minutes after the start, refill in minute 4            | 715                         | 24                | −82.9%                           | 30 messages held back without a connection; BOOT is sent at second 600 with the newest content, 0 changes missed                                   |
| (i) Server down for 1 hour (no answer), refill in the middle                    | 701                         | 24                | −83.2%                           | CHANGE is sent as soon as the server is back                                                                                                       |
| (j) Server hangs for 1 hour (accepts the connection, then silence)              | 701                         | 24                | −83.2%                           | The same as (i); every attempt stops after about 15 seconds                                                                                        |
| (k) Slow server for 2 hours (answers in 3 seconds, below the limit)             | 732                         | 24                | −82.5%                           | The same as normal; one message takes about 9 seconds                                                                                              |
| (l) Slow server for 1 hour (answers in 8 seconds, above the limit of 5 seconds) | 701                         | 24                | −83.2%                           | All messages in this time fail (v1 would still wait for up to 15 seconds)                                                                          |
| (m) Server delays every step to its limit for 1 hour                            | 726                         | 24                | −82.6%                           | Every message takes 37 seconds; a measurement is at most 17.3 seconds late, none is missed                                                         |
| (n) Wi-Fi lost for 1 minute in every 3 minutes, for 4 hours                     | 689                         | 24                | −83.5%                           | Fast messages in the minutes without Wi-Fi are not repeated; CHANGE is sent as soon as it is connected again                                       |
| (o) Program update of 529 KB, refill during the download                        | 733                         | 24                | −82.5%                           | 130 pieces in 56 minutes, then installed; no measurement is missed                                                                                 |
| (p) Program update, server down for 10 minutes in the middle of the download    | 716                         | 24                | −82.9%                           | 130 pieces in 62 minutes, then installed                                                                                                           |
| (q) One of two addresses hangs for 94 minutes                                   | 720                         | 24                | −82.8%                           | The device uses the other address after 2 failed attempts; the longest time without a reading is 2.7 minutes                                       |
| (r) One of two addresses cannot be reached for 94 minutes                       | 720                         | 24                | −82.8%                           | The same as (q)                                                                                                                                    |
| (s) Both addresses hang for 94 minutes                                          | 673                         | 26                | −83.8%                           | Nothing can be sent in this time; the device goes on after 96.7 minutes                                                                            |
| (t) Only one address, hangs for 94 minutes                                      | 673                         | 26                | −83.8%                           | The same as (s), without moving to another address                                                                                                 |
| (u) The first address hangs from the start                                      | 720                         | 24                | −82.8%                           | The first reading is sent within 2 minutes                                                                                                         |
| (v) Answers as slow as the ones that were measured, all day                     | 677                         | 25                | −83.8%                           | 131 of 808 attempts wait longer than 5 seconds for the answer and are repeated in a later cycle; the longest time without a reading is 2.7 minutes |

The network numbers for the same cases, for **the first v2** (morning of 20 December 2026: three attempts in a row, limit of 15 seconds, waits for the Wi-Fi) → **now**:

| Case | HTTP attempts per day (failed) | Asking for the size of TLS records | Measurements per day | Missed measurements | Longest delay of a measurement | Change seen → sent   |
| ---- | ------------------------------ | ---------------------------------- | -------------------- | ------------------- | ------------------------------ | -------------------- |
| (a)  | 720 → 720 (0 → 0)              | 1 → 1                              | 4,320 → 4,320        | 0 → 0               | 0 → 0 seconds                  | –                    |
| (g)  | 754 → 732 (27 → 6)             | 28 → 7                             | 4,299 → 4,320        | 18 → 0              | 47.8 → 0 seconds               | 585 seconds          |
| (i)  | 862 → 728 (160 → 27)           | 161 → 29                           | 4,194 → 4,320        | 106 → 0             | 47.8 → 0 seconds               | 2,365 seconds        |
| (j)  | 859 → 728 (158 → 27)           | 159 → 29                           | 4,193 → 4,320        | 105 → 0             | 48.4 → 0 seconds               | 2,365 seconds        |
| (l)  | 732 → 728 (0 → 27)             | 1 → 29                             | 4,320 → 4,320        | 0 → 0               | 0 → 0 seconds                  | 2,365 seconds        |
| (m)  | 720 → 726 (0 → 0)              | 1 → 1                              | 4,223 → 4,320        | 90 → 0              | 65.3 → 17.3 seconds            | 40 / 40 / 60 seconds |
| (n)  | 730 → 689 (0 → 0)              | 1 → 1                              | 4,316 → 4,320        | 3 → 0               | 32.5 → 0 seconds               | 45 / 65 / 65 seconds |
| (q)  | 922 → 721 (248 → 1)            | 249 → 2                            | 4,121 → 4,320        | 165 → 0             | 48.4 → 0 seconds               | –                    |
| (r)  | 924 → 721 (250 → 1)            | 251 → 2                            | 4,122 → 4,320        | 166 → 0             | 47.8 → 0 seconds               | –                    |
| (s)  | 922 → 714 (248 → 41)           | 249 → 46                           | 4,121 → 4,320        | 165 → 0             | 48.4 → 0 seconds               | –                    |
| (u)  | 3,792 → 721 (3,792 → 1)        | 3,792 → 1                          | 1,264 → 4,320        | 2,526 → 0           | 48.4 → 0 seconds               | –                    |
| (v)  | 746 → 808 (28 → 131)           | 29 → 133                           | 4,308 → 4,320        | 0 → 0               | 9.0 → 0 seconds                | –                    |

The last column is the time from the first measurement that sees the change to the next successful message (shortest / middle / longest, if there is more than one event). For (i), (j), and (l) it is long, because the refill happens 20 minutes after the trouble with the server starts.

Estimated bytes in the network: v1 about **35,600 KB per day**, v2 in the stable case about **6,100 KB per day** with check-ins, and the content of its messages alone about 1,050 KB. The assumption: every message opens a new TLS connection of about 5.5 KB, plus the HTTP headers exactly as in the ESP8266 library, the exact content of the message, and an answer of the server of about 0.8 KB. These numbers are an **estimate** and were not measured; the real size depends on the certificate chain of the server.

## Compiling

```powershell
pnpm firmware:compile
```

It needs `arduino-cli` with the core `esp8266:esp8266` (fill the variable `ARDUINO_CLI` if it is not in the PATH). The program is never uploaded to a device. The command:

1. compiles v2 for the NodeMCU (`esp8266:esp8266:nodemcuv2`) with the **example** configuration in `contoh-konfigurasi/`, prints the size in the flash memory and in the RAM, and makes sure that there is no compiler warning, that the example program is not in lab mode, and that OTA is off without `public.key`;
   - compiles it again with a public key **for tests that is used only once** (made at that moment, not stored), makes sure that the key is built in, then signs the ESP8266 program and checks it with the rules of the Updater: a correct signature is accepted; a program with one changed byte, one that was signed with another key, and a `.bin` without a signature are refused. This check imitates the device and is not a proof for the ESP8266;
2. makes sure that a configuration that switches on the lab switch `SOLARTANK_TLS_INSECURE_LAB` is refused before compiling, and then compiles the lab variant on purpose, to prove that this variant gives a compiler warning and a warning when the device starts;
3. makes sure that compiling without an OTA password is refused;
4. compiles an update image (a program without an identity, for an update over the internet), and then makes sure that compiling is refused if an identity is filled in.

The files in between are stored in the temporary folder of the system (`ftm-firmware-compile`), so the first time takes about 6 minutes, and later ones are faster. That folder can be deleted safely.

### Size of the program

With the example configuration and the ESP8266 core 3.1.2, compiled from 20 to 23 December 2026:

| Memory                                         | The first v2 | + check of the certificate | + fixed measuring times |     2.1.0 |     2.2.0 |     2.3.0 |
| ---------------------------------------------- | -----------: | -------------------------: | ----------------------: | --------: | --------: | --------: |
| Global RAM, without `public.key`               |     34,168 B |                   33,156 B |                33,192 B |  35,668 B |  36,688 B |  36,804 B |
| Global RAM, with `public.key`                  |            – |                          – |                34,080 B |  36,540 B |  37,560 B |  37,684 B |
| IRAM                                           |     61,339 B |                   61,327 B |                61,339 B |  61,339 B |  61,339 B |  61,339 B |
| Code in the flash memory, without `public.key` |    451,036 B |                  468,796 B |               470,604 B | 480,664 B | 485,488 B | 492,708 B |
| Code in the flash memory, with `public.key`    |            – |                          – |               478,376 B | 488,532 B | 493,340 B | 500,528 B |

Available are 80,192 B of RAM, 65,536 B of IRAM, and 1,048,576 B for code. So version 2.3.0 with `public.key` uses about 47% of the RAM, 94% of the IRAM, and 48% of the space for code. The IRAM has been this high since v1, because of the core and the Wi-Fi.

- The check of the certificate does not raise the RAM, because the texts of the serial messages are now in the flash memory (`F("...")`). The root certificates are also in the flash memory and are only copied into the memory when the device starts.
- The public key adds about 0.9 KB of RAM. There are two checks of the signature (in the core and in the sketch), and each one uses about 0.3 KB of memory at the start.
- The fixed measuring times and the network rules add 36 B of RAM and about 1.8 KB of code.
- What 2.2.0 adds (about 1 KB of RAM) is mostly the identity in use (472 B) and the rules for safe files. Buffers that are used only once at the start come from the heap, and not from the stack of 4 KB.
- What 2.3.0 adds (124 B of RAM and about 7 KB of code) is the plan for the buffers, the checks before an update, and the list of the addresses of the server.

For a real device, use the `device_config.h` and `hardware_profile.h` from the firmware package of that device, and fill in `SOLARTANK_WIFI_SSID` and `SOLARTANK_WIFI_PASSWORD` on the computer of the technician. `SOLARTANK_OTA_PASSWORD` is already filled in in a package from the dashboard. These values are never stored in Git.

# Firmware v2: secure connection and network problems

**English** | [Bahasa Indonesia](id/firmware-v2-connection.md)

> **Compared with the code of firmware v2 (program version 2.3.0, branch `dev`) on 23 December 2026.** [Firmware v2](firmware-v2.md) is the main page. It also says what has been proven on a real device.

This page explains how the device makes sure that it talks to the real FTM server, how much memory that needs, and what it does when the network has problems.

## Checking the certificate of the server (TLS)

TLS is the layer that encrypts messages to an `https://` address. Encryption alone is not enough: the device also has to be sure that it talks to the FTM server, and not to a fake server that someone put into the local network. Without this check, a fake server could receive the readings and also the device key.

Every time v2 connects to an `https://` address, it checks three things:

1. **The certificate chain** of the server leads to one of the root certificates (root CA, the highest level of certificate issuers) in `trust_anchors.h`.
2. **The name of the server** in the certificate matches the name in the server address.
3. **The dates**: all certificates in the chain are valid according to the clock of the device.

If one of them fails, the message is cancelled and tried again later, following the rules for sending. There is no shortcut to a connection without the check, unless the firmware was compiled on purpose with the lab switch (see below).

What the device trusts is the **root certificate**, and not the certificate of the server. The certificate of a server is replaced every few months. If the device held the certificate of the server (or its fingerprint), it would stop sending each time the server renews its certificate.

### Trusted root certificates

| Root certificate | Owner                                            | Key         | Valid until       | Used for                                                                                                               |
| ---------------- | ------------------------------------------------ | ----------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------- |
| ISRG Root X2     | Internet Security Research Group (Let's Encrypt) | ECDSA P-384 | 17 September 2040 | HTTPS tunnel to the backend PC: Let's Encrypt certificates with an ECDSA key; their usual chain goes through this root |
| ISRG Root YE     | Internet Security Research Group (Let's Encrypt) | ECDSA P-384 | 2 September 2045  | Direct issuer of the active Let's Encrypt intermediates (YE1, YE2); still matches if the chain is made shorter         |
| GTS Root R1      | Google Trust Services                            | RSA 4096    | 22 June 2036      | `*.vercel.app` addresses (intermediate WR1)                                                                            |

This list was checked in December 2026 with public sources: the page of Let's Encrypt about its certificate chains, the repository of Google Trust Services, and the Certificate Transparency logs (a public record of all issued certificates). The content of each certificate is copied unchanged from its issuer, with its SHA-256 fingerprint in a comment in `trust_anchors.h`.

The list is small on purpose, because every root certificate uses memory of the device: about 0.7 KB for an ECDSA key, and 2 KB for an RSA 4096 key. ISRG Root X1, ISRG Root YR, and GTS Root R4 are not included, because no present FTM server address uses them.

If the server moves to another address (for example to a permanent domain) with a certificate of another issuer, this list has to be reviewed and the firmware installed again **before** the old address is switched off.

### The clock of the device

Certificates have dates, so the check needs the right time. The clock of an ESP8266 starts at 1 January 1970 each time it is switched on. It is then set with NTP (a time service on the internet) after the Wi-Fi is connected.

- The clock counts as right when it is past `SOLARTANK_CLOCK_MIN_EPOCH` (usually 1 December 2026).
- As long as the clock is not right, readings are **not sent** over `https://`. Measuring goes on, and a delayed BOOT or CHANGE message keeps waiting. The serial output says `Kirim ditahan: jam alat belum disetel lewat NTP ...` (held back: the clock is not set yet).
- As soon as the clock is right, the delayed message is sent with the newest numbers. See case (h) in the [table of the simulation](firmware-v2-tests.md).

### Size of the TLS buffers, and memory

TLS sends data in "records" (pieces). The device has to be able to hold one complete record from the server. Some servers agree to small records when they are asked (MFLN, _Maximum Fragment Length Negotiation_). With such a server, a receive buffer of 512 B is enough. Other servers, for example those that use the TLS library of the language Go (common for HTTPS tunnels), do not support MFLN. Their largest record is usually the one with the certificate chain, about 3 to 5 KB; the largest one that was measured had 4,740 B. For these servers v2 uses a receive buffer of 6 KB.

v1 always uses 512 B, so it only works with servers that support small records. v2 asks each server address once (with one short connection), and then uses 512 B or 6 KB. It asks again after a failed message.

**When a record does not fit.** If a server sends a record that is larger than the buffer, the connection fails and the serial output says so. The next attempt uses the next larger buffer: 512 B, then 6 KB, then 16 KB, which is the largest record that TLS allows. If the memory is not enough for 16 KB three times in a row, the device goes back to 6 KB, so one large record can never silence it forever. All of this follows the normal distance between attempts, so the device does not repeat anything without a pause. As long as it needs 16 KB, it refuses program updates (`heap`), because both do not fit at the same time.

Running out of memory while TLS starts could make the device crash. That is why v2:

- reserves the second stack of the TLS library (6,200 B) once at the start, while there is still enough memory;
- checks before each connection that the largest block of memory is big enough for the receive buffer, and that the remaining memory is enough for everything TLS needs plus a reserve of 4,096 B. If not, the message is held back and tried again later;
- prints the free memory, the largest block, and the use of the TLS stack before and after each connection, so that the numbers can be measured on the device.

| What one connection needs (estimated from the size of the structures in the ESP8266 core 3.1.2) | Server with small records | Server without small records | Server that sends very large records |
| ----------------------------------------------------------------------------------------------- | ------------------------: | ---------------------------: | -----------------------------------: |
| Receive buffer (with the overhead of the protocol)                                              |                     837 B |                      6,469 B |                             16,709 B |
| Send buffer (with the overhead of the protocol)                                                 |                     597 B |                        597 B |                                597 B |
| TLS context and the part that checks certificates                                               |                   6,472 B |                      6,472 B |                              6,472 B |
| Required reserve                                                                                |                   4,096 B |                      4,096 B |                              4,096 B |
| **Free memory needed before a connection**                                                      |              **12,002 B** |                 **17,634 B** |                         **27,874 B** |

Two things are reserved once at the start and never released: the TLS stack of 6,200 B and the list of root certificates (about 3.5 KB). The real free memory can only be measured on a device: see the lines `Memori setelah persiapan` (memory after the preparation) and `Memori sebelum TLS` (memory before TLS) in the serial output.

### Lab switch and `http://`

- **`SOLARTANK_TLS_INSECURE_LAB 1`** switches off the check of the certificate, for tests in a lab with a server of your own. Its usual value is 0, and the example configuration does not switch it on. `pnpm firmware:compile` refuses a configuration that switches it on, unless it runs with `--izinkan-tls-lab`. The compiler gives a warning, the device prints a large warning when it starts, and every message has a warning. This mode does not wait for the clock.
- **`http://`** (without encryption) can still be used for a test server in a lab, for example the local backend on the computer of a developer. Every message has a warning. Never use it for a device in the field, because the device key is then sent without encryption.

### Serial messages about it

| Message                                                                                                     | Meaning                                                                                                       |
| ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `Sertifikat akar dimuat: 3 dari 3`                                                                          | The list of root certificates is ready (at the start)                                                         |
| `Kirim ditahan: jam alat belum disetel lewat NTP ...`                                                       | Waits for NTP; tries again at the next measurement                                                            |
| `Server ... mendukung rekaman TLS kecil: buffer terima 512 B` / `tidak mendukung ...: buffer terima 6144 B` | Result of asking for the record size (supports it / does not support it), with the size of the receive buffer |
| `Rekaman TLS server tidak muat di buffer ...`                                                               | The server sent a larger record than the buffer; the next attempt uses a larger one                           |
| `Memori sebelum TLS: bebas ... B, blok terbesar ... B`                                                      | Free memory and largest block, for a test on a table                                                          |
| `Kirim ditahan: memori tidak cukup untuk TLS ...`                                                           | Not enough memory: the connection is not started, so that the device does not crash                           |
| `TLS gagal (kode 62) ...` / `Artinya: sertifikat server tidak berujung ...`                                 | The certificate of the server is not trusted: a fake server, or an outdated list of roots                     |
| `TLS gagal (kode 56) ...`                                                                                   | The name of the server does not match its certificate                                                         |
| `TLS gagal (kode 54) ...`                                                                                   | The certificate is outside its dates, or the clock of the device is wrong                                     |
| `PERINGATAN: kiriman ini memakai ...`                                                                       | Warning: the lab mode or `http://` is in use                                                                  |

## When the network has problems

In v1, and in the first v2, one message could hold up the device for quite long: it waited up to 15 seconds for the Wi-Fi, then made three attempts in a row with pauses of 1.2, 2.4, and 3.6 seconds, and every HTTP/TLS step could wait for 15 seconds. With a dead server, one cycle could take more than a minute, so several measurements that were due every 20 seconds were missed. Since 20 December 2026 the rules of v2 are:

1. **Fixed measuring times.** It measures at 0, 20, 40, 60 seconds, and so on, counted from the first measurement. A measurement that was late does not move the next ones.
2. **One network operation for each cycle.** Right after measuring, the device uses the network at most once: one attempt to send, or one question to the server about the size of the TLS records. There are no more attempts in a row within one cycle.
3. **Every step has a time limit** (table below).
4. **An operation only starts if it fits.** A network operation only starts if, even when it uses all its time, the next measurement is not later than the worst case below. A cycle whose measurement was already late does not use the network, so delays cannot add up.
5. **The next attempt moves to a later cycle**, with a growing distance: 1, 2, 4, and then at most 6 cycles (the same as the heartbeat of 2 minutes). A successful message brings the distance back to every cycle.
6. **It never waits for the Wi-Fi** after the start. If the Wi-Fi is lost, the device starts to connect again without waiting, at most every 30 seconds, and keeps measuring.
7. **It asks for the size of the TLS records at the start**, before the first measurement. If it has to ask again (after a failed message), the question uses one cycle, and the reading is sent in the next one.
8. **It tries another address of the server** when the present one fails twice in a row ([Several addresses for one server](#several-addresses-for-one-server)).

| Step                                                | Limit                               | Where it comes from                                                                       |
| --------------------------------------------------- | ----------------------------------- | ----------------------------------------------------------------------------------------- |
| Finding the IP addresses of the server (DNS)        | 2 s                                 | `SOLARTANK_DNS_TIMEOUT_MS`; at the start, every hour, and after all addresses have failed |
| TCP connection                                      | 5 s                                 | `SOLARTANK_HTTP_STEP_TIMEOUT_MS`                                                          |
| TLS handshake (checks the certificate)              | 15 s                                | fixed limit of the ESP8266 core 3.1.2                                                     |
| Sending the request                                 | 5 s                                 | `SOLARTANK_HTTP_STEP_TIMEOUT_MS`, but at least 5 s (fixed in the core)                    |
| Waiting for the answer (time without data)          | 5 s                                 | `SOLARTANK_HTTP_STEP_TIMEOUT_MS`                                                          |
| Reading the content of the answer                   | 5 s                                 | the same                                                                                  |
| Asking for the size of the TLS records              | 5 s to connect + 5 s for the answer | fixed limits of the function in the ESP8266 core 3.1.2                                    |
| Connecting to the Wi-Fi again                       | is not waited for                   | `SOLARTANK_WIFI_RETRY_INTERVAL_MS`                                                        |
| Start (Wi-Fi and NTP, before the first measurement) | 15 s + 5 s                          | fixed limits in the program                                                               |

With the usual values:

- One attempt to send takes at most **37 seconds** (2 + 5 + 15 + 5 + 5 + 5), and only if the server delays **every** step almost to its limit. A server that stops answering only holds up one step: 5 seconds if it does not accept the connection, and 15 seconds if it goes silent during the TLS handshake.
- Asking for the size of the TLS records takes at most **12 seconds**.
- So a measurement is **at most 17.3 seconds late** (37 seconds minus the 19.7 seconds that remain in the cycle), and with a measurement every 20 seconds none is missed. `SHOW` prints this number. With a shorter measuring interval, a very slow server can make the device skip measurements.
- While an operation runs, OTA, the local page, and the serial commands wait (at most 37 seconds, usually about 5 to 10 seconds).

**Why the handshake has a longer limit.** Up to version 2.2.0 this page said that every step was limited to 5 seconds. That was wrong for two steps: the ESP8266 core uses its own limit of 15 seconds for the TCP connection and for the handshake, and our setting did not reach it. The device in the test needed about 5 to 10 seconds for one complete operation (read from the times at which its requests arrived), so a real limit of 5 seconds would have been too short. Now the TCP connection is really limited to 5 seconds, and the 15 seconds for the handshake are part of the calculation.

The price: a server that needs **more than 5 seconds** for its answer after the handshake counts as failed, although v1 would still wait for up to 15 seconds. If the server has another address, the device then tries that one. The serial output prints `Jabat tangan TLS: ... ms` (TLS handshake) and `Operasi jaringan selesai dalam ... ms` (network operation finished in …) for each operation, so that both can be measured in a test on a table.

**Why the answer keeps the limit of 5 seconds.** On 22 December 2026 the answers of the test server were measured from a computer every minute for more than six hours. On the slower of its two addresses, half of the answers came within 1.7 seconds and 13% needed more than 5 seconds; the slowest needed 18 seconds. The simulation uses these numbers:

| Limit for each HTTP step | Messages per day with such slow answers | Longest time without a reading | Worst delay of a measurement | Measurements missed in one hour with a server that delays every step |
| ------------------------ | --------------------------------------: | -----------------------------: | ---------------------------: | -------------------------------------------------------------------: |
| 5 seconds (now)          |                                     677 |                    2.7 minutes |                 17.3 seconds |                                                                    0 |
| 8 seconds                |                                     718 |                    2.7 minutes |                 29.3 seconds |                                                                   34 |

A longer limit saves a few heartbeats when the server is slow, but it can cost measurements. A message that fails is repeated in a later cycle, so the longest time without a reading stays the same. With a measurement every 20 seconds, 5.6 seconds is the highest limit that never misses one.

**CPU frequency.** The usual 80 MHz is right; nobody has to choose anything. With a program that was compiled for 160 MHz, an operation of the device in the test still took more than 5 seconds, so most of the time is spent waiting for the network. The program never switches the frequency while it runs: the ESP8266 core calculates the length of an echo with the frequency that was chosen when compiling, so a switch at the wrong moment would make every distance wrong. Still to be measured on a device with 80 MHz: the handshake has to stay well below 15 seconds.

### Several addresses for one server

The name of a server can lead to several IP addresses. This is common for HTTPS tunnels. The library of the ESP8266 only gives one of them, and many routers always answer in the same order. On 22 December 2026 one of the two addresses of the test server accepted connections but did not answer for 94 minutes. The device kept calling exactly this address and was silent for all that time, although the other address worked.

Since version 2.3.0 the device asks the DNS server itself and stores **all** addresses of the answer (at most 4):

- It uses one address as long as it works.
- After 2 failed attempts in a row it moves to the next address. A server that answers with an error code is reachable, so this does not count as a failure of the address. A TLS record that is too large, or not enough memory, does not count either.
- After all addresses have failed, it asks the DNS server again. If the DNS server does not answer, the device keeps the addresses that it has.
- If its own question is not answered, it uses the way of the library, which gives one address.

**The check of the certificate stays exactly the same.** Only the IP address of the connection changes. The name of the server is still sent to the server (SNI) and compared with its certificate, and the certificate still has to lead to one of the root certificates. The device calls the same function of the library as before; a test makes sure that nobody removes the name by mistake.

| Case in the simulation of 24 hours                    | Messages per day, one address → all addresses | Longest time without a reading |
| ----------------------------------------------------- | --------------------------------------------: | -----------------------------: |
| One of two addresses goes silent for 94 minutes       |                                     673 → 720 |             96.7 → 2.7 minutes |
| One of two addresses cannot be reached for 94 minutes |                                     673 → 720 |             96.7 → 2.7 minutes |
| The first address is silent from the start            |                                       0 → 720 |    the whole day → 2.0 minutes |
| Both addresses go silent for 94 minutes               |                                     673 → 673 |            96.7 → 96.7 minutes |
| There is only one address, silent for 94 minutes      |                                     673 → 673 |            96.7 → 96.7 minutes |

A stable tank sends a heartbeat every 2 minutes, so 2 minutes without a reading is normal.

Serial messages about it:

| Message                                                           | Meaning                                                                             |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `Operasi jaringan selesai dalam ... ms`                           | How long one attempt to send or one question about the size of the TLS records took |
| `Jabat tangan TLS: ... ms`                                        | How long the TLS handshake took                                                     |
| `Alamat server: ..., ... (dipakai)`                               | All addresses of the server; the one in use is marked                               |
| `Alamat server ini gagal berturut-turut ...`                      | The address failed twice in a row; the next attempt uses another one                |
| `DNS tidak menjawab: alamat server yang tersimpan tetap dipakai.` | The DNS server does not answer; the device goes on with the addresses it has        |
| `Kirim ditunda: menunggu giliran percobaan ulang (...)`           | The server has just failed; the next attempt follows after some measurements        |
| `Kirim ditunda: pengukuran ini terlambat ...`                     | The operation before took long; the network is used again at the next measurement   |
| `Kirim dilewati: WiFi belum tersambung ...`                       | The Wi-Fi is lost; the device connects again by itself                              |
| `WiFi belum tersambung. Mulai sambung ulang tanpa menunggu.`      | The device starts to connect again (at most every 30 seconds)                       |
| `Bacaan dikirim pada pengukuran berikutnya.`                      | This cycle was used to ask for the size of the TLS records                          |
| `Pengukuran terlambat ... ms dari jadwal ...`                     | The measurement started more than 1 second after its time                           |

## Why there is no queue for messages yet

The first idea was: a BOOT, CHANGE, or FAST reading that could not be sent is stored in LittleFS and sent later, when the server is back. Before building it, the behavior of the server was checked with automatic tests on a local MySQL server (`src/features/monitoring/tests/integration/ingest-late-reading.integration.test.ts`, without changing the code of the server). The result on 20 December 2026:

| What late messages need to be safe                                | Result                                                                                                                 |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| The measuring time of the device (`ts`) is stored                 | Yes, if it differs by less than 24 hours from the time of the server                                                   |
| An old reading does not replace a newer snapshot                  | **No.** The newest snapshot follows the message that was **received** last, even if its reading is older               |
| The 5-minute summary stays right                                  | **No.** An old reading goes into the 5 minutes in which it was **received**, and is averaged with the present readings |
| The limit on the number of requests does not refuse a small burst | Yes, 10 messages in a row are accepted (the limit is 120 per minute for each device and address)                       |

So if a device sent late readings, the dashboard could show the content of a tank from long ago as the present one, and the history chart would be wrong, too. That is why the queue was **not** built. What still exists: a delayed BOOT or CHANGE message is kept in the memory and sent with the **newest** numbers, not with the old ones. The readings in between are not sent again, and all of it is lost if the power fails before it was sent.

A queue only makes sense after there is a device contract v2 ([ADR 0006](decisions/0006-versioned-device-contract.md)), for example: the 5-minute summary uses the measuring time if it comes from the device, the newest snapshot is compared by measuring time, late messages are marked, and they may not be older than 24 hours.

# Firmware v2: remote maintenance

**English** | [Bahasa Indonesia](id/firmware-v2-maintenance.md)

> **Compared with the code on the branch `dev` (program version 2.3.0) on 23 December 2026.** [Firmware v2](firmware-v2.md) is the main page. It has a table of [what is proven on a real device](firmware-v2.md#what-is-proven-on-a-real-device).

Since program version `2.1.0` of firmware v2, a device that was installed with a USB cable can be looked after from afar, one device for each command. A program update over the internet needs version **`2.2.0` or newer**, which stores the identity of the device (see [Identity of the device that stays after an update](#identity-of-the-device-that-stays-after-an-update)):

- **three settings**: the measuring interval, the heartbeat, and the change threshold (percent of the capacity);
- **a program update** over the internet, only with a program that is signed for this device.

The server address and the Wi-Fi **cannot** be changed from afar (see [If the server address or the Wi-Fi has to be changed from afar one day](#if-the-server-address-or-the-wi-fi-has-to-be-changed-from-afar-one-day)). The readings that go to `/api/ingest` do not change at all.

## Check-in

| Topic          | Value                                                                                                                                                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Address        | `POST /api/device-maintenance/check-in` on the same server as `/api/ingest`                                                                                                                                              |
| Keys           | `X-Device-Id` and `X-Api-Key`, the same as for readings                                                                                                                                                                  |
| Content        | text with `name=value`, one per line (the same format as the file with the settings)                                                                                                                                     |
| When           | in the first free network slot after the BOOT message, then every 60 minutes (`SOLARTANK_CHECKIN_INTERVAL_MS`; the server can send another distance from 15 minutes to 24 hours, but at present it is always 60 minutes) |
| At once        | in the next free slot if there is a result to report (settings applied or refused, a failed update)                                                                                                                      |
| Failed         | tries again after 5, 10, 20, 40 minutes, and then at most 60 minutes                                                                                                                                                     |
| Number per day | 24 check-ins + 720 readings = 744, compared with 4,320 messages of v1 (82.8% fewer; without check-ins 83.3%)                                                                                                             |

The device reports what it is running **now**:

```text
release=2.3.0
profile=nodemcu-hcsr04-rectangular-v1
remote_ota=1
sample_sec=20
heartbeat_sec=120
change_percent=3.0
change_liter=0.00
config_id=cfg_...           (the last remote settings that were applied)
update_installed=upd_...    (or update_failed=upd_... and update_reason=...)
```

The server answers `ftm_check_in=1`, `check_in_sec`, and then, if there are any: new settings (`config_id`, `sample_sec`, `heartbeat_sec`, `change_percent`) and the offer of an update (`update_id`, `update_release`, `update_size`, `update_sha256`, `update_profile`, `update_device`, `update_chunk`, `update_layout`). An answer that is broken or not complete is refused as a whole: the device never uses half of the settings or half of an update.

The answer of the server is read into a buffer with a limited size (1 KB for a check-in, exactly one piece for a download) and in a limited time (one HTTP step), through a reader of HTTPClient that also understands _chunked_ answers. The Next.js server does not always send Content-Length, so the device does not depend on it, and an answer is still never read without a limit.

Readings always go first. A check-in or a piece of a download only uses a measuring cycle that does **not** send a reading, with the same conditions as a reading:

- the Wi-Fi is connected;
- the clock and the root certificates are ready;
- the size of the TLS records is known;
- the operation fits before the next measurement.

So one cycle still uses the network at most once, and the device keeps measuring every 20 seconds.

**A check-in always gets its turn.** The heartbeat is at least 2 × the measuring interval (on the server, the dashboard, the serial commands, and the device), so there is always a cycle without a reading. As an additional protection, a check-in that is **10 minutes** late may take a cycle whose only reason is a heartbeat or the fast mode. That message moves by one cycle (20 seconds). BOOT and CHANGE never have to wait for it. The result: a check-in happens at the latest about 70 minutes after the one before, for all settings:

- heartbeat = measuring interval (older settings that are stored);
- a measuring interval of 5 seconds;
- a tank whose content changes all the time.

A simulation of 24 hours in `pnpm firmware:test` proves this. With the older rules, a device with such settings never checked in again.

## Remote settings

| Setting            | Limits (the same on the server and on the device)                |
| ------------------ | ---------------------------------------------------------------- |
| Measuring interval | 5–300 seconds                                                    |
| Heartbeat          | 30–600 seconds, at least 2 × the measuring interval              |
| Change threshold   | 1.0–20.0% of the capacity; at least the volume of 1.5 cm of fuel |

1. An admin saves the settings. Their state is **pending**, and older pending settings are replaced.
2. The device receives them at a check-in and checks the limits.
3. If they pass, they are stored in LittleFS (`/ftm-settings.txt`, with the `config_id`). New settings are **only used after they were stored successfully**. A fixed threshold in liters from the serial command `CHANGE` goes back to 0 (automatic).
4. At the next check-in (at once), the device reports the settings that are running.
5. The server marks them as **applied** only if the ID and all three reported values are exactly the same. At that moment the interval for the online/offline status on the server also changes to the new heartbeat. So a short heartbeat makes a device appear late or offline sooner, but never before 2 minutes (**Terlambat**, late) and 5 minutes (**Offline**) without a message.

The device refuses settings outside the limits, or settings that it cannot store. It keeps the old ones and reports the refusal (`config_rejected`, reason `invalid` or `storage`).

## Program update over the internet

A program is built and signed **on the computer of a developer** ([Making the keys and signing a program](firmware-v2-signing.md#making-the-keys-and-signing-a-program)). The server only stores and serves programs, and only holds the **public** key.

A program that is sent over the internet must be an **update image**: compiled WITHOUT an identity (name and password of the Wi-Fi, device ID, device key, server address), because the device uses the identity that it has stored. The tank and the site still come from the package of this device, so **every update image is made for one device**. Use the folder of the package that is installed now: an older package can still hold an old [sensor distance](firmware-v2-packages.md#rules-for-the-sensor-distance). How to make it (on the computer of a developer):

```sh
node scripts/firmware-update-image.mjs <folder solar_tank_firmware from the package of this device> \
  --versi 2.3.1 --keluaran <folder outside the repository> --kunci-privat <private.key>
```

The script:

1. copies the folder of the sketch to a temporary folder;
2. empties the identity in `device_config.h` and switches on `SOLARTANK_UPDATE_IMAGE 1` (the code of the device is only used as the target stamp);
3. compiles it;
4. checks that the stamp of the kind `update` for this device is there, that the program has the usual flash layout, and that the real key and Wi-Fi are **not** in the program;
5. signs it, and then prints the size and the SHA-256 value that the admin has to enter.

The firmware refuses to be compiled as an update image if an identity is filled in (`pnpm firmware:compile` proves both: without an identity it passes, with an identity it is refused).

The version of an update image must be:

- **at least `2.2.0`** (the script and the server refuse a lower one);
- higher than the version that is running.

The real `device_config.h`, which holds the key, is never copied to the temporary folder of the script.

Inside the program there is a target stamp `FTM-TARGET|<device code>|<hardware profile code>|<version>|<kind>|`. The kind is `update` for an update image, and `usb` for a normal program that is installed with a cable.

The server refuses a program that:

- has a stamp that is not for the registered device, profile, and version;
- has a stamp that is not of the kind `update`;
- contains something with the shape of a device key (`stk_` + 43 characters);
- has no mark with the flash layout, or a mark with another layout than the usual one;
- is meant for a device that still reports a version below `2.2.0`.

The rule about the version is also checked when the update is **offered** and when a piece is downloaded. A device that was set back to an old `2.1.0` package after the target was made will not receive that image.

What the server **cannot** check: the name and the password of a Wi-Fi inside the program, because they can have any form. The compiler rules of the firmware and the script above take care of that. The device also only installs a stamp of the kind `update` for itself.

## Identity of the device that stays after an update

Since `2.2.0`, the device stores its operational identity in LittleFS (`/ftm-identity.txt`):

- the name and the password of the Wi-Fi;
- the device ID;
- the device key;
- the server address.

When it starts, the device chooses its identity by these rules:

| Program that starts                                                                                | What is used                                                                                                                                |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Update image (without an identity)                                                                 | the stored identity, which is not written again                                                                                             |
| The same program as at the last USB installation                                                   | the stored identity (changes over the serial cable with `SAVE` stay)                                                                        |
| A new program with a USB cable (a new package, or a package to change the firmware with a new key) | filled-in values of the program replace the stored ones; an **empty value never replaces anything**; the result is stored                   |
| The identity file is missing or broken                                                             | the values of the program; stored if they are complete                                                                                      |
| There is no complete identity                                                                      | the device cannot send; the serial output says "TIDAK LENGKAP: pasang ulang lewat kabel USB" (not complete: install again with a USB cable) |

- **Complete** means that the name of the Wi-Fi, the device ID, the device key, and the server address are filled in. The password may be empty for an open Wi-Fi.
- An identity is only stored if it can certainly be read again:
  - the name and the password of the Wi-Fi may contain spaces, `=`, and non-ASCII letters, but no control characters;
  - the device ID may only contain letters, digits, dots, underscores, or hyphens;
  - the key has no spaces.

  The serial commands refuse a value that breaks these rules, and it is never stored.

- **The server address always comes from the identity.** A USB installation with a new address replaces it, even if an old file with settings still holds an `api_url`. `API` and then `SAVE` over the serial cable also store it in the identity.
- The serial commands `WIFI`, `PASS`, `DEVICE`, and `KEY`, followed by `SAVE`, store the identity permanently.
- `SHOW` shows where the identity comes from. The password and the key are always masked, for example `st****aa`.
- `RESET-CONFIG` deletes the stored settings, but the identity stays.

A device that still has `2.1.0` has not stored an identity yet. First install `2.2.0` or newer with a USB cable (the server refuses a remote update for such a device).

## Files that survive a power failure

The settings (`/ftm-settings.txt`), the identity (`/ftm-identity.txt`), and the note about an update (`/ftm-update.txt`) are first written to a `.tmp` file. Its size is checked, and then the file is renamed. `LittleFS.rename()` in the core 3.1.2 uses `lfs_rename`, which happens completely or not at all, so after a power failure the file holds the old version or the new one, and never half of it. A `.tmp` file that is left over is deleted at the start.

The content of a file stands between `v=2` and `crc=` (CRC32, a checksum). When reading it:

| Content of the file                                     | Result                                                                                                              |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| complete                                                | used                                                                                                                |
| empty                                                   | ignored                                                                                                             |
| cut off, or the checksum is wrong                       | refused as a whole: the compiled values are used, and the serial output says "rusak" (broken)                       |
| the checksum matches, but a value is outside its limits | refused as a whole: the compiled values are used                                                                    |
| old format of `2.1.0` (without `v=2`)                   | still read, and its limits are checked; a heartbeat below 2 × the measuring interval is raised to 2 × that interval |

## Conditions and course of a download

The device only starts a download if **all** these conditions are met (otherwise the update is refused, and this is reported):

| Condition                                                                                                                        | If it is not met                       |
| -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| The device was compiled with `public.key` and `SOLARTANK_REMOTE_OTA_ENABLED 1`                                                   | refused (`signature`)                  |
| `update_device` = the ID of this device                                                                                          | refused (`target`)                     |
| `update_profile` = the hardware profile of this device                                                                           | refused (`board`)                      |
| `update_layout` = the flash layout of the running program (if the server sends it)                                               | refused (`layout`)                     |
| The identity (Wi-Fi, ID, key, server address) was read again from the storage, and it is complete and the same as the one in use | refused (`identity`)                   |
| There is enough free flash memory                                                                                                | refused (`flash`)                      |
| There is enough free memory for TLS + a piece of 4 KB + the Updater buffer of 4 KB + the reserve                                 | refused (`heap`)                       |
| The last reading was sent successfully                                                                                           | postponed, without using up an attempt |

The course of a download:

- It loads **one piece of 4 KB in each free cycle**. A program of 529 KB needs 130 pieces, about one hour in the simulation. On a real device, one update on 22 December 2026 took more than three hours, because the connection was silent for long periods.
- Each piece is first received completely into the memory. Only then its SHA-256 is calculated, the stamp is searched for, and it is written to the flash memory. A piece that was cut off is never half written.
- The memory for a piece is only reserved while that piece is loaded. **A reading always goes first:** if a reading does not fit into the memory during a download, the download is cancelled (`heap`), and the reading is sent.
- A failed piece is tried again in the next cycle. After 5 failures in a row, the download is cancelled safely (`download`).
- As long as the network does not meet the conditions (for example because the server is down), the device does not ask for pieces. It goes on when the network is back.

The new program is only installed if these four checks pass:

1. The SHA-256 value of the whole program is the same as `update_sha256`.
2. The target stamp for **this device** and this version, and the mark with the **same flash layout**, were found in the program.
3. The identity of the device can still be read from the storage, and it is the one in use.
4. `Update.end()` in the ESP8266 core compares the signature with the `public.key` that was compiled in.

Checks 1 to 3 are done **before the last piece is written** to the flash memory. The reason is in `Updater.cpp` of the core 3.1.2:

- An Updater that has not received all bytes is always thrown away by `Update.end(false)`.
- An Updater that is complete is installed if its signature is valid, even if the program is not for this device.

So a program that fails one of these checks is thrown away while its last bytes have not been written yet.

If everything passes, the device restarts with the new program. The server only counts the update as **successful** when a check-in of the new program reports the target version.

A result that has not been reported yet is stored in `/ftm-update.txt`, so it is still there after a restart. A download that was cut off by a power failure is reported as `restart`.

**The server** limits an update to 3 attempts, with a pause of 1 hour × the number of attempts. So no update is ever repeated without an end.

## Memory for updates

An update needs more free memory than a reading, because a piece of the program and the buffer of the installer have to fit at the same time as the TLS connection. If the server does not support small TLS records (common behind an HTTPS tunnel), the calculation is:

| What has to fit at the same time    | Usual settings now | Usual settings of 2.2.0 |
| ----------------------------------- | -----------------: | ----------------------: |
| One TLS connection with its reserve |           17,634 B |                27,874 B |
| One piece of the program            |            4,096 B |                 8,192 B |
| Buffer of the installer (Updater)   |            4,096 B |                 4,096 B |
| **Sum**                             |       **25,826 B** |            **40,162 B** |

By calculation, the program leaves at most about 34,500 B before the Wi-Fi starts, so an update fits with the usual settings. This number is calculated from the size of the program and has not been measured on a device. On 22 December 2026 one update with the same sizes worked on one device.

The check before a download uses exactly the buffer that the connection will use. If the memory is not enough, the device refuses the update before the download starts (`heap`), and the serial output shows how much memory is free and how much is needed.

**Devices that were installed with 2.2.0.** Their usual settings need 40,162 B, so an update over the internet does not fit when the server does not support small TLS records. The server now offers them pieces of 4 KB, but that alone is not enough (36,066 B). Only a device that was installed with these two lines in its `device_config.h` can be updated over the internet:

```cpp
#define SOLARTANK_TLS_FULL_RECEIVE_BUFFER 6144
#define SOLARTANK_UPDATE_CHUNK_BYTES 4096
```

Every other device with 2.2.0 needs the new program once with a USB cable. A new package does not need these lines anymore, because they are now the usual settings.

## Check this before you send an update

An update image carries no Wi-Fi and no key. Two mistakes would make a device forget both, and then only a USB cable helps. The device now checks both itself, before it downloads anything and once more before it installs the program:

1. **Its identity is really stored.** The device reads `/ftm-identity.txt` again and compares it with what it is using. If the file is missing or broken, or if the Wi-Fi was changed over the serial cable without `SAVE`, it refuses the update (`identity`).
2. **The Flash Size is the same.** This choice in the Arduino IDE decides where the storage of the device begins. A program that was made with another Flash Size looks for the storage in another place and formats it. Every program now carries a mark with the two addresses of its storage, written by the linker. The script that makes an update image, the server, and the device compare this mark. If it is different, the update is refused (`layout`).

An admin sees the reason in plain words on the page of the device. In both cases the repair is the same: install the program once with a USB cable, with the package from the dashboard and **Tools → Flash Size → 4MB (FS:2MB OTA:~1019KB)**, which is the usual choice. A device that was compiled with another Flash Size already says so in the Serial Monitor when it starts, so the technician can repair it before leaving.

**Devices that still run 2.2.0 do not check these two things.** Before you send them an update:

- the Serial Monitor must not have shown `PERINGATAN: identitas gagal disimpan ...` (warning: the identity could not be stored) when the device was installed;
- send one remote setting and wait until its state is **Terpasang (dilaporkan alat)** (applied, reported by the device). That proves that the storage on the device works;
- the program on the device must have been compiled with the usual Flash Size.

During a download the device does not check in. New settings that are saved at that time are only taken after the download has finished or was cancelled.

## For admins: the page with the device requests

Open the menu **Tinjau Pengajuan** (review of requests), and then a device with the status **Perangkat aktif** (active device). The card **Perawatan jarak jauh** (remote care) shows:

| Line                                                                    | Meaning                                                                                                                                                                     |
| ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Versi program** (program version), **Terakhir melapor** (last report) | From the report of the last check-in ("Belum pernah melapor", never reported, for older firmware)                                                                           |
| **Setelan yang dipakai alat** (settings that the device uses)           | What the device is **using now**, according to the device itself                                                                                                            |
| **Kiriman yang diharapkan** (expected messages)                         | The basis of the status online/late/offline on the server; it only changes when new settings are proven to be applied                                                       |
| **Setelan yang diminta** (settings asked for)                           | Waiting for the device / Applied (reported by the device) / Refused by the device (with the reason) / Replaced by newer settings                                            |
| **Pembaruan program** (program update)                                  | Old version, target version, attempts, and: waiting for the device / the device is downloading / successful (reported by the device) / failed (with the reason) / cancelled |

To change the settings: enter the three numbers and click **Simpan setelan** (save the settings). The device takes them at its next check-in: usually within about 1 hour, or later if the network or the server has problems.

To send a program update:

1. A developer makes an **update image** for this device with `scripts/firmware-update-image.mjs` (see [Program update over the internet](#program-update-over-the-internet)) and gives the admin the `.bin.signed` file. The script also prints the version and the SHA-256 value, so that the admin can compare them.
2. The admin chooses the file with **Pilih berkas** (choose a file). The page reads the version, the device, and the SHA-256 value from the file itself and shows them. A file for another device, or a program for the USB cable, is refused at once. Then the admin clicks **Kirim pembaruan** (send the update).
3. The server refuses a program whose signature does not match its public key, whose stamp is for another device/hardware/version, whose SHA-256 is different, which is not an ESP8266 program, which is larger than the limit, or whose version is the same as the running one.
4. An older target that is not finished is cancelled automatically. **Hentikan pembaruan ini** (stop this update) only stops the offer on the server. A program that is already installed on the device does **not** go back to the version before; to go back, send an update image of the old version with a new version number, or install it again with a USB cable.

The upload uses an admin address of its own, `/api/device-maintenance/images`, with its own size limit (1 MiB + 64 KB). All other addresses of the website stay limited to 64 KB, and the maintenance addresses for devices are not available through the website (devices talk to the backend directly).

## For the people who run the server

1. Apply the migration `011_add_device_remote_maintenance_mysql.sql` (`pnpm db:migrate:remote-maintenance`) after 010, with a backup before it.
2. For program updates over the internet: make a pair of keys on the computer of a developer (`node scripts/firmware-sign.mjs buat-kunci <folder-outside-the-repository>`), fill `FTM_FIRMWARE_SIGNING_PUBLIC_KEY` with the content of `public.key` (it may be one line with `\n`), and `FTM_FIRMWARE_IMAGE_DIR` with a folder outside the repository. `FTM_FIRMWARE_IMAGE_MAX_BYTES` is 1 MiB if you leave it out. The **private** key is never put on the server.
3. **The public key for PRODUCTION must be on the server BEFORE a package for an installation in the field is made.** Only a package that is made after the public key was filled in carries `public.key`. A device that was installed with a package without `public.key` cannot receive program updates over the internet, until a technician comes again and installs it with a USB cable. Remote settings still work if its firmware is 2.1.0 or newer. Do not simply replace the pair of keys after devices were installed: a device only accepts programs that are signed with the private key that belongs to its `public.key` ([a planned change of the key](firmware-v2-signing.md#the-holder-of-the-key)).

## Switches for compiling

| Switch                           | Usual value | Meaning                                                                                                                                            |
| -------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SOLARTANK_FIRMWARE_RELEASE`     | `"2.3.0"`   | program version that is reported and stamped                                                                                                       |
| `SOLARTANK_UPDATE_IMAGE`         | 0           | 1 = update image: the identity MUST be empty (the compiler refuses a filled-in one)                                                                |
| `SOLARTANK_UPDATE_TARGET_DEVICE` | `""`        | code of the device for the target stamp of an update image (filled in by the script)                                                               |
| `SOLARTANK_CHECKIN_INTERVAL_MS`  | 3600000     | distance between routine check-ins                                                                                                                 |
| `SOLARTANK_REMOTE_OTA_ENABLED`   | 1           | 0 = refuse all updates over the internet                                                                                                           |
| `SOLARTANK_LOCAL_OTA_ENABLED`    | 1           | 0 = no local OTA (ArduinoOTA), even with `public.key`; packages from the dashboard use 0                                                           |
| `SOLARTANK_UPDATE_CHUNK_BYTES`   | 4096        | size of a piece of a download (1024–16384); together with 1 KB for the header of the answer it has to fit into `SOLARTANK_TLS_FULL_RECEIVE_BUFFER` |

Remote maintenance needs a `SOLARTANK_HTTP_STEP_TIMEOUT_MS` of at least 2500 (usually 5000): the compiler refuses a smaller value, so that the last piece still has time to be read and checked.

## Space in the flash memory

The usual layout of the flash memory for nodemcuv2 is **4M2M**: 2 MiB for the program and 2 MiB for LittleFS.

- The program with `public.key` has 534,144 B, or 534,404 B after signing.
- The free space for a new program (the formula of `ESP.getFreeSketchSpace()` in the core 3.1.2) is about 1,560,576 B.
- So a program of this size **fits** (`pnpm firmware:compile` prints this).
- The free memory during a download is explained in [Memory for updates](#memory-for-updates).

## Recovery with a USB cable

The standard OTA of the ESP8266 cannot go back to the old program by itself. If a new program starts but never checks in, the state of the update on the server stays **in progress** and never becomes successful. The cause can be a broken program or a wrong key. The recovery:

1. An admin cancels the update on the admin page (so that it is not offered again).
2. An admin prepares a new **package to change the firmware** for this device. Its new key becomes valid after the first message (rules in [Changing the firmware of an active device](firmware-v2-packages.md#changing-the-firmware-of-an-active-device)). That way the package works even if the broken program carries another key. A technician goes there with a laptop that has this package.
3. Upload it with a USB cable, as at the first installation.

   A normal upload of a sketch does **not** delete LittleFS: the stored settings, the `config_id`, and the note about an update are still there. The identity from the new package replaces the stored one (rules in [Identity of the device that stays after an update](#identity-of-the-device-that-stays-after-an-update)). Type `RESET-CONFIG` in the Serial Monitor if you want the settings to go back to the compiled values.

4. Make sure that `Kirim OK` (sending worked) and `Check-in OK` appear in the Serial Monitor.

The device is careful on purpose:

- it does not start a download if there is not enough memory or flash memory, or if the last message failed;
- it does not install a program unless the SHA-256 value, the target stamp, and the signature match;
- it cancels a download after 5 failed pieces.

## If the server address or the Wi-Fi has to be changed from afar one day

This does not exist, and it was left out on purpose. A wrong address or Wi-Fi cuts the device off from the server, and then only a USB cable can repair it. Such a feature needs this design for the way back:

1. New settings are stored as a **candidate**. The old settings stay stored separately.
2. The device tries the candidate: it connects to the new Wi-Fi, sets its clock, and then has to check in successfully at the new address within a time limit (for example 10 minutes).
3. If that fails, the device goes back to the old settings **by itself** and reports the refusal through the old address.
4. The candidate only becomes permanent after a successful check-in at the new address. The server marks it as applied after that report.
5. A new server address may only come from a list of known origins (for example signed like a program), so that a check-in cannot be led to a fake server.

## Proof

All rules on this page are proven by:

- tests on a computer (`pnpm firmware:test`);
- a simulation of 24 hours (check-ins, settings, and downloads that do not miss a measurement);
- tests of the server with a local database.

On 22 December 2026 one real device used all the steps with a test server: check-in, new settings, download, signature, installation, and a restart with its stored identity. Not proven on a device yet:

- how long it takes to write one piece to the flash memory;
- the free memory during a download;
- what happens when the power fails in the middle of a download or while a file is written;
- an update over a weak connection.

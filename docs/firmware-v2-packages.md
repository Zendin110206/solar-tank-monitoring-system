# Firmware v2: packages and changing the firmware

**English** | [Bahasa Indonesia](id/firmware-v2-packages.md)

> **Compared with the code on the branch `dev` (program version 2.3.0) on 24 December 2026.** [Firmware v2](firmware-v2.md) is the main page. First read there the [conditions before a device gets v2](firmware-v2.md#conditions-before-a-device-gets-v2).

A firmware package is a ZIP file with the program for one device. This page explains how to get a v2 package for a new device, and how to move a device that is already active to another firmware.

## The v2 package from the dashboard

Since 21 December 2026 firmware v2 is in the catalog of firmware templates (migration `010_add_firmware_v2_catalog_mysql.sql`). A package always holds the newest firmware that fits the device, so nobody has to choose a version. That is v2 now:

1. An admin opens the request in the menu **Tinjau Pengajuan** (review of requests) and clicks **Setujui** (approve).
2. The server makes the ZIP package, sends its download link to the person who asked, and registers the device (not active yet) with the interval that belongs to the firmware: **20 seconds for v1, 120 seconds for v2**.
3. The device becomes active as usual, with its first message that uses the key from this package.

The request form for normal users **does not change**. The server still accepts an older version of the same firmware family, but no page offers it.

Content of the v2 package (all inside the folder `solar_tank_firmware/`, so that the Arduino IDE can open and compile it right away):

| File                                          | Where it comes from                                                                                                                                                                            |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `solar_tank_firmware.ino` and the `.ino` tabs | Unchanged copy from the v2 template                                                                                                                                                            |
| All `.h` files of the v2 template             | Unchanged copy (without the folder `contoh-konfigurasi`)                                                                                                                                       |
| `device_config.h`                             | Made by the server: the same content as in a v1 package (address, ID, device key, tank), plus the v2 part                                                                                      |
| `hardware_profile.h`                          | Made by the server, the same as in a v1 package                                                                                                                                                |
| `public.key`                                  | Only if the server has a public key for signatures (`FTM_FIRMWARE_SIGNING_PUBLIC_KEY`)                                                                                                         |
| `README_LANGKAH_UPLOAD.md`                    | Short notes for the installation, for Indonesian readers: the program version, the sensor distance, the choices in the menu **Tools** of the Arduino IDE, and what the serial output must show |
| `manifest.json`                               | Summary of the package with the program version (`programRelease`), without the device key and without the OTA password                                                                        |

With `public.key` there are 22 files. The email with the download link names the firmware, the number of files, and the folder of this package.

The v2 part in `device_config.h`:

- `SOLARTANK_WIFI_SSID` and `SOLARTANK_WIFI_PASSWORD` are **empty**. The technician fills them in on their own computer before the upload; the server never stores the name or the password of the Wi-Fi at a site.
- `SOLARTANK_LOCAL_OTA_ENABLED 0`: **local** OTA (over the Wi-Fi of the site) is always off in a package from the dashboard, so there is no port for updates in the network of an STO.
- `SOLARTANK_OTA_PASSWORD` holds a **random password of 24 characters, only for this package** (the configuration requires one; local OTA stays off). This password is only in `device_config.h` (which is secret anyway, because it holds the device key), and not in the manifest, the audit notes, or a log.
- If the server has a public key for signatures, the package carries `public.key` (only the **public** key), and the device can receive signed program updates over the internet ([remote maintenance](firmware-v2-maintenance.md)). Without that key, a program update still needs a USB cable; remote settings work anyway. `manifest.json` records this as `remoteUpdateEnabled`.
- The server never makes, stores, or sends the **private** key for signatures.

A v1 package stays the same byte for byte (snapshot test of the v1 package).

## Changing the firmware of an active device

Since 21 December 2026 an admin can move a device that is **already active** to another firmware (for example from v1 to v2) without registering it again. The ID of the device, the STO, the tank, and all readings stay the same; nothing is deleted or made again.

1. An admin opens a request with the status **Perangkat aktif** (active device) in the menu **Tinjau Pengajuan**. The card **Firmware alat** (firmware of the device) shows which firmware is proven to be installed now.
2. The admin checks the sensor distance in this card ([rules](#rules-for-the-sensor-distance)) and clicks **Siapkan paket firmware v2** (prepare the package). The server makes a new package (with a new device key) and sends its download link to the person who asked. The same card then shows the package with the button **Unduh paket** (download the package). The status of the request stays **Perangkat aktif**.
3. The technician downloads the package, fills in the Wi-Fi, and uploads it with a USB cable.
4. The first message of the new firmware completes the change (rules below).

Only an admin can prepare this package; a normal user is refused in the same way as for other admin actions.

A package that is already installed is not offered again. For a device that was replaced, that has to be programmed again, or whose sensor distance changed, prepare a new package. **Buat ulang paket** (make the package again) in the small menu of the card replaces a package that is still waiting.

A package can only be opened with the `DEVICE_PACKAGE_ENCRYPTION_KEY` it was made with. After a move to a server with another key, FTM refuses packages from the old server and says what to do. The devices that are installed are not affected.

### Rules for the device key

| When                                                                 | Old key (old firmware) | New key (package to change the firmware) |
| -------------------------------------------------------------------- | ---------------------- | ---------------------------------------- |
| The new package was just prepared, or was not downloaded yet         | Accepted               | Refused                                  |
| The package was downloaded, but the device has not sent anything yet | Accepted               | Accepted, and becomes the first message  |
| After the first message with the new key was stored                  | **Refused**            | Accepted                                 |

- The key changes after the first message with the new key was stored, in one database transaction. A message that is refused or cannot be stored changes nothing. Two messages that arrive at the same time are both accepted, and the change is recorded only once (`firmware_change_activated` in the events of the device).
- If the upload fails, or the device never connects with the new firmware, the old firmware can still send with the old key. Nobody is locked out.
- An admin can prepare another package at any time. An earlier package that was not installed is withdrawn automatically, so only the newest new key can become valid. **Cabut akses** (withdraw the access) still exists as before.

### Rules for the interval

The interval of a device (the basis of the status online / late / offline) follows the firmware that is **really installed**:

- downloading a package does **not** change anything;
- the interval changes with the first successful message that uses the new key, in the same transaction as the key: **120 seconds for v2**, 20 seconds for v1;
- a new device that is approved with v2 is stored with 120 seconds from the start (it only becomes active with its first message).

The installed firmware on the admin page comes from the newest package that has become active (in the order in which the server made the packages).

### Rules for the sensor distance

The sensor distance is the distance from the sensor to the line of a full tank ([the sensor reference](domain-model.md#the-sensor-reference)). The device takes it off by itself, with the number in its own program. So a wrong number can only be corrected together with a new program:

1. Somebody measures the distance at the site, from the sensor down to the surface of the fuel when the tank is full.
2. An admin enters it in the card **Firmware alat**, in the field **Jarak sensor ke garis penuh**, and prepares the package. The field starts with the number that FTM uses now. If that number cannot be right, the field starts empty.
3. A technician installs the package. The new number starts with the first message of the new program.

FTM refuses a value that cannot be right, with the same messages as in the request form: an empty value, less than 2 cm, or a value that is not smaller than the height (or diameter) of the tank. From half the height on, it accepts the value but asks the admin to check it.

| When                                                                       | Number in the program of the device | Number in FTM |
| -------------------------------------------------------------------------- | ----------------------------------- | ------------- |
| The new package was prepared or downloaded, and the old program still runs | Old                                 | Old           |
| A first message of the new program was refused or could not be stored      | New                                 | Old           |
| After the first message of the new program was stored                      | New                                 | **New**       |

- FTM takes over the new number in the same transaction as the key and the interval, for the tank and for the device request. Either all of them change, or none.
- The first message of the new program is already compared with its own number. So it is not marked as a difference, although the old number is still stored at that moment.
- Readings that are already stored stay as they are. Nothing is calculated again.
- **Buat ulang paket** starts with the number of the package that is waiting, so a correction does not get lost.
- The page **Audit Keamanan** (security audit) has two entries under **Setelan tangki** (tank settings): who prepared the new number, and when FTM started to use it. Both name the old and the new number.
- `README_LANGKAH_UPLOAD.md` in the package names the number, so that the technician can compare it with the site before the upload.
- While a package waits, its number is kept in the event of this package (`firmware_change_package_created`), so the database needed no new column. A package that was made by an earlier version of FTM has no number there, and leaves the number in FTM as it is.

### Not proven on a real device yet

All rules above are proven by automatic tests and by trying them on a computer with a local database. Not proven yet: a package to change the firmware from the dashboard is installed on a real ESP8266, and its first message over TLS to a real server address changes the key, the interval, and the sensor distance as described above.

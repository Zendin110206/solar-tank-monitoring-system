# Connect a device

**English** | [Bahasa Indonesia](id/connect-a-device.md)

This page explains how to connect a real device to FTM: an ESP8266 with an ultrasonic sensor that measures the fuel in a tank. It was checked against the code on 22 December 2026. To try FTM without any hardware, use the [simulator](../README.md#try-it-without-a-device).

## Safety first

- Work near fuel only with permission, and together with someone who knows the safety rules.
- Never drill into a tank or open one yourself.
- Never place open electronics near fuel.
- Test with a container of water first, in a safe place.

FTM helps people to read the level. It does not prove that a sensor is safe to install. Read [limits and safety](safety-and-limitations.md) before you go near a real tank.

## What you need

| Part                              | Details                                                                                                                                            |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| NodeMCU 1.0 (ESP-12E)             | A small computer with the ESP8266 chip and Wi-Fi.                                                                                                  |
| HC-SR04 ultrasonic sensor         | Trigger goes to pin D5, echo to pin D6. The usual version works with 5 volts, but the pins of the ESP8266 with 3.3 volts, so protect the echo pin. |
| USB cable and a computer          | To upload the program.                                                                                                                             |
| Arduino IDE with ESP8266 support  | The program uses only libraries that come with this support. It was compiled with version 3.1.2 of the ESP8266 package.                            |
| Wi-Fi at the tank                 | The ESP8266 works with 2.4 GHz networks.                                                                                                           |
| An FTM backend with HTTPS address | The device must be able to reach it. See the next part.                                                                                            |

This repository has no wiring diagram yet.

## Give your backend an address that the device can reach

A backend that you started with `pnpm dev:backend` listens only to your own computer, so no device can reach it. The guide [web application on Vercel, backend on your own PC](deploy-pc-vercel.md) shows one way to get an address that starts with `https://`.

Put that address in the backend setting `DEVICE_INGEST_BASE_URL`, for example `https://api.example.test`, **before** you create a package. FTM writes it into the program of the device. Without this setting, the program gets the address of the website (`APP_BASE_URL`), and the website does not accept readings.

## Create the program for your device

1. Sign in and open **Pengajuan Perangkat** (device request).
2. Fill in the site, the shape and size of the tank, and the generator. The lists **Regional** and **Wilayah** (two levels of regions) hold the codes of the organization that runs the pilot; for a test you can choose any. The next part explains the field **Jarak sensor ke garis penuh (cm)**. Click **Ajukan perangkat** (send the request).
3. As an admin, open **Tinjau Pengajuan** (review requests) and click the name of the STO. Four steps at the top show how far the request is.
4. Click **Setujui** (approve). The package gets the newest firmware, which is the program for the device.
5. The server creates the site, the tank, and the device, which is not active yet. It also creates a secret key for the device and a ZIP file with the program, the firmware package.
6. The person who asked for the device gets an email with a link to the ZIP file. Unless you change the settings, the link works for 7 days and for 3 downloads. An admin can also click **Unduh paket** (download the package) on the same page at any time; that does not use up the link.

The file `device_config.h` in the package contains the secret key of the device. Do not share the package, and never put it in Git.

## The number you must measure yourself

The form asks for **Jarak sensor ke garis penuh (cm)** (distance from the sensor to the full line; also called the sensor reference). Enter the distance from the sensor down to the **highest fuel level**, the level at which the tank is full. A small drawing in the form shows which distance is meant.

Do not enter the height of the tank. If this number is too big, the tank looks fuller than it is. This is what happens with a tank of 60 cm, when the sensor sits 5 cm above the highest level:

| Real level | Shown when you enter `5` (correct) | Shown when you enter `60` (wrong) |
| ---------- | ---------------------------------- | --------------------------------- |
| Full       | 100%                               | **Bacaan tidak wajar**            |
| Half full  | 50%                                | **Bacaan tidak wajar**            |
| Empty      | 0%                                 | 92%                               |

**Bacaan tidak wajar** (unusual reading) means that the sensor sees something much closer than the line of a full tank. FTM then shows no level and asks for a check on site ([the rule](domain-model.md#unusual-readings)).

The form refuses an empty value, `0`, and a value that is not smaller than the height of the tank. If the value is half the height or more, it is accepted, but the admin is asked to check it. Leave a few centimeters between the sensor and the highest level: the program ignores everything closer than 2 cm.

If the number turns out to be wrong later, you do not have to register the device again. Measure again, and let an admin enter the new number while preparing [a new firmware package](firmware-v2-packages.md#rules-for-the-sensor-distance).

## Upload the program

1. Unpack the ZIP file.
2. Open `solar_tank_firmware.ino` in the Arduino IDE.
3. Fill in `SOLARTANK_WIFI_SSID` (the name of the Wi-Fi network) and `SOLARTANK_WIFI_PASSWORD`. In firmware v1 they are at the top of `solar_tank_firmware.ino`, in firmware v2 in `device_config.h`.
4. Choose **NodeMCU 1.0 (ESP-12E Module)** and the right USB port, then click **Upload**.
5. Open the Serial Monitor at 115200 baud. The device shows its measurements and the answer of the server.

The file `README_LANGKAH_UPLOAD.md` in the package repeats these steps for Indonesian readers.

## Check that it works

The first reading with the right key switches the device on in FTM. From then on it appears in the dashboard. Compare the level with a real measurement at the tank, at more than one level if you can.

These are the answers you may see from the server:

| Answer | Meaning                                                                                         |
| ------ | ----------------------------------------------------------------------------------------------- |
| `201`  | The reading was saved.                                                                          |
| `401`  | The secret key is wrong. Check that you uploaded the package that belongs to this device.       |
| `403`  | The device is not ready or not active. Download the package with the link from the email first. |
| `404`  | FTM does not know the device, or the address belongs to the website instead of the backend.     |
| `429`  | Too many readings: more than 120 in one minute.                                                 |

All answers are listed in the [API contract](api-contract.md#post-apiingest).

If the reading is saved but the dashboard shows **Bacaan tidak wajar**, check two things: whether something is right in front of the sensor, for example drops or dirt, and whether the distance from the sensor to the full line was entered correctly.

## The difference between firmware v1 and v2

New packages always hold the newest firmware, now v2. Devices that were installed earlier may still run v1.

- **Firmware v1** is what the installed devices run. It sends a reading about every 20 seconds. It encrypts the connection, but does not check whether it is talking to the right server, and it cannot be updated over the internet. It has only 512 bytes of memory for each piece of encrypted data. Some HTTPS tunnels send bigger pieces, and then firmware v1 cannot connect.
- **Firmware v2** also measures every 20 seconds, but sends only when there is a reason: when it starts, when the level changes, for 5 minutes after a change, and otherwise every 2 minutes. In a simulation of a quiet day that made 720 readings instead of 4,320. It checks the certificate of the server, and it can also handle bigger pieces of data. An admin can change three settings and send signed updates over the internet.

Firmware v2 is new. On 22 December 2026 the first real ESP8266 with it connected to a test server. Its readings were accepted, it took over new settings that were sent over the internet, and it installed one signed program update in the same way. That update took more than three hours, because the connection was silent for long periods. Not yet proven on real hardware: memory use, updates over a weak connection, and long-term stability. Read [firmware v2](firmware-v2.md) before you use it, and test it on a table before you put it on a tank.

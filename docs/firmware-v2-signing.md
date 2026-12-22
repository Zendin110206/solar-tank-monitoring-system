# Firmware v2: signed programs and their key

**English** | [Bahasa Indonesia](id/firmware-v2-signing.md)

> **Compared with the code on the branch `dev` (program version 2.2.0) on 22 December 2026.** [Firmware v2](firmware-v2.md) is the main page. Updates over the **internet** are explained in [remote maintenance](firmware-v2-maintenance.md).

A signature proves that a program comes from the holder of the FTM key and was not changed on its way. The device checks it before it installs a new program, no matter whether the program comes over the internet or over the local Wi-Fi. This page explains updates over the local Wi-Fi, how to sign a program, and how to keep the key.

## Updates over the local Wi-Fi (OTA)

OTA (_over the air_) means that a new program is sent to the device over the Wi-Fi of the site, without a USB cable. In v1, only a password protects OTA: anyone who knows or guesses it can install any program. In v2, two things protect it together:

1. **The OTA password** (`SOLARTANK_OTA_PASSWORD`, at least 8 characters, required for compiling).
2. **A signature.** The device only installs a program that was signed with the private key (`private.key`) that belongs to the public key (`public.key`) built into it. A program without a signature, one that was changed even a little, or one that was signed with another key is refused, and the old program keeps running.

| When compiling                              | Result                                                                                                                                                    |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `public.key` is in the folder of the sketch | OTA is on, and only accepts signed programs with the password. Serial output: `OTA lewat jaringan: aktif, hanya program bertanda tangan dan dengan sandi` |
| There is no `public.key`                    | OTA is **off**; updates only with a USB cable. Serial output: `OTA lewat jaringan: MATI (dikompilasi tanpa public.key) ...`                               |

A package from the dashboard switches off OTA over the local Wi-Fi (`SOLARTANK_LOCAL_OTA_ENABLED 0`), even if it contains `public.key`. There is no OTA mode with only a password. An update with a USB cable does not check a signature: someone who holds the device in their hands can install any program anyway.

This uses a feature of the ESP8266 core. When compiling, the core reads `public.key` in the folder of the sketch and builds it into the program. Before a new program is installed, the update library (Updater) checks its signature. The sketch also installs this check itself, so that it stays active if the compiler uses an older compiled core that was made without the key.

Serial output during an update: `OTA: menerima program baru ...` (receiving a new program), and then `OTA: tanda tangan cocok, program baru dipasang` (the signature matches, the new program is installed), or `OTA gagal: program DITOLAK: tidak ditandatangani kunci pasangan public.key alat, program lama tetap dipakai` (refused: not signed with the key that belongs to the public key of the device; the old program stays). A wrong password gives `OTA gagal: sandi OTA salah`.

## Making the keys and signing a program

`scripts/firmware-sign.mjs` only uses Node.js (no additional library). It has three commands with Indonesian names: `buat-kunci` makes the keys, `tandatangani` signs, and `periksa` checks:

```powershell
node scripts/firmware-sign.mjs buat-kunci <safe-folder>
node scripts/firmware-sign.mjs tandatangani --kunci-privat <safe-folder>\private.key solar_tank_firmware.ino.bin
node scripts/firmware-sign.mjs periksa --kunci-publik <safe-folder>\public.key solar_tank_firmware.ino.bin.signed
```

1. The holder of the key makes the pair of keys once (RSA 2048 bit). The script refuses a folder inside the repository and does not overwrite an existing key.
2. `public.key` is copied into the folder of the sketch before compiling, for the first installation with USB and also for later OTA programs. `private.key` **never** goes into the folder of a sketch.
3. The holder of the key signs the compiled program (`solar_tank_firmware.ino.bin` in the build folder), which gives `solar_tank_firmware.ino.bin.signed`, and checks it with `periksa` (the rules are the same as on the device).
4. The `.signed` file is sent with `espota.py` of the ESP8266 core: `python espota.py -i <IP of the device> -p 8266 --auth=<OTA password> -f solar_tank_firmware.ino.bin.signed`. The upload button of the Arduino IDE for a network port sends the `.bin` file that is **not** signed, so the device refuses it. That is the right behavior.

The format of the signature is exactly the same as the one of the tool in the core (`tools/signing.py`, which uses `openssl dgst -sha256 -sign`), so a program that was signed in that way is accepted, too.

## The holder of the key

- One pair of keys for all FTM devices. **One person who is responsible for firmware releases** holds the private key. It is stored **offline** (for example on an encrypted USB stick), with one backup copy in a separate safe place.
- The private key is never stored in the repository, sent in a chat or an email, kept in a cloud service, or left on the laptop of a technician. A technician only gets `public.key` and programs that are already signed. The `.gitignore` of the repository also ignores `*.key`, as an additional protection.
- **The private key is lost:** devices can no longer be updated over OTA, but they keep running as usual. They are updated with a USB cable, one by one, with a program that uses a new `public.key`.
- **The private key has leaked:** someone else can make a program that the devices accept, but they still need the OTA password and access to the Wi-Fi of the site, or an FTM admin account for an update over the internet. Make a new pair of keys at once, change the OTA password, and install a program with the new `public.key` on every device.
- **A planned change of the key:** send a program that is signed with the old key but contains the new `public.key`. After that, the device only accepts the new key.
- The repository contains **no** key at all on purpose, not even an example of a public key. An example key in the template would be built into every program that is compiled from the template, and anyone with the matching private key could update these devices. The proofs on a computer use a pair of keys that is made at that moment and thrown away afterwards.

// Membuat IMAGE PEMBARUAN firmware v2 untuk dikirim lewat internet
// (pemeliharaan jarak jauh, docs/id/firmware-v2-maintenance.md).
//
//   node scripts/firmware-update-image.mjs <folder-sketsa-paket> --versi 2.3.1 \
//     --kunci-privat <private.key> --keluaran <folder-di-luar-repositori>
//
// <folder-sketsa-paket> = folder solar_tank_firmware dari paket dashboard alat
// itu (berisi device_config.h dan public.key). Skrip ini:
//   1. menyalin folder ke folder sementara;
//   2. MENGOSONGKAN identitas di device_config.h (nama dan sandi Wi-Fi, ID alat,
//      kunci alat, alamat server) dan menyalakan SOLARTANK_UPDATE_IMAGE, dengan
//      kode alat hanya sebagai cap target (SOLARTANK_UPDATE_TARGET_DEVICE);
//   3. mengompilasi untuk esp8266:esp8266:nodemcuv2;
//   4. memeriksa program: cap "update" untuk alat itu ada, tata letak flash-nya
//      sama dengan alat (Flash Size bawaan), kunci dan Wi-Fi asli TIDAK ada;
//   5. menandatanganinya (bila --kunci-privat diberikan) dan mencetak SHA-256.
//
// Alat yang menerima image ini memakai identitas yang sudah tersimpan di
// LittleFS (identity_store.h). Firmware menolak dikompilasi sebagai image
// pembaruan bila identitas ikut terisi, dan server menolak program yang bukan
// image pembaruan atau yang memuat kunci perangkat.
//
// Kunci privat tidak pernah disalin ke folder sketsa. Isi kunci dan sandi
// tidak pernah dicetak.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { signImage } from "./firmware-sign.mjs";

const SKETCH_NAME = "solar_tank_firmware";
const IDENTITY_MACROS = [
  "SOLARTANK_WIFI_SSID",
  "SOLARTANK_WIFI_PASSWORD",
  "SOLARTANK_DEVICE_CODE",
  "SOLARTANK_DEVICE_KEY",
  "SOLARTANK_API_BASE_URL",
];
const RELEASE_PATTERN = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;

// Tanda tata letak flash di dalam program (remote_maintenance.h di templat v2):
// teks tetap 20 byte, lalu awal dan akhir penyimpanan alat (LittleFS). Nilai
// bawaannya sama dengan STANDARD_FLASH_LAYOUT di server.
const FLASH_LAYOUT_LABEL = Buffer.from("FTM-FLASH-LAYOUT|\0\0\0", "latin1");
export const STANDARD_FLASH_LAYOUT = "40400000-405fa000";

export function readFlashLayouts(image) {
  const layouts = [];
  let index = image.indexOf(FLASH_LAYOUT_LABEL);
  while (index >= 0) {
    const start = index + FLASH_LAYOUT_LABEL.length;
    if (start + 8 <= image.length) {
      layouts.push(
        [image.readUInt32LE(start), image.readUInt32LE(start + 4)]
          .map((address) => address.toString(16).padStart(8, "0"))
          .join("-"),
      );
    }
    index = image.indexOf(FLASH_LAYOUT_LABEL, start);
  }
  return layouts;
}

// "" bila tata letaknya benar; selain itu penjelasan untuk pembuat image.
export function flashLayoutProblem(image) {
  const layouts = readFlashLayouts(image);
  if (layouts.length === 0) {
    return "Program tidak memuat tanda tata letak flash. Pakai folder paket firmware versi 2.3.0 atau lebih baru.";
  }
  const other = layouts.find((layout) => layout !== STANDARD_FLASH_LAYOUT);
  if (other) {
    return `Program dibuat dengan Flash Size lain (penyimpanan ${other}, seharusnya ${STANDARD_FLASH_LAYOUT}). Pakai Flash Size 4MB (FS:2MB OTA:~1019KB); dengan ukuran lain, alat kehilangan Wi-Fi dan kuncinya.`;
  }
  return "";
}

function readDefine(config, name) {
  const match = new RegExp(`^#define ${name} "([^"]*)"`, "m").exec(config);
  return match ? match[1] : null;
}

function setDefine(config, name, value) {
  const line = `#define ${name} ${value}`;
  const pattern = new RegExp(`^#define ${name}\\b.*$`, "m");
  return pattern.test(config)
    ? config.replace(pattern, line)
    : `${config.trimEnd()}\n${line}\n`;
}

// Mengubah isi device_config.h menjadi konfigurasi image pembaruan. Hasil:
// { config, deviceCode, secrets } — secrets = nilai asli yang tidak boleh ada
// di program (untuk diperiksa, tidak pernah dicetak).
// Versi terendah yang menyimpan identitas di alat (sama dengan server).
const FIRST_RELEASE_WITH_STORED_IDENTITY = [2, 2, 0];

function releaseAtLeast(release, minimum) {
  const parts = release.split(".").map(Number);
  for (let index = 0; index < 3; index++) {
    if (parts[index] !== minimum[index]) return parts[index] > minimum[index];
  }
  return true;
}

export function toUpdateImageConfig(config, release) {
  if (!RELEASE_PATTERN.test(release)) {
    throw new Error("Versi harus angka.angka.angka, misalnya 2.3.1.");
  }
  if (!releaseAtLeast(release, FIRST_RELEASE_WITH_STORED_IDENTITY)) {
    throw new Error(
      "Versi image pembaruan minimal 2.2.0 (versi yang menyimpan identitas alat).",
    );
  }
  const deviceCode = readDefine(config, "SOLARTANK_DEVICE_CODE");
  if (!deviceCode) {
    throw new Error("device_config.h tidak memuat SOLARTANK_DEVICE_CODE.");
  }
  const secrets = IDENTITY_MACROS.map((name) => readDefine(config, name))
    .filter((value) => value && value.length >= 6)
    .filter((value) => value !== deviceCode);
  let next = config;
  for (const name of IDENTITY_MACROS) next = setDefine(next, name, '""');
  next = setDefine(next, "SOLARTANK_UPDATE_IMAGE", "1");
  next = setDefine(next, "SOLARTANK_UPDATE_TARGET_DEVICE", `"${deviceCode}"`);
  next = setDefine(next, "SOLARTANK_FIRMWARE_RELEASE", `"${release}"`);
  return { config: next, deviceCode, secrets };
}

function option(args, name) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

function compileSketch(cli, fqbn, sketchDir, buildDir) {
  const result = spawnSync(
    cli,
    ["compile", "--fqbn", fqbn, "--build-path", buildDir, sketchDir],
    { encoding: "utf8" },
  );
  if (result.error) throw result.error;
  return {
    status: result.status ?? 1,
    output: `${result.stdout ?? ""}${result.stderr ?? ""}`,
  };
}

export function buildUpdateImage({
  sketchFolder,
  release,
  privateKeyPath,
  outputFolder,
  cli = process.env.ARDUINO_CLI || "arduino-cli",
  fqbn = process.env.FTM_FIRMWARE_FQBN || "esp8266:esp8266:nodemcuv2",
  allowWithoutPublicKey = false,
}) {
  const configPath = path.join(sketchFolder, "device_config.h");
  if (
    !existsSync(path.join(sketchFolder, `${SKETCH_NAME}.ino`)) ||
    !existsSync(configPath)
  ) {
    throw new Error(
      `Folder ${sketchFolder} bukan folder sketsa paket (butuh ${SKETCH_NAME}.ino dan device_config.h).`,
    );
  }
  if (
    !existsSync(path.join(sketchFolder, "public.key")) &&
    !allowWithoutPublicKey
  ) {
    throw new Error(
      "Folder sketsa tidak memuat public.key: alat yang menerima image ini tidak bisa lagi menerima pembaruan lewat internet.",
    );
  }
  if (existsSync(path.join(sketchFolder, "private.key"))) {
    throw new Error(
      "Folder sketsa memuat private.key. Pindahkan kunci privat keluar dari folder sketsa.",
    );
  }

  const work = mkdtempSync(path.join(tmpdir(), "ftm-image-pembaruan-"));
  try {
    const sketchDir = path.join(work, SKETCH_NAME);
    // device_config.h asli (berisi kunci dan Wi-Fi) TIDAK disalin; hanya
    // versi yang sudah dikosongkan yang ditulis ke folder sementara.
    cpSync(sketchFolder, sketchDir, {
      recursive: true,
      filter: (source) => path.basename(source) !== "device_config.h",
    });
    const converted = toUpdateImageConfig(
      readFileSync(configPath, "utf8"),
      release,
    );
    writeFileSync(path.join(sketchDir, "device_config.h"), converted.config);

    const buildDir = path.join(work, "build");
    const compiled = compileSketch(cli, fqbn, sketchDir, buildDir);
    if (compiled.status !== 0) {
      return { ok: false, output: compiled.output };
    }
    const image = readFileSync(path.join(buildDir, `${SKETCH_NAME}.ino.bin`));
    const stamp = `|${converted.deviceCode}|`;
    if (
      !image.includes(Buffer.from("FTM-TARGET")) ||
      !image.includes(Buffer.from(stamp)) ||
      !image.includes(Buffer.from(`|${release}|update|`))
    ) {
      return {
        ok: false,
        output: "Program tidak memuat cap image pembaruan yang benar.",
      };
    }
    const layoutProblem = flashLayoutProblem(image);
    if (layoutProblem) return { ok: false, output: layoutProblem };
    if (
      converted.secrets.some((secret) => image.includes(Buffer.from(secret)))
    ) {
      return {
        ok: false,
        output:
          "Program masih memuat identitas asli (Wi-Fi atau kunci). Dibatalkan.",
      };
    }

    const signed = privateKeyPath
      ? signImage(image, readFileSync(privateKeyPath, "utf8"))
      : null;
    let outputPath = null;
    if (outputFolder) {
      mkdirSync(outputFolder, { recursive: true });
      outputPath = path.join(
        outputFolder,
        `ftm-${converted.deviceCode}-${release}.bin${signed ? ".signed" : ""}`,
      );
      writeFileSync(outputPath, signed ?? image);
    }
    const finalImage = signed ?? image;
    return {
      ok: true,
      output: compiled.output,
      deviceCode: converted.deviceCode,
      outputPath,
      sizeBytes: finalImage.length,
      sha256: createHash("sha256").update(finalImage).digest("hex"),
      signed: Boolean(signed),
    };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

function main(args) {
  const sketchFolder = args.find(
    (arg, index) => !arg.startsWith("--") && !args[index - 1]?.startsWith("--"),
  );
  const release = option(args, "--versi");
  const outputFolder = option(args, "--keluaran");
  if (!sketchFolder || !release || !outputFolder) {
    console.error(
      "Pakai: node scripts/firmware-update-image.mjs <folder-sketsa-paket> --versi 2.3.1 " +
        "--keluaran <folder-di-luar-repositori> [--kunci-privat <private.key>]",
    );
    return 1;
  }
  const result = buildUpdateImage({
    sketchFolder: path.resolve(sketchFolder),
    release,
    privateKeyPath: option(args, "--kunci-privat"),
    outputFolder,
  });
  if (!result.ok) {
    console.error(result.output);
    console.error("Image pembaruan GAGAL dibuat.");
    return 1;
  }
  console.log(
    `Image pembaruan ${release} untuk ${result.deviceCode}: ${result.sizeBytes} B`,
  );
  console.log(`SHA-256: ${result.sha256}`);
  console.log(
    result.signed
      ? "Sudah ditandatangani."
      : "BELUM ditandatangani (beri --kunci-privat).",
  );
  if (result.outputPath) console.log(`Berkas: ${result.outputPath}`);
  return 0;
}

const calledDirectly =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (calledDirectly) process.exitCode = main(process.argv.slice(2));

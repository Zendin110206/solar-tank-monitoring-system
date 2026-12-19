// Mengompilasi firmware v2 untuk NodeMCU (ESP8266) dengan konfigurasi CONTOH.
// Tidak pernah mengunggah ke alat.
//
//   pnpm firmware:compile
//
// Butuh arduino-cli dengan core esp8266:esp8266 terpasang. Pakai variabel
// ARDUINO_CLI bila arduino-cli tidak ada di PATH. FQBN bisa diganti lewat
// FTM_FIRMWARE_FQBN (bawaan esp8266:esp8266:nodemcuv2).
//
// Langkah:
// 1. Kompilasi dengan contoh konfigurasi (harus berhasil), lalu cetak ukuran
//    flash dan RAM dari keluaran kompilator.
// 2. Kompilasi ulang tanpa SOLARTANK_OTA_PASSWORD (harus GAGAL), untuk
//    membuktikan firmware menolak OTA tanpa sandi.

import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const v2Folder = path.join(
  root,
  "firmware/templates/solartank-esp8266-ultrasonic-v2",
);
const exampleFolder = path.join(v2Folder, "contoh-konfigurasi");
const sketchName = "solar_tank_firmware";
const cli = process.env.ARDUINO_CLI || "arduino-cli";
const fqbn = process.env.FTM_FIRMWARE_FQBN || "esp8266:esp8266:nodemcuv2";
const OTA_GUARD_MESSAGE = "Isi SOLARTANK_OTA_PASSWORD";

function prepareSketch(workDir, { withOtaPassword }) {
  const sketchDir = path.join(workDir, sketchName);
  mkdirSync(sketchDir, { recursive: true });
  for (const name of readdirSync(v2Folder)) {
    if (name.endsWith(".ino") || name.endsWith(".h")) {
      copyFileSync(path.join(v2Folder, name), path.join(sketchDir, name));
    }
  }
  copyFileSync(
    path.join(exampleFolder, "hardware_profile.h"),
    path.join(sketchDir, "hardware_profile.h"),
  );
  let deviceConfig = readFileSync(
    path.join(exampleFolder, "device_config.h"),
    "utf8",
  );
  if (!withOtaPassword) {
    deviceConfig = deviceConfig.replace(
      /^#define SOLARTANK_OTA_PASSWORD .*$/m,
      "",
    );
  }
  writeFileSync(path.join(sketchDir, "device_config.h"), deviceConfig);
  return sketchDir;
}

function compile(sketchDir, buildDir) {
  const result = spawnSync(
    cli,
    [
      "compile",
      "--fqbn",
      fqbn,
      "--warnings",
      "default",
      "--build-path",
      buildDir,
      sketchDir,
    ],
    { encoding: "utf8" },
  );
  if (result.error) throw result.error;
  return {
    status: result.status ?? 1,
    output: `${result.stdout ?? ""}${result.stderr ?? ""}`,
  };
}

function main() {
  const workDir = mkdtempSync(path.join(tmpdir(), "ftm-firmware-compile-"));
  try {
    console.log(
      `Kompilasi firmware v2 (${fqbn}) dengan konfigurasi contoh ...`,
    );
    const ok = compile(
      prepareSketch(path.join(workDir, "contoh"), { withOtaPassword: true }),
      path.join(workDir, "build-contoh"),
    );
    if (ok.status !== 0) {
      console.error(ok.output);
      console.error("Kompilasi firmware v2 GAGAL.");
      return 1;
    }
    const sizeLines = ok.output
      .split(/\r?\n/)
      .filter((line) =>
        /(Sketch uses|Global variables use|IROM|IRAM|DATA|RODATA|BSS|used \d+ \/ \d+ bytes)/.test(
          line,
        ),
      );
    console.log(sizeLines.join("\n"));
    const warnings = ok.output
      .split(/\r?\n/)
      .filter((line) => /warning:/.test(line) && line.includes(sketchName));
    console.log(
      warnings.length === 0
        ? "Tidak ada peringatan kompilator pada berkas firmware v2."
        : `Peringatan kompilator:\n${warnings.join("\n")}`,
    );

    console.log("\nKompilasi tanpa sandi OTA (harus ditolak) ...");
    const guard = compile(
      prepareSketch(path.join(workDir, "tanpa-ota"), {
        withOtaPassword: false,
      }),
      path.join(workDir, "build-tanpa-ota"),
    );
    if (guard.status === 0 || !guard.output.includes(OTA_GUARD_MESSAGE)) {
      console.error(guard.output);
      console.error("Firmware v2 TIDAK menolak sandi OTA kosong.");
      return 1;
    }
    console.log(
      `Ditolak sesuai harapan: "${OTA_GUARD_MESSAGE} (minimal 8 karakter) sebelum kompilasi."`,
    );
    return warnings.length === 0 ? 0 : 1;
  } catch (error) {
    if (error && error.code === "ENOENT") {
      console.error(
        `arduino-cli "${cli}" tidak ditemukan. Pasang arduino-cli atau isi variabel ARDUINO_CLI.`,
      );
      return 1;
    }
    throw error;
  } finally {
    rmSync(workDir, { recursive: true, force: true });
  }
}

process.exitCode = main();

// Mengompilasi firmware v2 untuk NodeMCU (ESP8266) dengan konfigurasi CONTOH.
// Tidak pernah mengunggah ke alat.
//
//   pnpm firmware:compile
//   pnpm firmware:compile --izinkan-tls-lab   (lihat langkah 2)
//
// Butuh arduino-cli dengan core esp8266:esp8266 terpasang. Pakai variabel
// ARDUINO_CLI bila arduino-cli tidak ada di PATH. FQBN bisa diganti lewat
// FTM_FIRMWARE_FQBN (bawaan esp8266:esp8266:nodemcuv2).
//
// Langkah:
// 1. Kompilasi dengan contoh konfigurasi tanpa kunci publik (harus berhasil,
//    tanpa peringatan), lalu cetak ukuran flash dan RAM. Tanpa public.key, OTA
//    lewat jaringan mati.
// 1b. Kompilasi dengan kunci publik UJI sekali pakai (dibuat di memori, tidak
//    pernah disimpan). Program hasilnya ditandatangani kunci privat uji, lalu
//    diperiksa dengan aturan Updater di core: yang bertanda tangan benar
//    diterima; program diubah, kunci lain, dan program tanpa tanda tangan
//    ditolak.
// 2. Saklar lab SOLARTANK_TLS_INSECURE_LAB (koneksi https tanpa memeriksa
//    sertifikat). Konfigurasi yang menyalakannya DITOLAK sebelum kompilasi,
//    kecuali skrip dijalankan dengan --izinkan-tls-lab. Untuk bukti, skrip
//    memastikan penolakan itu bekerja, lalu dengan sengaja mengompilasi varian
//    lab: harus berhasil, memberi peringatan kompilator, dan programnya memuat
//    peringatan yang dicetak saat alat menyala.
// 3. Kompilasi ulang tanpa SOLARTANK_OTA_PASSWORD (harus GAGAL), untuk
//    membuktikan firmware menolak OTA tanpa sandi.
//
// Hasil antara disimpan di folder sementara sistem (ftm-firmware-compile)
// supaya kompilasi berikutnya lebih cepat. Folder itu aman dihapus kapan saja.

import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { makeKeyPair, signImage, verifySignedImage } from "./firmware-sign.mjs";

import { toUpdateImageConfig } from "./firmware-update-image.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const v2Folder = path.join(
  root,
  "firmware/templates/solartank-esp8266-ultrasonic-v2",
);
const exampleFolder = path.join(v2Folder, "contoh-konfigurasi");
const sketchName = "solar_tank_firmware";
const cli = process.env.ARDUINO_CLI || "arduino-cli";
const fqbn = process.env.FTM_FIRMWARE_FQBN || "esp8266:esp8266:nodemcuv2";
const cacheFolder = path.join(tmpdir(), "ftm-firmware-compile");
const sketchDir = path.join(cacheFolder, "sketsa", sketchName);
const buildDir = path.join(cacheFolder, "build");

const OTA_GUARD_MESSAGE = "Isi SOLARTANK_OTA_PASSWORD";
const LAB_SWITCH = "SOLARTANK_TLS_INSECURE_LAB";
const LAB_BOOT_WARNING = "PERINGATAN: FIRMWARE LAB";
const ALLOW_LAB_FLAG = "--izinkan-tls-lab";

// Saklar lab aktif bila ada #define SOLARTANK_TLS_INSECURE_LAB bernilai selain 0.
export function labSwitchEnabled(sourceText) {
  const pattern = new RegExp(
    `^\\s*#\\s*define\\s+${LAB_SWITCH}\\s+(\\S+)`,
    "gm",
  );
  for (const match of sourceText.matchAll(pattern)) {
    if (match[1] !== "0") return true;
  }
  return false;
}

// Penjaga sebelum kompilasi: tolak saklar lab kecuali diizinkan dengan sengaja.
export function checkLabSwitch(folder, { allowLab }) {
  const enabledIn = readdirSync(folder).filter(
    (name) =>
      (name.endsWith(".h") || name.endsWith(".ino")) &&
      labSwitchEnabled(readFileSync(path.join(folder, name), "utf8")),
  );
  if (enabledIn.length === 0) return { ok: true, enabledIn };
  return { ok: allowLab, enabledIn };
}

function prepareSketch({
  withOtaPassword = true,
  labSwitch = false,
  publicKeyPem = null,
} = {}) {
  rmSync(sketchDir, { recursive: true, force: true });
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
  if (labSwitch) {
    deviceConfig += `\n#define ${LAB_SWITCH} 1\n`;
  }
  writeFileSync(path.join(sketchDir, "device_config.h"), deviceConfig);
  // Hanya kunci PUBLIK yang pernah masuk folder sketsa. Kunci privat tetap di
  // luar, supaya core tidak menandatangani dengan sendirinya.
  if (publicKeyPem) {
    writeFileSync(path.join(sketchDir, "public.key"), publicKeyPem);
  }
}

function compile() {
  mkdirSync(buildDir, { recursive: true });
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
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  return {
    status: result.status ?? 1,
    output,
    warnings: output
      .split(/\r?\n/)
      .filter((line) => /warning:/.test(line) && line.includes(sketchName)),
  };
}

function sizeLines(output) {
  return output
    .split(/\r?\n/)
    .filter((line) =>
      /(Sketch uses|Global variables use|IROM|IRAM|DATA|RODATA|BSS|used \d+ \/ \d+ bytes)/.test(
        line,
      ),
    );
}

const binaryPath = path.join(buildDir, `${sketchName}.ino.bin`);

function binaryContains(text) {
  return (
    existsSync(binaryPath) &&
    readFileSync(binaryPath).includes(Buffer.from(text))
  );
}

// Isi Updater_Signing.h yang dibuat core dari public.key saat kompilasi.
function signingEnabledInBuild() {
  const header = path.join(buildDir, "core", "Updater_Signing.h");
  return (
    existsSync(header) &&
    readFileSync(header, "utf8").includes("#define ARDUINO_SIGNING 1")
  );
}

// Satu baris isi kunci PEM (bukan baris BEGIN/END) untuk dicari di program.
function keyBody(publicKeyPem) {
  return publicKeyPem
    .split("\n")
    .filter((line) => line && !line.startsWith("-----"))[1];
}

function compileExample({ labAllowed }) {
  console.log(
    `1. Kompilasi firmware v2 (${fqbn}) dengan konfigurasi contoh ...`,
  );
  prepareSketch();
  const ok = compile();
  if (labAllowed) {
    // Konfigurasi contoh sengaja disunting ke mode lab dan diizinkan.
    console.log(sizeLines(ok.output).join("\n"));
    console.log(
      `PERINGATAN: ${ALLOW_LAB_FLAG} dipakai. Program ini TIDAK memeriksa sertifikat server. Hanya untuk lab.`,
    );
    return ok.status === 0;
  }
  if (ok.status !== 0) {
    console.error(ok.output);
    console.error("Kompilasi firmware v2 GAGAL.");
    return false;
  }
  console.log(sizeLines(ok.output).join("\n"));
  if (ok.warnings.length > 0) {
    console.error(`Peringatan kompilator:\n${ok.warnings.join("\n")}`);
    return false;
  }
  if (binaryContains(LAB_BOOT_WARNING)) {
    console.error(
      "Firmware contoh memuat peringatan mode lab. Seharusnya tidak.",
    );
    return false;
  }
  if (signingEnabledInBuild()) {
    console.error("Tanpa public.key, ARDUINO_SIGNING seharusnya 0.");
    return false;
  }
  console.log(
    "Tidak ada peringatan kompilator pada berkas firmware v2; sertifikat server diperiksa (bukan mode lab).",
  );
  console.log(
    "Tanpa public.key: ARDUINO_SIGNING 0, OTA lewat jaringan mati (pembaruan hanya lewat USB).",
  );
  return true;
}

function compileSigned() {
  console.log(
    "\n1b. Kompilasi dengan kunci publik UJI sekali pakai, lalu periksa tanda tangan program ...",
  );
  const owner = makeKeyPair();
  const stranger = makeKeyPair();
  prepareSketch({ publicKeyPem: owner.publicPem });
  const ok = compile();
  if (ok.status !== 0 || ok.warnings.length > 0) {
    console.error(ok.output);
    console.error(
      "Kompilasi dengan kunci publik GAGAL atau memberi peringatan.",
    );
    return false;
  }
  console.log(sizeLines(ok.output).join("\n"));
  if (
    !ok.output.includes("Enabling binary signing") ||
    !signingEnabledInBuild() ||
    !binaryContains(keyBody(owner.publicPem))
  ) {
    console.error(
      "Kunci publik tidak tertanam: core harus mencetak 'Enabling binary signing', ARDUINO_SIGNING 1, dan program memuat kuncinya.",
    );
    return false;
  }

  const image = readFileSync(binaryPath);
  const signed = signImage(image, owner.privatePem);
  const tampered = Buffer.from(signed);
  tampered[4096] ^= 0x01;
  const cases = [
    ["program bertanda tangan kunci pasangan", signed, true],
    ["program yang diubah satu byte", tampered, false],
    [
      "program bertanda tangan kunci lain",
      signImage(image, stranger.privatePem),
      false,
    ],
    ["program tanpa tanda tangan (berkas .bin biasa)", image, false],
  ];
  for (const [name, file, expectOk] of cases) {
    const result = verifySignedImage(file, owner.publicPem);
    if (result.ok !== expectOk) {
      console.error(`${name}: hasil salah (${result.reason}).`);
      return false;
    }
    console.log(
      `   ${name}: ${result.ok ? "DITERIMA" : "DITOLAK"} (${result.reason})`,
    );
  }
  console.log(
    "Kunci publik tertanam (ARDUINO_SIGNING 1). Pemeriksaan di atas meniru Updater.cpp, bukan bukti ESP8266.",
  );
  printOtaFit(image.length);
  return true;
}

// Muatkah pembaruan lewat jaringan? Tata letak flash bawaan nodemcuv2 adalah
// 4M2M (eagle.flash.4m2m.ld): program dari 0x00000000 sampai awal LittleFS di
// 0x200000 (2 MiB). Program baru ditulis Updater ke ruang kosong SETELAH program
// yang sedang berjalan (dibulatkan ke sektor 4 KiB), jadi ruang kosong itu harus
// minimal sebesar program baru bertanda tangan (juga dibulatkan). Rumus
// ESP.getFreeSketchSpace() di core 3.1.2 (Esp.cpp): awal LittleFS dikurangi
// ukuran program yang berjalan dibulatkan ke atas per sektor. Di sini program
// yang berjalan dianggap sebesar program baru (pembaruan dengan ukuran mirip).
function printOtaFit(imageBytes) {
  const sector = 4096;
  const fsStart = 0x200000;
  const signedBytes = imageBytes + 256 + 4;
  const rounded = Math.ceil(signedBytes / sector) * sector;
  const free = fsStart - rounded;
  console.log(
    `   ukuran program: ${imageBytes} B, dengan tanda tangan ${signedBytes} B; tata letak flash 4M2M (LittleFS 2 MiB).`,
  );
  console.log(
    `   ruang kosong untuk pembaruan (rumus core): ${free} B -> program sebesar ini ${free >= rounded ? "MUAT" : "TIDAK MUAT"}.`,
  );
  return free >= rounded;
}

function checkLabSwitchGuard({ allowLab }) {
  console.log(`\n2. Saklar lab ${LAB_SWITCH} ...`);
  prepareSketch();
  if (!checkLabSwitch(sketchDir, { allowLab: false }).ok) {
    console.error(
      `Konfigurasi contoh menyalakan ${LAB_SWITCH}. Kembalikan ke bawaan.`,
    );
    return false;
  }
  prepareSketch({ labSwitch: true });
  const refused = checkLabSwitch(sketchDir, { allowLab: false });
  if (refused.ok || refused.enabledIn.length === 0) {
    console.error("Penjaga saklar lab TIDAK menolak konfigurasi lab.");
    return false;
  }
  console.log(
    `Tanpa ${ALLOW_LAB_FLAG}: konfigurasi lab ditolak sebelum kompilasi (${refused.enabledIn.join(", ")}).`,
  );

  // Bukti bahwa varian lab memang bisa dibuat bila diminta dengan sengaja.
  if (!checkLabSwitch(sketchDir, { allowLab: true }).ok) return false;
  const lab = compile();
  const labWarning = lab.warnings.some((line) => line.includes(LAB_SWITCH));
  if (lab.status !== 0 || !labWarning || !binaryContains(LAB_BOOT_WARNING)) {
    console.error(lab.output);
    console.error(
      "Varian lab harus terkompilasi dengan peringatan kompilator dan peringatan saat menyala.",
    );
    return false;
  }
  console.log(
    "Varian lab (diminta dengan sengaja untuk bukti): terkompilasi, kompilator memberi peringatan, " +
      `dan program mencetak "${LAB_BOOT_WARNING}" saat menyala.`,
  );
  if (allowLab) {
    console.log(`${ALLOW_LAB_FLAG} dipakai: konfigurasi lab diizinkan.`);
  }
  return true;
}

function checkOtaPasswordGuard() {
  console.log("\n3. Kompilasi tanpa sandi OTA (harus ditolak) ...");
  prepareSketch({ withOtaPassword: false });
  const guard = compile();
  if (guard.status === 0 || !guard.output.includes(OTA_GUARD_MESSAGE)) {
    console.error(guard.output);
    console.error("Firmware v2 TIDAK menolak sandi OTA kosong.");
    return false;
  }
  console.log(
    `Ditolak sesuai harapan: "${OTA_GUARD_MESSAGE} (minimal 8 karakter) sebelum kompilasi."`,
  );
  return true;
}

// Image pembaruan (R-03): konfigurasi contoh diubah dengan skrip yang sama
// dengan yang dipakai pengembang (firmware-update-image.mjs). Tanpa identitas
// harus lulus dan memuat cap "update"; dengan identitas harus DITOLAK.
const UPDATE_IMAGE_GUARD_MESSAGE = "Image pembaruan TIDAK boleh berisi";

function checkUpdateImage() {
  console.log("\n4. Image pembaruan tanpa identitas (harus lulus) ...");
  prepareSketch({ withOtaPassword: true });
  const configPath = path.join(sketchDir, "device_config.h");
  const original = readFileSync(configPath, "utf8");
  const converted = toUpdateImageConfig(original, "2.2.1");
  writeFileSync(configPath, converted.config);
  const ok = compile();
  if (ok.status !== 0) {
    console.error(ok.output);
    console.error("Image pembaruan tanpa identitas GAGAL dikompilasi.");
    return false;
  }
  console.log(sizeLines(ok.output).join("\n"));
  const stamp = `FTM-TARGET|${converted.deviceCode}|`;
  if (!binaryContains(stamp) || !binaryContains("|2.2.1|update|")) {
    console.error("Image pembaruan tidak memuat cap jenis update.");
    return false;
  }
  if (converted.secrets.some((secret) => binaryContains(secret))) {
    console.error("Image pembaruan masih memuat identitas asli.");
    return false;
  }
  console.log(
    "   lulus: cap target jenis update ada; kunci, Wi-Fi, dan alamat server contoh TIDAK ada di program.",
  );

  console.log("\n5. Image pembaruan DENGAN identitas (harus ditolak) ...");
  prepareSketch({ withOtaPassword: true });
  writeFileSync(
    configPath,
    `${original}\n#define SOLARTANK_UPDATE_IMAGE 1\n#define SOLARTANK_UPDATE_TARGET_DEVICE "${converted.deviceCode}"\n`,
  );
  const guard = compile();
  if (
    guard.status === 0 ||
    !guard.output.includes(UPDATE_IMAGE_GUARD_MESSAGE)
  ) {
    console.error(guard.output);
    console.error(
      "Firmware v2 TIDAK menolak image pembaruan yang berisi identitas.",
    );
    return false;
  }
  console.log(
    `Ditolak sesuai harapan: "${UPDATE_IMAGE_GUARD_MESSAGE} Wi-Fi, ID alat, kunci alat, atau alamat server."`,
  );
  return true;
}

function main() {
  const allowLab = process.argv.includes(ALLOW_LAB_FLAG);
  try {
    prepareSketch();
    const guard = checkLabSwitch(sketchDir, { allowLab });
    if (!guard.ok) {
      console.error(
        `Konfigurasi contoh menyalakan ${LAB_SWITCH} (${guard.enabledIn.join(", ")}): sertifikat server tidak akan ` +
          `diperiksa. Ditolak. Jalankan dengan ${ALLOW_LAB_FLAG} hanya untuk uji lab yang disengaja.`,
      );
      return 1;
    }
    if (!compileExample({ labAllowed: guard.enabledIn.length > 0 })) return 1;
    if (guard.enabledIn.length > 0) return 0;
    if (!compileSigned()) return 1;
    if (!checkLabSwitchGuard({ allowLab })) return 1;
    if (!checkOtaPasswordGuard()) return 1;
    if (!checkUpdateImage()) return 1;
    return 0;
  } catch (error) {
    if (error && error.code === "ENOENT") {
      console.error(
        `arduino-cli "${cli}" tidak ditemukan. Pasang arduino-cli atau isi variabel ARDUINO_CLI.`,
      );
      return 1;
    }
    throw error;
  }
}

const calledDirectly =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (calledDirectly) process.exitCode = main();

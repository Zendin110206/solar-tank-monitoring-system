// Menjalankan tes firmware v2 di komputer (tanpa ESP8266), simulasi 24 jam, dan
// bukti pemeriksaan sertifikat TLS (scripts/firmware-tls-proof.mjs), serta bukti
// tanda tangan program OTA (scripts/firmware-sign.mjs).
//
//   pnpm firmware:test                     tes + simulasi + bukti TLS + bukti tanda tangan
//   pnpm firmware:test --update-fixtures   tulis ulang contoh payload di firmware/tests/fixtures
//
// Butuh kompilator C++ (g++) dan openssl. Pakai variabel CXX atau OPENSSL bila
// keduanya tidak ada di PATH.
// Fungsi asli firmware v1 diambil langsung dari templatnya ke folder sementara,
// lalu dikompilasi bersama tes sebagai pembanding. Tidak ada berkas yang ditulis
// di repositori kecuali dengan --update-fixtures.

import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { runSigningProof } from "./firmware-sign.mjs";
import { runTlsProof } from "./firmware-tls-proof.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const v1Sketch = path.join(
  root,
  "firmware/templates/solartank-esp8266-ultrasonic-v1/solar_tank_firmware.ino",
);
const v2Folder = path.join(
  root,
  "firmware/templates/solartank-esp8266-ultrasonic-v2",
);
const hostFolder = path.join(root, "firmware/tests/host");
const fixturesFolder = path.join(root, "firmware/tests/fixtures");

// Fungsi v1 yang dipakai sebagai pembanding, urut seperti di berkas v1.
const V1_FUNCTIONS = [
  "String buildIngestUrl(String baseUrl)",
  "float maxFuelHeightCm()",
  "float maxRawDistanceCm()",
  "float calculateVolumeLiter(float heightCm)",
  "bool updateMeasurement()",
  "String buildPayload(float battVoltage)",
];

export function extractTopLevelFunction(source, signature) {
  const start = source.indexOf(`${signature} {`);
  if (start === -1) throw new Error(`Fungsi v1 tidak ditemukan: ${signature}`);
  const end = source.indexOf("\n}\n", start);
  if (end === -1)
    throw new Error(`Akhir fungsi v1 tidak ditemukan: ${signature}`);
  return source.slice(start, end + 3);
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: "inherit", ...options });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

async function main() {
  const updateFixtures = process.argv.includes("--update-fixtures");
  const compiler = process.env.CXX || "g++";
  const buildDir = mkdtempSync(path.join(tmpdir(), "ftm-firmware-host-"));

  try {
    const v1Source = readFileSync(v1Sketch, "utf8").replaceAll("\r\n", "\n");
    const extracted = V1_FUNCTIONS.map((signature) =>
      extractTopLevelFunction(v1Source, signature),
    ).join("\n");
    writeFileSync(
      path.join(buildDir, "v1_extracted.inc"),
      `// Diambil otomatis dari templat firmware v1 untuk tes. Jangan disunting.\n${extracted}`,
    );

    const flags = [
      "-std=c++17",
      "-O1",
      "-Wall",
      "-Wextra",
      "-Werror",
      "-I",
      v2Folder,
      "-I",
      hostFolder,
      "-I",
      buildDir,
    ];
    const exe = process.platform === "win32" ? ".exe" : "";
    const testsBinary = path.join(buildDir, `firmware_tests${exe}`);
    const simulatorBinary = path.join(buildDir, `scenario_simulator${exe}`);

    console.log(`Kompilasi tes firmware dengan ${compiler} ...`);
    let status = run(compiler, [
      ...flags,
      path.join(hostFolder, "firmware_tests.cpp"),
      "-o",
      testsBinary,
    ]);
    if (status !== 0) return status;
    status = run(compiler, [
      ...flags,
      path.join(hostFolder, "scenario_simulator.cpp"),
      "-o",
      simulatorBinary,
    ]);
    if (status !== 0) return status;

    console.log("\nTes unit firmware v2:");
    const testArgs = ["--fixtures", fixturesFolder];
    if (updateFixtures) testArgs.push("--update-fixtures");
    status = run(testsBinary, testArgs);
    if (status !== 0) return status;

    console.log("\nSimulasi skenario:");
    status = run(simulatorBinary, []);
    if (status !== 0) return status;

    console.log("\nBukti pemeriksaan sertifikat TLS:");
    status = await runTlsProof();
    if (status !== 0) return status;

    console.log("\nBukti tanda tangan program OTA:");
    return runSigningProof();
  } catch (error) {
    if (error && error.code === "ENOENT") {
      console.error(
        `Kompilator C++ "${compiler}" tidak ditemukan. Pasang g++ atau isi variabel CXX.`,
      );
      return 1;
    }
    throw error;
  } finally {
    rmSync(buildDir, { recursive: true, force: true });
  }
}

const calledDirectly =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (calledDirectly) process.exitCode = await main();

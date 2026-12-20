// Menjalankan backend API (aplikasi Next.js di folder akar) hanya di 127.0.0.1.
//
// Port bawaan tetap 3001, sama seperti server yang sudah berjalan. Di mesin
// pengembang yang port 3001-nya sudah dipakai aplikasi lain, isi
// FTM_BACKEND_PORT (misalnya 3011) sebelum menjalankan `pnpm dev:backend`.
// Jangan lupa menyamakan FTM_BACKEND_URL di apps/web.
//
// Next.js dijalankan di proses yang sama (tanpa proses anak tambahan), jadi
// sinyal berhenti dan kode keluar tetap seperti menjalankan `next` langsung.

import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

export const DEFAULT_BACKEND_PORT = 3001;
const MODES = new Set(["dev", "start"]);

export function resolveBackendPort(value) {
  const text = (value ?? "").trim();
  if (text === "") return DEFAULT_BACKEND_PORT;
  if (!/^\d+$/.test(text)) {
    throw new Error(`FTM_BACKEND_PORT harus angka, bukan "${value}".`);
  }
  const port = Number(text);
  if (port < 1 || port > 65535) {
    throw new Error(`FTM_BACKEND_PORT harus 1 sampai 65535, bukan ${port}.`);
  }
  return port;
}

export function buildNextArguments(mode, port) {
  if (!MODES.has(mode)) {
    throw new Error(`Mode harus "dev" atau "start", bukan "${mode}".`);
  }
  return [mode, "--hostname", "127.0.0.1", "--port", String(port)];
}

function main() {
  const mode = process.argv[2] ?? "dev";
  const port = resolveBackendPort(process.env.FTM_BACKEND_PORT);
  const require = createRequire(import.meta.url);
  const nextBin = require.resolve("next/dist/bin/next");
  // CLI Next.js membaca process.argv, jadi susun seolah-olah `next` dipanggil langsung.
  process.argv = [process.argv[0], nextBin, ...buildNextArguments(mode, port)];
  require(nextBin);
}

const calledDirectly =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (calledDirectly) main();

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const directory = path.join(root, "apps/web/.next");
async function files(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const result = [];
  for (const entry of entries) {
    const target = path.join(dir, entry.name);
    if (entry.isDirectory()) result.push(...(await files(target)));
    else if (entry.name.endsWith(".nft.json")) result.push(target);
  }
  return result;
}
const traces = await files(directory);
if (!traces.length) throw new Error("Build frontend terlebih dahulu.");
const forbidden = /(?:^|\/)(?:mysql2|argon2|nodemailer)(?:@|\/)/;
const leaked = new Set();
for (const trace of traces) {
  const { files: dependencies } = JSON.parse(await readFile(trace, "utf8"));
  for (const dependency of dependencies) {
    if (forbidden.test(dependency.replaceAll("\\", "/")))
      leaked.add(dependency);
  }
}
if (leaked.size)
  throw new Error(
    `Dependensi backend masuk frontend:\n${[...leaked].join("\n")}`,
  );
console.log(
  `Batas frontend lulus: ${traces.length} trace build tanpa mysql2, argon2, atau nodemailer.`,
);

// Komponen browser yang mengimpor modul Node.js (misalnya node:crypto) membuat
// Next.js menyertakan tiruannya, lebih dari 100 KB, tanpa peringatan apa pun.
const chunks = path.join(directory, "static/chunks");
const heavy = [];
for (const entry of await readdir(chunks, {
  recursive: true,
  withFileTypes: true,
})) {
  if (!entry.isFile() || !entry.name.endsWith(".js")) continue;
  const target = path.join(entry.parentPath, entry.name);
  if ((await readFile(target, "utf8")).includes("secp256k1"))
    heavy.push(entry.name);
}
if (heavy.length)
  throw new Error(
    `Modul node:crypto masuk ke berkas browser: ${heavy.join(", ")}. Pindahkan bagian yang dipakai komponen browser ke modul tanpa modul Node.js.`,
  );
console.log("Berkas browser lulus: tidak ada tiruan node:crypto.");

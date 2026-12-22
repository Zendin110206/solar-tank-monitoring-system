// Kunci dan tanda tangan untuk pembaruan program firmware v2 lewat jaringan lokal (OTA).
//
//   node scripts/firmware-sign.mjs buat-kunci <folder-di-luar-repositori>
//   node scripts/firmware-sign.mjs tandatangani --kunci-privat <private.key> <program.bin>
//   node scripts/firmware-sign.mjs periksa --kunci-publik <public.key> <program.bin.signed>
//
// Bukti cara kerjanya (runSigningProof) ikut dijalankan `pnpm firmware:test`.
//
// Firmware v2 yang dikompilasi dengan public.key di folder sketsanya hanya mau
// menerima program OTA yang ditandatangani private.key pasangannya. Format
// tanda tangan sama dengan alat bawaan core ESP8266 (tools/signing.py):
//
//   [isi program][tanda tangan RSA PKCS#1 v1.5 atas SHA-256 isi program][panjang tanda tangan, 4 byte little-endian]
//
// dan pemeriksaannya meniru Updater.cpp di core: panjang di 4 byte terakhir harus
// sama dengan panjang kunci, lalu tanda tangan harus cocok dengan isi program.
//
// private.key adalah rahasia. Jangan pernah disimpan di repositori, dikirim
// lewat chat, atau ditinggal di laptop teknisi. Lihat docs/id/firmware-v2-signing.md bagian
// "Pemegang kunci".

import {
  constants,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  sign,
  verify,
} from "node:crypto";
import { spawnSync } from "node:child_process";
import {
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

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SIGNATURE_LENGTH_BYTES = 4;
export const KEY_BITS = 2048; // sama dengan contoh di dokumentasi core ESP8266

export function makeKeyPair() {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", {
    modulusLength: KEY_BITS,
  });
  return {
    publicPem: publicKey.export({ type: "spki", format: "pem" }),
    privatePem: privateKey.export({ type: "pkcs8", format: "pem" }),
  };
}

// Panjang tanda tangan RSA = panjang modulus kunci dalam byte.
function signatureLengthFor(publicKey) {
  return publicKey.asymmetricKeyDetails.modulusLength / 8;
}

export function signImage(image, privatePem) {
  const key = createPrivateKey(privatePem);
  if (key.asymmetricKeyType !== "rsa") {
    throw new Error("Kunci privat harus RSA.");
  }
  const signature = sign("sha256", image, {
    key,
    padding: constants.RSA_PKCS1_PADDING,
  });
  const length = Buffer.alloc(SIGNATURE_LENGTH_BYTES);
  length.writeUInt32LE(signature.length);
  return Buffer.concat([image, signature, length]);
}

// Meniru UpdaterClass::end(): hasil { ok, reason }.
export function verifySignedImage(signedImage, publicPem) {
  const key = createPublicKey(publicPem);
  const expected = signatureLengthFor(key);
  if (signedImage.length < expected + SIGNATURE_LENGTH_BYTES) {
    return {
      ok: false,
      reason: "berkas terlalu kecil untuk memuat tanda tangan",
    };
  }
  const length = signedImage.readUInt32LE(
    signedImage.length - SIGNATURE_LENGTH_BYTES,
  );
  if (length !== expected) {
    return {
      ok: false,
      reason: `panjang tanda tangan ${length} B, seharusnya ${expected} B (program belum ditandatangani?)`,
    };
  }
  const imageEnd = signedImage.length - SIGNATURE_LENGTH_BYTES - length;
  const image = signedImage.subarray(0, imageEnd);
  const signature = signedImage.subarray(
    imageEnd,
    signedImage.length - SIGNATURE_LENGTH_BYTES,
  );
  const ok = verify(
    "sha256",
    image,
    { key, padding: constants.RSA_PKCS1_PADDING },
    signature,
  );
  return ok
    ? { ok: true, reason: "tanda tangan cocok" }
    : { ok: false, reason: "tanda tangan tidak cocok dengan kunci publik" };
}

/* ---------------- Bukti tanpa alat ---------------- */

// Menandatangani "program" buatan lalu memeriksanya dengan aturan Updater.cpp.
// Membuktikan cara kerja di komputer, bukan bukti bahwa ESP8266 berperilaku sama.
export function runSigningProof() {
  let checks = 0;
  let failures = 0;
  const check = (ok, message) => {
    checks++;
    if (!ok) {
      failures++;
      console.log(`GAGAL  ${message}`);
    }
  };
  const owner = makeKeyPair();
  const stranger = makeKeyPair();
  const image = Buffer.alloc(300_000);
  for (let i = 0; i < image.length; i++) image[i] = (i * 31 + 7) & 0xff;

  const signed = signImage(image, owner.privatePem);
  check(
    signed.length === image.length + KEY_BITS / 8 + SIGNATURE_LENGTH_BYTES,
    "ukuran program bertanda tangan",
  );
  check(
    verifySignedImage(signed, owner.publicPem).ok,
    "program bertanda tangan harus diterima",
  );

  const tamperedImage = Buffer.from(signed);
  tamperedImage[1000] ^= 0x01;
  check(
    !verifySignedImage(tamperedImage, owner.publicPem).ok,
    "satu byte program diubah harus ditolak",
  );

  const tamperedSignature = Buffer.from(signed);
  tamperedSignature[image.length + 10] ^= 0x01;
  check(
    !verifySignedImage(tamperedSignature, owner.publicPem).ok,
    "satu byte tanda tangan diubah harus ditolak",
  );

  const otherKey = signImage(image, stranger.privatePem);
  check(
    !verifySignedImage(otherKey, owner.publicPem).ok,
    "tanda tangan kunci lain harus ditolak",
  );

  const unsigned = verifySignedImage(image, owner.publicPem);
  check(
    !unsigned.ok && unsigned.reason.includes("panjang"),
    "program tanpa tanda tangan harus ditolak",
  );

  // Program tanpa tanda tangan yang kebetulan berakhir dengan angka 256 tetap ditolak.
  const lookalike = Buffer.concat([
    image,
    Buffer.from([0x00, 0x01, 0x00, 0x00]),
  ]);
  check(
    !verifySignedImage(lookalike, owner.publicPem).ok,
    "program dengan panjang palsu harus ditolak",
  );

  check(
    insideRepository(path.join(root, "kunci")),
    "folder di dalam repositori harus dikenali",
  );
  check(
    !insideRepository(tmpdir()),
    "folder sementara bukan bagian repositori",
  );

  // Format sama dengan alat bawaan core (signing.py memakai "openssl dgst -sha256 -sign").
  const dir = mkdtempSync(path.join(tmpdir(), "ftm-tanda-tangan-"));
  try {
    writeFileSync(path.join(dir, "private.key"), owner.privatePem);
    writeFileSync(path.join(dir, "program.bin"), image);
    const result = spawnSync(
      process.env.OPENSSL || "openssl",
      [
        "dgst",
        "-sha256",
        "-sign",
        "private.key",
        "-out",
        "tanda.bin",
        "program.bin",
      ],
      { cwd: dir, encoding: "utf8" },
    );
    if (result.error || result.status !== 0) {
      check(false, `openssl gagal: ${result.error?.message ?? result.stderr}`);
    } else {
      const opensslSignature = readFileSync(path.join(dir, "tanda.bin"));
      check(
        opensslSignature.equals(
          signed.subarray(image.length, image.length + KEY_BITS / 8),
        ),
        "tanda tangan harus sama persis dengan hasil openssl (format alat bawaan core)",
      );
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  console.log(
    "   program bertanda tangan diterima; program diubah, tanda tangan diubah, kunci lain,",
  );
  console.log(
    "   tanpa tanda tangan, dan panjang palsu ditolak; tanda tangan sama dengan hasil openssl",
  );
  console.log(
    `Bukti tanda tangan OTA: ${checks} pemeriksaan, ${failures} gagal`,
  );
  return failures === 0 ? 0 : 1;
}

/* ---------------- Perintah ---------------- */

export function insideRepository(folder) {
  const relative = path.relative(root, path.resolve(folder));
  return !relative.startsWith("..") && !path.isAbsolute(relative);
}

function option(args, name) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

function makeKeys(folder) {
  if (!folder) throw new Error("Tulis folder tujuan kunci.");
  if (insideRepository(folder)) {
    throw new Error(
      "Folder kunci ada di dalam repositori. Pilih folder lain supaya private.key tidak ikut ter-commit.",
    );
  }
  mkdirSync(folder, { recursive: true });
  const publicPath = path.join(folder, "public.key");
  const privatePath = path.join(folder, "private.key");
  if (existsSync(publicPath) || existsSync(privatePath)) {
    throw new Error(
      "public.key atau private.key sudah ada di folder itu. Tidak ditimpa.",
    );
  }
  const pair = makeKeyPair();
  writeFileSync(privatePath, pair.privatePem, { mode: 0o600 });
  writeFileSync(publicPath, pair.publicPem);
  console.log(`Kunci RSA ${KEY_BITS} bit dibuat:`);
  console.log(`  ${publicPath}   (boleh dibagikan; disalin ke folder sketsa)`);
  console.log(
    `  ${privatePath}  (RAHASIA; simpan di tempat aman, jangan dibagikan)`,
  );
}

function signFile(args) {
  const keyPath = option(args, "--kunci-privat");
  const binary = args.at(-1);
  if (!keyPath || !binary || binary === keyPath) {
    throw new Error(
      "Pakai: tandatangani --kunci-privat <private.key> <program.bin>",
    );
  }
  const signed = signImage(readFileSync(binary), readFileSync(keyPath, "utf8"));
  const output = `${binary}.signed`;
  writeFileSync(output, signed);
  console.log(`Program bertanda tangan: ${output}`);
}

function checkFile(args) {
  const keyPath = option(args, "--kunci-publik");
  const binary = args.at(-1);
  if (!keyPath || !binary || binary === keyPath) {
    throw new Error(
      "Pakai: periksa --kunci-publik <public.key> <program.bin.signed>",
    );
  }
  const result = verifySignedImage(
    readFileSync(binary),
    readFileSync(keyPath, "utf8"),
  );
  console.log(
    result.ok ? `DITERIMA: ${result.reason}` : `DITOLAK: ${result.reason}`,
  );
  return result.ok ? 0 : 1;
}

function main(args) {
  const [command, ...rest] = args;
  try {
    if (command === "buat-kunci") {
      makeKeys(rest[0]);
      return 0;
    }
    if (command === "tandatangani") {
      signFile(rest);
      return 0;
    }
    if (command === "periksa") return checkFile(rest);
    console.error(
      "Perintah: buat-kunci <folder> | tandatangani --kunci-privat <berkas> <program.bin> | " +
        "periksa --kunci-publik <berkas> <program.bin.signed>",
    );
    return 1;
  } catch (error) {
    console.error(error.message);
    return 1;
  }
}

const calledDirectly =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (calledDirectly) process.exitCode = main(process.argv.slice(2));

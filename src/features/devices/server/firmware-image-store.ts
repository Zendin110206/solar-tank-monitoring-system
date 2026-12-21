import "server-only";

import {
  constants,
  createHash,
  createPublicKey,
  randomBytes,
  verify,
  type KeyObject,
} from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

import { serverEnv } from "@/lib/config/server-env";
import {
  decryptFirmwarePackage,
  encryptFirmwarePackage,
} from "./firmware-package";

// Penyimpanan image firmware untuk pembaruan jarak jauh.
//
// - Image khusus satu perangkat dan berisi kunci perangkat (firmware v2
//   mengompilasi identitas ke dalam program), jadi berkasnya disimpan
//   terenkripsi AES-256-GCM dengan kunci yang sama dengan paket firmware.
// - Folder diatur FTM_FIRMWARE_IMAGE_DIR, di luar repositori.
// - Server hanya memegang kunci PUBLIK untuk memeriksa tanda tangan. Kunci
//   privat tetap di komputer pengembang (scripts/firmware-sign.mjs).

const DEFAULT_MAX_BYTES = 1024 * 1024;
const MIN_MAX_BYTES = 64 * 1024;
const LIMIT_MAX_BYTES = 4 * 1024 * 1024;
const SIGNATURE_LENGTH_BYTES = 4;
// Byte pertama image aplikasi ESP8266 (format esptool).
const ESP_IMAGE_MAGIC = 0xe9;
const FILE_MAGIC = Buffer.from("FTMIMG1\n", "ascii");
const IV_BYTES = 12;
const TAG_BYTES = 16;
const STORAGE_NAME_PATTERN = /^img_[A-Za-z0-9_-]{24}\.bin$/;

export class FirmwareImageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FirmwareImageError";
  }
}

export function getFirmwareImageMaxBytes(): number {
  const configured = serverEnv.FTM_FIRMWARE_IMAGE_MAX_BYTES?.trim();
  if (!configured) return DEFAULT_MAX_BYTES;
  const value = Number(configured);
  if (
    !Number.isInteger(value) ||
    value < MIN_MAX_BYTES ||
    value > LIMIT_MAX_BYTES
  ) {
    throw new FirmwareImageError(
      "FTM_FIRMWARE_IMAGE_MAX_BYTES harus 65536 sampai 4194304.",
    );
  }
  return value;
}

// null = kunci publik belum diatur: pembaruan program jarak jauh mati.
export function getFirmwareSigningPublicKey(): KeyObject | null {
  const configured = serverEnv.FTM_FIRMWARE_SIGNING_PUBLIC_KEY?.trim();
  if (!configured) return null;
  let key: KeyObject;
  try {
    key = createPublicKey(configured.replaceAll("\\n", "\n"));
  } catch {
    throw new FirmwareImageError(
      "FTM_FIRMWARE_SIGNING_PUBLIC_KEY bukan kunci publik PEM yang valid.",
    );
  }
  if (key.asymmetricKeyType !== "rsa") {
    throw new FirmwareImageError(
      "FTM_FIRMWARE_SIGNING_PUBLIC_KEY harus kunci RSA.",
    );
  }
  return key;
}

// Teks PEM kunci publik untuk paket firmware (berkas public.key di sketsa).
export function getFirmwareSigningPublicKeyPem(): string | null {
  const key = getFirmwareSigningPublicKey();
  return key ? String(key.export({ type: "spki", format: "pem" })) : null;
}

function getImageDirectory(): string {
  const configured = serverEnv.FTM_FIRMWARE_IMAGE_DIR?.trim();
  if (!configured || !path.isAbsolute(configured)) {
    throw new FirmwareImageError(
      "Folder image firmware (FTM_FIRMWARE_IMAGE_DIR) belum diatur.",
    );
  }
  return configured;
}

// Pemeriksaan tanda tangan yang SAMA dengan Updater.cpp di core ESP8266 dan
// verifySignedImage() di scripts/firmware-sign.mjs:
// [program][tanda tangan RSA PKCS#1 v1.5 atas SHA-256 program][panjang 4 byte LE].
export function verifyFirmwareImageSignature(
  signedImage: Buffer,
  publicKey: KeyObject,
): boolean {
  const modulusBits = publicKey.asymmetricKeyDetails?.modulusLength ?? 0;
  const expected = modulusBits / 8;
  if (expected <= 0 || signedImage.length < expected + SIGNATURE_LENGTH_BYTES)
    return false;
  const length = signedImage.readUInt32LE(
    signedImage.length - SIGNATURE_LENGTH_BYTES,
  );
  if (length !== expected) return false;
  const imageEnd = signedImage.length - SIGNATURE_LENGTH_BYTES - length;
  return verify(
    "sha256",
    signedImage.subarray(0, imageEnd),
    { key: publicKey, padding: constants.RSA_PKCS1_PADDING },
    signedImage.subarray(imageEnd, signedImage.length - SIGNATURE_LENGTH_BYTES),
  );
}

export function sha256Hex(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

export function looksLikeEsp8266Image(image: Buffer): boolean {
  return image.length > 0 && image[0] === ESP_IMAGE_MAGIC;
}

// Menulis image terenkripsi ke berkas sementara lalu mengganti namanya, jadi
// berkas dengan nama akhir selalu utuh. Hasilnya nama berkas (bukan jalur).
export async function storeFirmwareImage(image: Buffer): Promise<string> {
  const directory = getImageDirectory();
  await mkdir(directory, { recursive: true });
  const storageName = `img_${randomBytes(18).toString("base64url")}.bin`;
  const encrypted = encryptFirmwarePackage(image);
  const content = Buffer.concat([
    FILE_MAGIC,
    encrypted.iv,
    encrypted.authTag,
    encrypted.ciphertext,
  ]);
  const finalPath = path.join(directory, storageName);
  const temporaryPath = `${finalPath}.tmp`;
  await writeFile(temporaryPath, content, { flag: "wx" });
  try {
    await rename(temporaryPath, finalPath);
  } catch (error) {
    await rm(temporaryPath, { force: true });
    throw error;
  }
  return storageName;
}

function resolveStoragePath(storageName: string): string {
  if (!STORAGE_NAME_PATTERN.test(storageName)) {
    throw new FirmwareImageError("Nama berkas image tidak valid.");
  }
  return path.join(getImageDirectory(), storageName);
}

export async function readFirmwareImage(storageName: string): Promise<Buffer> {
  const content = await readFile(resolveStoragePath(storageName));
  const headerBytes = FILE_MAGIC.length + IV_BYTES + TAG_BYTES;
  if (
    content.length <= headerBytes ||
    !content.subarray(0, FILE_MAGIC.length).equals(FILE_MAGIC)
  ) {
    throw new FirmwareImageError("Berkas image rusak.");
  }
  const ivStart = FILE_MAGIC.length;
  const tagStart = ivStart + IV_BYTES;
  return decryptFirmwarePackage({
    iv: content.subarray(ivStart, tagStart),
    authTag: content.subarray(tagStart, headerBytes),
    ciphertext: content.subarray(headerBytes),
  });
}

export async function deleteFirmwareImage(storageName: string): Promise<void> {
  await rm(resolveStoragePath(storageName), { force: true });
}

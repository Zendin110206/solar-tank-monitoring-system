import "server-only";

import { createPublicKey, type KeyObject } from "node:crypto";

import { serverEnv } from "@/lib/config/server-env";

// Kunci PUBLIK tanda tangan firmware (FTM_FIRMWARE_SIGNING_PUBLIC_KEY). Dipakai
// untuk memeriksa program pembaruan yang didaftarkan dan untuk berkas
// public.key di paket firmware v2. Kunci privat tidak pernah ada di server.

export class FirmwareSigningKeyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FirmwareSigningKeyError";
  }
}

// null = kunci publik belum diatur: pembaruan program jarak jauh mati.
export function getFirmwareSigningPublicKey(): KeyObject | null {
  const configured = serverEnv.FTM_FIRMWARE_SIGNING_PUBLIC_KEY?.trim();
  if (!configured) return null;
  let key: KeyObject;
  try {
    key = createPublicKey(configured.replaceAll("\\n", "\n"));
  } catch {
    throw new FirmwareSigningKeyError(
      "FTM_FIRMWARE_SIGNING_PUBLIC_KEY bukan kunci publik PEM yang valid.",
    );
  }
  if (key.asymmetricKeyType !== "rsa") {
    throw new FirmwareSigningKeyError(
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

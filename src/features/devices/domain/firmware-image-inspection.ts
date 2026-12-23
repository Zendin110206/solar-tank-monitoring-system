import {
  findTargetStampsInText,
  TARGET_STAMP_KIND_UPDATE,
} from "./remote-maintenance";

export type InspectedFirmwareImage = {
  deviceCode: string;
  release: string;
  sha256: string;
  sizeBytes: number;
};

export type FirmwareImageInspection =
  { image: InspectedFirmwareImage; ok: true } | { ok: false; problem: string };

// Membaca berkas pembaruan di browser sebelum dikirim: versi dan tujuannya dari
// cap di dalam program, sidiknya dari isi berkas. Ini hanya bantuan untuk admin;
// pemeriksaan yang menentukan tetap di server dan di alat.
export async function inspectFirmwareImage(
  bytes: Uint8Array<ArrayBuffer>,
  deviceCode: string,
): Promise<FirmwareImageInspection> {
  const stamps = findTargetStampsInText(
    new TextDecoder("latin1").decode(bytes),
  );
  const [stamp] = stamps;

  if (!stamp || stamps.length !== 1) {
    return {
      ok: false,
      problem: "Berkas ini bukan program pembaruan FTM. Pilih berkas lain.",
    };
  }

  if (stamp.kind !== TARGET_STAMP_KIND_UPDATE) {
    return {
      ok: false,
      problem:
        "Ini program untuk kabel USB. Minta berkas pembaruan (.bin.signed) kepada pengembang.",
    };
  }

  if (stamp.deviceCode !== deviceCode) {
    return {
      ok: false,
      problem: `Program ini dibuat untuk alat ${stamp.deviceCode}, bukan untuk ${deviceCode}.`,
    };
  }

  // Hanya tersedia di alamat https dan localhost.
  if (!globalThis.crypto?.subtle) {
    return {
      ok: false,
      problem:
        "Browser tidak bisa menghitung sidik berkas di alamat ini. Buka FTM lewat alamat https.",
    };
  }

  const digest = new Uint8Array(
    await globalThis.crypto.subtle.digest("SHA-256", bytes),
  );

  return {
    image: {
      deviceCode: stamp.deviceCode,
      release: stamp.release,
      sha256: Array.from(digest, (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join(""),
      sizeBytes: bytes.length,
    },
    ok: true,
  };
}

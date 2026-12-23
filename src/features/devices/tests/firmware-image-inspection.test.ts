import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import { inspectFirmwareImage } from "../domain/firmware-image-inspection";
import { buildTargetStamp } from "../domain/remote-maintenance";

const PROFILE = "nodemcu-hcsr04-rectangular-v1";

function image(...stamps: string[]): Uint8Array<ArrayBuffer> {
  // Byte 0x80 sampai 0xFF di sekitar cap: isinya program, bukan teks.
  const noise = Buffer.from(Array.from({ length: 256 }, (_, byte) => byte));
  return Uint8Array.from(
    Buffer.concat([
      Buffer.from([0xe9]),
      noise,
      ...stamps.flatMap((stamp) => [Buffer.from(stamp, "ascii"), noise]),
    ]),
  );
}

const stamp = (deviceCode: string, kind: "update" | "usb" = "update") =>
  buildTargetStamp({
    deviceCode,
    hardwareProfileCode: PROFILE,
    kind,
    release: "2.3.1",
  });

describe("membaca berkas pembaruan di browser", () => {
  it("mengambil versi, tujuan, dan SHA-256 dari berkasnya", async () => {
    const bytes = image(stamp("sto-contoh-01"));

    expect(await inspectFirmwareImage(bytes, "sto-contoh-01")).toEqual({
      image: {
        deviceCode: "sto-contoh-01",
        release: "2.3.1",
        sha256: createHash("sha256").update(bytes).digest("hex"),
        sizeBytes: bytes.length,
      },
      ok: true,
    });
  });

  it.each([
    ["bukan program FTM", image(), "bukan program pembaruan FTM"],
    [
      "dua cap di satu berkas",
      image(stamp("sto-contoh-01"), stamp("sto-contoh-01")),
      "bukan program pembaruan FTM",
    ],
    [
      "program kabel USB",
      image(stamp("sto-contoh-01", "usb")),
      "untuk kabel USB",
    ],
    [
      "program alat lain",
      image(stamp("sto-lain-01")),
      "dibuat untuk alat sto-lain-01, bukan untuk sto-contoh-01",
    ],
  ])("menolak %s sebelum dikirim", async (_name, bytes, reason) => {
    const result = await inspectFirmwareImage(bytes, "sto-contoh-01");

    expect(result.ok).toBe(false);
    expect(!result.ok && result.problem).toContain(reason);
  });
});

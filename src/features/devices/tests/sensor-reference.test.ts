import { describe, expect, it } from "vitest";

import { checkSensorReference } from "../domain/sensor-reference";

const rectangular = { tankShape: "rectangular", heightCm: 60 } as const;
const cylinder = { tankShape: "horizontal-cylinder", diameterCm: 100 } as const;

describe("acuan sensor (jarak sensor ke garis penuh)", () => {
  it.each([undefined, null, 0, -5, Number.NaN, Number.POSITIVE_INFINITY])(
    "menolak %s: angkanya wajib diisi",
    (sensorMountHeightCm) => {
      expect(
        checkSensorReference({ ...rectangular, sensorMountHeightCm }),
      ).toMatchObject({
        status: "invalid",
        message: expect.stringContaining("wajib diisi"),
      });
    },
  );

  it("menolak jarak yang tidak bisa diukur sensor", () => {
    expect(
      checkSensorReference({ ...rectangular, sensorMountHeightCm: 1.9 }),
    ).toMatchObject({
      status: "invalid",
      message: expect.stringContaining("minimal 2 cm"),
    });
    expect(
      checkSensorReference({ ...rectangular, sensorMountHeightCm: 2 }),
    ).toEqual({ status: "ok" });
  });

  it("menolak angka yang sama atau lebih besar dari tinggi tangki", () => {
    for (const sensorMountHeightCm of [60, 65.5]) {
      expect(
        checkSensorReference({ ...rectangular, sensorMountHeightCm }),
      ).toMatchObject({
        status: "invalid",
        message: expect.stringContaining("bukan sampai dasar tangki"),
      });
    }
    expect(
      checkSensorReference({ ...rectangular, sensorMountHeightCm: 65.5 }),
    ).toMatchObject({ message: expect.stringContaining("65,5 cm") });
    // Untuk silinder, tingginya sama dengan diameternya.
    expect(
      checkSensorReference({ ...cylinder, sensorMountHeightCm: 100 }).status,
    ).toBe("invalid");
  });

  it("meminta pemeriksaan mulai setengah tinggi tangki", () => {
    expect(
      checkSensorReference({ ...rectangular, sensorMountHeightCm: 29.9 }),
    ).toEqual({ status: "ok" });
    expect(
      checkSensorReference({ ...rectangular, sensorMountHeightCm: 30 }),
    ).toMatchObject({
      status: "review",
      message: expect.stringContaining("terlihat besar"),
    });
    expect(
      checkSensorReference({ ...cylinder, sensorMountHeightCm: 92 }).status,
    ).toBe("review");
  });

  it("tidak menebak bila ukuran tangki belum diisi", () => {
    expect(
      checkSensorReference({
        tankShape: "rectangular",
        heightCm: null,
        sensorMountHeightCm: 250,
      }),
    ).toEqual({ status: "ok" });
  });
});

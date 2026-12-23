import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { mockTanks } from "../data/mock-tanks";
import { normalizeCatPayload } from "../domain/normalize-reading";
import { findUnusualReading } from "../domain/unusual-reading";

// Garis penuh tangki contoh ini 10 cm dari sensornya.
const tank = mockTanks.find((item) => item.id === "tank-tph-main")!;

const FIRMWARE_MESSAGE = readFileSync(
  path.join(process.cwd(), "firmware/tests/fixtures/payload-v2-contoh.txt"),
  "utf8",
);

function read(payload: Record<string, unknown>) {
  const reading = normalizeCatPayload({ payload, tank });

  return { reading, unusual: findUnusualReading(reading, tank) };
}

// Pesan asli firmware FTM. Alatnya mengurangkan jarak ke garis penuh dari ukuran
// asli sensornya, dan hasil minus dijadikan 0.
function firmwareMessage({ fullLine = 10, measured }: Record<string, number>) {
  const message = JSON.parse(FIRMWARE_MESSAGE);
  const distance = Math.max(0, measured - fullLine);

  message.tank.sensor_mount_height_cm = fullLine;
  message.raw = { distance_raw_cm: measured, distance_cm: distance };

  return {
    ...message,
    dist: distance,
    dist_cm: distance,
    distance,
    distance_cm: distance,
    h_cm: undefined,
    local_H_cm: undefined,
    percent: undefined,
    sensor_mount_height_cm: fullLine,
    volume: undefined,
  };
}

describe("bacaan tidak wajar", () => {
  it.each([
    ["0", { distance: 0 }],
    ["minus", { distance: -5 }],
    ["sedikit minus", { distance: -0.4 }],
    ["yang tidak dikirim", {}],
    ["yang bukan angka", { distance: "abc" }],
  ])(
    "menandai jarak %s, yang tersimpan sebagai 0 cm dan terhitung penuh",
    (_, payload) => {
      const { reading, unusual } = read(payload);

      expect(reading).toMatchObject({ fillPercent: 100, sensorDistanceCm: 0 });
      expect(unusual).toEqual({
        fullLineDistanceCm: 10,
        measuredDistanceCm: null,
      });
    },
  );

  it.each([0.1, 40, 150])("tidak menandai bacaan biasa: %s cm", (distance) => {
    expect(read({ distance }).unusual).toBeNull();
  });

  it.each([10, 9.6, 7])(
    "tidak menandai tangki yang sungguh penuh: 0 cm, sensor mengukur %s cm",
    (measured) => {
      const { reading, unusual } = read(firmwareMessage({ measured }));

      expect(reading).toMatchObject({ fillPercent: 100, sensorDistanceCm: 0 });
      expect(unusual).toBeNull();
    },
  );

  it.each([6.9, 2.6])(
    "menandai 0 cm dari pantulan yang terlalu dekat ke sensor: %s cm",
    (measured) => {
      expect(read(firmwareMessage({ measured })).unusual).toEqual({
        fullLineDistanceCm: 10,
        measuredDistanceCm: measured,
      });
    },
  );

  it("menandai 0 cm bila ukuran aslinya justru jauh di bawah garis penuh", () => {
    expect(
      read({ distance: 0, raw: { distance_raw_cm: 80 } }).unusual,
    ).toMatchObject({ measuredDistanceCm: 80 });
  });

  it("mendahulukan garis penuh yang dipakai alat, lalu yang tercatat di FTM", () => {
    // Alat ini masih memakai 60 cm, jadi 0 cm-nya dihitung dari angka itu.
    expect(
      read(firmwareMessage({ fullLine: 60, measured: 58 })).unusual,
    ).toBeNull();
    expect(
      read(firmwareMessage({ fullLine: 60, measured: 35 })).unusual,
    ).toEqual({ fullLineDistanceCm: 60, measuredDistanceCm: 35 });

    // Pesan ini tidak menyebut garis penuhnya.
    expect(
      read({ distance: 0, raw: { distance_raw_cm: 9 } }).unusual,
    ).toBeNull();
  });

  it("menandai 0 cm di riwayat, yang tidak menyimpan isi pesannya", () => {
    expect(findUnusualReading({ sensorDistanceCm: 0 }, tank)).toEqual({
      fullLineDistanceCm: 10,
      measuredDistanceCm: null,
    });
  });
});

import type { Reading, Tank } from "../types/monitoring";
import {
  extractPayloadTankConfig,
  pickPayloadNumber,
} from "./reading-tank-config";

// Bacaan tidak wajar: jarak sensor tersimpan 0 cm atau kurang, tanpa bukti bahwa
// sensornya melihat solar di garis penuh. Server menyimpan jarak 0, jarak minus,
// dan pesan tanpa jarak sebagai 0 cm yang sama, lalu isinya terhitung penuh. Bila
// ditampilkan begitu saja, tidak ada yang akan mengisi tangki itu.
//
// Tangki yang sungguh penuh juga mengirim 0 cm: firmware FTM mengurangkan jarak
// sensor ke garis penuh dari ukuran aslinya, dan hasil minus dijadikan 0. Ukuran
// aslinya ikut dikirim, jadi di situ bedanya: pada tangki yang sungguh penuh,
// pantulannya datang dari sekitar garis penuh.

// Selisih yang masih wajar dari ketelitian sensor dan dari mengukur dengan meteran.
const FULL_LINE_TOLERANCE_CM = 3;

export const UNUSUAL_READING_TEXT = {
  advice: "Periksa sensor di lokasi.",
  history: "Termasuk bacaan yang tidak wajar.",
  label: "Bacaan tidak wajar",
  level: "Isi belum diketahui",
  note: "Bacaan tidak wajar, isi belum diketahui. Periksa sensor di lokasi.",
} as const;

export type UnusualReading = {
  // Jarak dari sensor ke garis penuh.
  fullLineDistanceCm: number;
  // Ukuran asli dari sensor ke pantulannya; null bila alat tidak mengirimnya.
  measuredDistanceCm: number | null;
};

export function findUnusualReading(
  reading: Pick<Reading, "rawPayload" | "sensorDistanceCm">,
  tank: Pick<Tank, "sensorMountHeightCm">,
): UnusualReading | null {
  if (reading.sensorDistanceCm > 0) {
    return null;
  }

  const measuredDistanceCm = pickPayloadNumber(reading.rawPayload, [
    "raw.distance_raw_cm",
    "distance_raw_cm",
  ]);
  // Angka yang dipakai alatnya sendiri didahulukan, karena dari situ 0-nya berasal.
  const fullLineDistanceCm =
    extractPayloadTankConfig(reading.rawPayload)?.sensorMountHeightCm ??
    tank.sensorMountHeightCm;
  const isAtFullLine =
    measuredDistanceCm !== null &&
    Math.abs(measuredDistanceCm - fullLineDistanceCm) <= FULL_LINE_TOLERANCE_CM;

  return isAtFullLine ? null : { fullLineDistanceCm, measuredDistanceCm };
}

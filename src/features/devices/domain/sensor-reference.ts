import type { TankShape } from "@/features/monitoring/types/monitoring";

// Acuan sensor (kolom sensorMountHeightCm) = jarak dari sensor ke garis penuh,
// yaitu permukaan solar saat tangki penuh, dalam cm. Firmware mengurangkan angka
// ini dari jarak yang diukurnya. Bila yang diisi tinggi tangki, tangki kosong
// tampil hampir penuh. Aturan ini dipakai formulir, server, dan halaman admin.

// Firmware mengabaikan gema dari jarak yang lebih dekat dari 2 cm.
export const MIN_SENSOR_REFERENCE_CM = 2;

// Mulai setengah tinggi tangki, angkanya mungkin diukur sampai dasar tangki.
const REVIEW_FROM_TANK_HEIGHT_RATIO = 0.5;

export type SensorReferenceInput = {
  diameterCm?: number | null;
  heightCm?: number | null;
  sensorMountHeightCm?: number | null;
  tankShape: TankShape;
};

export type SensorReferenceCheck =
  | { status: "ok" }
  // invalid = tidak mungkin benar, ditolak. review = mungkin salah, tanyakan.
  | { status: "invalid" | "review"; message: string };

function formatCm(value: number): string {
  return `${String(value).replace(".", ",")} cm`;
}

export function checkSensorReference({
  diameterCm,
  heightCm,
  sensorMountHeightCm: referenceCm,
  tankShape,
}: SensorReferenceInput): SensorReferenceCheck {
  if (
    typeof referenceCm !== "number" ||
    !Number.isFinite(referenceCm) ||
    referenceCm <= 0
  ) {
    return {
      status: "invalid",
      message:
        "Jarak sensor ke garis penuh wajib diisi. Ukur dari sensor ke permukaan solar saat tangki penuh, misalnya 10 cm.",
    };
  }

  if (referenceCm < MIN_SENSOR_REFERENCE_CM) {
    return {
      status: "invalid",
      message: `Jarak sensor ke garis penuh minimal ${formatCm(MIN_SENSOR_REFERENCE_CM)}, karena alat tidak bisa mengukur yang lebih dekat. Pasang sensornya lebih tinggi, lalu ukur lagi.`,
    };
  }

  const tankHeightCm = tankShape === "rectangular" ? heightCm : diameterCm;

  // Ukuran tangki yang kosong punya pesannya sendiri.
  if (!tankHeightCm || tankHeightCm <= 0) {
    return { status: "ok" };
  }

  if (referenceCm >= tankHeightCm) {
    return {
      status: "invalid",
      message: `Jarak sensor ke garis penuh ${formatCm(referenceCm)} tidak mungkin benar untuk tangki setinggi ${formatCm(tankHeightCm)}. Ukur dari sensor ke permukaan solar saat tangki penuh, bukan sampai dasar tangki.`,
    };
  }

  if (referenceCm >= tankHeightCm * REVIEW_FROM_TANK_HEIGHT_RATIO) {
    return {
      status: "review",
      message: `Jarak sensor ke garis penuh ${formatCm(referenceCm)} terlihat besar untuk tangki setinggi ${formatCm(tankHeightCm)}. Pastikan tidak diukur sampai dasar tangki. Bila terlalu besar, isi tangki tampil lebih banyak dari yang sebenarnya.`,
    };
  }

  return { status: "ok" };
}

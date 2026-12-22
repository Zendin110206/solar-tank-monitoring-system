import type {
  LoadPowerUnit,
  NormalizedDeviceRequestDraft,
} from "@/features/monitoring/types/monitoring";
import { roundTo } from "@/features/monitoring/domain/number";

// Rumus kapasitas dan konsumsi genset. Dipakai server saat menyimpan pengajuan
// dan formulir saat menampilkan hasilnya, supaya angkanya selalu sama.
const GENSET_LOAD_LITER_PER_KWH = 0.21;

export const LOAD_UNIT_LABELS: Record<LoadPowerUnit, string> = {
  kva: "kVA",
  kw: "kW",
};

function calculateRectangularCapacityLiter({
  heightCm,
  lengthCm,
  widthCm,
}: {
  heightCm?: number;
  lengthCm?: number;
  widthCm?: number;
}): number | null {
  if (!heightCm || !lengthCm || !widthCm) {
    return null;
  }

  return roundTo((heightCm * lengthCm * widthCm) / 1000, 2);
}

function calculateHorizontalCylinderCapacityLiter({
  diameterCm,
  lengthCm,
}: {
  diameterCm?: number;
  lengthCm?: number;
}): number | null {
  if (!diameterCm || !lengthCm) {
    return null;
  }

  const radiusCm = diameterCm / 2;
  return roundTo((Math.PI * radiusCm * radiusCm * lengthCm) / 1000, 2);
}

export function calculateDeviceRequestCapacityLiter(
  draft: Pick<
    NormalizedDeviceRequestDraft,
    "diameterCm" | "heightCm" | "lengthCm" | "tankShape" | "widthCm"
  >,
): number | null {
  if (draft.tankShape === "rectangular") {
    return calculateRectangularCapacityLiter(draft);
  }

  return calculateHorizontalCylinderCapacityLiter(draft);
}

export function calculateOperationalLoadKw({
  cosPhi,
  loadUnit,
  loadValue,
}: {
  cosPhi: number;
  loadUnit: LoadPowerUnit;
  loadValue: number;
}): number {
  return roundTo(loadUnit === "kva" ? loadValue * cosPhi : loadValue, 2);
}

export function calculateOperationalConsumptionLiterPerHour({
  cosPhi,
  dieselEngineCapacityKva,
  loadUnit,
  loadValue,
}: {
  cosPhi: number;
  dieselEngineCapacityKva: number;
  loadUnit: LoadPowerUnit;
  loadValue: number;
}): number {
  const effectiveLoadKw = calculateOperationalLoadKw({
    cosPhi,
    loadUnit,
    loadValue,
  });
  const engineCapacityKw = dieselEngineCapacityKva * cosPhi;

  if (engineCapacityKw <= 0) {
    return 0;
  }

  const loadRatio = effectiveLoadKw / engineCapacityKw;
  const loadConsumption =
    dieselEngineCapacityKva * loadRatio * GENSET_LOAD_LITER_PER_KWH;

  return roundTo(Math.max(0, loadConsumption), 2);
}

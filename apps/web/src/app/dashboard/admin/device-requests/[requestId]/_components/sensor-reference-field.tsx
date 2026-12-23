"use client";

import { useId, useState } from "react";

import { NumberField } from "@/components/ui/form-fields";
import { SensorReferenceNote } from "@/features/devices/components/sensor-reference-note";
import {
  checkSensorReference,
  MIN_SENSOR_REFERENCE_CM,
  type SensorReferenceInput,
} from "@/features/devices/domain/sensor-reference";
import { formatNumber } from "@/lib/format";

export type TankForSensorReference = Omit<
  SensorReferenceInput,
  "sensorMountHeightCm"
> & {
  // Jarak sensor yang dipakai FTM sekarang.
  currentCm: number;
  // Jarak sensor di paket yang menunggu dipasang; null bila tidak ada.
  waitingCm: number | null;
};

// Jarak sensor untuk paket yang akan dibuat. Dimulai dari angka di paket yang
// menunggu, atau dari angka sekarang. Angka yang tidak mungkin benar tidak diisikan
// lagi, supaya admin memasukkan hasil ukur yang baru.
export function SensorReferenceField({
  tank,
}: {
  tank: TankForSensorReference;
}) {
  const noteId = useId();
  const check = (value: number) =>
    checkSensorReference({ ...tank, sensorMountHeightCm: value });
  const [value, setValue] = useState(() => {
    const startCm = tank.waitingCm ?? tank.currentCm;
    return check(startCm).status === "invalid" ? "" : String(startCm);
  });
  const result = value ? check(Number(value)) : null;
  const current = `${formatNumber(tank.currentCm, 2)} cm`;

  return (
    <div className="grid gap-1.5">
      <NumberField
        aria-describedby={noteId}
        invalidMessage={result?.status === "invalid" ? result.message : ""}
        label="Jarak sensor ke garis penuh"
        min={MIN_SENSOR_REFERENCE_CM}
        name="sensorMountHeightCm"
        onValueChange={setValue}
        required
        unit="cm"
        value={value}
      />
      <SensorReferenceNote check={result} id={noteId}>
        {value === ""
          ? `Tercatat ${current}. Isi hasil ukur di lokasi: jarak dari sensor ke permukaan solar saat tangki penuh.`
          : Number(value) === tank.currentCm
            ? "Jarak dari sensor ke permukaan solar saat tangki penuh. Ubah hanya bila hasil ukur di lokasi berbeda."
            : `Sekarang ${current}. FTM memakai angka baru begitu alat mengirim dengan firmware barunya.`}
      </SensorReferenceNote>
    </div>
  );
}

import type { ReactNode } from "react";

import type { SensorReferenceCheck } from "../domain/sensor-reference";

const TONE_CLASS: Record<SensorReferenceCheck["status"], string> = {
  invalid: "font-medium text-red-700",
  ok: "text-zinc-600",
  review: "font-medium text-amber-800",
};

// Keterangan kolom jarak sensor ke garis penuh: petunjuk biasa (`children`), atau
// alasan angkanya ditolak atau perlu diperiksa.
export function SensorReferenceNote({
  check,
  children,
  id,
}: {
  // null selama kolomnya kosong.
  check: SensorReferenceCheck | null;
  children: ReactNode;
  id: string;
}) {
  return (
    <p
      aria-live="polite"
      className={`text-sm leading-6 ${TONE_CLASS[check?.status ?? "ok"]}`}
      id={id}
    >
      {check && check.status !== "ok" ? check.message : children}
    </p>
  );
}

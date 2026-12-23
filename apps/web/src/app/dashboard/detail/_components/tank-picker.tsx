"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { FIELD_CLASS } from "@/components/ui/field-class";
import { SelectField } from "@/components/ui/select-field";

// Memilih tangki untuk grafik riwayat. Pilihannya ada di alamat halaman, jadi
// tetap sama setelah penyegaran dan bisa dibagikan.
export function TankPicker({
  options,
  value,
}: {
  options: { label: string; value: string }[];
  value: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <div className="w-full sm:w-64">
      <SelectField
        aria-busy={isPending}
        aria-label="Tangki yang ditampilkan di grafik"
        className={FIELD_CLASS}
        onChange={(event) => {
          const tankId = event.target.value;
          startTransition(() => {
            router.replace(
              `/dashboard/detail?tangki=${encodeURIComponent(tankId)}`,
              { scroll: false },
            );
          });
        }}
        value={value}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </SelectField>
    </div>
  );
}

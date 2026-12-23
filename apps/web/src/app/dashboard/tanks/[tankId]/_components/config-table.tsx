import type {
  TankConfigReview,
  TankConfigSnapshot,
} from "@/features/monitoring/types/monitoring";
import { formatNumber } from "@/lib/format";

const ROWS: readonly {
  key: keyof TankConfigSnapshot;
  label: string;
  unit: string;
}[] = [
  { key: "shape", label: "Bentuk", unit: "" },
  { key: "capacityLiter", label: "Kapasitas", unit: "liter" },
  { key: "lengthCm", label: "Panjang", unit: "cm" },
  { key: "widthCm", label: "Lebar", unit: "cm" },
  { key: "heightCm", label: "Tinggi", unit: "cm" },
  { key: "diameterCm", label: "Diameter", unit: "cm" },
  {
    key: "sensorMountHeightCm",
    label: "Jarak sensor ke garis penuh",
    unit: "cm",
  },
  { key: "consumptionLiterPerHour", label: "Konsumsi", unit: "liter per jam" },
  { key: "lowLevelPercent", label: "Batas rendah", unit: "%" },
  { key: "criticalLevelPercent", label: "Batas kritis", unit: "%" },
];

function formatValue(
  snapshot: TankConfigSnapshot,
  key: keyof TankConfigSnapshot,
  unit: string,
): string {
  const value = snapshot[key];

  if (value === undefined || value === null) {
    return "-";
  }

  if (key === "shape") {
    return value === "rectangular" ? "Balok" : "Silinder horizontal";
  }

  const text = formatNumber(Number(value), 2);
  return unit === "%" ? `${text}%` : `${text} ${unit}`;
}

// Ukuran menurut data FTM, menurut alat, dan yang akhirnya dipakai menghitung.
// Alat yang tidak mengirim ukurannya cukup ditampilkan dengan satu kolom.
export function ConfigTable({ review }: { review: TankConfigReview }) {
  const problemFields = new Set(review.issues.map((issue) => issue.field));
  const columns = review.payloadTankConfig
    ? [
        { label: "Data FTM", snapshot: review.registryTankConfig },
        { label: "Menurut alat", snapshot: review.payloadTankConfig },
        { label: "Yang dipakai", snapshot: review.appliedTankConfig },
      ]
    : [{ label: "Data FTM", snapshot: review.registryTankConfig }];
  const rows = ROWS.filter(({ key }) =>
    columns.some(
      ({ snapshot }) => snapshot[key] !== undefined && snapshot[key] !== null,
    ),
  );

  return (
    <div className="-mx-5 overflow-x-auto">
      <table
        className={`w-full border-collapse text-sm ${columns.length > 1 ? "min-w-[34rem]" : ""}`}
      >
        <thead className="border-y border-zinc-200 bg-zinc-50 text-left text-xs text-zinc-500">
          <tr>
            <th className="py-2.5 pl-5 pr-3 font-semibold" scope="col">
              Ukuran
            </th>
            {columns.map(({ label }) => (
              <th
                className="px-3 py-2.5 font-semibold last:pr-5"
                key={label}
                scope="col"
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100">
          {rows.map(({ key, label, unit }) => (
            <tr
              className={problemFields.has(key) ? "bg-amber-50" : undefined}
              key={key}
            >
              <th
                className="py-2.5 pl-5 pr-3 text-left font-normal text-zinc-600"
                scope="row"
              >
                {label}
              </th>
              {columns.map((column) => (
                <td
                  className="px-3 py-2.5 tabular-nums text-zinc-900 last:pr-5 last:font-medium"
                  key={column.label}
                >
                  {formatValue(column.snapshot, key, unit)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

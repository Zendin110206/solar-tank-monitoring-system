import type { TankShape } from "@/features/monitoring/types/monitoring";

// Potongan samping tangki: menunjukkan jarak mana yang diminta formulir. Angka
// di gambar mengikuti isian; ukuran gambarnya sendiri tidak berubah.
export function SensorReferenceFigure({
  referenceLabel,
  tankHeightLabel,
  tankShape,
}: {
  referenceLabel: string;
  tankHeightLabel: string;
  tankShape: TankShape;
}) {
  const heightName =
    tankShape === "rectangular" ? "Tinggi tangki" : "Diameter tangki";

  return (
    <svg
      aria-label={`Sensor dipasang di atas tangki. Jarak yang diisi adalah dari sensor ke garis penuh, bukan ${heightName.toLowerCase()}.`}
      className="h-auto w-full max-w-[20rem]"
      role="img"
      viewBox="0 0 320 190"
    >
      {tankShape === "rectangular" ? (
        <>
          <rect
            className="fill-amber-100"
            height="106"
            width="130"
            x="22"
            y="74"
          />
          <path
            className="fill-none stroke-zinc-400"
            d="M22 34 V180 H152 V34"
            strokeWidth="2"
          />
        </>
      ) : (
        <>
          <circle className="fill-amber-100" cx="87" cy="127" r="53" />
          <circle
            className="fill-none stroke-zinc-400"
            cx="87"
            cy="127"
            r="53"
            strokeWidth="2"
          />
          <path
            className="fill-none stroke-zinc-400"
            d="M69 78 V34 M105 78 V34"
            strokeWidth="2"
          />
        </>
      )}
      <path className="stroke-zinc-400" d="M14 34 H160" strokeWidth="2" />
      <rect
        className="fill-zinc-800"
        height="12"
        rx="2"
        width="30"
        x="72"
        y="28"
      />

      <path
        className="stroke-zinc-500"
        d="M10 74 H196"
        strokeDasharray="5 4"
        strokeWidth="1.5"
      />
      <text className="fill-zinc-600 text-[13px]" x="202" y="78">
        garis penuh
      </text>

      <path
        className="fill-none stroke-brand-crimson"
        d="M87 44 V70 M83 49 L87 43 L91 49 M83 65 L87 71 L91 65"
        strokeWidth="2"
      />
      <text
        className="fill-brand-crimson text-[13px] font-semibold"
        x="166"
        y="52"
      >
        {referenceLabel}
      </text>
      <path
        className="stroke-brand-crimson/40"
        d="M95 57 L162 49"
        strokeWidth="1"
      />

      <path
        className="fill-none stroke-zinc-400"
        d="M172 78 V178 M168 83 L172 77 L176 83 M168 173 L172 179 L176 173"
        strokeWidth="1.5"
      />
      <text className="fill-zinc-600 text-[13px]" x="184" y="126">
        {heightName}
      </text>
      <text className="fill-zinc-600 text-[13px]" x="184" y="143">
        {tankHeightLabel}
      </text>
    </svg>
  );
}

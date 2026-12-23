import type { LevelStatus, TankShape } from "../types/monitoring";

// Warna isi tangki. Biru tua berarti cukup; kuning dan merah hanya dipakai saat
// isinya memang perlu perhatian.
export const LEVEL_FILL_CLASS: Record<LevelStatus, string> = {
  critical: "fill-red-600",
  low: "fill-amber-500",
  safe: "fill-brand-navy-deep",
  warning: "fill-brand-navy-deep",
};

const VIEW = { height: 72, width: 104 };
const BODY = { height: 60, width: 96, x: 4, y: 8 };

// Gambar kecil tangki dari samping dengan isi sesuai persennya. Tangki yang isinya
// tidak diketahui digambar kosong dengan garis putus-putus.
export function TankLevelGlyph({
  className = "",
  fillPercent,
  hasReading,
  isStale,
  levelStatus,
  shape,
}: {
  className?: string;
  fillPercent: number;
  hasReading: boolean;
  isStale: boolean;
  levelStatus: LevelStatus;
  shape: TankShape;
}) {
  const radius = shape === "rectangular" ? 6 : BODY.height / 2;
  const clipId = `isi-tangki-${shape}`;
  const level = hasReading ? Math.min(100, Math.max(0, fillPercent)) : 0;
  const fillHeight = (BODY.height * level) / 100;

  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox={`0 0 ${VIEW.width} ${VIEW.height}`}
    >
      <defs>
        <clipPath id={clipId}>
          <rect {...BODY} rx={radius} />
        </clipPath>
      </defs>
      <rect
        className="fill-zinc-400"
        height="5"
        rx="1.5"
        width="16"
        x="44"
        y="2"
      />
      <rect {...BODY} className="fill-zinc-100" rx={radius} />
      <g clipPath={`url(#${clipId})`}>
        <rect
          className={`transition-[y,height] duration-700 motion-reduce:transition-none ${
            isStale ? "fill-zinc-300" : LEVEL_FILL_CLASS[levelStatus]
          }`}
          height={fillHeight}
          width={BODY.width}
          x={BODY.x}
          y={BODY.y + BODY.height - fillHeight}
        />
      </g>
      <rect
        {...BODY}
        className="fill-none stroke-zinc-400"
        rx={radius}
        strokeDasharray={hasReading ? undefined : "5 4"}
        strokeWidth="1.5"
      />
    </svg>
  );
}

// Kategori sisa jam genset, dari yang paling mendesak. Satu daftar untuk semua
// halaman tangki; `fromHour` adalah batas bawahnya (termasuk).
export type RuntimeLevel = {
  description: string;
  fromHour: number;
  label: string;
  tone: "critical" | "normal" | "warning";
};

export const RUNTIME_LEVELS: readonly RuntimeLevel[] = [
  {
    description: "Perlu tindakan cepat.",
    fromHour: 0,
    label: "Kritis",
    tone: "critical",
  },
  {
    description: "Mendekati batas bawah, pantau lebih rapat.",
    fromHour: 13,
    label: "Threshold Under",
    tone: "warning",
  },
  {
    description: "Masih di bawah zona ideal.",
    fromHour: 14,
    label: "Under",
    tone: "warning",
  },
  {
    description: "Sudah melewati batas bawah.",
    fromHour: 16,
    label: "Threshold Upper",
    tone: "normal",
  },
  {
    description: "Berada di zona atas yang normal.",
    fromHour: 19,
    label: "Upper",
    tone: "normal",
  },
  {
    description: "Cadangan jauh di atas batas.",
    fromHour: 24,
    label: "Overstock",
    tone: "normal",
  },
];

export function getRuntimeLevel(hours: number): RuntimeLevel {
  return (
    RUNTIME_LEVELS.findLast((level) => hours >= level.fromHour) ??
    RUNTIME_LEVELS[0]!
  );
}

export function formatRuntimeRange(level: RuntimeLevel): string {
  const next = RUNTIME_LEVELS[RUNTIME_LEVELS.indexOf(level) + 1];

  if (!next) {
    return `${level.fromHour} jam ke atas`;
  }

  return level.fromHour === 0
    ? `di bawah ${next.fromHour} jam`
    : `${level.fromHour} sampai ${next.fromHour} jam`;
}

// Letak penunjuk (0 sampai 1) pada skala dengan enam ruas yang sama lebar.
// Ruas terakhir tidak punya batas atas, jadi penunjuknya berhenti di tengahnya.
export function getRuntimeScalePosition(hours: number): number {
  const level = getRuntimeLevel(hours);
  const index = RUNTIME_LEVELS.indexOf(level);
  const next = RUNTIME_LEVELS[index + 1];
  const within = next
    ? Math.max(0, hours - level.fromHour) / (next.fromHour - level.fromHour)
    : 0.5;

  return (index + within) / RUNTIME_LEVELS.length;
}

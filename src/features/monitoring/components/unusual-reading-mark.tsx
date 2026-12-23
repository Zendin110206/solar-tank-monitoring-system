import { TriangleAlert } from "lucide-react";

import { STATUS_BADGE_CLASS } from "@/components/ui/status-tone";
import { UNUSUAL_READING_TEXT } from "../domain/unusual-reading";

// Satu tanda untuk semua halaman tangki. Di tempat tanda ini muncul, isi, volume,
// dan sisa jamnya tidak ditulis, karena angkanya tidak bisa dipercaya.
export function UnusualReadingMark() {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${STATUS_BADGE_CLASS.warning}`}
    >
      <TriangleAlert aria-hidden="true" className="size-3.5 shrink-0" />
      {UNUSUAL_READING_TEXT.label}
    </span>
  );
}

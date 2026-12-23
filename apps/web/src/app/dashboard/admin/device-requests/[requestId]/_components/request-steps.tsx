import { Check, X } from "lucide-react";

import type { RequestStep } from "@/features/devices/domain/request-progress";

// Empat langkah dari pengajuan sampai alat mengirim. Langkah yang sedang
// ditunggu ditandai, jadi jelas siapa yang harus bertindak berikutnya.
export function RequestSteps({
  endedAs,
  steps,
}: {
  // Diisi bila pengajuannya berhenti di tengah jalan, misalnya "Ditolak".
  endedAs: string | null;
  steps: RequestStep[];
}) {
  return (
    <ol className="grid gap-px overflow-hidden rounded-xl border border-zinc-200 bg-zinc-200 shadow-sm sm:grid-cols-4">
      {steps.map((step, index) => {
        const hasEnded = endedAs !== null && step.state === "current";
        const isWaiting = step.state === "current" && !hasEnded;
        const isMuted = step.state === "todo";

        return (
          <li
            aria-current={step.state === "current" ? "step" : undefined}
            className="flex items-center gap-3 bg-white px-4 py-3"
            key={step.label}
          >
            <span
              className={`grid size-8 shrink-0 place-items-center rounded-full text-sm font-semibold ${
                hasEnded
                  ? "bg-red-600 text-white"
                  : step.state === "done"
                    ? "bg-brand-navy-deep text-white"
                    : isWaiting
                      ? "bg-white text-brand-crimson ring-2 ring-brand-crimson"
                      : "bg-zinc-100 text-zinc-500"
              }`}
            >
              {hasEnded ? (
                <X aria-hidden="true" className="size-4" />
              ) : step.state === "done" ? (
                <Check aria-hidden="true" className="size-4" />
              ) : (
                index + 1
              )}
            </span>
            <span className="min-w-0 text-sm">
              <span
                className={`block font-semibold ${isMuted ? "text-zinc-500" : "text-zinc-950"}`}
              >
                {hasEnded ? endedAs : step.label}
              </span>
              {isWaiting ? (
                <span className="block text-xs text-zinc-500">Ditunggu</span>
              ) : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

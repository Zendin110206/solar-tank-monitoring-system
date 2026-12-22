"use client";

import { unstable_rethrow } from "next/navigation";
import { X } from "lucide-react";
import { type ReactNode, useActionState, useEffect } from "react";

export type ActionResult = {
  message: string;
  status: "error" | "idle" | "success";
};

export type Report<T extends ActionResult = ActionResult> = (result: T) => void;

export const IDLE_RESULT: ActionResult = { message: "", status: "idle" };

// Baris atau formulirnya bisa hilang begitu datanya berubah (misalnya setelah
// disetujui), jadi hasilnya dititipkan ke induk yang tetap ada. Server yang tidak
// menjawab menjadi pesan biasa, bukan halaman galat.
export function useReportedAction<T extends ActionResult>(
  action: (state: Awaited<T>, formData: FormData) => Promise<T>,
  report: Report<T>,
) {
  return useActionState(async (state: Awaited<T>, formData: FormData) => {
    let next: T;

    try {
      next = await action(state, formData);
    } catch (cause) {
      unstable_rethrow(cause);
      next = {
        message:
          "Server belum menjawab. Muat ulang halaman ini untuk melihat apakah aksinya sudah tersimpan.",
        status: "error",
      } as T;
    }

    report(next);
    return next;
  }, IDLE_RESULT as Awaited<T>);
}

const RESULT_CLASS = {
  error: "border-red-200 bg-red-50 text-red-900",
  idle: "",
  success: "border-emerald-200 bg-emerald-50 text-emerald-900",
} as const;

const SUCCESS_VISIBLE_MS = 6000;

// Hasil aksi: mengambang di bawah header, supaya terlihat dari bagian halaman mana
// pun. Kabar baik hilang sendiri, kecuali bila ada yang masih perlu disalin
// (`children`). Penolakan tinggal sampai ditutup.
export function FloatingResult({
  children,
  onClose,
  result,
}: {
  children?: ReactNode;
  onClose: () => void;
  result: ActionResult;
}) {
  const closesItself = result.status === "success" && !children;

  useEffect(() => {
    if (!closesItself) {
      return;
    }

    const timeoutId = window.setTimeout(onClose, SUCCESS_VISIBLE_MS);
    return () => window.clearTimeout(timeoutId);
  }, [closesItself, onClose, result]);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 top-[calc(var(--dashboard-header-height)+1rem)] z-40 flex justify-center"
    >
      {result.status === "idle" ? null : (
        <div
          className={`pointer-events-auto flex max-w-lg items-start gap-3 rounded-xl border py-3 pl-4 pr-3 text-sm leading-6 shadow-lg shadow-zinc-950/10 ${RESULT_CLASS[result.status]}`}
        >
          <div className="min-w-0">
            <p>{result.message}</p>
            {children}
          </div>
          <button
            aria-label="Tutup pesan"
            className="grid size-6 shrink-0 place-items-center rounded-md opacity-70 transition hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}

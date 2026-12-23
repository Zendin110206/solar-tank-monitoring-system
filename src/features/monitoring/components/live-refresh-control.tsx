"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import { Pause, Play, RefreshCw, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";

import { formatClockTime } from "@/lib/format";
import { isBackendAnswering } from "./backend-answer";
import {
  DEFAULT_MONITORING_REFRESH_INTERVAL_MS,
  formatMonitoringRefreshInterval,
  normalizeMonitoringRefreshInterval,
  startRefreshSchedule,
} from "./refresh-interval";

type LiveRefreshControlProps = {
  intervalMs?: number;
  lastSyncedLabel: string;
  className?: string;
};

function subscribeToVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);

  return () => document.removeEventListener("visibilitychange", onChange);
}

// Menyegarkan halaman berkala selama tabnya terlihat. Bila server tidak menjawab,
// angka terakhir tetap tampil dengan peringatan, dan dicoba lagi pada giliran
// berikutnya.
export function LiveRefreshControl({
  intervalMs = DEFAULT_MONITORING_REFRESH_INTERVAL_MS,
  lastSyncedLabel,
  className = "",
}: LiveRefreshControlProps) {
  const router = useRouter();
  const [isPaused, setIsPaused] = useState(false);
  const isPageVisible = useSyncExternalStore(
    subscribeToVisibility,
    () => document.visibilityState === "visible",
    () => true,
  );
  const [isPending, startTransition] = useTransition();
  const [isChecking, setIsChecking] = useState(false);
  const [staleSince, setStaleSince] = useState<string | null>(null);
  const checkingRef = useRef(false);
  const lastLoadedAtRef = useRef(0);
  const lastTriedAtRef = useRef(0);

  const normalizedIntervalMs = useMemo(
    () => normalizeMonitoringRefreshInterval(intervalMs),
    [intervalMs],
  );
  const intervalLabel = useMemo(
    () => formatMonitoringRefreshInterval(normalizedIntervalMs),
    [normalizedIntervalMs],
  );
  const isAutoRefreshActive = !isPaused && isPageVisible;

  const refreshNow = useCallback(async () => {
    if (checkingRef.current) {
      return;
    }

    checkingRef.current = true;
    lastTriedAtRef.current = Date.now();
    setIsChecking(true);
    const isAnswering = await isBackendAnswering();
    checkingRef.current = false;
    setIsChecking(false);

    if (!isAnswering) {
      setStaleSince(
        (current) => current ?? formatClockTime(lastLoadedAtRef.current),
      );
      return;
    }

    lastLoadedAtRef.current = Date.now();
    setStaleSince(null);
    startTransition(() => {
      router.refresh();
    });
  }, [router, startTransition]);

  useEffect(() => {
    lastLoadedAtRef.current = Date.now();
    lastTriedAtRef.current = Date.now();
  }, []);

  useEffect(() => {
    if (!isAutoRefreshActive) {
      return;
    }

    return startRefreshSchedule({
      getLastTriedAt: () => lastTriedAtRef.current,
      intervalMs: normalizedIntervalMs,
      refresh: refreshNow,
    });
  }, [isAutoRefreshActive, normalizedIntervalMs, refreshNow]);

  const isRefreshing = isChecking || isPending;
  const stateLabel = isPaused
    ? "Penyegaran dijeda"
    : !isPageVisible
      ? "Tab tidak aktif"
      : isRefreshing
        ? "Memperbarui..."
        : `Otomatis tiap ${intervalLabel}`;

  return (
    <div
      className={`h-11 items-center gap-2 rounded-lg border border-zinc-300 bg-white pl-3 pr-1 text-sm text-zinc-600 shadow-xs ${className}`}
      aria-live="polite"
    >
      <span
        className={`size-2 shrink-0 rounded-full ${
          staleSince
            ? "bg-amber-500"
            : isAutoRefreshActive
              ? "bg-emerald-500"
              : "bg-zinc-300"
        }`}
        aria-hidden="true"
      />
      {staleSince ? (
        <p className="fixed bottom-5 left-4 right-20 z-40 flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900 shadow-lg sm:left-1/2 sm:right-auto sm:w-[28rem] sm:-translate-x-1/2">
          <TriangleAlert
            aria-hidden="true"
            className="mt-0.5 size-5 shrink-0"
          />
          <span>
            <strong className="font-semibold">
              Server FTM tidak menjawab.
            </strong>{" "}
            Angka di layar ini dari pukul {staleSince} WIB dan belum diperbarui.
            {isPaused ? "" : " FTM mencoba lagi sendiri."}
          </span>
        </p>
      ) : null}

      <div className="hidden min-w-0 text-left lg:block">
        <p className="truncate text-xs font-semibold text-zinc-950">
          {stateLabel}
        </p>
        <p className="truncate text-xs text-zinc-500">{lastSyncedLabel}</p>
      </div>

      <div className="flex items-center">
        <button
          type="button"
          className="grid size-8 place-items-center rounded-md text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy-deep/40"
          onClick={() => void refreshNow()}
          title="Perbarui sekarang"
          aria-label="Perbarui sekarang"
        >
          <RefreshCw
            className={`size-4 ${isRefreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
        </button>

        <button
          type="button"
          className="grid size-8 place-items-center rounded-md text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy-deep/40"
          onClick={() => setIsPaused((current) => !current)}
          title={isPaused ? "Lanjutkan penyegaran" : "Jeda penyegaran"}
          aria-label={isPaused ? "Lanjutkan penyegaran" : "Jeda penyegaran"}
        >
          {isPaused ? (
            <Play className="size-4" aria-hidden="true" />
          ) : (
            <Pause className="size-4" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}

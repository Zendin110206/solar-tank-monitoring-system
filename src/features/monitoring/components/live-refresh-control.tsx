"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useTransition,
} from "react";
import { Pause, Play, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";

import {
  DEFAULT_MONITORING_REFRESH_INTERVAL_MS,
  formatMonitoringRefreshInterval,
  normalizeMonitoringRefreshInterval,
} from "./refresh-interval";

type LiveRefreshControlProps = {
  intervalMs?: number;
  lastSyncedLabel: string;
  className?: string;
};

export function LiveRefreshControl({
  intervalMs = DEFAULT_MONITORING_REFRESH_INTERVAL_MS,
  lastSyncedLabel,
  className = "",
}: LiveRefreshControlProps) {
  const router = useRouter();
  const [isPaused, setIsPaused] = useState(false);
  const [isPageVisible, setIsPageVisible] = useState(true);
  const [isPending, startTransition] = useTransition();

  const normalizedIntervalMs = useMemo(
    () => normalizeMonitoringRefreshInterval(intervalMs),
    [intervalMs],
  );
  const intervalLabel = useMemo(
    () => formatMonitoringRefreshInterval(normalizedIntervalMs),
    [normalizedIntervalMs],
  );
  const isAutoRefreshActive = !isPaused && isPageVisible;

  const refreshNow = useCallback(() => {
    startTransition(() => {
      router.refresh();
    });
  }, [router, startTransition]);

  useEffect(() => {
    function handleVisibilityChange() {
      setIsPageVisible(document.visibilityState === "visible");
    }

    handleVisibilityChange();
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  useEffect(() => {
    if (!isAutoRefreshActive) {
      return;
    }

    const intervalId = window.setInterval(refreshNow, normalizedIntervalMs);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [isAutoRefreshActive, normalizedIntervalMs, refreshNow]);

  const stateLabel = isPaused
    ? "Penyegaran dijeda"
    : !isPageVisible
      ? "Tab tidak aktif"
      : isPending
        ? "Memperbarui..."
        : `Otomatis tiap ${intervalLabel}`;

  return (
    <div
      className={`h-11 items-center gap-2 rounded-lg border border-zinc-300 bg-white pl-3 pr-1 text-sm text-zinc-600 shadow-xs ${className}`}
      aria-live="polite"
    >
      <span
        className={`size-2 shrink-0 rounded-full ${
          isAutoRefreshActive ? "bg-emerald-500" : "bg-zinc-300"
        }`}
        aria-hidden="true"
      />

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
          onClick={refreshNow}
          title="Perbarui sekarang"
          aria-label="Perbarui sekarang"
        >
          <RefreshCw
            className={`size-4 ${isPending ? "animate-spin" : ""}`}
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

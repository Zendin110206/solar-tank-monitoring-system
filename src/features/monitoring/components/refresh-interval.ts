import { publicEnv } from "@/lib/config/public-env";

export const DEFAULT_MONITORING_REFRESH_INTERVAL_MS = 20_000;
export const MIN_MONITORING_REFRESH_INTERVAL_MS = 5_000;

export function normalizeMonitoringRefreshInterval(
  intervalMs = DEFAULT_MONITORING_REFRESH_INTERVAL_MS,
): number {
  if (!Number.isFinite(intervalMs)) {
    return DEFAULT_MONITORING_REFRESH_INTERVAL_MS;
  }

  return Math.max(MIN_MONITORING_REFRESH_INTERVAL_MS, Math.round(intervalMs));
}

export function getMonitoringRefreshIntervalMs(
  envValue = publicEnv.NEXT_PUBLIC_MONITORING_REFRESH_INTERVAL_MS,
): number {
  if (!envValue?.trim()) {
    return DEFAULT_MONITORING_REFRESH_INTERVAL_MS;
  }

  return normalizeMonitoringRefreshInterval(Number(envValue));
}

export function formatMonitoringRefreshInterval(intervalMs: number): string {
  const normalizedIntervalMs = normalizeMonitoringRefreshInterval(intervalMs);
  const totalSeconds = Math.round(normalizedIntervalMs / 1000);

  if (totalSeconds < 60) {
    return `${totalSeconds} dtk`;
  }

  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return seconds > 0 ? `${minutes} mnt ${seconds} dtk` : `${minutes} mnt`;
}

// Giliran berikutnya dihitung dari percobaan terakhir. Jadi tab yang lama tidak
// dilihat langsung diperbarui saat dibuka lagi, dan percobaan yang gagal tidak
// diulang lebih cepat dari jaraknya.
export function startRefreshSchedule({
  getLastTriedAt,
  intervalMs,
  refresh,
}: {
  getLastTriedAt: () => number;
  intervalMs: number;
  refresh: () => Promise<void>;
}): () => void {
  let isActive = true;
  let timeoutId: ReturnType<typeof setTimeout>;

  function schedule() {
    const age = Date.now() - getLastTriedAt();

    timeoutId = setTimeout(
      async () => {
        await refresh();

        if (isActive) {
          schedule();
        }
      },
      Math.max(0, intervalMs - age),
    );
  }

  schedule();

  return () => {
    isActive = false;
    clearTimeout(timeoutId);
  };
}

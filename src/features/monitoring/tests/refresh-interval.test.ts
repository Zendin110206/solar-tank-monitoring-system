import { afterEach, describe, expect, it, vi } from "vitest";

import {
  DEFAULT_MONITORING_REFRESH_INTERVAL_MS,
  MIN_MONITORING_REFRESH_INTERVAL_MS,
  formatMonitoringRefreshInterval,
  getMonitoringRefreshIntervalMs,
  normalizeMonitoringRefreshInterval,
  startRefreshSchedule,
} from "../components/refresh-interval";

describe("monitoring refresh interval", () => {
  it("keeps the default interval when env is empty", () => {
    expect(getMonitoringRefreshIntervalMs("")).toBe(
      DEFAULT_MONITORING_REFRESH_INTERVAL_MS,
    );
  });

  it("clamps refresh interval to the minimum allowed value", () => {
    expect(normalizeMonitoringRefreshInterval(1000)).toBe(
      MIN_MONITORING_REFRESH_INTERVAL_MS,
    );
  });

  it("formats seconds and mixed minute intervals for the UI", () => {
    expect(formatMonitoringRefreshInterval(20_000)).toBe("20 dtk");
    expect(formatMonitoringRefreshInterval(90_000)).toBe("1 mnt 30 dtk");
  });
});

describe("jadwal penyegaran", () => {
  afterEach(() => vi.useRealTimers());

  function setup(lastTriedMinutesAgo: number) {
    vi.useFakeTimers({ now: new Date("2026-12-23T03:00:00.000Z") });
    let lastTriedAt = Date.now() - lastTriedMinutesAgo * 60_000;
    const refresh = vi.fn(async () => {
      lastTriedAt = Date.now();
    });
    const stop = startRefreshSchedule({
      getLastTriedAt: () => lastTriedAt,
      intervalMs: 60_000,
      refresh,
    });

    return { refresh, stop };
  }

  it("menyegarkan setiap jarak yang ditentukan, lalu berhenti", async () => {
    const { refresh, stop } = setup(0);

    await vi.advanceTimersByTimeAsync(59_000);
    expect(refresh).toHaveBeenCalledTimes(0);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(refresh).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(refresh).toHaveBeenCalledTimes(3);

    stop();
    await vi.advanceTimersByTimeAsync(600_000);
    expect(refresh).toHaveBeenCalledTimes(3);
  });

  it("langsung menyegarkan tab yang lama tidak dilihat, hanya sekali", async () => {
    const { refresh, stop } = setup(45);

    await vi.advanceTimersByTimeAsync(0);
    expect(refresh).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(59_000);
    expect(refresh).toHaveBeenCalledTimes(1);
    stop();
  });
});

"use client";

import { useEffect } from "react";

export const AUTO_RETRY_INTERVAL_MS = 30_000;

// Mencoba lagi berkala selama tabnya terlihat, supaya layar yang dibiarkan
// terbuka pulih sendiri setelah server hidup lagi.
export function startAutoRetry(retry: () => void): () => void {
  const intervalId = window.setInterval(() => {
    if (document.visibilityState === "visible") {
      retry();
    }
  }, AUTO_RETRY_INTERVAL_MS);

  return () => window.clearInterval(intervalId);
}

export function AutoRetry({ retry }: { retry: () => void }) {
  useEffect(() => startAutoRetry(retry), [retry]);

  return null;
}

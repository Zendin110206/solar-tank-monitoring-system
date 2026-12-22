import { isValidElement, type ReactElement, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AUTO_RETRY_INTERVAL_MS, startAutoRetry } from "./auto-retry";
import { PageError } from "./page-error";

function findButton(node: ReactNode): ReactElement<{ onClick: () => void }> {
  const queue: ReactNode[] = [node];

  while (queue.length > 0) {
    const item = queue.shift();

    if (Array.isArray(item)) {
      queue.push(...item);
    } else if (isValidElement<{ children?: ReactNode }>(item)) {
      if (item.type === "button") {
        return item as ReactElement<{ onClick: () => void }>;
      }
      queue.push(item.props.children);
    }
  }

  throw new Error("Tombol tidak ditemukan.");
}

describe("halaman galat", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("mencoba lagi sendiri selama tabnya terlihat, lalu berhenti", () => {
    vi.useFakeTimers();
    const page = { visibilityState: "visible" };
    vi.stubGlobal("window", globalThis);
    vi.stubGlobal("document", page);
    const retry = vi.fn();
    const stop = startAutoRetry(retry);

    vi.advanceTimersByTime(AUTO_RETRY_INTERVAL_MS);
    expect(retry).toHaveBeenCalledTimes(1);

    page.visibilityState = "hidden";
    vi.advanceTimersByTime(AUTO_RETRY_INTERVAL_MS * 3);
    expect(retry).toHaveBeenCalledTimes(1);

    page.visibilityState = "visible";
    stop();
    vi.advanceTimersByTime(AUTO_RETRY_INTERVAL_MS * 3);
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("meminta data lagi saat Coba lagi ditekan", () => {
    const retry = vi.fn();
    const page = PageError({ error: new Error("uji"), retry, title: "Uji" });

    findButton(page).props.onClick();

    expect(retry).toHaveBeenCalledOnce();
    expect(retry).toHaveBeenCalledWith();
  });
});

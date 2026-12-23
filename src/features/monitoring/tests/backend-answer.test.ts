import { afterEach, describe, expect, it, vi } from "vitest";

import { isBackendAnswering } from "../components/backend-answer";

describe("pemeriksaan sebelum menyegarkan halaman", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    [200, true],
    // Sesi habis: penyegarannya yang membawa orang ke halaman masuk.
    [401, true],
    [500, false],
    [503, false],
  ])("status %s berarti server menjawab: %s", async (status, expected) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status })),
    );

    expect(await isBackendAnswering()).toBe(expected);
  });

  it("menganggap sambungan yang putus sebagai tidak menjawab", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    expect(await isBackendAnswering()).toBe(false);
  });
});

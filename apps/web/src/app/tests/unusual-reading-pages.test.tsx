import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  latestReadings: vi.fn(),
  registry: vi.fn(),
}));
vi.mock("next/navigation", () => ({ notFound: vi.fn(), useRouter: vi.fn() }));
vi.mock("next/server", () => ({ connection: vi.fn() }));
vi.mock("@web/backend/csrf", () => ({ createAdminActionCsrfToken: vi.fn() }));
vi.mock("@web/backend/guards", () => ({
  requirePageAdmin: vi.fn(),
  requirePageUser: async () => ({ role: "admin" }),
}));
vi.mock("@web/backend/registry", () => ({
  getMonitoringReferenceData: mocks.registry,
  getMonitoringReferenceDataWithSource: async () => ({
    reference: mocks.registry(),
  }),
}));
vi.mock("@web/backend/storage", () => ({
  getTankChartHistory: async () => ({ day: [], month: [], week: [] }),
  listLatestMonitoringReadingsByTankWithSource: mocks.latestReadings,
}));

import { mockDevices } from "@/features/monitoring/data/mock-devices";
import { mockSites } from "@/features/monitoring/data/mock-sites";
import { mockTanks } from "@/features/monitoring/data/mock-tanks";
import { normalizeCatPayload } from "@/features/monitoring/domain/normalize-reading";
import TechnicalAnalysisPage from "../dashboard/detail/page";
import DashboardHomePage from "../dashboard/page";
import SimpleTankPage from "../dashboard/ringkas/tanks/[tankId]/page";
import TechnicalTankPage from "../dashboard/tanks/[tankId]/page";

// Satu tangki 5.000 liter, garis penuhnya 10 cm dari sensor. Penuh berarti cukup
// untuk 200 jam.
const tank = mockTanks.find((item) => item.id === "tank-tph-main")!;
mocks.registry.mockReturnValue({
  devices: mockDevices.filter((device) => device.tankId === tank.id),
  sites: mockSites.filter((site) => site.id === tank.siteId),
  tanks: [tank],
});

// Tulisan yang terbaca di halaman, tanpa gambar dan sumbu grafiknya.
function readText(page: ReactNode): string {
  return renderToStaticMarkup(page)
    .replace(/<svg[\s\S]*?<\/svg>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");
}

async function openPages(payload: Record<string, unknown>) {
  mocks.latestReadings.mockResolvedValue({
    readings: [normalizeCatPayload({ payload, tank })],
  });
  const params = Promise.resolve({ tankId: tank.id });

  return {
    analysis: readText(
      await TechnicalAnalysisPage({ searchParams: Promise.resolve({}) }),
    ),
    list: readText(await DashboardHomePage()),
    simple: readText(await SimpleTankPage({ params })),
    technical: readText(await TechnicalTankPage({ params })),
  };
}

describe("tangki dengan jarak sensor 0 cm atau kurang", () => {
  it.each([
    ["0", { distance: 0 }],
    ["minus", { distance: -5 }],
    ["kosong", {}],
    ["0 dari pantulan yang terlalu dekat", { distance: 0, distance_raw_cm: 2 }],
  ])(
    "ditandai di semua halaman dan tidak tampil penuh: jarak %s",
    async (_, payload) => {
      const pages = await openPages(payload);

      for (const text of Object.values(pages)) {
        expect(text).toContain("Bacaan tidak wajar");
        expect(text).toContain("Periksa sensor di lokasi");
        expect(text).not.toContain("200 jam");
      }

      expect(pages.list).toContain("Isi belum diketahui");
      expect(pages.list).toContain("Tidak wajar 1");
      expect(pages.list).not.toContain("5.000");
      expect(pages.analysis).toContain("Perlu ditindak 1 dari 1 tangki");
      expect(pages.analysis).not.toContain("5.000 L");
      expect(pages.simple).toContain("Isi belum diketahui");
      expect(pages.simple).not.toContain("Isi cukup");
      expect(pages.technical).toContain("Isi belum diketahui - ");
    },
  );

  it("tetap tampil penuh bila sensornya memang mengukur di garis penuh", async () => {
    const pages = await openPages({ distance: 0, distance_raw_cm: 10 });

    for (const text of Object.values(pages)) {
      expect(text).toContain("200 jam");
      expect(text).not.toMatch(/tidak wajar|belum diketahui/i);
    }

    expect(pages.list).toContain("100 % 5.000 dari 5.000 L");
    expect(pages.analysis).toContain("Perlu ditindak 0 dari 1 tangki");
    expect(pages.simple).toContain("100 % 5.000 dari 5.000 liter Isi cukup.");
    expect(pages.technical).toContain("Isi dihitung server 100% ");
  });

  it("tidak mengubah tangki dengan bacaan biasa", async () => {
    const pages = await openPages({ distance: 75 });

    for (const text of Object.values(pages)) {
      expect(text).not.toMatch(/tidak wajar|belum diketahui/i);
    }

    expect(pages.list).toContain("50 % 2.501 dari 5.000 L");
  });
});

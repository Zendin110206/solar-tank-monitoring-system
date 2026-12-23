import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import DashboardNotFound from "../dashboard/not-found";
import NotFound from "../not-found";

// Tanpa berkas not-found.tsx, orang yang membuka tautan lama melihat halaman
// bawaan berbahasa Inggris tanpa jalan kembali.
describe("halaman yang tidak ada", () => {
  it.each([
    ["alamat yang salah", NotFound],
    ["tangki atau pengajuan yang sudah dihapus", DashboardNotFound],
  ])("menjelaskan dan memberi jalan kembali: %s", (_, Page) => {
    const html = renderToStaticMarkup(<Page />);

    expect(html).toContain("Halaman ini tidak ditemukan");
    expect(html).toMatch(/<a [^>]*href="\/dashboard"/);
  });
});

import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  redirect: vi.fn((path: string) => {
    throw new Error(`redirect:${path}`);
  }),
  session: vi.fn(),
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@web/backend/session", () => ({
  getCurrentSessionUser: mocks.session,
}));

import { AuthBrandRow } from "@/components/auth/auth-brand-row";
import manifest from "../manifest";
import Home from "../page";

// Alamat utama hanya meneruskan. Tautan yang kembali ke sana dari halaman masuk
// akan berputar ke halaman yang sama, jadi logonya langsung menuju /login.
describe("alamat utama", () => {
  beforeEach(() => vi.clearAllMocks());

  it("membuka dashboard bagi yang sudah masuk", async () => {
    mocks.session.mockResolvedValue({ id: "user-a" });
    await expect(Home()).rejects.toThrow("redirect:/dashboard");
  });

  it("membuka halaman masuk bagi yang belum masuk", async () => {
    mocks.session.mockResolvedValue(null);
    await expect(Home()).rejects.toThrow("redirect:/login");
  });

  it("tetap membuka halaman masuk bila backend tidak menjawab", async () => {
    mocks.session.mockRejectedValue(new Error("backend mati"));
    await expect(Home()).rejects.toThrow("redirect:/login");
  });

  it("tidak punya tautan yang kembali ke alamat utama di halaman akun", () => {
    const html = renderToStaticMarkup(<AuthBrandRow />);

    expect(html).toContain('href="/login"');
    expect(html).not.toContain('href="/"');
  });

  it("mempertahankan identitas aplikasi yang sudah dipasang di HP", () => {
    expect(manifest().start_url).toBe("/");
  });
});

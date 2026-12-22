import { describe, expect, it } from "vitest";

import { htmlMessage, wantsHtml } from "./html-message";

const request = (accept?: string) =>
  new Request("https://ftm.example.test/api/contoh", {
    headers: accept ? { accept } : {},
  });

describe("halaman kecil dari alamat API", () => {
  it("hanya untuk orang yang membukanya di browser", () => {
    expect(wantsHtml(request("text/html,application/xhtml+xml"))).toBe(true);
    expect(wantsHtml(request("application/json"))).toBe(false);
    expect(wantsHtml(request())).toBe(false);
  });

  it("menulis teksnya apa adanya, bukan sebagai HTML", async () => {
    const response = htmlMessage({
      link: { href: "/dashboard", label: "Buka FTM" },
      message: `<img src=x onerror="alert('x')">`,
      status: 410,
      title: "Tautan & paket",
    });
    const html = await response.text();

    expect(response.status).toBe(410);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(html).toContain("Tautan &amp; paket");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(&#39;x&#39;)");
  });
});

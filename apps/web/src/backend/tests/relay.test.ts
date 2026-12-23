import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { relayApi } from "../relay";
import { backendFetch } from "../transport";

const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubEnv("FTM_BACKEND_URL", "http://127.0.0.1:3001");
  vi.stubEnv("FTM_RELAY_SECRET", "test-relay-secret-at-least-32-characters");
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});
describe("frontend API relay", () => {
  it("blocks internal APIs and device ingest on the frontend", async () => {
    for (const path of [
      "/api/internal/query",
      "/api/internal/action",
      "/api/ingest",
    ]) {
      expect(
        (await relayApi(new NextRequest(`https://web.example.test${path}`)))
          .status,
      ).toBe(404);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("forwards only the known reading routes of a tank", async () => {
    fetchMock.mockImplementation(async () => new Response('{"ok":true}'));
    const status = async (path: string) =>
      (await relayApi(new NextRequest(`https://web.example.test${path}`)))
        .status;

    for (const path of [
      "/api/tanks/tank-1",
      "/api/tanks/tank-1/readings",
      "/api/tanks/tank-1/readings/daily",
      "/api/tanks/tank-1/readings/export",
    ]) {
      expect(await status(path)).toBe(200);
    }
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(await status("/api/tanks/tank-1/readings/delete")).toBe(404);
    expect(await status("/api/tanks/tank-1/readings/daily/extra")).toBe(404);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
  it("lets the browser keep a profile photo, and nothing else", async () => {
    fetchMock.mockImplementation(
      async () =>
        new Response("x", {
          headers: { "Cache-Control": "private, max-age=31536000, immutable" },
        }),
    );
    const cacheOf = async (path: string) =>
      (
        await relayApi(new NextRequest(`https://web.example.test${path}`))
      ).headers.get("cache-control");

    expect(await cacheOf("/api/auth/photos/usr_1?v=abc")).toContain(
      "immutable",
    );
    expect(await cacheOf("/api/auth/me")).toBe("no-store");
    expect(await cacheOf("/api/tanks/tank-1")).toBe("no-store");

    fetchMock.mockImplementation(
      async () =>
        new Response("x", {
          headers: { "Cache-Control": "private, max-age=31536000" },
          status: 404,
        }),
    );
    expect(await cacheOf("/api/auth/photos/usr_1?v=abc")).toBe("no-store");
  });
  it("accepts a photo only from its own pages, and not a large one", async () => {
    fetchMock.mockImplementation(async () => new Response('{"ok":true}'));
    const put = async (origin: string, size: number) =>
      (
        await relayApi(
          new NextRequest("https://web.example.test/api/auth/me/photo", {
            body: new Uint8Array(size),
            headers: { origin },
            method: "PUT",
          }),
        )
      ).status;

    expect(await put("https://web.example.test", 30_000)).toBe(200);
    expect(await put("https://other.example.test", 30_000)).toBe(403);
    expect(await put("https://web.example.test", 100_000)).toBe(413);
  });
  it("forwards both ways to download a device package", async () => {
    fetchMock.mockImplementation(async () => new Response("zip"));
    expect(
      (
        await relayApi(
          new NextRequest(
            "https://web.example.test/api/device-packages/download?token=dpt_x",
          ),
        )
      ).status,
    ).toBe(200);
    const post = (origin: string) =>
      relayApi(
        new NextRequest(
          "https://web.example.test/api/device-packages/admin-download",
          { method: "POST", headers: { origin }, body: "x" },
        ),
      );
    expect((await post("https://web.example.test")).status).toBe(200);
    expect((await post("https://other.example.test")).status).toBe(403);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it("keeps device maintenance routes off the frontend", async () => {
    for (const path of [
      "/api/device-maintenance/check-in",
      "/api/device-maintenance/firmware",
    ]) {
      expect(
        (await relayApi(new NextRequest(`https://web.example.test${path}`)))
          .status,
      ).toBe(404);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("allows a larger body only on the admin firmware image upload route", async () => {
    fetchMock.mockResolvedValue(new Response('{"ok":true}'));
    const post = (path: string, bytes: number) =>
      relayApi(
        new NextRequest(`https://web.example.test${path}`, {
          method: "POST",
          headers: { origin: "https://web.example.test" },
          body: new Uint8Array(bytes),
        }),
      );
    expect((await post("/api/auth/logout", 70_000)).status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
    expect((await post("/api/device-maintenance/images", 600_000)).status).toBe(
      200,
    );
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(
      (
        await post(
          "/api/device-maintenance/images",
          1024 * 1024 + 64 * 1024 + 1,
        )
      ).status,
    ).toBe(413);
    expect(fetchMock).toHaveBeenCalledOnce();
  });
  it("rejects cross-origin browser mutations before connecting to the PC", async () => {
    const response = await relayApi(
      new NextRequest("https://web.example.test/api/auth/logout", {
        method: "POST",
        headers: { origin: "https://evil.example" },
      }),
    );
    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("accepts the real browser host when Next.js normalizes the internal URL", async () => {
    fetchMock.mockResolvedValue(new Response('{"ok":true}'));
    const response = await relayApi(
      new NextRequest("http://localhost:3000/api/auth/logout", {
        method: "POST",
        headers: { host: "127.0.0.1:3000", origin: "http://127.0.0.1:3000" },
      }),
    );
    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledOnce();
  });
  it("forwards cookies and replaces spoofed relay credentials, then preserves all Set-Cookie headers", async () => {
    const headers = new Headers({
      "content-type": "application/json",
      "content-encoding": "gzip",
      "content-length": "999",
    });
    headers.append(
      "set-cookie",
      "session=abc; Path=/; HttpOnly; Secure; SameSite=Lax",
    );
    headers.append("set-cookie", "other=xyz; Path=/; HttpOnly");
    fetchMock.mockResolvedValue(new Response('{"ok":true}', { headers }));
    const response = await relayApi(
      new NextRequest("https://web.example.test/api/auth/me", {
        headers: {
          cookie: "session=abc",
          "x-ftm-relay-key": "attacker",
          "x-forwarded-for": "attacker",
          "x-vercel-forwarded-for": "192.0.2.1",
        },
      }),
    );
    const options = fetchMock.mock.calls[0][1];
    expect(options.headers.get("cookie")).toBe("session=abc");
    expect(options.headers.get("x-ftm-relay-key")).toBe(
      "test-relay-secret-at-least-32-characters",
    );
    expect(options.headers.get("x-forwarded-for")).toBe("192.0.2.1");
    expect(options.cache).toBe("no-store");
    expect(options.redirect).toBe("manual");
    expect(response.headers.getSetCookie()).toHaveLength(2);
    expect(response.headers.has("content-encoding")).toBe(false);
    expect(response.headers.has("content-length")).toBe(false);
    expect(response.headers.has("x-ftm-relay-key")).toBe(false);
    expect(await response.json()).toEqual({ ok: true });
  });
  it("rewrites the email verification redirect to the frontend", async () => {
    fetchMock.mockResolvedValue(
      new Response(null, {
        status: 307,
        headers: { location: "http://127.0.0.1:3001/login?verified=1" },
      }),
    );
    const response = await relayApi(
      new NextRequest(
        "https://web.example.test/api/auth/email/verify?token=test",
      ),
    );
    expect(response.headers.get("location")).toBe(
      "https://web.example.test/login?verified=1",
    );
  });
  it("preserves an explicit frontend redirect from the backend behind a tunnel", async () => {
    fetchMock.mockResolvedValue(
      new Response(null, {
        status: 307,
        headers: { location: "https://web.example.test/login?verified=0" },
      }),
    );
    const response = await relayApi(
      new NextRequest("https://web.example.test/api/auth/email/verify"),
    );
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://web.example.test/login?verified=0",
    );
  });
  it("blocks redirects to an unrelated origin", async () => {
    fetchMock.mockResolvedValue(
      new Response(null, {
        status: 307,
        headers: { location: "https://evil.example/login" },
      }),
    );
    expect(
      (
        await relayApi(
          new NextRequest("https://web.example.test/api/auth/email/verify"),
        )
      ).status,
    ).toBe(503);
  });
  it("preserves binary package downloads", async () => {
    const bytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0xff]);
    fetchMock.mockResolvedValue(
      new Response(bytes, {
        headers: {
          "content-type": "application/zip",
          "content-disposition": 'attachment; filename="firmware.zip"',
        },
      }),
    );
    const response = await relayApi(
      new NextRequest(
        "https://web.example.test/api/device-packages/download?token=test",
      ),
    );
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytes);
    expect(response.headers.get("content-disposition")).toContain(
      "firmware.zip",
    );
  });
  it("returns an unavailable response without leaking backend details", async () => {
    fetchMock.mockRejectedValue(new Error("secret upstream details"));
    const response = await relayApi(
      new NextRequest("https://web.example.test/api/auth/me"),
    );
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("secret upstream details");
  });
  it("rejects insecure nonlocal backend origins and absolute target paths", async () => {
    vi.stubEnv("FTM_BACKEND_URL", "http://external.example");
    await expect(backendFetch("/api/health", new Headers())).rejects.toThrow();
    await expect(
      backendFetch("https://external.example/api/health", new Headers()),
    ).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

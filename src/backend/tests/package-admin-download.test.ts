import { beforeEach, describe, expect, it, vi } from "vitest";

// Unduhan paket dari halaman admin: paketnya memuat kunci perangkat, jadi hanya
// untuk admin dengan token CSRF yang sah. Isinya dites di tes integrasi
// package-delivery; di sini layanannya ditiru.
const mocks = vi.hoisted(() => ({ download: vi.fn(), session: vi.fn() }));
vi.mock("@/features/auth/server/auth-session", () => ({
  getCurrentSessionUser: mocks.session,
}));
vi.mock("@/features/auth/server/auth-csrf", () => ({
  assertValidAdminActionCsrf: ({ formData }: { formData: FormData }) => {
    if (formData.get("csrfToken") !== "token-sah") throw new Error("csrf");
  },
}));
vi.mock("@/features/devices/server/device-request-service", () => ({
  downloadDevicePackageForAdmin: mocks.download,
}));
vi.mock("@/features/monitoring/server/monitoring-storage", () => ({
  getMonitoringStorageDriver: () => "mysql",
}));

import { POST } from "@/app/api/device-packages/admin-download/route";

function ask(fields: Record<string, string>) {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  return POST(
    new Request("http://localhost:3001/api/device-packages/admin-download", {
      body: form,
      method: "POST",
    }),
  );
}

describe("unduhan paket untuk admin", () => {
  beforeEach(() => vi.resetAllMocks());

  it("menolak tanpa sesi, bukan admin, token CSRF salah, atau tanpa pengajuan", async () => {
    const valid = { csrfToken: "token-sah", requestId: "req_1" };
    mocks.session.mockResolvedValue(null);
    expect((await ask(valid)).status).toBe(401);
    mocks.session.mockResolvedValue({ id: "usr_1", role: "user" });
    expect((await ask(valid)).status).toBe(403);
    mocks.session.mockResolvedValue({ id: "usr_2", role: "admin" });
    expect((await ask({ ...valid, csrfToken: "palsu" })).status).toBe(403);
    expect((await ask({ csrfToken: "token-sah" })).status).toBe(400);
    expect(mocks.download).not.toHaveBeenCalled();
  });

  it("memberikan ZIP tanpa boleh disimpan di cache", async () => {
    mocks.session.mockResolvedValue({ id: "usr_2", role: "admin" });
    mocks.download.mockResolvedValue({
      ok: true,
      content: Buffer.from("PK-isi"),
      contentType: "application/zip",
      filename: "solartank v2 contoh.zip",
    });
    const response = await ask({ csrfToken: "token-sah", requestId: "req_1" });

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="solartank-v2-contoh.zip"',
    );
    expect(await response.text()).toBe("PK-isi");
    expect(mocks.download).toHaveBeenCalledWith({
      adminUserId: "usr_2",
      requestId: "req_1",
    });
  });

  it("meneruskan alasan bila paketnya tidak ada", async () => {
    mocks.session.mockResolvedValue({ id: "usr_2", role: "admin" });
    mocks.download.mockResolvedValue({
      ok: false,
      message: "Belum ada paket.",
      status: 404,
    });
    const response = await ask({ csrfToken: "token-sah", requestId: "req_1" });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Belum ada paket." });
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Rute unggah program pembaruan: hanya admin dengan token CSRF yang sah, dan
// batas ukuran sendiri. Penyimpanan sungguhan dites di tes integrasi
// remote-firmware-update; di sini pendaftarannya ditiru.
const session = vi.hoisted(() => vi.fn());
const register = vi.hoisted(() => vi.fn());
const csrfOk = vi.hoisted(() => vi.fn());

vi.mock("@/features/auth/server/auth-session", () => ({
  getCurrentSessionUser: session,
}));
vi.mock("@/features/auth/server/auth-csrf", () => ({
  assertValidAdminActionCsrf: ({ formData }: { formData: FormData }) => {
    if (!csrfOk(formData.get("csrfToken"))) throw new Error("csrf");
  },
}));
vi.mock("@/features/devices/server/remote-maintenance-service", async () => {
  class RemoteMaintenanceError extends Error {
    constructor(
      message: string,
      public status: number,
    ) {
      super(message);
    }
  }
  return { RemoteMaintenanceError, registerFirmwareImage: register };
});
vi.mock("@/features/monitoring/server/monitoring-storage", () => ({
  getMonitoringStorageDriver: () => "mysql",
}));

import { POST } from "@/app/api/device-maintenance/images/route";
import { RemoteMaintenanceError } from "@/features/devices/server/remote-maintenance-service";

function upload(bytes: number, csrfToken = "token-sah") {
  const form = new FormData();
  form.set("csrfToken", csrfToken);
  form.set("requestId", "req_contoh");
  form.set("release", "2.2.0");
  form.set("sha256", "a".repeat(64));
  form.set("image", new Blob([new Uint8Array(bytes)]), "program.bin.signed");
  return new Request("http://localhost:3001/api/device-maintenance/images", {
    method: "POST",
    body: form,
  });
}

beforeEach(() => {
  session.mockReset();
  register.mockReset();
  csrfOk.mockReset();
  csrfOk.mockImplementation((token: unknown) => token === "token-sah");
});
afterEach(() => vi.unstubAllEnvs());

describe("unggah program pembaruan firmware", () => {
  it("menolak tanpa sesi, bukan admin, atau token CSRF salah, tanpa mendaftarkan apa pun", async () => {
    session.mockResolvedValue(null);
    expect((await POST(upload(1000))).status).toBe(401);
    session.mockResolvedValue({ id: "usr_1", role: "user", sessionId: "s1" });
    expect((await POST(upload(1000))).status).toBe(403);
    session.mockResolvedValue({ id: "usr_2", role: "admin", sessionId: "s2" });
    expect((await POST(upload(1000, "token-palsu"))).status).toBe(403);
    expect(register).not.toHaveBeenCalled();
  });

  it("menolak berkas di atas batas sebelum mendaftarkan", async () => {
    session.mockResolvedValue({ id: "usr_2", role: "admin", sessionId: "s2" });
    vi.stubEnv("FTM_FIRMWARE_IMAGE_MAX_BYTES", "65536");
    expect((await POST(upload(65537))).status).toBe(413);
    expect(register).not.toHaveBeenCalled();
  });

  it("mendaftarkan berkas utuh atas nama admin dan meneruskan penolakan pemeriksaan", async () => {
    session.mockResolvedValue({ id: "usr_2", role: "admin", sessionId: "s2" });
    register.mockResolvedValue({ imageId: "img_1", updateId: "upd_1" });
    const response = await POST(upload(40_000));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      ok: true,
      data: { imageId: "img_1", updateId: "upd_1" },
    });
    const call = register.mock.calls[0]![0];
    expect(call).toMatchObject({
      adminUserId: "usr_2",
      requestId: "req_contoh",
      release: "2.2.0",
      expectedSha256: "a".repeat(64),
    });
    expect(call.image.length).toBe(40_000);

    register.mockRejectedValue(
      new RemoteMaintenanceError("Tanda tangan program tidak cocok.", 400),
    );
    const rejected = await POST(upload(40_000));
    expect(rejected.status).toBe(400);
    expect(await rejected.json()).toEqual({
      ok: false,
      error: "Tanda tangan program tidak cocok.",
    });
  });
});

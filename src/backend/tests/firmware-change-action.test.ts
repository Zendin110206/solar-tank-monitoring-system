import { beforeEach, describe, expect, it, vi } from "vitest";

import { sendDevicePackageReadyEmail } from "@/features/devices/server/device-package-email";
import { prepareFirmwareChangePackage } from "@/features/devices/server/device-request-service";
import { prepareFirmwareChangePackageAction } from "../actions/devices";

// Aksi "Siapkan paket firmware" di halaman admin: membaca jarak sensor dari
// formulirnya, dan menjelaskan kapan angka baru mulai berlaku.

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/features/auth/server/auth-guards", () => ({
  requirePageAdmin: async () => ({ id: "usr_admin", sessionId: "sesi" }),
}));
vi.mock("@/features/auth/server/auth-csrf", () => ({
  assertValidAdminActionCsrf: vi.fn(),
}));
vi.mock("@/features/monitoring/server/monitoring-storage", () => ({
  getMonitoringStorageDriver: () => "mysql",
}));
vi.mock("@/features/devices/server/device-package-email", () => ({
  sendDevicePackageReadyEmail: vi.fn(),
}));
vi.mock("@/features/devices/server/device-request-service", () => ({
  prepareFirmwareChangePackage: vi.fn(),
  recordDevicePackageEmailDelivery: vi.fn(async () => undefined),
}));

function submit(sensorMountHeightCm?: string) {
  const formData = new FormData();
  formData.set("requestId", "req-contoh");
  formData.set("firmwareTemplateId", "firmware-v2");
  if (sensorMountHeightCm !== undefined) {
    formData.set("sensorMountHeightCm", sensorMountHeightCm);
  }

  return prepareFirmwareChangePackageAction(
    { message: "", status: "idle" },
    formData,
  );
}

function sentReference() {
  return vi.mocked(prepareFirmwareChangePackage).mock.lastCall![0]
    .sensorMountHeightCm;
}

function answerWith(
  sensorReferenceChange: { fromCm: number; toCm: number } | null,
) {
  vi.mocked(prepareFirmwareChangePackage).mockResolvedValue({
    downloadToken: "dpt_contoh",
    package: { id: "paket", packagePurpose: "firmware_change" },
    request: { id: "req-contoh", requesterEmail: "petugas@example.test" },
    sensorReferenceChange,
  } as Awaited<ReturnType<typeof prepareFirmwareChangePackage>>);
}

describe("aksi menyiapkan paket ganti firmware", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    answerWith(null);
    vi.mocked(sendDevicePackageReadyEmail).mockResolvedValue({
      delivered: true,
      delivery: "email",
    });
  });

  it("menerima koma dan titik desimal", async () => {
    await submit("12,5");
    expect(sentReference()).toBe(12.5);
    await submit(" 12.5 ");
    expect(sentReference()).toBe(12.5);
  });

  it("membedakan kolom yang dikosongkan dari kolom yang tidak dikirim", async () => {
    // Dikosongkan: diteruskan sebagai angka yang tidak sah, supaya ditolak.
    await submit("");
    expect(sentReference()).toBeNaN();
    await submit("sepuluh");
    expect(sentReference()).toBeNaN();
    // Situs versi sebelumnya tidak punya kolomnya: angkanya tidak diubah.
    await submit();
    expect(sentReference()).toBeUndefined();
  });

  it("mengatakan kapan jarak sensor yang baru mulai dipakai", async () => {
    answerWith({ fromCm: 1, toCm: 12.5 });

    expect(await submit("12.5")).toMatchObject({
      message:
        "Paket ganti firmware sudah dibuat dan tautannya sudah dikirim ke email pengaju. Kunci lama dan jarak sensor 1 cm tetap berlaku sampai firmware baru mengirim pertama kali. Sesudah itu FTM memakai 12,5 cm.",
      status: "success",
    });
  });

  it("memakai kalimat yang sama seperti dulu bila jarak sensornya tetap", async () => {
    expect(await submit("10")).toMatchObject({
      message:
        "Paket ganti firmware sudah dibuat dan tautannya sudah dikirim ke email pengaju. Kunci lama tetap berlaku sampai firmware baru mengirim pertama kali.",
      status: "success",
    });

    vi.mocked(sendDevicePackageReadyEmail).mockResolvedValue({
      delivered: false,
      delivery: "none",
      reason: "SMTP belum dikonfigurasi.",
    });
    expect(await submit("10")).toMatchObject({
      message:
        "Paket ganti firmware sudah dibuat, tetapi emailnya belum terkirim. Unduh paketnya di sini. Kunci lama tetap berlaku sampai firmware baru mengirim pertama kali.",
      status: "success",
    });
  });

  it("meneruskan alasan penolakan kepada admin", async () => {
    vi.mocked(prepareFirmwareChangePackage).mockRejectedValue(
      new Error("Jarak sensor ke garis penuh minimal 2 cm."),
    );

    expect(await submit("1")).toEqual({
      message: "Jarak sensor ke garis penuh minimal 2 cm.",
      status: "error",
    });
    expect(sendDevicePackageReadyEmail).not.toHaveBeenCalled();
  });
});

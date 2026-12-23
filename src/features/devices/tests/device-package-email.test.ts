import { afterEach, describe, expect, it, vi } from "vitest";

const mail = vi.hoisted(() => ({ createTransport: vi.fn(), send: vi.fn() }));
vi.mock("nodemailer", () => ({
  default: { createTransport: mail.createTransport },
}));

import {
  buildDevicePackageEmail,
  describePackageContents,
  sendDevicePackageReadyEmail,
  type DevicePackageEmail,
} from "../server/device-package-email";

const V1_PATHS = [
  "solar_tank_firmware.ino",
  "device_config.h",
  "hardware_profile.h",
  "README_LANGKAH_UPLOAD.md",
  "manifest.json",
];

const email: DevicePackageEmail = {
  deviceCode: "sto-contoh-01",
  downloadExpiresAt: "2026-12-30T17:00:00.000Z",
  downloadUrl:
    "https://ftm.example.test/api/device-packages/download?token=dpt_x&y=1",
  firmwareVersion: "v1",
  packagePaths: V1_PATHS,
  purpose: "initial",
  requestCode: "DR-1",
  siteName: "STO <Contoh>",
};

describe("email paket perangkat", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetAllMocks();
  });

  it("menyebut isi ZIP yang sebenarnya untuk setiap firmware", () => {
    expect(describePackageContents(V1_PATHS)).toBe(
      "Isi ZIP: 5 berkas. Mulai dari README_LANGKAH_UPLOAD.md; langkah pemasangannya ada di sana.",
    );
    expect(
      describePackageContents(
        [...V1_PATHS, "sensor.ino", "net.h"].map(
          (name) => `solar_tank_firmware/${name}`,
        ),
      ),
    ).toBe(
      "Isi ZIP: 7 berkas di dalam folder solar_tank_firmware. Mulai dari README_LANGKAH_UPLOAD.md; langkah pemasangannya ada di sana.",
    );
    expect(describePackageContents([])).toBeNull();
  });

  it("membedakan perangkat baru dan ganti firmware", () => {
    const first = buildDevicePackageEmail(email);
    const change = buildDevicePackageEmail({
      ...email,
      firmwareVersion: "v2",
      purpose: "firmware_change",
    });

    expect(first.subject).toBe("Firmware FTM siap - sto-contoh-01");
    expect(first.text).toContain("sudah disetujui");
    expect(first.text).toContain("31 Des 2026, 00.00 WIB");
    expect(change.subject).toBe(
      "Paket ganti firmware FTM siap - sto-contoh-01",
    );
    expect(change.text).toContain("ke firmware v2");
    expect(change.text).not.toContain("disetujui");
  });

  it("mengamankan teks yang masuk ke HTML", () => {
    const { html } = buildDevicePackageEmail(email);

    expect(html).toContain("STO &lt;Contoh&gt;");
    expect(html).not.toContain("STO <Contoh>");
    expect(html).toContain("token=dpt_x&amp;y=1");
  });

  it("melaporkan server email yang mati tanpa menggagalkan aksinya", async () => {
    vi.stubEnv("SMTP_HOST", "smtp.example.test");
    vi.stubEnv("SMTP_PORT", "587");
    vi.stubEnv("SMTP_USER", "pengguna");
    vi.stubEnv("SMTP_PASS", "rahasia-uji");
    vi.stubEnv("SMTP_FROM", "ftm@example.test");
    mail.send.mockRejectedValue(
      Object.assign(new Error("connect ETIMEDOUT pengguna@smtp"), {
        code: "ETIMEDOUT",
      }),
    );
    mail.createTransport.mockReturnValue({ sendMail: mail.send });

    expect(
      await sendDevicePackageReadyEmail("petugas@example.test", email),
    ).toEqual({
      delivered: false,
      delivery: "none",
      reason: "Server email tidak menerima pesan (ETIMEDOUT).",
    });
    expect(mail.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({ connectionTimeout: 10_000 }),
    );
  });
});

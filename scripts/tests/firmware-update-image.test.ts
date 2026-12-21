import { describe, expect, it } from "vitest";

import { toUpdateImageConfig } from "../firmware-update-image.mjs";

// Skrip pembuat image pembaruan: identitas dikosongkan, mode image pembaruan
// dinyalakan, dan versi di bawah 2.2.0 ditolak.
const CONFIG = [
  '#define SOLARTANK_API_BASE_URL "https://server.example.test"',
  '#define SOLARTANK_DEVICE_CODE "device-contoh-1"',
  '#define SOLARTANK_DEVICE_KEY "stk_kunci-uji-yang-panjang"',
  '#define SOLARTANK_WIFI_SSID "wifi-uji"',
  '#define SOLARTANK_WIFI_PASSWORD "sandi-uji-123"',
  "#define SOLARTANK_TANK_CAPACITY_LITER 1200",
  "",
].join("\n");

describe("firmware-update-image", () => {
  it("mengosongkan identitas dan menyalakan mode image pembaruan", () => {
    const result = toUpdateImageConfig(CONFIG, "2.2.1") as {
      config: string;
      deviceCode: string;
      secrets: string[];
    };
    for (const name of [
      "SOLARTANK_API_BASE_URL",
      "SOLARTANK_DEVICE_CODE",
      "SOLARTANK_DEVICE_KEY",
      "SOLARTANK_WIFI_SSID",
      "SOLARTANK_WIFI_PASSWORD",
    ]) {
      expect(result.config).toContain(`#define ${name} ""`);
    }
    expect(result.config).toContain("#define SOLARTANK_UPDATE_IMAGE 1");
    expect(result.config).toContain(
      '#define SOLARTANK_UPDATE_TARGET_DEVICE "device-contoh-1"',
    );
    expect(result.config).toContain(
      '#define SOLARTANK_FIRMWARE_RELEASE "2.2.1"',
    );
    expect(result.config).toContain(
      "#define SOLARTANK_TANK_CAPACITY_LITER 1200",
    );
    expect(result.config).not.toContain("stk_kunci-uji-yang-panjang");
    expect(result.config).not.toContain("sandi-uji-123");
    expect(result.secrets).toEqual(
      expect.arrayContaining([
        "stk_kunci-uji-yang-panjang",
        "sandi-uji-123",
        "wifi-uji",
      ]),
    );
  });

  it("menolak versi di bawah 2.2.0 dan versi yang tidak sah", () => {
    expect(() => toUpdateImageConfig(CONFIG, "2.1.9")).toThrow(
      /minimal 2\.2\.0/,
    );
    expect(() => toUpdateImageConfig(CONFIG, "v2")).toThrow(/angka/);
  });
});

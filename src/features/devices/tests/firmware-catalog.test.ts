import { describe, expect, it } from "vitest";

import type { MonitoringFirmwareTemplate } from "@/features/monitoring/types/monitoring";
import { findNewestFirmware } from "../domain/firmware-catalog";

function template(
  id: string,
  version: string,
  changes: Partial<MonitoringFirmwareTemplate> = {},
): MonitoringFirmwareTemplate {
  return {
    displayName: `Firmware ${version}`,
    id,
    isActive: true,
    sourcePath: `firmware/templates/${id}`,
    templateKey: "contoh-ultrasonic",
    version,
    ...changes,
  };
}

describe("firmware terbaru untuk paket alat", () => {
  it("memilih versi tertinggi, juga setelah versi 9", () => {
    const templates = [
      template("a", "v1"),
      template("b", "v10"),
      template("c", "v2"),
    ];

    expect(findNewestFirmware(templates, "a")?.version).toBe("v10");
    expect(findNewestFirmware(templates, "b")?.version).toBe("v10");
  });

  it("melewati keluarga firmware lain dan versi yang sudah tidak aktif", () => {
    const templates = [
      template("a", "v1"),
      template("b", "v2"),
      template("c", "v3", { isActive: false }),
      template("d", "v9", { templateKey: "contoh-tekanan" }),
    ];

    expect(findNewestFirmware(templates, "a")?.id).toBe("b");
  });

  it("tidak menebak bila firmware pengajuannya tidak dikenal", () => {
    expect(findNewestFirmware([template("a", "v1")], "tidak-ada")).toBeNull();
  });
});

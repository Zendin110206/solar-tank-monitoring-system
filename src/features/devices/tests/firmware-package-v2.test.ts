import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { generateKeyPairSync } from "node:crypto";

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createFirmwarePackageBundle,
  listFirmwarePackagePaths,
  renderDeviceConfigHeader,
} from "../server/firmware-package";
import {
  getExpectedReportIntervalSec,
  summarizeDeviceFirmware,
} from "../domain/firmware-catalog";
import type {
  MonitoringDeviceRequest,
  MonitoringFirmwareTemplate,
  MonitoringHardwareProfile,
} from "@/features/monitoring/types/monitoring";

// Paket firmware v2 harus lengkap (semua berkas sketsa v2 + berkas buatan
// server) dan aman (Wi-Fi kosong, sandi OTA acak per paket, tanpa kunci OTA).

const V2_FOLDER = path.join(
  process.cwd(),
  "firmware/templates/solartank-esp8266-ultrasonic-v2",
);

const FIRMWARE_V2: MonitoringFirmwareTemplate = {
  displayName: "SolarTank ESP8266 Ultrasonic v2 (hemat kirim)",
  expectedReportIntervalSec: 120,
  id: "firmware-template-esp8266-ultrasonic-v2",
  isActive: true,
  sourcePath: "firmware/templates/solartank-esp8266-ultrasonic-v2",
  templateKey: "solartank-esp8266-ultrasonic",
  version: "v2",
};

const HARDWARE_PROFILE: MonitoringHardwareProfile = {
  boardFamily: "esp8266",
  boardLabel: "NodeMCU 1.0 ESP-12E",
  code: "nodemcu-hcsr04-rectangular-v1",
  echoPin: "D6",
  firmwareTemplateId: "firmware-template-esp8266-ultrasonic-v1",
  id: "hardware-profile-nodemcu-hcsr04-rectangular-v1",
  isActive: true,
  name: "NodeMCU ESP8266 + HC-SR04 untuk tangki balok",
  reportIntervalMs: 20000,
  sensorType: "HC-SR04",
  supportedTankShape: "rectangular",
  triggerPin: "D5",
};

const DEVICE_REQUEST: MonitoringDeviceRequest = {
  adminReviewedAt: null,
  adminReviewedByUserId: null,
  areaLabel: "Area Contoh",
  regionalLabel: "TREG 5",
  wilayahLabel: "TIF 3",
  capacityLiter: 1200,
  consumptionLiterPerHour: 5.25,
  createdAt: "2026-12-21T00:00:00.000Z",
  criticalLevelPercent: 15,
  deviceCode: "device-contoh-v2-main",
  deviceLabel: "NodeMCU utama STO Contoh V2",
  deviceSensorType: "fuel",
  dieselEngineCapacityKva: 40,
  firmwareTemplateId: FIRMWARE_V2.id,
  hardwareProfileId: HARDWARE_PROFILE.id,
  heightCm: 100,
  id: "device-request-v2",
  latitude: 0,
  lengthCm: 150,
  longitude: 0,
  loadUnit: "kw",
  loadValue: 20,
  lowLevelPercent: 30,
  cosPhi: 0.8,
  rejectionReason: null,
  requesterEmail: "petugas@example.test",
  requesterUserId: "user-1",
  requestCode: "REQ-CONTOH-V2-20261221-ABC123",
  sensorMountHeightCm: 110,
  siteCode: "CONTOH-V2",
  siteName: "STO Contoh V2",
  status: "pending_admin_review",
  tankShape: "rectangular",
  updatedAt: "2026-12-21T00:00:00.000Z",
  validationWarnings: [],
  widthCm: 80,
};

const DEVICE_KEY = "stk_kunci_uji_paket_v2";
const BASE_URL = "https://api.example.test";

function buildBundle(
  packagePurpose: "initial" | "firmware_change" = "initial",
) {
  return createFirmwarePackageBundle({
    appBaseUrl: BASE_URL,
    deviceKey: DEVICE_KEY,
    firmwareTemplate: FIRMWARE_V2,
    hardwareProfile: HARDWARE_PROFILE,
    packagePurpose,
    request: DEVICE_REQUEST,
  });
}

function fileText(
  bundle: Awaited<ReturnType<typeof buildBundle>>,
  name: string,
): string {
  const file = bundle.files.find(
    (item) => item.path === `solar_tank_firmware/${name}`,
  );
  if (!file) throw new Error(`Berkas ${name} tidak ada di paket.`);
  return file.content.toString("utf8");
}

function v2SourceNames(): string[] {
  return readdirSync(V2_FOLDER, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        (entry.name.endsWith(".ino") || entry.name.endsWith(".h")),
    )
    .map((entry) => entry.name);
}

describe("paket firmware v2", () => {
  it("berisi semua berkas sketsa v2 apa adanya di dalam satu folder sketsa", async () => {
    const bundle = await buildBundle();
    const sources = v2SourceNames();

    expect(sources).toContain("solar_tank_firmware.ino");
    expect(sources).toContain("network_report.ino");
    expect(bundle.files[0]?.path).toBe(
      "solar_tank_firmware/solar_tank_firmware.ino",
    );
    expect(bundle.files.map((file) => file.path).sort()).toEqual(
      [
        ...sources,
        "device_config.h",
        "hardware_profile.h",
        "README_LANGKAH_UPLOAD.md",
        "manifest.json",
      ]
        .map((name) => `solar_tank_firmware/${name}`)
        .sort(),
    );
    for (const name of sources) {
      expect(fileText(bundle, name)).toBe(
        readFileSync(path.join(V2_FOLDER, name), "utf8"),
      );
    }
    expect(bundle.filename).toMatch(
      /^solartank-v2-device-contoh-v2-main-\d{8}\.zip$/,
    );
    expect(bundle.zipBuffer.subarray(0, 4).toString("hex")).toBe("504b0304");
  });

  it("memakai konfigurasi perangkat yang sama dengan v1 ditambah Wi-Fi kosong dan sandi OTA acak", async () => {
    const bundle = await buildBundle();
    const config = fileText(bundle, "device_config.h");
    const v1Config = renderDeviceConfigHeader({
      appBaseUrl: BASE_URL,
      deviceKey: DEVICE_KEY,
      request: DEVICE_REQUEST,
    });

    expect(config.startsWith(v1Config)).toBe(true);
    expect(config).toContain('#define SOLARTANK_WIFI_SSID ""');
    expect(config).toContain('#define SOLARTANK_WIFI_PASSWORD ""');
    expect(config).toMatch(
      /#define SOLARTANK_OTA_PASSWORD "[A-Za-z0-9_-]{24}"\n/,
    );
    expect(config).not.toContain("SOLARTANK_TLS_INSECURE_LAB");
  });

  it("membuat sandi OTA baru untuk setiap paket dan tidak menuliskannya di luar device_config.h", async () => {
    const first = await buildBundle();
    const second = await buildBundle();
    const otaOf = (bundle: typeof first) =>
      /SOLARTANK_OTA_PASSWORD "([^"]+)"/.exec(
        fileText(bundle, "device_config.h"),
      )?.[1];
    const firstOta = otaOf(first);

    expect(firstOta).toBeTruthy();
    expect(firstOta).not.toBe(otaOf(second));
    for (const file of first.files) {
      if (file.path.endsWith("device_config.h")) continue;
      const text = file.content.toString("utf8");
      expect(text).not.toContain(firstOta);
      expect(text).not.toContain(DEVICE_KEY);
    }
  });

  it("tidak membawa kunci OTA apa pun, jadi OTA lewat jaringan mati", async () => {
    const bundle = await buildBundle();
    const names = bundle.files.map((file) => path.basename(file.path));

    expect(names).not.toContain("public.key");
    expect(names.some((name) => name.endsWith(".key"))).toBe(false);
    expect(
      bundle.files.some((file) =>
        file.content.toString("utf8").includes("BEGIN PRIVATE KEY"),
      ),
    ).toBe(false);
    expect(JSON.parse(fileText(bundle, "manifest.json"))).toMatchObject({
      deviceCode: "device-contoh-v2-main",
      expectedReportIntervalSec: 120,
      firmwareTemplate: { version: "v2" },
      otaEnabled: false,
      packagePurpose: "initial",
      programRelease: "2.3.0",
    });
  });

  it("menyebut versi program dan pilihan menu Tools yang aman", async () => {
    const bundle = await buildBundle();
    const readme = fileText(bundle, "README_LANGKAH_UPLOAD.md");
    const header = fileText(bundle, "remote_maintenance.h");

    // Sama dengan versi yang dilaporkan alat saat check-in.
    expect(header).toContain('#define SOLARTANK_FIRMWARE_RELEASE "2.3.0"');
    expect(readme).toContain("Versi program: 2.3.0");
    expect(readme).toContain("Jarak sensor ke garis penuh: 110 cm.");
    expect(readme).toContain("4MB (FS:2MB OTA:~1019KB)");
    expect(readme).toContain("Identitas terbaca ulang dari penyimpanan");
    // Paket tidak butuh baris tambahan yang ditempel tangan.
    expect(readme).not.toMatch(/tempel|SOLARTANK_TLS|SOLARTANK_UPDATE_CHUNK/);
  });

  it("menjelaskan aturan kunci lama di catatan paket ganti firmware", async () => {
    const initial = fileText(await buildBundle(), "README_LANGKAH_UPLOAD.md");
    const change = fileText(
      await buildBundle("firmware_change"),
      "README_LANGKAH_UPLOAD.md",
    );

    expect(initial).toContain("SOLARTANK_WIFI_SSID");
    expect(initial).not.toContain("Kunci lama");
    expect(change).toContain("Kunci lama di alat tetap berlaku");
  });
});

describe("interval lapor menurut firmware", () => {
  it("memakai interval firmware bila ada, dan profil hardware bila tidak", () => {
    expect(
      getExpectedReportIntervalSec({
        firmwareTemplate: { expectedReportIntervalSec: 120 },
        hardwareProfile: { reportIntervalMs: 20000 },
      }),
    ).toBe(120);
    expect(
      getExpectedReportIntervalSec({
        firmwareTemplate: { expectedReportIntervalSec: null },
        hardwareProfile: { reportIntervalMs: 20000 },
      }),
    ).toBe(20);
    expect(
      getExpectedReportIntervalSec({
        firmwareTemplate: {},
        hardwareProfile: { reportIntervalMs: 1000 },
      }),
    ).toBe(5);
    expect(
      getExpectedReportIntervalSec({
        firmwareTemplate: { expectedReportIntervalSec: 3 },
        hardwareProfile: { reportIntervalMs: 20000 },
      }),
    ).toBe(20);
  });
});

describe("daftar isi ZIP", () => {
  it("membaca kembali semua nama berkas dari ZIP yang dibuat", async () => {
    const bundle = await buildBundle();

    expect(listFirmwarePackagePaths(bundle.zipBuffer)).toEqual(
      bundle.files.map((file) => file.path),
    );
    expect(listFirmwarePackagePaths(Buffer.from("bukan zip"))).toEqual([]);
  });
});

describe("ringkasan firmware per pengajuan", () => {
  const base = {
    activatedAt: null,
    filename: "paket.zip",
    firstDownloadedAt: null,
    generatedAt: "2026-12-01T00:00:00.000Z",
    packagePurpose: "initial" as const,
    packageStatus: "activated",
    requestId: "req-1",
    sensorMountHeightCm: null,
    tankSensorMountHeightCm: 10,
  };

  it("memakai paket aktif terakhir sebagai firmware terpasang dan paket ganti yang belum terpasang sebagai menunggu", () => {
    expect(
      summarizeDeviceFirmware([
        {
          ...base,
          activatedAt: "2026-12-01T01:00:00.000Z",
          firmwareVersion: "v1",
        },
        {
          ...base,
          // Waktu aktif bisa lebih awal (jam kiriman), tetapi paket ini dibuat
          // sesudah paket awal, jadi inilah firmware yang terpasang.
          activatedAt: "2026-11-30T01:00:00.000Z",
          firmwareVersion: "v2",
          generatedAt: "2026-12-10T00:00:00.000Z",
          packagePurpose: "firmware_change",
          sensorMountHeightCm: 10,
        },
        {
          ...base,
          firmwareVersion: "v1",
          generatedAt: "2026-12-11T00:00:00.000Z",
          packagePurpose: "firmware_change",
          packageStatus: "downloaded",
          sensorMountHeightCm: 12.5,
        },
        {
          ...base,
          activatedAt: "2026-12-02T01:00:00.000Z",
          firmwareVersion: "v1",
          requestId: "req-2",
        },
      ]),
    ).toEqual([
      {
        installedVersion: "v2",
        pendingChange: {
          downloaded: true,
          firmwareVersion: "v1",
          generatedAt: "2026-12-11T00:00:00.000Z",
        },
        // Tombol unduh memberikan paket yang paling akhir dibuat.
        package: {
          filename: "paket.zip",
          firmwareVersion: "v1",
          generatedAt: "2026-12-11T00:00:00.000Z",
          state: "downloaded",
        },
        requestId: "req-1",
        // Selama paketnya menunggu, FTM tetap memakai angka tangkinya.
        sensorReference: { currentCm: 10, waitingCm: 12.5 },
      },
      {
        installedVersion: "v1",
        package: {
          filename: "paket.zip",
          firmwareVersion: "v1",
          generatedAt: "2026-12-01T00:00:00.000Z",
          state: "installed",
        },
        pendingChange: null,
        requestId: "req-2",
        sensorReference: { currentCm: 10, waitingCm: null },
      },
    ]);
  });

  it("tidak menganggap paket awal yang belum aktif sebagai firmware terpasang", () => {
    expect(
      summarizeDeviceFirmware([
        { ...base, firmwareVersion: "v2", packageStatus: "downloaded" },
      ]),
    ).toMatchObject([
      {
        installedVersion: null,
        package: { firmwareVersion: "v2", state: "downloaded" },
        pendingChange: null,
        requestId: "req-1",
      },
    ]);
  });
});

describe("paket firmware v2 dengan pemeliharaan jarak jauh", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("membawa public.key (kunci publik saja) bila server punya kunci tanda tangan", async () => {
    const { publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    const pem = String(publicKey.export({ type: "spki", format: "pem" }));
    vi.stubEnv("FTM_FIRMWARE_SIGNING_PUBLIC_KEY", pem.replaceAll("\n", "\\n"));
    const bundle = await buildBundle();
    const names = bundle.files.map((file) => file.path);

    expect(names).toContain("solar_tank_firmware/public.key");
    expect(names).toContain("solar_tank_firmware/remote_maintenance.h");
    expect(names).toContain("solar_tank_firmware/remote_maintenance.ino");
    expect(fileText(bundle, "public.key")).toBe(pem);
    expect(
      bundle.files.some((file) =>
        file.content.toString("utf8").includes("PRIVATE KEY"),
      ),
    ).toBe(false);
    expect(fileText(bundle, "device_config.h")).toContain(
      "#define SOLARTANK_LOCAL_OTA_ENABLED 0",
    );
    expect(fileText(bundle, "README_LANGKAH_UPLOAD.md")).toContain(
      "pembaruan program",
    );
    const manifest = JSON.parse(fileText(bundle, "manifest.json"));
    expect(manifest).toMatchObject({
      otaEnabled: false,
      remoteUpdateEnabled: true,
    });
    expect(manifest.files).toContain("solar_tank_firmware/public.key");
  });

  it("tanpa kunci publik: tanpa public.key, OTA lokal tetap mati, setelan jarak jauh dijelaskan", async () => {
    vi.stubEnv("FTM_FIRMWARE_SIGNING_PUBLIC_KEY", "");
    const bundle = await buildBundle();

    expect(bundle.files.some((file) => file.path.endsWith("public.key"))).toBe(
      false,
    );
    expect(fileText(bundle, "device_config.h")).toContain(
      "#define SOLARTANK_LOCAL_OTA_ENABLED 0",
    );
    expect(fileText(bundle, "README_LANGKAH_UPLOAD.md")).toContain(
      "Pembaruan program lewat internet MATI",
    );
    expect(JSON.parse(fileText(bundle, "manifest.json"))).toMatchObject({
      remoteUpdateEnabled: false,
    });
  });
});

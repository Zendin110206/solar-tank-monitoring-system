import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  buildTargetStamp,
  FIRMWARE_CHUNK_MAX_BYTES,
  FIRMWARE_CHUNK_OFFER_BYTES,
  findTargetStamps,
  imageContainsDeviceKey,
  formatCheckInReply,
  parseCheckInReport,
  parseKeyValueText,
  parsePercentTenths,
  validateRemoteSettings,
} from "../domain/remote-maintenance";

const BASE_REPORT = [
  "release=2.1.0",
  "profile=nodemcu-hcsr04-rectangular-v1",
  "remote_ota=1",
  "sample_sec=20",
  "heartbeat_sec=120",
  "change_percent=3.0",
  "change_liter=0.00",
].join("\n");

describe("setelan jarak jauh", () => {
  it("menerima batas yang sama dengan firmware dan menolak di luarnya", () => {
    const ok = {
      sampleIntervalSec: 20,
      heartbeatIntervalSec: 120,
      changePercentTenths: 30,
    };
    expect(validateRemoteSettings(ok).ok).toBe(true);
    expect(validateRemoteSettings({ ...ok, sampleIntervalSec: 5 }).ok).toBe(
      true,
    );
    expect(validateRemoteSettings({ ...ok, sampleIntervalSec: 4 }).ok).toBe(
      false,
    );
    expect(validateRemoteSettings({ ...ok, sampleIntervalSec: 301 }).ok).toBe(
      false,
    );
    expect(validateRemoteSettings({ ...ok, heartbeatIntervalSec: 29 }).ok).toBe(
      false,
    );
    expect(
      validateRemoteSettings({ ...ok, heartbeatIntervalSec: 601 }).ok,
    ).toBe(false);
    expect(
      validateRemoteSettings({
        ...ok,
        sampleIntervalSec: 60,
        heartbeatIntervalSec: 30,
      }).ok,
    ).toBe(false);
    // Tanda hidup minimal 2 x ukur (sama dengan firmware): 30/30 dan 30/59
    // ditolak, 30/60 diterima.
    for (const heartbeatIntervalSec of [30, 59]) {
      expect(
        validateRemoteSettings({
          ...ok,
          sampleIntervalSec: 30,
          heartbeatIntervalSec,
        }),
      ).toEqual({
        ok: false,
        error: "Interval tanda hidup minimal 2 kali interval ukur.",
      });
    }
    expect(
      validateRemoteSettings({
        ...ok,
        sampleIntervalSec: 30,
        heartbeatIntervalSec: 60,
      }).ok,
    ).toBe(true);
    expect(validateRemoteSettings({ ...ok, changePercentTenths: 9 }).ok).toBe(
      false,
    );
    expect(validateRemoteSettings({ ...ok, changePercentTenths: 201 }).ok).toBe(
      false,
    );
    expect(validateRemoteSettings({ ...ok, sampleIntervalSec: 20.5 }).ok).toBe(
      false,
    );
    expect(
      validateRemoteSettings({ ...ok, sampleIntervalSec: Number.NaN }).ok,
    ).toBe(false);
  });

  it("membaca persen dengan satu angka desimal", () => {
    expect(parsePercentTenths("3")).toBe(30);
    expect(parsePercentTenths("3.0")).toBe(30);
    expect(parsePercentTenths("3,5")).toBe(35);
    expect(parsePercentTenths("3.55")).toBeNull();
    expect(parsePercentTenths("-1")).toBeNull();
    expect(parsePercentTenths("")).toBeNull();
  });
});

describe("ukuran potongan pembaruan", () => {
  const template = path.join(
    process.cwd(),
    "firmware/templates/solartank-esp8266-ultrasonic-v2",
  );
  const compiledDefault = (file: string, name: string) => {
    const source = readFileSync(path.join(template, file), "utf8");
    const match = source.match(new RegExp(`#define ${name} (\\d+)`));
    return Number(match?.[1]);
  };

  it("server menawarkan ukuran yang sama dengan bawaan firmware v2", () => {
    expect(
      compiledDefault("remote_maintenance.h", "SOLARTANK_UPDATE_CHUNK_BYTES"),
    ).toBe(FIRMWARE_CHUNK_OFFER_BYTES);
  });

  it("satu potongan dan kepala jawabannya muat di buffer terima alat", () => {
    const receiveBuffer = compiledDefault(
      "ftm_v2_config.h",
      "SOLARTANK_TLS_FULL_RECEIVE_BUFFER",
    );
    expect(FIRMWARE_CHUNK_OFFER_BYTES + 1024).toBeLessThanOrEqual(
      receiveBuffer,
    );
  });

  it("pemeriksaan memori sebelum unduhan memakai buffer yang sama dengan koneksinya", () => {
    const source = (file: string) =>
      readFileSync(path.join(template, file), "utf8");
    const maintenance = source("remote_maintenance.ino");
    // Satu fungsi untuk rencana buffer; menghitung sendiri di sini pernah
    // membuat unduhan dimulai walaupun tidak muat.
    expect(maintenance).toContain("httpsConnection.bufferPlan(");
    expect(maintenance).not.toMatch(/planTlsBuffers(For)?\(/);
    expect(source("network_report.ino")).not.toMatch(/planTlsBuffers(For)?\(/);
    expect(source("https_connection.h")).toMatch(
      /bool prepare\([\s\S]*?TlsBufferPlan plan = bufferPlan\(url\);/,
    );
  });

  it("permintaan lebih besar dari alat versi lama tetap boleh", () => {
    // 2.2.0 meminta sampai 8 KB bila server menawarkan lebih.
    expect(FIRMWARE_CHUNK_MAX_BYTES).toBeGreaterThanOrEqual(8192);
  });
});

describe("teks kunci=nilai", () => {
  it("menolak baris rusak, kunci dobel, dan karakter kontrol", () => {
    expect(parseKeyValueText("a=1\nb=2\r\n").ok).toBe(true);
    expect(parseKeyValueText("tanpa-sama-dengan").ok).toBe(false);
    expect(parseKeyValueText("a=1\na=2").ok).toBe(false);
    expect(parseKeyValueText("a=ada spasi").ok).toBe(false);
    expect(parseKeyValueText("A=1").ok).toBe(false);
    expect(parseKeyValueText("a=\u0001").ok).toBe(false);
  });

  it("membaca laporan check-in lengkap", () => {
    const parsed = parseCheckInReport(
      `${BASE_REPORT}\nconfig_id=cfg_abcdefgh\nupdate_failed=upd_abcdefgh\nupdate_reason=signature\nlain=diabaikan`,
    );
    expect(parsed).toEqual({
      ok: true,
      report: {
        release: "2.1.0",
        hardwareProfileCode: "nodemcu-hcsr04-rectangular-v1",
        remoteOtaEnabled: true,
        settings: {
          sampleIntervalSec: 20,
          heartbeatIntervalSec: 120,
          changePercentTenths: 30,
        },
        changeThresholdLiter: 0,
        appliedConfigId: "cfg_abcdefgh",
        rejectedConfig: null,
        installedUpdateId: null,
        failedUpdate: { id: "upd_abcdefgh", reason: "signature" },
      },
    });
  });

  it("menolak laporan yang kurang atau alasan tanpa id", () => {
    expect(
      parseCheckInReport(BASE_REPORT.replace("release=2.1.0", "")).ok,
    ).toBe(false);
    expect(
      parseCheckInReport(`${BASE_REPORT}\nupdate_reason=signature`).ok,
    ).toBe(false);
    expect(
      parseCheckInReport(`${BASE_REPORT}\nconfig_rejected=cfg_abcdefgh`).ok,
    ).toBe(false);
    expect(
      parseCheckInReport(
        `${BASE_REPORT}\nupdate_failed=upd_abcdefgh\nupdate_reason=bukan-kode`,
      ).ok,
    ).toBe(false);
    expect(parseCheckInReport(BASE_REPORT.replace("2.1.0", "v2")).ok).toBe(
      false,
    );
  });

  it("menulis jawaban yang bisa dibaca parser yang sama", () => {
    const text = formatCheckInReply({
      checkInIntervalSec: 3600,
      config: {
        id: "cfg_abcdefgh",
        sampleIntervalSec: 30,
        heartbeatIntervalSec: 300,
        changePercentTenths: 45,
      },
      update: null,
    });
    expect(text).toBe(
      "ftm_check_in=1\ncheck_in_sec=3600\nconfig_id=cfg_abcdefgh\nsample_sec=30\nheartbeat_sec=300\nchange_percent=4.5\n",
    );
    expect(parseKeyValueText(text).ok).toBe(true);
  });
});

describe("cap target image", () => {
  it("menemukan cap yang dibuat firmware", () => {
    const stamp = buildTargetStamp({
      deviceCode: "device-contoh-1",
      hardwareProfileCode: "nodemcu-hcsr04-rectangular-v1",
      release: "2.1.0",
    });
    const image = Buffer.concat([
      Buffer.from([0xe9, 1, 2, 3]),
      Buffer.from(`${stamp}\0`, "ascii"),
      Buffer.alloc(64, 0xff),
    ]);
    // Teks sama persis dengan tes firmware (remote_maintenance_tests.h).
    expect(stamp).toBe(
      "FTM-TARGET|device-contoh-1|nodemcu-hcsr04-rectangular-v1|2.1.0|update|",
    );
    expect(findTargetStamps(image)).toEqual([
      {
        deviceCode: "device-contoh-1",
        hardwareProfileCode: "nodemcu-hcsr04-rectangular-v1",
        release: "2.1.0",
        kind: "update",
      },
    ]);
    // Cap program USB dan cap model lama (tanpa jenis) dikenali sebagai bukan
    // image pembaruan.
    const usb = buildTargetStamp({
      deviceCode: "device-contoh-1",
      hardwareProfileCode: "nodemcu-hcsr04-rectangular-v1",
      release: "2.1.0",
      kind: "usb",
    });
    expect(findTargetStamps(Buffer.from(`${usb}\0`))[0]?.kind).toBe("usb");
    expect(
      findTargetStamps(
        Buffer.from(
          "FTM-TARGET|device-contoh-1|nodemcu-hcsr04-rectangular-v1|2.1.0|\0",
        ),
      )[0]?.kind,
    ).toBeNull();
    expect(findTargetStamps(Buffer.alloc(32))).toEqual([]);
    expect(
      findTargetStamps(Buffer.concat([image, Buffer.from(stamp, "ascii")])),
    ).toHaveLength(2);
  });
});

describe("kunci perangkat di dalam image", () => {
  it("mengenali pola kunci buatan server dan tidak salah tangkap", () => {
    const key = `stk_${"A".repeat(43)}`;
    expect(imageContainsDeviceKey(Buffer.from(`xx${key}\0yy`))).toBe(true);
    expect(imageContainsDeviceKey(Buffer.from("stk_pendek\0"))).toBe(false);
    expect(imageContainsDeviceKey(Buffer.alloc(1024, 0xff))).toBe(false);
  });
});

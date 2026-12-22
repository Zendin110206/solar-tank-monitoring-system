import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  cancelFirmwareUpdate,
  listRemoteMaintenanceStatus,
  registerFirmwareImage,
} from "../../server/remote-maintenance-service";
import { verifyFirmwareImageSignature } from "../../server/firmware-image-store";
import {
  createTestDatabase,
  type TestDatabase,
} from "@/features/monitoring/tests/integration/mysql-test-database";
import {
  checkIn,
  createActiveDevice,
  fetchChunk,
  makeImage,
  makeSigningKeys,
  reportText,
  rows,
  sha256,
  stubRemoteMaintenanceEnv,
  type ActiveDevice,
  type TestKeys,
} from "./remote-maintenance-fixture";
import { createPublicKey } from "node:crypto";
import {
  FIRMWARE_CHUNK_OFFER_BYTES,
  STANDARD_FLASH_LAYOUT,
} from "../../domain/remote-maintenance";

// Tes integrasi pembaruan program jarak jauh (MySQL lokal, route asli, folder
// image sementara). Setiap penolakan memeriksa bahwa tidak ada baris dan tidak
// ada berkas yang tertinggal.

const keys = vi.hoisted(() => [] as string[]);

vi.mock("../../server/device-key", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("../../server/device-key")>();
  return {
    ...original,
    createDeviceKey: () => {
      const key = `kunci-uji-pembaruan-jarak-jauh-${keys.length + 1}`;
      keys.push(key);
      return key;
    },
  };
});

let database: TestDatabase;
let imageDirectory: string;
let signing: TestKeys;
let device: ActiveDevice;
let other: ActiveDevice;

const CHUNK = 16384;

async function updates(deviceId = device.deviceId) {
  return rows<{
    id: string;
    status: string;
    attempt_count: number;
    last_error: string | null;
  }>(
    database,
    "SELECT id, status, attempt_count, last_error FROM monitoring_device_firmware_updates WHERE device_id = ? ORDER BY created_at, id",
    [deviceId],
  );
}

async function imageCount() {
  const [row] = await rows<{ total: number }>(
    database,
    "SELECT COUNT(*) AS total FROM monitoring_firmware_images",
  );
  return {
    rows: Number(row?.total ?? 0),
    files: readdirSync(imageDirectory).length,
  };
}

function register(
  image: Buffer,
  {
    release = "2.2.1",
    requestId = device.requestId,
    expectedSha256 = sha256(image),
  }: { release?: string; requestId?: string; expectedSha256?: string } = {},
) {
  return registerFirmwareImage({
    adminUserId: "usr_admin",
    requestId,
    image,
    release,
    expectedSha256,
  });
}

async function downloadAll(updateId: string, size: number) {
  const parts: Buffer[] = [];
  for (let offset = 0; offset < size; offset += CHUNK) {
    const chunk = await fetchChunk(
      device.deviceCode,
      device.deviceKey,
      updateId,
      offset,
      Math.min(CHUNK, size - offset),
    );
    expect(chunk.status).toBe(200);
    parts.push(chunk.bytes);
  }
  return Buffer.concat(parts);
}

describe("pembaruan program jarak jauh (integrasi)", () => {
  beforeAll(async () => {
    imageDirectory = mkdtempSync(path.join(tmpdir(), "ftm-uji-image-"));
    signing = makeSigningKeys();
    stubRemoteMaintenanceEnv({ publicPem: signing.publicPem, imageDirectory });
    database = await createTestDatabase();
    device = await createActiveDevice({ database, keys, suffix: "ota" });
    other = await createActiveDevice({ database, keys, suffix: "lain" });
  });

  afterAll(async () => {
    await database?.drop();
    rmSync(imageDirectory, { recursive: true, force: true });
    vi.unstubAllEnvs();
  });

  it("pemeriksa tanda tangan server sama dengan scripts/firmware-sign.mjs", async () => {
    const script = (await import(
      path.join(process.cwd(), "scripts/firmware-sign.mjs")
    )) as {
      makeKeyPair: () => { publicPem: string; privatePem: string };
      signImage: (image: Buffer, privatePem: string) => Buffer;
    };
    const pair = script.makeKeyPair();
    const signed = script.signImage(
      Buffer.from([0xe9, 1, 2, 3]),
      pair.privatePem,
    );
    expect(
      verifyFirmwareImageSignature(signed, createPublicKey(pair.publicPem)),
    ).toBe(true);
    const tampered = Buffer.from(signed);
    tampered[2] ^= 0xff;
    expect(
      verifyFirmwareImageSignature(tampered, createPublicKey(pair.publicPem)),
    ).toBe(false);
  });

  it("menolak mendaftar sebelum perangkat melapor dukungan OTA jarak jauh", async () => {
    await expect(
      register(
        makeImage({
          deviceCode: device.deviceCode,
          release: "2.2.1",
          privateKey: signing.privateKey,
        }),
      ),
    ).rejects.toThrow(/belum melapor/);
    // Perangkat dengan firmware tanpa kunci publik (remote_ota=0).
    expect(
      (
        await checkIn(
          device.deviceCode,
          device.deviceKey,
          reportText({ remote_ota: "0" }),
        )
      ).status,
    ).toBe(200);
    await expect(
      register(
        makeImage({
          deviceCode: device.deviceCode,
          release: "2.2.1",
          privateKey: signing.privateKey,
        }),
      ),
    ).rejects.toThrow(/belum melapor/);
    expect(await imageCount()).toEqual({ rows: 0, files: 0 });
  });

  it("menolak image yang salah tanda tangan, salah target, salah versi, rusak, atau terlalu besar", async () => {
    expect((await checkIn(device.deviceCode, device.deviceKey)).status).toBe(
      200,
    );
    const good = () =>
      makeImage({
        deviceCode: device.deviceCode,
        release: "2.2.1",
        privateKey: signing.privateKey,
      });
    const stranger = makeSigningKeys();
    const unsigned = good().subarray(0, -260);
    const notEsp = good();
    notEsp[0] = 0x00;

    await expect(
      register(
        makeImage({
          deviceCode: device.deviceCode,
          release: "2.2.1",
          privateKey: stranger.privateKey,
        }),
      ),
    ).rejects.toThrow(/Tanda tangan/);
    await expect(register(unsigned)).rejects.toThrow(/Tanda tangan/);
    await expect(
      register(
        makeImage({
          deviceCode: other.deviceCode,
          release: "2.2.1",
          privateKey: signing.privateKey,
        }),
      ),
    ).rejects.toThrow(/perangkat atau hardware lain/);
    await expect(
      register(
        makeImage({
          deviceCode: device.deviceCode,
          release: "2.2.1",
          hardwareProfileCode: "nodemcu-hcsr04-horizontal-cylinder-v1",
          privateKey: signing.privateKey,
        }),
      ),
    ).rejects.toThrow(/perangkat atau hardware lain/);
    await expect(register(good(), { release: "2.3.0" })).rejects.toThrow(
      /Versi di dalam program/,
    );
    await expect(
      register(good(), { expectedSha256: "0".repeat(64) }),
    ).rejects.toThrow(/SHA-256/);
    await expect(register(notEsp)).rejects.toThrow(/bukan program ESP8266/);
    await expect(
      register(
        makeImage({
          deviceCode: device.deviceCode,
          release: "2.2.1",
          privateKey: signing.privateKey,
          sizeBytes: 1024 * 1024 + 1,
        }),
      ),
    ).rejects.toThrow(/Ukuran image/);
    // R-03: alat yang masih 2.1.0 belum menyimpan identitasnya; image
    // pembaruan tanpa identitas akan membuatnya kehilangan Wi-Fi dan kunci.
    await checkIn(
      device.deviceCode,
      device.deviceKey,
      reportText({ release: "2.1.0" }),
    );
    await expect(register(good())).rejects.toThrow(
      /belum menyimpan identitasnya/,
    );
    await checkIn(device.deviceCode, device.deviceKey);
    // R-03: program biasa untuk kabel USB (cap jenis "usb") dan program yang
    // memuat kunci perangkat ditolak: image pembaruan harus tanpa identitas.
    await expect(
      register(
        makeImage({
          deviceCode: device.deviceCode,
          release: "2.2.1",
          privateKey: signing.privateKey,
          kind: "usb",
        }),
      ),
    ).rejects.toThrow(/bukan image pembaruan/);
    await expect(
      register(
        makeImage({
          deviceCode: device.deviceCode,
          release: "2.2.1",
          privateKey: signing.privateKey,
          extraText: device.deviceKey.replace(/^.*$/, `stk_${"K".repeat(43)}`),
        }),
      ),
    ).rejects.toThrow(/memuat kunci perangkat/);
    // Program dengan Flash Size lain (atau dari paket lama tanpa tandanya)
    // membuat alat memformat penyimpanannya: tidak pernah didaftarkan.
    for (const [flashLayout, message] of [
      ["40500000-405fa000", /Flash Size lain/],
      [null, /tidak memuat tanda tata letak flash/],
    ] as const) {
      await expect(
        register(
          makeImage({
            deviceCode: device.deviceCode,
            release: "2.2.1",
            privateKey: signing.privateKey,
            flashLayout,
          }),
        ),
      ).rejects.toThrow(message);
    }
    await expect(
      register(
        makeImage({
          deviceCode: device.deviceCode,
          release: "2.2.0",
          privateKey: signing.privateKey,
        }),
        { release: "2.2.0" },
      ),
    ).rejects.toThrow(/sudah menjalankan versi ini/);
    // Image untuk perangkat A tidak bisa didaftarkan ke pengajuan perangkat B.
    await expect(
      register(good(), { requestId: other.requestId }),
    ).rejects.toThrow();
    expect(await imageCount()).toEqual({ rows: 0, files: 0 });
    expect(await updates()).toEqual([]);
  });

  it("galat database setelah berkas tersimpan: berkas dihapus lagi", async () => {
    await database.connection.query(
      `CREATE TRIGGER uji_tolak_image BEFORE INSERT ON monitoring_firmware_images
       FOR EACH ROW BEGIN
         SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'uji simpan image gagal';
       END`,
    );
    try {
      await expect(
        register(
          makeImage({
            deviceCode: device.deviceCode,
            release: "2.2.1",
            privateKey: signing.privateKey,
          }),
        ),
      ).rejects.toThrow();
    } finally {
      await database.connection.query("DROP TRIGGER IF EXISTS uji_tolak_image");
    }
    expect(await imageCount()).toEqual({ rows: 0, files: 0 });
  });

  it("alur lengkap: pending → in_progress saat unduhan dimulai → success hanya dari laporan versi", async () => {
    const image = makeImage({
      deviceCode: device.deviceCode,
      release: "2.2.1",
      privateKey: signing.privateKey,
    });
    const { updateId } = await register(image);
    expect(await imageCount()).toEqual({ rows: 1, files: 1 });
    // Berkas di disk terenkripsi: cap target dan isi program tidak terbaca.
    const [stored] = readdirSync(imageDirectory);
    expect(
      readFileSync(path.join(imageDirectory, stored!)).includes(
        Buffer.from(device.deviceCode),
      ),
    ).toBe(false);
    expect(await updates()).toMatchObject([
      { id: updateId, status: "pending", attempt_count: 0 },
    ]);

    const offered = await checkIn(device.deviceCode, device.deviceKey);
    expect(offered.values.get("update_id")).toBe(updateId);
    expect(offered.values.get("update_release")).toBe("2.2.1");
    expect(offered.values.get("update_size")).toBe(String(image.length));
    expect(offered.values.get("update_sha256")).toBe(sha256(image));
    expect(offered.values.get("update_device")).toBe(device.deviceCode);
    // Tawaran = ukuran yang muat di memori alat; permintaan yang lebih besar
    // dari alat versi lama (CHUNK) tetap dilayani di bawah.
    expect(offered.values.get("update_chunk")).toBe(
      String(FIRMWARE_CHUNK_OFFER_BYTES),
    );
    expect(offered.values.get("update_layout")).toBe(STANDARD_FLASH_LAYOUT);
    // Ditawarkan saja belum berarti berjalan.
    expect((await updates())[0]!.status).toBe("pending");

    // Perangkat lain tidak menerima tawaran dan tidak bisa membaca image ini.
    expect(
      (await checkIn(other.deviceCode, other.deviceKey)).values.has(
        "update_id",
      ),
    ).toBe(false);
    expect(
      (await fetchChunk(other.deviceCode, other.deviceKey, updateId, 0, 1024))
        .status,
    ).toBe(404);
    // Potongan lanjutan sebelum unduhan dimulai, panjang 0, terlalu panjang,
    // atau di luar ukuran: ditolak tanpa mengubah status.
    expect(
      (
        await fetchChunk(
          device.deviceCode,
          device.deviceKey,
          updateId,
          CHUNK,
          1024,
        )
      ).status,
    ).toBe(409);
    expect(
      (await fetchChunk(device.deviceCode, device.deviceKey, updateId, 0, 0))
        .status,
    ).toBe(400);
    expect(
      (
        await fetchChunk(
          device.deviceCode,
          device.deviceKey,
          updateId,
          0,
          CHUNK + 1,
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await fetchChunk(
          device.deviceCode,
          device.deviceKey,
          updateId,
          image.length - 10,
          20,
        )
      ).status,
    ).toBe(416);
    expect(
      (await fetchChunk(device.deviceCode, "kunci-salah", updateId, 0, 1024))
        .status,
    ).toBe(401);
    expect(await updates()).toMatchObject([
      { id: updateId, status: "pending", attempt_count: 0 },
    ]);

    const downloaded = await downloadAll(updateId, image.length);
    expect(sha256(downloaded)).toBe(sha256(image));
    expect(await updates()).toMatchObject([
      { id: updateId, status: "in_progress", attempt_count: 1 },
    ]);
    // Potongan pertama diminta ulang (jawaban sebelumnya tidak sampai) dan
    // bersamaan: tetap percobaan yang sama.
    const repeated = await Promise.all([
      fetchChunk(device.deviceCode, device.deviceKey, updateId, 0, 1024),
      fetchChunk(device.deviceCode, device.deviceKey, updateId, 0, 1024),
    ]);
    expect(repeated.map((chunk) => chunk.status)).toEqual([200, 200]);
    expect(await updates()).toMatchObject([
      { id: updateId, status: "in_progress", attempt_count: 1 },
    ]);

    // Check-in dengan versi lama (misalnya sebelum restart): belum berhasil.
    await checkIn(device.deviceCode, device.deviceKey);
    expect((await updates())[0]!.status).toBe("in_progress");

    // Perangkat menyala dengan program baru dan melapor versinya.
    await checkIn(
      device.deviceCode,
      device.deviceKey,
      reportText({ release: "2.2.1", update_installed: updateId }),
    );
    expect(await updates()).toMatchObject([
      { id: updateId, status: "success", attempt_count: 1 },
    ]);
    // Laporan terlambat dengan versi lama tidak menurunkan success.
    await checkIn(
      device.deviceCode,
      device.deviceKey,
      reportText({ release: "2.2.0" }),
    );
    await checkIn(
      device.deviceCode,
      device.deviceKey,
      reportText({
        release: "2.2.0",
        update_failed: updateId,
        update_reason: "download",
      }),
    );
    expect((await updates())[0]!.status).toBe("success");
    expect(
      (await fetchChunk(device.deviceCode, device.deviceKey, updateId, 0, 1024))
        .status,
    ).toBe(409);

    const overview = await listRemoteMaintenanceStatus();
    expect(
      overview.devices.find((item) => item.requestId === device.requestId),
    ).toMatchObject({
      reported: { release: "2.2.0" },
      latestUpdate: { id: updateId, status: "success", targetRelease: "2.2.1" },
    });
    expect(overview.remoteOtaServerReady).toBe(true);
  });

  it("berkas image hilang atau rusak: 500 dan status tetap pending", async () => {
    await checkIn(
      device.deviceCode,
      device.deviceKey,
      reportText({ release: "2.2.1" }),
    );
    const { updateId } = await register(
      makeImage({
        deviceCode: device.deviceCode,
        release: "2.3.0",
        privateKey: signing.privateKey,
      }),
      { release: "2.3.0" },
    );
    const [storage] = await rows<{ storage_name: string }>(
      database,
      "SELECT i.storage_name FROM monitoring_firmware_images i JOIN monitoring_device_firmware_updates u ON u.image_id = i.id WHERE u.id = ?",
      [updateId],
    );
    const filePath = path.join(imageDirectory, storage!.storage_name);
    const original = readFileSync(filePath);
    const broken = Buffer.from(original);
    broken[broken.length - 1] ^= 0xff;
    writeFileSync(filePath, broken);
    try {
      expect(
        (
          await fetchChunk(
            device.deviceCode,
            device.deviceKey,
            updateId,
            0,
            1024,
          )
        ).status,
      ).toBe(500);
      expect((await updates()).at(-1)).toMatchObject({
        id: updateId,
        status: "pending",
        attempt_count: 0,
      });
    } finally {
      writeFileSync(filePath, original);
    }
  });

  it("gagal dengan jeda dan batas 3 percobaan; laporan gagal dobel tidak dihitung dua kali", async () => {
    const updateId = (await updates()).at(-1)!.id;
    const report = (fields: Record<string, string> = {}) =>
      reportText({ release: "2.2.1", ...fields });

    // Percobaan 1: unduhan dimulai lalu perangkat melapor gagal.
    expect(
      (await fetchChunk(device.deviceCode, device.deviceKey, updateId, 0, 1024))
        .status,
    ).toBe(200);
    const failure = report({
      update_failed: updateId,
      update_reason: "download",
    });
    await checkIn(device.deviceCode, device.deviceKey, failure);
    await checkIn(device.deviceCode, device.deviceKey, failure);
    expect((await updates()).at(-1)).toMatchObject({
      status: "pending",
      attempt_count: 1,
      last_error: "download",
    });
    // Selama jeda: tidak ditawarkan dan tidak bisa dimulai.
    expect(
      (await checkIn(device.deviceCode, device.deviceKey, report())).values.has(
        "update_id",
      ),
    ).toBe(false);
    expect(
      (await fetchChunk(device.deviceCode, device.deviceKey, updateId, 0, 1024))
        .status,
    ).toBe(409);

    const endWait = () =>
      database.connection.query(
        "UPDATE monitoring_device_firmware_updates SET retry_after = '2026-01-01 00:00:00.000' WHERE id = ?",
        [updateId],
      );

    // Masa tunggu lewat, tetapi laporan gagal yang LAMA terkirim lagi (alat
    // belum menerima jawaban): tidak dihitung, dan pembaruan ditawarkan lagi.
    await endWait();
    expect(
      (await checkIn(device.deviceCode, device.deviceKey, failure)).values.get(
        "update_id",
      ),
    ).toBe(updateId);
    expect((await updates()).at(-1)).toMatchObject({
      status: "pending",
      attempt_count: 1,
    });

    // Percobaan 2: perangkat menolak sebelum mengunduh. Alasan yang lebih baru
    // datang bersama kode lama terdekatnya; yang disimpan alasan sebenarnya.
    await checkIn(
      device.deviceCode,
      device.deviceKey,
      report({
        update_failed: updateId,
        update_reason: "storage",
        update_detail: "identity",
      }),
    );
    expect((await updates()).at(-1)).toMatchObject({
      status: "pending",
      attempt_count: 2,
      last_error: "identity",
    });

    // Percobaan 3: tanda tangan ditolak di perangkat → gagal permanen.
    await endWait();
    expect(
      (await fetchChunk(device.deviceCode, device.deviceKey, updateId, 0, 1024))
        .status,
    ).toBe(200);
    await checkIn(
      device.deviceCode,
      device.deviceKey,
      report({ update_failed: updateId, update_reason: "signature" }),
    );
    expect((await updates()).at(-1)).toMatchObject({
      status: "failed",
      attempt_count: 3,
      last_error: "signature",
    });
    // Gagal itu final: tidak ditawarkan lagi, potongan ditolak.
    expect(
      (await checkIn(device.deviceCode, device.deviceKey, report())).values.has(
        "update_id",
      ),
    ).toBe(false);
    expect(
      (await fetchChunk(device.deviceCode, device.deviceKey, updateId, 0, 1024))
        .status,
    ).toBe(409);
  });

  it("versi setelah pasang tidak cocok: gagal, tidak dipasang berulang", async () => {
    const { updateId } = await register(
      makeImage({
        deviceCode: device.deviceCode,
        release: "2.4.0",
        privateKey: signing.privateKey,
      }),
      { release: "2.4.0" },
    );
    expect(
      (await fetchChunk(device.deviceCode, device.deviceKey, updateId, 0, 1024))
        .status,
    ).toBe(200);
    await checkIn(
      device.deviceCode,
      device.deviceKey,
      reportText({ release: "2.2.1", update_installed: updateId }),
    );
    expect((await updates()).at(-1)).toMatchObject({
      id: updateId,
      status: "failed",
      last_error: "release_mismatch",
    });
  });

  it("target baru membatalkan target lama; admin bisa membatalkan", async () => {
    const first = await register(
      makeImage({
        deviceCode: device.deviceCode,
        release: "2.5.0",
        privateKey: signing.privateKey,
      }),
      { release: "2.5.0" },
    );
    const second = await register(
      makeImage({
        deviceCode: device.deviceCode,
        release: "2.6.0",
        privateKey: signing.privateKey,
      }),
      { release: "2.6.0" },
    );
    const list = await updates();
    expect(list.find((item) => item.id === first.updateId)).toMatchObject({
      status: "cancelled",
      last_error: "replaced",
    });
    expect(list.find((item) => item.id === second.updateId)!.status).toBe(
      "pending",
    );
    // Laporan "berhasil" untuk target lama tidak mengubah yang sudah dibatalkan.
    await checkIn(
      device.deviceCode,
      device.deviceKey,
      reportText({ release: "2.5.0" }),
    );
    expect(
      (await updates()).find((item) => item.id === first.updateId)!.status,
    ).toBe("cancelled");

    expect(
      await cancelFirmwareUpdate({
        adminUserId: "usr_admin",
        requestId: device.requestId,
      }),
    ).toEqual({ cancelled: true });
    expect(
      (await updates()).find((item) => item.id === second.updateId)!.status,
    ).toBe("cancelled");
    expect(
      (
        await fetchChunk(
          device.deviceCode,
          device.deviceKey,
          second.updateId,
          0,
          1024,
        )
      ).status,
    ).toBe(409);
    expect(
      (
        await checkIn(
          device.deviceCode,
          device.deviceKey,
          reportText({ release: "2.5.0" }),
        )
      ).values.has("update_id"),
    ).toBe(false);
  });

  it("syarat tawaran juga berlaku untuk potongan pertama; kunci publik rusak tidak mematikan check-in", async () => {
    const { updateId } = await register(
      makeImage({
        deviceCode: device.deviceCode,
        release: "2.6.5",
        privateKey: signing.privateKey,
      }),
      { release: "2.6.5" },
    );
    const pending = { id: updateId };
    // Alat terakhir melapor tanpa OTA jarak jauh: unduhan tidak bisa dimulai.
    await checkIn(
      device.deviceCode,
      device.deviceKey,
      reportText({ release: "2.5.0", remote_ota: "0" }),
    );
    expect(
      (
        await fetchChunk(
          device.deviceCode,
          device.deviceKey,
          pending.id,
          0,
          1024,
        )
      ).status,
    ).toBe(409);
    expect((await updates()).at(-1)).toMatchObject({
      status: "pending",
      attempt_count: 0,
    });
    vi.stubEnv("FTM_FIRMWARE_SIGNING_PUBLIC_KEY", "bukan-kunci-pem");
    try {
      const result = await checkIn(
        device.deviceCode,
        device.deviceKey,
        reportText({ release: "2.5.0" }),
      );
      expect(result.status).toBe(200);
      expect(result.values.has("update_id")).toBe(false);
      expect(await listRemoteMaintenanceStatus()).toMatchObject({
        remoteOtaServerReady: false,
        remoteOtaKeyStatus: "invalid",
      });
    } finally {
      vi.stubEnv("FTM_FIRMWARE_SIGNING_PUBLIC_KEY", signing.publicPem);
    }
  });

  it("alat yang dipasang ulang ke 2.1.0 setelah target dibuat tidak ditawari dan tidak bisa mengunduh", async () => {
    await checkIn(
      device.deviceCode,
      device.deviceKey,
      reportText({ release: "2.7.5" }),
    );
    const { updateId } = await register(
      makeImage({
        deviceCode: device.deviceCode,
        release: "2.7.6",
        privateKey: signing.privateKey,
      }),
      { release: "2.7.6" },
    );
    // Teknisi memasang paket lama 2.1.0 lewat USB: alat melapor 2.1.0.
    const offer = await checkIn(
      device.deviceCode,
      device.deviceKey,
      reportText({ release: "2.1.0" }),
    );
    expect(offer.values.has("update_id")).toBe(false);
    expect(
      (await fetchChunk(device.deviceCode, device.deviceKey, updateId, 0, 1024))
        .status,
    ).toBe(409);
    expect(
      (await updates()).find((item) => item.id === updateId),
    ).toMatchObject({ status: "pending", attempt_count: 0 });
    // Versi image di bawah 2.2.0 juga ditolak saat didaftarkan.
    await checkIn(
      device.deviceCode,
      device.deviceKey,
      reportText({ release: "2.7.5" }),
    );
    await expect(
      register(
        makeImage({
          deviceCode: device.deviceCode,
          release: "2.1.1",
          privateKey: signing.privateKey,
        }),
        { release: "2.1.1" },
      ),
    ).rejects.toThrow(/minimal 2\.2\.0/);
    await cancelFirmwareUpdate({
      adminUserId: "usr_admin",
      requestId: device.requestId,
    });
  });

  it("simulasi ujung-ke-ujung image pembaruan: identitas tersimpan tetap dipakai setelah restart", async () => {
    // Alat tiruan: identitas tersimpan di LittleFS = ID dan kunci yang dipakai
    // sejak pemasangan USB. Image pembaruan tidak membawa identitas, jadi
    // setelah "restart" alat tetap check-in dengan ID dan kunci yang SAMA
    // (aturan alat diuji di firmware/tests/host/identity_storage_tests.h).
    const storedIdentity = {
      deviceCode: device.deviceCode,
      deviceKey: device.deviceKey,
    };
    await checkIn(
      storedIdentity.deviceCode,
      storedIdentity.deviceKey,
      reportText({ release: "2.7.5" }),
    );
    const image = makeImage({
      deviceCode: device.deviceCode,
      release: "2.8.5",
      privateKey: signing.privateKey,
    });
    // Image pembaruan yang benar tidak memuat kunci perangkat.
    expect(image.includes(Buffer.from(storedIdentity.deviceKey))).toBe(false);
    const { updateId } = await register(image, { release: "2.8.5" });

    const offer = await checkIn(
      storedIdentity.deviceCode,
      storedIdentity.deviceKey,
      reportText({ release: "2.7.5" }),
    );
    expect(offer.values.get("update_id")).toBe(updateId);
    const downloaded = await downloadAll(updateId, image.length);
    expect(sha256(downloaded)).toBe(offer.values.get("update_sha256"));
    // Alat hanya memasang cap jenis "update" untuk dirinya sendiri.
    expect(
      downloaded.includes(Buffer.from(`|${storedIdentity.deviceCode}|`)) &&
        downloaded.includes(Buffer.from("|2.8.5|update|")),
    ).toBe(true);

    // "Restart" dengan program baru: identitas dari LittleFS, tidak berubah.
    const afterRestart = await checkIn(
      storedIdentity.deviceCode,
      storedIdentity.deviceKey,
      reportText({ release: "2.8.5", update_installed: updateId }),
    );
    expect(afterRestart.status).toBe(200);
    expect(
      (await updates()).find((item) => item.id === updateId),
    ).toMatchObject({ status: "success" });
  });

  it("tanpa kunci publik di server: tidak ada tawaran dan pendaftaran ditolak", async () => {
    const pending = await register(
      makeImage({
        deviceCode: device.deviceCode,
        release: "2.7.0",
        privateKey: signing.privateKey,
      }),
      { release: "2.7.0" },
    );
    vi.stubEnv("FTM_FIRMWARE_SIGNING_PUBLIC_KEY", "");
    try {
      expect(
        (
          await checkIn(
            device.deviceCode,
            device.deviceKey,
            reportText({ release: "2.5.0" }),
          )
        ).values.has("update_id"),
      ).toBe(false);
      await expect(
        register(
          makeImage({
            deviceCode: device.deviceCode,
            release: "2.8.0",
            privateKey: signing.privateKey,
          }),
          { release: "2.8.0" },
        ),
      ).rejects.toThrow(/kunci publik/);
      expect(await listRemoteMaintenanceStatus()).toMatchObject({
        remoteOtaServerReady: false,
        remoteOtaKeyStatus: "missing",
      });
    } finally {
      vi.stubEnv("FTM_FIRMWARE_SIGNING_PUBLIC_KEY", signing.publicPem);
    }
    expect(
      (await updates()).find((item) => item.id === pending.updateId)!.status,
    ).toBe("pending");
  });
});

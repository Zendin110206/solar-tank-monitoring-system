import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { getDeploymentReadiness } from "../../server/deployment-probes";
import {
  createTestDatabase,
  insertFictionalLocation,
  type TestDatabase,
} from "./mysql-test-database";

// Tes integrasi: migrasi yang terlupa saat rilis harus terlihat di /api/ready,
// karena halaman dan penerimaan bacaannya tetap berjalan tanpa migrasi itu.

let database: TestDatabase;

const getCheck = async () =>
  (await getDeploymentReadiness()).checks.find(
    (check) => check.name === "mysql-migrations",
  );

describe("migrasi yang terlupa (integrasi)", () => {
  beforeAll(async () => {
    database = await createTestDatabase();
    await insertFictionalLocation(database.connection, "a");
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    await database.drop();
  });

  it("lulus setelah semua migrasi dijalankan", async () => {
    expect(await getCheck()).toMatchObject({ ok: true, status: "ok" });
  });

  it("hanya mengingatkan bila foto profil belum bisa disimpan", async () => {
    await database.connection.query("DROP TABLE auth_user_photos");

    expect(await getCheck()).toMatchObject({
      message: expect.stringContaining("pnpm db:migrate:user-photos"),
      ok: true,
      status: "degraded",
    });
  });

  it("gagal dan menyebut perintahnya bila firmware v2 belum bisa dipakai", async () => {
    await database.connection.query(
      "DROP TABLE monitoring_device_firmware_updates, monitoring_firmware_images",
    );

    expect(await getCheck()).toMatchObject({
      message: expect.stringContaining("pnpm db:migrate:remote-maintenance"),
      ok: false,
      status: "error",
    });
  });
});

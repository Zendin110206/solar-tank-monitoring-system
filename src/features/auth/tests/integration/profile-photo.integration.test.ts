import type { RowDataPacket } from "mysql2/promise";
import { NextRequest } from "next/server";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  createTestDatabase,
  insertFictionalUser,
  type TestDatabase,
} from "@/features/monitoring/tests/integration/mysql-test-database";

const session = vi.hoisted(() => ({ user: null as unknown }));
vi.mock("../../server/auth-session", () => ({
  getCurrentSessionUser: async () => session.user,
  getRequestSessionUser: async () => session.user,
}));

import { DELETE, PUT } from "@/app/api/auth/me/photo/route";
import { GET } from "@/app/api/auth/photos/[userId]/route";
import { executeWebQuery } from "@/backend/queries";
import { PHOTO_SIZE_PX } from "../../domain/profile-photo";

// Tes integrasi: menyimpan, mengganti, dan menghapus foto, siapa yang boleh
// melihatnya, dan apa yang terjadi bila tabelnya belum dibuat.

let database: TestDatabase;

const signInAs = (id: string, role: "admin" | "user" = "user") => {
  session.user = { email: `${id}@example.test`, id, role, sessionId: "sess" };
};

function createJpeg(fill: number): Uint8Array<ArrayBuffer> {
  const size = [PHOTO_SIZE_PX >> 8, PHOTO_SIZE_PX & 0xff];
  return new Uint8Array([
    ...[0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, ...size, ...size],
    ...new Array<number>(500).fill(fill),
  ]);
}

const upload = (body: Uint8Array<ArrayBuffer>, type = "image/jpeg") =>
  PUT(
    new NextRequest("http://localhost/api/auth/me/photo", {
      body,
      headers: { "content-type": type },
      method: "PUT",
    }),
  );
const remove = () =>
  DELETE(
    new NextRequest("http://localhost/api/auth/me/photo", { method: "DELETE" }),
  );
const open = (userId: string) =>
  GET(new NextRequest(`http://localhost/api/auth/photos/${userId}`), {
    params: Promise.resolve({ userId }),
  });
const getVersion = async () =>
  ((await executeWebQuery("session", [])) as { photoVersion: string | null })
    .photoVersion;

async function countPhotos(): Promise<number> {
  const [rows] = await database.connection.query<RowDataPacket[]>(
    "SELECT COUNT(*) AS total FROM auth_user_photos",
  );
  return Number(rows[0]?.total);
}

describe("foto profil di MySQL (integrasi)", () => {
  beforeAll(async () => {
    database = await createTestDatabase();

    for (const id of ["usr_a", "usr_b"]) {
      await insertFictionalUser(database.connection, { id, role: "user" });
    }

    await insertFictionalUser(database.connection, {
      id: "usr_admin",
      role: "admin",
    });
  });

  beforeEach(async () => {
    await database.connection.query("DELETE FROM auth_user_photos");
  });

  afterAll(() => database.drop());

  it("menyimpan satu foto per orang, dan menggantinya dengan versi baru", async () => {
    signInAs("usr_a");
    expect((await upload(createJpeg(1))).status).toBe(200);
    const first = await getVersion();
    expect((await upload(createJpeg(2))).status).toBe(200);

    expect(first).toMatch(/^[0-9a-f]{16}$/);
    expect(await getVersion()).not.toBe(first);
    expect(await countPhotos()).toBe(1);

    const photo = await open("usr_a");
    expect(photo.headers.get("content-type")).toBe("image/jpeg");
    expect(photo.headers.get("cache-control")).toContain("private");
    expect(new Uint8Array(await photo.arrayBuffer())).toEqual(createJpeg(2));
  });

  it("hanya membukanya untuk pemiliknya dan admin", async () => {
    signInAs("usr_a");
    await upload(createJpeg(3));

    signInAs("usr_b");
    expect((await open("usr_a")).status).toBe(404);
    signInAs("usr_admin", "admin");
    expect((await open("usr_a")).status).toBe(200);
    session.user = null;
    expect((await open("usr_a")).status).toBe(401);
    expect((await upload(createJpeg(3))).status).toBe(401);
  });

  it("menolak berkas yang bukan foto dari halaman Profil", async () => {
    signInAs("usr_a");

    expect((await upload(createJpeg(4), "image/svg+xml")).status).toBe(415);
    expect(
      (await upload(new TextEncoder().encode("<html>bukan foto</html>")))
        .status,
    ).toBe(400);
    expect(await countPhotos()).toBe(0);
  });

  it("menghapus foto, juga saat akunnya dihapus", async () => {
    signInAs("usr_a");
    await upload(createJpeg(5));
    expect((await remove()).status).toBe(200);
    expect(await getVersion()).toBeNull();
    expect((await open("usr_a")).status).toBe(404);

    signInAs("usr_b");
    await upload(createJpeg(6));
    await database.connection.query(
      "DELETE FROM auth_users WHERE id = 'usr_b'",
    );
    expect(await countPhotos()).toBe(0);
  });

  it("tetap mengizinkan orang masuk bila tabelnya belum dibuat", async () => {
    await database.connection.query("DROP TABLE auth_user_photos");
    signInAs("usr_a");

    expect(await executeWebQuery("session", [])).toMatchObject({
      id: "usr_a",
      photoVersion: null,
    });

    const refused = await upload(createJpeg(7));
    expect(refused.status).toBe(500);
    expect(await refused.text()).not.toContain("auth_user_photos");
  });
});

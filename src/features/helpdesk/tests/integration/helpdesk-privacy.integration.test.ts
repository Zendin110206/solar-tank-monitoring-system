import type { RowDataPacket } from "mysql2/promise";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { AuthSessionUser } from "@/features/auth/types/auth";
import {
  createTestDatabase,
  insertFictionalUser,
  type TestDatabase,
} from "@/features/monitoring/tests/integration/mysql-test-database";

const session = vi.hoisted(() => ({ user: null as unknown }));
vi.mock("@/features/auth/server/auth-session", () => ({
  getRequestSessionUser: async () => session.user,
}));

import { GET, POST } from "@/app/api/helpdesk/messages/route";
import {
  addUserHelpdeskMessage,
  getOrCreateHelpdeskSession,
} from "../../server/helpdesk-service";

// Tes integrasi: token obrolan tersimpan di browser, jadi di komputer bersama
// orang berikutnya ikut mengirimkannya. Obrolan orang sebelumnya tidak boleh
// terbuka.

let database: TestDatabase;

const asUser = (id: string) =>
  ({ id, email: `${id}@example.test`, fullName: id }) as AuthSessionUser;

async function countSessions(): Promise<number> {
  const [rows] = await database.connection.query<RowDataPacket[]>(
    "SELECT COUNT(*) AS total FROM helpdesk_sessions",
  );
  return Number(rows[0]?.total);
}

async function readAs(user: AuthSessionUser | null, token: string) {
  session.user = user;
  const response = await GET(
    new NextRequest(
      `http://localhost/api/helpdesk/messages?sessionToken=${encodeURIComponent(token)}`,
    ),
  );
  return { body: await response.text(), status: response.status };
}

describe("privasi obrolan bantuan di MySQL (integrasi)", () => {
  beforeAll(async () => {
    database = await createTestDatabase();
    await insertFictionalUser(database.connection, {
      id: "user-a",
      role: "user",
    });
    await insertFictionalUser(database.connection, {
      id: "user-b",
      role: "user",
    });
  });

  afterAll(() => database.drop());

  it("hanya membuka obrolan untuk orang yang memulainya", async () => {
    const opened = await addUserHelpdeskMessage({
      body: "Rahasia pengguna A",
      pagePath: "/dashboard",
      sessionToken: null,
      user: asUser("user-a"),
    });
    const { sessionToken } = opened;

    expect(await readAs(asUser("user-a"), sessionToken)).toMatchObject({
      body: expect.stringContaining("Rahasia pengguna A"),
      status: 200,
    });

    for (const other of [asUser("user-b"), null]) {
      const answer = await readAs(other, sessionToken);
      expect(answer.status).toBe(404);
      expect(answer.body).not.toContain("Rahasia");
    }

    const next = await getOrCreateHelpdeskSession({
      pagePath: "/dashboard",
      sessionToken,
      user: asUser("user-b"),
    });
    expect(next.session.id).not.toBe(opened.session.id);
    expect(next.sessionToken).not.toBe(sessionToken);
    expect(JSON.stringify(next)).not.toContain("Rahasia");
  });

  it("melanjutkan obrolan tamu di browser yang sama", async () => {
    const guest = await addUserHelpdeskMessage({
      body: "Saya tidak bisa masuk",
      pagePath: "/login",
      sessionToken: null,
      user: null,
    });

    expect((await readAs(null, guest.sessionToken)).status).toBe(200);
  });

  it("tidak membuat obrolan baru saat hanya membaca", async () => {
    const before = await countSessions();

    expect((await readAs(null, "token-karangan")).status).toBe(404);
    expect(await countSessions()).toBe(before);
  });

  it("menolak pesan kosong sebagai kesalahan pengirimnya, bukan server", async () => {
    session.user = asUser("user-a");
    const response = await POST(
      new NextRequest("http://localhost/api/helpdesk/messages", {
        body: JSON.stringify({ message: "   " }),
        method: "POST",
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "Pesan helpdesk tidak boleh kosong.",
      ok: false,
    });
  });
});

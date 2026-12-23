import { describe, expect, it } from "vitest";

import { getSafeErrorMessage, getSafeErrorStatus } from "./safe-error-message";

const TEXTS = {
  fallbackMessage: "Belum bisa diproses.",
  internalMessage: "Database belum siap.",
};

const withCode = (message: string, code: string) =>
  Object.assign(new Error(message), { code });

describe("pesan galat yang aman", () => {
  it("meneruskan kalimat yang ditulis untuk orang", () => {
    const error = new Error("Nama lengkap wajib diisi.");

    expect(getSafeErrorMessage(error, TEXTS)).toBe("Nama lengkap wajib diisi.");
    expect(getSafeErrorStatus(error)).toBe(400);
  });

  // Teks aslinya memuat nama tabel, kolom, atau alamat, tanpa kata "MySQL".
  it.each([
    ["Table 'ftm.auth_user_photos' doesn't exist", "ER_NO_SUCH_TABLE"],
    ["Data too long for column 'phone' at row 1", "ER_DATA_TOO_LONG"],
    [
      "Deadlock found when trying to get lock; try restarting transaction",
      "ER_LOCK_DEADLOCK",
    ],
    [
      "Connection lost: The server closed the connection.",
      "PROTOCOL_CONNECTION_LOST",
    ],
    ["connect ECONNREFUSED 10.0.0.5:3306", "ECONNREFUSED"],
  ])("tidak menampilkan %j", (message, code) => {
    const error = withCode(message, code);

    expect(getSafeErrorMessage(error, TEXTS)).toBe(TEXTS.internalMessage);
    expect(getSafeErrorStatus(error)).toBe(500);
  });

  it("tidak menampilkan kesalahan program", () => {
    const error = new TypeError(
      "Cannot read properties of undefined (reading 'id')",
    );

    expect(getSafeErrorMessage(error, TEXTS)).toBe(TEXTS.fallbackMessage);
  });

  it("menganggap JSON yang rusak kesalahan pengirimnya", () => {
    let error: unknown;

    try {
      JSON.parse("{");
    } catch (cause) {
      error = cause;
    }

    expect(getSafeErrorMessage(error, TEXTS)).toBe(TEXTS.fallbackMessage);
    expect(getSafeErrorStatus(error)).toBe(400);
  });
});

import { describe, expect, it } from "vitest";

import { getInitials } from "../domain/initials";

describe("inisial akun", () => {
  it.each([
    ["Admin Contoh", "AC"],
    ["  petugas   lapangan dua ", "PL"],
    ["Bakung", "BA"],
    ["x", "X"],
    ["", ""],
  ])("%j menjadi %j", (name, initials) => {
    expect(getInitials(name)).toBe(initials);
  });
});

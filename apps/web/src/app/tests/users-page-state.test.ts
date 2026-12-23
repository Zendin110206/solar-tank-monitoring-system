import { describe, expect, it } from "vitest";

import {
  getUsersHref,
  parseUsersPageState,
  USERS_PATH,
} from "@/app/dashboard/admin/users/_components/users-page-state";

describe("saringan halaman pengguna", () => {
  it("menerima alamat yang disimpan orang dan menulisnya lagi sama persis", () => {
    const state = parseUsersPageState({
      page: "2",
      q: " citra ",
      role: "admin",
      sort: "name_asc",
      status: "pending",
      verification: "unverified",
    });

    expect(state).toEqual({
      page: 2,
      query: "citra",
      role: "admin",
      sort: "name_asc",
      status: "pending",
      verification: "unverified",
    });
    expect(getUsersHref(state, {})).toBe(
      `${USERS_PATH}?q=citra&status=pending&role=admin&verification=unverified&sort=name_asc&page=2`,
    );
  });

  it("menganggap nilai yang tidak dikenal tidak ada", () => {
    const state = parseUsersPageState({
      page: "-3",
      role: "pemilik",
      sort: ["acak", "name_asc"],
      status: "constructor",
      verification: undefined,
    });

    expect(getUsersHref(state, {})).toBe(USERS_PATH);
  });

  it("kembali ke halaman pertama saat kelompoknya diganti", () => {
    const state = parseUsersPageState({ page: "3", q: "a" });

    expect(getUsersHref(state, { page: 1, status: "active" })).toBe(
      `${USERS_PATH}?q=a&status=active`,
    );
  });
});

import { describe, expect, it } from "vitest";

import {
  getRequestGroup,
  getRequestSteps,
  parseRequestGroup,
} from "../domain/request-progress";

describe("keadaan pengajuan untuk admin", () => {
  it("mengelompokkan menurut siapa yang harus bertindak", () => {
    expect(getRequestGroup("pending_admin_review")).toBe("review");
    expect(getRequestGroup("waiting_firmware_download")).toBe("install");
    expect(getRequestGroup("waiting_first_valid_ping")).toBe("install");
    expect(getRequestGroup("active")).toBe("active");
    expect(getRequestGroup("revoked")).toBe("closed");
  });

  it("menerima nama kelompok dan nama status dari tautan lama", () => {
    expect(parseRequestGroup("install")).toBe("install");
    expect(parseRequestGroup("pending_admin_review")).toBe("review");
    expect(parseRequestGroup("all")).toBeNull();
    expect(parseRequestGroup("toString")).toBeNull();
    expect(parseRequestGroup(undefined)).toBeNull();
  });

  it("menandai langkah yang sedang ditunggu", () => {
    const states = (status: Parameters<typeof getRequestSteps>[0]) =>
      getRequestSteps(status).map((step) => step.state);

    expect(states("pending_admin_review")).toEqual([
      "done",
      "current",
      "todo",
      "todo",
    ]);
    expect(states("waiting_first_valid_ping")).toEqual([
      "done",
      "done",
      "done",
      "current",
    ]);
    expect(states("active")).toEqual(["done", "done", "done", "done"]);
  });
});

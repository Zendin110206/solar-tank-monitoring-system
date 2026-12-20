import { describe, expect, it } from "vitest";
import {
  DEFAULT_BACKEND_PORT,
  buildNextArguments,
  resolveBackendPort,
} from "../start-backend.mjs";

describe("backend launcher port", () => {
  it("keeps port 3001 when FTM_BACKEND_PORT is not set", () => {
    expect(DEFAULT_BACKEND_PORT).toBe(3001);
    expect(resolveBackendPort(undefined)).toBe(3001);
    expect(resolveBackendPort("")).toBe(3001);
    expect(resolveBackendPort("  ")).toBe(3001);
  });

  it("uses FTM_BACKEND_PORT when it is a valid port", () => {
    expect(resolveBackendPort("3011")).toBe(3011);
    expect(resolveBackendPort(" 3011 ")).toBe(3011);
  });

  it("rejects values that are not a usable port", () => {
    for (const value of ["abc", "3011x", "-1", "0", "65536", "30.5"]) {
      expect(() => resolveBackendPort(value)).toThrow("FTM_BACKEND_PORT");
    }
  });
});

describe("backend launcher arguments", () => {
  it("matches the previous loopback-only commands", () => {
    expect(buildNextArguments("dev", 3001)).toEqual([
      "dev",
      "--hostname",
      "127.0.0.1",
      "--port",
      "3001",
    ]);
    expect(buildNextArguments("start", 3011)).toEqual([
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      "3011",
    ]);
  });

  it("rejects unknown modes", () => {
    expect(() => buildNextArguments("build", 3001)).toThrow("Mode");
  });
});

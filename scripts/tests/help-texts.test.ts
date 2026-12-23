import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const readHelp = (name: string) =>
  execFileSync(
    process.execPath,
    [fileURLToPath(new URL(`../${name}.mjs`, import.meta.url)), "--help"],
    { encoding: "utf8" },
  );

describe("teks bantuan skrip", () => {
  // Web di port 3000 tidak menerima bacaan alat dan menjawab HTTP 404.
  it.each(["simulate-device", "smoke-pilot-ingest"])(
    "%s mengirim ke backend bila alamatnya tidak disebut",
    (name) => {
      expect(readHelp(name)).toMatch(/--base-url .*http:\/\/127\.0\.0\.1:3001/);
    },
  );

  // pnpm 9 meneruskan tanda "--" itu, lalu skripnya menolak sebagai argumen asing.
  it.each(["simulate-device", "smoke-pilot-ingest", "apply-pilot-registry"])(
    "%s tidak mencontohkan tanda -- yang ditolaknya sendiri",
    (name) => {
      expect(readHelp(name)).not.toMatch(/pnpm \S+ -- /);
    },
  );
});

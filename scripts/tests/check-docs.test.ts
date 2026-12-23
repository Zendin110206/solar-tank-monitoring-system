import { describe, expect, it } from "vitest";

import {
  comparePages,
  findBrokenLinks,
  findPairs,
  readMarkdown,
} from "../check-docs.mjs";

const ENGLISH = `# Put FTM online

**English** | [Bahasa Indonesia](id/deployment.md)

## Before you start

- Node.js 24 with 1,200 MB of memory
- MySQL

| Step   | Time  |
| ------ | ----- |
| Backup | 07:00 |

Read [the checks](#before-you-start) and set \`<folder>\`.

\`\`\`sh
pnpm db:setup:mysql # creates the tables
\`\`\`
`;
const INDONESIAN = `# Menaruh FTM di internet

[English](../deployment.md) | **Bahasa Indonesia**

## Sebelum mulai

- Node.js 24 dengan memori 1.200 MB
- MySQL

| Langkah  | Waktu |
| -------- | ----- |
| Cadangan | 07.00 |

Baca [pemeriksaannya](#sebelum-mulai) dan isi \`<tempat>\`.

\`\`\`sh
pnpm db:setup:mysql # membuat tabelnya
\`\`\`
`;
const FILES = ["docs/deployment.md", "docs/id/deployment.md"];

function check(english = ENGLISH, indonesian = INDONESIAN) {
  const texts = new Map([
    [FILES[0], english],
    [FILES[1], indonesian],
  ]);
  const pages = new Map(
    [...texts].map(([file, text]) => [file, readMarkdown(text)]),
  );
  return [
    ...findPairs(texts).problems,
    ...findBrokenLinks(pages, (file: string) => FILES.includes(file)),
    ...comparePages(readMarkdown(english), readMarkdown(indonesian)),
  ];
}

describe("penjaga dokumentasi", () => {
  it("menerima dua bahasa yang susunannya sama", () => {
    expect(check()).toEqual([]);
  });

  it.each([
    ["butir daftar hilang", "- MySQL\n", "", "butir daftar"],
    ["baris tabel hilang", "| Cadangan | 07.00 |\n", "", "baris tabel"],
    ["judul turun tingkat", "## Sebelum", "### Sebelum", "tingkat judul"],
    ["angka berbeda", "1.200 MB", "1.300 MB", "angka"],
    ["perintah berbeda", "db:setup:mysql", "db:setup", "blok kode"],
    ["kode sebaris berbeda", "`<tempat>`", "`FTM_PORT`", "kode sebaris"],
    ["bagian tidak ada", "(#sebelum-mulai)", "(#awal)", "bagian tidak ada"],
    ["berkas tidak ada", "(#sebelum-mulai)", "(a.md)", "berkas tidak ada"],
    ["pasangan salah", "(../deployment.md)", "(../lain.md)", "tidak menunjuk"],
  ])("menolak %s", (_, from, to, problem) => {
    const changed = INDONESIAN.replace(from, to);

    expect(changed).not.toBe(INDONESIAN);
    expect(check(ENGLISH, changed).join("\n")).toContain(problem);
  });

  it("menolak halaman tanpa pasangan bahasa", () => {
    const { problems } = findPairs(new Map([["docs/baru.md", "# Baru\n"]]));

    expect(problems).toEqual([
      "docs/baru.md: belum punya baris bahasa di bawah judul",
    ]);
  });
});

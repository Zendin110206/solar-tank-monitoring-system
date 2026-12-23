#!/usr/bin/env node

// Penjaga dokumentasi, bagian dari `pnpm check`:
// 1. setiap tautan relatif, gambar, dan #bagian memang ada;
// 2. setiap halaman punya pasangan bahasa yang saling menunjuk;
// 3. susunan kedua bahasa sama: judul, tabel, daftar, blok kode, gambar, tautan,
//    kode sebaris, dan angka.
// Isi kalimatnya tetap harus dibaca manusia.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Memuat kedua bahasa dalam satu berkas, atau hanya meneruskan ke AGENTS.md.
const WITHOUT_PAIR = new Set([
  ".github/pull_request_template.md",
  "CLAUDE.md",
  "apps/web/AGENTS.md",
]);

const ENGLISH_LINE = /^\*\*English\*\* \| \[Bahasa Indonesia\]\(([^)]+)\)$/m;
const INDONESIAN_LINE = /^\[English\]\(([^)]+)\) \| \*\*Bahasa Indonesia\*\*$/m;

const INLINE_CODE = /(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g;
const LINK = /(!?)\[(?:[^[\]]|\[[^\]]*\](?:\([^)]*\))?)*\]\(\s*([^)\s]+)\s*\)/g;

function toPlainText(markdown) {
  return markdown
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/<[^>]+>/g, "")
    .trim();
}

// Nama #bagian seperti yang dibuat GitHub dari sebuah judul.
function toAnchor(heading, seen) {
  const base = toPlainText(heading)
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, "")
    .replace(/ /g, "-");
  const count = seen.get(base) ?? 0;
  seen.set(base, count + 1);
  return count ? `${base}-${count}` : base;
}

export function readMarkdown(text) {
  const page = { anchors: new Set(), blocks: [], headings: "", items: "" };
  const seen = new Map();
  const prose = [];
  const tables = [];
  let block = null;
  let previousIsTable = false;

  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    const fence = line.match(/^\s*(`{3,})\s*([\w-]*)/);
    if (block) {
      if (fence && fence[1].length >= block.fence && !fence[2]) block = null;
      else block.lines.push(line.trim());
      continue;
    }
    if (fence) {
      block = { fence: fence[1].length, language: fence[2], lines: [] };
      page.blocks.push(block);
      previousIsTable = false;
      continue;
    }

    prose.push(line);
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      page.headings += heading[1].length;
      page.anchors.add(toAnchor(heading[2], seen));
    }
    const isTable = /^\s*\|.*\|\s*$/.test(line);
    if (isTable && !previousIsTable) tables.push(0);
    if (isTable) tables[tables.length - 1] += 1;
    previousIsTable = isTable;
    const item = line.match(/^\s*([-*]|\d+\.)\s+\S/);
    if (item) page.items += /\d/.test(item[1]) ? "1" : "-";
  }

  const body = prose.join("\n");
  const withoutCode = body.replace(INLINE_CODE, " ");
  page.tables = tables.join(" ");
  page.code = [...body.matchAll(INLINE_CODE)].map((match) =>
    match[2].replace(/\s+/g, " ").trim(),
  );
  page.links = [
    ...[...withoutCode.matchAll(LINK)].map((match) => match[2]),
    ...[
      ...withoutCode.matchAll(/<(?:a|img)\b[^>]*?\b(?:href|src)="([^"]+)"/g),
    ].map((match) => match[1]),
  ];
  for (const match of withoutCode.matchAll(/<\w+\b[^>]*?\bid="([^"]+)"/g))
    page.anchors.add(match[1]);
  // 1,200 dan 1.200, atau 07:00 dan 07.00, adalah angka yang sama.
  page.numbers = [
    ...withoutCode
      .replace(/\]\([^)]*\)/g, "]")
      .replace(/<[^>]+>|https?:\S+/g, " ")
      .replace(/^\s*\d+\.\s/gm, " ")
      .matchAll(/\d+(?:[.,:]\d+)*/g),
  ].map((match) => match[0].replace(/[.,:]/g, "."));
  return page;
}

export function findBrokenLinks(pages, exists) {
  const problems = [];
  for (const [file, page] of pages) {
    for (const link of page.links) {
      if (/^(https?:|mailto:)/.test(link)) continue;
      const [address, anchor] = link.split("#");
      const target = address
        ? path.posix.join(path.posix.dirname(file), decodeURI(address))
        : file;
      if (!exists(target)) problems.push(`${file}: berkas tidak ada: ${link}`);
      else if (
        anchor &&
        pages.has(target) &&
        !pages.get(target).anchors.has(decodeURIComponent(anchor))
      )
        problems.push(`${file}: bagian tidak ada: ${link}`);
    }
  }
  return problems;
}

// Pasangan dibaca dari baris bahasa di bawah judul, bukan dari nama berkas.
export function findPairs(texts) {
  const pairs = [];
  const problems = [];
  const target = (file, link) =>
    path.posix.join(path.posix.dirname(file), link);
  for (const [file, text] of texts) {
    if (WITHOUT_PAIR.has(file)) continue;
    const english = text.match(ENGLISH_LINE);
    const indonesian = text.match(INDONESIAN_LINE);
    if (!english && !indonesian) {
      problems.push(`${file}: belum punya baris bahasa di bawah judul`);
      continue;
    }
    const other = target(file, (english ?? indonesian)[1]);
    const back = texts
      .get(other)
      ?.match(english ? INDONESIAN_LINE : ENGLISH_LINE);
    if (!back || target(other, back[1]) !== file)
      problems.push(`${file}: ${other} tidak menunjuk kembali ke halaman ini`);
    else if (english) pairs.push([file, other]);
  }
  return { pairs, problems };
}

// Komentar, nilai contoh dalam tanda kutip, dan <penanda tempat> boleh memakai
// bahasa halamannya; perintahnya harus sama.
const toCommand = (line) =>
  line
    .replace(/(^|\s)(#|\/\/).*$/, "")
    .replace(/"[^"]*"/g, '""')
    .replace(/<[^>]+>/g, "<>")
    .trim();

export function comparePages(english, indonesian) {
  const problems = [];
  const same = (label, a, b) => {
    if (a !== b)
      problems.push(`${label} berbeda (Inggris ${a}, Indonesia ${b})`);
  };
  same("urutan tingkat judul", english.headings, indonesian.headings);
  same("jumlah baris tabel", english.tables, indonesian.tables);
  same("butir daftar", english.items, indonesian.items);
  same("jumlah tautan", english.links.length, indonesian.links.length);
  same("jumlah blok kode", english.blocks.length, indonesian.blocks.length);

  english.blocks.forEach((block, index) => {
    const other = indonesian.blocks[index];
    if (!other) return;
    const label = `blok kode ke-${index + 1}`;
    same(`bahasa ${label}`, block.language, other.language);
    const isText = ["", "mermaid", "text"].includes(block.language);
    const toLines = ({ lines }) => lines.map(toCommand).filter(Boolean);
    if (isText)
      same(
        `jumlah baris ${label}`,
        toLines(block).length,
        toLines(other).length,
      );
    else
      same(
        `isi ${label}`,
        toLines(block).join("; "),
        toLines(other).join("; "),
      );
  });

  for (const [label, key, clean] of [
    ["kode sebaris", "code", (value) => value.replace(/<[^>]+>/g, "<>")],
    ["angka", "numbers", (value) => value],
  ]) {
    const inEnglish = new Set(english[key].map(clean));
    const inIndonesian = new Set(indonesian[key].map(clean));
    for (const value of inEnglish)
      if (!inIndonesian.has(value))
        problems.push(`${label} hanya di bahasa Inggris: ${value}`);
    for (const value of inIndonesian)
      if (!inEnglish.has(value))
        problems.push(`${label} hanya di bahasa Indonesia: ${value}`);
  }
  return problems;
}

function main() {
  // Daftar dari Git, supaya huruf besar-kecil diperiksa sama di setiap komputer.
  const tracked = execFileSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard"],
    { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 },
  )
    .split("\n")
    .filter((file) => file && existsSync(path.join(ROOT, file)));
  const known = new Set(["."]);
  for (const file of tracked)
    for (let entry = file; entry !== "."; entry = path.posix.dirname(entry))
      known.add(entry);
  const texts = new Map(
    tracked
      .filter((file) => file.endsWith(".md"))
      .map((file) => [
        file,
        readFileSync(path.join(ROOT, file), "utf8").replace(/\r\n/g, "\n"),
      ]),
  );
  const pages = new Map(
    [...texts].map(([file, text]) => [file, readMarkdown(text)]),
  );
  const { pairs, problems } = findPairs(texts);
  problems.push(
    ...findBrokenLinks(pages, (target) => known.has(target.replace(/\/$/, ""))),
  );
  for (const [english, indonesian] of pairs)
    problems.push(
      ...comparePages(pages.get(english), pages.get(indonesian)).map(
        (problem) => `${english} dan ${indonesian}: ${problem}`,
      ),
    );

  if (problems.length) {
    console.error(`Dokumentasi perlu diperbaiki:\n${problems.join("\n")}`);
    process.exitCode = 1;
    return;
  }
  const links = [...pages.values()].reduce(
    (n, page) => n + page.links.length,
    0,
  );
  console.log(
    `Dokumentasi lulus: ${links} tautan ada, ${pairs.length} pasang halaman Inggris dan Indonesia sama susunannya.`,
  );
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  main();

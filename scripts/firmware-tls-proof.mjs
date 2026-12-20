// Bukti pemeriksaan sertifikat firmware v2, dijalankan di komputer (tanpa ESP8266).
//
//   node scripts/firmware-tls-proof.mjs     (juga bagian dari `pnpm firmware:test`)
//
// Tiga bagian:
// 1. Isi trust_anchors.h: setiap sertifikat akar cocok dengan komentarnya
//    (sidik jari SHA-256, tanggal berlaku, jenis kunci), sertifikat CA yang
//    menandatangani dirinya sendiri, dan tidak ada yang ganda.
// 2. Rantai publik (firmware/tests/fixtures/rantai-publik.json): perantara yang
//    dipakai server sekarang memang ditandatangani akar di trust_anchors.h,
//    dengan nama penerbit yang sama persis per byte (BearSSL mencocokkan nama
//    penerbit per byte).
// 3. Server HTTPS lokal dengan CA uji sekali pakai
//    (scripts/firmware-tls-local-server.mjs): klien yang hanya memercayai akar
//    asli menolaknya tanpa mengirim data, klien yang memercayai CA uji
//    menerimanya, nama server yang salah ditolak, dan server dengan CA lain
//    ditolak.
//
// Bagian 3 membuktikan CARA KERJA pemeriksaan sertifikat dengan TLS milik
// Node.js (OpenSSL), BUKAN bukti bahwa ESP8266 berperilaku sama. Perilaku di
// alat dibuktikan lewat uji meja.
//
// Butuh openssl di PATH (atau variabel OPENSSL). Tidak menghubungi internet.

import { X509Certificate } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import tls from "node:tls";
import { fileURLToPath } from "node:url";

import { checkLocalHttps } from "./firmware-tls-local-server.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const anchorsHeader = path.join(
  root,
  "firmware/templates/solartank-esp8266-ultrasonic-v2/trust_anchors.h",
);
const chainFixture = path.join(
  root,
  "firmware/tests/fixtures/rantai-publik.json",
);
const payloadFixture = path.join(
  root,
  "firmware/tests/fixtures/payload-v2-contoh.txt",
);

// Sertifikat perantara (intermediate) publik yang dipakai server FTM per
// Desember 2026, disalin dari sumber resmi di kolom source. Sidik jari dikunci
// supaya isinya tidak bisa diganti diam-diam.
const PUBLIC_CHAIN = JSON.parse(readFileSync(chainFixture, "utf8")).rantai;

/* ---------------- Bantuan kecil ---------------- */

let checks = 0;
let failures = 0;

function check(ok, message) {
  checks++;
  if (!ok) {
    failures++;
    console.log(`GAGAL  ${message}`);
  }
}

// Membaca satu elemen DER (tag, panjang, isi). Cukup untuk mengambil nama
// penerbit dan subjek dari sertifikat X.509.
function readDer(buffer, offset) {
  const tag = buffer[offset];
  let length = buffer[offset + 1];
  let header = 2;
  if (length & 0x80) {
    const bytes = length & 0x7f;
    length = 0;
    for (let i = 0; i < bytes; i++)
      length = length * 256 + buffer[offset + 2 + i];
    header += bytes;
  }
  const end = offset + header + length;
  return { tag, start: offset, contentStart: offset + header, end };
}

// Nama penerbit dan subjek (dalam bentuk DER asli) dari sertifikat.
export function issuerAndSubjectDer(certificateDer) {
  const certificate = readDer(certificateDer, 0);
  const tbs = readDer(certificateDer, certificate.contentStart);
  let offset = tbs.contentStart;
  let field = readDer(certificateDer, offset);
  if (field.tag === 0xa0) {
    offset = field.end; // versi
    field = readDer(certificateDer, offset);
  }
  offset = field.end; // nomor seri
  offset = readDer(certificateDer, offset).end; // algoritma tanda tangan
  const issuer = readDer(certificateDer, offset);
  const validity = readDer(certificateDer, issuer.end);
  const subject = readDer(certificateDer, validity.end);
  return {
    issuer: certificateDer.subarray(issuer.start, issuer.end),
    subject: certificateDer.subarray(subject.start, subject.end),
  };
}

function keyDescription(certificate) {
  const key = certificate.publicKey;
  if (key.asymmetricKeyType === "rsa")
    return `RSA ${key.asymmetricKeyDetails.modulusLength}`;
  const curve = key.asymmetricKeyDetails.namedCurve;
  const names = { secp384r1: "P-384", prime256v1: "P-256" };
  return `ECDSA ${names[curve] ?? curve}`;
}

function isoDate(text) {
  return new Date(text).toISOString().slice(0, 10);
}

/* ---------------- 1. Isi trust_anchors.h ---------------- */

export function readTrustAnchors(
  headerText = readFileSync(anchorsHeader, "utf8"),
) {
  const text = headerText.replaceAll("\r\n", "\n");
  const pattern =
    /((?:\/\/[^\n]*\n)+)static const char (\w+)\[\] PROGMEM = R"PEM\(\n([\s\S]*?)\n\)PEM";/g;
  const anchors = [];
  for (const match of text.matchAll(pattern)) {
    const comment = {};
    for (const line of match[1].split("\n")) {
      const field = /^\/\/ (\w[\w-]*)\s*: (.*)$/.exec(line);
      if (field) comment[field[1]] = field[2].trim();
    }
    anchors.push({ name: match[2], pem: match[3], comment });
  }
  const list = /TRUST_ANCHORS\[\] = \{([\s\S]*?)\};/.exec(text);
  const listed = list
    ? list[1]
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
    : [];
  return { anchors, listed };
}

function checkTrustAnchorsHeader() {
  console.log("1. Isi trust_anchors.h");
  const { anchors, listed } = readTrustAnchors();
  check(anchors.length > 0, "trust_anchors.h tidak berisi sertifikat");
  check(
    JSON.stringify(listed) === JSON.stringify(anchors.map((a) => a.name)),
    `daftar TRUST_ANCHORS (${listed.join(", ")}) harus sama dengan blok sertifikat`,
  );
  const mozillaRoots = new Set(
    tls.rootCertificates.map((pem) => new X509Certificate(pem).fingerprint256),
  );
  const seen = new Set();
  const byName = new Map();

  for (const anchor of anchors) {
    const certificate = new X509Certificate(anchor.pem);
    byName.set(anchor.name, certificate);
    const fingerprint = certificate.fingerprint256;
    const [from, until] = (anchor.comment.Berlaku ?? "").split(" sampai ");
    check(
      anchor.comment["SHA-256"] === fingerprint,
      `${anchor.name}: sidik jari di komentar (${anchor.comment["SHA-256"]}) beda dengan isi (${fingerprint})`,
    );
    check(
      from === isoDate(certificate.validFrom) &&
        until === isoDate(certificate.validTo),
      `${anchor.name}: tanggal berlaku di komentar beda dengan isi`,
    );
    check(
      anchor.comment.Kunci === keyDescription(certificate),
      `${anchor.name}: jenis kunci di komentar beda dengan isi (${keyDescription(certificate)})`,
    );
    check(certificate.ca, `${anchor.name}: bukan sertifikat CA`);
    check(
      certificate.subject === certificate.issuer &&
        certificate.verify(certificate.publicKey),
      `${anchor.name}: bukan sertifikat akar yang menandatangani dirinya sendiri`,
    );
    check(
      (anchor.comment.Nama ?? "").length > 0 &&
        (anchor.comment.Sumber ?? "").startsWith("https://"),
      `${anchor.name}: komentar Nama/Sumber kosong`,
    );
    check(!seen.has(fingerprint), `${anchor.name}: sertifikat ganda`);
    seen.add(fingerprint);
    console.log(
      `   ${anchor.comment.Nama}: ${keyDescription(certificate)}, berlaku sampai ${isoDate(certificate.validTo)}, ` +
        (mozillaRoots.has(fingerprint)
          ? "ada di daftar akar bawaan Node.js (Mozilla)"
          : "belum ada di daftar akar bawaan Node.js"),
    );
  }
  return byName;
}

/* ---------------- 2. Rantai publik ---------------- */

function checkPublicChains(anchorsByName) {
  console.log("2. Rantai publik (perantara yang dipakai server sekarang)");
  for (const link of PUBLIC_CHAIN) {
    const certificate = new X509Certificate(link.pem);
    const issuer = anchorsByName.get(link.issuer);
    check(
      certificate.fingerprint256 === link.sha256,
      `${link.name}: sidik jari berubah`,
    );
    if (!issuer) {
      check(false, `${link.name}: akar ${link.issuer} tidak ada`);
      continue;
    }
    const own = issuerAndSubjectDer(certificate.raw);
    const anchor = issuerAndSubjectDer(issuer.raw);
    check(
      own.issuer.equals(anchor.subject),
      `${link.name}: nama penerbit tidak sama per byte dengan subjek ${link.issuer}`,
    );
    check(
      certificate.verify(issuer.publicKey),
      `${link.name}: tanda tangan tidak cocok dengan kunci ${link.issuer}`,
    );
    if (link.sameKeyAs) {
      const other = anchorsByName.get(link.sameKeyAs);
      check(
        other !== undefined &&
          certificate.publicKey
            .export({ type: "spki", format: "der" })
            .equals(other.publicKey.export({ type: "spki", format: "der" })),
        `${link.name}: kuncinya harus sama dengan ${link.sameKeyAs}`,
      );
    }
    const stillValid = new Date(certificate.validTo) > new Date();
    console.log(
      `   ${certificate.subject.replaceAll("\n", ", ")} <- ${link.issuer}: ` +
        `berlaku sampai ${isoDate(certificate.validTo)}${stillValid ? "" : " (SUDAH LEWAT, tinjau trust_anchors.h)"}`,
    );
  }
}

export async function runTlsProof() {
  checks = 0;
  failures = 0;
  const anchorsByName = checkTrustAnchorsHeader();
  checkPublicChains(anchorsByName);
  await checkLocalHttps({
    check,
    trustedAnchorPems: readTrustAnchors().anchors.map((anchor) => anchor.pem),
    body: readFileSync(payloadFixture, "utf8").trim(),
  });
  console.log(`Bukti TLS: ${checks} pemeriksaan, ${failures} gagal`);
  return failures === 0 ? 0 : 1;
}

const calledDirectly =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (calledDirectly) process.exitCode = await runTlsProof();

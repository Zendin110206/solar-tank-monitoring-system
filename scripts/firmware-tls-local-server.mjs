// Bagian 3 bukti pemeriksaan sertifikat firmware v2 (dipanggil dari
// scripts/firmware-tls-proof.mjs): server HTTPS lokal dengan CA uji sekali pakai.
//
// openssl membuat dua CA uji dan sertifikat server "localhost" di folder
// sementara (dihapus di akhir, tidak pernah disimpan). Klien yang hanya
// memercayai sertifikat akar asli harus menolak server itu tanpa mengirim data;
// klien yang memercayai CA uji harus menerimanya; nama server yang salah dan
// sertifikat dari CA lain harus ditolak.
//
// Ini bukti CARA KERJA pemeriksaan dengan TLS milik Node.js (OpenSSL), BUKAN
// bukti bahwa ESP8266 berperilaku sama. Perilaku di alat dibuktikan lewat uji meja.

import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import https from "node:https";
import { tmpdir } from "node:os";
import path from "node:path";

function openssl(args, cwd) {
  const command = process.env.OPENSSL || "openssl";
  const result = spawnSync(command, args, { cwd, encoding: "utf8" });
  if (result.error) {
    if (result.error.code === "ENOENT") {
      throw new Error(
        `openssl "${command}" tidak ditemukan. Pasang openssl atau isi variabel OPENSSL.`,
      );
    }
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(`openssl ${args[0]} gagal:\n${result.stderr}`);
  }
}

// Membuat CA uji dan sertifikat server "localhost" yang ditandatanganinya.
// Semua berkas di folder sementara dan dihapus di akhir.
function makeTestCa(dir, label) {
  writeFileSync(
    path.join(dir, `${label}-ca.cnf`),
    [
      "[req]",
      "distinguished_name = dn",
      "prompt = no",
      "x509_extensions = ext",
      "[dn]",
      `CN = FTM CA Uji ${label}`,
      "[ext]",
      "basicConstraints = critical,CA:TRUE",
      "keyUsage = critical,keyCertSign,cRLSign",
      "subjectKeyIdentifier = hash",
      "",
    ].join("\n"),
  );
  writeFileSync(
    path.join(dir, `${label}-server.cnf`),
    [
      "[req]",
      "distinguished_name = dn",
      "prompt = no",
      "[dn]",
      "CN = localhost",
      "",
    ].join("\n"),
  );
  writeFileSync(
    path.join(dir, `${label}-server.ext`),
    [
      "basicConstraints = critical,CA:FALSE",
      "keyUsage = critical,digitalSignature",
      "extendedKeyUsage = serverAuth",
      "subjectAltName = DNS:localhost,IP:127.0.0.1",
      "authorityKeyIdentifier = keyid",
      "",
    ].join("\n"),
  );
  const ecKey = ["-algorithm", "EC", "-pkeyopt", "ec_paramgen_curve:P-256"];
  openssl(["genpkey", ...ecKey, "-out", `${label}-ca.key`], dir);
  openssl(
    [
      "req",
      "-x509",
      "-new",
      "-config",
      `${label}-ca.cnf`,
      "-key",
      `${label}-ca.key`,
      "-days",
      "2",
      "-out",
      `${label}-ca.pem`,
    ],
    dir,
  );
  openssl(["genpkey", ...ecKey, "-out", `${label}-server.key`], dir);
  openssl(
    [
      "req",
      "-new",
      "-config",
      `${label}-server.cnf`,
      "-key",
      `${label}-server.key`,
      "-out",
      `${label}-server.csr`,
    ],
    dir,
  );
  openssl(
    [
      "x509",
      "-req",
      "-in",
      `${label}-server.csr`,
      "-CA",
      `${label}-ca.pem`,
      "-CAkey",
      `${label}-ca.key`,
      "-set_serial",
      "1",
      "-days",
      "2",
      "-extfile",
      `${label}-server.ext`,
      "-out",
      `${label}-server.pem`,
    ],
    dir,
  );
  const read = (name) => readFileSync(path.join(dir, name), "utf8");
  return {
    ca: read(`${label}-ca.pem`),
    key: read(`${label}-server.key`),
    cert: read(`${label}-server.pem`),
  };
}

function startServer({ key, cert }) {
  const received = [];
  const server = https.createServer({ key, cert }, (request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      received.push({ method: request.method, url: request.url, body });
      response.writeHead(201, { "Content-Type": "application/json" });
      response.end('{"ok":true}');
    });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () =>
      resolve({ server, port: server.address().port, received }),
    );
  });
}

// Seperti alat: POST ke /api/ingest, hanya memercayai daftar `ca`.
function post({ port, ca, servername, body }) {
  return new Promise((resolve) => {
    const request = https.request(
      {
        host: "127.0.0.1",
        port,
        servername,
        path: "/api/ingest",
        method: "POST",
        ca,
        agent: false,
        headers: { "Content-Type": "application/json" },
        timeout: 5000,
      },
      (response) => {
        response.resume();
        response.on("end", () => resolve({ status: response.statusCode }));
      },
    );
    request.on("error", (error) =>
      resolve({ error: error.code ?? error.message }),
    );
    request.on("timeout", () => request.destroy(new Error("timeout")));
    request.end(body);
  });
}

export async function checkLocalHttps({ check, trustedAnchorPems, body }) {
  console.log(
    "3. Server HTTPS lokal dengan CA uji sekali pakai (bukti cara kerja di Node.js/OpenSSL, bukan bukti ESP8266)",
  );
  const dir = mkdtempSync(path.join(tmpdir(), "ftm-tls-bukti-"));
  const servers = [];
  try {
    const test = makeTestCa(dir, "lab");
    const other = makeTestCa(dir, "lain");

    const lab = await startServer(test);
    const fake = await startServer(other);
    servers.push(lab.server, fake.server);

    const cases = [
      {
        name: "hanya percaya akar asli, server memakai CA uji",
        port: lab.port,
        ca: trustedAnchorPems,
        servername: "localhost",
        expectOk: false,
        received: lab.received,
      },
      {
        name: "percaya CA uji",
        port: lab.port,
        ca: [test.ca],
        servername: "localhost",
        expectOk: true,
        received: lab.received,
      },
      {
        name: "percaya CA uji, tetapi nama server tidak cocok dengan sertifikat",
        port: lab.port,
        ca: [test.ca],
        servername: "server-lain.example.test",
        expectOk: false,
        received: lab.received,
      },
      {
        name: "percaya CA uji, server memakai sertifikat dari CA lain",
        port: fake.port,
        ca: [test.ca],
        servername: "localhost",
        expectOk: false,
        received: fake.received,
      },
    ];

    for (const testCase of cases) {
      const before = testCase.received.length;
      const result = await post({ ...testCase, body });
      const delivered = testCase.received.length - before;
      if (testCase.expectOk) {
        check(
          result.status === 201 &&
            delivered === 1 &&
            testCase.received.at(-1).body === body,
          `${testCase.name}: harus diterima dan isi kiriman sampai utuh (hasil ${JSON.stringify(result)})`,
        );
      } else {
        check(
          result.error !== undefined && delivered === 0,
          `${testCase.name}: harus DITOLAK tanpa data terkirim (hasil ${JSON.stringify(result)}, terkirim ${delivered})`,
        );
      }
      console.log(
        `   ${testCase.name}: ${result.error ? `ditolak (${result.error})` : `diterima (HTTP ${result.status})`}, ` +
          `kiriman yang sampai ke server: ${delivered}`,
      );
    }
  } finally {
    for (const server of servers) server.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

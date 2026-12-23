import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

// Bagian firmware v2 yang memakai pustaka ESP8266 tidak bisa dijalankan di
// komputer. Tes ini menjaga beberapa hal di kodenya yang tidak boleh hilang
// tanpa disadari: alat boleh memilih alamat IP server, tetapi pemeriksaan
// sertifikat selalu memakai nama server.
const template = path.join(
  process.cwd(),
  "firmware/templates/solartank-esp8266-ultrasonic-v2",
);
const source = (file: string) =>
  readFileSync(path.join(template, file), "utf8").replaceAll("\r\n", "\n");
// Komentar dibuang supaya yang diperiksa hanya kodenya.
const code = (file: string) =>
  source(file)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");

describe("koneksi https firmware v2", () => {
  const connection = code("https_connection.h");
  const sketches = [
    "solar_tank_firmware.ino",
    "network_report.ino",
    "remote_maintenance.ino",
  ].map(code);

  it("menyambung ke alamat pilihan dengan nama server untuk SNI dan sertifikat", () => {
    const client = connection.slice(
      connection.indexOf("class ServerTlsClient"),
      connection.indexOf("inline uint8_t queryServerAddresses"),
    );
    expect(client).toMatch(/int connect\(const char \*serverName/);
    expect(client).toContain("WiFiClient::connect(IPAddress(address_), port)");
    expect(client).toContain("TlsHandshakeStep::run(context, serverName)");
    // Tanpa nama, pustaka TLS tidak mencocokkan sertifikat dengan servernya.
    expect(connection).not.toMatch(/_connectSSL\)?\)?\((nullptr|NULL|0)\)/);
    expect(client).toContain("clone() const override");
  });

  it("pemeriksaan sertifikat hanya mati lewat saklar lab", () => {
    const all = [connection, ...sketches].join("\n");
    for (const weaker of [
      "setFingerprint",
      "allowSelfSignedCerts",
      "setKnownKey",
      "setCertStore",
    ]) {
      expect(all).not.toContain(weaker);
    }
    expect(all.match(/setInsecure\(\)/g)).toHaveLength(1);
    expect(connection).toMatch(
      /if \(verifyCertificate\) \{\s*client\.setTrustAnchors\(anchors_\);\s*client\.setX509Time\(\(time_t\)epochNow\);\s*\} else \{\s*client\.setInsecure\(\);/,
    );
  });

  it("semua permintaan https memakai klien yang sama", () => {
    for (const sketch of sketches) {
      // Klien bawaan mencari alamatnya sendiri dan selalu mendapat satu alamat.
      expect(sketch).not.toMatch(/^\s*BearSSL::WiFiClientSecure client;/m);
    }
    const clients = sketches
      .join("\n")
      .match(/^\s*ftm::ServerTlsClient client;/gm);
    expect(clients).toHaveLength(3); // bacaan, check-in, potongan program
  });
});

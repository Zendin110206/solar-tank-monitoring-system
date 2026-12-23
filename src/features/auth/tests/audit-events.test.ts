import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  AUDIT_EVENT_GROUP_LABELS,
  describeAuditEvent,
  getAuditEventTypes,
  parseAuditEventGroup,
} from "../domain/audit-events";
import type { AuthAuditEvent } from "../types/auth";

const event = (changes: Partial<AuthAuditEvent>): AuthAuditEvent => ({
  actorName: "Admin Contoh",
  actorUserId: "usr_admin",
  createdAt: "2026-12-22T19:00:00.000Z",
  eventType: "login_success",
  id: "aud_1",
  metadata: null,
  targetName: null,
  targetUserId: null,
  ...changes,
});

// Semua nama peristiwa yang ditulis kode server.
function listWrittenEventTypes(): string[] {
  const folders = [
    "src/features/auth/server",
    "src/features/admin/server",
    "src/backend/actions",
  ];
  const sources = [
    ...folders.flatMap((folder) =>
      readdirSync(folder, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith(".ts"))
        .map((entry) => path.join(entry.parentPath, entry.name)),
    ),
    // Berkas lain di modul ini menulis catatan alat, bukan catatan audit.
    "src/features/devices/server/sensor-reference-audit.ts",
  ].map((file) => readFileSync(file, "utf8"));
  const expressions = sources.flatMap((source) => [
    ...source.matchAll(/eventType:([^,]+),/g),
    ...source.matchAll(/recordAs\(\s*actor,([^)]+)\)/g),
  ]);

  return [
    ...new Set(
      expressions.flatMap((match) =>
        [...match[1]!.matchAll(/"([a-z_]+)"/g)].map((name) => name[1]!),
      ),
    ),
  ];
}

describe("catatan audit dalam kalimat biasa", () => {
  it("mengenal setiap peristiwa yang ditulis server", () => {
    const written = listWrittenEventTypes();
    const known = new Set(
      (
        Object.keys(AUDIT_EVENT_GROUP_LABELS) as Parameters<
          typeof getAuditEventTypes
        >[0][]
      ).flatMap(getAuditEventTypes),
    );

    expect(written.length).toBeGreaterThan(35);
    expect(written.filter((name) => !known.has(name))).toEqual([]);
  });

  it("menjelaskan penghapusan: siapa, apa, dan berapa banyak", () => {
    expect(
      describeAuditEvent(
        event({
          // Akun adminnya sudah dihapus; namanya tersimpan di catatannya.
          actorName: null,
          actorUserId: null,
          eventType: "monitoring_readings_reset",
          metadata: {
            actorName: "Admin Contoh",
            deviceCodes: ["contoh-a-01"],
            newestReadingAt: "2026-12-22T18:00:00.000Z",
            oldestReadingAt: "2026-06-01T01:00:00.000Z",
            readingRows: 105120,
            siteCount: 1,
            siteNames: ["STO Contoh Anggrek"],
            totalRows: 105121,
          },
        }),
      ),
    ).toEqual({
      actor: "Admin Contoh",
      details: [
        "STO Contoh Anggrek",
        "105.120 baris riwayat, dari 01 Jun 2026, 08.00 sampai 23 Des 2026, 01.00 WIB",
        "Alat contoh-a-01",
      ],
      label: "Menghapus riwayat isi tangki",
    });
  });

  it("menyebut akun yang diubah dan peran barunya", () => {
    expect(
      describeAuditEvent(
        event({
          eventType: "auth_user_role_changed",
          metadata: { role: "user" },
          targetName: "Petugas Contoh",
          targetUserId: "usr_petugas",
        }),
      ),
    ).toMatchObject({
      details: ["Akun Petugas Contoh", "Peran baru: Petugas"],
      label: "Mengubah peran",
    });
  });

  it("menjelaskan jarak sensor yang diganti: dari berapa, menjadi berapa, dan kapan berlakunya", () => {
    const metadata = {
      deviceCode: "contoh-a-01",
      fromCm: 1,
      requestCode: "REQ-CONTOH",
      siteName: "STO Contoh Anggrek",
      toCm: 12.5,
    };

    expect(
      describeAuditEvent(
        event({ eventType: "tank_sensor_reference_prepared", metadata }),
      ),
    ).toEqual({
      actor: "Admin Contoh",
      details: [
        "STO Contoh Anggrek",
        "Dari 1 cm menjadi 12,5 cm, berlaku setelah firmware barunya terpasang",
        "Pengajuan REQ-CONTOH",
        "Alat contoh-a-01",
      ],
      label: "Menyiapkan jarak sensor baru",
    });
    // Mulai berlaku karena kiriman pertama dari alatnya, bukan karena satu akun.
    expect(
      describeAuditEvent(
        event({
          actorName: null,
          actorUserId: null,
          eventType: "tank_sensor_reference_changed",
          metadata: { ...metadata, actorName: "Alat STO Contoh Anggrek" },
        }),
      ),
    ).toEqual({
      actor: "Alat STO Contoh Anggrek",
      details: [
        "STO Contoh Anggrek",
        "Dari 1 cm menjadi 12,5 cm",
        "Pengajuan REQ-CONTOH",
        "Alat contoh-a-01",
      ],
      label: "Mulai memakai jarak sensor baru",
    });
  });

  it("tetap menampilkan peristiwa yang belum dikenal", () => {
    expect(
      describeAuditEvent(
        event({ actorName: null, actorUserId: null, eventType: "hal_baru" }),
      ),
    ).toEqual({ actor: "Tanpa akun", details: [], label: "hal baru" });
  });

  it("hanya menerima kelompok yang ada", () => {
    expect(parseAuditEventGroup("deletions")).toBe("deletions");
    expect(parseAuditEventGroup("tank-settings")).toBe("tank-settings");
    expect(parseAuditEventGroup("toString")).toBeNull();
    expect(parseAuditEventGroup(undefined)).toBeNull();
  });
});

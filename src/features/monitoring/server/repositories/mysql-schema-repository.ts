import "server-only";

import type { RowDataPacket } from "mysql2/promise";

import { getMysqlPool } from "@/lib/database/mysql-connection";

// Satu kolom sebagai tanda setiap migrasi yang ditambahkan setelah rilis 0.4.0.
// Migrasi 007 sampai 009 punya pemeriksaannya sendiri.
const MIGRATIONS = [
  {
    column: "expected_report_interval_sec",
    command: "pnpm db:migrate:firmware-v2",
    isOptional: false,
    table: "monitoring_firmware_templates",
  },
  {
    column: "sha256",
    command: "pnpm db:migrate:remote-maintenance",
    isOptional: false,
    table: "monitoring_firmware_images",
  },
  {
    // Tanpa tabel ini hanya foto profil yang tidak bisa disimpan.
    column: "version",
    command: "pnpm db:migrate:user-photos",
    isOptional: true,
    table: "auth_user_photos",
  },
] as const;

export type MissingMigration = { command: string; isOptional: boolean };

export async function listMissingMigrationsFromMysql(): Promise<
  MissingMigration[]
> {
  const [rows] = await getMysqlPool().query<
    (RowDataPacket & { marker: string })[]
  >(
    `SELECT CONCAT(table_name, '.', column_name) AS marker
       FROM information_schema.columns
      WHERE table_schema = DATABASE()
        AND table_name IN (?)`,
    [MIGRATIONS.map((migration) => migration.table)],
  );
  const present = new Set(rows.map((row) => row.marker));

  return MIGRATIONS.filter(
    ({ column, table }) => !present.has(`${table}.${column}`),
  ).map(({ command, isOptional }) => ({ command, isOptional }));
}

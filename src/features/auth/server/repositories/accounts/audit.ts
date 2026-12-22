import "server-only";

import {
  type AuditEventGroup,
  getAuditEventTypes,
} from "../../../domain/audit-events";
import { type AuthAuditEvent } from "../../../types/auth";
import { createAuthId, hashRequestFingerprint } from "../../auth-crypto";
import { getMysqlPool } from "@/lib/database/mysql-connection";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { toRequiredIso } from "./rows";

type AuthAuditEventRow = RowDataPacket & {
  id: string;
  actor_name: string | null;
  actor_user_id: string | null;
  event_type: string;
  target_name: string | null;
  target_user_id: string | null;
  metadata_json: string | Record<string, unknown> | null;
  created_at: Date;
};

function rowToAuditEvent(row: AuthAuditEventRow): AuthAuditEvent {
  const metadata =
    typeof row.metadata_json === "string"
      ? (JSON.parse(row.metadata_json) as Record<string, unknown>)
      : row.metadata_json;

  return {
    id: row.id,
    actorName: row.actor_name,
    actorUserId: row.actor_user_id,
    eventType: row.event_type,
    targetName: row.target_name,
    targetUserId: row.target_user_id,
    metadata,
    createdAt: toRequiredIso(row.created_at),
  };
}

export async function recordAuthAuditEvent({
  actorUserId,
  connection,
  eventType,
  targetUserId,
  ip,
  userAgent,
  metadata,
}: {
  actorUserId?: string | null;
  // Diisi bila catatannya harus ikut transaksi yang sedang berjalan.
  connection?: PoolConnection;
  eventType: string;
  targetUserId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown> | null;
}): Promise<void> {
  const auditId = createAuthId("aud");

  await (connection ?? getMysqlPool()).execute(
    `INSERT INTO auth_audit_events
      (id, actor_user_id, event_type, target_user_id, ip_hash, user_agent_hash, metadata_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      auditId,
      actorUserId ?? null,
      eventType,
      targetUserId ?? null,
      hashRequestFingerprint(ip ?? null),
      hashRequestFingerprint(userAgent ?? null),
      metadata ? JSON.stringify(metadata) : null,
    ],
  );
}

const MAX_LISTED_EVENTS = 100;

// 100 peristiwa terbaru, terbaru dulu. Dengan kelompok, peristiwa yang jarang
// (misalnya penghapusan data) tidak tertutup oleh ratusan catatan masuk.
export async function listAuthAuditEvents(
  group?: AuditEventGroup | null,
): Promise<AuthAuditEvent[]> {
  const eventTypes = group ? getAuditEventTypes(group) : [];
  const [rows] = await getMysqlPool().query<AuthAuditEventRow[]>(
    `SELECT e.id, e.actor_user_id, actor.full_name AS actor_name, e.event_type,
            e.target_user_id, target.full_name AS target_name,
            e.metadata_json, e.created_at
       FROM auth_audit_events e
       LEFT JOIN auth_users actor ON actor.id = e.actor_user_id
       LEFT JOIN auth_users target ON target.id = e.target_user_id
      ${eventTypes.length > 0 ? "WHERE e.event_type IN (?)" : ""}
      ORDER BY e.created_at DESC, e.id DESC
      LIMIT ${MAX_LISTED_EVENTS}`,
    eventTypes.length > 0 ? [eventTypes] : [],
  );

  return rows.map(rowToAuditEvent);
}

import "server-only";
import { backendQuery } from "./client";
import type { listAuthAuditEvents as listAuthAuditEventsType } from "@/features/auth/server/audit-service";
export async function listAuthAuditEvents(
  ...args: Parameters<typeof listAuthAuditEventsType>
) {
  return backendQuery("audit", args);
}

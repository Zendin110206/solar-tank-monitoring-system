import "server-only";
import { backendQuery } from "./client";
import type { listCurrentUserSessions as listCurrentUserSessionsType } from "@/features/auth/server/auth-service";
export async function listCurrentUserSessions(
  ...args: Parameters<typeof listCurrentUserSessionsType>
) {
  return backendQuery("sessions", args);
}

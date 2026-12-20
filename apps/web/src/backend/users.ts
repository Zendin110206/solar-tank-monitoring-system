import "server-only";
export type { AuthUserDirectoryItem } from "@/features/auth/server/user-admin-service";
import { backendQuery } from "./client";
import type { listAuthUsersForAdmin as listAuthUsersForAdminType } from "@/features/auth/server/user-admin-service";
export async function listAuthUsersForAdmin(
  ...args: Parameters<typeof listAuthUsersForAdminType>
) {
  return backendQuery("users", args);
}
import type { listPendingAccessRequests as listPendingAccessRequestsType } from "@/features/auth/server/user-admin-service";
export async function listPendingAccessRequests(
  ...args: Parameters<typeof listPendingAccessRequestsType>
) {
  return backendQuery("pendingUsers", args);
}

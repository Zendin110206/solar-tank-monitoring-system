import "server-only";
import { backendQuery } from "./client";
import type { createAdminActionCsrfToken as createAdminActionCsrfTokenType } from "@/features/auth/server/auth-csrf";
export async function createAdminActionCsrfToken(
  ...args: Parameters<typeof createAdminActionCsrfTokenType>
) {
  return backendQuery("csrf", args);
}

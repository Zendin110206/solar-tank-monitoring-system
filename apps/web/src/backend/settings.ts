import "server-only";
import { backendQuery } from "./client";
import type { isAccessRequestEnabled as isAccessRequestEnabledType } from "@/features/auth/server/auth-config";
export async function isAccessRequestEnabled(
  ...args: Parameters<typeof isAccessRequestEnabledType>
) {
  return backendQuery("settings", args);
}

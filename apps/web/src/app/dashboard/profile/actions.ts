"use server";

import { runBackendAction } from "@web/backend/client";
import type { ProfileActionState } from "@/backend/actions/profile";
export type { ProfileActionState } from "@/backend/actions/profile";

export async function updateCurrentUserProfileAction(
  _state: ProfileActionState,
  formData: FormData,
): Promise<ProfileActionState> {
  return runBackendAction<ProfileActionState>(
    "profile.updateCurrentUserProfileAction",
    formData,
  );
}

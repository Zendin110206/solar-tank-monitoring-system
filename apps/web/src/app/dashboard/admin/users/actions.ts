"use server";

import { runBackendAction } from "@web/backend/client";
import type { AdminActionState } from "@/backend/actions/users";
export type { AdminActionState } from "@/backend/actions/users";

export async function approveAccessRequestAction(
  _state: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  return runBackendAction<AdminActionState>(
    "users.approveAccessRequestAction",
    formData,
  );
}

export async function rejectAccessRequestAction(
  _state: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  return runBackendAction<AdminActionState>(
    "users.rejectAccessRequestAction",
    formData,
  );
}

export async function changeAuthUserRoleAction(
  _state: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  return runBackendAction<AdminActionState>(
    "users.changeAuthUserRoleAction",
    formData,
  );
}

export async function activateAuthUserAction(
  _state: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  return runBackendAction<AdminActionState>(
    "users.activateAuthUserAction",
    formData,
  );
}

export async function disableAuthUserAction(
  _state: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  return runBackendAction<AdminActionState>(
    "users.disableAuthUserAction",
    formData,
  );
}

export async function revokeAuthUserSessionsAction(
  _state: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  return runBackendAction<AdminActionState>(
    "users.revokeAuthUserSessionsAction",
    formData,
  );
}

export async function resendUserVerificationEmailAction(
  _state: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  return runBackendAction<AdminActionState>(
    "users.resendUserVerificationEmailAction",
    formData,
  );
}

export async function sendUserPasswordResetAction(
  _state: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  return runBackendAction<AdminActionState>(
    "users.sendUserPasswordResetAction",
    formData,
  );
}

export async function deleteAuthUserAction(
  _state: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  return runBackendAction<AdminActionState>(
    "users.deleteAuthUserAction",
    formData,
  );
}

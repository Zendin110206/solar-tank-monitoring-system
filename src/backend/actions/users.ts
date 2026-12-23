import "server-only";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { isAuthRole } from "@/features/auth/types/auth";
import { verifyAdminActionCsrfToken } from "@/features/auth/server/auth-csrf";
import { requirePageAdmin } from "@/features/auth/server/auth-guards";
import {
  sendEmailVerificationForUserId,
  sendPasswordResetForUserId,
} from "@/features/auth/server/auth-service";
import { recordAuthAuditEvent } from "@/features/auth/server/audit-service";
import {
  approveAccessRequest,
  deleteAuthUser,
  rejectAccessRequest,
  revokeAllUserSessions,
  setAuthUserStatus,
  updateAuthUserRole,
} from "@/features/auth/server/user-admin-service";
import { getSafeErrorMessage } from "@/lib/safe-error-message";

const ADMIN_USERS_PATH = "/dashboard/admin/users";

export type AdminActionState = {
  status: "idle" | "success" | "error";
  message: string;
};

function getRequiredFormValue(formData: FormData, key: string): string {
  const value = String(formData.get(key) ?? "").trim();

  if (!value) {
    throw new Error(
      "Datanya belum lengkap. Muat ulang halaman lalu coba lagi.",
    );
  }

  return value;
}

function getAdminActionError(error: unknown): AdminActionState {
  return {
    status: "error",
    message: getSafeErrorMessage(error, {
      fallbackMessage: "Aksinya belum bisa diproses. Coba lagi sebentar lagi.",
      internalMessage:
        "Aksinya belum bisa diproses karena database atau pengirim email belum siap.",
    }),
  };
}

function getAdminActionSuccess(message: string): AdminActionState {
  return {
    status: "success",
    message,
  };
}

function assertValidAdminActionCsrf({
  sessionId,
  formData,
}: {
  sessionId: string;
  formData: FormData;
}) {
  const csrfToken = String(formData.get("csrfToken") ?? "");

  if (
    !verifyAdminActionCsrfToken({
      sessionId,
      token: csrfToken,
    })
  ) {
    throw new Error(
      "Halaman ini sudah terlalu lama terbuka. Muat ulang lalu coba lagi.",
    );
  }
}

export async function approveAccessRequestAction(
  _state: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await requirePageAdmin();

  try {
    assertValidAdminActionCsrf({ sessionId: admin.sessionId, formData });
    const accessRequestId = getRequiredFormValue(formData, "accessRequestId");

    await approveAccessRequest({
      accessRequestId,
      adminUserId: admin.id,
    });
    await recordAuthAuditEvent({
      actorUserId: admin.id,
      eventType: "access_request_approved",
      metadata: { accessRequestId },
    }).catch(() => undefined);

    revalidatePath(ADMIN_USERS_PATH);

    return getAdminActionSuccess(
      "Aksesnya disetujui. Akunnya sudah bisa masuk.",
    );
  } catch (error) {
    return getAdminActionError(error);
  }
}

export async function rejectAccessRequestAction(
  _state: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await requirePageAdmin();

  try {
    assertValidAdminActionCsrf({ sessionId: admin.sessionId, formData });
    const accessRequestId = getRequiredFormValue(formData, "accessRequestId");

    await rejectAccessRequest({
      accessRequestId,
      adminUserId: admin.id,
    });
    await recordAuthAuditEvent({
      actorUserId: admin.id,
      eventType: "access_request_rejected",
      metadata: { accessRequestId },
    }).catch(() => undefined);

    revalidatePath(ADMIN_USERS_PATH);

    return getAdminActionSuccess("Permintaan aksesnya ditolak.");
  } catch (error) {
    return getAdminActionError(error);
  }
}

export async function changeAuthUserRoleAction(
  _state: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await requirePageAdmin();

  try {
    assertValidAdminActionCsrf({ sessionId: admin.sessionId, formData });
    const targetUserId = getRequiredFormValue(formData, "targetUserId");
    const roleValue = getRequiredFormValue(formData, "role");

    if (!isAuthRole(roleValue)) {
      throw new Error("Peran yang dipilih tidak dikenal.");
    }

    if (targetUserId === admin.id && roleValue !== "admin") {
      throw new Error(
        "Kamu tidak bisa mengubah peranmu sendiri. Minta admin lain.",
      );
    }

    await updateAuthUserRole({
      targetUserId,
      role: roleValue,
    });
    await recordAuthAuditEvent({
      actorUserId: admin.id,
      eventType: "auth_user_role_changed",
      targetUserId,
      metadata: { role: roleValue },
    }).catch(() => undefined);

    revalidatePath(ADMIN_USERS_PATH);

    return getAdminActionSuccess("Perannya sudah diganti.");
  } catch (error) {
    return getAdminActionError(error);
  }
}

export async function activateAuthUserAction(
  _state: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await requirePageAdmin();

  try {
    assertValidAdminActionCsrf({ sessionId: admin.sessionId, formData });
    const targetUserId = getRequiredFormValue(formData, "targetUserId");

    await setAuthUserStatus({
      targetUserId,
      status: "active",
    });
    await recordAuthAuditEvent({
      actorUserId: admin.id,
      eventType: "auth_user_activated",
      targetUserId,
    }).catch(() => undefined);

    revalidatePath(ADMIN_USERS_PATH);

    return getAdminActionSuccess("Akunnya sudah aktif lagi.");
  } catch (error) {
    return getAdminActionError(error);
  }
}

export async function disableAuthUserAction(
  _state: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await requirePageAdmin();

  try {
    assertValidAdminActionCsrf({ sessionId: admin.sessionId, formData });
    const targetUserId = getRequiredFormValue(formData, "targetUserId");

    if (targetUserId === admin.id) {
      throw new Error("Kamu tidak bisa menonaktifkan akunmu sendiri.");
    }

    await setAuthUserStatus({
      targetUserId,
      status: "disabled",
    });
    await recordAuthAuditEvent({
      actorUserId: admin.id,
      eventType: "auth_user_disabled",
      targetUserId,
    }).catch(() => undefined);

    revalidatePath(ADMIN_USERS_PATH);

    return getAdminActionSuccess("Akunnya sudah dinonaktifkan.");
  } catch (error) {
    return getAdminActionError(error);
  }
}

export async function revokeAuthUserSessionsAction(
  _state: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await requirePageAdmin();

  try {
    assertValidAdminActionCsrf({ sessionId: admin.sessionId, formData });
    const targetUserId = getRequiredFormValue(formData, "targetUserId");

    if (targetUserId === admin.id) {
      throw new Error("Untuk akunmu sendiri, pakai tombol Keluar.");
    }

    await revokeAllUserSessions(targetUserId);
    await recordAuthAuditEvent({
      actorUserId: admin.id,
      eventType: "auth_user_sessions_revoked",
      targetUserId,
    }).catch(() => undefined);

    revalidatePath(ADMIN_USERS_PATH);

    return getAdminActionSuccess(
      "Akunnya sudah dikeluarkan dari semua perangkat.",
    );
  } catch (error) {
    return getAdminActionError(error);
  }
}

export async function resendUserVerificationEmailAction(
  _state: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await requirePageAdmin();

  try {
    assertValidAdminActionCsrf({ sessionId: admin.sessionId, formData });
    const targetUserId = getRequiredFormValue(formData, "targetUserId");

    await sendEmailVerificationForUserId({
      userId: targetUserId,
      request: { headers: await headers() },
    });
    await recordAuthAuditEvent({
      actorUserId: admin.id,
      eventType: "auth_user_verification_email_resent",
      targetUserId,
    }).catch(() => undefined);

    revalidatePath(ADMIN_USERS_PATH);

    return getAdminActionSuccess("Email konfirmasinya sudah dikirim.");
  } catch (error) {
    return getAdminActionError(error);
  }
}

export async function sendUserPasswordResetAction(
  _state: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await requirePageAdmin();

  try {
    assertValidAdminActionCsrf({ sessionId: admin.sessionId, formData });
    const targetUserId = getRequiredFormValue(formData, "targetUserId");

    if (targetUserId === admin.id) {
      throw new Error("Untuk akunmu sendiri, buka halaman Keamanan Akun.");
    }

    await sendPasswordResetForUserId({
      userId: targetUserId,
      request: { headers: await headers() },
    });
    await recordAuthAuditEvent({
      actorUserId: admin.id,
      eventType: "auth_user_password_reset_sent",
      targetUserId,
    }).catch(() => undefined);

    revalidatePath(ADMIN_USERS_PATH);

    return getAdminActionSuccess("Tautan ganti kata sandinya sudah dikirim.");
  } catch (error) {
    return getAdminActionError(error);
  }
}

export async function deleteAuthUserAction(
  _state: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await requirePageAdmin();

  try {
    assertValidAdminActionCsrf({ sessionId: admin.sessionId, formData });
    const targetUserId = getRequiredFormValue(formData, "targetUserId");

    if (targetUserId === admin.id) {
      throw new Error("Kamu tidak bisa menghapus akunmu sendiri.");
    }

    const deletedUser = await deleteAuthUser({ targetUserId });

    await recordAuthAuditEvent({
      actorUserId: admin.id,
      eventType: "auth_user_deleted",
      metadata: {
        deletedUserEmail: deletedUser.email,
        deletedUserId: deletedUser.id,
        deletedUserRole: deletedUser.role,
        deletedUserStatus: deletedUser.status,
        deletedUsername: deletedUser.username,
      },
    }).catch(() => undefined);

    revalidatePath(ADMIN_USERS_PATH);

    return getAdminActionSuccess("Akunnya sudah dihapus.");
  } catch (error) {
    return getAdminActionError(error);
  }
}

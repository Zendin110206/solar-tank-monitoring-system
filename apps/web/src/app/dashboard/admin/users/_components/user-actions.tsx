"use client";

import {
  Ban,
  KeyRound,
  LogOut,
  Mail,
  ShieldCheck,
  Trash2,
  UserCheck,
} from "lucide-react";
import { type ReactNode, useState } from "react";

import { ActionMenu } from "@/components/ui/action-menu";
import { getRoleLabel } from "@/features/auth/domain/role-label";
import type { AuthUserDirectoryItem } from "@web/backend/users";
import {
  type AdminConfirmationContent,
  AdminConfirmationDialog,
} from "../../_components/admin-confirmation-dialog";
import {
  type Report,
  useReportedAction,
} from "../../_components/reported-action";
import {
  activateAuthUserAction,
  type AdminActionState,
  changeAuthUserRoleAction,
  deleteAuthUserAction,
  disableAuthUserAction,
  resendUserVerificationEmailAction,
  revokeAuthUserSessionsAction,
  sendUserPasswordResetAction,
} from "../actions";

type UserAction = {
  action: (
    state: AdminActionState,
    formData: FormData,
  ) => Promise<AdminActionState>;
  content: AdminConfirmationContent;
  icon: ReactNode;
  label: string;
};

const ICON_CLASS = "size-4";

function getUserActions(user: AuthUserDirectoryItem): UserAction[] {
  const name = user.fullName;
  // Akun yang belum disetujui hanya bisa dikirimi email konfirmasi atau dihapus.
  const isReviewed = user.status !== "pending";
  const nextRole = user.role === "admin" ? "user" : "admin";
  const actions: (UserAction | false)[] = [
    isReviewed && {
      action: changeAuthUserRoleAction,
      content: {
        confirmLabel: `Jadikan ${getRoleLabel(nextRole).toLowerCase()}`,
        description:
          nextRole === "admin"
            ? "Admin bisa menyetujui alat, menghapus data, dan mengatur akun orang lain."
            : "Halaman admin tidak bisa lagi dibuka dengan akun ini. Dashboard tetap bisa.",
        title: `Jadikan ${name} ${getRoleLabel(nextRole).toLowerCase()}?`,
        tone: "warning",
      },
      icon: <ShieldCheck aria-hidden="true" className={ICON_CLASS} />,
      label: `Jadikan ${getRoleLabel(nextRole).toLowerCase()}`,
    },
    !user.emailVerifiedAt && {
      action: resendUserVerificationEmailAction,
      content: {
        confirmLabel: "Kirim email",
        description: `Tautan konfirmasi yang baru dikirim ke ${user.email}.`,
        title: `Kirim email konfirmasi ke ${name}?`,
        tone: "primary",
      },
      icon: <Mail aria-hidden="true" className={ICON_CLASS} />,
      label: "Kirim email konfirmasi",
    },
    isReviewed && {
      action: sendUserPasswordResetAction,
      content: {
        confirmLabel: "Kirim tautan",
        description: `Tautannya dikirim ke ${user.email}. Kata sandi yang sekarang tetap berlaku sampai diganti lewat tautan itu.`,
        title: `Kirim tautan ganti kata sandi ke ${name}?`,
        tone: "primary",
      },
      icon: <KeyRound aria-hidden="true" className={ICON_CLASS} />,
      label: "Kirim tautan ganti kata sandi",
    },
    isReviewed && {
      action: revokeAuthUserSessionsAction,
      content: {
        confirmLabel: "Keluarkan",
        description:
          "Akun ini keluar dari semua perangkat dan harus masuk lagi dengan kata sandinya.",
        title: `Keluarkan ${name} dari semua perangkat?`,
        tone: "warning",
      },
      icon: <LogOut aria-hidden="true" className={ICON_CLASS} />,
      label: "Keluarkan dari semua perangkat",
    },
    user.status === "active" && {
      action: disableAuthUserAction,
      content: {
        confirmLabel: "Nonaktifkan",
        description:
          "Akun ini tidak bisa masuk sampai kamu mengaktifkannya lagi. Datanya tetap ada.",
        title: `Nonaktifkan ${name}?`,
        tone: "danger",
      },
      icon: <Ban aria-hidden="true" className={ICON_CLASS} />,
      label: "Nonaktifkan akun",
    },
    isReviewed &&
      user.status !== "active" && {
        action: activateAuthUserAction,
        content: {
          confirmLabel: "Aktifkan",
          description: `Akun ini bisa masuk lagi sebagai ${getRoleLabel(user.role).toLowerCase()}.`,
          title: `Aktifkan lagi ${name}?`,
          tone: "primary",
        },
        icon: <UserCheck aria-hidden="true" className={ICON_CLASS} />,
        label: "Aktifkan akun",
      },
    {
      action: deleteAuthUserAction,
      content: {
        confirmLabel: "Hapus akun",
        description:
          "Akunnya hilang dan tidak bisa dikembalikan. Akun yang pernah mengajukan perangkat tidak bisa dihapus; nonaktifkan saja.",
        title: `Hapus akun ${name}?`,
        tone: "danger",
      },
      icon: <Trash2 aria-hidden="true" className={ICON_CLASS} />,
      label: "Hapus akun",
    },
  ];

  return actions.filter((action) => action !== false);
}

function UserActionDialog({
  csrfToken,
  onClose,
  report,
  user,
  userAction,
}: {
  csrfToken: string;
  onClose: () => void;
  report: Report;
  user: AuthUserDirectoryItem;
  userAction: UserAction;
}) {
  const [, submit, isPending] = useReportedAction(
    userAction.action,
    (result) => {
      report(result);
      onClose();
    },
  );

  return (
    <AdminConfirmationDialog
      confirmation={userAction.content}
      confirmIcon={userAction.icon}
      formAction={submit}
      onClose={onClose}
      pending={isPending}
    >
      <input name="csrfToken" type="hidden" value={csrfToken} />
      <input name="targetUserId" type="hidden" value={user.id} />
      <input
        name="role"
        type="hidden"
        value={user.role === "admin" ? "user" : "admin"}
      />
    </AdminConfirmationDialog>
  );
}

export function UserActions({
  csrfToken,
  report,
  user,
}: {
  csrfToken: string;
  report: Report;
  user: AuthUserDirectoryItem;
}) {
  const [open, setOpen] = useState<UserAction | null>(null);

  return (
    <>
      <ActionMenu
        items={getUserActions(user).map((userAction) => ({
          icon: userAction.icon,
          isDangerous: userAction.content.tone === "danger",
          label: userAction.label,
          onSelect: () => setOpen(userAction),
        }))}
        label={`Atur akun ${user.fullName}`}
        size="sm"
      />
      {open ? (
        <UserActionDialog
          csrfToken={csrfToken}
          onClose={() => setOpen(null)}
          report={report}
          user={user}
          userAction={open}
        />
      ) : null}
    </>
  );
}

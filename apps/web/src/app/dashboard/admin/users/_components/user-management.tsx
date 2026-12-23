"use client";

import { type ReactNode, useCallback, useState } from "react";

import { Card } from "@/components/ui/card";
import { STATUS_BADGE_CLASS } from "@/components/ui/status-tone";
import {
  UserAvatar,
  type UserAvatarTone,
} from "@/features/auth/components/user-avatar";
import { getPhotoUrl } from "@/features/auth/domain/profile-photo";
import type { AuthUserStatus } from "@/features/auth/types/auth";
import { formatDateTimeJakarta } from "@/lib/format";
import type { AuthUserDirectoryItem } from "@web/backend/users";
import { FloatingResult, IDLE_RESULT } from "../../_components/reported-action";
import { type AccessRequest, AccessRequests } from "./access-requests";
import { RoleBadge } from "./role-badge";
import { UserActions } from "./user-actions";
import { STATUS_LABELS } from "./users-page-state";

const STATUS_CLASS: Record<AuthUserStatus, string> = {
  active: STATUS_BADGE_CLASS.success,
  disabled: STATUS_BADGE_CLASS.neutral,
  pending: STATUS_BADGE_CLASS.warning,
  suspended: STATUS_BADGE_CLASS.danger,
};

// Kepala kolom dan barisnya memakai lebar yang sama.
const COLUMNS_CLASS =
  "@3xl:grid-cols-[minmax(0,1fr)_6.5rem_6rem_11rem_2rem] @3xl:gap-x-6";

function getTone(user: AuthUserDirectoryItem): UserAvatarTone {
  if (user.status === "pending") {
    return "waiting";
  }

  if (user.status !== "active") {
    return "muted";
  }

  return user.role === "admin" ? "navy" : "soft";
}

// Hasil setiap aksi disimpan di sini, karena barisnya bisa hilang setelah akunnya
// dihapus atau pindah kelompok.
export function UserManagement({
  accessRequests,
  adminId,
  csrfToken,
  filters,
  pagination,
  users,
}: {
  accessRequests: AccessRequest[];
  adminId: string;
  csrfToken: string;
  filters: ReactNode;
  pagination: ReactNode;
  users: AuthUserDirectoryItem[];
}) {
  const [result, setResult] = useState(IDLE_RESULT);
  const closeResult = useCallback(() => setResult(IDLE_RESULT), []);

  return (
    <>
      <FloatingResult onClose={closeResult} result={result} />
      <AccessRequests
        csrfToken={csrfToken}
        report={setResult}
        requests={accessRequests}
      />
      <Card className="@container min-w-0 !p-0">
        {filters}
        {users.length === 0 ? (
          <p className="border-t border-zinc-200 px-5 py-12 text-center text-sm text-zinc-500">
            Tidak ada pengguna yang cocok.
          </p>
        ) : (
          <>
            <div
              aria-hidden="true"
              className={`hidden border-y border-zinc-200 bg-zinc-50 px-5 py-2.5 text-xs font-semibold text-zinc-500 @3xl:grid ${COLUMNS_CLASS}`}
            >
              <span>Pengguna</span>
              <span>Peran</span>
              <span>Status</span>
              <span>Terakhir masuk</span>
            </div>
            <ul className="divide-y divide-zinc-100 border-t border-zinc-200 @3xl:border-t-0">
              {users.map((user) => (
                <li
                  className={`grid grid-cols-[minmax(0,1fr)_2rem] items-center gap-x-4 gap-y-3 px-5 py-3.5 text-sm transition hover:bg-zinc-50/70 ${COLUMNS_CLASS}`}
                  key={user.id}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <UserAvatar
                      name={user.fullName}
                      photoUrl={getPhotoUrl(user)}
                      tone={getTone(user)}
                    />
                    <div className="min-w-0 leading-6">
                      <p className="truncate font-semibold text-zinc-950">
                        {user.fullName}
                        {user.id === adminId ? (
                          <span className="font-normal text-zinc-500">
                            {" "}
                            (kamu)
                          </span>
                        ) : null}
                      </p>
                      <p className="truncate text-zinc-500">{user.email}</p>
                      {user.emailVerifiedAt ? null : (
                        <p className="text-xs text-amber-700">
                          Email belum dikonfirmasi
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="col-start-1 flex flex-wrap items-center gap-x-3 gap-y-2 @3xl:contents">
                    <span>
                      <RoleBadge role={user.role} />
                    </span>
                    <span>
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${STATUS_CLASS[user.status]}`}
                      >
                        {STATUS_LABELS[user.status]}
                      </span>
                    </span>
                    <span className="text-zinc-600">
                      <span className="@3xl:hidden">Terakhir masuk: </span>
                      {user.lastLoginAt
                        ? formatDateTimeJakarta(user.lastLoginAt)
                        : "belum pernah"}
                    </span>
                  </div>
                  <div className="col-start-2 row-start-1 @3xl:col-start-5">
                    {user.id === adminId ? null : (
                      <UserActions
                        csrfToken={csrfToken}
                        report={setResult}
                        user={user}
                      />
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
        {pagination}
      </Card>
    </>
  );
}

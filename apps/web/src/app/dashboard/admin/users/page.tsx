import type { Metadata } from "next";
import { PageLink } from "@/components/ui/page-link";

import {
  DashboardPage,
  PageHeader,
} from "@/components/dashboard/dashboard-page";
import { SECONDARY_BUTTON_CLASS } from "@/components/ui/button-class";
import { createAdminActionCsrfToken } from "@web/backend/csrf";
import { requirePageAdmin } from "@web/backend/guards";
import {
  listAuthUsersForAdmin,
  listPendingAccessRequests,
} from "@web/backend/users";
import { UserFilters } from "./_components/user-filters";
import { UserManagement } from "./_components/user-management";
import {
  getUsersHref,
  PAGE_SIZE,
  parseUsersPageState,
  STATUS_LABELS,
  type UsersPageState,
} from "./_components/users-page-state";

export const metadata: Metadata = {
  title: "Manajemen Pengguna | FTM",
  description: "Akun yang bisa masuk ke FTM dan permintaan akses yang baru.",
};

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const STATUS_TABS = [
  "all",
  "active",
  "pending",
  "disabled",
  "suspended",
] as const;

type AdminUsersPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function AdminUsersPage({
  searchParams,
}: AdminUsersPageProps) {
  const admin = await requirePageAdmin();
  const requested = parseUsersPageState(await searchParams);
  const [csrfToken, accessRequests, directory] = await Promise.all([
    createAdminActionCsrfToken(admin.sessionId),
    listPendingAccessRequests(),
    listAuthUsersForAdmin({ ...requested, pageSize: PAGE_SIZE }),
  ]);
  const state: UsersPageState = { ...requested, page: directory.page };
  const counts = { ...directory.counts, all: directory.counts.total };
  const first = (directory.page - 1) * directory.pageSize + 1;
  const last = first + directory.users.length - 1;

  return (
    <DashboardPage>
      <PageHeader
        description="Siapa yang bisa masuk ke FTM, dan sebagai apa."
        title="Manajemen Pengguna"
      />
      <UserManagement
        accessRequests={accessRequests}
        adminId={admin.id}
        csrfToken={csrfToken}
        filters={
          <div className="grid gap-4 p-5">
            <nav
              aria-label="Saring menurut keadaan akun"
              className="-mx-1 flex min-w-0 gap-1 overflow-x-auto px-1 py-1 [scrollbar-width:none]"
            >
              {STATUS_TABS.filter(
                // "Ditahan" jarang ada, jadi hanya muncul bila memang terpakai.
                (status) =>
                  status !== "suspended" ||
                  counts.suspended > 0 ||
                  state.status === "suspended",
              ).map((status) => {
                const isActive = status === state.status;

                return (
                  <PageLink
                    aria-current={isActive ? "page" : undefined}
                    className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy-deep/40 ${
                      isActive
                        ? "bg-brand-navy-deep text-white"
                        : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                    }`}
                    href={getUsersHref(state, { page: 1, status })}
                    key={status}
                    scroll={false}
                  >
                    {status === "all" ? "Semua" : STATUS_LABELS[status]}
                    <span
                      className={`tabular-nums ${isActive ? "text-white/70" : "text-zinc-500"}`}
                    >
                      {counts[status]}
                    </span>
                  </PageLink>
                );
              })}
            </nav>
            <UserFilters state={state} />
          </div>
        }
        pagination={
          directory.pageCount > 1 ? (
            <nav
              aria-label="Halaman pengguna"
              className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 px-5 py-4"
            >
              <p className="text-sm text-zinc-500">
                {first} sampai {last} dari {directory.filteredCount} akun
              </p>
              <div className="flex gap-2">
                {[
                  {
                    isAvailable: directory.page > 1,
                    label: "Sebelumnya",
                    page: directory.page - 1,
                  },
                  {
                    isAvailable: directory.page < directory.pageCount,
                    label: "Berikutnya",
                    page: directory.page + 1,
                  },
                ].map((target) =>
                  target.isAvailable ? (
                    <PageLink
                      className={SECONDARY_BUTTON_CLASS}
                      href={getUsersHref(state, { page: target.page })}
                      key={target.label}
                    >
                      {target.label}
                    </PageLink>
                  ) : null,
                )}
              </div>
            </nav>
          ) : null
        }
        users={directory.users}
      />
    </DashboardPage>
  );
}

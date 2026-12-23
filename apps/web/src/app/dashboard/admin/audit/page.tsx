import type { Metadata } from "next";
import { PageLink } from "@/components/ui/page-link";

import {
  DashboardPage,
  PageHeader,
} from "@/components/dashboard/dashboard-page";
import { Card } from "@/components/ui/card";
import {
  AUDIT_EVENT_GROUP_LABELS,
  type AuditEventGroup,
  describeAuditEvent,
  parseAuditEventGroup,
} from "@/features/auth/domain/audit-events";
import { formatDateTimeJakarta } from "@/lib/format";
import { listAuthAuditEvents } from "@web/backend/audit";
import { requirePageAdmin } from "@web/backend/guards";

export const metadata: Metadata = {
  title: "Audit Keamanan | FTM",
  description: "Siapa melakukan apa di FTM, untuk admin.",
};

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const GROUPS: readonly (AuditEventGroup | null)[] = [
  null,
  "deletions",
  "tank-settings",
  "accounts",
  "sign-in",
];

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ kelompok?: string }>;
}) {
  await requirePageAdmin();
  const group = parseAuditEventGroup((await searchParams).kelompok);
  const events = await listAuthAuditEvents(group);

  return (
    <DashboardPage>
      <PageHeader
        description="Siapa melakukan apa dan kapan. Halaman ini menampilkan 100 catatan terbaru."
        title="Audit Keamanan"
      />
      <Card className="min-w-0 overflow-hidden !p-0">
        <nav
          aria-label="Saring menurut kelompok"
          className="flex gap-1 overflow-x-auto p-4 [scrollbar-width:none]"
        >
          {GROUPS.map((value) => (
            <PageLink
              aria-current={value === group ? "page" : undefined}
              className={`inline-flex h-10 shrink-0 items-center rounded-lg px-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy-deep/40 ${
                value === group
                  ? "bg-brand-navy-deep text-white"
                  : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
              }`}
              href={
                value
                  ? `/dashboard/admin/audit?kelompok=${value}`
                  : "/dashboard/admin/audit"
              }
              key={value ?? "all"}
              scroll={false}
            >
              {value ? AUDIT_EVENT_GROUP_LABELS[value] : "Semua"}
            </PageLink>
          ))}
        </nav>
        {events.length === 0 ? (
          <p className="border-t border-zinc-200 px-5 py-12 text-center text-sm text-zinc-500">
            {group === "deletions"
              ? "Belum ada data yang dihapus sejak pencatatan ini ada."
              : "Belum ada catatan."}
          </p>
        ) : (
          <ol className="divide-y divide-zinc-100 border-t border-zinc-200">
            {events.map((event) => {
              const text = describeAuditEvent(event);

              return (
                <li
                  className="grid gap-x-6 gap-y-1 px-5 py-3.5 text-sm leading-6 md:grid-cols-[11rem_12rem_minmax(0,1fr)]"
                  key={event.id}
                >
                  <time
                    className="tabular-nums text-zinc-500"
                    dateTime={event.createdAt}
                  >
                    {formatDateTimeJakarta(event.createdAt)}
                  </time>
                  <span className="min-w-0 truncate font-medium text-zinc-900">
                    {text.actor}
                  </span>
                  <span className="min-w-0 break-words text-zinc-950">
                    {text.label}
                    {text.details.length > 0 ? (
                      <span className="block text-zinc-500">
                        {text.details.join(". ")}
                      </span>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </Card>
    </DashboardPage>
  );
}

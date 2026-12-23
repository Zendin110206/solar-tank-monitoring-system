import { ChevronRight, CircleCheck } from "lucide-react";
import { PageLink } from "@/components/ui/page-link";

import type { DashboardMonitoringSite } from "@/features/monitoring/domain/dashboard-view-model";

const VISIBLE_ROWS = 5;

const TONE_CLASS = {
  critical: "bg-red-600",
  offline: "bg-zinc-500",
  online: "bg-emerald-500",
  warning: "bg-amber-500",
} as const;

function AttentionRow({ site }: { site: DashboardMonitoringSite }) {
  return (
    <li>
      <PageLink
        className="group flex items-start gap-3 rounded-lg px-2 py-2.5 transition hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy-deep/40"
        href={`/dashboard/tanks/${site.tankId}`}
      >
        <span
          aria-hidden="true"
          className={`mt-1.5 size-2 shrink-0 rounded-full ${TONE_CLASS[site.status]}`}
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-zinc-950">
            {site.name}
          </span>
          <span className="block text-sm leading-5 text-zinc-600">
            {site.note}
          </span>
        </span>
        <ChevronRight
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-zinc-400 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
        />
      </PageLink>
    </li>
  );
}

// Tangki yang perlu dilihat, yang paling mendesak di atas.
export function AttentionList({ sites }: { sites: DashboardMonitoringSite[] }) {
  if (sites.length === 0) {
    return (
      <p className="mt-4 flex items-center gap-2.5 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
        <CircleCheck aria-hidden="true" className="size-5 shrink-0" />
        Semua tangki aman dan semua alat mengirim.
      </p>
    );
  }

  const visible = sites.slice(0, VISIBLE_ROWS);
  const hidden = sites.slice(VISIBLE_ROWS);

  return (
    <div className="-mx-2 mt-3">
      <ol className="grid gap-0.5">
        {visible.map((site) => (
          <AttentionRow key={site.id} site={site} />
        ))}
      </ol>
      {hidden.length > 0 ? (
        <details className="group/more">
          <summary className="cursor-pointer list-none rounded-lg px-2 py-2 text-sm font-semibold text-brand-crimson transition hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy-deep/40 group-open/more:hidden [&::-webkit-details-marker]:hidden">
            Tampilkan {hidden.length} lainnya
          </summary>
          <ol className="grid gap-0.5">
            {hidden.map((site) => (
              <AttentionRow key={site.id} site={site} />
            ))}
          </ol>
        </details>
      ) : null}
    </div>
  );
}

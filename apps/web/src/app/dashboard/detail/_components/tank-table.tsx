import { PageLink } from "@/components/ui/page-link";
import type { ReactNode } from "react";

import { STATUS_BADGE_CLASS } from "@/components/ui/status-tone";
import { ConnectionBadge } from "@/features/monitoring/components/connection-badge";
import { UnusualReadingMark } from "@/features/monitoring/components/unusual-reading-mark";
import type { DashboardMonitoringSite } from "@/features/monitoring/domain/dashboard-view-model";
import {
  isLevelKnown,
  isLevelLow,
  type SimpleDashboardSite,
} from "@/features/monitoring/domain/simple-dashboard-model";
import { formatNumber } from "@/lib/format";

export type AnalysisRow = {
  site: SimpleDashboardSite;
  source: DashboardMonitoringSite;
};

function LevelBar({ site }: { site: SimpleDashboardSite }) {
  if (!site.hasReading) {
    return <span className="text-zinc-500">Belum ada bacaan</span>;
  }

  // Di ponsel tanpa ikon, supaya tandanya terlihat utuh di samping nama STO.
  if (site.hasUnusualReading) {
    return (
      <span className="max-sm:[&_svg]:hidden">
        <UnusualReadingMark />
      </span>
    );
  }

  const tone = !isLevelLow(site)
    ? "bg-brand-navy-deep"
    : site.levelStatus === "critical"
      ? "bg-red-600"
      : "bg-amber-500";

  return (
    <div className="flex items-center gap-3">
      <div className="h-2 w-20 shrink-0 overflow-hidden rounded-full bg-zinc-200">
        <span
          className={`block h-full rounded-full ${site.connection === "offline" ? "bg-zinc-400" : tone}`}
          style={{ width: `${Math.min(100, Math.max(0, site.fillPercent))}%` }}
        />
      </div>
      <span className="font-semibold tabular-nums text-zinc-950">
        {formatNumber(site.fillPercent, 0)}%
      </span>
    </div>
  );
}

function HeaderCell({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <th
      className={`whitespace-nowrap px-3 py-2.5 text-left text-xs font-semibold text-zinc-500 ${className}`}
      scope="col"
    >
      {children}
    </th>
  );
}

// Semua tangki dalam satu tabel untuk dibandingkan. Di layar sempit kolom yang
// kurang penting disembunyikan; semuanya tetap ada di halaman tangkinya.
export function TankTable({ rows }: { rows: AnalysisRow[] }) {
  return (
    <div className="-mx-5 mt-4 overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead className="border-y border-zinc-200 bg-zinc-50">
          <tr>
            <HeaderCell className="pl-5">STO</HeaderCell>
            <HeaderCell>Isi</HeaderCell>
            <HeaderCell className="hidden sm:table-cell">Volume</HeaderCell>
            <HeaderCell className="hidden lg:table-cell">
              Cukup untuk
            </HeaderCell>
            <HeaderCell>Alat</HeaderCell>
            <HeaderCell className="hidden md:table-cell">
              Kiriman terakhir
            </HeaderCell>
            <HeaderCell className="hidden xl:table-cell">Sinyal</HeaderCell>
            <HeaderCell className="hidden pr-5 xl:table-cell">
              Konfigurasi
            </HeaderCell>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100">
          {rows.map(({ site, source }) => (
            <tr
              className="transition-colors hover:bg-zinc-50"
              key={site.tankId}
            >
              <td className="max-w-56 py-3 pl-5 pr-3">
                <PageLink
                  className="block truncate font-semibold text-brand-navy-deep underline-offset-4 hover:underline focus-visible:outline-none focus-visible:underline"
                  href={`/dashboard/tanks/${site.tankId}`}
                >
                  {site.name}
                </PageLink>
                <span className="block truncate text-xs text-zinc-500">
                  {site.code} · {site.areaLabel}
                </span>
              </td>
              <td className="px-3 py-3">
                <LevelBar site={site} />
              </td>
              <td className="hidden whitespace-nowrap px-3 py-3 tabular-nums text-zinc-700 sm:table-cell">
                {isLevelKnown(site)
                  ? `${formatNumber(site.volumeLiter, 0)} dari ${formatNumber(site.capacityLiter, 0)} L`
                  : "-"}
              </td>
              <td className="hidden whitespace-nowrap px-3 py-3 tabular-nums text-zinc-700 lg:table-cell">
                {isLevelKnown(site) && site.runtimeHour > 0
                  ? `${formatNumber(site.runtimeHour, 0)} jam`
                  : "-"}
              </td>
              <td className="px-3 py-3">
                <ConnectionBadge connection={site.connection} />
              </td>
              <td className="hidden whitespace-nowrap px-3 py-3 text-zinc-700 md:table-cell">
                {site.updateLabel}
              </td>
              <td className="hidden whitespace-nowrap px-3 py-3 tabular-nums text-zinc-700 xl:table-cell">
                {source.signal}
              </td>
              <td className="hidden px-3 py-3 pr-5 xl:table-cell">
                {source.configNeedsReview ? (
                  <span
                    className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${STATUS_BADGE_CLASS.warning}`}
                  >
                    Perlu dicek
                  </span>
                ) : (
                  <span className="text-zinc-500">Sesuai</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

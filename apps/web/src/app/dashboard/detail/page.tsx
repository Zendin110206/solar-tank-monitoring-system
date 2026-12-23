import type { Metadata } from "next";
import { connection } from "next/server";

import {
  DashboardPage,
  PageHeader,
} from "@/components/dashboard/dashboard-page";
import { Card, CardTitle } from "@/components/ui/card";
import { EmptyMonitoringState } from "@/features/monitoring/components/empty-monitoring-state";
import { LiveRefreshControl } from "@/features/monitoring/components/live-refresh-control";
import { WATCHING_REFRESH_INTERVAL_MS } from "@/features/monitoring/components/refresh-interval";
import { SimpleTankVolumeChart } from "@/features/monitoring/components/simple-tank-volume-chart";
import { buildDashboardOverview } from "@/features/monitoring/domain/dashboard-view-model";
import {
  createSimpleDashboardSites,
  isLevelKnown,
  sortSimpleDashboardSites,
} from "@/features/monitoring/domain/simple-dashboard-model";
import { buildTankChartTrends } from "@/features/monitoring/domain/simple-tank-detail-model";
import { UNUSUAL_READING_TEXT } from "@/features/monitoring/domain/unusual-reading";
import { formatNumber } from "@/lib/format";
import { requirePageAdmin } from "@web/backend/guards";
import { getMonitoringReferenceDataWithSource } from "@web/backend/registry";
import {
  getTankChartHistory,
  listLatestMonitoringReadingsByTankWithSource,
} from "@web/backend/storage";
import { AttentionList } from "./_components/attention-list";
import { TankPicker } from "./_components/tank-picker";
import { type AnalysisRow, TankTable } from "./_components/tank-table";

export const metadata: Metadata = {
  title: "Analisis Teknis | FTM",
  description:
    "Membandingkan isi, cadangan waktu, dan kesehatan alat semua tangki, dengan grafik riwayat per tangki.",
};

export const runtime = "nodejs";

function SummaryItem({
  label,
  note,
  value,
}: {
  label: string;
  note: string;
  value: string;
}) {
  return (
    <div className="min-w-0 bg-white px-5 py-4">
      <dt className="text-sm text-zinc-600">{label}</dt>
      <dd className="mt-1 text-2xl font-semibold tabular-nums text-brand-navy-deep">
        {value}
      </dd>
      <dd className="mt-0.5 truncate text-sm text-zinc-500" title={note}>
        {note}
      </dd>
    </div>
  );
}

export default async function TechnicalAnalysisPage({
  searchParams,
}: {
  searchParams: Promise<{ tangki?: string | string[] }>;
}) {
  await connection();
  await requirePageAdmin();

  const now = new Date();
  const [{ tangki }, readingsResult, referenceResult] = await Promise.all([
    searchParams,
    listLatestMonitoringReadingsByTankWithSource(),
    getMonitoringReferenceDataWithSource(),
  ]);
  const { devices, sites, tanks } = referenceResult.reference;
  const overview = buildDashboardOverview({
    devices,
    now,
    readings: readingsResult.readings,
    sites,
    tanks,
  });

  if (overview.rows.length === 0) {
    return (
      <DashboardPage>
        <EmptyMonitoringState />
      </DashboardPage>
    );
  }

  const sourceByTankId = new Map(overview.rows.map((row) => [row.tankId, row]));
  const rows: AnalysisRow[] = sortSimpleDashboardSites(
    createSimpleDashboardSites(
      overview.rows,
      new Map(tanks.map((tank) => [tank.id, tank.capacityLiter])),
      new Map(tanks.map((tank) => [tank.id, tank.shape])),
      now,
    ),
  ).flatMap((site) => {
    const source = sourceByTankId.get(site.tankId);
    return source ? [{ site, source }] : [];
  });
  const chartTank =
    rows.find(({ site }) => site.tankId === tangki)?.site ??
    rows.find(({ site }) => site.hasReading)?.site ??
    rows[0]!.site;
  const chartTrends = buildTankChartTrends(
    await getTankChartHistory(chartTank.tankId),
    now,
  );
  const shortest = rows
    .filter(({ site }) => isLevelKnown(site) && site.runtimeHour > 0)
    .sort((first, second) => first.site.runtimeHour - second.site.runtimeHour)
    .at(0)?.site;
  const configCount = rows.filter(
    ({ source }) => source.configNeedsReview,
  ).length;
  const { delayedDevices, offlineDevices, onlineDevices } = overview.summary;

  return (
    <DashboardPage>
      <PageHeader
        actions={
          <LiveRefreshControl
            className="flex"
            intervalMs={WATCHING_REFRESH_INTERVAL_MS}
            lastSyncedLabel={overview.summary.syncLabel}
          />
        }
        description="Bandingkan isi, cadangan waktu, dan kesehatan alat semua tangki."
        title="Analisis Teknis"
      />

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-zinc-200 bg-zinc-200 shadow-sm xl:grid-cols-4">
        <SummaryItem
          label="Perlu ditindak"
          note={`dari ${rows.length} tangki`}
          value={String(overview.priorityRows.length)}
        />
        <SummaryItem
          label="Cadangan paling pendek"
          note={shortest?.name ?? "Belum ada bacaan"}
          value={
            shortest ? `${formatNumber(shortest.runtimeHour, 0)} jam` : "-"
          }
        />
        <SummaryItem
          label="Alat yang mengirim"
          note={`${delayedDevices} terlambat, ${offlineDevices} offline`}
          value={`${onlineDevices} dari ${rows.length}`}
        />
        <SummaryItem
          label="Konfigurasi perlu dicek"
          note="beda dengan data FTM"
          value={String(configCount)}
        />
      </dl>

      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Card className="min-w-0">
          <CardTitle
            action={
              <TankPicker
                options={rows
                  .map(({ site }) => ({
                    label: site.name,
                    value: site.tankId,
                  }))
                  .sort((first, second) =>
                    first.label.localeCompare(second.label, "id-ID"),
                  )}
                value={chartTank.tankId}
              />
            }
            description={
              chartTank.hasUnusualReading
                ? UNUSUAL_READING_TEXT.history
                : undefined
            }
          >
            Isi tangki {chartTank.name}
          </CardTitle>
          <div className="mt-4">
            <SimpleTankVolumeChart
              capacityLiter={chartTank.capacityLiter}
              key={chartTank.tankId}
              tankId={chartTank.tankId}
              trends={chartTrends}
            />
          </div>
        </Card>

        <Card className="min-w-0 self-start">
          <CardTitle>Perlu ditindak</CardTitle>
          <AttentionList sites={overview.priorityRows} />
        </Card>
      </div>

      <Card className="min-w-0 overflow-hidden">
        <CardTitle description="Pilih nama STO untuk membuka data teknisnya.">
          Semua tangki
        </CardTitle>
        <TankTable rows={rows} />
      </Card>
    </DashboardPage>
  );
}

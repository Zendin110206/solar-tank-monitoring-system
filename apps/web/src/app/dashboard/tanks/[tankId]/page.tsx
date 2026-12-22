import { CircleCheck, ExternalLink, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";

import {
  DashboardPage,
  PageHeader,
} from "@/components/dashboard/dashboard-page";
import { SECONDARY_BUTTON_CLASS } from "@/components/ui/button-class";
import { Card, CardTitle } from "@/components/ui/card";
import { InfoList } from "@/components/ui/info-list";
import { checkSensorReference } from "@/features/devices/domain/sensor-reference";
import { ConnectionBadge } from "@/features/monitoring/components/connection-badge";
import { LiveRefreshControl } from "@/features/monitoring/components/live-refresh-control";
import { getMonitoringRefreshIntervalMs } from "@/features/monitoring/components/refresh-interval";
import { SimpleTankVolumeChart } from "@/features/monitoring/components/simple-tank-volume-chart";
import { getConnection } from "@/features/monitoring/domain/simple-dashboard-model";
import { buildTankChartTrends } from "@/features/monitoring/domain/simple-tank-detail-model";
import { buildTankDetail } from "@/features/monitoring/domain/tank-detail-view-model";
import type {
  ReadingValueSource,
  TankConfigReview,
} from "@/features/monitoring/types/monitoring";
import { formatNumber } from "@/lib/format";
import { requirePageAdmin } from "@web/backend/guards";
import { getMonitoringReferenceData } from "@web/backend/registry";
import {
  getTankChartHistory,
  listLatestMonitoringReadingsByTankWithSource,
} from "@web/backend/storage";
import { ConfigTable } from "./_components/config-table";
import { RecentReadings } from "./_components/recent-readings";

export const metadata: Metadata = {
  title: "Data Teknis Tangki | FTM",
  description:
    "Konfigurasi, bacaan mentah, dan keadaan alat satu tangki untuk admin.",
};

export const runtime = "nodejs";

const SOURCE_LABEL: Record<ReadingValueSource, string> = {
  backend: "dihitung server",
  device: "dari alat",
  server: "dari server",
  unknown: "belum diketahui",
};

function formatInterval(seconds: number): string {
  return seconds < 60
    ? `${formatNumber(seconds, 0)} detik`
    : `${formatNumber(seconds / 60, 1)} menit`;
}

function withUnit(value: number | null, unit: string): string {
  return value === null ? "-" : `${formatNumber(value, 2)} ${unit}`;
}

function Notice({
  children,
  title,
  tone,
}: {
  children?: ReactNode;
  title: string;
  tone: "ok" | "warning";
}) {
  const Icon = tone === "ok" ? CircleCheck : TriangleAlert;

  return (
    <div
      className={`flex items-start gap-3 rounded-lg px-4 py-3 text-sm leading-6 ${
        tone === "ok"
          ? "bg-emerald-50 text-emerald-900"
          : "bg-amber-50 text-amber-900"
      }`}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        {children}
      </div>
    </div>
  );
}

// Hasil membandingkan ukuran, lalu acuan sensor yang membuat isi tangki tampil
// lebih banyak dari sebenarnya bila angkanya terlalu besar.
function ConfigNotices({ review }: { review: TankConfigReview }) {
  const config = review.appliedTankConfig;
  const sensorReference = config.shape
    ? checkSensorReference({ ...config, tankShape: config.shape })
    : null;

  return (
    <>
      <Notice
        title={
          review.payloadTankConfig
            ? review.summaryLabel
            : "Alat tidak mengirim ukuran tangki, jadi data FTM yang dipakai."
        }
        tone={
          review.needsReview || review.status === "invalid_config"
            ? "warning"
            : "ok"
        }
      >
        {review.issues.map((issue) => (
          <p key={`${issue.field}-${issue.message}`}>{issue.message}</p>
        ))}
      </Notice>
      {sensorReference && sensorReference.status !== "ok" ? (
        <Notice title="Periksa jarak sensor ke garis penuh" tone="warning">
          <p>{sensorReference.message}</p>
        </Notice>
      ) : null}
    </>
  );
}

export default async function TechnicalTankPage({
  params,
}: {
  params: Promise<{ tankId: string }>;
}) {
  const { tankId } = await params;

  await connection();
  await requirePageAdmin();

  const now = new Date();
  const [latestReadingsResult, chartHistory, referenceData] = await Promise.all(
    [
      listLatestMonitoringReadingsByTankWithSource(),
      getTankChartHistory(tankId),
      getMonitoringReferenceData(),
    ],
  );
  const tank = buildTankDetail(tankId, {
    now,
    sites: referenceData.sites,
    tanks: referenceData.tanks,
    devices: referenceData.devices,
    readings: latestReadingsResult.readings,
  });

  if (!tank) {
    notFound();
  }

  const trends = buildTankChartTrends(chartHistory, now);
  const { latitude, longitude } = tank.coordinate;
  const sources = tank.dataSources;
  const steps = [
    {
      label: "Ruang kosong di atas solar",
      source: "dari alat",
      value: withUnit(tank.sensorDistanceCm, "cm"),
    },
    {
      label: "Tinggi solar",
      source: SOURCE_LABEL[sources.fuelHeightSource],
      value: withUnit(tank.fuelHeightCm, "cm"),
    },
    {
      label: "Volume",
      source: SOURCE_LABEL[sources.volumeSource],
      value: withUnit(tank.volumeLiter, "liter"),
    },
    {
      label: "Isi",
      source: SOURCE_LABEL[sources.fillPercentSource],
      value: `${formatNumber(tank.fillPercent, 2)}%`,
    },
    {
      label: "Cukup untuk",
      source: SOURCE_LABEL[sources.runtimeSource],
      value: withUnit(tank.runtimeHour, "jam"),
    },
  ];

  return (
    <DashboardPage>
      <PageHeader
        actions={
          <>
            <ConnectionBadge
              connection={getConnection(tank.statuses.deviceStatus)}
            />
            <LiveRefreshControl
              className="flex"
              intervalMs={getMonitoringRefreshIntervalMs()}
              lastSyncedLabel={`Kiriman ${tank.lastUpdateLabel}`}
            />
            <Link
              className={SECONDARY_BUTTON_CLASS}
              href={`/dashboard/ringkas/tanks/${tank.id}`}
            >
              Ringkasan tangki
            </Link>
          </>
        }
        back={{ href: "/dashboard/detail", label: "Analisis Teknis" }}
        description={`Data teknis untuk admin · ${tank.siteCode} · ${tank.tankName}`}
        title={tank.siteName}
      />

      <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="grid min-w-0 gap-5">
          <Card className="min-w-0 overflow-hidden">
            <CardTitle>Ukuran tangki dan batasnya</CardTitle>
            <div className="mt-4 grid gap-4">
              <ConfigNotices review={tank.configReview} />
              <ConfigTable review={tank.configReview} />
            </div>
          </Card>
          <Card className="min-w-0">
            <CardTitle>Riwayat isi tangki</CardTitle>
            <div className="mt-4">
              <SimpleTankVolumeChart
                capacityLiter={tank.capacityLiter}
                tankId={tank.id}
                trends={trends}
              />
            </div>
          </Card>
        </div>
        <div className="grid min-w-0 gap-5">
          <Card className="min-w-0">
            <CardTitle>Alat</CardTitle>
            <div className="mt-4">
              <InfoList
                items={[
                  { label: "Kode", value: tank.deviceCode },
                  { label: "Nama", value: tank.deviceLabel },
                  {
                    label: "Jeda kirim",
                    value: formatInterval(tank.expectedIntervalSec),
                  },
                  { label: "Diukur", value: tank.measuredAtLabel },
                  { label: "Diterima", value: tank.receivedAtLabel },
                  {
                    label: "Sinyal Wi-Fi",
                    value: withUnit(tank.rssiDbm, "dBm"),
                  },
                  { label: "Tegangan", value: withUnit(tank.batteryVolt, "V") },
                  {
                    label: "Lokasi",
                    value:
                      latitude === null || longitude === null ? (
                        "Koordinat belum diisi"
                      ) : (
                        <a
                          className="inline-flex items-center gap-1 font-semibold text-brand-navy-deep underline-offset-4 hover:underline"
                          href={`https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=16/${latitude}/${longitude}`}
                          rel="noreferrer"
                          target="_blank"
                        >
                          {tank.coordinate.label}
                          <ExternalLink
                            aria-hidden="true"
                            className="size-3.5"
                          />
                        </a>
                      ),
                  },
                ]}
              />
            </div>
          </Card>
          <Card className="min-w-0">
            <CardTitle description="Urutan hitungan dari bacaan terakhir.">
              Dari sensor ke angka
            </CardTitle>
            {tank.hasReading ? (
              <ol className="mt-4 divide-y divide-zinc-100 text-sm">
                {steps.map((step) => (
                  <li
                    className="flex items-baseline justify-between gap-4 py-2.5"
                    key={step.label}
                  >
                    <span className="min-w-0 text-zinc-600">
                      {step.label}
                      <span className="block text-xs text-zinc-400">
                        {step.source}
                      </span>
                    </span>
                    <span className="shrink-0 font-medium tabular-nums text-zinc-900">
                      {step.value}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-4 text-sm leading-6 text-zinc-500">
                Belum ada bacaan dari alat ini.
              </p>
            )}
            {sources.warnings.length > 0 ? (
              <ul className="mt-3 grid gap-2 rounded-lg bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
                {sources.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            ) : null}
          </Card>
        </div>
      </div>

      <Card className="min-w-0 overflow-hidden">
        <CardTitle description="Rata-rata per 5 menit, yang terbaru di atas. Data lengkapnya ada di berkas CSV.">
          Bacaan satu jam terakhir
        </CardTitle>
        <div className="mt-4">
          <RecentReadings
            capacityLiter={tank.capacityLiter}
            trend={trends.day}
          />
        </div>
      </Card>
    </DashboardPage>
  );
}

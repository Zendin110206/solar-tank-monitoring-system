import {
  ChevronRight,
  CircleCheck,
  ExternalLink,
  TriangleAlert,
} from "lucide-react";
import type { Metadata } from "next";
import { PageLink } from "@/components/ui/page-link";
import { notFound } from "next/navigation";
import { connection } from "next/server";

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
import {
  UNUSUAL_READING_TEXT,
  type UnusualReading,
} from "@/features/monitoring/domain/unusual-reading";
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

type ConfigNotice = {
  messages: string[];
  title: string;
  tone: "ok" | "warning";
};

function Notice({ messages, title, tone }: ConfigNotice) {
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
        {messages.map((message) => (
          <p key={message}>{message}</p>
        ))}
      </div>
    </div>
  );
}

// Hasil membandingkan ukuran, lalu acuan sensor yang membuat isi tangki tampil
// lebih banyak dari sebenarnya bila angkanya terlalu besar.
function getConfigNotices(review: TankConfigReview): ConfigNotice[] {
  const config = review.appliedTankConfig;
  const sensorReference = config.shape
    ? checkSensorReference({ ...config, tankShape: config.shape })
    : null;
  const notices: ConfigNotice[] = [
    {
      messages: review.issues.map((issue) => issue.message),
      title: review.payloadTankConfig
        ? review.summaryLabel
        : "Alat tidak mengirim ukuran tangki, jadi data FTM yang dipakai.",
      tone:
        review.needsReview || review.status === "invalid_config"
          ? "warning"
          : "ok",
    },
  ];

  if (sensorReference && sensorReference.status !== "ok") {
    notices.push({
      messages: [sensorReference.message],
      title: "Periksa jarak sensor ke garis penuh",
      tone: "warning",
    });
  }

  return notices;
}

function getUnusualReadingNotice({
  fullLineDistanceCm,
  measuredDistanceCm,
}: UnusualReading): ConfigNotice {
  return {
    messages: [
      measuredDistanceCm === null
        ? "Jarak dari sensor tercatat 0 cm. Alatnya tidak mengirim ukuran asli sensor, jadi tidak ada bukti tangkinya penuh."
        : `Sensor mengukur ${withUnit(measuredDistanceCm, "cm")}, padahal garis penuh berjarak ${withUnit(fullLineDistanceCm, "cm")} dari sensor.`,
      `${UNUSUAL_READING_TEXT.level}. Periksa sensor di lokasi, juga jaraknya ke garis penuh.`,
    ],
    title: UNUSUAL_READING_TEXT.label,
    tone: "warning",
  };
}

type CalculationStep = { label: string; source: string; value: string };

// Urutan hitungan dari kiri ke kanan; di layar kecil dari atas ke bawah.
function CalculationSteps({ steps }: { steps: CalculationStep[] }) {
  return (
    <ol className="mt-4 grid text-sm lg:grid-cols-5">
      {steps.map((step, index) => (
        <li
          className="relative flex items-baseline justify-between gap-4 border-zinc-200 py-3 max-lg:border-t max-lg:first:border-t-0 lg:block lg:border-l lg:px-6 lg:py-1 lg:first:border-l-0 lg:first:pl-0"
          key={step.label}
        >
          {index > 0 ? (
            <span className="absolute -left-3 top-1/2 hidden size-6 -translate-y-1/2 place-items-center rounded-full border border-zinc-200 bg-white text-zinc-500 lg:grid">
              <ChevronRight aria-hidden="true" className="size-3.5" />
            </span>
          ) : null}
          <span className="min-w-0 text-zinc-600">
            {step.label}
            <span className="block text-xs text-zinc-500 lg:hidden">
              {step.source}
            </span>
          </span>
          <span className="block shrink-0 font-semibold tabular-nums text-brand-navy-deep lg:mt-1 lg:text-xl">
            {step.value}
          </span>
          <span className="mt-1 hidden text-xs text-zinc-500 lg:block">
            {step.source}
          </span>
        </li>
      ))}
    </ol>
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
  const notices = getConfigNotices(tank.configReview);
  const warnings = [
    ...(tank.unusualReading
      ? [getUnusualReadingNotice(tank.unusualReading)]
      : []),
    ...notices.filter((notice) => notice.tone === "warning"),
  ];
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
  // Semua angka sesudah jarak sensor dihitung dari jarak itu.
  const shownSteps = tank.unusualReading
    ? steps.map((step, index) =>
        index === 0
          ? step
          : { ...step, source: SOURCE_LABEL.unknown, value: "-" },
      )
    : steps;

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
            <PageLink
              className={SECONDARY_BUTTON_CLASS}
              href={`/dashboard/ringkas/tanks/${tank.id}`}
            >
              Ringkasan tangki
            </PageLink>
          </>
        }
        back={{ href: "/dashboard/detail", label: "Analisis Teknis" }}
        description={`Data teknis untuk admin · ${tank.siteCode} · ${tank.tankName}`}
        title={tank.siteName}
      />

      {warnings.length > 0 ? (
        <div className="grid gap-3">
          {warnings.map((notice) => (
            <Notice key={notice.title} {...notice} />
          ))}
        </div>
      ) : null}

      <Card className="min-w-0">
        <CardTitle description="Urutan hitungan dari bacaan terakhir.">
          Dari sensor ke angka
        </CardTitle>
        {tank.hasReading ? (
          <CalculationSteps steps={shownSteps} />
        ) : (
          <p className="mt-4 text-sm leading-6 text-zinc-500">
            Belum ada bacaan dari alat ini.
          </p>
        )}
        {sources.warnings.length > 0 ? (
          <ul className="mt-4 grid gap-2 rounded-lg bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
            {sources.warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        ) : null}
      </Card>

      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Card className="min-w-0">
          <CardTitle
            description={
              tank.unusualReading ? UNUSUAL_READING_TEXT.history : undefined
            }
          >
            Riwayat isi tangki
          </CardTitle>
          <div className="mt-4">
            <SimpleTankVolumeChart
              capacityLiter={tank.capacityLiter}
              tankId={tank.id}
              trends={trends}
            />
          </div>
        </Card>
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
                        <ExternalLink aria-hidden="true" className="size-3.5" />
                      </a>
                    ),
                },
              ]}
            />
          </div>
        </Card>
      </div>

      <Card className="min-w-0 overflow-hidden">
        <CardTitle>Ukuran tangki dan batasnya</CardTitle>
        <div className="mt-4 grid gap-4">
          {notices
            .filter((notice) => notice.tone === "ok")
            .map((notice) => (
              <Notice key={notice.title} {...notice} />
            ))}
          <ConfigTable review={tank.configReview} />
        </div>
      </Card>

      <Card className="min-w-0 overflow-hidden">
        <CardTitle
          description={`Rata-rata per 5 menit, yang terbaru di atas. Data lengkapnya ada di berkas CSV.${
            tank.unusualReading ? ` ${UNUSUAL_READING_TEXT.history}` : ""
          }`}
        >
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

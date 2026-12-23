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
import { ConnectionBadge } from "@/features/monitoring/components/connection-badge";
import { LiveRefreshControl } from "@/features/monitoring/components/live-refresh-control";
import { WATCHING_REFRESH_INTERVAL_MS } from "@/features/monitoring/components/refresh-interval";
import { RuntimeScale } from "@/features/monitoring/components/runtime-scale";
import { SimpleTankVolumeChart } from "@/features/monitoring/components/simple-tank-volume-chart";
import { TankLevelGlyph } from "@/features/monitoring/components/tank-level-glyph";
import {
  TankHorizontalCylinderScene,
  TankRectangularScene,
} from "@/features/monitoring/components/tank-scene";
import { UnusualReadingMark } from "@/features/monitoring/components/unusual-reading-mark";
import {
  getConnection,
  isLevelKnown,
} from "@/features/monitoring/domain/simple-dashboard-model";
import {
  buildSimpleTankDetail,
  type SimpleTankDetail,
} from "@/features/monitoring/domain/simple-tank-detail-model";
import { getLevelStatus } from "@/features/monitoring/domain/status";
import { buildTankDetail } from "@/features/monitoring/domain/tank-detail-view-model";
import { UNUSUAL_READING_TEXT } from "@/features/monitoring/domain/unusual-reading";
import { formatNumber } from "@/lib/format";
import { clampPercent } from "@/lib/math";
import { requirePageUser } from "@web/backend/guards";
import { getMonitoringReferenceData } from "@web/backend/registry";
import {
  getTankChartHistory,
  listLatestMonitoringReadingsByTankWithSource,
} from "@web/backend/storage";

export const metadata: Metadata = {
  title: "Detail Tangki | FTM",
  description:
    "Isi tangki sekarang, cadangan waktu genset, dan riwayat isi satu STO.",
};

export const runtime = "nodejs";

const LEVEL_TEXT = {
  critical: {
    className: "text-red-700",
    note: "Isi kritis, segera isi ulang.",
  },
  low: {
    className: "text-amber-700",
    note: "Isi rendah, rencanakan isi ulang.",
  },
  safe: { className: "text-brand-navy-deep", note: "Isi cukup." },
  warning: { className: "text-brand-navy-deep", note: "Isi mulai berkurang." },
} as const;

function formatCm(value: number | null) {
  return value === null ? "-" : `${formatNumber(value, 1)} cm`;
}

function TankScene({ tank }: { tank: SimpleTankDetail }) {
  // Tangki 3D yang kosong atau penuh sama-sama akan terbaca sebagai isi yang
  // pasti, jadi yang digambar garis tepinya saja.
  if (tank.hasUnusualReading) {
    return (
      <div className="grid min-h-64 place-items-center rounded-lg bg-zinc-50">
        <TankLevelGlyph
          className="h-36 w-52"
          fillPercent={0}
          hasReading={false}
          isStale={false}
          levelStatus="safe"
          shape={tank.shape}
        />
      </div>
    );
  }

  const shared = {
    fillPercent: tank.hasReading ? clampPercent(tank.fillPercent) : 0,
    fuelHeightCm: tank.fuelHeightCm,
    lengthCm: tank.lengthCm,
    sensorDistanceCm: tank.sensorDistanceCm,
    showMeasurementBadges: false,
  };

  return (
    <div className="relative min-h-64 overflow-hidden rounded-lg bg-zinc-50">
      {tank.shape === "rectangular" ? (
        <TankRectangularScene
          {...shared}
          heightCm={tank.heightCm}
          widthCm={tank.widthCm}
        />
      ) : (
        <TankHorizontalCylinderScene {...shared} diameterCm={tank.diameterCm} />
      )}
    </div>
  );
}

function CurrentLevel({
  isOffline,
  tank,
}: {
  isOffline: boolean;
  tank: SimpleTankDetail;
}) {
  if (!tank.hasReading) {
    return (
      <div className="self-center">
        <p className="text-2xl font-semibold text-zinc-600">Belum ada bacaan</p>
        <p className="mt-2 max-w-sm text-sm leading-6 text-zinc-500">
          Alat di lokasi ini belum pernah mengirim data. Angkanya muncul di sini
          begitu kiriman pertama masuk.
        </p>
      </div>
    );
  }

  if (tank.hasUnusualReading) {
    return (
      <div className="self-center">
        <UnusualReadingMark />
        <p className="mt-4 text-2xl font-semibold text-zinc-900">
          {UNUSUAL_READING_TEXT.level}
        </p>
        <p className="mt-2 max-w-sm text-sm leading-6 text-zinc-600">
          Jarak dari sensor tercatat 0 cm, seolah-olah tangkinya penuh.{" "}
          {UNUSUAL_READING_TEXT.advice}
        </p>
      </div>
    );
  }

  const level = LEVEL_TEXT[getLevelStatus(tank.fillPercent)];

  return (
    <div className="flex min-w-0 flex-col justify-between gap-6">
      <div>
        <p
          className={`text-6xl font-semibold leading-none tracking-[-0.03em] tabular-nums ${
            isOffline ? "text-zinc-400" : level.className
          }`}
        >
          {formatNumber(tank.fillPercent, 0)}
          <span className="ml-1 text-3xl">%</span>
        </p>
        <p className="mt-4 text-lg font-semibold tabular-nums text-zinc-900">
          {formatNumber(tank.volumeLiter, 0)}{" "}
          <span className="font-normal text-zinc-500">
            dari {formatNumber(tank.capacityLiter, 0)} liter
          </span>
        </p>
        <p
          className={`mt-1 text-sm ${isOffline ? "text-zinc-500" : level.className}`}
        >
          {isOffline
            ? `Angka terakhir sebelum alat berhenti mengirim, ${tank.lastUpdateLabel}.`
            : level.note}
        </p>
      </div>
      <InfoList
        items={[
          { label: "Tinggi solar", value: formatCm(tank.fuelHeightCm) },
          {
            label: "Ruang isi ulang",
            value: `${formatNumber(Math.max(0, tank.capacityLiter - tank.volumeLiter), 0)} liter`,
          },
        ]}
      />
    </div>
  );
}

export default async function SimpleTankDetailPage({
  params,
}: {
  params: Promise<{ tankId: string }>;
}) {
  const { tankId } = await params;

  await connection();
  const user = await requirePageUser();

  const now = new Date();
  const [latestReadingsResult, chartHistory, referenceData] = await Promise.all(
    [
      listLatestMonitoringReadingsByTankWithSource(),
      getTankChartHistory(tankId),
      getMonitoringReferenceData(),
    ],
  );
  const tankView = buildTankDetail(tankId, {
    now,
    sites: referenceData.sites,
    tanks: referenceData.tanks,
    devices: referenceData.devices,
    readings: latestReadingsResult.readings,
  });

  if (!tankView) {
    notFound();
  }

  const tank = buildSimpleTankDetail(tankView, chartHistory, now);
  const connectionStatus = getConnection(tank.deviceStatus);
  const sizeItems =
    tank.shape === "rectangular"
      ? [
          { label: "Panjang", value: formatCm(tank.lengthCm) },
          { label: "Lebar", value: formatCm(tank.widthCm) },
          { label: "Tinggi", value: formatCm(tank.heightCm) },
        ]
      : [
          { label: "Panjang", value: formatCm(tank.lengthCm) },
          { label: "Diameter", value: formatCm(tank.diameterCm) },
        ];

  return (
    <DashboardPage>
      <PageHeader
        actions={
          <>
            <ConnectionBadge connection={connectionStatus} />
            <LiveRefreshControl
              className="flex"
              intervalMs={WATCHING_REFRESH_INTERVAL_MS}
              lastSyncedLabel={`Kiriman ${tank.lastUpdateLabel}`}
            />
            {user.role === "admin" ? (
              <PageLink
                className={SECONDARY_BUTTON_CLASS}
                href={`/dashboard/tanks/${tank.id}`}
              >
                Data teknis
              </PageLink>
            ) : null}
          </>
        }
        back={{ href: "/dashboard", label: "Semua tangki" }}
        description={[
          tank.siteCode,
          tank.areaLabel,
          tank.regionalLabel,
          tank.wilayahLabel,
        ]
          .filter(Boolean)
          .join(" · ")}
        title={tank.siteName}
      />

      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Card className="grid min-w-0 gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <CurrentLevel
            isOffline={connectionStatus === "offline"}
            tank={tank}
          />
          <TankScene tank={tank} />
        </Card>

        <Card className="min-w-0">
          <CardTitle>Cukup untuk genset</CardTitle>
          <div className="mt-4">
            <RuntimeScale
              consumptionLiterPerHour={tank.consumptionLiterPerHour}
              runtimeHour={isLevelKnown(tank) ? tank.runtimeHour : null}
              unknownNote={
                tank.hasUnusualReading
                  ? "Belum bisa dihitung, karena isinya belum diketahui."
                  : undefined
              }
            />
          </div>
        </Card>
      </div>

      <Card className="min-w-0">
        <CardTitle
          description={
            tank.hasUnusualReading ? UNUSUAL_READING_TEXT.history : undefined
          }
        >
          Riwayat isi tangki
        </CardTitle>
        <div className="mt-4">
          <SimpleTankVolumeChart
            capacityLiter={tank.capacityLiter}
            tankId={tank.id}
            trends={tank.chartTrends}
          />
        </div>
      </Card>

      <div className="grid min-w-0 gap-5 md:grid-cols-2">
        <Card className="min-w-0">
          <CardTitle>Ukuran tangki</CardTitle>
          <div className="mt-4">
            <InfoList
              items={[
                { label: "Bentuk", value: tank.shapeLabel },
                ...sizeItems,
                {
                  label: "Kapasitas",
                  value: `${formatNumber(tank.capacityLiter, 0)} liter`,
                },
              ]}
            />
          </div>
        </Card>
        <Card className="min-w-0">
          <CardTitle>Alat di lokasi</CardTitle>
          <div className="mt-4">
            <InfoList
              items={[
                { label: "Kode alat", value: tank.deviceCode },
                { label: "Nama alat", value: tank.deviceLabel },
                { label: "Tangki", value: tank.tankName },
                { label: "Kiriman terakhir", value: tank.receivedAtLabel },
              ]}
            />
          </div>
        </Card>
      </div>
    </DashboardPage>
  );
}

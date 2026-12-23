"use client";

import { ChevronRight, Clock3, RotateCcw, Trash2 } from "lucide-react";
import Image from "next/image";
import { PageLink } from "@/components/ui/page-link";

import { ActionMenu } from "@/components/ui/action-menu";
import { formatNumber } from "@/lib/format";
import {
  isLevelKnown,
  isLevelLow,
  type SimpleDashboardSite,
} from "../domain/simple-dashboard-model";
import { UNUSUAL_READING_TEXT } from "../domain/unusual-reading";
import { ConnectionBadge } from "./connection-badge";
import type { MaintenanceRequest } from "./simple-dashboard-maintenance";
import { TankLevelGlyph } from "./tank-level-glyph";
import { UnusualReadingMark } from "./unusual-reading-mark";

function getPercentClass(site: SimpleDashboardSite): string {
  if (site.connection === "offline") {
    return "text-zinc-400";
  }

  if (isLevelLow(site)) {
    return site.levelStatus === "critical" ? "text-red-700" : "text-amber-700";
  }

  return "text-brand-navy-deep";
}

// Kalimat kecil di bawah angka: apa arti isi tangki ini sekarang.
function getLevelNote(site: SimpleDashboardSite): string {
  if (site.connection === "offline") {
    return "Angka terakhir sebelum offline";
  }

  if (site.levelStatus === "critical") {
    return "Isi kritis, segera isi ulang";
  }

  if (site.levelStatus === "low") {
    return "Isi rendah, rencanakan isi ulang";
  }

  return site.runtimeHour > 0
    ? `Cukup sekitar ${formatNumber(site.runtimeHour, 0)} jam genset menyala`
    : "Isi cukup";
}

function TankReading({ site }: { site: SimpleDashboardSite }) {
  if (!site.hasReading) {
    return (
      <div className="min-w-0">
        <p className="text-lg font-semibold text-zinc-500">Belum ada bacaan</p>
        <p className="mt-1 text-sm leading-5 text-zinc-500">
          Alat di lokasi ini belum pernah mengirim data.
        </p>
      </div>
    );
  }

  if (site.hasUnusualReading) {
    return (
      <div className="min-w-0">
        <UnusualReadingMark />
        <p className="mt-2.5 text-lg font-semibold leading-6 text-zinc-900">
          {UNUSUAL_READING_TEXT.level}
        </p>
        <p className="mt-1 text-sm leading-5 text-zinc-600">
          {UNUSUAL_READING_TEXT.advice}
        </p>
      </div>
    );
  }

  return (
    <div className="min-w-0">
      <p
        className={`text-[2.5rem] font-semibold leading-none tracking-[-0.02em] tabular-nums ${getPercentClass(site)}`}
      >
        {formatNumber(site.fillPercent, 0)}
        <span className="ml-0.5 text-xl font-semibold">%</span>
      </p>
      <p className="mt-2 text-sm font-semibold tabular-nums text-zinc-800">
        {formatNumber(site.volumeLiter, 0)}{" "}
        <span className="font-normal text-zinc-500">
          dari {formatNumber(site.capacityLiter, 0)} L
        </span>
      </p>
      <p
        className={`mt-1 text-sm leading-5 ${
          site.connection !== "offline" && isLevelLow(site)
            ? getPercentClass(site)
            : "text-zinc-500"
        }`}
      >
        {getLevelNote(site)}
      </p>
    </div>
  );
}

export function SimpleDashboardCards({
  canMaintain,
  onMaintain,
  sites,
}: {
  canMaintain: boolean;
  onMaintain: (request: MaintenanceRequest) => void;
  sites: SimpleDashboardSite[];
}) {
  return (
    <ul className="grid min-w-0 gap-4 @2xl:grid-cols-2 @5xl:grid-cols-3 @min-[90rem]:grid-cols-4">
      {sites.map((site) => (
        <li
          className="group relative flex min-w-0 flex-col rounded-xl border border-zinc-200 bg-white p-5 shadow-sm transition duration-200 focus-within:border-brand-navy-deep/40 focus-within:ring-4 focus-within:ring-brand-navy-deep/10 hover:border-zinc-300 hover:shadow-md"
          key={site.tankId}
        >
          <PageLink
            aria-label={`Buka detail tangki ${site.name}`}
            className="absolute inset-0 z-10 rounded-xl focus-visible:outline-none"
            href={`/dashboard/ringkas/tanks/${site.tankId}`}
          />
          {/* Simbol Telkom di latar kartu. Diletakkan di kanan, di belakang
              gambar tangki, supaya tidak mengganggu nama dan angkanya. */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl"
          >
            <Image
              alt=""
              className="absolute -right-9 top-7 size-44 opacity-[0.14]"
              height={192}
              src="/brand/telkom-simbol.svg"
              unoptimized
              width={192}
            />
          </span>
          <div className="relative flex min-w-0 items-start justify-between gap-3">
            <div className="min-w-0">
              <h3
                className="truncate text-base font-semibold text-zinc-950"
                title={site.name}
              >
                {site.name}
              </h3>
              <p className="mt-0.5 truncate text-xs text-zinc-500">
                {site.code} · {site.areaLabel}
              </p>
            </div>
            <ConnectionBadge connection={site.connection} />
          </div>

          <div className="relative mt-5 flex min-w-0 flex-1 items-start justify-between gap-4">
            <TankReading site={site} />
            <TankLevelGlyph
              className="mt-1 h-[4.5rem] w-[6.5rem] shrink-0"
              fillPercent={site.fillPercent}
              hasReading={isLevelKnown(site)}
              isStale={site.connection === "offline"}
              levelStatus={site.levelStatus}
              shape={site.tankShape}
            />
          </div>

          <div className="relative mt-5 flex min-h-8 items-center justify-between gap-3 border-t border-zinc-100 pt-3">
            <p className="flex min-w-0 items-center gap-1.5 text-xs text-zinc-500">
              <Clock3 aria-hidden="true" className="size-3.5 shrink-0" />
              <span className="truncate">{site.updateLabel}</span>
            </p>
            <div className="flex shrink-0 items-center gap-1">
              <span className="inline-flex items-center gap-0.5 text-sm font-semibold text-brand-navy-deep">
                Detail
                <ChevronRight
                  aria-hidden="true"
                  className="size-4 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none"
                />
              </span>
              {canMaintain ? (
                <ActionMenu
                  className="z-20 -mr-1.5"
                  items={[
                    {
                      icon: <RotateCcw aria-hidden="true" className="size-4" />,
                      label: "Kosongkan riwayat bacaan",
                      onSelect: () => onMaintain({ kind: "reset-tank", site }),
                    },
                    {
                      icon: <Trash2 aria-hidden="true" className="size-4" />,
                      isDangerous: true,
                      label: "Hapus STO ini",
                      onSelect: () => onMaintain({ kind: "delete-tank", site }),
                    },
                  ]}
                  label={`Pilihan admin untuk ${site.name}`}
                  size="sm"
                />
              ) : null}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

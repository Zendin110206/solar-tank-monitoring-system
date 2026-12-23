"use client";

import {
  Droplet,
  LayoutGrid,
  MapPinned,
  RotateCcw,
  Search,
  TriangleAlert,
} from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";

import { ActionMenu } from "@/components/ui/action-menu";
import { FIELD_CLASS } from "@/components/ui/field-class";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { SelectField } from "@/components/ui/select-field";
import { STATUS_DOT_CLASS } from "@/components/ui/status-tone";
import {
  filterSimpleDashboardSites,
  getSimpleDashboardAreas,
  getSimpleDashboardRegionals,
  getSimpleDashboardSummary,
  getSimpleDashboardWilayahs,
  SIMPLE_DASHBOARD_ALL_AREAS,
  SIMPLE_DASHBOARD_ALL_REGIONALS,
  SIMPLE_DASHBOARD_ALL_WILAYAHS,
  sortSimpleDashboardSites,
  type SimpleDashboardSite,
  type SimpleDashboardStatusFilter,
} from "../domain/simple-dashboard-model";
import { LiveRefreshControl } from "./live-refresh-control";
import { WATCHING_REFRESH_INTERVAL_MS } from "./refresh-interval";
import { SimpleDashboardCards } from "./simple-dashboard-cards";
import {
  type MaintenanceRequest,
  SimpleDashboardMaintenanceDialog,
} from "./simple-dashboard-maintenance";
import { SimpleDashboardMap } from "./simple-dashboard-map";

type DashboardViewMode = "cards" | "map";

function StatusDot({ tone }: { tone: keyof typeof STATUS_DOT_CLASS }) {
  return (
    <span
      aria-hidden="true"
      className={`size-2 rounded-full ${STATUS_DOT_CLASS[tone]}`}
    />
  );
}

const STATUS_TILES: readonly {
  label: string;
  marker?: ReactNode;
  value: SimpleDashboardStatusFilter;
}[] = [
  { label: "Semua STO", value: "all" },
  { label: "Online", marker: <StatusDot tone="success" />, value: "online" },
  {
    label: "Terlambat",
    marker: <StatusDot tone="warning" />,
    value: "delayed",
  },
  { label: "Offline", marker: <StatusDot tone="danger" />, value: "offline" },
  {
    label: "Isi rendah",
    marker: (
      <Droplet aria-hidden="true" className="-ml-0.5 size-4 text-red-600" />
    ),
    value: "low",
  },
  {
    label: "Tidak wajar",
    marker: (
      <TriangleAlert
        aria-hidden="true"
        className="-ml-0.5 size-4 text-amber-600"
      />
    ),
    value: "unusual",
  },
];

const VIEW_MODES = [
  {
    value: "cards",
    label: "Kartu",
    icon: <LayoutGrid aria-hidden="true" className="size-4" />,
  },
  {
    value: "map",
    label: "Peta",
    icon: <MapPinned aria-hidden="true" className="size-4" />,
  },
] as const satisfies readonly {
  icon: ReactNode;
  label: string;
  value: DashboardViewMode;
}[];

// Kotak angka yang sekaligus menjadi tombol saring. Kotak "Tidak wajar" baru ada
// saat dibutuhkan, supaya angka 0 yang jarang berubah tidak memenuhi layar.
function StatusTiles({
  counts,
  onChange,
  value,
}: {
  counts: Record<SimpleDashboardStatusFilter, number>;
  onChange: (value: SimpleDashboardStatusFilter) => void;
  value: SimpleDashboardStatusFilter;
}) {
  const hasUnusualTile = counts.unusual > 0 || value === "unusual";
  const tiles = STATUS_TILES.filter(
    (tile) => tile.value !== "unusual" || hasUnusualTile,
  );

  return (
    <div
      aria-label="Saring STO menurut status"
      className={`grid min-w-0 grid-cols-2 gap-px overflow-hidden rounded-xl border border-zinc-200 bg-zinc-200 shadow-sm ${hasUnusualTile ? "@2xl:grid-cols-3 @3xl:grid-cols-6" : "@2xl:grid-cols-5"}`}
      role="group"
    >
      {tiles.map((tile) => {
        const isActive = tile.value === value;

        return (
          <button
            aria-pressed={isActive}
            className={`relative flex min-w-0 items-center justify-between gap-2 bg-white px-4 py-2 text-left transition-colors hover:bg-zinc-50 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-navy-deep/50 @2xl:flex-col @2xl:items-start @2xl:gap-0.5 @2xl:py-3 ${hasUnusualTile ? "" : "first:col-span-2 @2xl:first:col-span-1"}`}
            key={tile.value}
            onClick={() => onChange(isActive ? "all" : tile.value)}
            type="button"
          >
            <span className="flex items-center gap-2 text-sm text-zinc-600">
              {tile.marker}
              {tile.label}
            </span>
            <span className="text-xl font-semibold leading-8 tabular-nums text-brand-navy-deep @2xl:text-[1.75rem] @2xl:leading-9">
              {counts[tile.value]}
            </span>
            <span
              aria-hidden="true"
              className={`absolute inset-x-0 bottom-0 h-[3px] transition-colors ${
                isActive ? "bg-brand-crimson" : "bg-transparent"
              }`}
            />
          </button>
        );
      })}
    </div>
  );
}

function FilterSelect({
  allLabel,
  allValue,
  label,
  onChange,
  options,
  value,
}: {
  allLabel: string;
  allValue: string;
  label: string;
  onChange: (value: string) => void;
  options: string[];
  value: string;
}) {
  // Satu pilihan saja tidak menyaring apa pun, jadi kolomnya tidak ditampilkan.
  if (options.length < 2) {
    return null;
  }

  return (
    <div className="min-w-0 flex-1 basis-40 @3xl:max-w-52">
      <SelectField
        aria-label={label}
        className={FIELD_CLASS}
        onChange={(event) => onChange(event.target.value)}
        value={value}
      >
        <option value={allValue}>{allLabel}</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </SelectField>
    </div>
  );
}

export function SimpleDashboardView({
  adminCleanupToken,
  lastSyncedLabel,
  sites,
}: {
  adminCleanupToken?: string;
  lastSyncedLabel: string;
  sites: SimpleDashboardSite[];
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<SimpleDashboardStatusFilter>("all");
  const [area, setArea] = useState(SIMPLE_DASHBOARD_ALL_AREAS);
  const [regional, setRegional] = useState(SIMPLE_DASHBOARD_ALL_REGIONALS);
  const [wilayah, setWilayah] = useState(SIMPLE_DASHBOARD_ALL_WILAYAHS);
  const [viewMode, setViewMode] = useState<DashboardViewMode>("cards");
  const [maintenance, setMaintenance] = useState<MaintenanceRequest | null>(
    null,
  );

  const counts = useMemo(() => getSimpleDashboardSummary(sites), [sites]);
  const areas = useMemo(() => getSimpleDashboardAreas(sites), [sites]);
  const regionals = useMemo(() => getSimpleDashboardRegionals(sites), [sites]);
  const wilayahs = useMemo(() => getSimpleDashboardWilayahs(sites), [sites]);
  const visibleSites = useMemo(
    () =>
      sortSimpleDashboardSites(
        filterSimpleDashboardSites(sites, {
          area,
          query,
          regional,
          status,
          wilayah,
        }),
      ),
    [area, query, regional, sites, status, wilayah],
  );
  const isFiltered = visibleSites.length !== sites.length;

  function clearFilters() {
    setQuery("");
    setStatus("all");
    setArea(SIMPLE_DASHBOARD_ALL_AREAS);
    setRegional(SIMPLE_DASHBOARD_ALL_REGIONALS);
    setWilayah(SIMPLE_DASHBOARD_ALL_WILAYAHS);
  }

  return (
    <section
      aria-label="Daftar tangki"
      className="@container flex min-w-0 flex-1 flex-col gap-4"
    >
      <StatusTiles counts={counts} onChange={setStatus} value={status} />

      <div className="flex min-w-0 flex-wrap items-center gap-2.5">
        <label className="relative block min-w-0 flex-1 basis-full @2xl:basis-64 @3xl:max-w-sm">
          <span className="sr-only">Cari STO</span>
          <Search
            aria-hidden="true"
            className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
          />
          <input
            className={`${FIELD_CLASS} !pl-10`}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari nama STO, kode, atau perangkat"
            type="search"
            value={query}
          />
        </label>
        <FilterSelect
          allLabel="Semua regional"
          allValue={SIMPLE_DASHBOARD_ALL_REGIONALS}
          label="Regional"
          onChange={setRegional}
          options={regionals}
          value={regional}
        />
        <FilterSelect
          allLabel="Semua wilayah"
          allValue={SIMPLE_DASHBOARD_ALL_WILAYAHS}
          label="Wilayah"
          onChange={setWilayah}
          options={wilayahs}
          value={wilayah}
        />
        <FilterSelect
          allLabel="Semua area"
          allValue={SIMPLE_DASHBOARD_ALL_AREAS}
          label="Area"
          onChange={setArea}
          options={areas}
          value={area}
        />

        <div className="flex min-w-0 basis-full items-center justify-end gap-2.5 @5xl:ml-auto @5xl:basis-auto">
          <LiveRefreshControl
            className="mr-auto flex"
            intervalMs={WATCHING_REFRESH_INTERVAL_MS}
            lastSyncedLabel={lastSyncedLabel}
          />
          <SegmentedControl
            className="w-44 @2xl:w-48"
            label="Pilih tampilan dashboard"
            onChange={setViewMode}
            options={VIEW_MODES}
            value={viewMode}
          />
          {adminCleanupToken ? (
            <ActionMenu
              items={[
                {
                  icon: <RotateCcw aria-hidden="true" className="size-4" />,
                  isDangerous: true,
                  label: "Kosongkan riwayat semua STO",
                  onSelect: () => setMaintenance({ kind: "reset-all" }),
                },
              ]}
              label="Pilihan admin untuk semua STO"
            />
          ) : null}
        </div>
      </div>

      <div className="flex min-h-6 flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm text-zinc-500">
        <p aria-live="polite">
          {isFiltered
            ? `${visibleSites.length} dari ${sites.length} STO`
            : `${sites.length} STO, yang perlu perhatian lebih dulu`}
        </p>
        {isFiltered ? (
          <button
            className="font-semibold text-brand-crimson underline-offset-4 hover:underline focus-visible:outline-none focus-visible:underline"
            onClick={clearFilters}
            type="button"
          >
            Tampilkan semua
          </button>
        ) : null}
      </div>

      {visibleSites.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-white px-5 py-12 text-center">
          <p className="text-base font-semibold text-zinc-950">
            Tidak ada STO yang cocok
          </p>
          <p className="mt-1.5 text-sm text-zinc-500">
            Ubah kata pencarian atau pilih Tampilkan semua.
          </p>
        </div>
      ) : viewMode === "cards" ? (
        <SimpleDashboardCards
          canMaintain={Boolean(adminCleanupToken)}
          onMaintain={setMaintenance}
          sites={visibleSites}
        />
      ) : (
        <SimpleDashboardMap
          key={visibleSites.map((site) => site.tankId).join("|")}
          sites={visibleSites}
        />
      )}

      {adminCleanupToken && maintenance ? (
        <SimpleDashboardMaintenanceDialog
          csrfToken={adminCleanupToken}
          onClose={() => setMaintenance(null)}
          request={maintenance}
        />
      ) : null}
    </section>
  );
}

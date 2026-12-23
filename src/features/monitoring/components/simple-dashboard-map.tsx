"use client";

/* eslint-disable @next/next/no-img-element -- Map tiles use OpenStreetMap's slippy-tile URLs directly. */

import { PageLink } from "@/components/ui/page-link";
import { ChevronRight, Crosshair, MapPin, Minus, Plus } from "lucide-react";
import { useMemo, useRef, useState, type PointerEvent } from "react";
import { formatCoordinatePair } from "../domain/number";
import type { SimpleDashboardSite } from "../domain/simple-dashboard-model";
import { UNUSUAL_READING_TEXT } from "../domain/unusual-reading";
import { PRIMARY_BUTTON_CLASS } from "@/components/ui/button-class";
import { formatNumber } from "@/lib/format";
import { clamp } from "@/lib/math";
import { CONNECTION_STATUS, ConnectionBadge } from "./connection-badge";
import {
  type DragState,
  getWorldSize,
  type LatLng,
  type Tile,
  TILE_SIZE,
  type WorldPixel,
  worldPixelToLatLng,
  wrapTileX,
} from "./map-tiles";
import { UnusualReadingMark } from "./unusual-reading-mark";
const MAP_WIDTH = 1024;
const MAP_HEIGHT = 560;
const MIN_ZOOM = 7;
const MAX_ZOOM = 16;
const SINGLE_SITE_ZOOM = 13;
// Bidang yang pasti terlihat, juga di layar ponsel, saat peta pertama dibuka.
const SAFE_WIDTH = 300;
const SAFE_HEIGHT = 340;

function isValidCoordinate(
  site: SimpleDashboardSite,
): site is SimpleDashboardSite &
  Required<Pick<SimpleDashboardSite, "latitude" | "longitude">> {
  return (
    typeof site.latitude === "number" &&
    Number.isFinite(site.latitude) &&
    typeof site.longitude === "number" &&
    Number.isFinite(site.longitude)
  );
}

function latLngToWorldPixel(point: LatLng, zoom: number): WorldPixel {
  const latitude = clamp(point.latitude, -85, 85);
  const sinLatitude = Math.sin((latitude * Math.PI) / 180);
  const normalizedX = (point.longitude + 180) / 360;
  const normalizedY =
    0.5 - Math.log((1 + sinLatitude) / (1 - sinLatitude)) / (4 * Math.PI);
  const worldSize = getWorldSize(zoom);

  return {
    x: normalizedX * worldSize,
    y: normalizedY * worldSize,
  };
}

type MapFrame = { center: LatLng; zoom: number };

// Titik tengah dan perbesaran awal supaya semua STO terlihat sekaligus.
function getInitialFrame(sites: SimpleDashboardSite[]): MapFrame {
  const points = sites.filter(isValidCoordinate);

  if (points.length === 0) {
    return { center: { latitude: -7.65, longitude: 112.9 }, zoom: 11 };
  }

  const latitudes = points.map((point) => point.latitude);
  const longitudes = points.map((point) => point.longitude);
  const north = Math.max(...latitudes);
  const south = Math.min(...latitudes);
  const east = Math.max(...longitudes);
  const west = Math.min(...longitudes);
  const center = {
    latitude: (north + south) / 2,
    longitude: (east + west) / 2,
  };

  for (let zoom = SINGLE_SITE_ZOOM; zoom > MIN_ZOOM; zoom -= 1) {
    const topLeft = latLngToWorldPixel(
      { latitude: north, longitude: west },
      zoom,
    );
    const bottomRight = latLngToWorldPixel(
      { latitude: south, longitude: east },
      zoom,
    );

    if (
      bottomRight.x - topLeft.x <= SAFE_WIDTH &&
      bottomRight.y - topLeft.y <= SAFE_HEIGHT
    ) {
      return { center, zoom };
    }
  }

  return { center, zoom: MIN_ZOOM };
}

function buildTiles(center: LatLng, zoom: number): Tile[] {
  const centerPixel = latLngToWorldPixel(center, zoom);
  const minTileX = Math.floor((centerPixel.x - MAP_WIDTH / 2) / TILE_SIZE) - 1;
  const maxTileX = Math.floor((centerPixel.x + MAP_WIDTH / 2) / TILE_SIZE) + 1;
  const minTileY = Math.floor((centerPixel.y - MAP_HEIGHT / 2) / TILE_SIZE) - 1;
  const maxTileY = Math.floor((centerPixel.y + MAP_HEIGHT / 2) / TILE_SIZE) + 1;
  const tilesPerAxis = 2 ** zoom;
  const tiles: Tile[] = [];

  for (let tileX = minTileX; tileX <= maxTileX; tileX += 1) {
    for (let tileY = minTileY; tileY <= maxTileY; tileY += 1) {
      if (tileY < 0 || tileY >= tilesPerAxis) {
        continue;
      }

      const wrappedX = wrapTileX(tileX, tilesPerAxis);
      tiles.push({
        key: `${zoom}-${tileX}-${tileY}`,
        url: `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${tileY}.png`,
        left: tileX * TILE_SIZE - centerPixel.x + MAP_WIDTH / 2,
        top: tileY * TILE_SIZE - centerPixel.y + MAP_HEIGHT / 2,
      });
    }
  }

  return tiles;
}

function getMarkerPosition(
  site: SimpleDashboardSite,
  center: LatLng,
  zoom: number,
) {
  if (!isValidCoordinate(site)) {
    return null;
  }

  const centerPixel = latLngToWorldPixel(center, zoom);
  const markerPixel = latLngToWorldPixel(site, zoom);

  return {
    left: markerPixel.x - centerPixel.x + MAP_WIDTH / 2,
    top: markerPixel.y - centerPixel.y + MAP_HEIGHT / 2,
  };
}

const PIN_CLASS = {
  delayed: "text-amber-500",
  offline: "text-red-600",
  online: "text-emerald-600",
} as const;

// Kuning juga untuk alat yang online tetapi bacaannya tidak wajar: titik hijau
// akan terbaca aman.
function getPinClass(site: SimpleDashboardSite): string {
  return site.hasUnusualReading && site.connection === "online"
    ? PIN_CLASS.delayed
    : PIN_CLASS[site.connection];
}

function getReadingLabel(site: SimpleDashboardSite): string {
  if (site.hasUnusualReading) {
    return UNUSUAL_READING_TEXT.label;
  }

  return site.hasReading
    ? `${formatNumber(site.fillPercent, 0)}% · ${formatNumber(site.volumeLiter, 0)} dari ${formatNumber(site.capacityLiter, 0)} L`
    : "Belum ada bacaan";
}

function MapEmptyState({ hasSites }: { hasSites: boolean }) {
  return (
    <div className="grid min-h-[30rem] place-items-center rounded-lg border border-dashed border-zinc-300 bg-white p-6 text-center shadow-sm">
      <div className="max-w-sm">
        <MapPin className="mx-auto size-9 text-zinc-400" aria-hidden="true" />
        <h3 className="mt-4 text-base font-semibold text-zinc-950">
          {hasSites ? "Koordinat belum tersedia" : "Tidak ada STO di peta"}
        </h3>
        <p className="mt-2 text-sm leading-6 text-zinc-500">
          {hasSites
            ? "Isi latitude dan longitude di data lokasi agar titik STO muncul."
            : "Coba ubah pencarian, status, area, atau STO yang sedang dipilih."}
        </p>
      </div>
    </div>
  );
}

export function SimpleDashboardMap({
  sites,
}: {
  sites: SimpleDashboardSite[];
}) {
  const coordinateSites = useMemo(
    () => sites.filter(isValidCoordinate),
    [sites],
  );
  const initialFrame = useMemo(() => getInitialFrame(sites), [sites]);
  const [center, setCenter] = useState<LatLng>(initialFrame.center);
  const [zoom, setZoom] = useState(initialFrame.zoom);
  const [activeTankId, setActiveTankId] = useState(sites[0]?.tankId ?? "");
  const dragState = useRef<DragState | null>(null);
  const hasCoordinates = coordinateSites.length > 0;
  const tiles = useMemo(() => buildTiles(center, zoom), [center, zoom]);
  const activeSite =
    sites.find((site) => site.tankId === activeTankId) ??
    coordinateSites[0] ??
    sites[0];

  function changeZoom(nextZoom: number) {
    setZoom(clamp(nextZoom, MIN_ZOOM, MAX_ZOOM));
  }

  function resetMap() {
    setCenter(initialFrame.center);
    setZoom(initialFrame.zoom);
  }

  function focusSite(site: SimpleDashboardSite) {
    setActiveTankId(site.tankId);

    if (isValidCoordinate(site)) {
      setCenter({
        latitude: site.latitude,
        longitude: site.longitude,
      });
    }
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!hasCoordinates) {
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    dragState.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startCenterPixel: latLngToWorldPixel(center, zoom),
    };
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const currentDrag = dragState.current;

    if (!currentDrag || currentDrag.pointerId !== event.pointerId) {
      return;
    }

    const deltaX = event.clientX - currentDrag.startX;
    const deltaY = event.clientY - currentDrag.startY;
    setCenter(
      worldPixelToLatLng(
        {
          x: currentDrag.startCenterPixel.x - deltaX,
          y: currentDrag.startCenterPixel.y - deltaY,
        },
        zoom,
      ),
    );
  }

  function handlePointerEnd(event: PointerEvent<HTMLDivElement>) {
    if (dragState.current?.pointerId === event.pointerId) {
      dragState.current = null;
    }
  }

  if (!hasCoordinates) {
    return <MapEmptyState hasSites={sites.length > 0} />;
  }

  return (
    <div className="grid min-w-0 items-start gap-4 @4xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-[#dceee8] shadow-sm">
        <div
          aria-label="Peta STO"
          className="relative h-[28rem] touch-none overflow-hidden bg-[#dceee8] md:h-[32rem]"
          onPointerCancel={handlePointerEnd}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          role="application"
        >
          <div
            className="absolute left-1/2 top-1/2 origin-center cursor-grab active:cursor-grabbing"
            style={{
              width: MAP_WIDTH,
              height: MAP_HEIGHT,
              transform: "translate(-50%, -50%)",
            }}
          >
            {tiles.map((tile) => (
              <img
                alt=""
                className="absolute select-none"
                draggable={false}
                key={tile.key}
                loading="lazy"
                src={tile.url}
                style={{
                  left: tile.left,
                  top: tile.top,
                  width: TILE_SIZE,
                  height: TILE_SIZE,
                }}
              />
            ))}

            {coordinateSites.map((site) => {
              const position = getMarkerPosition(site, center, zoom);

              if (!position) {
                return null;
              }

              const active = activeSite?.tankId === site.tankId;

              return (
                <button
                  aria-label={`${site.name}, ${getReadingLabel(site)}, ${CONNECTION_STATUS[site.connection].label}`}
                  className="group absolute z-20 -translate-x-1/2 -translate-y-full text-left outline-none"
                  key={site.tankId}
                  onClick={(event) => {
                    event.stopPropagation();
                    focusSite(site);
                  }}
                  onFocus={() => setActiveTankId(site.tankId)}
                  onMouseEnter={() => setActiveTankId(site.tankId)}
                  onPointerDown={(event) => event.stopPropagation()}
                  style={{
                    left: position.left,
                    top: position.top,
                  }}
                  type="button"
                >
                  <span
                    className={`grid size-10 place-items-center rounded-full bg-white shadow-lg ring-2 ring-white transition duration-200 group-hover:-translate-y-1 group-hover:scale-110 group-focus-visible:-translate-y-1 group-focus-visible:scale-110 group-focus-visible:ring-brand-navy-deep/40 ${
                      active
                        ? "-translate-y-1 scale-110 ring-brand-navy-deep/40"
                        : ""
                    }`}
                  >
                    <MapPin
                      aria-hidden="true"
                      className={`size-8 ${getPinClass(site)}`}
                      fill="currentColor"
                      stroke="white"
                      strokeWidth={2.3}
                    />
                  </span>

                  <span className="pointer-events-none absolute left-1/2 top-11 z-30 hidden w-max -translate-x-1/2 rounded-md bg-brand-navy-deep px-2.5 py-1.5 text-xs font-semibold text-white shadow-lg group-hover:block group-focus-visible:block">
                    {site.name}
                    <span className="block font-normal text-white/80">
                      {getReadingLabel(site)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div
            className="absolute right-3 top-3 z-30 grid gap-2"
            onPointerDown={(event) => event.stopPropagation()}
          >
            <button
              aria-label="Perbesar peta"
              className="grid size-10 place-items-center rounded-lg border border-zinc-200 bg-white/95 text-zinc-800 shadow-sm backdrop-blur transition hover:bg-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-navy-deep/15 disabled:cursor-not-allowed disabled:opacity-45"
              disabled={zoom >= MAX_ZOOM}
              onClick={() => changeZoom(zoom + 1)}
              type="button"
            >
              <Plus className="size-4" aria-hidden="true" />
            </button>
            <button
              aria-label="Perkecil peta"
              className="grid size-10 place-items-center rounded-lg border border-zinc-200 bg-white/95 text-zinc-800 shadow-sm backdrop-blur transition hover:bg-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-navy-deep/15 disabled:cursor-not-allowed disabled:opacity-45"
              disabled={zoom <= MIN_ZOOM}
              onClick={() => changeZoom(zoom - 1)}
              type="button"
            >
              <Minus className="size-4" aria-hidden="true" />
            </button>
            <button
              aria-label="Pusatkan ulang peta"
              className="grid size-10 place-items-center rounded-lg border border-zinc-200 bg-white/95 text-zinc-800 shadow-sm backdrop-blur transition hover:bg-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-navy-deep/15"
              onClick={resetMap}
              type="button"
            >
              <Crosshair className="size-4" aria-hidden="true" />
            </button>
          </div>

          <div className="absolute bottom-3 right-3 z-30 rounded-full border border-zinc-200 bg-white/95 px-3 py-2 text-[0.68rem] font-medium text-zinc-500 shadow-sm backdrop-blur">
            ©{" "}
            <a
              className="underline decoration-zinc-300 underline-offset-2"
              href="https://www.openstreetmap.org/copyright"
              rel="noreferrer"
              target="_blank"
            >
              OpenStreetMap
            </a>{" "}
            contributors
          </div>
        </div>
      </div>

      <aside className="min-w-0 self-start rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
        {activeSite ? (
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-zinc-950">
                  {activeSite.name}
                </h3>
                <p className="mt-0.5 text-xs text-zinc-500">
                  {activeSite.code} · {activeSite.areaLabel}
                </p>
              </div>
              <ConnectionBadge connection={activeSite.connection} />
            </div>

            {activeSite.hasUnusualReading ? (
              <div className="mt-4">
                <UnusualReadingMark />
                <p className="mt-2.5 text-xl font-semibold text-brand-navy-deep">
                  {UNUSUAL_READING_TEXT.level}
                </p>
                <p className="mt-1 text-sm text-zinc-600">
                  {UNUSUAL_READING_TEXT.advice}
                </p>
              </div>
            ) : (
              <>
                <p className="mt-4 text-xl font-semibold tabular-nums text-brand-navy-deep">
                  {activeSite.hasReading
                    ? `${formatNumber(activeSite.fillPercent, 0)}%`
                    : "Belum ada bacaan"}
                </p>
                {activeSite.hasReading ? (
                  <p className="mt-1 text-sm text-zinc-600">
                    {formatNumber(activeSite.volumeLiter, 0)} dari{" "}
                    {formatNumber(activeSite.capacityLiter, 0)} L
                  </p>
                ) : null}
              </>
            )}

            <dl className="mt-4 divide-y divide-zinc-100 border-t border-zinc-100 text-sm">
              {[
                ["Kiriman terakhir", activeSite.updateLabel],
                ["Perangkat", activeSite.deviceId],
                [
                  "Koordinat",
                  isValidCoordinate(activeSite)
                    ? formatCoordinatePair(
                        activeSite.latitude,
                        activeSite.longitude,
                      )
                    : "Belum diisi",
                ],
              ].map(([label, value]) => (
                <div
                  className="flex items-baseline justify-between gap-4 py-2.5"
                  key={label}
                >
                  <dt className="shrink-0 text-zinc-500">{label}</dt>
                  <dd className="min-w-0 break-words text-right font-medium text-zinc-900">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>

            <PageLink
              className={`${PRIMARY_BUTTON_CLASS} mt-4 w-full`}
              href={`/dashboard/ringkas/tanks/${activeSite.tankId}`}
            >
              Buka detail tangki
              <ChevronRight aria-hidden="true" className="size-4" />
            </PageLink>
          </>
        ) : (
          <p className="text-sm text-zinc-500">Belum ada STO yang dipilih.</p>
        )}
      </aside>
    </div>
  );
}

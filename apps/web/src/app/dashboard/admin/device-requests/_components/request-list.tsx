"use client";

import { ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Card } from "@/components/ui/card";
import { FIELD_CLASS } from "@/components/ui/field-class";
import { getDeviceRequestStatusClass } from "@/features/devices/components/device-request-status";
import { getDeviceRequestStatusLabel } from "@/features/devices/domain/device-request";
import {
  getRequestGroup,
  REQUEST_GROUP_LABELS,
  type RequestGroup,
} from "@/features/devices/domain/request-progress";
import type { DeviceRequestStatus } from "@/features/monitoring/types/monitoring";
import { formatDateTimeOrDash } from "@/lib/format";

export type RequestListItem = {
  createdAt: string;
  deviceCode: string;
  firmwareVersion: string | null;
  id: string;
  isChangingFirmware: boolean;
  location: string;
  requestCode: string;
  requesterEmail: string;
  siteName: string;
  status: DeviceRequestStatus;
};

const GROUPS: readonly RequestGroup[] = [
  "review",
  "install",
  "active",
  "closed",
];

const EMPTY_TEXT: Record<RequestGroup | "all", string> = {
  active: "Belum ada alat yang aktif.",
  all: "Belum ada pengajuan perangkat.",
  closed: "Belum ada pengajuan yang ditolak, dicabut, atau kedaluwarsa.",
  install: "Tidak ada alat yang menunggu dipasang.",
  review: "Tidak ada pengajuan yang perlu ditinjau.",
};

const normalize = (value: string) => value.toLocaleLowerCase("id-ID").trim();

export function RequestList({
  initialGroup,
  initialQuery,
  isAvailable,
  items,
}: {
  initialGroup: RequestGroup | null;
  initialQuery: string;
  isAvailable: boolean;
  items: RequestListItem[];
}) {
  const [group, setGroup] = useState<RequestGroup | null>(initialGroup);
  const [query, setQuery] = useState(initialQuery);
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const visible = items.filter((item) => {
    if (group && getRequestGroup(item.status) !== group) {
      return false;
    }

    const text = normalize(
      [
        item.requestCode,
        item.siteName,
        item.location,
        item.deviceCode,
        item.requesterEmail,
        getDeviceRequestStatusLabel(item.status),
      ].join(" "),
    );
    return words.every((word) => text.includes(word));
  });
  const countOf = (value: RequestGroup | null) =>
    value
      ? items.filter((item) => getRequestGroup(item.status) === value).length
      : items.length;

  if (!isAvailable) {
    return (
      <Card>
        <p className="text-sm leading-6 text-zinc-600">
          Pengajuan perangkat memerlukan database MySQL, yang belum diaktifkan
          di server ini.
        </p>
      </Card>
    );
  }

  return (
    <Card className="min-w-0 overflow-hidden !p-0">
      <div className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
        <div
          aria-label="Saring menurut keadaan"
          className="-mx-1 flex min-w-0 gap-1 overflow-x-auto px-1 py-1 [scrollbar-width:none]"
          role="group"
        >
          {[null, ...GROUPS].map((value) => {
            const isActive = value === group;

            return (
              <button
                aria-pressed={isActive}
                className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy-deep/40 ${
                  isActive
                    ? "bg-brand-navy-deep text-white"
                    : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                }`}
                key={value ?? "all"}
                onClick={() => setGroup(value)}
                type="button"
              >
                {value ? REQUEST_GROUP_LABELS[value] : "Semua"}
                <span
                  className={`tabular-nums ${isActive ? "text-white/70" : "text-zinc-500"}`}
                >
                  {countOf(value)}
                </span>
              </button>
            );
          })}
        </div>
        <label className="relative block w-full lg:w-72">
          <span className="sr-only">Cari pengajuan</span>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
          />
          <input
            className={`${FIELD_CLASS} pl-10`}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari STO, alat, atau email"
            type="search"
            value={query}
          />
        </label>
      </div>

      {visible.length === 0 ? (
        <p className="border-t border-zinc-200 px-5 py-12 text-center text-sm text-zinc-500">
          {words.length > 0
            ? "Tidak ada pengajuan yang cocok dengan pencarian ini."
            : EMPTY_TEXT[group ?? "all"]}
        </p>
      ) : (
        <ul className="divide-y divide-zinc-100 border-t border-zinc-200">
          {visible.map((item) => (
            <li key={item.id}>
              <Link
                className="grid gap-x-6 gap-y-2 px-5 py-4 transition hover:bg-zinc-50 focus-visible:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-navy-deep/40 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_auto] md:items-center"
                href={`/dashboard/admin/device-requests/${encodeURIComponent(item.id)}`}
              >
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-zinc-950">
                    {item.siteName}
                  </span>
                  <span className="block truncate text-sm text-zinc-500">
                    {item.location}
                  </span>
                </span>
                <span className="min-w-0 text-sm">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${getDeviceRequestStatusClass(item.status)}`}
                  >
                    {getDeviceRequestStatusLabel(item.status)}
                  </span>
                  {item.firmwareVersion ? (
                    <span className="mt-1 block text-xs text-zinc-500">
                      Firmware {item.firmwareVersion}
                      {item.isChangingFirmware ? ", paket ganti menunggu" : ""}
                    </span>
                  ) : null}
                </span>
                <span className="min-w-0 text-sm text-zinc-600">
                  <span className="block truncate">{item.requesterEmail}</span>
                  <span className="block text-xs text-zinc-500">
                    {formatDateTimeOrDash(item.createdAt)}
                  </span>
                </span>
                <ChevronRight
                  aria-hidden="true"
                  className="hidden size-5 text-zinc-400 md:block"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

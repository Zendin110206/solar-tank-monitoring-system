import type { Metadata } from "next";
import { redirect } from "next/navigation";

import {
  DashboardPage,
  PageHeader,
} from "@/components/dashboard/dashboard-page";
import { parseRequestGroup } from "@/features/devices/domain/request-progress";
import {
  listDeviceFirmwareStatus,
  listDeviceRequestsForAdmin,
} from "@web/backend/devices";
import { requirePageAdmin } from "@web/backend/guards";
import { getMonitoringStorageDriver } from "@web/backend/storage";
import { RequestList, type RequestListItem } from "./_components/request-list";

export const metadata: Metadata = {
  title: "Tinjau Pengajuan | FTM",
  description:
    "Pengajuan perangkat yang perlu ditinjau, menunggu dipasang, dan sudah aktif.",
};

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export default async function DeviceRequestsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    request?: string;
    status?: string;
    terhapus?: string;
  }>;
}) {
  await requirePageAdmin();
  const params = await searchParams;

  // Tautan di pesan Telegram yang lama: ?request=<id pengajuan>.
  if (params.request) {
    redirect(
      `/dashboard/admin/device-requests/${encodeURIComponent(params.request)}`,
    );
  }

  const isAvailable = (await getMonitoringStorageDriver()) === "mysql";
  const [requests, firmwareStatuses] = isAvailable
    ? await Promise.all([
        listDeviceRequestsForAdmin(),
        listDeviceFirmwareStatus(),
      ])
    : [[], []];
  const firmwareByRequest = new Map(
    firmwareStatuses.map((status) => [status.requestId, status]),
  );
  // Hanya kolom yang ditampilkan; rinciannya dimuat di halaman pengajuan.
  const items = requests.map((request): RequestListItem => {
    const firmware = firmwareByRequest.get(request.id);

    return {
      createdAt: request.createdAt,
      deviceCode: request.deviceCode,
      firmwareVersion: firmware?.installedVersion ?? null,
      id: request.id,
      isChangingFirmware: Boolean(firmware?.pendingChange),
      location: [request.siteCode, request.areaLabel].join(" · "),
      requestCode: request.requestCode,
      requesterEmail: request.requesterEmail,
      siteName: request.siteName,
      status: request.status,
    };
  });

  return (
    <DashboardPage>
      <PageHeader
        description="Setujui perangkat baru, serahkan paketnya, dan rawat alat yang sudah aktif."
        title="Tinjau Pengajuan"
      />
      {params.terhapus ? (
        <p
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"
          role="status"
        >
          Data pengajuannya sudah dihapus.
        </p>
      ) : null}
      <RequestList
        initialGroup={parseRequestGroup(params.status)}
        initialQuery={String(params.q ?? "").trim()}
        isAvailable={isAvailable}
        items={items}
      />
    </DashboardPage>
  );
}

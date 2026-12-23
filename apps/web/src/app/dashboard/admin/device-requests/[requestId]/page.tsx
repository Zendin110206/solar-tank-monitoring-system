import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { notFound } from "next/navigation";

import {
  DashboardPage,
  PageHeader,
} from "@/components/dashboard/dashboard-page";
import { Card, CardTitle } from "@/components/ui/card";
import { InfoList } from "@/components/ui/info-list";
import { getDeviceRequestStatusClass } from "@/features/devices/components/device-request-status";
import { getDeviceRequestStatusLabel } from "@/features/devices/domain/device-request";
import { getRequestSteps } from "@/features/devices/domain/request-progress";
import { checkSensorReference } from "@/features/devices/domain/sensor-reference";
import type {
  MonitoringDeviceRequest,
  MonitoringFirmwareTemplate,
} from "@/features/monitoring/types/monitoring";
import { formatDateTimeOrDash, formatNumber } from "@/lib/format";
import { createAdminActionCsrfToken } from "@web/backend/csrf";
import {
  listDeviceFirmwareStatus,
  listDeviceFirmwareTemplates,
  listDeviceHardwareProfiles,
  listDeviceRequestsForAdmin,
  listRemoteMaintenanceStatus,
} from "@web/backend/devices";
import { requirePageAdmin } from "@web/backend/guards";
import { getMonitoringStorageDriver } from "@web/backend/storage";
import { RemoteMaintenance } from "./_components/remote-maintenance";
import { RequestActions } from "./_components/request-actions";
import { RequestSteps } from "./_components/request-steps";

export const metadata: Metadata = {
  title: "Pengajuan Perangkat | FTM",
  description: "Data, keputusan, dan paket satu pengajuan perangkat.",
};

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function withUnit(value: number | null | undefined, unit: string): string {
  return typeof value === "number" && Number.isFinite(value)
    ? `${formatNumber(value, 2)} ${unit}`
    : "-";
}

function getSize(request: MonitoringDeviceRequest): string {
  const cm = (value: number | null | undefined) => withUnit(value, "cm");

  return request.tankShape === "rectangular"
    ? `${cm(request.lengthCm)} × ${cm(request.widthCm)} × ${cm(request.heightCm)}`
    : `panjang ${cm(request.lengthCm)}, diameter ${cm(request.diameterCm)}`;
}

// Acuan sensor selalu diperiksa ulang di sini, jadi pengajuan yang disimpan
// sebelum aturannya ada juga mendapat peringatan.
function getReviewNotes(request: MonitoringDeviceRequest): string[] {
  const sensorReference = checkSensorReference(request);
  const stored = request.validationWarnings
    .filter((warning) => warning.field !== "sensorMountHeightCm")
    .map((warning) => warning.message);

  return sensorReference.status === "ok"
    ? stored
    : [sensorReference.message, ...stored];
}

// Versi lain dari keluarga firmware yang sama (pin dan sensornya sama).
function getFirmwareChoices(
  request: MonitoringDeviceRequest,
  templates: MonitoringFirmwareTemplate[],
): MonitoringFirmwareTemplate[] {
  const current = templates.find(
    (template) => template.id === request.firmwareTemplateId,
  );

  return current
    ? templates.filter(
        (template) => template.templateKey === current.templateKey,
      )
    : [];
}

export default async function DeviceRequestPage({
  params,
}: {
  params: Promise<{ requestId: string }>;
}) {
  const { requestId } = await params;
  const admin = await requirePageAdmin();

  if ((await getMonitoringStorageDriver()) !== "mysql") {
    notFound();
  }

  const [csrfToken, requests, profiles, templates, firmwareStatuses, remote] =
    await Promise.all([
      createAdminActionCsrfToken(admin.sessionId),
      listDeviceRequestsForAdmin(),
      listDeviceHardwareProfiles(),
      listDeviceFirmwareTemplates(),
      listDeviceFirmwareStatus(),
      // Boleh gagal sendiri (misalnya migrasi 011 belum dijalankan); bagian lain
      // halaman ini tetap bisa dipakai.
      listRemoteMaintenanceStatus().catch(() => null),
    ]);
  const request = requests.find((item) => item.id === requestId);

  if (!request) {
    notFound();
  }

  const profile = profiles.find(
    (item) => item.id === request.hardwareProfileId,
  );
  const firmware = firmwareStatuses.find(
    (item) => item.requestId === request.id,
  );
  const notes = getReviewNotes(request);
  const hasCoordinate =
    typeof request.latitude === "number" &&
    typeof request.longitude === "number";

  return (
    <DashboardPage>
      <PageHeader
        actions={
          <span
            className={`inline-flex rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ${getDeviceRequestStatusClass(request.status)}`}
          >
            {getDeviceRequestStatusLabel(request.status)}
          </span>
        }
        back={{
          href: "/dashboard/admin/device-requests",
          label: "Tinjau Pengajuan",
        }}
        description={`${request.requestCode} · diajukan ${formatDateTimeOrDash(request.createdAt)} oleh ${request.requesterEmail}`}
        title={request.siteName}
      />

      <RequestSteps
        endedAs={
          request.status === "rejected" ||
          request.status === "revoked" ||
          request.status === "expired"
            ? getDeviceRequestStatusLabel(request.status)
            : null
        }
        steps={getRequestSteps(request.status)}
      />

      <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="order-2 grid min-w-0 gap-5 xl:order-1">
          {notes.length > 0 ? (
            <section className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-amber-900">
              <h2 className="font-semibold">Periksa sebelum menyetujui</h2>
              <ul className="mt-1 grid gap-1">
                {notes.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            </section>
          ) : null}
          {request.rejectionReason ? (
            <section className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm leading-6 text-red-900">
              <h2 className="font-semibold">Alasan ditolak</h2>
              <p className="mt-1">{request.rejectionReason}</p>
            </section>
          ) : null}

          <div className="grid min-w-0 gap-5 lg:grid-cols-2">
            <Card className="min-w-0">
              <CardTitle>Tangki dan genset</CardTitle>
              <div className="mt-4">
                <InfoList
                  items={[
                    {
                      label: "Bentuk",
                      value:
                        request.tankShape === "rectangular"
                          ? "Balok"
                          : "Silinder horizontal",
                    },
                    { label: "Ukuran", value: getSize(request) },
                    {
                      label: "Kapasitas",
                      value: withUnit(request.capacityLiter, "liter"),
                    },
                    {
                      label: "Jarak sensor ke garis penuh",
                      value: withUnit(request.sensorMountHeightCm, "cm"),
                    },
                    {
                      label: "Batas rendah dan kritis",
                      value: `${formatNumber(request.lowLevelPercent, 0)}% dan ${formatNumber(request.criticalLevelPercent, 0)}%`,
                    },
                    {
                      label: "Beban lokasi",
                      value: withUnit(
                        request.loadValue,
                        request.loadUnit.toUpperCase(),
                      ),
                    },
                    {
                      label: "Mesin genset",
                      value: withUnit(request.dieselEngineCapacityKva, "kVA"),
                    },
                    {
                      label: "Konsumsi",
                      value: withUnit(
                        request.consumptionLiterPerHour,
                        "liter per jam",
                      ),
                    },
                  ]}
                />
              </div>
            </Card>

            <Card className="min-w-0">
              <CardTitle>Lokasi dan alat</CardTitle>
              <div className="mt-4">
                <InfoList
                  items={[
                    {
                      label: "Wilayah",
                      value: [request.regionalLabel, request.wilayahLabel]
                        .filter(Boolean)
                        .join(" · "),
                    },
                    { label: "Area", value: request.areaLabel },
                    { label: "Kode STO", value: request.siteCode },
                    {
                      label: "Koordinat",
                      value: hasCoordinate ? (
                        <a
                          className="inline-flex items-center gap-1 font-semibold text-brand-navy-deep underline-offset-4 hover:underline"
                          href={`https://www.openstreetmap.org/?mlat=${request.latitude}&mlon=${request.longitude}#map=16/${request.latitude}/${request.longitude}`}
                          rel="noreferrer"
                          target="_blank"
                        >
                          {request.latitude}, {request.longitude}
                          <ExternalLink
                            aria-hidden="true"
                            className="size-3.5"
                          />
                        </a>
                      ) : (
                        "Belum diisi"
                      ),
                    },
                    { label: "Kode alat", value: request.deviceCode },
                    { label: "Nama alat", value: request.deviceLabel },
                    {
                      label: "Papan",
                      value: profile?.boardLabel ?? "Profil tidak ditemukan",
                    },
                    {
                      label: "Pin sensor",
                      value: profile
                        ? `trigger ${profile.triggerPin}, echo ${profile.echoPin}`
                        : "-",
                    },
                  ]}
                />
              </div>
            </Card>
          </div>

          {request.status === "active" ? (
            <RemoteMaintenance
              csrfToken={csrfToken}
              deviceCode={request.deviceCode}
              overview={remote}
              status={remote?.devices.find(
                (item) => item.requestId === request.id,
              )}
            />
          ) : null}
        </div>

        <RequestActions
          csrfToken={csrfToken}
          firmware={firmware}
          firmwareChoices={getFirmwareChoices(request, templates)}
          key={request.id}
          request={{
            deviceCode: request.deviceCode,
            firmwareTemplateId: request.firmwareTemplateId,
            id: request.id,
            requesterEmail: request.requesterEmail,
            siteName: request.siteName,
            status: request.status,
          }}
        />
      </div>
    </DashboardPage>
  );
}

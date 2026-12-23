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
import {
  type DeviceFirmwareStatus,
  findNewestFirmware,
} from "@/features/devices/domain/firmware-catalog";
import {
  getDeviceRequestStatusLabel,
  getRequestSteps,
} from "@/features/devices/domain/request-progress";
import { LOAD_UNIT_LABELS } from "@/features/devices/domain/tank-calculation";
import { checkSensorReference } from "@/features/devices/domain/sensor-reference";
import type { MonitoringDeviceRequest } from "@/features/monitoring/types/monitoring";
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

// Untuk alat yang aktif: di mana jarak sensornya dibetulkan, atau bahwa angka
// barunya sudah menunggu. Kosong bila backend belum bisa mengubahnya.
function getSensorReferenceNextStep(
  request: MonitoringDeviceRequest,
  { currentCm, waitingCm }: DeviceFirmwareStatus["sensorReference"],
): string {
  if (request.status !== "active" || currentCm === null) {
    return "";
  }

  return waitingCm !== null && waitingCm !== currentCm
    ? ` Angka barunya, ${withUnit(waitingCm, "cm")}, berlaku setelah firmware barunya terpasang.`
    : " Isi hasil ukurnya di kartu Firmware alat.";
}

// Acuan sensor selalu diperiksa ulang di sini, jadi pengajuan yang disimpan
// sebelum aturannya ada juga mendapat peringatan.
function getReviewNotes(
  request: MonitoringDeviceRequest,
  sensorReference: DeviceFirmwareStatus["sensorReference"],
): string[] {
  const check = checkSensorReference({
    ...request,
    sensorMountHeightCm:
      sensorReference.currentCm ?? request.sensorMountHeightCm,
  });
  const stored = request.validationWarnings
    .filter((warning) => warning.field !== "sensorMountHeightCm")
    .map((warning) => warning.message);

  return check.status === "ok"
    ? stored
    : [
        `${check.message}${getSensorReferenceNextStep(request, sensorReference)}`,
        ...stored,
      ];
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
  // Belum ada alatnya, atau backend versi sebelumnya yang belum mengirimnya.
  const sensorReference = firmware?.sensorReference ?? {
    currentCm: null,
    waitingCm: null,
  };
  const notes = getReviewNotes(request, sensorReference);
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

      {notes.length > 0 ? (
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-amber-900">
          <h2 className="font-semibold">
            {request.status === "pending_admin_review"
              ? "Periksa sebelum menyetujui"
              : "Perlu diperiksa di lokasi"}
          </h2>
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

      <RequestActions
        csrfToken={csrfToken}
        firmware={firmware}
        key={request.id}
        maintenance={
          request.status === "active" ? (
            <RemoteMaintenance
              csrfToken={csrfToken}
              deviceCode={request.deviceCode}
              overview={remote}
              status={remote?.devices.find(
                (item) => item.requestId === request.id,
              )}
            />
          ) : null
        }
        newestFirmware={findNewestFirmware(
          templates,
          request.firmwareTemplateId,
        )}
        request={{
          deviceCode: request.deviceCode,
          id: request.id,
          requesterEmail: request.requesterEmail,
          siteName: request.siteName,
          status: request.status,
          tank:
            sensorReference.currentCm === null
              ? null
              : {
                  currentCm: sensorReference.currentCm,
                  diameterCm: request.diameterCm,
                  heightCm: request.heightCm,
                  tankShape: request.tankShape,
                  waitingCm: sensorReference.waitingCm,
                },
        }}
      >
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
                  // Yang dipakai FTM sekarang, bukan yang menunggu di paket.
                  value: withUnit(
                    sensorReference.currentCm ?? request.sensorMountHeightCm,
                    "cm",
                  ),
                },
                {
                  label: "Batas rendah dan kritis",
                  value: `${formatNumber(request.lowLevelPercent, 0)}% dan ${formatNumber(request.criticalLevelPercent, 0)}%`,
                },
                {
                  label: "Beban lokasi",
                  value: withUnit(
                    request.loadValue,
                    LOAD_UNIT_LABELS[request.loadUnit],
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
                      <ExternalLink aria-hidden="true" className="size-3.5" />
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
      </RequestActions>
    </DashboardPage>
  );
}

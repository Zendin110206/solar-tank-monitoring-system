"use client";

import { X } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";

import type {
  DeviceRequestStatus,
  MonitoringDeviceRequest,
  MonitoringFirmwareTemplate,
  MonitoringHardwareProfile,
  TankShape,
} from "@/features/monitoring/types/monitoring";
import { formatCoordinatePair } from "@/features/monitoring/domain/number";
import type { DeviceFirmwareStatus } from "@/features/devices/domain/firmware-catalog";
import { checkSensorReference } from "@/features/devices/domain/sensor-reference";
import {
  ApproveDeviceRequestForm,
  CleanupDeviceRequestForm,
  PrepareFirmwareChangeForm,
  ReissueDevicePackageForm,
  RejectDeviceRequestForm,
  ResendDevicePackageForm,
  RevokeDeviceProvisioningForm,
} from "./admin-device-request-controls";
import { formatDateTimeOrDash, formatNumber } from "@/lib/format";
import type {
  RemoteMaintenanceDeviceStatus,
  RemoteMaintenanceOverview,
} from "@/features/devices/domain/remote-maintenance";
import { RemoteMaintenanceSection } from "./remote-maintenance-section";
import { getDeviceRequestStatusClass } from "@/features/devices/components/device-request-status";

type AdminDeviceRequestsPanelProps = {
  csrfToken: string;
  filteredRequests: MonitoringDeviceRequest[];
  firmwareStatuses: DeviceFirmwareStatus[];
  firmwareTemplates: MonitoringFirmwareTemplate[];
  hardwareProfiles: MonitoringHardwareProfile[];
  isMysqlEnabled: boolean;
  remoteMaintenance: RemoteMaintenanceOverview | null;
  totalRequestCount: number;
};

const STATUS_LABELS: Record<DeviceRequestStatus, string> = {
  active: "Perangkat aktif",
  approved_package_ready: "Paket firmware siap",
  approved_waiting_package: "Disetujui, menunggu paket firmware",
  expired: "Kedaluwarsa",
  package_generation_failed: "Pembuatan paket gagal",
  pending_admin_review: "Menunggu admin",
  rejected: "Ditolak",
  revoked: "Dicabut",
  waiting_firmware_download: "Menunggu download firmware",
  waiting_first_valid_ping: "Menunggu perangkat online",
};

function formatOptionalNumber(value: number | null | undefined, suffix = "") {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return "-";
  }

  return `${formatNumber(value, 2)}${suffix}`;
}

function getTankShapeLabel(shape: TankShape) {
  return shape === "rectangular"
    ? "Tangki balok"
    : "Tangki silinder horizontal";
}

function getSupportedTankShapeLabel(
  shape: MonitoringHardwareProfile["supportedTankShape"],
) {
  if (shape === "any") {
    return "Semua tipe tangki";
  }

  return getTankShapeLabel(shape);
}

function getSensorTypeLabel(
  sensorType: MonitoringDeviceRequest["deviceSensorType"],
) {
  return sensorType === "energy" ? "Sensor energy" : "Sensor fuel";
}

function getDimensionSummary(request: MonitoringDeviceRequest) {
  if (request.tankShape === "rectangular") {
    return `${formatOptionalNumber(request.lengthCm, " cm")} × ${formatOptionalNumber(
      request.widthCm,
      " cm",
    )} × ${formatOptionalNumber(request.heightCm, " cm")}`;
  }

  return `Panjang ${formatOptionalNumber(request.lengthCm, " cm")} · diameter ${formatOptionalNumber(
    request.diameterCm,
    " cm",
  )}`;
}

function getCoordinateSummary(request: MonitoringDeviceRequest) {
  if (
    typeof request.latitude !== "number" ||
    typeof request.longitude !== "number"
  ) {
    return "-";
  }

  return formatCoordinatePair(request.latitude, request.longitude);
}

// Acuan sensor selalu diperiksa ulang di sini, jadi pengajuan dan perangkat yang
// disimpan sebelum aturannya ada juga mendapat peringatan.
function getReviewNotes(request: MonitoringDeviceRequest): string[] {
  const sensorReference = checkSensorReference(request);
  const storedNotes = request.validationWarnings
    .filter((warning) => warning.field !== "sensorMountHeightCm")
    .map((warning) => warning.message);

  return sensorReference.status === "ok"
    ? storedNotes
    : [sensorReference.message, ...storedNotes];
}

function DetailItem({
  children,
  label,
  note,
}: {
  children: ReactNode;
  label: string;
  note?: string;
}) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-3">
      <dt className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
        {label}
      </dt>
      <dd className="mt-1 text-sm font-semibold text-zinc-950">{children}</dd>
      {note ? (
        <p className="mt-1 text-xs leading-5 text-zinc-500">{note}</p>
      ) : null}
    </div>
  );
}

function RequestStatusBadge({ status }: { status: DeviceRequestStatus }) {
  return (
    <span
      className={`inline-flex w-fit items-center rounded-full px-3 py-1 text-xs font-semibold ring-1 ${getDeviceRequestStatusClass(
        status,
      )}`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

// Versi lain dari keluarga firmware yang sama dengan firmware pengajuan ini
// (pin dan sensor sama), untuk pilihan admin.
function getFirmwareChoices(
  request: MonitoringDeviceRequest,
  firmwareTemplates: MonitoringFirmwareTemplate[],
): MonitoringFirmwareTemplate[] {
  const current = firmwareTemplates.find(
    (template) => template.id === request.firmwareTemplateId,
  );

  if (!current) {
    return [];
  }

  return firmwareTemplates.filter(
    (template) => template.templateKey === current.templateKey,
  );
}

function getInstalledFirmwareLabel(status: DeviceFirmwareStatus | undefined) {
  return status?.installedVersion
    ? `Firmware ${status.installedVersion}`
    : "Belum terpasang";
}

function getPendingFirmwareNote(status: DeviceFirmwareStatus | undefined) {
  const pending = status?.pendingChange;

  if (!pending) {
    return undefined;
  }

  return `Paket ganti ke firmware ${pending.firmwareVersion} ${
    pending.downloaded ? "sudah diunduh" : "belum diunduh"
  }, menunggu kiriman pertama dari alat.`;
}

function RequestDetailModal({
  csrfToken,
  firmwareStatus,
  firmwareTemplates,
  maintenanceStatus,
  onClose,
  profile,
  remoteMaintenance,
  request,
}: {
  csrfToken: string;
  firmwareStatus: DeviceFirmwareStatus | undefined;
  firmwareTemplates: MonitoringFirmwareTemplate[];
  maintenanceStatus: RemoteMaintenanceDeviceStatus | undefined;
  onClose: () => void;
  profile: MonitoringHardwareProfile | undefined;
  remoteMaintenance: RemoteMaintenanceOverview | null;
  request: MonitoringDeviceRequest;
}) {
  const reviewNotes = getReviewNotes(request);
  const canReview = request.status === "pending_admin_review";
  const canResend =
    request.status === "approved_package_ready" ||
    request.status === "waiting_firmware_download" ||
    request.status === "waiting_first_valid_ping";
  const canReissue =
    request.status === "approved_package_ready" ||
    request.status === "waiting_firmware_download" ||
    request.status === "waiting_first_valid_ping" ||
    request.status === "expired" ||
    request.status === "package_generation_failed";
  const canRevoke =
    request.status !== "pending_admin_review" &&
    request.status !== "rejected" &&
    request.status !== "revoked";

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-zinc-950/40 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      role="presentation"
    >
      <section
        aria-modal="true"
        className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-zinc-950/10"
        role="dialog"
        style={{
          animation:
            "login-shell-enter 180ms cubic-bezier(0.22, 1, 0.36, 1) both",
        }}
      >
        {/* Modal header */}
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-zinc-200 px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <RequestStatusBadge status={request.status} />
              <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-semibold text-zinc-600">
                {request.requestCode}
              </span>
            </div>
            <h3 className="mt-3 truncate text-2xl font-semibold text-zinc-950">
              {request.siteName}
            </h3>
            <p className="mt-1 text-sm text-zinc-500">
              Diajukan {formatDateTimeOrDash(request.createdAt)} oleh{" "}
              {request.requesterEmail}
            </p>
          </div>
          <button
            aria-label="Tutup detail pengajuan"
            className="grid size-10 shrink-0 place-items-center rounded-full border border-zinc-200 bg-white text-zinc-500 transition hover:bg-zinc-50 hover:text-zinc-950 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-zinc-600/15"
            onClick={onClose}
            type="button"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto bg-zinc-50/70 px-5 py-4">
          <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
            {/* Modal detail fields */}
            <div className="grid gap-4">
              {reviewNotes.length > 0 ? (
                <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <p className="text-sm font-semibold text-amber-900">
                    Catatan validasi
                  </p>
                  <ul className="mt-2 grid gap-2 text-sm leading-6 text-amber-800">
                    {reviewNotes.map((note) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>
                </section>
              ) : null}

              <section className="rounded-xl border border-zinc-200 bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-red-600">
                  Data lokasi
                </p>
                <dl className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  <DetailItem label="Nama STO">{request.siteName}</DetailItem>
                  <DetailItem label="Kode STO">{request.siteCode}</DetailItem>
                  <DetailItem label="Regional">
                    {request.regionalLabel}
                  </DetailItem>
                  <DetailItem label="Wilayah">
                    {request.wilayahLabel}
                  </DetailItem>
                  <DetailItem label="Area">{request.areaLabel}</DetailItem>
                  <DetailItem label="Kode device">
                    {request.deviceCode}
                  </DetailItem>
                  <DetailItem label="Label device">
                    {request.deviceLabel}
                  </DetailItem>
                  <DetailItem label="Koordinat">
                    {getCoordinateSummary(request)}
                  </DetailItem>
                </dl>
              </section>

              <section className="rounded-xl border border-zinc-200 bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-red-600">
                  Spesifikasi tangki
                </p>
                <dl className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  <DetailItem label="Bentuk tangki">
                    {getTankShapeLabel(request.tankShape)}
                  </DetailItem>
                  <DetailItem label="Kapasitas">
                    {formatOptionalNumber(request.capacityLiter, " L")}
                  </DetailItem>
                  <DetailItem label="Dimensi">
                    {getDimensionSummary(request)}
                  </DetailItem>
                  <DetailItem label="Jarak sensor ke garis penuh">
                    {formatOptionalNumber(request.sensorMountHeightCm, " cm")}
                  </DetailItem>
                  <DetailItem label="Low level">
                    {formatOptionalNumber(request.lowLevelPercent, "%")}
                  </DetailItem>
                  <DetailItem label="Critical level">
                    {formatOptionalNumber(request.criticalLevelPercent, "%")}
                  </DetailItem>
                </dl>
              </section>

              <section className="rounded-xl border border-zinc-200 bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-red-600">
                  Operasional
                </p>
                <dl className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  <DetailItem label="Mode sensor">
                    {getSensorTypeLabel(request.deviceSensorType)}
                  </DetailItem>
                  <DetailItem label="Beban lokasi">
                    {formatOptionalNumber(
                      request.loadValue,
                      ` ${request.loadUnit.toUpperCase()}`,
                    )}
                  </DetailItem>
                  <DetailItem label="Diesel engine">
                    {formatOptionalNumber(
                      request.dieselEngineCapacityKva,
                      " kVA",
                    )}
                  </DetailItem>
                  <DetailItem label="Cos phi">
                    {formatOptionalNumber(request.cosPhi)}
                  </DetailItem>
                  <DetailItem label="Konsumsi hitung">
                    {formatOptionalNumber(
                      request.consumptionLiterPerHour,
                      " L/jam",
                    )}
                  </DetailItem>
                  <DetailItem label="Ditinjau">
                    {formatDateTimeOrDash(request.adminReviewedAt)}
                  </DetailItem>
                </dl>
              </section>

              <section className="rounded-xl border border-zinc-200 bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-red-600">
                  Profil hardware
                </p>
                <dl className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  <DetailItem label="Nama profil">
                    {profile?.name ?? "Profil hardware tidak ditemukan"}
                  </DetailItem>
                  <DetailItem label="Kode profil">
                    {profile?.code ?? "-"}
                  </DetailItem>
                  <DetailItem label="Board">
                    {profile?.boardLabel ?? "-"}
                  </DetailItem>
                  <DetailItem label="Pin trigger">
                    {profile?.triggerPin ?? "-"}
                  </DetailItem>
                  <DetailItem label="Pin echo">
                    {profile?.echoPin ?? "-"}
                  </DetailItem>
                  <DetailItem label="Dukungan tangki">
                    {profile
                      ? getSupportedTankShapeLabel(profile.supportedTankShape)
                      : "-"}
                  </DetailItem>
                  <DetailItem
                    label="Firmware terpasang"
                    note={getPendingFirmwareNote(firmwareStatus)}
                  >
                    {getInstalledFirmwareLabel(firmwareStatus)}
                  </DetailItem>
                </dl>
              </section>

              {request.status === "active" ? (
                <RemoteMaintenanceSection
                  csrfToken={csrfToken}
                  overview={remoteMaintenance}
                  status={maintenanceStatus}
                />
              ) : null}

              {request.rejectionReason ? (
                <section className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-700">
                  <p className="font-semibold text-red-800">Alasan penolakan</p>
                  <p className="mt-1">{request.rejectionReason}</p>
                </section>
              ) : null}
            </div>

            {/* Modal action panel */}
            <aside className="grid content-start gap-3">
              <section className="rounded-xl border border-zinc-200 bg-white p-4">
                <p className="text-sm font-semibold text-zinc-950">
                  Aksi pengajuan
                </p>
                <p className="mt-1 text-xs leading-5 text-zinc-500">
                  Semua keputusan admin tetap memakai server action yang sama
                  seperti sebelumnya.
                </p>
                <div className="mt-4 grid gap-2">
                  {canReview ? (
                    <>
                      <ApproveDeviceRequestForm
                        csrfToken={csrfToken}
                        defaultFirmwareTemplateId={request.firmwareTemplateId}
                        firmwareChoices={getFirmwareChoices(
                          request,
                          firmwareTemplates,
                        )}
                        requestId={request.id}
                      />
                      <RejectDeviceRequestForm
                        csrfToken={csrfToken}
                        requestId={request.id}
                      />
                    </>
                  ) : canResend || canReissue || canRevoke ? (
                    <>
                      {canResend ? (
                        <ResendDevicePackageForm
                          csrfToken={csrfToken}
                          requestId={request.id}
                        />
                      ) : null}
                      {canReissue ? (
                        <ReissueDevicePackageForm
                          csrfToken={csrfToken}
                          requestId={request.id}
                        />
                      ) : null}
                      {request.status === "active" ? (
                        <PrepareFirmwareChangeForm
                          csrfToken={csrfToken}
                          defaultFirmwareTemplateId={request.firmwareTemplateId}
                          firmwareChoices={getFirmwareChoices(
                            request,
                            firmwareTemplates,
                          )}
                          requestId={request.id}
                        />
                      ) : null}
                      {canRevoke ? (
                        <RevokeDeviceProvisioningForm
                          csrfToken={csrfToken}
                          requestId={request.id}
                        />
                      ) : null}
                    </>
                  ) : (
                    <p className="rounded-lg bg-zinc-50 p-3 text-sm leading-6 text-zinc-500 ring-1 ring-zinc-200">
                      Pengajuan ini sudah diproses dan tidak punya aksi tinjauan
                      lanjutan.
                    </p>
                  )}
                </div>
              </section>

              <section className="rounded-xl border border-red-100 bg-white p-4">
                <p className="text-sm font-semibold text-red-700">
                  Bersihkan data pengajuan
                </p>
                <p className="mt-1 text-xs leading-5 text-zinc-500">
                  Gunakan hanya jika data pengajuan ini perlu dihapus dari
                  sistem.
                </p>
                <div className="mt-3">
                  <CleanupDeviceRequestForm
                    csrfToken={csrfToken}
                    requestId={request.id}
                    requestLabel={request.requestCode}
                  />
                </div>
              </section>
            </aside>
          </div>
        </div>
      </section>
    </div>
  );
}

export function AdminDeviceRequestsPanel({
  csrfToken,
  filteredRequests,
  firmwareStatuses,
  firmwareTemplates,
  hardwareProfiles,
  isMysqlEnabled,
  remoteMaintenance,
  totalRequestCount,
}: AdminDeviceRequestsPanelProps) {
  const maintenanceByRequestId = useMemo(
    () =>
      new Map(
        (remoteMaintenance?.devices ?? []).map((item) => [
          item.requestId,
          item,
        ]),
      ),
    [remoteMaintenance],
  );
  const [activeRequestId, setActiveRequestId] = useState<string | null>(null);
  const firmwareByRequestId = useMemo(
    () => new Map(firmwareStatuses.map((status) => [status.requestId, status])),
    [firmwareStatuses],
  );
  const profileById = useMemo(
    () => new Map(hardwareProfiles.map((profile) => [profile.id, profile])),
    [hardwareProfiles],
  );
  const activeRequest =
    filteredRequests.find((request) => request.id === activeRequestId) ?? null;

  useEffect(() => {
    if (!activeRequestId) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveRequestId(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeRequestId]);

  return (
    <section className="flex flex-col rounded-lg border border-zinc-200 bg-white shadow-sm lg:min-h-0 lg:flex-1 lg:overflow-hidden">
      {/* Compact request list */}
      <div className="flex shrink-0 flex-col gap-2 border-b border-zinc-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-red-600">
            Daftar pengajuan
          </p>
          <h2 className="mt-1 text-lg font-semibold text-zinc-950">
            Perangkat yang perlu ditinjau
          </h2>
        </div>
        <span className="w-fit rounded-full bg-zinc-50 px-3 py-1 text-xs font-semibold text-zinc-600 ring-1 ring-zinc-200">
          {filteredRequests.length} dari {totalRequestCount} pengajuan
        </span>
      </div>

      <div className="lg:min-h-0 lg:flex-1 lg:overflow-hidden">
        {!isMysqlEnabled ? (
          <div className="grid h-full place-items-center p-6 text-center text-sm leading-6 text-zinc-500">
            Tinjauan pengajuan perangkat memerlukan storage MySQL.
          </div>
        ) : totalRequestCount === 0 ? (
          <div className="grid h-full place-items-center p-6 text-center text-sm leading-6 text-zinc-500">
            Belum ada pengajuan perangkat.
          </div>
        ) : filteredRequests.length === 0 ? (
          <div className="grid h-full place-items-center p-6 text-center text-sm leading-6 text-zinc-500">
            Tidak ada pengajuan yang cocok dengan filter ini.
          </div>
        ) : (
          <div className="overflow-x-auto px-3 pb-3 lg:h-full lg:overflow-auto">
            <table className="min-w-[860px] w-full border-separate border-spacing-y-2">
              <thead className="sticky top-0 z-10 bg-white">
                <tr className="text-left text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-400">
                  <th className="px-3 py-3">Nama STO</th>
                  <th className="px-3 py-3">Nama/Email Pengaju</th>
                  <th className="px-3 py-3">Status Pengajuan</th>
                  <th className="px-3 py-3">Tanggal</th>
                  <th className="px-3 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredRequests.map((request) => (
                  <tr
                    className="group rounded-lg bg-zinc-50/70 text-sm transition hover:bg-blue-50/60"
                    key={request.id}
                  >
                    <td className="rounded-l-lg border-y border-l border-zinc-200 px-3 py-3">
                      <p className="font-semibold text-zinc-950">
                        {request.siteName}
                      </p>
                      <p className="mt-1 text-xs text-zinc-500">
                        {request.siteCode} / {request.regionalLabel} /{" "}
                        {request.wilayahLabel}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-500">
                        Area {request.areaLabel}
                      </p>
                    </td>
                    <td className="border-y border-zinc-200 px-3 py-3">
                      <p className="font-semibold text-zinc-800">
                        {request.requesterEmail}
                      </p>
                      <p className="mt-1 text-xs text-zinc-500">
                        User ID: {request.requesterUserId}
                      </p>
                    </td>
                    <td className="border-y border-zinc-200 px-3 py-3">
                      <RequestStatusBadge status={request.status} />
                      {firmwareByRequestId.get(request.id)?.installedVersion ? (
                        <p className="mt-1 text-xs text-zinc-500">
                          {getInstalledFirmwareLabel(
                            firmwareByRequestId.get(request.id),
                          )}
                          {firmwareByRequestId.get(request.id)?.pendingChange
                            ? " · paket ganti firmware menunggu"
                            : ""}
                        </p>
                      ) : null}
                    </td>
                    <td className="border-y border-zinc-200 px-3 py-3 text-zinc-600">
                      {formatDateTimeOrDash(request.createdAt)}
                    </td>
                    <td className="rounded-r-lg border-y border-r border-zinc-200 px-3 py-3 text-right">
                      <button
                        className="inline-flex h-9 items-center justify-center rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white shadow-lg shadow-blue-600/15 transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-600/20"
                        onClick={() => setActiveRequestId(request.id)}
                        type="button"
                      >
                        Tinjau
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {activeRequest ? (
        <RequestDetailModal
          csrfToken={csrfToken}
          firmwareStatus={firmwareByRequestId.get(activeRequest.id)}
          firmwareTemplates={firmwareTemplates}
          maintenanceStatus={maintenanceByRequestId.get(activeRequest.id)}
          onClose={() => setActiveRequestId(null)}
          profile={profileById.get(activeRequest.hardwareProfileId)}
          remoteMaintenance={remoteMaintenance}
          request={activeRequest}
        />
      ) : null}
    </section>
  );
}

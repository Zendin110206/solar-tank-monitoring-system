"use client";

import {
  Ban,
  Check,
  Copy,
  Download,
  LoaderCircle,
  PackagePlus,
  RotateCw,
  Send,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useCallback, useState } from "react";

import {
  AdminConfirmationDialog,
  type AdminConfirmationContent,
} from "../../../_components/admin-confirmation-dialog";
import {
  FloatingResult,
  IDLE_RESULT,
  type Report,
  useReportedAction,
} from "../../../_components/reported-action";
import { ActionMenu, type ActionMenuItem } from "@/components/ui/action-menu";
import {
  APPROVE_BUTTON_CLASS,
  PRIMARY_BUTTON_CLASS,
  REJECT_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "@/components/ui/button-class";
import { Card, CardTitle } from "@/components/ui/card";
import { FIELD_CLASS } from "@/components/ui/field-class";
import { keepInputs } from "@/components/ui/form-action";
import { CLEANUP_SINGLE_CONFIRMATION } from "@/features/devices/domain/device-request-constants";
import type {
  DeviceFirmwareStatus,
  DownloadableDevicePackage,
} from "@/features/devices/domain/firmware-catalog";
import type {
  DeviceRequestStatus,
  MonitoringFirmwareTemplate,
} from "@/features/monitoring/types/monitoring";
import { formatNumber } from "@/lib/format";
import {
  approveDeviceRequestAction,
  cleanupDeviceRequestsAction,
  prepareFirmwareChangePackageAction,
  rejectDeviceRequestAction,
  reissueDevicePackageAction,
  resendDevicePackageAction,
  revokeDeviceProvisioningAction,
  type DeviceRequestAdminActionState,
} from "../../actions";
import { savePackage } from "./save-package";
import {
  SensorReferenceField,
  type TankForSensorReference,
} from "./sensor-reference-field";

const IDLE: DeviceRequestAdminActionState = IDLE_RESULT;

type ReportRequest = Report<DeviceRequestAdminActionState>;

export type RequestForActions = {
  deviceCode: string;
  id: string;
  requesterEmail: string;
  siteName: string;
  status: DeviceRequestStatus;
  // Ukuran dan jarak sensor tangkinya, untuk membetulkan jarak sensor alat yang
  // aktif. null bila backend belum mengirimnya (versi sebelumnya).
  tank: TankForSensorReference | null;
};

type NewestFirmware = MonitoringFirmwareTemplate | null;

function HiddenFields({
  csrfToken,
  firmware = null,
  requestId,
}: {
  csrfToken: string;
  // Firmware untuk aksi yang membuat paket.
  firmware?: NewestFirmware;
  requestId: string;
}) {
  return (
    <>
      <input name="csrfToken" type="hidden" value={csrfToken} />
      <input name="requestId" type="hidden" value={requestId} />
      {firmware ? (
        <input name="firmwareTemplateId" type="hidden" value={firmware.id} />
      ) : null}
    </>
  );
}

function CopyDownloadLink({ url }: { url: string }) {
  const [isCopied, setIsCopied] = useState(false);

  return (
    <button
      className="mt-2 inline-flex items-center gap-2 rounded font-semibold underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700/40"
      onClick={() =>
        void navigator.clipboard.writeText(url).then(() => setIsCopied(true))
      }
      type="button"
    >
      <Copy aria-hidden="true" className="size-4" />
      {isCopied ? "Tautan tersalin" : "Salin tautan untuk teknisi"}
    </button>
  );
}

function DecisionCard({
  children,
  csrfToken,
  newestFirmware,
  report,
  request,
}: {
  children: ReactNode;
  csrfToken: string;
  newestFirmware: NewestFirmware;
  report: ReportRequest;
  request: RequestForActions;
}) {
  const [, approve, isApproving] = useReportedAction(
    approveDeviceRequestAction,
    report,
  );
  const [, reject, isRejecting] = useReportedAction(
    rejectDeviceRequestAction,
    report,
  );
  const isBusy = isApproving || isRejecting;

  return (
    <Card className="min-w-0">
      <CardTitle action={children}>Keputusan</CardTitle>
      <form className="mt-4 grid gap-4" onSubmit={keepInputs(approve)}>
        <HiddenFields
          csrfToken={csrfToken}
          firmware={newestFirmware}
          requestId={request.id}
        />
        <button
          className={APPROVE_BUTTON_CLASS}
          disabled={isBusy}
          type="submit"
        >
          {isApproving ? (
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          ) : (
            <Check aria-hidden="true" className="size-4" />
          )}
          {isApproving ? "Membuat paket..." : "Setujui"}
        </button>
        <p className="break-words text-sm leading-6 text-zinc-500">
          FTM membuat paket firmware{" "}
          {newestFirmware ? `${newestFirmware.version} ` : ""}
          berisi kunci alat, lalu mengirim tautannya ke{" "}
          <span className="font-medium text-zinc-700">
            {request.requesterEmail}
          </span>
          .
        </p>
      </form>
      <details className="mt-4 border-t border-zinc-100 pt-4">
        <summary className="cursor-pointer rounded text-sm font-semibold text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700/30">
          Tolak pengajuan
        </summary>
        <form className="mt-3 grid gap-3" onSubmit={keepInputs(reject)}>
          <HiddenFields csrfToken={csrfToken} requestId={request.id} />
          <label className="grid gap-1.5 text-sm font-medium text-zinc-900">
            Alasan untuk pengaju
            <textarea
              className={`${FIELD_CLASS} h-auto min-h-24 py-2.5 leading-6`}
              maxLength={1000}
              name="rejectionReason"
              placeholder="Contoh: ukuran tangki belum cocok, ukur lagi panjangnya."
              required
            />
          </label>
          <button
            className={REJECT_BUTTON_CLASS}
            disabled={isBusy}
            type="submit"
          >
            {isRejecting ? "Menolak..." : "Tolak"}
          </button>
        </form>
      </details>
    </Card>
  );
}

const PACKAGE_STATE_TEXT: Record<DownloadableDevicePackage["state"], string> = {
  downloaded:
    "Sudah diunduh. Berikutnya teknisi memasangnya di alat, lalu alat mengirim untuk pertama kali.",
  installed: "Terpasang di alat.",
  ready: "Belum diunduh siapa pun.",
};

// Paket yang bisa diunduh sekarang: namanya, keadaannya, dan tombolnya.
function PackageDownload({
  children,
  csrfToken,
  devicePackage,
  note,
  report,
  requestId,
}: {
  children?: ReactNode;
  csrfToken: string;
  devicePackage: DownloadableDevicePackage;
  note?: string;
  report: ReportRequest;
  requestId: string;
}) {
  const router = useRouter();
  const [isDownloading, setIsDownloading] = useState(false);

  async function download() {
    setIsDownloading(true);
    const problem = await savePackage({ csrfToken, requestId });
    setIsDownloading(false);

    if (problem) {
      report({ message: problem, status: "error" });
    } else {
      router.refresh();
    }
  }

  return (
    <>
      <p className="mt-4 font-semibold text-zinc-950">
        Paket firmware {devicePackage.firmwareVersion}
      </p>
      <p className="mt-0.5 break-all text-xs text-zinc-500">
        {devicePackage.filename}
      </p>
      <p className="mt-2 text-sm leading-6 text-zinc-600">
        {PACKAGE_STATE_TEXT[devicePackage.state]}
      </p>
      {note ? (
        <p className="mt-2 text-sm leading-6 text-zinc-600">{note}</p>
      ) : null}
      <div className="mt-4 grid gap-2">
        <button
          className={PRIMARY_BUTTON_CLASS}
          disabled={isDownloading}
          onClick={() => void download()}
          type="button"
        >
          {isDownloading ? (
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          ) : (
            <Download aria-hidden="true" className="size-4" />
          )}
          {isDownloading ? "Mengunduh..." : "Unduh paket"}
        </button>
        {children}
      </div>
      <p className="mt-3 text-xs leading-5 text-zinc-500">
        Paketnya memuat kunci alat ini. Berikan hanya kepada teknisi yang
        memasangnya.
      </p>
    </>
  );
}

// Alat yang belum aktif: paket pertamanya.
function PackageCard({
  canResend,
  children,
  csrfToken,
  devicePackage,
  report,
  request,
}: {
  canResend: boolean;
  children: ReactNode;
  csrfToken: string;
  devicePackage: DownloadableDevicePackage | null;
  report: ReportRequest;
  request: RequestForActions;
}) {
  const [, resend, isResending] = useReportedAction(
    resendDevicePackageAction,
    report,
  );

  return (
    <Card className="min-w-0">
      <CardTitle action={children}>Paket untuk alat</CardTitle>
      {devicePackage ? (
        <PackageDownload
          csrfToken={csrfToken}
          devicePackage={devicePackage}
          report={report}
          requestId={request.id}
        >
          {canResend ? (
            <form action={resend} className="grid">
              <HiddenFields csrfToken={csrfToken} requestId={request.id} />
              <button
                className={SECONDARY_BUTTON_CLASS}
                disabled={isResending}
                type="submit"
              >
                <Send aria-hidden="true" className="size-4" />
                {isResending ? "Mengirim..." : "Kirim ulang ke pengaju"}
              </button>
            </form>
          ) : null}
        </PackageDownload>
      ) : (
        <p className="mt-4 text-sm leading-6 text-zinc-600">
          Tidak ada paket yang bisa diunduh untuk pengajuan ini.
        </p>
      )}
    </Card>
  );
}

// Alat yang aktif: satu tempat untuk firmware yang terpasang dan paket berikutnya,
// yang selalu firmware terbaru. Paket yang sudah terpasang tidak ditawarkan lagi:
// alat yang diganti atau harus diprogram ulang mendapat paket baru.
function FirmwareCard({
  children,
  csrfToken,
  installedVersion,
  newestFirmware,
  report,
  request,
  waitingPackage,
}: {
  children: ReactNode;
  csrfToken: string;
  installedVersion: string | null;
  newestFirmware: NewestFirmware;
  report: ReportRequest;
  request: RequestForActions;
  waitingPackage: DownloadableDevicePackage | null;
}) {
  const [, prepare, isPreparing] = useReportedAction(
    prepareFirmwareChangePackageAction,
    report,
  );
  const isNewest =
    newestFirmware !== null && newestFirmware.version === installedVersion;
  const { tank } = request;
  const waitingReferenceNote =
    tank && tank.waitingCm !== null && tank.waitingCm !== tank.currentCm
      ? `Jarak sensor di paket ini ${formatNumber(tank.waitingCm, 2)} cm. FTM tetap memakai ${formatNumber(tank.currentCm, 2)} cm sampai alat mengirim dengan firmware barunya.`
      : undefined;

  return (
    <Card className="min-w-0">
      <CardTitle action={children}>Firmware alat</CardTitle>
      {installedVersion ? (
        <p className="mt-4 text-sm text-zinc-600">
          Terpasang di alat:{" "}
          <span className="font-semibold text-zinc-950">
            firmware {installedVersion}
          </span>
          {isNewest ? ", versi terbaru" : null}
        </p>
      ) : null}
      {waitingPackage ? (
        <PackageDownload
          csrfToken={csrfToken}
          devicePackage={waitingPackage}
          note={waitingReferenceNote}
          report={report}
          requestId={request.id}
        />
      ) : newestFirmware ? (
        <form className="mt-4 grid gap-3" onSubmit={keepInputs(prepare)}>
          <HiddenFields
            csrfToken={csrfToken}
            firmware={newestFirmware}
            requestId={request.id}
          />
          {tank ? (
            <SensorReferenceField key={tank.currentCm} tank={tank} />
          ) : null}
          <button
            className={isNewest ? SECONDARY_BUTTON_CLASS : PRIMARY_BUTTON_CLASS}
            disabled={isPreparing}
            type="submit"
          >
            {isPreparing ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-4 animate-spin"
              />
            ) : (
              <PackagePlus aria-hidden="true" className="size-4" />
            )}
            {isPreparing
              ? "Menyiapkan..."
              : `Siapkan paket firmware ${newestFirmware.version}`}
          </button>
          <p className="text-sm leading-6 text-zinc-500">
            {isNewest
              ? "Siapkan paket lagi hanya bila alatnya diganti, harus diprogram ulang, atau jarak sensornya berubah."
              : "Sesudah disiapkan, paketnya diunduh di kartu ini. Riwayat tangki tetap, dan alat tetap mengirim seperti biasa sampai firmware barunya terpasang."}
          </p>
        </form>
      ) : null}
    </Card>
  );
}

type OtherAction = "cleanup" | "reissue" | "revoke";

// Aksi yang jarang dipakai atau berisiko: di menu titik tiga, masing-masing dengan
// pertanyaan dulu.
function OtherActions({
  csrfToken,
  hasWaitingPackage,
  newestFirmware,
  report,
  request,
}: {
  csrfToken: string;
  hasWaitingPackage: boolean;
  newestFirmware: NewestFirmware;
  report: ReportRequest;
  request: RequestForActions;
}) {
  const [open, setOpen] = useState<OtherAction | null>(null);
  const [typedCode, setTypedCode] = useState("");
  const { status } = request;
  // Alat aktif mendapat paket ganti firmware, supaya kunci lamanya tetap berlaku.
  const [, reissue, isReissuing] = useReportedAction(
    status === "active"
      ? prepareFirmwareChangePackageAction
      : reissueDevicePackageAction,
    report,
  );
  const [, revoke, isRevoking] = useReportedAction(
    revokeDeviceProvisioningAction,
    report,
  );
  const [, cleanup, isCleaning] = useReportedAction(
    cleanupDeviceRequestsAction,
    report,
  );
  const canRevoke =
    status !== "pending_admin_review" &&
    status !== "rejected" &&
    status !== "revoked";
  const canReissue = canRevoke && (status !== "active" || hasWaitingPackage);
  // Menghapus alat yang sudah aktif ikut menghapus riwayat isinya.
  const mustTypeCode = status === "active";
  const items: ActionMenuItem[] = [
    ...(canReissue
      ? [
          {
            icon: <RotateCw aria-hidden="true" className="size-4" />,
            label: "Buat ulang paket",
            onSelect: () => setOpen("reissue"),
          },
        ]
      : []),
    ...(canRevoke
      ? [
          {
            icon: <Ban aria-hidden="true" className="size-4" />,
            isDangerous: true,
            label: "Cabut akses alat",
            onSelect: () => setOpen("revoke"),
          },
        ]
      : []),
    {
      icon: <Trash2 aria-hidden="true" className="size-4" />,
      isDangerous: true,
      label: "Hapus data pengajuan",
      onSelect: () => {
        setTypedCode("");
        setOpen("cleanup");
      },
    },
  ];
  const dialogs: Record<
    OtherAction,
    {
      action: (formData: FormData) => void;
      content: AdminConfirmationContent;
      icon: ReactNode;
      pending: boolean;
    }
  > = {
    cleanup: {
      action: cleanup,
      content: {
        confirmLabel: "Ya, hapus data",
        description: mustTypeCode
          ? "Pengajuan, paket, alat, dan seluruh riwayat isi tangkinya dihapus dan tidak bisa dikembalikan."
          : "Pengajuan dan paketnya dihapus dan tidak bisa dikembalikan. Alat dan lokasinya ikut dihapus bila tidak dipakai data lain.",
        subject: request.siteName,
        title: "Hapus data pengajuan ini?",
        tone: "danger",
      },
      icon: <Trash2 aria-hidden="true" className="size-4" />,
      pending: isCleaning,
    },
    reissue: {
      action: reissue,
      content: {
        confirmLabel: "Ya, buat ulang",
        description:
          "Paket yang sudah dibuat langsung tidak berlaku. Bila paket itu sudah telanjur dipasang, alatnya harus diprogram lagi dengan paket yang baru.",
        subject: request.siteName,
        title: "Buat ulang paketnya?",
        tone: "warning",
      },
      icon: <RotateCw aria-hidden="true" className="size-4" />,
      pending: isReissuing,
    },
    revoke: {
      action: revoke,
      content: {
        confirmLabel: "Ya, cabut akses",
        description:
          "Mulai saat itu server menolak semua kiriman alat ini. Riwayatnya tetap tersimpan.",
        subject: request.siteName,
        title: "Cabut akses alat ini?",
        tone: "danger",
      },
      icon: <Ban aria-hidden="true" className="size-4" />,
      pending: isRevoking,
    },
  };
  const dialog = open ? dialogs[open] : null;

  return (
    <>
      <ActionMenu items={items} label="Tindakan lain" size="sm" />
      {dialog ? (
        <AdminConfirmationDialog
          confirmation={dialog.content}
          confirmDisabled={
            open === "cleanup" &&
            mustTypeCode &&
            typedCode.trim() !== request.deviceCode
          }
          confirmIcon={dialog.icon}
          formAction={(formData) => {
            setOpen(null);
            dialog.action(formData);
          }}
          onClose={() => setOpen(null)}
          pending={dialog.pending}
        >
          <HiddenFields
            csrfToken={csrfToken}
            firmware={open === "reissue" ? newestFirmware : null}
            requestId={request.id}
          />
          {open === "cleanup" ? (
            <>
              <input name="cleanupMode" type="hidden" value="single" />
              <input name="requestIds" type="hidden" value={request.id} />
              <input
                name="confirmation"
                type="hidden"
                value={CLEANUP_SINGLE_CONFIRMATION}
              />
              {mustTypeCode ? (
                <label className="mb-4 grid gap-1.5 text-sm text-zinc-700">
                  <span>
                    Ketik kode alat{" "}
                    <strong className="font-semibold text-zinc-950">
                      {request.deviceCode}
                    </strong>{" "}
                    untuk melanjutkan.
                  </span>
                  <input
                    autoComplete="off"
                    className={FIELD_CLASS}
                    onChange={(event) => setTypedCode(event.target.value)}
                    spellCheck={false}
                    value={typedCode}
                  />
                </label>
              ) : null}
            </>
          ) : null}
          {open === "reissue" && status === "active" && request.tank ? (
            <div className="mb-2">
              <SensorReferenceField tank={request.tank} />
            </div>
          ) : null}
        </AdminConfirmationDialog>
      ) : null}
    </>
  );
}

// Kisi halaman tinjau: dua kartu data (`children`) dan kartu keputusan, paket, atau
// firmware sama tinggi dalam satu baris. Di layar kecil kartu tindakannya paling atas.
export function RequestActions({
  children,
  csrfToken,
  firmware,
  maintenance,
  newestFirmware,
  request,
}: {
  children: ReactNode;
  csrfToken: string;
  firmware: DeviceFirmwareStatus | undefined;
  maintenance: ReactNode;
  newestFirmware: NewestFirmware;
  request: RequestForActions;
}) {
  const [result, setResult] = useState(IDLE);
  const closeResult = useCallback(() => setResult(IDLE), []);
  const devicePackage = firmware?.package ?? null;
  const waitingPackage =
    devicePackage?.state === "installed" ? null : devicePackage;
  const others = (
    <OtherActions
      csrfToken={csrfToken}
      hasWaitingPackage={waitingPackage !== null}
      newestFirmware={newestFirmware}
      report={setResult}
      request={request}
    />
  );

  return (
    <>
      <FloatingResult onClose={closeResult} result={result}>
        {result.downloadUrl ? (
          <CopyDownloadLink key={result.downloadUrl} url={result.downloadUrl} />
        ) : null}
      </FloatingResult>
      <div className="grid min-w-0 gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <div className="grid min-w-0 lg:col-span-2 xl:order-last xl:col-span-1">
          {request.status === "pending_admin_review" ? (
            <DecisionCard
              csrfToken={csrfToken}
              newestFirmware={newestFirmware}
              report={setResult}
              request={request}
            >
              {others}
            </DecisionCard>
          ) : request.status === "active" ? (
            <FirmwareCard
              csrfToken={csrfToken}
              installedVersion={firmware?.installedVersion ?? null}
              newestFirmware={newestFirmware}
              report={setResult}
              request={request}
              waitingPackage={waitingPackage}
            >
              {others}
            </FirmwareCard>
          ) : (
            <PackageCard
              canResend={
                request.status === "approved_package_ready" ||
                request.status === "waiting_firmware_download" ||
                request.status === "waiting_first_valid_ping"
              }
              csrfToken={csrfToken}
              devicePackage={devicePackage}
              report={setResult}
              request={request}
            >
              {others}
            </PackageCard>
          )}
        </div>
        {children}
      </div>
      {maintenance}
    </>
  );
}

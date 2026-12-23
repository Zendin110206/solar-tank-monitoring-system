"use client";

import {
  Ban,
  Check,
  Copy,
  Download,
  LoaderCircle,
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
import { SelectField } from "@/components/ui/select-field";
import { CLEANUP_SINGLE_CONFIRMATION } from "@/features/devices/domain/device-request-constants";
import type {
  DeviceFirmwareStatus,
  DownloadableDevicePackage,
} from "@/features/devices/domain/firmware-catalog";
import type {
  DeviceRequestStatus,
  MonitoringFirmwareTemplate,
} from "@/features/monitoring/types/monitoring";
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

const IDLE: DeviceRequestAdminActionState = IDLE_RESULT;

type ReportRequest = Report<DeviceRequestAdminActionState>;

export type RequestForActions = {
  deviceCode: string;
  firmwareTemplateId: string;
  id: string;
  requesterEmail: string;
  siteName: string;
  status: DeviceRequestStatus;
};

function HiddenFields({
  csrfToken,
  requestId,
}: {
  csrfToken: string;
  requestId: string;
}) {
  return (
    <>
      <input name="csrfToken" type="hidden" value={csrfToken} />
      <input name="requestId" type="hidden" value={requestId} />
    </>
  );
}

function FirmwareSelect({
  choices,
  defaultValue,
  label,
}: {
  choices: MonitoringFirmwareTemplate[];
  defaultValue: string;
  label: string;
}) {
  return (
    <label className="grid gap-1.5 text-sm font-medium text-zinc-900">
      {label}
      <SelectField
        className={FIELD_CLASS}
        defaultValue={defaultValue}
        name="firmwareTemplateId"
      >
        {choices.map((template) => (
          <option key={template.id} value={template.id}>
            Firmware {template.version}
          </option>
        ))}
      </SelectField>
    </label>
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
  firmwareChoices,
  report,
  request,
}: {
  children: ReactNode;
  csrfToken: string;
  firmwareChoices: MonitoringFirmwareTemplate[];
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
        <HiddenFields csrfToken={csrfToken} requestId={request.id} />
        {firmwareChoices.length > 1 ? (
          <FirmwareSelect
            choices={firmwareChoices}
            defaultValue={request.firmwareTemplateId}
            label="Firmware untuk alat ini"
          />
        ) : null}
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
          FTM membuat paket berisi kunci alat, lalu mengirim tautannya ke{" "}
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
  installed:
    "Terpasang di alat. Unduh lagi bila alatnya harus diprogram ulang atau diganti.",
  ready: "Belum diunduh siapa pun.",
};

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
  const router = useRouter();
  const [isDownloading, setIsDownloading] = useState(false);
  const [, resend, isResending] = useReportedAction(
    resendDevicePackageAction,
    report,
  );

  async function download() {
    setIsDownloading(true);
    const problem = await savePackage({ csrfToken, requestId: request.id });
    setIsDownloading(false);

    if (problem) {
      report({ message: problem, status: "error" });
    } else {
      router.refresh();
    }
  }

  return (
    <Card className="min-w-0">
      <CardTitle action={children}>Paket untuk alat</CardTitle>
      {devicePackage ? (
        <>
          <p className="mt-4 font-semibold text-zinc-950">
            Firmware {devicePackage.firmwareVersion}
          </p>
          <p className="mt-0.5 break-all text-xs text-zinc-500">
            {devicePackage.filename}
          </p>
          <p className="mt-2 text-sm leading-6 text-zinc-600">
            {PACKAGE_STATE_TEXT[devicePackage.state]}
          </p>
          <div className="mt-4 grid gap-2">
            <button
              className={
                devicePackage.state === "installed"
                  ? SECONDARY_BUTTON_CLASS
                  : PRIMARY_BUTTON_CLASS
              }
              disabled={isDownloading}
              onClick={() => void download()}
              type="button"
            >
              {isDownloading ? (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-4 animate-spin"
                />
              ) : (
                <Download aria-hidden="true" className="size-4" />
              )}
              {isDownloading ? "Mengunduh..." : "Unduh paket"}
            </button>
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
          </div>
          <p className="mt-3 text-xs leading-5 text-zinc-500">
            Paketnya memuat kunci alat ini. Berikan hanya kepada teknisi yang
            memasangnya.
          </p>
        </>
      ) : (
        <p className="mt-4 text-sm leading-6 text-zinc-600">
          Tidak ada paket yang bisa diunduh untuk pengajuan ini.
        </p>
      )}
    </Card>
  );
}

function FirmwareChangeCard({
  csrfToken,
  firmware,
  firmwareChoices,
  report,
  request,
}: {
  csrfToken: string;
  firmware: DeviceFirmwareStatus | undefined;
  firmwareChoices: MonitoringFirmwareTemplate[];
  report: ReportRequest;
  request: RequestForActions;
}) {
  const [isConfirming, setIsConfirming] = useState(false);
  const [, prepare, isPreparing] = useReportedAction(
    prepareFirmwareChangePackageAction,
    report,
  );
  // Bawaannya versi terbaru, bukan versi yang sedang terpasang.
  const [chosenId, setChosenId] = useState(
    () =>
      firmwareChoices.toSorted((first, second) =>
        second.version.localeCompare(first.version, "en", { numeric: true }),
      )[0]?.id ?? request.firmwareTemplateId,
  );

  return (
    <Card className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:items-center lg:gap-10">
      <CardTitle description="Alat, tangki, dan riwayatnya tetap. Alat yang sekarang tetap bisa mengirim sampai program barunya terpasang.">
        Ganti firmware
      </CardTitle>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="grid min-w-0 flex-1 gap-1.5 text-sm font-medium text-zinc-900">
          Firmware baru
          <SelectField
            className={FIELD_CLASS}
            onChange={(event) => setChosenId(event.target.value)}
            value={chosenId}
          >
            {firmwareChoices.map((template) => (
              <option key={template.id} value={template.id}>
                Firmware {template.version}
                {template.version === firmware?.installedVersion
                  ? " (terpasang)"
                  : ""}
              </option>
            ))}
          </SelectField>
        </label>
        <button
          className={SECONDARY_BUTTON_CLASS}
          disabled={isPreparing}
          onClick={() => setIsConfirming(true)}
          type="button"
        >
          <RotateCw aria-hidden="true" className="size-4" />
          {isPreparing ? "Menyiapkan..." : "Siapkan paket"}
        </button>
      </div>
      {isConfirming ? (
        <AdminConfirmationDialog
          confirmation={{
            confirmLabel: "Ya, siapkan paket",
            description:
              "Paket barunya memuat kunci baru. Kunci lama berlaku sampai alat mengirim pertama kali dengan firmware baru. Paket ganti firmware yang belum terpasang akan dicabut.",
            subject: request.siteName,
            title: "Siapkan paket ganti firmware?",
            tone: "warning",
          }}
          confirmIcon={<RotateCw aria-hidden="true" className="size-4" />}
          formAction={(formData) => {
            setIsConfirming(false);
            prepare(formData);
          }}
          onClose={() => setIsConfirming(false)}
          pending={isPreparing}
        >
          <HiddenFields csrfToken={csrfToken} requestId={request.id} />
          <input name="firmwareTemplateId" type="hidden" value={chosenId} />
        </AdminConfirmationDialog>
      ) : null}
    </Card>
  );
}

type OtherAction = "cleanup" | "reissue" | "revoke";

// Aksi yang jarang dipakai atau berisiko: di menu titik tiga, masing-masing dengan
// pertanyaan dulu.
function OtherActions({
  csrfToken,
  report,
  request,
}: {
  csrfToken: string;
  report: ReportRequest;
  request: RequestForActions;
}) {
  const [open, setOpen] = useState<OtherAction | null>(null);
  const [typedCode, setTypedCode] = useState("");
  const [, reissue, isReissuing] = useReportedAction(
    reissueDevicePackageAction,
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
  const { status } = request;
  const canReissue =
    status !== "pending_admin_review" &&
    status !== "rejected" &&
    status !== "revoked" &&
    status !== "active";
  const canRevoke =
    status !== "pending_admin_review" &&
    status !== "rejected" &&
    status !== "revoked";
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
          "Paket dan kunci yang lama langsung tidak berlaku. Bila paket lama sudah telanjur dipasang, alatnya harus diprogram lagi dengan paket yang baru.",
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
          <HiddenFields csrfToken={csrfToken} requestId={request.id} />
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
        </AdminConfirmationDialog>
      ) : null}
    </>
  );
}

// Kisi halaman tinjau: dua kartu data (`children`) dan kartu keputusan atau paket
// sama tinggi dalam satu baris. Di layar kecil kartu tindakannya paling atas.
export function RequestActions({
  children,
  csrfToken,
  firmware,
  firmwareChoices,
  maintenance,
  request,
}: {
  children: ReactNode;
  csrfToken: string;
  firmware: DeviceFirmwareStatus | undefined;
  firmwareChoices: MonitoringFirmwareTemplate[];
  maintenance: ReactNode;
  request: RequestForActions;
}) {
  const [result, setResult] = useState(IDLE);
  const closeResult = useCallback(() => setResult(IDLE), []);
  const others = (
    <OtherActions csrfToken={csrfToken} report={setResult} request={request} />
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
              firmwareChoices={firmwareChoices}
              report={setResult}
              request={request}
            >
              {others}
            </DecisionCard>
          ) : (
            <PackageCard
              canResend={
                request.status === "approved_package_ready" ||
                request.status === "waiting_firmware_download" ||
                request.status === "waiting_first_valid_ping"
              }
              csrfToken={csrfToken}
              devicePackage={firmware?.package ?? null}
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
      {request.status === "active" && firmwareChoices.length > 0 ? (
        <FirmwareChangeCard
          csrfToken={csrfToken}
          firmware={firmware}
          firmwareChoices={firmwareChoices}
          report={setResult}
          request={request}
        />
      ) : null}
    </>
  );
}

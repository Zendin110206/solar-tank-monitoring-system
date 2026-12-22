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
import { unstable_rethrow, useRouter } from "next/navigation";
import { type ReactNode, useActionState, useState } from "react";

import {
  AdminConfirmationDialog,
  type AdminConfirmationContent,
} from "../../../_components/admin-confirmation-dialog";
import { ActionMenu, type ActionMenuItem } from "@/components/ui/action-menu";
import {
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "@/components/ui/button-class";
import { Card, CardTitle } from "@/components/ui/card";
import { FIELD_CLASS } from "@/components/ui/field-class";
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

const IDLE: DeviceRequestAdminActionState = { message: "", status: "idle" };

type AdminAction = (
  state: DeviceRequestAdminActionState,
  formData: FormData,
) => Promise<DeviceRequestAdminActionState>;
type Report = (state: DeviceRequestAdminActionState) => void;

export type RequestForActions = {
  deviceCode: string;
  firmwareTemplateId: string;
  id: string;
  requesterEmail: string;
  siteName: string;
  status: DeviceRequestStatus;
};

// Formulirnya hilang begitu status pengajuan berubah (misalnya setelah disetujui),
// jadi hasilnya dititipkan ke induk yang tetap ada. Server yang tidak menjawab
// menjadi pesan biasa, bukan halaman galat.
function useReportedAction(action: AdminAction, report: Report) {
  return useActionState(
    async (state: DeviceRequestAdminActionState, formData: FormData) => {
      let next: DeviceRequestAdminActionState;

      try {
        next = await action(state, formData);
      } catch (cause) {
        unstable_rethrow(cause);
        next = {
          message:
            "Server belum menjawab. Muat ulang halaman ini untuk melihat apakah aksinya sudah tersimpan.",
          status: "error",
        };
      }

      report(next);
      return next;
    },
    IDLE,
  );
}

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

function ResultMessage({ state }: { state: DeviceRequestAdminActionState }) {
  const [isCopied, setIsCopied] = useState(false);
  const { downloadUrl } = state;

  return (
    // Wilayah ini selalu ada supaya pesan baru dibacakan; saat kosong, jarak antar
    // kartunya ditiadakan.
    <div aria-live="polite" className="empty:-mb-5">
      {state.status === "idle" ? null : (
        <div
          className={`rounded-xl border p-4 text-sm leading-6 ${
            state.status === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          <p>{state.message}</p>
          {downloadUrl ? (
            <button
              className="mt-2 inline-flex items-center gap-2 rounded font-semibold underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700/40"
              onClick={() =>
                void navigator.clipboard
                  .writeText(downloadUrl)
                  .then(() => setIsCopied(true))
              }
              type="button"
            >
              <Copy aria-hidden="true" className="size-4" />
              {isCopied ? "Tautan tersalin" : "Salin tautan untuk teknisi"}
            </button>
          ) : null}
        </div>
      )}
    </div>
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
  report: Report;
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
    <Card>
      <CardTitle action={children}>Keputusan</CardTitle>
      <form action={approve} className="mt-4 grid gap-4">
        <HiddenFields csrfToken={csrfToken} requestId={request.id} />
        {firmwareChoices.length > 1 ? (
          <FirmwareSelect
            choices={firmwareChoices}
            defaultValue={request.firmwareTemplateId}
            label="Firmware untuk alat ini"
          />
        ) : null}
        <button
          className={PRIMARY_BUTTON_CLASS}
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
        <p className="text-sm leading-6 text-zinc-500">
          FTM membuat paket berisi kunci alat, lalu mengirim tautannya ke{" "}
          <span className="break-all">{request.requesterEmail}</span>.
        </p>
      </form>
      <details className="mt-4 border-t border-zinc-100 pt-4">
        <summary className="cursor-pointer rounded text-sm font-semibold text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700/30">
          Tolak pengajuan
        </summary>
        <form action={reject} className="mt-3 grid gap-3">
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
            className={`${SECONDARY_BUTTON_CLASS} !border-red-200 !text-red-700 hover:!bg-red-50`}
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
  report: Report;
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
    <Card>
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
  report: Report;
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
    <Card>
      <CardTitle>Ganti firmware</CardTitle>
      <p className="mt-2 text-sm leading-6 text-zinc-600">
        Alat, tangki, dan riwayatnya tetap. Alat yang sekarang tetap bisa
        mengirim sampai program barunya terpasang.
      </p>
      <div className="mt-4 grid gap-3">
        <label className="grid gap-1.5 text-sm font-medium text-zinc-900">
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
            eyebrow: request.siteName,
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
  report: Report;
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
        eyebrow: request.siteName,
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
        eyebrow: request.siteName,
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
        eyebrow: request.siteName,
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

export function RequestActions({
  csrfToken,
  firmware,
  firmwareChoices,
  request,
}: {
  csrfToken: string;
  firmware: DeviceFirmwareStatus | undefined;
  firmwareChoices: MonitoringFirmwareTemplate[];
  request: RequestForActions;
}) {
  const [result, setResult] = useState(IDLE);
  const others = (
    <OtherActions csrfToken={csrfToken} report={setResult} request={request} />
  );

  return (
    <aside className="order-1 flex min-w-0 flex-col gap-5 xl:order-2">
      <ResultMessage state={result} />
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
      {request.status === "active" && firmwareChoices.length > 0 ? (
        <FirmwareChangeCard
          csrfToken={csrfToken}
          firmware={firmware}
          firmwareChoices={firmwareChoices}
          report={setResult}
          request={request}
        />
      ) : null}
    </aside>
  );
}

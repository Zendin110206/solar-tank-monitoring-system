"use client";

import { type ReactNode, useActionState } from "react";

import {
  PRIMARY_BUTTON_CLASS,
  SECONDARY_BUTTON_CLASS,
} from "@/components/ui/button-class";
import { Card, CardTitle } from "@/components/ui/card";
import { NumberField } from "@/components/ui/form-fields";
import { answerAlways, keepInputs } from "@/components/ui/form-action";
import { InfoList } from "@/components/ui/info-list";
import { STATUS_BADGE_CLASS } from "@/components/ui/status-tone";
import {
  CONFIG_STATUS_LABELS,
  describeMaintenanceReason,
  formatPercentTenths,
  REMOTE_SETTINGS_LIMITS,
  type RemoteMaintenanceDeviceStatus,
  type RemoteMaintenanceOverview,
  type RemoteSettings,
  UPDATE_STATUS_LABELS,
} from "@/features/devices/domain/remote-maintenance";
import { formatDateTimeOrDash } from "@/lib/format";
import {
  cancelFirmwareUpdateAction,
  type DeviceRequestAdminActionState,
  saveRemoteConfigAction,
} from "../../actions";
import { FirmwareImageForm } from "./firmware-image-form";

// Perawatan jarak jauh untuk SATU alat aktif: apa yang dilaporkan alat, setelan
// yang diminta, dan pembaruan program. Status "terpasang" dan "berhasil" hanya
// datang dari laporan alat (lihat docs/id/firmware-v2-maintenance.md).

const IDLE: DeviceRequestAdminActionState = { message: "", status: "idle" };
const DEFAULT_SETTINGS: RemoteSettings = {
  changePercentTenths: 30,
  heartbeatIntervalSec: 120,
  sampleIntervalSec: 20,
};

const BADGE_BY_STATUS: Record<string, string> = {
  applied: STATUS_BADGE_CLASS.success,
  failed: STATUS_BADGE_CLASS.danger,
  in_progress: STATUS_BADGE_CLASS.warning,
  pending: STATUS_BADGE_CLASS.warning,
  rejected: STATUS_BADGE_CLASS.danger,
  success: STATUS_BADGE_CLASS.success,
};

function Badge({ label, status }: { label: string; status: string }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${
        BADGE_BY_STATUS[status] ?? STATUS_BADGE_CLASS.neutral
      }`}
    >
      {label}
    </span>
  );
}

function FormResult({ state }: { state: DeviceRequestAdminActionState }) {
  return (
    <p
      aria-live="polite"
      className={
        state.message
          ? `text-sm leading-6 ${state.status === "success" ? "text-emerald-700" : "text-red-700"}`
          : "sr-only"
      }
    >
      {state.message}
    </p>
  );
}

function formatSettings(settings: RemoteSettings): string {
  return `Ukur tiap ${settings.sampleIntervalSec} detik, tanda hidup tiap ${settings.heartbeatIntervalSec} detik, ambang ${formatPercentTenths(settings.changePercentTenths).replace(".", ",")}%`;
}

function SettingsForm({
  csrfToken,
  requestId,
  settings,
}: {
  csrfToken: string;
  requestId: string;
  settings: RemoteSettings;
}) {
  const [state, action, isPending] = useActionState(
    answerAlways(saveRemoteConfigAction),
    IDLE,
  );
  const limits = REMOTE_SETTINGS_LIMITS;

  return (
    <form className="grid content-start gap-4" onSubmit={keepInputs(action)}>
      <input name="csrfToken" type="hidden" value={csrfToken} />
      <input name="requestId" type="hidden" value={requestId} />
      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1">
        <NumberField
          defaultValue={settings.sampleIntervalSec}
          hint={`${limits.sampleIntervalSec.min} sampai ${limits.sampleIntervalSec.max}`}
          label="Ukur tiap"
          max={limits.sampleIntervalSec.max}
          min={limits.sampleIntervalSec.min}
          name="sampleIntervalSec"
          required
          step={1}
          unit="detik"
        />
        <NumberField
          defaultValue={settings.heartbeatIntervalSec}
          hint={`${limits.heartbeatIntervalSec.min} sampai ${limits.heartbeatIntervalSec.max}, paling sedikit 2 kali jarak ukur`}
          label="Tanda hidup tiap"
          max={limits.heartbeatIntervalSec.max}
          min={limits.heartbeatIntervalSec.min}
          name="heartbeatIntervalSec"
          required
          step={1}
          unit="detik"
        />
        <NumberField
          defaultValue={formatPercentTenths(settings.changePercentTenths)}
          hint={`${limits.changePercentTenths.min / 10} sampai ${limits.changePercentTenths.max / 10}% dari kapasitas`}
          label="Kirim bila berubah"
          max={limits.changePercentTenths.max / 10}
          min={limits.changePercentTenths.min / 10}
          name="changePercent"
          required
          step={0.1}
          unit="%"
        />
      </div>
      <button
        className={PRIMARY_BUTTON_CLASS}
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Menyimpan..." : "Simpan setelan"}
      </button>
      <FormResult state={state} />
    </form>
  );
}

function CancelUpdateForm({
  csrfToken,
  requestId,
}: {
  csrfToken: string;
  requestId: string;
}) {
  const [state, action, isPending] = useActionState(
    answerAlways(cancelFirmwareUpdateAction),
    IDLE,
  );

  return (
    <form action={action} className="grid gap-2">
      <input name="csrfToken" type="hidden" value={csrfToken} />
      <input name="requestId" type="hidden" value={requestId} />
      <button
        className={SECONDARY_BUTTON_CLASS}
        disabled={isPending}
        type="submit"
      >
        {isPending ? "Menghentikan..." : "Hentikan pembaruan ini"}
      </button>
      <p className="text-xs leading-5 text-zinc-500">
        Program yang sudah terpasang di alat tidak kembali ke versi sebelumnya.
      </p>
      <FormResult state={state} />
    </form>
  );
}

function getUploadBlock(
  overview: RemoteMaintenanceOverview,
  status: RemoteMaintenanceDeviceStatus,
): string | null {
  if (!overview.remoteOtaServerReady) {
    return overview.remoteOtaKeyStatus === "invalid"
      ? "Kunci publik tanda tangan di server salah format (FTM_FIRMWARE_SIGNING_PUBLIC_KEY). Setelan jarak jauh tetap bisa dipakai."
      : "Server belum punya kunci publik tanda tangan, jadi pembaruan program lewat internet belum aktif. Setelan jarak jauh tetap bisa dipakai.";
  }

  if (!status.reported) {
    return "Alat belum pernah melapor. Pembaruan bisa dikirim setelah alat dengan firmware v2 melapor untuk pertama kali.";
  }

  return status.reported.remoteOtaEnabled
    ? null
    : "Program di alat ini tidak menerima pembaruan lewat internet. Pembaruan berikutnya lewat kabel USB.";
}

function WithReason({
  children,
  reason,
}: {
  children: ReactNode;
  reason: string | null | undefined;
}) {
  return (
    <span className="grid justify-items-end gap-1">
      {children}
      {reason ? (
        <span className="text-xs font-normal text-red-700">
          {describeMaintenanceReason(reason)}
        </span>
      ) : null}
    </span>
  );
}

export function RemoteMaintenance({
  csrfToken,
  deviceCode,
  overview,
  status,
}: {
  csrfToken: string;
  deviceCode: string;
  overview: RemoteMaintenanceOverview | null;
  status: RemoteMaintenanceDeviceStatus | undefined;
}) {
  if (!overview) {
    return (
      <Card>
        <CardTitle>Perawatan jarak jauh</CardTitle>
        <p className="mt-2 text-sm leading-6 text-zinc-600">
          Datanya belum bisa dimuat. Pastikan migrasi 011 sudah dijalankan di
          server, lalu muat ulang halaman ini.
        </p>
      </Card>
    );
  }

  if (!status) {
    return null;
  }

  const { latestConfig, latestUpdate, reported } = status;
  const isUpdating =
    latestUpdate?.status === "pending" ||
    latestUpdate?.status === "in_progress";

  return (
    <Card className="min-w-0">
      <CardTitle description="Untuk alat ini saja. Alat mengambil perintah saat melapor, biasanya dalam satu jam. Alamat server dan Wi-Fi hanya bisa diubah lewat kabel.">
        Perawatan jarak jauh
      </CardTitle>
      <div className="mt-5 grid gap-6 lg:grid-cols-2 xl:grid-cols-3 xl:gap-8">
        <section className="lg:col-span-2 xl:col-span-1">
          <h3 className="font-semibold text-zinc-950">Keadaan alat</h3>
          <div className="mt-3">
            <InfoList
              items={[
                {
                  label: "Versi program",
                  value: reported ? reported.release : "Belum pernah melapor",
                },
                {
                  label: "Terakhir melapor",
                  value: reported
                    ? formatDateTimeOrDash(reported.lastCheckInAt)
                    : "-",
                },
                {
                  label: "Setelan yang dipakai alat",
                  value: reported ? (
                    <>
                      {formatSettings(reported.settings)}
                      {reported.changeThresholdLiter > 0 ? (
                        <span className="block text-xs font-normal text-amber-700">
                          Ambang {reported.changeThresholdLiter} liter diatur
                          lewat kabel.
                        </span>
                      ) : null}
                    </>
                  ) : (
                    "-"
                  ),
                },
                {
                  label: "Kiriman yang diharapkan",
                  value: `paling lama tiap ${status.expectedReportIntervalSec} detik`,
                },
                ...(latestConfig
                  ? [
                      {
                        label: "Setelan yang diminta",
                        value: (
                          <WithReason reason={latestConfig.deviceReason}>
                            <span>{formatSettings(latestConfig.settings)}</span>
                            <Badge
                              label={
                                CONFIG_STATUS_LABELS[latestConfig.status] ??
                                latestConfig.status
                              }
                              status={latestConfig.status}
                            />
                          </WithReason>
                        ),
                      },
                    ]
                  : []),
                ...(latestUpdate
                  ? [
                      {
                        label: "Pembaruan program",
                        value: (
                          <WithReason reason={latestUpdate.lastError}>
                            <span>
                              {latestUpdate.fromRelease ?? "?"} ke{" "}
                              {latestUpdate.targetRelease}, percobaan{" "}
                              {latestUpdate.attemptCount} dari{" "}
                              {latestUpdate.maxAttempts}
                            </span>
                            <Badge
                              label={
                                UPDATE_STATUS_LABELS[latestUpdate.status] ??
                                latestUpdate.status
                              }
                              status={latestUpdate.status}
                            />
                            {latestUpdate.lastProgressAt ? (
                              <span className="text-xs font-normal text-zinc-500">
                                Potongan terakhir{" "}
                                {formatDateTimeOrDash(
                                  latestUpdate.lastProgressAt,
                                )}
                              </span>
                            ) : null}
                          </WithReason>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          </div>
        </section>
        <section className="border-zinc-200 max-lg:border-t max-lg:pt-6 xl:border-l xl:pl-8">
          <h3 className="font-semibold text-zinc-950">Ubah setelan</h3>
          <div className="mt-3">
            <SettingsForm
              csrfToken={csrfToken}
              requestId={status.requestId}
              settings={reported?.settings ?? DEFAULT_SETTINGS}
            />
          </div>
        </section>
        <section className="border-zinc-200 max-lg:border-t max-lg:pt-6 lg:border-l lg:pl-6 xl:pl-8">
          <h3 className="font-semibold text-zinc-950">Perbarui program</h3>
          <div className="mt-3 grid gap-4">
            <FirmwareImageForm
              blockedReason={getUploadBlock(overview, status)}
              csrfToken={csrfToken}
              deviceCode={deviceCode}
              requestId={status.requestId}
            />
            {isUpdating ? (
              <CancelUpdateForm
                csrfToken={csrfToken}
                requestId={status.requestId}
              />
            ) : null}
          </div>
        </section>
      </div>
    </Card>
  );
}

"use client";

import { Ban, Save, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";

import {
  CONFIG_STATUS_LABELS,
  REMOTE_SETTINGS_LIMITS,
  UPDATE_STATUS_LABELS,
  describeMaintenanceReason,
  formatPercentTenths,
  type RemoteMaintenanceDeviceStatus,
  type RemoteMaintenanceOverview,
  type RemoteSettings,
} from "@/features/devices/domain/remote-maintenance";
import { formatDateTimeOrDash } from "@/lib/format";
import {
  cancelFirmwareUpdateAction,
  saveRemoteConfigAction,
  type DeviceRequestAdminActionState,
} from "./actions";

// Pemeliharaan jarak jauh untuk SATU perangkat aktif: apa yang dilaporkan alat,
// setelan yang diminta, dan pembaruan program. Status "terpasang" dan
// "berhasil" hanya datang dari laporan alat (lihat docs/id/firmware-v2-maintenance.md).

const INITIAL_STATE: DeviceRequestAdminActionState = {
  status: "idle",
  message: "",
};

const INPUT_CLASS =
  "h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-950 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-600/15 disabled:bg-zinc-100 disabled:text-zinc-400";

function Message({
  status,
  message,
}: {
  status: "idle" | "success" | "error";
  message: string;
}) {
  // Wilayah aria-live selalu ada supaya pesan baru dibacakan pembaca layar.
  const hidden = status === "idle" || !message;
  return (
    <p
      aria-live="polite"
      className={
        hidden
          ? "sr-only"
          : `text-xs font-semibold leading-5 ${
              status === "success" ? "text-emerald-700" : "text-red-700"
            }`
      }
    >
      {hidden ? "" : message}
    </p>
  );
}

function Pending({ children }: { children: ReactNode }) {
  const { pending } = useFormStatus();
  return <>{pending ? "Memproses..." : children}</>;
}

function FormButton({
  children,
  icon,
  tone,
  disabled,
}: {
  children: ReactNode;
  icon: ReactNode;
  tone: "primary" | "neutral";
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      className={`inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-4 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500 ${
        tone === "primary"
          ? "bg-blue-600 text-white hover:bg-blue-700 focus-visible:ring-blue-600/20"
          : "border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 focus-visible:ring-zinc-600/15"
      }`}
      disabled={disabled || pending}
      type="submit"
    >
      {icon}
      <Pending>{children}</Pending>
    </button>
  );
}

function settingsText(settings: RemoteSettings): string {
  return `ukur ${settings.sampleIntervalSec} s · tanda hidup ${settings.heartbeatIntervalSec} s · ambang ${formatPercentTenths(settings.changePercentTenths).replace(".", ",")} %`;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5 sm:grid-cols-[11rem_1fr] sm:gap-3">
      <dt className="text-xs font-semibold text-zinc-500">{label}</dt>
      <dd className="min-w-0 break-words text-sm font-semibold text-zinc-950">
        {children}
      </dd>
    </div>
  );
}

function StatusPill({
  tone,
  children,
}: {
  tone: "ok" | "wait" | "bad" | "muted";
  children: ReactNode;
}) {
  const toneClass = {
    ok: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    wait: "bg-amber-50 text-amber-800 ring-amber-200",
    bad: "bg-red-50 text-red-700 ring-red-200",
    muted: "bg-zinc-100 text-zinc-600 ring-zinc-200",
  }[tone];
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${toneClass}`}
    >
      {children}
    </span>
  );
}

function configTone(status: string): "ok" | "wait" | "bad" | "muted" {
  if (status === "applied") return "ok";
  if (status === "pending") return "wait";
  if (status === "rejected") return "bad";
  return "muted";
}

function updateTone(status: string): "ok" | "wait" | "bad" | "muted" {
  if (status === "success") return "ok";
  if (status === "pending" || status === "in_progress") return "wait";
  if (status === "failed") return "bad";
  return "muted";
}

function RemoteConfigForm({
  csrfToken,
  requestId,
  current,
}: {
  csrfToken: string;
  requestId: string;
  current: RemoteSettings;
}) {
  const [state, formAction] = useActionState(
    saveRemoteConfigAction,
    INITIAL_STATE,
  );
  const limits = REMOTE_SETTINGS_LIMITS;
  const fieldId = (name: string) => `remote-${name}-${requestId}`;

  return (
    <form action={formAction} className="grid gap-2">
      <input name="csrfToken" type="hidden" value={csrfToken} />
      <input name="requestId" type="hidden" value={requestId} />
      <div className="grid gap-2 sm:grid-cols-3 sm:items-end">
        <label className="grid gap-1" htmlFor={fieldId("sample")}>
          <span className="text-xs font-semibold text-zinc-600">
            Interval ukur (detik)
          </span>
          <input
            className={INPUT_CLASS}
            defaultValue={current.sampleIntervalSec}
            id={fieldId("sample")}
            inputMode="numeric"
            max={limits.sampleIntervalSec.max}
            min={limits.sampleIntervalSec.min}
            name="sampleIntervalSec"
            required
            step={1}
            type="number"
          />
        </label>
        <label className="grid gap-1" htmlFor={fieldId("heartbeat")}>
          <span className="text-xs font-semibold text-zinc-600">
            Tanda hidup (detik)
          </span>
          <input
            className={INPUT_CLASS}
            defaultValue={current.heartbeatIntervalSec}
            id={fieldId("heartbeat")}
            inputMode="numeric"
            max={limits.heartbeatIntervalSec.max}
            min={limits.heartbeatIntervalSec.min}
            name="heartbeatIntervalSec"
            required
            step={1}
            type="number"
          />
        </label>
        <label className="grid gap-1" htmlFor={fieldId("change")}>
          <span className="text-xs font-semibold text-zinc-600">
            Ambang perubahan (%)
          </span>
          <input
            className={INPUT_CLASS}
            defaultValue={formatPercentTenths(current.changePercentTenths)}
            id={fieldId("change")}
            inputMode="decimal"
            max={limits.changePercentTenths.max / 10}
            min={limits.changePercentTenths.min / 10}
            name="changePercent"
            required
            step={0.1}
            type="number"
          />
        </label>
      </div>
      <p className="text-xs leading-5 text-zinc-500">
        Batas: ukur 5–300 detik, tanda hidup 30–600 detik dan minimal 2 kali
        interval ukur, ambang 1–20 % kapasitas. Alat mengambil setelan saat
        check-in, biasanya dalam sekitar 1 jam; bisa lebih lama bila jaringan
        atau server bermasalah. Setelan baru dianggap terpasang setelah alat
        melapor memakainya. Menyimpan lagi menggantikan setelan yang masih
        menunggu.
      </p>
      <FormButton
        icon={<Save className="size-4" aria-hidden="true" />}
        tone="primary"
      >
        Simpan setelan untuk alat ini
      </FormButton>
      <Message message={state.message} status={state.status} />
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
  const [state, formAction] = useActionState(
    cancelFirmwareUpdateAction,
    INITIAL_STATE,
  );
  return (
    <form action={formAction} className="grid gap-1.5">
      <input name="csrfToken" type="hidden" value={csrfToken} />
      <input name="requestId" type="hidden" value={requestId} />
      <p className="text-xs leading-5 text-zinc-500">
        Membatalkan hanya menghentikan tawaran pembaruan ini di server. Program
        yang sudah terpasang di alat TIDAK dikembalikan ke versi sebelumnya.
      </p>
      <FormButton
        icon={<Ban className="size-4" aria-hidden="true" />}
        tone="neutral"
      >
        Hentikan tawaran pembaruan
      </FormButton>
      <Message message={state.message} status={state.status} />
    </form>
  );
}

function UploadImageForm({
  csrfToken,
  requestId,
  disabledReason,
}: {
  csrfToken: string;
  requestId: string;
  disabledReason: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{
    status: "idle" | "success" | "error";
    message: string;
  }>({ status: "idle", message: "" });
  const fieldId = (name: string) => `image-${name}-${requestId}`;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setResult({ status: "idle", message: "" });
    try {
      const response = await fetch("/api/device-maintenance/images", {
        method: "POST",
        body: new FormData(form),
      });
      const body = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;
      if (response.ok && body?.ok) {
        form.reset();
        setResult({
          status: "success",
          message:
            "Program disimpan dan dijadikan target. Alat mengunduhnya setelah check-in berikutnya (biasanya dalam sekitar 1 jam, bisa lebih lama bila jaringan atau server bermasalah); berhasil hanya setelah alat melapor versi barunya.",
        });
        router.refresh();
      } else {
        setResult({
          status: "error",
          message:
            body?.error ??
            (response.status === 413
              ? "Ukuran berkas di luar batas."
              : "Program belum bisa diunggah. Coba lagi."),
        });
      }
    } catch {
      setResult({
        status: "error",
        message: "Server belum bisa dihubungi. Coba lagi.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="grid gap-2" onSubmit={submit}>
      <input name="csrfToken" type="hidden" value={csrfToken} />
      <input name="requestId" type="hidden" value={requestId} />
      <label className="grid gap-1" htmlFor={fieldId("file")}>
        <span className="text-xs font-semibold text-zinc-600">
          Image pembaruan bertanda tangan (.bin.signed)
        </span>
        <input
          accept=".bin,.signed,application/octet-stream"
          className="block w-full rounded-lg border border-zinc-200 bg-white text-sm text-zinc-700 file:mr-3 file:h-10 file:border-0 file:bg-zinc-100 file:px-3 file:text-sm file:font-semibold file:text-zinc-700 disabled:opacity-60"
          disabled={Boolean(disabledReason)}
          id={fieldId("file")}
          name="image"
          required
          type="file"
        />
      </label>
      <div className="grid gap-2 sm:grid-cols-[8rem_1fr]">
        <label className="grid gap-1" htmlFor={fieldId("release")}>
          <span className="text-xs font-semibold text-zinc-600">Versi</span>
          <input
            className={INPUT_CLASS}
            disabled={Boolean(disabledReason)}
            id={fieldId("release")}
            name="release"
            pattern="\d{1,3}\.\d{1,3}\.\d{1,3}"
            placeholder="2.1.1"
            required
            type="text"
          />
        </label>
        <label className="grid gap-1" htmlFor={fieldId("sha")}>
          <span className="text-xs font-semibold text-zinc-600">
            SHA-256 berkas (dari pengembang)
          </span>
          <input
            autoComplete="off"
            className={`${INPUT_CLASS} font-mono text-xs`}
            disabled={Boolean(disabledReason)}
            id={fieldId("sha")}
            name="sha256"
            pattern="[0-9a-fA-F]{64}"
            required
            spellCheck={false}
            type="text"
          />
        </label>
      </div>
      {disabledReason ? (
        <p className="rounded-lg bg-zinc-50 p-2.5 text-xs leading-5 text-zinc-600 ring-1 ring-zinc-200">
          {disabledReason}
        </p>
      ) : (
        <p className="text-xs leading-5 text-zinc-500">
          Hanya image pembaruan (dibuat tanpa Wi-Fi, ID, kunci, dan alamat
          server; lihat dokumen firmware v2). Server memeriksa tanda tangan, cap
          target alat ini, jenis image, versi, dan SHA-256 sebelum menyimpan.
          Alat memeriksanya lagi sebelum memasang.
        </p>
      )}
      <button
        className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-600/20 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500"
        disabled={busy || Boolean(disabledReason)}
        type="submit"
      >
        <Upload className="size-4" aria-hidden="true" />
        {busy ? "Mengunggah..." : "Unggah dan jadikan target"}
      </button>
      <Message message={result.message} status={result.status} />
    </form>
  );
}

export function RemoteMaintenanceSection({
  csrfToken,
  overview,
  status,
}: {
  csrfToken: string;
  overview: RemoteMaintenanceOverview | null;
  status: RemoteMaintenanceDeviceStatus | undefined;
}) {
  if (!overview) {
    return (
      <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-red-600">
          Pemeliharaan jarak jauh
        </p>
        <p className="mt-2 text-sm leading-6 text-amber-800">
          Data pemeliharaan jarak jauh belum bisa dimuat. Pastikan migrasi 011
          sudah dijalankan di server, lalu muat ulang halaman.
        </p>
      </section>
    );
  }
  if (!status) return null;
  const remoteOtaServerReady = overview.remoteOtaServerReady;
  const { reported, latestConfig, latestUpdate } = status;
  const updateActive =
    latestUpdate?.status === "pending" ||
    latestUpdate?.status === "in_progress";
  const formDefaults: RemoteSettings = reported?.settings ?? {
    sampleIntervalSec: 20,
    heartbeatIntervalSec: 120,
    changePercentTenths: 30,
  };
  const uploadDisabledReason = !remoteOtaServerReady
    ? overview.remoteOtaKeyStatus === "invalid"
      ? "Kunci publik tanda tangan di server salah format (FTM_FIRMWARE_SIGNING_PUBLIC_KEY). Pembaruan program jarak jauh mati sampai diperbaiki; setelan jarak jauh tetap bisa dipakai."
      : "Pembaruan program jarak jauh belum aktif: kunci publik tanda tangan belum diatur di server. Setelan jarak jauh tetap bisa dipakai."
    : !reported
      ? "Alat belum pernah check-in. Pembaruan program bisa dikirim setelah alat dengan firmware v2 2.1.0 atau lebih baru melapor."
      : !reported.remoteOtaEnabled
        ? "Firmware alat ini tidak menerima pembaruan lewat internet (dibuat tanpa kunci publik). Pembaruan berikutnya lewat kabel USB."
        : null;

  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-4">
      <p className="text-xs font-semibold uppercase tracking-[0.22em] text-red-600">
        Pemeliharaan jarak jauh
      </p>
      <p className="mt-1 text-xs leading-5 text-zinc-500">
        Untuk alat ini saja. Alamat server dan Wi-Fi tidak bisa diubah dari
        sini.
      </p>

      <dl className="mt-4 grid gap-2.5">
        <Row label="Versi program">
          {reported ? reported.release : "Belum pernah check-in"}
        </Row>
        <Row label="Check-in terakhir">
          {reported ? formatDateTimeOrDash(reported.lastCheckInAt) : "-"}
        </Row>
        <Row label="Setelan berjalan">
          {reported ? (
            <>
              {settingsText(reported.settings)}
              {reported.changeThresholdLiter > 0 ? (
                <span className="block text-xs font-medium text-amber-700">
                  Ambang liter tetap {reported.changeThresholdLiter} L diatur
                  lewat kabel serial.
                </span>
              ) : null}
            </>
          ) : (
            "-"
          )}
        </Row>
        <Row label="Interval status online">
          {status.expectedReportIntervalSec} detik
        </Row>
        <Row label="Setelan terakhir diminta">
          {latestConfig ? (
            <span className="grid gap-1">
              <span>{settingsText(latestConfig.settings)}</span>
              <span className="flex flex-wrap items-center gap-2">
                <StatusPill tone={configTone(latestConfig.status)}>
                  {CONFIG_STATUS_LABELS[latestConfig.status] ??
                    latestConfig.status}
                </StatusPill>
                {latestConfig.deviceReason ? (
                  <span className="text-xs font-medium text-red-700">
                    {describeMaintenanceReason(latestConfig.deviceReason)}
                  </span>
                ) : null}
              </span>
            </span>
          ) : (
            "Belum ada"
          )}
        </Row>
        <Row label="Pembaruan program">
          {latestUpdate ? (
            <span className="grid gap-1">
              <span>
                {latestUpdate.fromRelease ?? "?"} → {latestUpdate.targetRelease}{" "}
                <span className="text-xs font-medium text-zinc-500">
                  ({Math.round(latestUpdate.sizeBytes / 1024)} KB, percobaan{" "}
                  {latestUpdate.attemptCount}/{latestUpdate.maxAttempts})
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-2">
                <StatusPill tone={updateTone(latestUpdate.status)}>
                  {UPDATE_STATUS_LABELS[latestUpdate.status] ??
                    latestUpdate.status}
                </StatusPill>
                {latestUpdate.lastError ? (
                  <span className="text-xs font-medium text-red-700">
                    Terakhir:{" "}
                    {describeMaintenanceReason(latestUpdate.lastError)}
                  </span>
                ) : null}
              </span>
              {latestUpdate.lastProgressAt ? (
                <span className="text-xs font-medium text-zinc-500">
                  Potongan terakhir diminta{" "}
                  {formatDateTimeOrDash(latestUpdate.lastProgressAt)}
                </span>
              ) : null}
            </span>
          ) : (
            "Belum ada"
          )}
        </Row>
      </dl>

      <div className="mt-4 grid gap-4 border-t border-zinc-100 pt-4 lg:grid-cols-2">
        <div className="grid content-start gap-2">
          <p className="text-sm font-semibold text-zinc-950">Ubah setelan</p>
          <RemoteConfigForm
            csrfToken={csrfToken}
            current={formDefaults}
            requestId={status.requestId}
          />
        </div>
        <div className="grid content-start gap-2">
          <p className="text-sm font-semibold text-zinc-950">
            Kirim pembaruan program
          </p>
          <UploadImageForm
            csrfToken={csrfToken}
            disabledReason={uploadDisabledReason}
            requestId={status.requestId}
          />
          {updateActive ? (
            <CancelUpdateForm
              csrfToken={csrfToken}
              requestId={status.requestId}
            />
          ) : null}
        </div>
      </div>
    </section>
  );
}

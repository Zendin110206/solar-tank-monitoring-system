"use client";

import { LoaderCircle, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useId, useState } from "react";

import { PRIMARY_BUTTON_CLASS } from "@/components/ui/button-class";
import {
  type InspectedFirmwareImage,
  inspectFirmwareImage,
} from "@/features/devices/domain/firmware-image-inspection";
import { formatNumber } from "@/lib/format";

type Result = { message: string; status: "error" | "success" } | null;

// Versi, tujuan, dan sidik berkas dibaca dari berkasnya sendiri, jadi admin tidak
// menyalin angka panjang. Server tetap memeriksa semuanya lagi, termasuk tanda
// tangan, sebelum menyimpan; alat memeriksanya sekali lagi sebelum memasang.
export function FirmwareImageForm({
  blockedReason,
  csrfToken,
  deviceCode,
  requestId,
}: {
  blockedReason: string | null;
  csrfToken: string;
  deviceCode: string;
  requestId: string;
}) {
  const router = useRouter();
  const labelId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [image, setImage] = useState<InspectedFirmwareImage | null>(null);
  const [inputKey, setInputKey] = useState(0);
  const [isSending, setIsSending] = useState(false);
  const [result, setResult] = useState<Result>(null);

  if (blockedReason) {
    return (
      <p className="rounded-lg bg-zinc-100 px-4 py-3 text-sm leading-6 text-zinc-600">
        {blockedReason}
      </p>
    );
  }

  async function choose(chosen: File | null) {
    setFile(chosen);
    setImage(null);
    setResult(null);

    if (!chosen) {
      return;
    }

    const inspected = await inspectFirmwareImage(
      new Uint8Array(await chosen.arrayBuffer()),
      deviceCode,
    );

    if (inspected.ok) {
      setImage(inspected.image);
    } else {
      setResult({ message: inspected.problem, status: "error" });
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!file || !image || isSending) {
      return;
    }

    setIsSending(true);
    setResult(null);
    const body = new FormData();
    body.set("csrfToken", csrfToken);
    body.set("requestId", requestId);
    body.set("image", file);
    body.set("release", image.release);
    body.set("sha256", image.sha256);

    try {
      const response = await fetch("/api/device-maintenance/images", {
        body,
        method: "POST",
      });
      const payload = (await response.json().catch(() => null)) as {
        error?: string;
        ok?: boolean;
      } | null;

      if (response.ok && payload?.ok) {
        setFile(null);
        setImage(null);
        setInputKey((key) => key + 1);
        setResult({
          message: `Versi ${image.release} siap diambil alat. Statusnya menjadi berhasil setelah alat melapor memakai versi itu.`,
          status: "success",
        });
        router.refresh();
      } else {
        setResult({
          message:
            payload?.error ??
            (response.status === 413
              ? "Ukuran berkasnya di luar batas."
              : "Programnya belum bisa dikirim. Coba lagi."),
          status: "error",
        });
      }
    } catch {
      setResult({
        message: "Server belum menjawab. Coba lagi sebentar lagi.",
        status: "error",
      });
    } finally {
      setIsSending(false);
    }
  }

  return (
    <form className="grid gap-4" onSubmit={(event) => void send(event)}>
      <div className="grid gap-1.5 text-sm">
        <span className="font-medium text-zinc-900" id={labelId}>
          Berkas pembaruan dari pengembang
        </span>
        {/* Tombol bawaan browser mengikuti bahasa browsernya, jadi disembunyikan. */}
        <label className="flex min-w-0 cursor-pointer items-center gap-3 rounded-lg border border-zinc-300 bg-white pr-3 transition focus-within:border-brand-navy-deep focus-within:ring-4 focus-within:ring-brand-navy-deep/15 hover:bg-zinc-50">
          <span className="grid h-11 shrink-0 place-items-center rounded-l-[7px] bg-zinc-100 px-4 font-semibold text-zinc-700">
            Pilih berkas
          </span>
          <span
            className={`min-w-0 truncate ${file ? "text-zinc-950" : "text-zinc-500"}`}
          >
            {file?.name ?? "Berakhiran .bin.signed"}
          </span>
          <input
            accept=".bin,.signed,application/octet-stream"
            aria-labelledby={labelId}
            className="sr-only"
            key={inputKey}
            onChange={(event) =>
              void choose(event.currentTarget.files?.[0] ?? null)
            }
            type="file"
          />
        </label>
      </div>
      {image ? (
        <div className="rounded-lg bg-zinc-100 px-4 py-3 text-sm leading-6 text-zinc-700">
          <p className="font-semibold text-zinc-950">
            Versi {image.release} untuk {image.deviceCode},{" "}
            {formatNumber(image.sizeBytes / 1024, 0)} KB
          </p>
          <p className="mt-1 break-all font-mono text-xs leading-5 text-zinc-500">
            SHA-256 {image.sha256}
          </p>
        </div>
      ) : null}
      <button
        className={PRIMARY_BUTTON_CLASS}
        disabled={!image || isSending}
        type="submit"
      >
        {isSending ? (
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
        ) : (
          <Upload aria-hidden="true" className="size-4" />
        )}
        {isSending ? "Mengirim..." : "Kirim pembaruan"}
      </button>
      <p
        aria-live="polite"
        className={
          result
            ? `text-sm leading-6 ${result.status === "success" ? "text-emerald-700" : "text-red-700"}`
            : "sr-only"
        }
      >
        {result?.message}
      </p>
    </form>
  );
}

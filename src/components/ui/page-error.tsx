"use client";

import type { ErrorInfo } from "next/error";
import Image from "next/image";

import { AutoRetry } from "./auto-retry";
import { PRIMARY_BUTTON_CLASS } from "./button-class";

// Isi bersama halaman galat (berkas error.tsx), biasanya karena backend belum
// menjawab. `retry` meminta data lagi ke server; `reset` hanya menggambar ulang
// galat yang sama. Tipe ErrorInfo milik Next.js, jadi perubahan nama propertinya
// ketahuan saat pemeriksaan tipe.
export function PageError({
  error,
  retry,
  title,
}: Pick<ErrorInfo, "error" | "retry"> & { title: string }) {
  const digest =
    error instanceof Error && "digest" in error ? String(error.digest) : null;

  return (
    <div className="grid min-h-[70vh] place-items-center px-6 py-12">
      <AutoRetry retry={retry} />
      <div className="max-w-md">
        <Image
          alt=""
          className="size-14 rounded-xl border border-zinc-200 bg-white p-1.5"
          height={56}
          src="/logo/android-icon-192x192.png"
          width={56}
        />
        <h1 className="mt-6 text-2xl font-semibold tracking-tight text-brand-navy-deep">
          {title}
        </h1>
        <p className="mt-2 leading-7 text-zinc-600">
          Server FTM belum menjawab. Halaman ini mencoba lagi sendiri setiap 30
          detik. Bila masih sama setelah beberapa menit, hubungi admin FTM.
        </p>
        <button
          className={`mt-6 ${PRIMARY_BUTTON_CLASS}`}
          onClick={() => retry()}
          type="button"
        >
          Coba lagi sekarang
        </button>
        {digest ? (
          <p className="mt-6 text-xs text-zinc-500">
            Kode untuk admin: {digest}
          </p>
        ) : null}
      </div>
    </div>
  );
}

"use client";
import Link from "next/link";

export default function AppError({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col justify-center gap-4 px-6 py-12">
      <h1 className="text-2xl font-semibold">Layanan FTM belum tersedia</h1>
      <p className="text-zinc-600">
        Koneksi ke server belum berhasil. Coba lagi beberapa saat atau hubungi
        administrator.
      </p>
      <button
        type="button"
        className="w-fit rounded-lg bg-blue-600 px-4 py-2 text-white"
        onClick={reset}
      >
        Coba lagi
      </button>
      <Link href="/" className="text-blue-700 underline">
        Kembali ke beranda
      </Link>
    </main>
  );
}

import type { Metadata } from "next";
import Link from "next/link";

import { PRIMARY_BUTTON_CLASS } from "@/components/ui/button-class";

export const metadata: Metadata = {
  title: "Akses Tidak Tersedia | FTM",
  description: "Halaman ini hanya untuk admin FTM.",
};

export default function UnauthorizedPage() {
  return (
    <main className="grid min-h-screen place-items-center px-6 py-12 text-zinc-950">
      <div className="max-w-md">
        <h1 className="text-2xl font-semibold tracking-tight text-brand-navy-deep">
          Halaman ini hanya untuk admin
        </h1>
        <p className="mt-2 leading-7 text-zinc-600">
          Akunmu belum punya izin untuk membukanya. Hubungi admin FTM bila kamu
          memerlukannya.
        </p>
        <Link className={`mt-6 ${PRIMARY_BUTTON_CLASS}`} href="/dashboard">
          Kembali ke dashboard
        </Link>
      </div>
    </main>
  );
}

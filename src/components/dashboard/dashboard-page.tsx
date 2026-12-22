import { ArrowLeft } from "lucide-react";
import Image from "next/image";
import { PageLink } from "@/components/ui/page-link";
import type { ReactNode } from "react";

// Lebar, jarak, dan latar yang sama untuk semua halaman dashboard. Simbol Telkom
// ada di kanan atas, di belakang tombol halaman, jadi tidak mengganggu tulisan.
export function DashboardPage({
  children,
  width = "wide",
}: {
  children: ReactNode;
  // "narrow" untuk formulir dan pengaturan, supaya barisnya tidak terlalu lebar.
  width?: "narrow" | "wide";
}) {
  return (
    <div className="relative isolate w-full min-w-0 text-zinc-950">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 hidden h-64 overflow-hidden md:block"
      >
        <Image
          alt=""
          className="absolute -right-8 -top-10 size-64 opacity-[0.09]"
          height={256}
          src="/brand/telkom-simbol.svg"
          unoptimized
          width={256}
        />
      </div>
      <div
        className={`mx-auto flex w-full min-w-0 flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8 ${
          width === "wide" ? "max-w-[1540px]" : "max-w-5xl"
        }`}
      >
        {children}
      </div>
    </div>
  );
}

// Judul halaman: namanya sama dengan nama menunya, dengan satu kalimat
// penjelasan dan tombol halaman di sebelah kanan.
export function PageHeader({
  actions,
  back,
  description,
  title,
}: {
  actions?: ReactNode;
  back?: { href: string; label: string };
  description?: ReactNode;
  title: string;
}) {
  return (
    <header className="flex min-w-0 flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0 flex-1 basis-72">
        {back ? (
          <PageLink
            className="mb-2 inline-flex items-center gap-1.5 rounded text-sm font-medium text-zinc-600 transition hover:text-brand-navy-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy-deep/40"
            href={back.href}
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            {back.label}
          </PageLink>
        ) : null}
        <h1 className="break-words text-2xl font-bold leading-tight tracking-[-0.01em] text-brand-navy-deep sm:text-[1.75rem]">
          {title}
        </h1>
        {description ? (
          <div className="mt-1.5 max-w-2xl text-sm leading-6 text-zinc-600">
            {description}
          </div>
        ) : null}
      </div>
      {actions ? (
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          {actions}
        </div>
      ) : null}
    </header>
  );
}

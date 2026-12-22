import { DashboardPage } from "./dashboard-page";

// Kerangka abu-abu berbentuk halaman biasa (judul lalu dua kartu) selama datanya
// diambil, supaya isinya tidak melompat saat datang.
export function DashboardRouteLoading() {
  return (
    <DashboardPage>
      <div aria-busy="true" className="grid gap-5" role="status">
        <span className="sr-only">Memuat halaman</span>
        <div className="grid gap-2">
          <div className="h-8 w-56 max-w-full animate-pulse rounded-lg bg-zinc-200/80 motion-reduce:animate-none" />
          <div className="h-4 w-80 max-w-full animate-pulse rounded bg-zinc-200/60 motion-reduce:animate-none" />
        </div>
        <div className="h-28 animate-pulse rounded-xl border border-zinc-200 bg-white motion-reduce:animate-none" />
        <div className="h-96 animate-pulse rounded-xl border border-zinc-200 bg-white motion-reduce:animate-none" />
      </div>
    </DashboardPage>
  );
}

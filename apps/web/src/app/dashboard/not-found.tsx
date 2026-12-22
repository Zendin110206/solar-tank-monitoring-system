import type { Metadata } from "next";

import { PageNotFound } from "@/components/ui/page-not-found";

export const metadata: Metadata = {
  title: "Halaman Tidak Ditemukan | FTM",
};

// Tangki atau pengajuan yang sudah tidak ada; menu di samping tetap tampil.
export default function DashboardNotFound() {
  return <PageNotFound />;
}

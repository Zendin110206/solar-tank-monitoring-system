import type { Metadata } from "next";

import { PageNotFound } from "@/components/ui/page-not-found";

export const metadata: Metadata = {
  title: "Halaman Tidak Ditemukan | FTM",
};

// Alamat yang tidak ada di FTM.
export default function NotFound() {
  return (
    <main>
      <PageNotFound />
    </main>
  );
}

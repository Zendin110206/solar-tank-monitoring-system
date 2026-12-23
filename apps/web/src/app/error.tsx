"use client";

import type { ErrorInfo } from "next/error";

import { PageError } from "@/components/ui/page-error";

// Galat di luar dashboard. Sengaja tanpa tautan ke halaman lain: semuanya butuh
// backend yang sama.
export default function AppError({ error, retry }: ErrorInfo) {
  return (
    <main>
      <PageError error={error} retry={retry} title="FTM belum bisa dihubungi" />
    </main>
  );
}

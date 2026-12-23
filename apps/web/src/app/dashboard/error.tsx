"use client";

import type { ErrorInfo } from "next/error";

import { PageError } from "@/components/ui/page-error";

// Berlaku untuk semua halaman di bawah /dashboard.
export default function DashboardError({ error, retry }: ErrorInfo) {
  return (
    <PageError
      error={error}
      retry={retry}
      title="Halaman ini belum bisa dibuka"
    />
  );
}

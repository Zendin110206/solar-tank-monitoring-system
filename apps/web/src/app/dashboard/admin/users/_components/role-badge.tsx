import { ShieldCheck, UserRound } from "lucide-react";

import { getRoleLabel } from "@/features/auth/domain/role-label";
import type { AuthRole } from "@/features/auth/types/auth";

// Admin diberi warna penuh karena bisa menghapus data dan mengatur akun lain.
export function RoleBadge({ role }: { role: AuthRole }) {
  const Icon = role === "admin" ? ShieldCheck : UserRound;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold ${
        role === "admin"
          ? "bg-brand-navy-deep text-white"
          : "bg-brand-navy-deep/[0.08] text-brand-navy-deep"
      }`}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {getRoleLabel(role)}
    </span>
  );
}

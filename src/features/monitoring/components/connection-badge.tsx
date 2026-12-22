import {
  STATUS_BADGE_CLASS,
  STATUS_DOT_CLASS,
} from "@/components/ui/status-tone";
import type { SimpleDashboardConnection } from "../domain/simple-dashboard-model";

type ConnectionTone = "danger" | "success" | "warning";

// Satu nama dan satu warna untuk status sambungan alat, dipakai kartu, peta,
// dan kotak ringkasan.
export const CONNECTION_STATUS: Record<
  SimpleDashboardConnection,
  { label: string; tone: ConnectionTone }
> = {
  delayed: { label: "Terlambat", tone: "warning" },
  offline: { label: "Offline", tone: "danger" },
  online: { label: "Online", tone: "success" },
};

export function ConnectionBadge({
  connection,
}: {
  connection: SimpleDashboardConnection;
}) {
  const { label, tone } = CONNECTION_STATUS[connection];

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ${STATUS_BADGE_CLASS[tone]}`}
    >
      <span
        aria-hidden="true"
        className={`size-1.5 rounded-full ${STATUS_DOT_CLASS[tone]}`}
      />
      {label}
    </span>
  );
}

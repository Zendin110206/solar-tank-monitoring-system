import type { ReactNode } from "react";

export type InfoItem = { label: string; value: ReactNode };

// Daftar nama dan nilai: nama di kiri, nilai di kanan, garis tipis di antaranya.
export function InfoList({ items }: { items: readonly InfoItem[] }) {
  return (
    <dl className="divide-y divide-zinc-100 text-sm">
      {items.map((item) => (
        <div
          className="flex items-baseline justify-between gap-6 py-2.5 first:pt-0 last:pb-0"
          key={item.label}
        >
          <dt className="shrink-0 text-zinc-500">{item.label}</dt>
          <dd className="min-w-0 break-words text-right font-medium text-zinc-900">
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

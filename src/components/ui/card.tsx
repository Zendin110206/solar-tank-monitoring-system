import type { HTMLAttributes, ReactNode } from "react";

// Kartu putih standar: tepi abu-abu tipis, sudut membulat, bayangan lembut.
// Kelas tambahan (misalnya animate-soft-fade atau mt-5) ditaruh di depan kelas dasar.
const CARD_CLASS = "rounded-xl border border-zinc-200 bg-white p-5 shadow-sm";

type CardProps = HTMLAttributes<HTMLElement> & {
  as?: "article" | "div" | "section";
};

export function Card({
  as: Element = "section",
  className,
  ...props
}: CardProps) {
  return (
    <Element
      className={className ? `${className} ${CARD_CLASS}` : CARD_CLASS}
      {...props}
    />
  );
}

// Judul di dalam kartu, dengan penjelasan singkat dan aksi di kanan bila perlu.
export function CardTitle({
  action,
  children,
  description,
}: {
  action?: ReactNode;
  children: ReactNode;
  description?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-4 gap-y-2">
      <div className="min-w-0">
        <h2 className="text-base font-semibold text-zinc-950">{children}</h2>
        {description ? (
          <p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-500">
            {description}
          </p>
        ) : null}
      </div>
      {action}
    </div>
  );
}

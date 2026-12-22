import type { ReactNode } from "react";

// Panel navy dengan pita merah seperti di menu samping, untuk satu bagian
// terpenting di sebuah halaman. Paling banyak satu per halaman, supaya tetap
// menonjol di antara kartu putih.
export function BrandPanel({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`relative isolate min-w-0 overflow-hidden rounded-xl bg-brand-navy-deep p-5 text-white shadow-sm sm:p-6 ${className}`}
    >
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 size-full"
        preserveAspectRatio="xMaxYMax slice"
        viewBox="0 0 640 200"
      >
        <defs>
          <linearGradient id="brand-panel-ribbon" x1="0" x2="1" y1="0" y2="0">
            <stop
              className="[stop-color:var(--color-brand-crimson)]"
              offset="0"
              stopOpacity="0.1"
            />
            <stop
              className="[stop-color:var(--color-brand-accent)]"
              offset="0.6"
              stopOpacity="0.9"
            />
            <stop
              className="[stop-color:var(--color-brand-crimson)]"
              offset="1"
              stopOpacity="0.7"
            />
          </linearGradient>
          <linearGradient id="brand-panel-glow" x1="0" x2="1" y1="1" y2="0">
            <stop
              className="[stop-color:var(--color-brand-crimson)]"
              offset="0.45"
              stopOpacity="0"
            />
            <stop
              className="[stop-color:var(--color-brand-crimson)]"
              offset="1"
              stopOpacity="0.4"
            />
          </linearGradient>
        </defs>
        <rect fill="url(#brand-panel-glow)" height="200" width="640" />
        <path
          d="M420 200C510 190 584 138 640 46V82C592 154 536 192 474 200Z"
          fill="url(#brand-panel-ribbon)"
        />
        <path
          d="M500 200C556 188 604 152 640 104"
          fill="none"
          stroke="white"
          strokeOpacity="0.16"
        />
      </svg>
      {children}
    </section>
  );
}

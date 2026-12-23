import { formatNumber } from "@/lib/format";
import {
  formatRuntimeRange,
  getRuntimeLevel,
  getRuntimeScalePosition,
  RUNTIME_LEVELS,
} from "../domain/runtime-levels";

const SEGMENT_CLASS = {
  critical: "bg-red-600",
  normal: "bg-brand-navy-deep",
  warning: "bg-amber-400",
} as const;

const LABEL_CLASS = {
  critical: "text-red-700",
  normal: "text-zinc-600",
  warning: "text-amber-700",
} as const;

// Berapa lama solar ini cukup untuk genset, dan di kategori mana letaknya.
export function RuntimeScale({
  consumptionLiterPerHour,
  runtimeHour,
  unknownNote = "Dihitung setelah alat mengirim bacaan pertama.",
}: {
  consumptionLiterPerHour: number;
  runtimeHour: number | null;
  unknownNote?: string;
}) {
  const level = runtimeHour === null ? null : getRuntimeLevel(runtimeHour);

  return (
    <div>
      <p className="text-3xl font-semibold tabular-nums text-brand-navy-deep">
        {runtimeHour === null ? "-" : `${formatNumber(runtimeHour, 0)} jam`}
      </p>
      <p
        className={`mt-1 text-sm ${level ? LABEL_CLASS[level.tone] : "text-zinc-500"}`}
      >
        {level ? (
          <>
            <span className="font-semibold">{level.label}</span>.{" "}
            {level.description}
          </>
        ) : (
          unknownNote
        )}
      </p>

      <div aria-hidden="true" className="relative mt-6">
        <div className="grid grid-cols-6 gap-0.5 overflow-hidden rounded-full">
          {RUNTIME_LEVELS.map((item) => (
            <span
              className={`h-2.5 ${SEGMENT_CLASS[item.tone]} ${
                level && item !== level ? "opacity-25" : ""
              }`}
              key={item.label}
            />
          ))}
        </div>
        {runtimeHour === null ? null : (
          <span
            className="absolute -top-1.5 h-5.5 w-1 -translate-x-1/2 rounded-full bg-zinc-950 ring-2 ring-white"
            style={{ left: `${getRuntimeScalePosition(runtimeHour) * 100}%` }}
          />
        )}
        <div className="mt-2 grid grid-cols-6 text-xs tabular-nums text-zinc-500">
          {RUNTIME_LEVELS.map((item) => (
            <span key={item.label}>{item.fromHour}</span>
          ))}
        </div>
      </div>

      <p className="mt-4 text-sm leading-6 text-zinc-500">
        Perkiraan dengan konsumsi {formatNumber(consumptionLiterPerHour, 2)}{" "}
        liter per jam.
      </p>
      <details className="mt-1 text-sm">
        <summary className="cursor-pointer rounded font-semibold text-brand-navy-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-navy-deep/40">
          Arti setiap kategori
        </summary>
        <dl className="mt-2 divide-y divide-zinc-100">
          {RUNTIME_LEVELS.map((item) => (
            <div className="flex justify-between gap-4 py-2" key={item.label}>
              <dt className="font-medium text-zinc-900">{item.label}</dt>
              <dd className="text-right text-zinc-500">
                {formatRuntimeRange(item)}
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );
}

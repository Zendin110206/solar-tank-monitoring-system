import type { SimpleTankTrendModel } from "@/features/monitoring/domain/simple-tank-detail-model";
import { formatNumber } from "@/lib/format";

const MAX_ROWS = 12;

// Satu jam terakhir sebagai angka. Selebihnya ada di grafik dan berkas CSV.
export function RecentReadings({
  capacityLiter,
  trend,
}: {
  capacityLiter: number;
  trend: SimpleTankTrendModel;
}) {
  const points = trend.points.slice(-MAX_ROWS).reverse();

  if (points.length === 0) {
    return (
      <p className="text-sm leading-6 text-zinc-500">
        Tidak ada bacaan dalam 24 jam terakhir.
      </p>
    );
  }

  return (
    <div className="-mx-5 overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead className="border-y border-zinc-200 bg-zinc-50 text-left text-xs text-zinc-500">
          <tr>
            <th className="py-2.5 pl-5 pr-3 font-semibold" scope="col">
              Waktu (WIB)
            </th>
            <th className="px-3 py-2.5 font-semibold" scope="col">
              Isi
            </th>
            <th className="px-3 py-2.5 font-semibold" scope="col">
              Volume
            </th>
            <th className="py-2.5 pl-3 pr-5 font-semibold" scope="col">
              Jumlah kiriman
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 tabular-nums text-zinc-900">
          {points.map((point) => (
            <tr key={point.bucketStart}>
              <td className="whitespace-nowrap py-2.5 pl-5 pr-3">
                {point.fullTimeLabel}
              </td>
              <td className="px-3 py-2.5">
                {formatNumber((point.volumeLiter / capacityLiter) * 100, 1)}%
              </td>
              <td className="whitespace-nowrap px-3 py-2.5">
                {formatNumber(point.volumeLiter, 1)} L
              </td>
              <td className="py-2.5 pl-3 pr-5">{point.sampleCount}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

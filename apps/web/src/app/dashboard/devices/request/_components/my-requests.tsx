import { Card, CardTitle } from "@/components/ui/card";
import { getDeviceRequestStatusClass } from "@/features/devices/components/device-request-status";
import { getDeviceRequestStatusLabel } from "@/features/devices/domain/device-request";
import { getRequesterNextStep } from "@/features/devices/domain/request-progress";
import type { MonitoringDeviceRequest } from "@/features/monitoring/types/monitoring";
import { formatDateTimeJakarta, formatNumber } from "@/lib/format";

const COLUMNS_CLASS =
  "md:grid-cols-[minmax(0,1.1fr)_minmax(0,1.6fr)_10rem] md:gap-x-6";

export function MyRequests({
  requests,
}: {
  requests: MonitoringDeviceRequest[];
}) {
  return (
    <Card className="min-w-0 overflow-hidden !p-0">
      <div className="p-5">
        <CardTitle>Pengajuanmu</CardTitle>
      </div>
      {requests.length === 0 ? (
        <p className="border-t border-zinc-200 px-5 py-10 text-center text-sm text-zinc-500">
          Belum ada perangkat yang kamu ajukan.
        </p>
      ) : (
        <>
          <div
            aria-hidden="true"
            className={`hidden border-y border-zinc-200 bg-zinc-50 px-5 py-2.5 text-xs font-semibold text-zinc-500 md:grid ${COLUMNS_CLASS}`}
          >
            <span>Lokasi</span>
            <span>Keadaan</span>
            <span>Diajukan</span>
          </div>
          <ul className="divide-y divide-zinc-100 border-t border-zinc-200 md:border-t-0">
            {requests.map((request) => (
              <li
                className={`grid gap-y-3 px-5 py-4 text-sm leading-6 ${COLUMNS_CLASS}`}
                key={request.id}
              >
                <div className="min-w-0">
                  <p className="break-words font-semibold text-zinc-950">
                    {request.siteName}
                  </p>
                  <p className="break-words text-zinc-500">
                    {request.tankShape === "rectangular" ? "Balok" : "Silinder"}
                    , {formatNumber(request.capacityLiter, 0)} liter
                  </p>
                </div>
                <div className="min-w-0">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${getDeviceRequestStatusClass(request.status)}`}
                  >
                    {getDeviceRequestStatusLabel(request.status)}
                  </span>
                  {request.rejectionReason ? (
                    <p className="mt-1.5 break-words text-zinc-900">
                      Alasan admin: {request.rejectionReason}
                    </p>
                  ) : null}
                  <p className="mt-1 break-words text-zinc-600">
                    {getRequesterNextStep(request.status)}
                  </p>
                </div>
                <p className="text-zinc-500">
                  {formatDateTimeJakarta(request.createdAt)}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

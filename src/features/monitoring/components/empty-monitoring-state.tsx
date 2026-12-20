import Link from "next/link";
import { Card } from "@/components/ui/card";
import { SECONDARY_BUTTON_CLASS } from "@/components/ui/button-class";

export function EmptyMonitoringState() {
  return (
    <Card className="text-center">
      <h2 className="text-xl font-semibold text-zinc-950">
        Belum ada perangkat terdaftar
      </h2>
      <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-zinc-600">
        Daftarkan perangkat pertama untuk menampilkan lokasi, tangki, dan data
        pemantauan.
      </p>
      <Link
        href="/dashboard/devices/request"
        className={`mt-5 ${SECONDARY_BUTTON_CLASS}`}
      >
        Ajukan Perangkat
      </Link>
    </Card>
  );
}

import type { Metadata } from "next";

import {
  DashboardPage,
  PageHeader,
} from "@/components/dashboard/dashboard-page";
import { Card } from "@/components/ui/card";
import {
  listDeviceHardwareProfiles,
  listDeviceRequestsForUser,
} from "@web/backend/devices";
import { requirePageUser } from "@web/backend/guards";
import { getMonitoringStorageDriver } from "@web/backend/storage";
import { DeviceRequestForm } from "./_components/device-request-form";
import { MyRequests } from "./_components/my-requests";

export const metadata: Metadata = {
  title: "Pengajuan Perangkat | FTM",
  description: "Daftarkan alat baru untuk satu tangki.",
};

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export default async function DeviceRequestPage() {
  const user = await requirePageUser();
  const isAvailable = (await getMonitoringStorageDriver()) === "mysql";
  const [hardwareProfiles, requests] = isAvailable
    ? await Promise.all([
        listDeviceHardwareProfiles({ activeOnly: true }),
        listDeviceRequestsForUser(user.id),
      ])
    : [[], []];

  return (
    <DashboardPage width="narrow">
      <PageHeader
        description="Daftarkan alat baru untuk satu tangki. Admin memeriksanya sebelum paket programnya dibuat."
        title="Pengajuan Perangkat"
      />
      {isAvailable ? (
        <>
          <DeviceRequestForm
            hardwareProfiles={hardwareProfiles}
            requesterEmail={user.email}
          />
          <MyRequests requests={requests} />
        </>
      ) : (
        <Card>
          <p className="text-sm leading-6 text-zinc-600">
            Pengajuan perangkat memerlukan database MySQL, yang belum diaktifkan
            di server ini.
          </p>
        </Card>
      )}
    </DashboardPage>
  );
}

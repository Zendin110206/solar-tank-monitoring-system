import { requireApiUser } from "@/features/auth/server/auth-guards";
import { getMonitoringReferenceData } from "@/features/monitoring/server/monitoring-registry";
import { getTankDailyHistory } from "@/features/monitoring/server/monitoring-storage";
import type { NextRequest } from "next/server";
import { jsonError, jsonOk } from "@/lib/http/json-response";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Rata-rata isi per tanggal sejak bacaan pertama, untuk rentang "Semua".
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ tankId: string }> },
) {
  const auth = await requireApiUser(request);

  if (!auth.ok) {
    return auth.response;
  }

  const { tankId } = await params;
  const { tanks } = await getMonitoringReferenceData();

  if (!tanks.some((tank) => tank.id === tankId)) {
    return jsonError("Tangki tidak ditemukan.", 404);
  }

  return jsonOk({
    generatedAt: new Date().toISOString(),
    items: await getTankDailyHistory(tankId),
    tankId,
  });
}

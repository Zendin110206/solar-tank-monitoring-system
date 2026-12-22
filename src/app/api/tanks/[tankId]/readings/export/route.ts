import { requireApiUser } from "@/features/auth/server/auth-guards";
import { getMonitoringReferenceData } from "@/features/monitoring/server/monitoring-registry";
import {
  getTankDailyHistory,
  listMonitoringReadingsForTankInRange,
} from "@/features/monitoring/server/monitoring-storage";
import {
  buildReadingExportPeriod,
  createTankDailyCsv,
  createTankReadingsCsv,
  createTankReadingsCsvFilename,
  getDailyExportFilenameSegment,
  parseReadingExportRange,
} from "@/features/monitoring/domain/readings-export";
import type { ChartRangeKey } from "@/features/monitoring/domain/chart-history";
import type { Tank } from "@/features/monitoring/types/monitoring";
import type { NextRequest } from "next/server";
import { jsonError } from "@/lib/http/json-response";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

async function createDailyExport(tank: Tank) {
  const history = await getTankDailyHistory(tank.id);

  return {
    content: createTankDailyCsv(history, tank.capacityLiter),
    filenameSegment: getDailyExportFilenameSegment(history),
  };
}

async function createReadingsExport(tank: Tank, rangeKey: ChartRangeKey) {
  const period = buildReadingExportPeriod(rangeKey, new Date());
  const readings = await listMonitoringReadingsForTankInRange({
    end: period.end.toISOString(),
    start: period.start.toISOString(),
    tankId: tank.id,
  });

  return {
    content: createTankReadingsCsv(readings, period),
    filenameSegment: period.filenameSegment,
  };
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ tankId: string }> },
) {
  const auth = await requireApiUser(request);

  if (!auth.ok) {
    return auth.response;
  }

  const { tankId } = await params;
  const rangeKey = parseReadingExportRange(
    request.nextUrl.searchParams.get("range"),
  );

  if (rangeKey === null) {
    return jsonError(
      "Range export tidak dikenal. Gunakan day, week, month, atau all.",
      400,
    );
  }

  const referenceData = await getMonitoringReferenceData();
  const tank = referenceData.tanks.find((item) => item.id === tankId);

  if (!tank) {
    return jsonError("Tangki tidak ditemukan.", 404);
  }

  const site = referenceData.sites.find((item) => item.id === tank.siteId);
  const { content, filenameSegment } =
    rangeKey === "all"
      ? await createDailyExport(tank)
      : await createReadingsExport(tank, rangeKey);
  const filename = createTankReadingsCsvFilename({
    period: { filenameSegment },
    siteCode: site?.code,
    tankId: tank.id,
    tankName: tank.name,
  });

  return new Response(content, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Content-Type": "text/csv; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

import "server-only";

import { serverEnv } from "@/lib/config/server-env";
import type { Reading } from "../types/monitoring";
import {
  getMonitoringReadings,
  saveMonitoringReadingToMemory,
} from "./telemetry-store";
import {
  listLatestMonitoringReadingsByTankFromMysql,
  listMonitoringReadingsForTankInRangeFromMysql,
  listMonitoringReadingsForTankFromMysql,
  listMonitoringReadingsFromMysql,
  listTankDailyVolumesFromMysql,
  listTankVolumeSamplesFromMysql,
  saveMonitoringReadingToMysql,
} from "./repositories/mysql-reading-repository";
import {
  buildDailyHistory,
  buildTankChartHistory,
  type ChartHistoryPoint,
  getChartWindow,
  type TankChartHistory,
} from "../domain/chart-history";
import { selectLatestReadingPerTank } from "../domain/latest-reading";

export type MonitoringStorageDriver = "memory" | "mysql";

type MonitoringStorageSource = {
  configuredDriver: MonitoringStorageDriver;
  activeDriver: MonitoringStorageDriver;
  isFallback: boolean;
  label: string;
};

type SaveMonitoringReadingResult = {
  reading: Reading;
  storage: MonitoringStorageDriver;
};

type ListMonitoringReadingsResult = {
  readings: Reading[];
  source: MonitoringStorageSource;
};

export function getMonitoringStorageDriver(
  envValue = serverEnv.SOLAR_TANK_STORAGE_DRIVER,
): MonitoringStorageDriver {
  return envValue?.trim().toLowerCase() === "mysql" ? "mysql" : "memory";
}

function createStorageSource({
  configuredDriver,
  activeDriver,
  isFallback = false,
}: {
  configuredDriver: MonitoringStorageDriver;
  activeDriver: MonitoringStorageDriver;
  isFallback?: boolean;
}): MonitoringStorageSource {
  if (configuredDriver === "mysql" && activeDriver === "mysql") {
    return {
      configuredDriver,
      activeDriver,
      isFallback,
      label: "Database MySQL",
    };
  }

  if (configuredDriver === "mysql" && activeDriver === "memory") {
    return {
      configuredDriver,
      activeDriver,
      isFallback: true,
      label: "Memory fallback",
    };
  }

  return {
    configuredDriver,
    activeDriver,
    isFallback,
    label: "Memory lokal",
  };
}

export async function listMonitoringReadingsWithSource(): Promise<ListMonitoringReadingsResult> {
  const configuredDriver = getMonitoringStorageDriver();

  if (configuredDriver !== "mysql") {
    return {
      readings: getMonitoringReadings(),
      source: createStorageSource({
        configuredDriver,
        activeDriver: "memory",
      }),
    };
  }

  const mysqlReadings = await listMonitoringReadingsFromMysql();

  return {
    readings: mysqlReadings,
    source: createStorageSource({
      configuredDriver,
      activeDriver: "mysql",
    }),
  };
}

export async function listLatestMonitoringReadingsByTankWithSource(): Promise<ListMonitoringReadingsResult> {
  const configuredDriver = getMonitoringStorageDriver();

  if (configuredDriver !== "mysql") {
    return {
      readings: selectLatestReadingPerTank(getMonitoringReadings()),
      source: createStorageSource({
        configuredDriver,
        activeDriver: "memory",
      }),
    };
  }

  return {
    readings: await listLatestMonitoringReadingsByTankFromMysql(),
    source: createStorageSource({
      configuredDriver,
      activeDriver: "mysql",
    }),
  };
}

export async function listMonitoringReadings(): Promise<Reading[]> {
  const result = await listMonitoringReadingsWithSource();
  return result.readings;
}

export async function listMonitoringReadingsForTank(
  tankId: string,
  limit?: number,
): Promise<Reading[]> {
  if (getMonitoringStorageDriver() === "mysql") {
    return listMonitoringReadingsForTankFromMysql(tankId, limit);
  }

  return getMonitoringReadings()
    .filter((reading) => reading.tankId === tankId)
    .sort((first, second) => {
      return (
        new Date(first.receivedAt).getTime() -
        new Date(second.receivedAt).getTime()
      );
    });
}

// Riwayat ringkas untuk grafik satu tangki: paling banyak sekitar 490 titik,
// berapa pun banyaknya bacaan yang tersimpan.
export async function getTankChartHistory(
  tankId: string,
): Promise<TankChartHistory> {
  const now = new Date();
  const samples =
    getMonitoringStorageDriver() === "mysql"
      ? await listTankVolumeSamplesFromMysql({
          start: getChartWindow("month", now).start,
          tankId,
        })
      : getMonitoringReadings().filter((reading) => reading.tankId === tankId);

  return buildTankChartHistory(samples, now);
}

// Riwayat sejak bacaan pertama: satu titik per tanggal. Hanya diminta saat orang
// memilih rentang "Semua", bukan setiap kali halaman disegarkan.
export async function getTankDailyHistory(
  tankId: string,
): Promise<ChartHistoryPoint[]> {
  if (getMonitoringStorageDriver() === "mysql") {
    return listTankDailyVolumesFromMysql(tankId);
  }

  return buildDailyHistory(
    getMonitoringReadings().filter((reading) => reading.tankId === tankId),
  );
}

export async function listMonitoringReadingsForTankInRange({
  end,
  start,
  tankId,
}: {
  end: string;
  start: string;
  tankId: string;
}): Promise<Reading[]> {
  if (getMonitoringStorageDriver() === "mysql") {
    return listMonitoringReadingsForTankInRangeFromMysql({
      end,
      start,
      tankId,
    });
  }

  const startTime = Date.parse(start);
  const endTime = Date.parse(end);

  return getMonitoringReadings()
    .filter((reading) => {
      const receivedTime = Date.parse(reading.receivedAt);

      return (
        reading.tankId === tankId &&
        Number.isFinite(receivedTime) &&
        receivedTime >= startTime &&
        receivedTime < endTime
      );
    })
    .sort((first, second) => {
      return (
        new Date(first.receivedAt).getTime() -
        new Date(second.receivedAt).getTime()
      );
    });
}

export async function saveMonitoringReading(
  reading: Reading,
): Promise<SaveMonitoringReadingResult> {
  if (getMonitoringStorageDriver() === "mysql") {
    return {
      reading: await saveMonitoringReadingToMysql(reading),
      storage: "mysql",
    };
  }

  return {
    reading: saveMonitoringReadingToMemory(reading),
    storage: "memory",
  };
}

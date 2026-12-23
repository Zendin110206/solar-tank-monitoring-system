import "server-only";
import { getCurrentSessionUser } from "@/features/auth/server/auth-session";
import { createAdminActionCsrfToken } from "@/features/auth/server/auth-csrf";
import { isAccessRequestEnabled } from "@/features/auth/server/auth-config";
import { listCurrentUserSessions } from "@/features/auth/server/auth-service";
import { withPhotoVersions } from "@/features/auth/server/photo-service";
import {
  listAuthUsersForAdmin,
  listPendingAccessRequests,
} from "@/features/auth/server/user-admin-service";
import { parseAuditEventGroup } from "@/features/auth/domain/audit-events";
import { listAuthAuditEvents } from "@/features/auth/server/audit-service";
import {
  getMonitoringReferenceData,
  getMonitoringReferenceDataWithSource,
} from "@/features/monitoring/server/monitoring-registry";
import {
  getMonitoringStorageDriver,
  getTankChartHistory,
  listLatestMonitoringReadingsByTankWithSource,
  listMonitoringReadingsForTank,
  listMonitoringReadingsForTankInRange,
} from "@/features/monitoring/server/monitoring-storage";
import {
  listDeviceRequestsForAdmin,
  listDeviceRequestsForUser,
  listDeviceFirmwareStatus,
  listDeviceFirmwareTemplates,
  listDeviceHardwareProfiles,
} from "@/features/devices/server/device-request-service";
import { listRemoteMaintenanceStatus } from "@/features/devices/server/remote-maintenance-service";

export class QueryAccessError extends Error {
  constructor(public status: number) {
    super("Akses data tidak tersedia.");
  }
}
const adminQueries = new Set([
  "csrf",
  "users",
  "pendingUsers",
  "audit",
  "deviceRequestsAdmin",
  "firmwareTemplates",
  "deviceFirmwareStatus",
  "remoteMaintenance",
]);
function text(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || value.length > 200)
    throw new QueryAccessError(400);
  return value;
}
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new QueryAccessError(400);
  return value as Record<string, unknown>;
}

export async function executeWebQuery(name: string, args: unknown[]) {
  if (name === "settings") return isAccessRequestEnabled();
  const user = await getCurrentSessionUser();
  if (name === "session")
    return user ? (await withPhotoVersions([user]))[0] : null;
  if (!user) throw new QueryAccessError(401);
  if (adminQueries.has(name) && user.role !== "admin")
    throw new QueryAccessError(403);

  switch (name) {
    case "csrf":
      return createAdminActionCsrfToken(user.sessionId);
    case "storage":
      return getMonitoringStorageDriver();
    case "reference":
      return getMonitoringReferenceData();
    case "referenceSource":
      return getMonitoringReferenceDataWithSource();
    case "latestReadings":
      return listLatestMonitoringReadingsByTankWithSource();
    case "tankHistory":
      return getTankChartHistory(text(args[0]));
    // Dipakai situs web versi 0.4.0 yang mungkin masih terpasang saat backend
    // sudah diperbarui. Versi sekarang memakai "tankHistory", yang jauh lebih kecil.
    case "readings": {
      const limit = args[1] === undefined ? undefined : Number(args[1]);
      if (
        limit !== undefined &&
        (!Number.isInteger(limit) || limit < 1 || limit > 10000)
      )
        throw new QueryAccessError(400);
      return listMonitoringReadingsForTank(text(args[0]), limit);
    }
    case "readingsRange": {
      const input = record(args[0]);
      const start = text(input.start),
        end = text(input.end);
      if (
        !Number.isFinite(Date.parse(start)) ||
        !Number.isFinite(Date.parse(end)) ||
        Date.parse(start) >= Date.parse(end)
      )
        throw new QueryAccessError(400);
      return listMonitoringReadingsForTankInRange({
        tankId: text(input.tankId),
        start,
        end,
      });
    }
    case "sessions":
      return listCurrentUserSessions({ user });
    case "deviceRequestsUser":
      return listDeviceRequestsForUser(user.id);
    case "deviceRequestsAdmin":
      return listDeviceRequestsForAdmin();
    case "hardwareProfiles":
      return listDeviceHardwareProfiles({
        activeOnly:
          user.role !== "admin" || record(args[0] ?? {}).activeOnly === true,
      });
    case "firmwareTemplates":
      // Hanya admin (adminQueries): pilihan firmware saat menyetujui dan
      // saat menyiapkan paket ganti firmware.
      return listDeviceFirmwareTemplates({ activeOnly: true });
    case "deviceFirmwareStatus":
      // Hanya admin: firmware terpasang dan paket ganti firmware yang menunggu.
      return listDeviceFirmwareStatus();
    case "remoteMaintenance":
      // Hanya admin: laporan check-in, setelan jarak jauh, dan pembaruan program.
      return listRemoteMaintenanceStatus();
    case "pendingUsers":
      return listPendingAccessRequests();
    case "users": {
      const directory = await listAuthUsersForAdmin(
        record(args[0] ?? {}) as Parameters<typeof listAuthUsersForAdmin>[0],
      );
      return {
        ...directory,
        users: await withPhotoVersions(directory.users),
      };
    }
    case "audit":
      return listAuthAuditEvents(parseAuditEventGroup(args[0]));
    default:
      throw new QueryAccessError(404);
  }
}

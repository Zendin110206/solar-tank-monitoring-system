import "server-only";

import { revalidatePath } from "next/cache";

import { getAppBaseUrl } from "@/features/auth/server/auth-config";
import { assertValidAdminActionCsrf } from "@/features/auth/server/auth-csrf";
import { requirePageAdmin } from "@/features/auth/server/auth-guards";
import { sendDevicePackageReadyEmail } from "@/features/devices/server/device-package-email";
import {
  approveDeviceRequest,
  prepareFirmwareChangePackage,
  recordDevicePackageEmailDelivery,
  refreshDevicePackageDownload,
  rejectDeviceRequest,
  reissueDevicePackage,
  revokeDeviceProvisioning,
  type DevicePackageAdminMutationResult,
} from "@/features/devices/server/device-request-service";
import {
  cancelFirmwareUpdate,
  saveRemoteConfigChange,
} from "@/features/devices/server/remote-maintenance-service";
import { parsePercentTenths } from "@/features/devices/domain/remote-maintenance";
import {
  cleanupMonitoringDeviceRequests,
  resetMonitoringDeviceData,
} from "@/features/admin/server/maintenance-service";
import { getMonitoringStorageDriver } from "@/features/monitoring/server/monitoring-storage";
import { formatNumber } from "@/lib/format";
import { getSafeErrorMessage } from "@/lib/safe-error-message";
import { getRequiredFormValue, parseDecimal } from "@/lib/http/form-data";
import { isDeviceRequestSchemaError } from "@/features/devices/server/device-request-schema-error";
import {
  ADMIN_DEVICE_REQUEST_PATH,
  CLEANUP_SINGLE_CONFIRMATION,
  USER_DEVICE_REQUEST_PATH,
} from "@/features/devices/domain/device-request-constants";
const CLEANUP_SELECTED_CONFIRMATION = "BERSIHKAN PILIHAN DEVICE";
const RESET_DEVICE_DATA_CONFIRMATION = "BERSIHKAN SEMUA DATA DEVICE";

export type DeviceRequestAdminActionState = {
  status: "idle" | "success" | "error";
  message: string;
  downloadUrl?: string;
};

function getActionError(error: unknown): DeviceRequestAdminActionState {
  // Kunci publik tanda tangan salah format: pesan yang jelas untuk admin,
  // bukan galat umum (paket v2 tidak bisa dibuat sampai env diperbaiki).
  if (error instanceof Error && error.name === "FirmwareSigningKeyError") {
    return {
      status: "error",
      message: `${error.message} Perbaiki pengaturan server lalu coba lagi.`,
    };
  }
  if (isDeviceRequestSchemaError(error)) {
    return {
      status: "error",
      message:
        "Aksi belum bisa diproses karena struktur database pengajuan perangkat belum lengkap. Jalankan seluruh migration terbaru lalu coba lagi.",
    };
  }

  return {
    status: "error",
    message: getSafeErrorMessage(error, {
      fallbackMessage: "Aksi pengajuan perangkat belum bisa diproses.",
      internalMessage:
        "Aksi belum bisa diproses karena layanan database belum siap. Periksa migration dan koneksi database.",
    }),
  };
}

function getActionSuccess(message: string): DeviceRequestAdminActionState {
  return {
    status: "success",
    message,
  };
}

function formatResetSummary(totalRows: number): string {
  if (totalRows === 0) {
    return "Tidak ada data operasional perangkat yang perlu dibersihkan.";
  }

  return `${totalRows} baris data operasional perangkat berhasil dibersihkan. Akun, admin, template firmware, dan profil hardware tetap disimpan.`;
}

function formatCleanupSummary({
  matchedRequestCount,
  totalRows,
}: {
  matchedRequestCount: number;
  totalRows: number;
}): string {
  if (matchedRequestCount === 0) {
    return "Tidak ada pengajuan perangkat yang cocok untuk dibersihkan.";
  }

  return `${matchedRequestCount} pengajuan perangkat dibersihkan. ${totalRows} baris data terkait dihapus tanpa menghapus akun, template firmware, atau profil hardware.`;
}

function buildDevicePackageDownloadUrl(downloadToken: string): string {
  const url = new URL("/api/device-packages/download", getAppBaseUrl());
  url.searchParams.set("token", downloadToken);
  return url.toString();
}

function assertMysqlStorageIsReady() {
  if (getMonitoringStorageDriver() !== "mysql") {
    throw new Error("Tinjauan pengajuan perangkat memerlukan storage MySQL.");
  }
}

function revalidateMonitoringDevicePages() {
  revalidatePath(ADMIN_DEVICE_REQUEST_PATH);
  revalidatePath(USER_DEVICE_REQUEST_PATH);
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/ringkasan");
  revalidatePath("/dashboard/detail");
  revalidatePath("/dashboard/tanks/[tankId]", "page");
  revalidatePath("/dashboard/ringkas/tanks/[tankId]", "page");
}

// Kolom pilihan yang boleh kosong; kosong = perilaku bawaan.
function getOptionalFormValue(
  formData: FormData,
  name: string,
): string | undefined {
  const value = formData.get(name);
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function getRequestIdsFromForm(formData: FormData): string[] {
  return formData
    .getAll("requestIds")
    .map((value) => String(value).trim())
    .filter(Boolean);
}

export async function approveDeviceRequestAction(
  _state: DeviceRequestAdminActionState,
  formData: FormData,
): Promise<DeviceRequestAdminActionState> {
  const admin = await requirePageAdmin();

  try {
    assertValidAdminActionCsrf({ formData, sessionId: admin.sessionId });
    assertMysqlStorageIsReady();

    const requestId = getRequiredFormValue(formData, "requestId");
    const approval = await approveDeviceRequest({
      adminUserId: admin.id,
      appBaseUrl: getAppBaseUrl(),
      firmwareTemplateId: getOptionalFormValue(formData, "firmwareTemplateId"),
      requestId,
    });
    const email = await sendPackageEmailAndRecord({
      adminUserId: admin.id,
      result: approval,
    });

    revalidatePath(ADMIN_DEVICE_REQUEST_PATH);
    revalidatePath(USER_DEVICE_REQUEST_PATH);

    return {
      ...getActionSuccess(
        email.delivered
          ? "Pengajuan disetujui. Tautan paketnya sudah dikirim ke email pengaju."
          : "Pengajuan disetujui, tetapi emailnya belum terkirim. Unduh paketnya di sini, lalu berikan langsung kepada teknisi.",
      ),
      downloadUrl: email.downloadUrl,
    };
  } catch (error) {
    return getActionError(error);
  }
}

export async function rejectDeviceRequestAction(
  _state: DeviceRequestAdminActionState,
  formData: FormData,
): Promise<DeviceRequestAdminActionState> {
  const admin = await requirePageAdmin();

  try {
    assertValidAdminActionCsrf({ formData, sessionId: admin.sessionId });
    assertMysqlStorageIsReady();

    const requestId = getRequiredFormValue(formData, "requestId");
    const rejectionReason = getRequiredFormValue(formData, "rejectionReason");

    await rejectDeviceRequest({
      adminUserId: admin.id,
      rejectionReason,
      requestId,
    });

    revalidatePath(ADMIN_DEVICE_REQUEST_PATH);
    revalidatePath(USER_DEVICE_REQUEST_PATH);

    return getActionSuccess("Pengajuan perangkat berhasil ditolak.");
  } catch (error) {
    return getActionError(error);
  }
}

async function sendPackageEmailAndRecord({
  adminUserId,
  result,
}: {
  adminUserId: string;
  result: DevicePackageAdminMutationResult;
}): Promise<{
  delivered: boolean;
  downloadUrl: string;
}> {
  const { request } = result;
  const downloadUrl = buildDevicePackageDownloadUrl(result.downloadToken);
  const delivery = await sendDevicePackageReadyEmail(request.requesterEmail, {
    deviceCode: request.deviceCode,
    downloadExpiresAt: result.downloadExpiresAt,
    downloadUrl,
    firmwareVersion: result.firmwareVersion,
    packagePaths: result.packagePaths,
    purpose: result.package.packagePurpose,
    requestCode: request.requestCode,
    siteName: request.siteName,
  });

  await recordDevicePackageEmailDelivery({
    adminUserId,
    delivered: delivery.delivered,
    delivery: delivery.delivery,
    errorReason: delivery.delivered ? undefined : delivery.reason,
    packageId: result.package.id,
    requestId: request.id,
  }).catch(() => undefined);

  return {
    delivered: delivery.delivered,
    downloadUrl,
  };
}

export async function resendDevicePackageAction(
  _state: DeviceRequestAdminActionState,
  formData: FormData,
): Promise<DeviceRequestAdminActionState> {
  const admin = await requirePageAdmin();

  try {
    assertValidAdminActionCsrf({ formData, sessionId: admin.sessionId });
    assertMysqlStorageIsReady();

    const requestId = getRequiredFormValue(formData, "requestId");
    const refresh = await refreshDevicePackageDownload({
      adminUserId: admin.id,
      requestId,
    });
    const email = await sendPackageEmailAndRecord({
      adminUserId: admin.id,
      result: refresh,
    });

    revalidatePath(ADMIN_DEVICE_REQUEST_PATH);
    revalidatePath(USER_DEVICE_REQUEST_PATH);

    return {
      ...getActionSuccess(
        email.delivered
          ? "Tautan unduh yang baru sudah dikirim ke email pengaju."
          : "Tautan unduh yang baru sudah dibuat, tetapi emailnya belum terkirim. Unduh paketnya di sini, lalu berikan langsung kepada teknisi.",
      ),
      downloadUrl: email.downloadUrl,
    };
  } catch (error) {
    return getActionError(error);
  }
}

export async function reissueDevicePackageAction(
  _state: DeviceRequestAdminActionState,
  formData: FormData,
): Promise<DeviceRequestAdminActionState> {
  const admin = await requirePageAdmin();

  try {
    assertValidAdminActionCsrf({ formData, sessionId: admin.sessionId });
    assertMysqlStorageIsReady();

    const requestId = getRequiredFormValue(formData, "requestId");
    const reissue = await reissueDevicePackage({
      adminUserId: admin.id,
      appBaseUrl: getAppBaseUrl(),
      firmwareTemplateId: getOptionalFormValue(formData, "firmwareTemplateId"),
      requestId,
    });
    const email = await sendPackageEmailAndRecord({
      adminUserId: admin.id,
      result: reissue,
    });

    revalidatePath(ADMIN_DEVICE_REQUEST_PATH);
    revalidatePath(USER_DEVICE_REQUEST_PATH);

    return {
      ...getActionSuccess(
        email.delivered
          ? "Paket dengan kunci baru sudah dibuat. Tautannya sudah dikirim ke email pengaju."
          : "Paket dengan kunci baru sudah dibuat, tetapi emailnya belum terkirim. Unduh paketnya di sini, lalu berikan langsung kepada teknisi.",
      ),
      downloadUrl: email.downloadUrl,
    };
  } catch (error) {
    return getActionError(error);
  }
}

// Tidak dikirim = tidak diubah (situs versi sebelumnya belum punya kolomnya). Kolom
// yang dikosongkan ditolak oleh aturan jarak sensor.
function getSensorReference(formData: FormData): number | undefined {
  const value = formData.get("sensorMountHeightCm");
  return typeof value === "string" ? parseDecimal(value) : undefined;
}

function describeWhatStaysForNow(
  change: { fromCm: number; toCm: number } | null,
): string {
  return change
    ? `Kunci lama dan jarak sensor ${formatNumber(change.fromCm, 2)} cm tetap berlaku sampai firmware baru mengirim pertama kali. Sesudah itu FTM memakai ${formatNumber(change.toCm, 2)} cm.`
    : "Kunci lama tetap berlaku sampai firmware baru mengirim pertama kali.";
}

// Paket ganti firmware untuk perangkat yang sudah aktif (hanya admin). Perangkat
// dan riwayatnya tetap; kunci lama berlaku sampai kunci baru dipakai pertama kali.
export async function prepareFirmwareChangePackageAction(
  _state: DeviceRequestAdminActionState,
  formData: FormData,
): Promise<DeviceRequestAdminActionState> {
  const admin = await requirePageAdmin();

  try {
    assertValidAdminActionCsrf({ formData, sessionId: admin.sessionId });
    assertMysqlStorageIsReady();

    const requestId = getRequiredFormValue(formData, "requestId");
    const firmwareTemplateId = getRequiredFormValue(
      formData,
      "firmwareTemplateId",
    );
    const prepared = await prepareFirmwareChangePackage({
      adminUserId: admin.id,
      appBaseUrl: getAppBaseUrl(),
      firmwareTemplateId,
      requestId,
      sensorMountHeightCm: getSensorReference(formData),
    });
    const email = await sendPackageEmailAndRecord({
      adminUserId: admin.id,
      result: prepared,
    });
    const delivery = email.delivered
      ? "Paket ganti firmware sudah dibuat dan tautannya sudah dikirim ke email pengaju."
      : "Paket ganti firmware sudah dibuat, tetapi emailnya belum terkirim. Unduh paketnya di sini.";

    revalidatePath(ADMIN_DEVICE_REQUEST_PATH);

    return {
      ...getActionSuccess(
        `${delivery} ${describeWhatStaysForNow(prepared.sensorReferenceChange)}`,
      ),
      downloadUrl: email.downloadUrl,
    };
  } catch (error) {
    return getActionError(error);
  }
}

export async function revokeDeviceProvisioningAction(
  _state: DeviceRequestAdminActionState,
  formData: FormData,
): Promise<DeviceRequestAdminActionState> {
  const admin = await requirePageAdmin();

  try {
    assertValidAdminActionCsrf({ formData, sessionId: admin.sessionId });
    assertMysqlStorageIsReady();

    const requestId = getRequiredFormValue(formData, "requestId");

    await revokeDeviceProvisioning({
      adminUserId: admin.id,
      requestId,
    });

    revalidatePath(ADMIN_DEVICE_REQUEST_PATH);
    revalidatePath(USER_DEVICE_REQUEST_PATH);
    revalidatePath("/dashboard");

    return getActionSuccess("Akses perangkat berhasil dicabut.");
  } catch (error) {
    return getActionError(error);
  }
}

export async function resetMonitoringDeviceDataAction(
  _state: DeviceRequestAdminActionState,
  formData: FormData,
): Promise<DeviceRequestAdminActionState> {
  const admin = await requirePageAdmin();

  try {
    assertValidAdminActionCsrf({ formData, sessionId: admin.sessionId });
    assertMysqlStorageIsReady();

    const confirmation = getRequiredFormValue(formData, "confirmation");

    if (confirmation !== RESET_DEVICE_DATA_CONFIRMATION) {
      throw new Error(
        `Ketik ${RESET_DEVICE_DATA_CONFIRMATION} untuk membersihkan data perangkat uji.`,
      );
    }

    const result = await resetMonitoringDeviceData(admin);

    revalidateMonitoringDevicePages();

    return getActionSuccess(formatResetSummary(result.totalRows));
  } catch (error) {
    return getActionError(error);
  }
}

export async function cleanupDeviceRequestsAction(
  _state: DeviceRequestAdminActionState,
  formData: FormData,
): Promise<DeviceRequestAdminActionState> {
  const admin = await requirePageAdmin();

  try {
    assertValidAdminActionCsrf({ formData, sessionId: admin.sessionId });
    assertMysqlStorageIsReady();

    const cleanupMode = getRequiredFormValue(formData, "cleanupMode");
    const requestIds = getRequestIdsFromForm(formData);

    if (requestIds.length === 0) {
      throw new Error(
        "Pilih minimal satu pengajuan perangkat untuk dibersihkan.",
      );
    }

    if (cleanupMode === "single") {
      const confirmation = getRequiredFormValue(formData, "confirmation");

      if (
        requestIds.length !== 1 ||
        confirmation !== CLEANUP_SINGLE_CONFIRMATION
      ) {
        throw new Error("Aksi pembersihan satu perangkat tidak valid.");
      }
    } else if (cleanupMode === "selected") {
      const confirmation = getRequiredFormValue(formData, "confirmation");

      if (confirmation !== CLEANUP_SELECTED_CONFIRMATION) {
        throw new Error(
          `Ketik ${CLEANUP_SELECTED_CONFIRMATION} untuk membersihkan pengajuan yang dipilih.`,
        );
      }
    } else {
      throw new Error("Mode pembersihan perangkat tidak valid.");
    }

    const result = await cleanupMonitoringDeviceRequests({
      actor: admin,
      requestIds,
    });

    revalidateMonitoringDevicePages();

    return getActionSuccess(formatCleanupSummary(result));
  } catch (error) {
    return getActionError(error);
  }
}

function getWholeSeconds(formData: FormData, key: string): number {
  const value = getRequiredFormValue(formData, key);
  return /^\d{1,6}$/.test(value) ? Number(value) : Number.NaN;
}

// Setelan jarak jauh untuk SATU perangkat aktif. Disimpan sebagai "pending";
// baru dianggap terpasang setelah perangkat melapor memakainya.
export async function saveRemoteConfigAction(
  _state: DeviceRequestAdminActionState,
  formData: FormData,
): Promise<DeviceRequestAdminActionState> {
  const admin = await requirePageAdmin();

  try {
    assertValidAdminActionCsrf({ formData, sessionId: admin.sessionId });
    assertMysqlStorageIsReady();

    const changePercentTenths = parsePercentTenths(
      getRequiredFormValue(formData, "changePercent"),
    );
    await saveRemoteConfigChange({
      adminUserId: admin.id,
      requestId: getRequiredFormValue(formData, "requestId"),
      settings: {
        sampleIntervalSec: getWholeSeconds(formData, "sampleIntervalSec"),
        heartbeatIntervalSec: getWholeSeconds(formData, "heartbeatIntervalSec"),
        changePercentTenths: changePercentTenths ?? Number.NaN,
      },
    });
    revalidatePath(ADMIN_DEVICE_REQUEST_PATH);

    return getActionSuccess(
      "Setelan disimpan dan menunggu perangkat. Setelan baru dipakai setelah perangkat check-in dan melapor memakainya.",
    );
  } catch (error) {
    return getActionError(error);
  }
}

// Membatalkan pembaruan program yang belum selesai untuk satu perangkat.
export async function cancelFirmwareUpdateAction(
  _state: DeviceRequestAdminActionState,
  formData: FormData,
): Promise<DeviceRequestAdminActionState> {
  const admin = await requirePageAdmin();

  try {
    assertValidAdminActionCsrf({ formData, sessionId: admin.sessionId });
    assertMysqlStorageIsReady();

    const result = await cancelFirmwareUpdate({
      adminUserId: admin.id,
      requestId: getRequiredFormValue(formData, "requestId"),
    });
    revalidatePath(ADMIN_DEVICE_REQUEST_PATH);

    return getActionSuccess(
      result.cancelled
        ? "Tawaran pembaruan dihentikan di server. Program yang sudah terpasang di alat tidak dikembalikan; alat tetap memakai program yang sedang berjalan."
        : "Tidak ada pembaruan program yang sedang menunggu.",
    );
  } catch (error) {
    return getActionError(error);
  }
}

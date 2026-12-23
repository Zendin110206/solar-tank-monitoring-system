import type { AuthAuditEvent } from "../types/auth";
import { formatDateTimeJakarta, formatNumber } from "@/lib/format";

// Arti setiap peristiwa di catatan audit, dalam kalimat biasa. Peristiwa baru yang
// belum terdaftar tetap tampil dengan nama aslinya.

export type AuditEventGroup =
  "accounts" | "deletions" | "sign-in" | "tank-settings";

export const AUDIT_EVENT_GROUP_LABELS: Record<AuditEventGroup, string> = {
  accounts: "Akun",
  deletions: "Penghapusan data",
  "sign-in": "Masuk",
  "tank-settings": "Setelan tangki",
};

const EVENTS: Record<string, { group: AuditEventGroup; label: string }> = {
  access_request_approved: {
    group: "accounts",
    label: "Menyetujui pengajuan akses",
  },
  access_request_duplicate: {
    group: "accounts",
    label: "Mengajukan akses lagi dengan data yang sama",
  },
  access_request_rejected: {
    group: "accounts",
    label: "Menolak pengajuan akses",
  },
  access_request_submitted: { group: "accounts", label: "Mengajukan akses" },
  access_request_telegram_notified: {
    group: "accounts",
    label: "Pemberitahuan pengajuan akses dikirim",
  },
  access_request_telegram_notify_failed: {
    group: "accounts",
    label: "Pemberitahuan pengajuan akses gagal dikirim",
  },
  auth_user_activated: { group: "accounts", label: "Mengaktifkan akun" },
  auth_user_deleted: { group: "accounts", label: "Menghapus akun" },
  auth_user_disabled: { group: "accounts", label: "Menonaktifkan akun" },
  auth_user_password_reset_sent: {
    group: "accounts",
    label: "Mengirim tautan kata sandi baru",
  },
  auth_user_photo_changed: {
    group: "accounts",
    label: "Mengganti foto profil",
  },
  auth_user_photo_removed: {
    group: "accounts",
    label: "Menghapus foto profil",
  },
  auth_user_profile_updated: { group: "accounts", label: "Mengubah profil" },
  auth_user_role_changed: { group: "accounts", label: "Mengubah peran" },
  auth_user_sessions_revoked: {
    group: "accounts",
    label: "Mengeluarkan semua sesi",
  },
  auth_user_verification_email_resent: {
    group: "accounts",
    label: "Mengirim ulang email verifikasi",
  },
  email_verification_failed: {
    group: "accounts",
    label: "Email verifikasi gagal dikirim",
  },
  email_verification_sent: {
    group: "accounts",
    label: "Email verifikasi dikirim",
  },
  email_verification_send_failed: {
    group: "accounts",
    label: "Email verifikasi gagal dikirim",
  },
  email_verified: { group: "accounts", label: "Email terverifikasi" },
  login_admin_otp_failed: {
    group: "sign-in",
    label: "Kode sekali pakai salah",
  },
  login_admin_otp_sent: {
    group: "sign-in",
    label: "Kode sekali pakai dikirim",
  },
  login_failed_inactive_user: {
    group: "sign-in",
    label: "Gagal masuk, akunnya tidak aktif",
  },
  login_failed_invalid_password: {
    group: "sign-in",
    label: "Gagal masuk, kata sandi salah",
  },
  login_failed_locked: {
    group: "sign-in",
    label: "Gagal masuk, akunnya sedang dikunci",
  },
  login_failed_unknown_identity: {
    group: "sign-in",
    label: "Gagal masuk, akunnya tidak dikenal",
  },
  login_success: { group: "sign-in", label: "Masuk" },
  login_success_admin_otp: {
    group: "sign-in",
    label: "Masuk dengan kode sekali pakai",
  },
  monitoring_device_data_reset: {
    group: "deletions",
    label: "Menghapus semua lokasi, alat, dan riwayat",
  },
  monitoring_device_requests_deleted: {
    group: "deletions",
    label: "Menghapus data pengajuan",
  },
  monitoring_readings_reset: {
    group: "deletions",
    label: "Menghapus riwayat isi tangki",
  },
  monitoring_readings_reset_all: {
    group: "deletions",
    label: "Menghapus riwayat isi semua tangki",
  },
  monitoring_tank_deleted: {
    group: "deletions",
    label: "Menghapus tangki beserta alat dan riwayatnya",
  },
  own_session_revoked: { group: "accounts", label: "Mengakhiri sesi lain" },
  password_change_failed: {
    group: "accounts",
    label: "Gagal mengganti kata sandi",
  },
  password_changed: { group: "accounts", label: "Mengganti kata sandi" },
  password_hash_upgraded: {
    group: "accounts",
    label: "Penyimpanan kata sandi diperbarui",
  },
  password_reset_completed: {
    group: "accounts",
    label: "Membuat kata sandi baru",
  },
  password_reset_admin_email_failed: {
    group: "accounts",
    label: "Tautan kata sandi baru dari admin gagal dikirim",
  },
  password_reset_admin_email_sent: {
    group: "accounts",
    label: "Tautan kata sandi baru dari admin dikirim",
  },
  password_reset_email_failed: {
    group: "accounts",
    label: "Tautan kata sandi baru gagal dikirim",
  },
  password_reset_email_sent: {
    group: "accounts",
    label: "Tautan kata sandi baru dikirim",
  },
  password_reset_requested_no_delivery: {
    group: "accounts",
    label:
      "Permintaan kata sandi baru untuk akun yang tidak dikenal atau nonaktif",
  },
  tank_sensor_reference_changed: {
    group: "tank-settings",
    label: "Mulai memakai jarak sensor baru",
  },
  tank_sensor_reference_prepared: {
    group: "tank-settings",
    label: "Menyiapkan jarak sensor baru",
  },
  telegram_bind_started: {
    group: "accounts",
    label: "Mulai menghubungkan Telegram",
  },
  telegram_bound: { group: "accounts", label: "Telegram terhubung" },
};

export function getAuditEventTypes(group: AuditEventGroup): string[] {
  return Object.entries(EVENTS)
    .filter(([, event]) => event.group === group)
    .map(([eventType]) => eventType);
}

export function parseAuditEventGroup(value: unknown): AuditEventGroup | null {
  return typeof value === "string" &&
    Object.hasOwn(AUDIT_EVENT_GROUP_LABELS, value)
    ? (value as AuditEventGroup)
    : null;
}

const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  user: "Petugas",
};

function textList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

function describeDeletion(metadata: Record<string, unknown>): string[] {
  const sites = textList(metadata.siteNames);
  const siteCount = Number(metadata.siteCount ?? sites.length);
  const more = siteCount - sites.length;
  const rows = Number(metadata.readingRows ?? 0);
  const { newestReadingAt, oldestReadingAt } = metadata;
  const period =
    typeof oldestReadingAt === "string" && typeof newestReadingAt === "string"
      ? `, dari ${formatDateTimeJakarta(oldestReadingAt)} sampai ${formatDateTimeJakarta(newestReadingAt)} WIB`
      : "";

  return [
    sites.length > 0
      ? `${sites.join(", ")}${more > 0 ? `, dan ${more} lokasi lain` : ""}`
      : "",
    `${formatNumber(rows)} baris riwayat${rows > 0 ? period : ""}`,
    textList(metadata.requestCodes).length > 0
      ? `Pengajuan ${textList(metadata.requestCodes).join(", ")}`
      : "",
    textList(metadata.deviceCodes).length > 0
      ? `Alat ${textList(metadata.deviceCodes).join(", ")}`
      : "",
  ].filter(Boolean);
}

function describeSensorReference(
  eventType: string,
  metadata: Record<string, unknown>,
): string[] {
  const cm = (value: unknown) => `${formatNumber(Number(value), 2)} cm`;
  const start =
    eventType === "tank_sensor_reference_prepared"
      ? ", berlaku setelah firmware barunya terpasang"
      : "";

  return [
    String(metadata.siteName),
    `Dari ${cm(metadata.fromCm)} menjadi ${cm(metadata.toCm)}${start}`,
    `Pengajuan ${String(metadata.requestCode)}`,
    `Alat ${String(metadata.deviceCode)}`,
  ];
}

export type AuditEventText = {
  actor: string;
  details: string[];
  label: string;
};

export function describeAuditEvent(event: AuthAuditEvent): AuditEventText {
  const metadata = event.metadata ?? {};
  const known = EVENTS[event.eventType];
  const storedName =
    typeof metadata.actorName === "string" ? metadata.actorName : null;
  const details =
    known?.group === "deletions"
      ? describeDeletion(metadata)
      : known?.group === "tank-settings"
        ? describeSensorReference(event.eventType, metadata)
        : [
            event.targetName && event.targetUserId !== event.actorUserId
              ? `Akun ${event.targetName}`
              : typeof metadata.deletedUsername === "string"
                ? `Akun ${metadata.deletedUsername}`
                : "",
            typeof metadata.role === "string"
              ? `Peran baru: ${ROLE_LABELS[metadata.role] ?? metadata.role}`
              : "",
          ].filter(Boolean);

  return {
    // Sistem, atau orang yang belum masuk (misalnya percobaan masuk yang gagal).
    actor:
      event.actorName ??
      storedName ??
      (event.actorUserId ? "Akun yang sudah dihapus" : "Tanpa akun"),
    details,
    label: known?.label ?? event.eventType.replaceAll("_", " "),
  };
}

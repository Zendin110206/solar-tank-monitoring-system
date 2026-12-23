import "server-only";

import nodemailer from "nodemailer";

import {
  canLogOtpInDevelopment,
  isProductionLikeEnvironment,
} from "@/features/auth/server/auth-config";
import type { FirmwarePackagePurpose } from "@/features/monitoring/types/monitoring";
import { serverEnv } from "@/lib/config/server-env";
import { getSmtpPort, hasSmtpConfig } from "@/lib/email/smtp-config";
import { formatDateTimeJakarta } from "@/lib/format";
import { escapeHtml } from "@/lib/html";

const README_NAME = "README_LANGKAH_UPLOAD.md";
// Tanpa batas ini, server email yang mati menahan tombol admin sampai 2 menit.
const SMTP_TIMEOUT_MS = 10_000;

type DevicePackageEmailDeliveryResult =
  | { delivered: true; delivery: "email" | "log" }
  | { delivered: false; delivery: "none"; reason: string };

export type DevicePackageEmail = {
  deviceCode: string;
  downloadExpiresAt: string;
  downloadUrl: string;
  firmwareVersion: string;
  packagePaths: string[];
  purpose: FirmwarePackagePurpose;
  requestCode: string;
  siteName: string;
};

// Isi ZIP menurut paket yang benar-benar dibuat: v1 lima berkas lepas, v2 satu
// folder sketsa lengkap. null bila isinya tidak diketahui.
export function describePackageContents(paths: string[]): string | null {
  if (paths.length === 0) {
    return null;
  }

  const folder = paths[0]!.includes("/") ? paths[0]!.split("/")[0]! : null;
  const isOneFolder =
    folder !== null && paths.every((path) => path.startsWith(`${folder}/`));
  const contents = `Isi ZIP: ${paths.length} berkas${
    isOneFolder ? ` di dalam folder ${folder}` : ""
  }.`;

  return paths.some((path) => path.endsWith(README_NAME))
    ? `${contents} Mulai dari ${README_NAME}; langkah pemasangannya ada di sana.`
    : contents;
}

export function buildDevicePackageEmail(email: DevicePackageEmail): {
  html: string;
  subject: string;
  text: string;
} {
  const isChange = email.purpose === "firmware_change";
  const heading = isChange
    ? "Paket ganti firmware siap"
    : "Perangkat Anda disetujui";
  const intro = isChange
    ? `Paket ini mengganti program alat ${email.deviceCode} di ${email.siteName} ke firmware ${email.firmwareVersion}. Program yang sekarang tetap bisa mengirim sampai program barunya terpasang.`
    : `Pengajuan ${email.requestCode} untuk ${email.siteName} sudah disetujui. Paket firmware ${email.firmwareVersion} untuk alat ${email.deviceCode} siap diunduh.`;
  const contents = describePackageContents(email.packagePaths);
  const validity = `Tautan berlaku sampai ${formatDateTimeJakarta(email.downloadExpiresAt)} WIB.`;
  const warning =
    "Jangan membagikan paket ini. Isinya memuat kunci khusus alat tersebut.";
  const url = escapeHtml(email.downloadUrl);

  return {
    subject: `${isChange ? "Paket ganti firmware FTM siap" : "Firmware FTM siap"} - ${email.deviceCode}`,
    text: [
      heading,
      intro,
      `Unduh paket:\n${email.downloadUrl}`,
      contents,
      `${validity} ${warning}`,
      isProductionLikeEnvironment()
        ? null
        : "Ini pesan dari environment non-production.",
    ]
      .filter((part) => part !== null)
      .join("\n\n"),
    html: `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(heading)}</title>
  </head>
  <body style="margin:0;background:#f4f6f9;color:#18181b;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f6f9;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;overflow:hidden;">
            <tr>
              <td style="padding:18px 24px;background:#0c1c37;color:#ffffff;">
                <div style="font-size:18px;font-weight:700;">FTM</div>
                <div style="margin-top:2px;font-size:13px;color:#cbd5e1;">Fuel Tank Management</div>
              </td>
            </tr>
            <tr>
              <td style="padding:24px;">
                <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;color:#0c1c37;">${escapeHtml(heading)}</h1>
                <p style="margin:0 0 18px;font-size:15px;line-height:1.7;color:#3f3f46;">${escapeHtml(intro)}</p>
                <p style="margin:22px 0;"><a href="${url}" style="display:inline-block;background:#b1052a;color:#ffffff;text-decoration:none;font-size:15px;font-weight:700;padding:12px 18px;border-radius:8px;">Unduh paket</a></p>
                <p style="margin:0 0 18px;font-size:12px;line-height:1.6;color:#52525b;word-break:break-all;">Bila tombolnya tidak bisa dibuka, salin tautan ini:<br>${url}</p>
${contents ? `                <p style="margin:18px 0;padding:14px 16px;background:#f4f6f9;border-radius:8px;color:#18181b;font-size:14px;line-height:1.7;">${escapeHtml(contents)}</p>\n` : ""}                <p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:#52525b;">${escapeHtml(validity)} ${escapeHtml(warning)}</p>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 24px;border-top:1px solid #e4e4e7;font-size:12px;line-height:1.6;color:#52525b;">
                Email ini dikirim otomatis oleh FTM. Jangan balas email ini.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`,
  };
}

// Tidak pernah melempar galat: paketnya sudah tersimpan, jadi email yang gagal
// dilaporkan sebagai "belum terkirim", bukan sebagai aksi yang gagal.
export async function sendDevicePackageReadyEmail(
  recipient: string,
  email: DevicePackageEmail,
): Promise<DevicePackageEmailDeliveryResult> {
  const { html, subject, text } = buildDevicePackageEmail(email);

  if (!hasSmtpConfig()) {
    if (canLogOtpInDevelopment()) {
      globalThis.console.info(`[DEV-DEVICE-PACKAGE] ${recipient}\n${text}`);
      return { delivered: true, delivery: "log" };
    }

    return {
      delivered: false,
      delivery: "none",
      reason: "SMTP belum dikonfigurasi.",
    };
  }

  const port = getSmtpPort();
  const transporter = nodemailer.createTransport({
    auth: {
      pass: serverEnv.SMTP_PASS,
      user: serverEnv.SMTP_USER,
    },
    connectionTimeout: SMTP_TIMEOUT_MS,
    greetingTimeout: SMTP_TIMEOUT_MS,
    host: serverEnv.SMTP_HOST,
    port,
    secure:
      serverEnv.SMTP_SECURE?.trim().toLowerCase() === "true" || port === 465,
    socketTimeout: SMTP_TIMEOUT_MS * 2,
  });

  try {
    await transporter.sendMail({
      from: serverEnv.SMTP_FROM,
      html,
      subject,
      text,
      to: recipient,
    });
  } catch (error) {
    // Hanya kode galatnya; pesan lengkapnya bisa memuat alamat dan nama akun.
    const code =
      error instanceof Error && "code" in error ? String(error.code) : "";

    return {
      delivered: false,
      delivery: "none",
      reason: `Server email tidak menerima pesan${code ? ` (${code})` : ""}.`,
    };
  }

  return { delivered: true, delivery: "email" };
}

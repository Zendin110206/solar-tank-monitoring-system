import type { NextRequest } from "next/server";

import {
  MAX_PHOTO_BYTES,
  PHOTO_CONTENT_TYPE,
} from "@/features/auth/domain/profile-photo";
import { requireApiUser } from "@/features/auth/server/auth-guards";
import {
  removeOwnPhoto,
  saveOwnPhoto,
} from "@/features/auth/server/photo-service";
import { checkRateLimit } from "@/features/auth/server/rate-limit";
import {
  jsonCaughtError,
  jsonError,
  jsonOk,
  jsonTooManyRequests,
} from "@/lib/http/json-response";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const INTERNAL_MESSAGE =
  "Fotonya belum bisa disimpan karena database belum siap. Coba lagi nanti.";

// Isi permintaannya langsung gambar JPEG yang sudah dipotong browser.
export async function PUT(request: NextRequest) {
  const auth = await requireApiUser(request);

  if (!auth.ok) {
    return auth.response;
  }

  if (request.headers.get("content-type") !== PHOTO_CONTENT_TYPE) {
    return jsonError("Fotonya harus berupa JPEG.", 415);
  }

  if (Number(request.headers.get("content-length") ?? "0") > MAX_PHOTO_BYTES) {
    return jsonError("Fotonya terlalu besar.", 413);
  }

  try {
    const rateLimit = await checkRateLimit({
      key: `profile-photo:${auth.user.id}`,
      limit: 20,
      windowMs: 60 * 60 * 1000,
    });

    if (!rateLimit.allowed) {
      return jsonTooManyRequests(
        "Fotonya sudah sering diganti. Coba lagi nanti.",
        rateLimit.retryAfterSeconds,
      );
    }

    return jsonOk(
      await saveOwnPhoto(
        auth.user,
        new Uint8Array(await request.arrayBuffer()),
      ),
    );
  } catch (error) {
    return jsonCaughtError(error, {
      fallbackMessage: "Fotonya belum bisa disimpan.",
      internalMessage: INTERNAL_MESSAGE,
    });
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await requireApiUser(request);

  if (!auth.ok) {
    return auth.response;
  }

  try {
    await removeOwnPhoto(auth.user);
    return jsonOk();
  } catch (error) {
    return jsonCaughtError(error, {
      fallbackMessage: "Fotonya belum bisa dihapus.",
      internalMessage: INTERNAL_MESSAGE,
    });
  }
}

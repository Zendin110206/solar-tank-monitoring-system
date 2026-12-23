import type { NextRequest } from "next/server";

import { PHOTO_CONTENT_TYPE } from "@/features/auth/domain/profile-photo";
import { requireApiUser } from "@/features/auth/server/auth-guards";
import { readPhoto } from "@/features/auth/server/photo-service";
import { jsonCaughtError, jsonError } from "@/lib/http/json-response";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Alamatnya memuat versi foto (?v=...), jadi browser boleh menyimpannya lama:
// foto baru punya alamat baru. "private" berarti hanya browser orang itu sendiri.
const CACHE_CONTROL = "private, max-age=31536000, immutable";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  const auth = await requireApiUser(request);

  if (!auth.ok) {
    return auth.response;
  }

  try {
    const image = await readPhoto(auth.user, (await params).userId);

    if (!image) {
      return jsonError("Fotonya tidak ada.", 404);
    }

    return new Response(new Uint8Array(image), {
      headers: {
        "Cache-Control": CACHE_CONTROL,
        "Content-Type": PHOTO_CONTENT_TYPE,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return jsonCaughtError(error, {
      fallbackMessage: "Fotonya belum bisa dibuka.",
      internalMessage: "Fotonya belum bisa dibuka. Coba lagi nanti.",
    });
  }
}

import "server-only";

import { createHash } from "node:crypto";

import { assertProfilePhoto } from "../domain/profile-photo";
import type { AuthSessionUser } from "../types/auth";
import { recordAuthAuditEvent } from "./audit-service";
import {
  deleteUserPhoto,
  findUserPhoto,
  listUserPhotoVersions,
  saveUserPhoto,
} from "./repositories/mysql-auth-repository";

export async function saveOwnPhoto(
  user: AuthSessionUser,
  bytes: Uint8Array,
): Promise<{ version: string }> {
  assertProfilePhoto(bytes);

  const image = Buffer.from(bytes);
  const version = createHash("sha256").update(image).digest("hex").slice(0, 16);

  await saveUserPhoto({ image, userId: user.id, version });
  await recordAuthAuditEvent({
    actorUserId: user.id,
    eventType: "auth_user_photo_changed",
    targetUserId: user.id,
  }).catch(() => undefined);

  return { version };
}

export async function removeOwnPhoto(user: AuthSessionUser): Promise<void> {
  if (await deleteUserPhoto(user.id)) {
    await recordAuthAuditEvent({
      actorUserId: user.id,
      eventType: "auth_user_photo_removed",
      targetUserId: user.id,
    }).catch(() => undefined);
  }
}

// Foto hanya untuk pemiliknya dan admin. Foto orang lain dijawab sama dengan foto
// yang tidak ada.
export async function readPhoto(
  viewer: AuthSessionUser,
  userId: string,
): Promise<Buffer | null> {
  return viewer.id === userId || viewer.role === "admin"
    ? findUserPhoto(userId)
    : null;
}

export async function withPhotoVersions<T extends { id: string }>(
  users: readonly T[],
): Promise<(T & { photoVersion: string | null })[]> {
  const versions = await listUserPhotoVersions(users.map((user) => user.id));

  return users.map((user) => ({
    ...user,
    photoVersion: versions.get(user.id) ?? null,
  }));
}

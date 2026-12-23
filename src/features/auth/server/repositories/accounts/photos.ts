import "server-only";

import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";

import { getMysqlPool } from "@/lib/database/mysql-connection";

type PhotoRow = RowDataPacket & { image: Buffer };
type PhotoVersionRow = RowDataPacket & { user_id: string; version: string };

const MISSING_TABLE = "ER_NO_SUCH_TABLE";

export async function saveUserPhoto({
  image,
  userId,
  version,
}: {
  image: Buffer;
  userId: string;
  version: string;
}): Promise<void> {
  await getMysqlPool().execute(
    `INSERT INTO auth_user_photos (user_id, version, image)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE version = VALUES(version), image = VALUES(image)`,
    [userId, version, image],
  );
}

export async function deleteUserPhoto(userId: string): Promise<boolean> {
  const [result] = await getMysqlPool().execute<ResultSetHeader>(
    "DELETE FROM auth_user_photos WHERE user_id = ?",
    [userId],
  );

  return result.affectedRows > 0;
}

export async function findUserPhoto(userId: string): Promise<Buffer | null> {
  const [rows] = await getMysqlPool().execute<PhotoRow[]>(
    "SELECT image FROM auth_user_photos WHERE user_id = ?",
    [userId],
  );

  return rows[0]?.image ?? null;
}

// Versi foto setiap orang yang punya foto. Selama migrasi 012 belum dijalankan,
// tidak ada yang punya foto: orang tetap bisa masuk dan melihat inisialnya.
export async function listUserPhotoVersions(
  userIds: readonly string[],
): Promise<Map<string, string>> {
  if (userIds.length === 0) {
    return new Map();
  }

  try {
    const [rows] = await getMysqlPool().query<PhotoVersionRow[]>(
      "SELECT user_id, version FROM auth_user_photos WHERE user_id IN (?)",
      [userIds],
    );

    return new Map(rows.map((row) => [row.user_id, row.version]));
  } catch (error) {
    if ((error as { code?: string }).code === MISSING_TABLE) {
      return new Map();
    }

    throw error;
  }
}

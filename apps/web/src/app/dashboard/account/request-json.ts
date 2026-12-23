const UNREACHABLE = "Server belum menjawab. Coba lagi sebentar lagi.";

// Memanggil API akun. Galatnya selalu berupa kalimat yang bisa ditampilkan.
export async function requestJson<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(path, { cache: "no-store", ...init }).catch(
    () => {
      throw new Error(UNREACHABLE);
    },
  );
  const payload = (await response.json().catch(() => null)) as {
    data?: T;
    error?: string;
    ok?: boolean;
  } | null;

  if (!response.ok || !payload?.ok) {
    throw new Error(payload?.error ?? UNREACHABLE);
  }

  return payload.data as T;
}

export function postJson<T>(
  path: string,
  body: Record<string, unknown> = {},
): Promise<T> {
  return requestJson<T>(path, {
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
}

export function getProblem(cause: unknown): string {
  return cause instanceof Error ? cause.message : UNREACHABLE;
}

import "server-only";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { WebQueryResults } from "@/backend/contracts";
import { backendFetch } from "./transport";

async function internalCall(path: string, payload: unknown) {
  try {
    const incoming = new Headers(await headers());
    incoming.set("content-type", "application/json");
    const response = await backendFetch(path, incoming, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    if (response.status === 401) return { expired: true as const };
    if (!response.ok)
      throw new Error("Backend belum tersedia. Coba lagi beberapa saat.");
    const result = await response.json();
    if (result.ok !== true)
      throw new Error("Backend belum tersedia. Coba lagi beberapa saat.");
    return { expired: false as const, data: result.data };
  } catch {
    throw new Error("Backend belum tersedia. Coba lagi beberapa saat.");
  }
}

export async function backendQuery<K extends keyof WebQueryResults>(
  name: K,
  args: unknown[] = [],
): Promise<WebQueryResults[K]> {
  const result = await internalCall("/api/internal/query", { name, args });
  if (result.expired) redirect("/login");
  return result.data as WebQueryResults[K];
}

export async function runBackendAction<T>(
  name: string,
  formData: FormData,
): Promise<T> {
  const fields = Array.from(formData.entries());
  if (fields.some(([, value]) => typeof value !== "string"))
    throw new Error("Berkas tidak didukung untuk aksi ini.");
  const result = await internalCall("/api/internal/action", { name, fields });
  if (result.expired) redirect("/login");
  // Backend data changes invalidate the frontend's rendered view too.
  revalidatePath("/dashboard", "layout");
  return result.data as T;
}

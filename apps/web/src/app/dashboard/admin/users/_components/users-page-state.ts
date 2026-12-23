import type { AuthRole, AuthUserStatus } from "@/features/auth/types/auth";

export const USERS_PATH = "/dashboard/admin/users";
export const PAGE_SIZE = 25;

export const STATUS_LABELS: Record<AuthUserStatus, string> = {
  active: "Aktif",
  disabled: "Nonaktif",
  pending: "Menunggu",
  suspended: "Ditahan",
};

export const ROLE_OPTIONS = [
  { label: "Semua peran", value: "all" },
  { label: "Admin", value: "admin" },
  { label: "Petugas", value: "user" },
] as const;

export const VERIFICATION_OPTIONS = [
  { label: "Semua email", value: "all" },
  { label: "Email terkonfirmasi", value: "verified" },
  { label: "Email belum dikonfirmasi", value: "unverified" },
] as const;

export const SORT_OPTIONS = [
  { label: "Akun terbaru", value: "created_desc" },
  { label: "Terakhir masuk", value: "last_login_desc" },
  { label: "Nama A sampai Z", value: "name_asc" },
] as const;

export type UsersPageState = {
  page: number;
  query: string;
  role: AuthRole | "all";
  sort: (typeof SORT_OPTIONS)[number]["value"];
  status: AuthUserStatus | "all";
  verification: (typeof VERIFICATION_OPTIONS)[number]["value"];
};

type SearchParams = Record<string, string | string[] | undefined>;

const DEFAULT_STATE: UsersPageState = {
  page: 1,
  query: "",
  role: "all",
  sort: "created_desc",
  status: "all",
  verification: "all",
};

const getText = (value: string | string[] | undefined) =>
  String((Array.isArray(value) ? value[0] : value) ?? "").trim();

function pick<T extends string>(
  value: string,
  allowed: readonly T[],
  fallback: T,
): T {
  return allowed.find((option) => option === value) ?? fallback;
}

// Alamat halaman menyimpan saringannya, supaya bisa ditandai atau dibagikan.
// Nilai yang tidak dikenal dianggap tidak ada.
export function parseUsersPageState(params: SearchParams): UsersPageState {
  const page = Number(getText(params.page));

  return {
    page: Number.isInteger(page) && page > 0 ? page : 1,
    query: getText(params.q),
    role: pick(
      getText(params.role),
      ROLE_OPTIONS.map(({ value }) => value),
      "all",
    ),
    sort: pick(
      getText(params.sort),
      SORT_OPTIONS.map(({ value }) => value),
      "created_desc",
    ),
    status: pick(
      getText(params.status),
      ["all", "active", "disabled", "pending", "suspended"],
      "all",
    ),
    verification: pick(
      getText(params.verification),
      VERIFICATION_OPTIONS.map(({ value }) => value),
      "all",
    ),
  };
}

export function getUsersHref(
  current: UsersPageState,
  changes: Partial<UsersPageState>,
): string {
  const next = { ...current, ...changes };
  const params = new URLSearchParams();

  for (const [name, key] of [
    ["q", "query"],
    ["status", "status"],
    ["role", "role"],
    ["verification", "verification"],
    ["sort", "sort"],
    ["page", "page"],
  ] as const) {
    if (next[key] !== DEFAULT_STATE[key]) {
      params.set(name, String(next[key]));
    }
  }

  const text = params.toString();
  return text ? `${USERS_PATH}?${text}` : USERS_PATH;
}

import type { AuthSafeUser } from "../types/auth";

// Nama peran untuk semua halaman.

export function getRoleLabel(role: AuthSafeUser["role"]) {
  return role === "admin" ? "Admin" : "Petugas";
}

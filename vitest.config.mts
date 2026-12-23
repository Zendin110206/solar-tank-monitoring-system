import { availableParallelism, freemem } from "node:os";
import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

// Setiap pekerja tes memakai kira-kira 250 MB. Di komputer berinti banyak yang
// memorinya hampir penuh, jumlah bawaan membuat semuanya gagal menyala ("Failed to
// start forks worker"). VITEST_MAX_WORKERS tetap mengalahkan hitungan ini.
const maxWorkers = Math.max(
  2,
  Math.min(availableParallelism() - 1, Math.floor(freemem() / 250_000_000)),
);

export default defineConfig({
  resolve: {
    alias: {
      "@/app/dashboard": fileURLToPath(
        new URL("./apps/web/src/app/dashboard", import.meta.url),
      ),
      "@web": fileURLToPath(new URL("./apps/web/src", import.meta.url)),
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // Penanda modul khusus server; di luar Next.js (tes) diganti modul kosong.
      "server-only": fileURLToPath(
        new URL("./node_modules/server-only/empty.js", import.meta.url),
      ),
    },
  },
  test: {
    maxWorkers,
    // Tes integrasi butuh MySQL lokal dan dijalankan lewat `pnpm test:integration`.
    exclude: [...configDefaults.exclude, "**/*.integration.test.ts"],
  },
});

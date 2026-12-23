import type { NextConfig } from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const nextConfig: NextConfig = {
  turbopack: { root },
  outputFileTracingRoot: root,
  // Pembaruan Next.js lewat pull request yang diuji. Tanpa ini, `next dev` dan
  // `next build` bisa berhenti untuk menawarkannya dan mengubah AGENTS.md.
  experimental: { agentUpgrade: false },
  // Gambar yang sudah dikecilkan disimpan 31 hari, bukan 4 jam, supaya server
  // tidak mengolah logo dan foto yang sama berulang kali.
  images: { minimumCacheTTL: 31 * 24 * 60 * 60 },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value:
              "camera=(), microphone=(), geolocation=(), browsing-topics=()",
          },
        ],
      },
      // Logo, bendera, dan latar jarang berganti. Tanpa ini browser menanyakannya
      // lagi di setiap halaman. Selama seminggu dipakai langsung; sesudahnya yang
      // lama tetap tampil sambil diperiksa di belakang.
      {
        source: "/:folder(brand|logo)/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=604800, stale-while-revalidate=2592000",
          },
        ],
      },
    ];
  },
};
export default nextConfig;

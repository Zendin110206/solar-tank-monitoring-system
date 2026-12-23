// Gaya tombol bersama. Berupa kelas (bukan komponen) karena dipakai di <button> maupun <Link>.

// Tombol utama merah merek Telkom/Infranexia selebar formulir. Tinggi dan ukuran
// huruf ditentukan halaman pemakainya. Sejauh ini hanya dipakai halaman akun.
export const BRAND_BLOCK_BUTTON_CLASS =
  "group inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand-red px-5 font-semibold text-white transition hover:bg-brand-red-strong focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-red/25 disabled:cursor-not-allowed disabled:opacity-70";

// Tombol utama di halaman dashboard: satu aksi terpenting per bagian halaman.
export const PRIMARY_BUTTON_CLASS =
  "inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-brand-crimson px-4 text-sm font-semibold text-white transition hover:bg-brand-crimson-strong focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-crimson/25 disabled:cursor-not-allowed disabled:opacity-60";

// Tombol kedua (misalnya "Batal") berlatar putih dengan tepi abu-abu.
export const SECONDARY_BUTTON_CLASS =
  "inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-zinc-600/15 disabled:cursor-not-allowed disabled:opacity-60";

// Tombol di atas panel navy.
export const LIGHT_BUTTON_CLASS =
  "inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-white px-4 text-sm font-semibold text-brand-navy-deep transition hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40 disabled:cursor-not-allowed disabled:opacity-60";

// Sepasang keputusan: menyetujui berwarna hijau dan menolak bertulisan merah,
// supaya keduanya tidak tertukar.
export const APPROVE_BUTTON_CLASS =
  "inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 text-sm font-semibold text-white transition hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-700/25 disabled:cursor-not-allowed disabled:opacity-60";
export const REJECT_BUTTON_CLASS =
  "inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-red-200 bg-white px-4 text-sm font-semibold text-red-700 transition hover:border-red-300 hover:bg-red-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-600/15 disabled:cursor-not-allowed disabled:opacity-60";

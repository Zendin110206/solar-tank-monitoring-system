import { PRIMARY_BUTTON_CLASS } from "./button-class";
import { PageLink } from "./page-link";

// Isi bersama berkas not-found.tsx. Paling sering muncul dari tautan lama, misalnya
// pesan Telegram tentang pengajuan yang kemudian dihapus.
export function PageNotFound() {
  return (
    <div className="grid min-h-[70vh] place-items-center px-6 py-12">
      <div className="max-w-md">
        <h1 className="text-2xl font-semibold tracking-tight text-brand-navy-deep">
          Halaman ini tidak ditemukan
        </h1>
        <p className="mt-2 leading-7 text-zinc-600">
          Alamatnya mungkin salah ketik, atau tangki dan pengajuan yang kamu
          cari sudah dihapus.
        </p>
        <PageLink className={`mt-6 ${PRIMARY_BUTTON_CLASS}`} href="/dashboard">
          Kembali ke dashboard
        </PageLink>
      </div>
    </div>
  );
}

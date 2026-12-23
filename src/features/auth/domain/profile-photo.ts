// Aturan foto profil, dipakai browser saat memotong dan server saat menerima.
// Ukurannya cukup untuk lingkaran terbesar di halaman (96 px) pada layar
// beresolusi tiga kali lipat, dan kecil untuk database.
export const PHOTO_SIZE_PX = 320;
export const MAX_PHOTO_BYTES = 60 * 1024;
export const PHOTO_CONTENT_TYPE = "image/jpeg";

const JPEG_START = 0xffd8;
// Penanda ukuran gambar: SOF0 sampai SOF15, kecuali tiga nomor yang dipakai untuk
// hal lain (tabel Huffman, cadangan, dan pengodean aritmetika).
const NOT_SIZE_MARKERS = new Set([0xc4, 0xc8, 0xcc]);

// Membaca ukuran dari kepala berkas JPEG tanpa membuka gambarnya. Berkas lain,
// atau yang kepalanya rusak, menghasilkan null.
export function readJpegSize(
  bytes: Uint8Array,
): { height: number; width: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (view.byteLength < 4 || view.getUint16(0) !== JPEG_START) {
    return null;
  }

  let offset = 2;

  while (offset + 9 <= view.byteLength) {
    if (view.getUint8(offset) !== 0xff) {
      return null;
    }

    const marker = view.getUint8(offset + 1);

    if (marker >= 0xc0 && marker <= 0xcf && !NOT_SIZE_MARKERS.has(marker)) {
      return {
        height: view.getUint16(offset + 5),
        width: view.getUint16(offset + 7),
      };
    }

    offset += 2 + view.getUint16(offset + 2);
  }

  return null;
}

// Browser selalu mengirim ukuran yang sama. Yang lain ditolak, supaya gambar
// raksasa tidak dibuka di browser admin.
export function assertProfilePhoto(bytes: Uint8Array): void {
  const size = bytes.byteLength <= MAX_PHOTO_BYTES ? readJpegSize(bytes) : null;

  if (size?.width !== PHOTO_SIZE_PX || size.height !== PHOTO_SIZE_PX) {
    throw new Error(
      "Fotonya belum bisa dipakai. Pilih lagi dari halaman Profil.",
    );
  }
}

export function getPhotoUrl(user: {
  id: string;
  photoVersion?: string | null;
}): string | null {
  return user.photoVersion
    ? `/api/auth/photos/${encodeURIComponent(user.id)}?v=${encodeURIComponent(user.photoVersion)}`
    : null;
}

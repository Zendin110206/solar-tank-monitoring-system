import {
  getPhotoScale,
  type PhotoCrop,
} from "@/features/auth/domain/photo-crop";
import {
  MAX_PHOTO_BYTES,
  PHOTO_CONTENT_TYPE,
  PHOTO_SIZE_PX,
} from "@/features/auth/domain/profile-photo";

const MAX_FILE_BYTES = 30 * 1024 * 1024;
const QUALITIES = [0.9, 0.8, 0.7, 0.6, 0.5];
const UNREADABLE =
  "Fotonya tidak bisa dibuka. Pakai berkas JPG, PNG, atau WebP.";

// Membuka berkas pilihan. Fotonya hanya ada di browser sampai hasil potongannya
// disimpan.
export async function openPhoto(file: File): Promise<HTMLImageElement> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error("Fotonya lebih dari 30 MB. Pilih foto yang lebih kecil.");
  }

  const image = new Image();
  image.src = URL.createObjectURL(file);

  try {
    await image.decode();
  } catch {
    URL.revokeObjectURL(image.src);
    throw new Error(UNREADABLE);
  }

  return image;
}

// Menggambar bagian yang terlihat di bingkai menjadi JPEG kecil. Karena digambar
// ulang, data tersembunyi di berkas asli (misalnya lokasi pemotretan) tidak ikut.
export async function renderPhoto(
  image: HTMLImageElement,
  crop: PhotoCrop,
  frame: number,
): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = PHOTO_SIZE_PX;
  canvas.height = PHOTO_SIZE_PX;
  const context = canvas.getContext("2d", { alpha: false });

  if (!context) {
    throw new Error("Browser ini belum bisa mengolah foto.");
  }

  const photo = { height: image.naturalHeight, width: image.naturalWidth };
  const scale = getPhotoScale(photo, frame, crop.zoom);

  // Bagian tembus pandang (PNG) menjadi putih, bukan hitam.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, PHOTO_SIZE_PX, PHOTO_SIZE_PX);
  context.imageSmoothingQuality = "high";
  context.translate(PHOTO_SIZE_PX / 2, PHOTO_SIZE_PX / 2);
  context.scale(PHOTO_SIZE_PX / frame, PHOTO_SIZE_PX / frame);
  context.translate(crop.x, crop.y);
  context.rotate((crop.rotation * Math.PI) / 180);
  context.scale(scale, scale);
  context.drawImage(image, -photo.width / 2, -photo.height / 2);

  for (const quality of QUALITIES) {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, PHOTO_CONTENT_TYPE, quality),
    );

    if (blob && blob.size <= MAX_PHOTO_BYTES) {
      return blob;
    }
  }

  throw new Error("Fotonya belum bisa diolah. Coba foto lain.");
}

// Hitungan untuk menggeser, memperbesar, dan memutar foto di dalam bingkai
// persegi. Pratinjau dan hasil akhirnya memakai angka yang sama, jadi yang
// terlihat sama dengan yang tersimpan.

export type PhotoSize = { height: number; width: number };

// x dan y: jarak titik tengah foto dari titik tengah bingkai, dalam piksel layar.
export type PhotoCrop = {
  rotation: number;
  x: number;
  y: number;
  zoom: number;
};

export const MAX_ZOOM = 4;
export const START_CROP: PhotoCrop = { rotation: 0, x: 0, y: 0, zoom: 1 };

const clamp = (value: number, limit: number) =>
  Math.min(limit, Math.max(-limit, value));

// Pada zoom 1, sisi foto yang pendek pas dengan bingkai.
export function getPhotoScale(
  photo: PhotoSize,
  frame: number,
  zoom: number,
): number {
  return (frame / Math.min(photo.width, photo.height)) * zoom;
}

// Foto hanya bisa digeser sampai tepinya, jadi bingkai tidak pernah kosong.
export function fitCrop(
  crop: PhotoCrop,
  photo: PhotoSize,
  frame: number,
): PhotoCrop {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, crop.zoom));
  const scale = getPhotoScale(photo, frame, zoom);
  const isSideways = crop.rotation % 180 !== 0;
  const [width, height] = isSideways
    ? [photo.height, photo.width]
    : [photo.width, photo.height];

  return {
    rotation: crop.rotation,
    x: clamp(crop.x, (width * scale - frame) / 2),
    y: clamp(crop.y, (height * scale - frame) / 2),
    zoom,
  };
}

// Memperbesar terhadap tengah bingkai: bagian yang sedang dilihat tetap di tengah.
export function zoomCrop(
  crop: PhotoCrop,
  zoom: number,
  photo: PhotoSize,
  frame: number,
): PhotoCrop {
  const next = Math.min(MAX_ZOOM, Math.max(1, zoom));
  const ratio = next / crop.zoom;

  return fitCrop(
    { ...crop, x: crop.x * ratio, y: crop.y * ratio, zoom: next },
    photo,
    frame,
  );
}

// Memutar seperempat putaran searah jarum jam, juga terhadap tengah bingkai.
export function rotateCrop(
  crop: PhotoCrop,
  photo: PhotoSize,
  frame: number,
): PhotoCrop {
  return fitCrop(
    {
      ...crop,
      rotation: (crop.rotation + 90) % 360,
      x: -crop.y,
      y: crop.x,
    },
    photo,
    frame,
  );
}

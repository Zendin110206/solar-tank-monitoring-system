import { describe, expect, it } from "vitest";

import {
  fitCrop,
  getPhotoScale,
  MAX_ZOOM,
  type PhotoCrop,
  rotateCrop,
  START_CROP,
  zoomCrop,
} from "../domain/photo-crop";

const FRAME = 256;
const LANDSCAPE = { height: 1000, width: 2000 };

// Tepi foto terhadap tengah bingkai. Bingkai tertutup bila keempatnya melewati
// setengah sisi bingkai.
function getEdges(crop: PhotoCrop, photo = LANDSCAPE) {
  const scale = getPhotoScale(photo, FRAME, crop.zoom);
  const [width, height] =
    crop.rotation % 180 === 0
      ? [photo.width, photo.height]
      : [photo.height, photo.width];

  return [
    (width * scale) / 2 + crop.x,
    (width * scale) / 2 - crop.x,
    (height * scale) / 2 + crop.y,
    (height * scale) / 2 - crop.y,
  ];
}

const coversFrame = (crop: PhotoCrop) =>
  getEdges(crop).every((edge) => edge >= FRAME / 2 - 0.001);

describe("memotong foto profil", () => {
  it("mulai dengan sisi pendek pas di bingkai", () => {
    expect(getPhotoScale(LANDSCAPE, FRAME, 1) * LANDSCAPE.height).toBe(FRAME);
    expect(coversFrame(START_CROP)).toBe(true);
  });

  it("berhenti di tepi foto, sejauh apa pun digeser", () => {
    const crop = fitCrop({ ...START_CROP, x: 9999, y: 9999 }, LANDSCAPE, FRAME);

    // Lebarnya dua kali tinggi: bisa digeser setengah bingkai ke samping, dan
    // tidak bisa ke atas atau ke bawah.
    expect(crop).toMatchObject({ x: 128, y: 0 });
    expect(coversFrame(crop)).toBe(true);
  });

  it("memperbesar terhadap tengah bingkai, dalam batasnya", () => {
    const moved = { ...START_CROP, x: 50 };

    expect(zoomCrop(moved, 2, LANDSCAPE, FRAME)).toMatchObject({
      x: 100,
      zoom: 2,
    });
    expect(zoomCrop(moved, 99, LANDSCAPE, FRAME).zoom).toBe(MAX_ZOOM);
    expect(zoomCrop(moved, 0.1, LANDSCAPE, FRAME).zoom).toBe(1);
  });

  it("tetap menutup bingkai setelah diperkecil dari tepi", () => {
    const corner = fitCrop(
      { ...START_CROP, x: -9999, y: 9999, zoom: 3 },
      LANDSCAPE,
      FRAME,
    );

    expect(coversFrame(zoomCrop(corner, 1, LANDSCAPE, FRAME))).toBe(true);
  });

  it("kembali seperti semula setelah diputar empat kali", () => {
    const start = fitCrop(
      { ...START_CROP, x: 40, y: 30, zoom: 2 },
      LANDSCAPE,
      FRAME,
    );
    let crop = start;

    for (let turn = 0; turn < 4; turn += 1) {
      crop = rotateCrop(crop, LANDSCAPE, FRAME);
      expect(coversFrame(crop)).toBe(true);
    }

    expect(crop.rotation).toBe(0);
    expect(crop.x).toBeCloseTo(start.x);
    expect(crop.y).toBeCloseTo(start.y);
  });
});

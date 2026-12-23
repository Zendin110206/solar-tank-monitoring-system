import { describe, expect, it } from "vitest";

import {
  assertProfilePhoto,
  getPhotoUrl,
  MAX_PHOTO_BYTES,
  PHOTO_SIZE_PX,
  readJpegSize,
} from "../domain/profile-photo";

const toBytes = (value: number) => [value >> 8, value & 0xff];

// Kepala JPEG seperti yang ditulis browser: tanda mulai, JFIF, satu tabel, lalu
// ukuran gambar.
function createJpeg(width: number, height: number, sizeMarker = 0xc0) {
  return new Uint8Array([
    0xff,
    0xd8,
    ...[0xff, 0xe0, ...toBytes(16), ...new Array<number>(14).fill(0)],
    ...[0xff, 0xc4, ...toBytes(4), 0, 0],
    ...[0xff, sizeMarker, ...toBytes(17), 8],
    ...toBytes(height),
    ...toBytes(width),
    ...new Array<number>(10).fill(0),
  ]);
}

describe("foto profil yang diterima", () => {
  it("membaca ukuran JPEG biasa dan progresif", () => {
    expect(readJpegSize(createJpeg(320, 240))).toEqual({
      height: 240,
      width: 320,
    });
    expect(readJpegSize(createJpeg(320, 240, 0xc2))).toEqual({
      height: 240,
      width: 320,
    });
  });

  it("menerima ukuran yang dikirim halaman Profil", () => {
    expect(() =>
      assertProfilePhoto(createJpeg(PHOTO_SIZE_PX, PHOTO_SIZE_PX)),
    ).not.toThrow();
  });

  it.each([
    ["gambar raksasa", createJpeg(30_000, 30_000)],
    ["gambar yang tidak persegi", createJpeg(PHOTO_SIZE_PX, 200)],
    ["berkas HTML", new TextEncoder().encode("<script>alert(1)</script>")],
    ["PNG", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0])],
    ["berkas kosong", new Uint8Array()],
    ["JPEG yang terpotong", createJpeg(320, 320).slice(0, 24)],
    [
      "berkas yang terlalu besar",
      new Uint8Array([
        ...createJpeg(PHOTO_SIZE_PX, PHOTO_SIZE_PX),
        ...new Uint8Array(MAX_PHOTO_BYTES),
      ]),
    ],
  ])("menolak %s", (_, bytes) => {
    expect(() => assertProfilePhoto(bytes)).toThrow("belum bisa dipakai");
  });

  it("memberi alamat baru untuk setiap versi, dan tidak ada bila belum punya foto", () => {
    expect(getPhotoUrl({ id: "usr_1", photoVersion: "abc" })).toBe(
      "/api/auth/photos/usr_1?v=abc",
    );
    expect(getPhotoUrl({ id: "usr_1", photoVersion: null })).toBeNull();
    expect(getPhotoUrl({ id: "usr_1" })).toBeNull();
  });
});

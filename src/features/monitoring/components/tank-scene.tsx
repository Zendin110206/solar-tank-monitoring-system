"use client";

import dynamic from "next/dynamic";

// Pustaka 3D-nya (134 KB) diunduh setelah halamannya bisa dibaca dan dipakai.
export const TankRectangularScene = dynamic(
  () =>
    import("./tank-3d/rectangular-scene").then(
      (scene) => scene.TankRectangularScene3D,
    ),
  { ssr: false },
);

export const TankHorizontalCylinderScene = dynamic(
  () =>
    import("./tank-3d/horizontal-cylinder-scene").then(
      (scene) => scene.TankHorizontalCylinderScene3D,
    ),
  { ssr: false },
);

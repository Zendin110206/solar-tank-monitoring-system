import * as THREE from "three";
import { describe, expect, it } from "vitest";

import { frameTank } from "../components/tank-3d/three-helpers";

// Semua sudut tangki harus terlihat, di kotak lebar maupun sempit dan dari semua
// sisi putarannya.
describe("kamera gambar tangki", () => {
  const tanks = [
    { halfLength: 2.2, halfWidth: 1.2, maxY: 2, minY: -1.5 },
    { halfLength: 0.6, halfWidth: 0.6, maxY: 2.9, minY: -2.2 },
    { halfLength: 2.25, halfWidth: 0.4, maxY: 0.9, minY: -0.4 },
  ];

  it.each([0.6, 1, 1.3, 2.4])(
    "memuat seluruh tangki pada rasio %s",
    (aspect) => {
      for (const tank of tanks) {
        const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
        frameTank(camera, new THREE.Vector3(4.8, 2.75, 5.8), tank, aspect);
        camera.updateMatrixWorld();
        let widest = 0;

        for (const angle of [0, 0.5, 1.2, 2, 3]) {
          for (const x of [-tank.halfLength, tank.halfLength]) {
            for (const z of [-tank.halfWidth, tank.halfWidth]) {
              for (const y of [tank.minY, tank.maxY]) {
                const corner = new THREE.Vector3(x, y, z)
                  .applyAxisAngle(new THREE.Vector3(0, 1, 0), angle)
                  .project(camera);
                widest = Math.max(
                  widest,
                  Math.abs(corner.x),
                  Math.abs(corner.y),
                );
              }
            }
          }
        }

        expect(widest).toBeLessThanOrEqual(1);
        // Tidak terlalu jauh juga: tangkinya tetap mengisi sebagian besar gambar.
        expect(widest).toBeGreaterThan(0.7);
      }
    },
  );
});

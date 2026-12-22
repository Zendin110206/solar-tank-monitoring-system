import * as THREE from "three";

type WebGlContext = WebGLRenderingContext | WebGL2RenderingContext;

export function createSafeWebGlRenderer(canvas: HTMLCanvasElement) {
  const contextAttributes: WebGLContextAttributes = {
    alpha: true,
    antialias: true,
    depth: true,
    failIfMajorPerformanceCaveat: false,
    powerPreference: "high-performance",
    preserveDrawingBuffer: false,
    stencil: false,
  };

  let context: WebGlContext | null = null;

  try {
    context = (canvas.getContext("webgl2", contextAttributes) ??
      canvas.getContext("webgl", contextAttributes) ??
      canvas.getContext(
        "experimental-webgl",
        contextAttributes,
      )) as WebGlContext | null;
  } catch {
    return null;
  }

  if (!context) {
    return null;
  }

  try {
    return new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      canvas,
      context: context as WebGLRenderingContext,
    });
  } catch {
    return null;
  }
}

export type TankExtent = {
  halfLength: number;
  halfWidth: number;
  maxY: number;
  minY: number;
};

// Jarak kamera terpendek yang membuat seluruh tangki terlihat, dari sisi mana pun
// tangkinya diputar dan berapa pun lebar serta tinggi kotaknya.
export function frameTank(
  camera: THREE.PerspectiveCamera,
  direction: THREE.Vector3,
  { halfLength, halfWidth, maxY, minY }: TankExtent,
  aspect: number,
) {
  const MARGIN = 0.94;
  const target = new THREE.Vector3(0, (minY + maxY) / 2, 0);
  const toCamera = direction.clone().normalize();
  const right = new THREE.Vector3(0, 1, 0).cross(toCamera).normalize();
  const up = toCamera.clone().cross(right);
  const tangentY = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * MARGIN;
  const tangentX = tangentY * aspect;
  const radius = Math.hypot(halfLength, halfWidth);
  let distance = 0;

  for (const y of [minY, maxY]) {
    for (let step = 0; step < 24; step += 1) {
      const angle = (Math.PI * 2 * step) / 24;
      const point = new THREE.Vector3(
        Math.cos(angle) * radius,
        y,
        Math.sin(angle) * radius,
      ).sub(target);
      const needed = Math.max(
        Math.abs(point.dot(right)) / tangentX,
        Math.abs(point.dot(up)) / tangentY,
      );
      distance = Math.max(distance, point.dot(toCamera) + needed);
    }
  }

  camera.aspect = aspect;
  camera.position.copy(target).addScaledVector(toCamera, distance);
  camera.lookAt(target);
  camera.updateProjectionMatrix();
}

export function disposeObject(object: THREE.Object3D) {
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();

      if (Array.isArray(child.material)) {
        child.material.forEach((material) => material.dispose());
      } else {
        child.material.dispose();
      }
    }

    if (child instanceof THREE.LineSegments) {
      child.geometry.dispose();

      if (Array.isArray(child.material)) {
        child.material.forEach((material) => material.dispose());
      } else {
        child.material.dispose();
      }
    }

    if (child instanceof THREE.Line) {
      child.geometry.dispose();

      if (Array.isArray(child.material)) {
        child.material.forEach((material) => material.dispose());
      } else {
        child.material.dispose();
      }
    }
  });
}

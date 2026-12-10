import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { ExteriorFinish, InteriorFinish } from '../domain/accentSpecs';
import { resolvePerformanceProfile } from '../domain/performanceProfile';
import { buildAccent2020Model } from './buildAccentModel';
import { createCarTextureBundle } from './carTextures';

/**
 * Exports a clean, standalone, millimeter-accurate binary .GLB of the
 * 2022 Hyundai Accent (Saudi Arabia / GCC HC Facelift) ready for drop-in use
 * in Three.js, React Three Fiber, Unity, Blender, or any other web/mobile app.
 */
export async function exportAccent2022KsaGlb(
  paint: ExteriorFinish,
  interior: InteriorFinish,
): Promise<{ fileName: string; byteLength: number }> {
  const textures = createCarTextureBundle(4, 1);
  const profile = resolvePerformanceProfile('balanced', {
    isSoftwareGl: false,
    gpuRenderer: 'exporter',
    userAgent: '',
    coarsePointer: false,
    hardwareConcurrency: 8,
    deviceMemoryGb: 8,
    devicePixelRatio: 1,
    viewportWidth: 1280,
  });
  const handle = buildAccent2020Model(textures, true, profile, paint, interior);

  try {
    // Strip non-mesh runtime helpers (lights, additive glow sprites, tether lines)
    // so the exported .GLB loads cleanly in every external 3D viewer and app engine.
    const toRemove: THREE.Object3D[] = [];
    handle.root.traverse((obj) => {
      if (
        (obj as THREE.Light).isLight ||
        (obj as THREE.Sprite).isSprite ||
        (obj as THREE.Line).isLine ||
        (obj as THREE.LineSegments).isLineSegments ||
        !obj.visible
      ) {
        if (obj !== handle.root) {
          toRemove.push(obj);
        }
      }
    });
    for (const obj of toRemove) {
      obj.parent?.remove(obj);
    }

    handle.root.updateMatrixWorld(true);

    const exporter = new GLTFExporter();
    const glbBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
      exporter.parse(
        handle.root,
        (result) => {
          if (result instanceof ArrayBuffer) {
            resolve(result);
          } else {
            reject(new Error('GLTFExporter did not return a binary GLB buffer.'));
          }
        },
        (err) => reject(err instanceof Error ? err : new Error(String(err))),
        {
          binary: true,
          onlyVisible: true,
          embedImages: true,
        },
      );
    });

    const fileName = `hyundai-accent-2022-ksa-${paint.id}.glb`;
    const blob = new Blob([glbBuffer], { type: 'model/gltf-binary' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);

    return { fileName, byteLength: glbBuffer.byteLength };
  } finally {
    handle.dispose();
    textures.dispose();
  }
}

import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { ExteriorFinish, InteriorFinish } from '../domain/accentSpecs';
import { resolvePerformanceProfile } from '../domain/performanceProfile';
import { buildAccent2020Model } from './buildAccentModel';
import { createCarTextureBundle } from './carTextures';

function triggerGlbDownload(glbBuffer: ArrayBuffer, fileName: string): void {
  const blob = new Blob([glbBuffer], { type: 'model/gltf-binary' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function stripNonExportableNodes(root: THREE.Object3D): THREE.Material[] {
  const toRemove: THREE.Object3D[] = [];
  const tempMaterials: THREE.Material[] = [];

  root.traverse((obj) => {
    if (
      (obj as THREE.Light).isLight ||
      (obj as THREE.Sprite).isSprite ||
      (obj as THREE.Line).isLine ||
      (obj as THREE.LineSegments).isLineSegments ||
      !obj.visible
    ) {
      if (obj !== root) {
        toRemove.push(obj);
      }
      return;
    }

    // Replace runtime custom ShaderMaterials (e.g. Fresnel X-Ray) with a clean
    // glTF-compatible transparent material on the export clone so GLTFExporter never fails.
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      const replaceIfShader = (m: THREE.Material): THREE.Material => {
        if ((m as THREE.ShaderMaterial).isShaderMaterial) {
          const fallback = new THREE.MeshStandardMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.25,
            roughness: 0.4,
            metalness: 0.1,
          });
          tempMaterials.push(fallback);
          return fallback;
        }
        return m;
      };
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map(replaceIfShader);
      } else if (mesh.material) {
        mesh.material = replaceIfShader(mesh.material);
      }
    }
  });

  for (const obj of toRemove) {
    obj.parent?.remove(obj);
  }
  return tempMaterials;
}

async function parseToBinaryGlb(root: THREE.Object3D): Promise<ArrayBuffer> {
  root.updateMatrixWorld(true);
  const exporter = new GLTFExporter();
  return new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      root,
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
}

/**
 * Exports any live rigged 3D scene root (uploaded or bundled studio .GLB +
 * mounted 16V engine bay + calibrated orientation + factory clearcoat paint)
 * as a clean, standalone binary .GLB without mutating the live Three.js scene.
 */
export async function exportRiggedSceneToGlb(
  sources: THREE.Object3D[],
  fileName: string,
): Promise<{ fileName: string; byteLength: number }> {
  const exportRoot = new THREE.Group();
  exportRoot.name = 'HyundaiAccent2020GCC_Rigged';

  for (const src of sources) {
    if (!src.visible) continue;
    src.updateMatrixWorld(true);
    const cloned = src.clone(true);
    exportRoot.add(cloned);
  }

  const tempMaterials = stripNonExportableNodes(exportRoot);
  try {
    const glbBuffer = await parseToBinaryGlb(exportRoot);
    const safeName = fileName.toLowerCase().endsWith('.glb') ? fileName : `${fileName}.glb`;
    triggerGlbDownload(glbBuffer, safeName);
    return { fileName: safeName, byteLength: glbBuffer.byteLength };
  } finally {
    for (const mat of tempMaterials) {
      mat.dispose();
    }
  }
}

/**
 * Fallback exporter that builds and exports the standalone procedural
 * 2020 Hyundai Accent (GCC) model if no live viewport rig is mounted.
 */
export async function exportAccent2020GccGlb(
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
    const tempMaterials = stripNonExportableNodes(handle.root);
    try {
      const glbBuffer = await parseToBinaryGlb(handle.root);
      const fileName = `hyundai-accent-2020-gcc-${paint.id}.glb`;
      triggerGlbDownload(glbBuffer, fileName);
      return { fileName, byteLength: glbBuffer.byteLength };
    } finally {
      for (const mat of tempMaterials) {
        mat.dispose();
      }
    }
  } finally {
    handle.dispose();
    textures.dispose();
  }
}

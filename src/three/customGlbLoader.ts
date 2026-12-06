import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ExteriorFinish } from '../domain/accentSpecs';
import {
  computeNormalizedModelScale,
  computeStarkExplodeVector,
  CustomModelSummary,
  CustomPartInfo,
  formatCustomMeshName,
  matchCustomMeshToAccentPart,
} from '../domain/customModelLogic';
import { dampValue } from '../domain/studioLogic';
import { CarTextureBundle } from './carTextures';

export type CustomGlbSource = File | { url: string; fileName: string; isBundledCar?: boolean };

interface ExplodablePartRecord {
  mesh: THREE.Mesh;
  info: CustomPartInfo;
  isWheelOrTire: boolean;
  restLocalPos: THREE.Vector3;
  explodeLocalDelta: THREE.Vector3;
  originalMaterials: THREE.Material | THREE.Material[];
  worldAnchorOffset: THREE.Vector3;
  baseWorldPos: THREE.Vector3;
}

export interface CustomGlbHandle {
  root: THREE.Group;
  isBundledCar: boolean;
  summary: CustomModelSummary;
  interactiveMeshes: THREE.Object3D[];
  applyPaint: (finish: ExteriorFinish) => void;
  applyLights: (headlightsOn: boolean) => void;
  update: (
    explodeTarget: number,
    hologramMode: boolean,
    xrayAmount: number,
    dt: number,
  ) => boolean;
  setPartHidden: (meshKey: string, hidden: boolean) => void;
  setIsolatedPart: (meshKey: string | null) => void;
  getPartWorldBounds: (meshKey: string) => { center: THREE.Vector3; radius: number } | null;
  dispose: () => void;
}

const _tmpBox = new THREE.Box3();
const _tmpSize = new THREE.Vector3();
const _tmpCenter = new THREE.Vector3();
const _tmpLocalDelta = new THREE.Vector3();
const _tmpWorldPos = new THREE.Vector3();
const _tmpParentInv = new THREE.Matrix4();

/**
 * Loads any real .glb or .gltf 3D car/engine model (either a local File or a bundled static URL),
 * normalizes its scale & floor contact, splits every mesh into an individually clickable &
 * Stark-explodable component, wires live factory paint & lighting overrides, and maps matching
 * mesh names automatically onto the 2020 Hyundai Accent SE OEM cost dossier.
 */
export async function loadCustomGlbModel(
  source: CustomGlbSource,
  studioTextures?: CarTextureBundle,
): Promise<CustomGlbHandle> {
  const isFile = source instanceof File;
  const loadUrl = isFile ? URL.createObjectURL(source) : source.url;
  const fileName = isFile ? source.name : source.fileName;
  const isBundledCar = isFile ? false : Boolean(source.isBundledCar);

  const loader = new GLTFLoader();

  let gltfScene: THREE.Group;
  try {
    const gltf = await loader.loadAsync(loadUrl);
    gltfScene = gltf.scene;
  } finally {
    if (isFile) {
      URL.revokeObjectURL(loadUrl);
    }
  }

  const root = new THREE.Group();
  root.name = `CustomModel:${fileName}`;

  const modelWrapper = new THREE.Group();
  modelWrapper.add(gltfScene);
  root.add(modelWrapper);

  // 1. Measure raw bounding box & normalize to real studio scale resting on Y = 0
  gltfScene.updateMatrixWorld(true);
  _tmpBox.setFromObject(gltfScene);
  _tmpBox.getSize(_tmpSize);
  _tmpBox.getCenter(_tmpCenter);

  const scaleFactor = computeNormalizedModelScale({
    x: _tmpSize.x,
    y: _tmpSize.y,
    z: _tmpSize.z,
  });

  gltfScene.scale.multiplyScalar(scaleFactor);
  gltfScene.position.set(
    -_tmpCenter.x * scaleFactor,
    -_tmpBox.min.y * scaleFactor,
    -_tmpCenter.z * scaleFactor,
  );
  root.updateMatrixWorld(true);

  // Measure normalized overall bounds & center for radial Stark explode vectors
  const normBox = new THREE.Box3().setFromObject(modelWrapper);
  const normCenter = normBox.getCenter(new THREE.Vector3());
  const normSphere = normBox.getBoundingSphere(new THREE.Sphere());
  const modelRadius = Math.max(normSphere.radius, 0.4);

  // 2. Collect all individual meshes
  const rawMeshes: THREE.Mesh[] = [];
  gltfScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) {
      rawMeshes.push(mesh);
    }
  });

  const parts: ExplodablePartRecord[] = [];
  const partInfos: CustomPartInfo[] = [];
  const interactiveMeshes: THREE.Object3D[] = [];
  const paintMaterials = new Set<THREE.MeshStandardMaterial>();
  const headlightMaterials = new Set<THREE.MeshStandardMaterial>();
  const taillightMaterials = new Set<THREE.MeshStandardMaterial>();
  let totalTriangles = 0;
  let matchedPartsCount = 0;

  // Architectural hologram blueprint wireframe material
  const holoMat = new THREE.MeshBasicMaterial({
    color: 0x93c5fd,
    wireframe: true,
    transparent: true,
    opacity: 0.36,
  });

  // Smooth continuous architectural X-Ray body shell material (peels back to expose real PBR engine & cabin)
  const xrayBodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xb8c4d4,
    metalness: 0.18,
    roughness: 0.22,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    side: THREE.FrontSide,
  });

  // Grounded translucent wheel/tire material during X-Ray cutaway so stance remains unmistakable
  const xrayWheelMat = new THREE.MeshStandardMaterial({
    color: 0x333a45,
    metalness: 0.35,
    roughness: 0.52,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });

  rawMeshes.forEach((mesh, idx) => {
    const meshKey = `custom-part-${idx}`;
    const rawName = mesh.name || mesh.parent?.name || `Part ${idx + 1}`;
    const displayName = formatCustomMeshName(rawName, idx);
    const matchedAccentPartId = matchCustomMeshToAccentPart(rawName);
    if (matchedAccentPartId) matchedPartsCount += 1;

    const geo = mesh.geometry;
    const triCount = geo.index
      ? Math.round(geo.index.count / 3)
      : Math.round((geo.attributes.position?.count ?? 0) / 3);
    totalTriangles += triCount;

    // World bounding box of this individual mesh
    _tmpBox.setFromObject(mesh);
    _tmpBox.getSize(_tmpSize);
    _tmpBox.getCenter(_tmpCenter);

    const worldDelta = computeStarkExplodeVector(
      { x: _tmpCenter.x, y: _tmpCenter.y, z: _tmpCenter.z },
      { x: normCenter.x, y: normCenter.y, z: normCenter.z },
      modelRadius,
      idx,
      rawMeshes.length,
    );

    // Convert world-space explosion vector into the mesh's parent local space so nested transforms stay exact
    const parent = mesh.parent ?? modelWrapper;
    _tmpParentInv.copy(parent.matrixWorld).invert();
    _tmpLocalDelta
      .set(worldDelta.x, worldDelta.y, worldDelta.z)
      .transformDirection(_tmpParentInv);
    const parentScale = new THREE.Vector3();
    parent.getWorldScale(parentScale);
    const safeScaleX = Math.abs(parentScale.x) > 1e-4 ? parentScale.x : 1;
    const safeScaleY = Math.abs(parentScale.y) > 1e-4 ? parentScale.y : 1;
    const safeScaleZ = Math.abs(parentScale.z) > 1e-4 ? parentScale.z : 1;

    const worldLen = Math.hypot(worldDelta.x, worldDelta.y, worldDelta.z);
    const explodeLocalDelta = new THREE.Vector3(
      (_tmpLocalDelta.x * worldLen) / safeScaleX,
      (_tmpLocalDelta.y * worldLen) / safeScaleY,
      (_tmpLocalDelta.z * worldLen) / safeScaleZ,
    );

    const primaryMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const materialName =
      (primaryMat && primaryMat.name) ||
      (primaryMat ? primaryMat.type.replace('Material', '') : 'Standard');

    // Enhance metallic PBR environment response, enrich untextured internal GLB parts, and register live paint/light materials
    const matsList = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of matsList) {
      if (m && 'envMapIntensity' in m) {
        const std = m as THREE.MeshStandardMaterial;
        std.envMapIntensity = Math.min(0.95, Math.max(0.75, std.envMapIntensity || 0.88));
        const mLower = `${std.name || ''} ${rawName}`.toLowerCase();
        if (/carpaint_mainbody|carpaint_highlights|mainbody/.test(mLower)) {
          paintMaterials.add(std);
        } else if (/headlight_reflector|fog_on|lamp_glow/.test(mLower)) {
          headlightMaterials.add(std);
        } else if (/redglass/.test(mLower)) {
          taillightMaterials.add(std);
        }

        // Enrich untextured internal/mechanical GLB parts with subtle procedural PBR micro-grain
        // (uses core bundle maps so the 49 deep engine-teardown textures stay lazy-baked until needed!)
        if (studioTextures && !std.bumpMap && !std.normalMap && mesh.geometry.attributes.uv) {
          if (/seat_fabric|gear_cloth|fabric|cloth/.test(mLower)) {
            std.bumpMap = studioTextures.clothBump;
            std.bumpScale = 0.008;
          } else if (/dashboard|leather|plastic|steering|interior/.test(mLower)) {
            std.bumpMap = studioTextures.castAlumBump;
            std.bumpScale = 0.0045;
          } else if (/brakedisk|brake|disc|rotor/.test(mLower)) {
            std.bumpMap = studioTextures.brushedMetalBump;
            std.bumpScale = 0.006;
            std.metalness = Math.max(std.metalness, 0.84);
            std.roughness = Math.min(std.roughness, 0.3);
          } else if (/condenser|radiator/.test(mLower)) {
            std.bumpMap = studioTextures.radiatorCore;
            std.bumpScale = 0.01;
          } else if (/tyre|tire|rubber/.test(mLower)) {
            std.bumpMap = studioTextures.tireBump;
            std.bumpScale = 0.008;
          } else if (/rim|alloy|chrome|metal/.test(mLower) && !/glass|paint/.test(mLower)) {
            std.bumpMap = studioTextures.brushedMetalBump;
            std.bumpScale = 0.003;
          }
          if (std.bumpMap) {
            std.needsUpdate = true;
          }
        }
      }
    }

    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.customMeshKey = meshKey;
    if (matchedAccentPartId) {
      mesh.userData.partId = matchedAccentPartId;
    }

    const info: CustomPartInfo = {
      meshKey,
      displayName,
      rawName,
      matchedAccentPartId,
      triangleCount: triCount,
      materialName: materialName.replace(/^2021_Hyundai_Aura_/i, ''),
      dimensionsMm: {
        x: Math.round(_tmpSize.x * 1000),
        y: Math.round(_tmpSize.y * 1000),
        z: Math.round(_tmpSize.z * 1000),
      },
      hidden: false,
    };

    partInfos.push(info);
    interactiveMeshes.push(mesh);

    const isWheelOrTire = /wheel|tyre|tire|rim|alloy|brake|caliper/i.test(
      `${rawName} ${materialName}`,
    );

    parts.push({
      mesh,
      info,
      isWheelOrTire,
      restLocalPos: mesh.position.clone(),
      explodeLocalDelta,
      originalMaterials: mesh.material,
      worldAnchorOffset: _tmpCenter.clone().sub(normCenter),
      baseWorldPos: _tmpCenter.clone(),
    });
  });

  // 3. Subtle architectural tether lines connecting exploded custom parts back to core
  const tetherCap = Math.min(parts.length, 160);
  const tetherPositions = new Float32Array(tetherCap * 6);
  const tetherGeo = new THREE.BufferGeometry();
  tetherGeo.setAttribute('position', new THREE.BufferAttribute(tetherPositions, 3));
  const tetherMat = new THREE.LineBasicMaterial({
    color: 0x94a3b8,
    transparent: true,
    opacity: 0.24,
  });
  const tethers = new THREE.LineSegments(tetherGeo, tetherMat);
  tethers.visible = false;
  tethers.frustumCulled = false;
  root.add(tethers);

  let currentExplode = 0;
  let currentXray = 0;
  let activeVisualMode: 'normal' | 'holo' | 'xray' = 'normal';
  let isolatedKey: string | null = null;

  const applyPaint = (finish: ExteriorFinish) => {
    xrayBodyMat.color.set(finish.hex).lerp(new THREE.Color(0xcbd5e1), 0.55);
    for (const mat of paintMaterials) {
      mat.color.set(finish.hex);
      mat.metalness = Math.min(0.62, finish.metalness * 0.8);
      mat.roughness = Math.max(0.16, finish.roughness + 0.03);
      mat.envMapIntensity = 1.05;
      mat.needsUpdate = true;
    }
  };

  const applyLights = (headlightsOn: boolean) => {
    for (const mat of headlightMaterials) {
      mat.emissive.set(headlightsOn ? 0xf2f8ff : 0x000000);
      mat.emissiveIntensity = headlightsOn ? 2.45 : 0;
    }
    for (const mat of taillightMaterials) {
      mat.emissive.set(headlightsOn ? 0xef2323 : 0x000000);
      mat.emissiveIntensity = headlightsOn ? 1.85 : 0;
    }
  };

  const syncVisibility = () => {
    for (const rec of parts) {
      if (isolatedKey !== null) {
        rec.mesh.visible = rec.info.meshKey === isolatedKey;
      } else {
        rec.mesh.visible = !rec.info.hidden;
      }
    }
  };

  const update = (
    explodeTarget: number,
    hologramMode: boolean,
    xrayTarget: number,
    dt: number,
  ): boolean => {
    let moving = false;

    const clampedXrayTarget = Math.max(0, Math.min(1, xrayTarget));
    const nextXray = dampValue(currentXray, clampedXrayTarget, 7.5, dt);
    if (Math.abs(nextXray - currentXray) > 0.001) {
      moving = true;
    }
    currentXray = Math.abs(clampedXrayTarget - nextXray) < 0.002 ? clampedXrayTarget : nextXray;

    const nextMode: 'normal' | 'holo' | 'xray' = hologramMode
      ? 'holo'
      : currentXray > 0.02
        ? 'xray'
        : 'normal';

    if (activeVisualMode !== nextMode) {
      activeVisualMode = nextMode;
      for (const rec of parts) {
        rec.mesh.material =
          nextMode === 'holo'
            ? holoMat
            : nextMode === 'xray'
              ? rec.isWheelOrTire
                ? xrayWheelMat
                : xrayBodyMat
              : rec.originalMaterials;
      }
    }

    if (nextMode === 'xray') {
      // Smooth continuous peel from semi-translucent painted glass (0.72) down to crisp architectural X-ray (0.11)
      xrayBodyMat.opacity = 0.72 - currentXray * 0.61;
      xrayWheelMat.opacity = 0.85 - currentXray * 0.36;
    }

    const nextExplode = dampValue(currentExplode, explodeTarget, 6.2, dt);
    if (Math.abs(nextExplode - currentExplode) > 0.0008) {
      moving = true;
    }
    currentExplode = Math.abs(explodeTarget - nextExplode) < 0.001 ? explodeTarget : nextExplode;

    if (moving || (currentExplode > 0.01 && !tethers.visible)) {
      for (let i = 0; i < parts.length; i++) {
        const rec = parts[i];
        rec.mesh.position.set(
          rec.restLocalPos.x + rec.explodeLocalDelta.x * currentExplode,
          rec.restLocalPos.y + rec.explodeLocalDelta.y * currentExplode,
          rec.restLocalPos.z + rec.explodeLocalDelta.z * currentExplode,
        );
      }

      const showTethers = currentExplode > 0.03;
      tethers.visible = showTethers;
      if (showTethers) {
        root.updateMatrixWorld(true);
        const posAttr = tetherGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < tetherCap; i++) {
          const rec = parts[i];
          if (!rec.mesh.visible) {
            posAttr.setXYZ(i * 2, 0, -100, 0);
            posAttr.setXYZ(i * 2 + 1, 0, -100, 0);
            continue;
          }
          rec.mesh.getWorldPosition(_tmpWorldPos);
          posAttr.setXYZ(i * 2, rec.baseWorldPos.x, rec.baseWorldPos.y, rec.baseWorldPos.z);
          posAttr.setXYZ(
            i * 2 + 1,
            rec.baseWorldPos.x + rec.worldAnchorOffset.x * 0.45 * currentExplode,
            Math.max(
              0.05,
              rec.baseWorldPos.y +
                Math.max(0.15, rec.worldAnchorOffset.y * 0.5) * currentExplode,
            ),
            rec.baseWorldPos.z + rec.worldAnchorOffset.z * 0.45 * currentExplode,
          );
        }
        posAttr.needsUpdate = true;
      }
    } else if (currentExplode <= 0.01 && tethers.visible) {
      tethers.visible = false;
    }

    return moving;
  };

  const setPartHidden = (meshKey: string, hidden: boolean) => {
    const rec = parts.find((p) => p.info.meshKey === meshKey);
    if (rec) {
      rec.info.hidden = hidden;
      syncVisibility();
    }
  };

  const setIsolatedPart = (meshKey: string | null) => {
    isolatedKey = meshKey;
    syncVisibility();
  };

  const getPartWorldBounds = (meshKey: string) => {
    const rec = parts.find((p) => p.info.meshKey === meshKey);
    if (!rec) return null;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rec.mesh);
    if (box.isEmpty()) return null;
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    return { center: sphere.center.clone(), radius: Math.max(sphere.radius, 0.18) };
  };

  const dispose = () => {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    for (const rec of parts) {
      if (!disposedGeos.has(rec.mesh.geometry)) {
        rec.mesh.geometry.dispose();
        disposedGeos.add(rec.mesh.geometry);
      }
      const mats = Array.isArray(rec.originalMaterials)
        ? rec.originalMaterials
        : [rec.originalMaterials];
      for (const m of mats) {
        if (m && !disposedMats.has(m)) {
          const std = m as THREE.MeshStandardMaterial;
          std.map?.dispose();
          std.normalMap?.dispose();
          std.roughnessMap?.dispose();
          std.metalnessMap?.dispose();
          std.aoMap?.dispose();
          std.emissiveMap?.dispose();
          if (std.bumpMap && !studioTextures) {
            std.bumpMap.dispose();
          }
          m.dispose();
          disposedMats.add(m);
        }
      }
    }
    holoMat.dispose();
    xrayBodyMat.dispose();
    xrayWheelMat.dispose();
    tetherGeo.dispose();
    tetherMat.dispose();
  };

  return {
    root,
    isBundledCar,
    summary: {
      fileName,
      partCount: parts.length,
      totalTriangles,
      matchedPartsCount,
      scaleFactor,
      parts: partInfos,
    },
    interactiveMeshes,
    applyPaint,
    applyLights,
    update,
    setPartHidden,
    setIsolatedPart,
    getPartWorldBounds,
    dispose,
  };
}

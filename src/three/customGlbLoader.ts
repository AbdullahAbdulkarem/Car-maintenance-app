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
import { createFresnelXrayMaterial, setMaterialHighlightPulse } from './cadHelpers';
import { CarTextureBundle } from './carTextures';

export type CustomGlbSource = File | { url: string; fileName: string; isBundledCar?: boolean };

interface ExplodablePartRecord {
  mesh: THREE.Mesh;
  info: CustomPartInfo;
  isWheelOrTire: boolean;
  restLocalPos: THREE.Vector3;
  explodeLocalDelta: THREE.Vector3;
  explodeWorldDelta: THREE.Vector3;
  originalMaterials: THREE.Material | THREE.Material[];
  baseWorldPos: THREE.Vector3;
}

export interface CustomGlbHandle {
  root: THREE.Group;
  isBundledCar: boolean;
  summary: CustomModelSummary;
  interactiveMeshes: THREE.Object3D[];
  applyPaint: (finish: ExteriorFinish) => void;
  applyLights: (headlightsOn: boolean, hazardsOn?: boolean, elapsedSec?: number) => void;
  setClippingPlanes: (planes: THREE.Plane[]) => void;
  setSelectedPart: (meshKey: string | null, elapsedSec: number) => void;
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
const _tmpParentInv = new THREE.Matrix4();
const _tmpColor = new THREE.Color();

/**
 * Loads any real .glb or .gltf 3D car/engine model (either a local File or a bundled static URL),
 * normalizes its scale & floor contact, upgrades automotive paint materials to true 2-layer
 * MeshPhysicalMaterial clearcoat + metallic micro-flake normal maps, wires live headlights/hazards,
 * architectural Fresnel X-Ray cutaway, live 3D section-cut clipping planes, accurate explode tethers,
 * and 3D mesh selection highlight pulses.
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
  const paintMaterials = new Set<THREE.MeshPhysicalMaterial>();
  const headlightMaterials = new Set<THREE.MeshStandardMaterial>();
  const taillightMaterials = new Set<THREE.MeshStandardMaterial>();
  const hazardMaterials = new Set<THREE.MeshStandardMaterial>();
  const allOriginalMaterials = new Set<THREE.Material>();
  const upgradedMatMap = new Map<THREE.Material, THREE.MeshPhysicalMaterial>();
  const sharedTextureSet = new Set<THREE.Texture | null | undefined>(
    studioTextures
      ? [
          studioTextures.clothBump,
          studioTextures.castAlumBump,
          studioTextures.brushedMetalBump,
          studioTextures.radiatorCore,
          studioTextures.tireBump,
          studioTextures.paintFlakeNormal,
          studioTextures.lightGlowSprite,
        ]
      : [],
  );

  let totalTriangles = 0;
  let matchedPartsCount = 0;

  // Architectural hologram blueprint wireframe material (supports clipping planes)
  const holoMat = new THREE.MeshBasicMaterial({
    color: 0x93c5fd,
    wireframe: true,
    transparent: true,
    opacity: 0.36,
  });

  // True architectural Fresnel edge-rim cutaway shader (optically clear center, crisp rim silhouette)
  const xrayBodyMat = createFresnelXrayMaterial(0x88b4dc, 0xe2f3ff);

  // Grounded translucent wheel/tire material during X-Ray cutaway so stance remains unmistakable
  const xrayWheelMat = new THREE.MeshStandardMaterial({
    color: 0x333a45,
    metalness: 0.35,
    roughness: 0.52,
    transparent: true,
    opacity: 0.52,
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

    // Upgrade GLB carpaint StandardMaterial -> true 2-layer MeshPhysicalMaterial clearcoat + metallic micro-flake
    const upgradeMaterial = (m: THREE.Material): THREE.Material => {
      if (!(m instanceof THREE.MeshStandardMaterial)) {
        allOriginalMaterials.add(m);
        return m;
      }

      const mLower = `${m.name || ''} ${rawName}`.toLowerCase();
      const isCarPaint = /carpaint_mainbody|carpaint_highlights|mainbody/.test(mLower);

      if (isCarPaint) {
        let phys = upgradedMatMap.get(m);
        if (!phys) {
          phys = new THREE.MeshPhysicalMaterial({
            name: m.name,
            color: m.color.clone(),
            map: m.map,
            metalness: 0.35,
            roughness: 0.18,
            clearcoat: 1.0,
            clearcoatRoughness: 0.045,
            ior: 1.52,
            reflectivity: 0.95,
            envMapIntensity: 1.55,
            side: m.side,
          });
          if (studioTextures?.paintFlakeNormal && mesh.geometry.attributes.uv) {
            phys.normalMap = studioTextures.paintFlakeNormal;
            phys.normalScale = new THREE.Vector2(0.055, 0.055);
          }
          upgradedMatMap.set(m, phys);
          m.dispose();
        }
        paintMaterials.add(phys);
        allOriginalMaterials.add(phys);
        return phys;
      }

      // Non-paint materials: enhance PBR reflections and register lights/hazards
      if (/chrome|mirror/.test(mLower)) {
        m.envMapIntensity = 1.65;
        m.metalness = Math.max(m.metalness, 0.94);
        m.roughness = Math.min(m.roughness, 0.1);
      } else if (/glass/.test(mLower)) {
        m.envMapIntensity = 1.45;
      } else {
        m.envMapIntensity = Math.max(0.9, Math.min(1.25, m.envMapIntensity || 1.05));
      }

      if (/headlight_reflector|fog_on|lamp_glow/.test(mLower)) {
        headlightMaterials.add(m);
      } else if (/redglass/.test(mLower)) {
        taillightMaterials.add(m);
      } else if (/orange_bulb|indicator|turn_signal|blinker/.test(mLower)) {
        hazardMaterials.add(m);
      }

      if (studioTextures && !m.bumpMap && !m.normalMap && mesh.geometry.attributes.uv) {
        if (/seat_fabric|gear_cloth|fabric|cloth/.test(mLower)) {
          m.bumpMap = studioTextures.clothBump;
          m.bumpScale = 0.008;
        } else if (/dashboard|leather|plastic|steering|interior/.test(mLower)) {
          m.bumpMap = studioTextures.castAlumBump;
          m.bumpScale = 0.0045;
        } else if (/brakedisk|brake|disc|rotor/.test(mLower)) {
          m.bumpMap = studioTextures.brushedMetalBump;
          m.bumpScale = 0.006;
          m.metalness = Math.max(m.metalness, 0.86);
          m.roughness = Math.min(m.roughness, 0.28);
        } else if (/condenser|radiator/.test(mLower)) {
          m.bumpMap = studioTextures.radiatorCore;
          m.bumpScale = 0.01;
        } else if (/tyre|tire|rubber/.test(mLower)) {
          m.bumpMap = studioTextures.tireBump;
          m.bumpScale = 0.008;
        } else if (/rim|alloy|chrome|metal/.test(mLower) && !/glass|paint/.test(mLower)) {
          m.bumpMap = studioTextures.brushedMetalBump;
          m.bumpScale = 0.003;
        }
        if (m.bumpMap) {
          m.needsUpdate = true;
        }
      }

      allOriginalMaterials.add(m);
      return m;
    };

    if (Array.isArray(mesh.material)) {
      mesh.material = mesh.material.map(upgradeMaterial);
    } else if (mesh.material) {
      mesh.material = upgradeMaterial(mesh.material);
    }

    const primaryMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const materialName =
      (primaryMat && primaryMat.name) ||
      (primaryMat ? primaryMat.type.replace('Material', '') : 'Standard');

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
      explodeWorldDelta: new THREE.Vector3(worldDelta.x, worldDelta.y, worldDelta.z),
      originalMaterials: mesh.material,
      baseWorldPos: _tmpCenter.clone(),
    });
  });

  // 2b. Lightweight additive headlight & taillight glow sprites (shine even on Fast mobile tier without Bloom)
  const glowSpritesGroup = new THREE.Group();
  const headlightGlowSprites: THREE.Sprite[] = [];
  const taillightGlowSprites: THREE.Sprite[] = [];
  const spriteMaterials: THREE.SpriteMaterial[] = [];

  if (isBundledCar && studioTextures?.lightGlowSprite) {
    const headSpriteMat = new THREE.SpriteMaterial({
      map: studioTextures.lightGlowSprite,
      color: 0xf4f8ff,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const tailSpriteMat = new THREE.SpriteMaterial({
      map: studioTextures.lightGlowSprite,
      color: 0xff2a2a,
      transparent: true,
      opacity: 0.58,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    spriteMaterials.push(headSpriteMat, tailSpriteMat);

    for (const side of [-1, 1]) {
      const hl = new THREE.Sprite(headSpriteMat);
      hl.position.set(side * 0.63, 0.71, 1.98);
      hl.scale.set(0.62, 0.42, 1);
      hl.raycast = () => {};
      glowSpritesGroup.add(hl);
      headlightGlowSprites.push(hl);

      const tl = new THREE.Sprite(tailSpriteMat);
      tl.position.set(side * 0.64, 0.89, -2.02);
      tl.scale.set(0.54, 0.34, 1);
      tl.raycast = () => {};
      glowSpritesGroup.add(tl);
      taillightGlowSprites.push(tl);
    }
    root.add(glowSpritesGroup);
  }

  // 3. Accurate architectural tether lines connecting each exploded part from its exact rest center to its live exploded center
  const tetherCap = Math.min(parts.length, 160);
  const tetherPositions = new Float32Array(tetherCap * 6);
  const tetherGeo = new THREE.BufferGeometry();
  tetherGeo.setAttribute('position', new THREE.BufferAttribute(tetherPositions, 3));
  const tetherMat = new THREE.LineBasicMaterial({
    color: 0x94a3b8,
    transparent: true,
    opacity: 0.28,
  });
  const tethers = new THREE.LineSegments(tetherGeo, tetherMat);
  tethers.visible = false;
  tethers.frustumCulled = false;
  root.add(tethers);

  let currentExplode = 0;
  let currentXray = 0;
  let activeVisualMode: 'normal' | 'holo' | 'xray' = 'normal';
  let isolatedKey: string | null = null;
  let activeHighlightedKey: string | null = null;

  const applyPaint = (finish: ExteriorFinish) => {
    _tmpColor.set(finish.hex).lerp(new THREE.Color(0xaed4f4), 0.48);
    xrayBodyMat.uniforms.uBaseColor.value.copy(_tmpColor);
    for (const mat of paintMaterials) {
      mat.color.set(finish.hex);
      mat.metalness = finish.metalness;
      mat.roughness = finish.roughness;
      mat.clearcoat = finish.clearcoat;
      mat.clearcoatRoughness = Math.max(0.035, finish.clearcoatRoughness);
      if (mat.normalMap) {
        const flakeScale = 0.02 + finish.flakeIntensity * 0.065;
        mat.normalScale.set(flakeScale, flakeScale);
      }
      mat.envMapIntensity = 1.55;
      mat.needsUpdate = true;
    }
  };

  const applyLights = (headlightsOn: boolean, hazardsOn = false, elapsedSec = 0) => {
    for (const mat of headlightMaterials) {
      mat.emissive.set(headlightsOn ? 0xf2f8ff : 0x000000);
      mat.emissiveIntensity = headlightsOn ? 2.5 : 0;
    }
    for (const mat of taillightMaterials) {
      mat.emissive.set(headlightsOn ? 0xef2323 : 0x000000);
      mat.emissiveIntensity = headlightsOn ? 1.95 : 0;
    }
    const blinkOn = hazardsOn && Math.floor(elapsedSec * 2.4) % 2 === 0;
    for (const mat of hazardMaterials) {
      mat.emissive.set(blinkOn ? 0xff9200 : 0x000000);
      mat.emissiveIntensity = blinkOn ? 3.1 : 0;
    }
    const showSprites = currentExplode < 0.06 && currentXray < 0.15;
    for (const s of headlightGlowSprites) {
      s.visible = headlightsOn && showSprites;
    }
    for (const s of taillightGlowSprites) {
      s.visible = headlightsOn && showSprites;
    }
  };

  const setClippingPlanes = (planes: THREE.Plane[]) => {
    const activePlanes = planes.length > 0 ? planes : null;
    for (const mat of allOriginalMaterials) {
      mat.clippingPlanes = activePlanes;
    }
    xrayBodyMat.clippingPlanes = activePlanes;
    xrayWheelMat.clippingPlanes = activePlanes;
    holoMat.clippingPlanes = activePlanes;
  };

  const setSelectedPart = (meshKey: string | null, elapsedSec: number) => {
    if (activeHighlightedKey && activeHighlightedKey !== meshKey) {
      const prev = parts.find((p) => p.info.meshKey === activeHighlightedKey);
      if (prev) {
        const mats = Array.isArray(prev.originalMaterials)
          ? prev.originalMaterials
          : [prev.originalMaterials];
        for (const m of mats) setMaterialHighlightPulse(m, 0);
      }
    }
    activeHighlightedKey = meshKey;
    if (meshKey && activeVisualMode === 'normal') {
      const rec = parts.find((p) => p.info.meshKey === meshKey);
      if (rec) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 4.5);
        const mats = Array.isArray(rec.originalMaterials)
          ? rec.originalMaterials
          : [rec.originalMaterials];
        for (const m of mats) setMaterialHighlightPulse(m, pulse);
      }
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
      // Optical Fresnel architectural peel: rim stays sharp & luminous while center stays crystal clear
      xrayBodyMat.uniforms.uStrength.value = 1.0 - currentXray * 0.42;
      xrayWheelMat.opacity = 0.78 - currentXray * 0.34;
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
        const posAttr = tetherGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < tetherCap; i++) {
          const rec = parts[i];
          if (!rec.mesh.visible) {
            posAttr.setXYZ(i * 2, 0, -100, 0);
            posAttr.setXYZ(i * 2 + 1, 0, -100, 0);
            continue;
          }
          // Exact world rest center -> exact live exploded world center
          posAttr.setXYZ(i * 2, rec.baseWorldPos.x, rec.baseWorldPos.y, rec.baseWorldPos.z);
          posAttr.setXYZ(
            i * 2 + 1,
            rec.baseWorldPos.x + rec.explodeWorldDelta.x * currentExplode,
            rec.baseWorldPos.y + rec.explodeWorldDelta.y * currentExplode,
            rec.baseWorldPos.z + rec.explodeWorldDelta.z * currentExplode,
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
          if (std.map && !sharedTextureSet.has(std.map)) std.map.dispose();
          if (std.normalMap && !sharedTextureSet.has(std.normalMap)) std.normalMap.dispose();
          if (std.roughnessMap && !sharedTextureSet.has(std.roughnessMap)) std.roughnessMap.dispose();
          if (std.metalnessMap && !sharedTextureSet.has(std.metalnessMap)) std.metalnessMap.dispose();
          if (std.aoMap && !sharedTextureSet.has(std.aoMap)) std.aoMap.dispose();
          if (std.emissiveMap && !sharedTextureSet.has(std.emissiveMap)) std.emissiveMap.dispose();
          if (std.bumpMap && !sharedTextureSet.has(std.bumpMap)) std.bumpMap.dispose();
          m.dispose();
          disposedMats.add(m);
        }
      }
    }
    for (const sm of spriteMaterials) sm.dispose();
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
    setClippingPlanes,
    setSelectedPart,
    update,
    setPartHidden,
    setIsolatedPart,
    getPartWorldBounds,
    dispose,
  };
}

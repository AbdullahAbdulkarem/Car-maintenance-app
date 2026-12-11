import * as THREE from 'three';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ExteriorFinish, VehicleInteractiveState } from '../domain/accentSpecs';
import {
  AutoRigCalibration,
  AutoRigReport,
  AutoRigRole,
  classifyVehicleMeshRole,
  DEFAULT_AUTO_RIG_CALIBRATION,
  detectVehicleOrientation,
  isArticulatedDoorRole,
  isArticulatedWheelRole,
  normalizeYawDeg,
  YawOffsetDeg,
} from '../domain/autoRigLogic';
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

export type CustomGlbSource =
  | File
  | { url: string; fileName: string; isBundledCar?: boolean }
  | { buffer: ArrayBuffer; fileName: string; isSavedVault?: boolean };

interface ExplodablePartRecord {
  mesh: THREE.Mesh;
  info: CustomPartInfo;
  isWheelOrTire: boolean;
  restParent: THREE.Object3D;
  restLocalMatrix: THREE.Matrix4;
  restLocalPos: THREE.Vector3;
  explodeLocalDelta: THREE.Vector3;
  explodeWorldDelta: THREE.Vector3;
  originalMaterials: THREE.Material | THREE.Material[];
  baseWorldPos: THREE.Vector3;
  volumeScore: number;
}

interface WheelRigNode {
  steerPivot: THREE.Group;
  spinPivot: THREE.Group;
  isFront: boolean;
}

interface RigPivots {
  hood: THREE.Group | null;
  trunk: THREE.Group | null;
  doorFL: THREE.Group | null;
  doorFR: THREE.Group | null;
  doorRL: THREE.Group | null;
  doorRR: THREE.Group | null;
  frontBumper: THREE.Group | null;
  rearBumper: THREE.Group | null;
  frontBumperRestZ: number;
  rearBumperRestZ: number;
  wheels: WheelRigNode[];
  allRuntimeGroups: THREE.Group[];
}

export interface CustomGlbHandle {
  root: THREE.Group;
  isBundledCar: boolean;
  isVehicle: boolean;
  summary: CustomModelSummary;
  interactiveMeshes: THREE.Object3D[];
  applyPaint: (finish: ExteriorFinish) => void;
  applyLights: (headlightsOn: boolean, hazardsOn?: boolean, elapsedSec?: number) => void;
  setClippingPlanes: (planes: THREE.Plane[]) => void;
  setSelectedPart: (meshKey: string | null, elapsedSec: number) => void;
  setYawOffsetDeg: (deg: YawOffsetDeg) => CustomModelSummary;
  setMeshRole: (meshKey: string, role: AutoRigRole) => CustomModelSummary;
  update: (
    vehicleState: VehicleInteractiveState,
    effectiveXray: number,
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
 * Loads and automatically rigs any studio .GLB or .GLTF vehicle model:
 * - Supports uncompressed & Draco-compressed .GLB files (local File, IndexedDB ArrayBuffer, or bundled URL)
 * - Auto-detects car orientation (+Z nose), normalizes to 4.385m 2020 Hyundai Accent GCC scale on Y = 0
 * - Auto-rigs articulated Hood, 4 Doors, Trunk, Front/Rear Bumpers, 4 Spinning Wheels + Front Steering Knuckles
 * - Auto-upgrades car paint to 2-layer MeshPhysicalMaterial clearcoat + flake normal map, plus live headlights/taillights/hazards
 * - Supports live role reassignment and yaw rotation without reloading the model
 */
export async function loadCustomGlbModel(
  source: CustomGlbSource,
  studioTextures?: CarTextureBundle,
  initialCalibration: AutoRigCalibration = DEFAULT_AUTO_RIG_CALIBRATION,
): Promise<CustomGlbHandle> {
  const isFile = source instanceof File;
  const isBuffer = !isFile && 'buffer' in source;
  const fileName = isFile ? source.name : source.fileName;
  const isBundledCar = !isFile && 'url' in source && Boolean(source.isBundledCar);

  const loader = new GLTFLoader();
  const draco = new DRACOLoader();
  draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
  loader.setDRACOLoader(draco);

  let gltfScene: THREE.Group;
  try {
    if (isBuffer) {
      const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
        loader.parse(
          source.buffer.slice(0),
          '',
          (res) => resolve(res),
          (err) => reject(err instanceof Error ? err : new Error(String(err))),
        );
      });
      gltfScene = gltf.scene;
    } else {
      const loadUrl = isFile ? URL.createObjectURL(source) : source.url;
      try {
        const gltf = await loader.loadAsync(loadUrl);
        gltfScene = gltf.scene;
      } finally {
        if (isFile) URL.revokeObjectURL(loadUrl);
      }
    }
  } finally {
    draco.dispose();
  }

  const root = new THREE.Group();
  root.name = `AutoRiggedModel:${fileName}`;

  const yawGroup = new THREE.Group();
  yawGroup.name = 'AutoRig_YawFrame';
  root.add(yawGroup);

  const modelWrapper = new THREE.Group();
  modelWrapper.name = 'AutoRig_NormalizedShell';
  modelWrapper.add(gltfScene);
  yawGroup.add(modelWrapper);

  // 1. Measure raw bounding box, auto-detect vehicle orientation, normalize to 4.385m resting on Y = 0
  gltfScene.updateMatrixWorld(true);
  _tmpBox.setFromObject(gltfScene);
  _tmpBox.getSize(_tmpSize);
  _tmpBox.getCenter(_tmpCenter);

  const { isVehicle, autoYawDeg } = detectVehicleOrientation({
    x: _tmpSize.x,
    y: _tmpSize.y,
    z: _tmpSize.z,
  });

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

  let userYawOffsetDeg: YawOffsetDeg = normalizeYawDeg(initialCalibration.yawOffsetDeg);
  const roleOverrides: Record<string, AutoRigRole> = { ...initialCalibration.roleOverrides };

  const applyYawTransform = () => {
    const totalDeg = normalizeYawDeg(autoYawDeg + userYawOffsetDeg);
    yawGroup.rotation.set(0, THREE.MathUtils.degToRad(totalDeg), 0);
    root.updateMatrixWorld(true);
  };
  applyYawTransform();

  // Collect all individual meshes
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

  const holoMat = new THREE.MeshBasicMaterial({
    color: 0x93c5fd,
    wireframe: true,
    transparent: true,
    opacity: 0.36,
  });
  const xrayBodyMat = createFresnelXrayMaterial(0x88b4dc, 0xe2f3ff);
  const xrayWheelMat = new THREE.MeshStandardMaterial({
    color: 0x333a45,
    metalness: 0.35,
    roughness: 0.52,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });

  // Compute full normalized vehicle bounds (after orientation)
  const normBox = new THREE.Box3().setFromObject(yawGroup);
  const normSize = normBox.getSize(new THREE.Vector3());
  const normCenter = normBox.getCenter(new THREE.Vector3());
  const normSphere = normBox.getBoundingSphere(new THREE.Sphere());
  const modelRadius = Math.max(normSphere.radius, 0.4);

  const ensurePhysicalPaintMaterial = (
    m: THREE.Material,
    hasUv: boolean,
  ): THREE.Material => {
    if (m instanceof THREE.MeshPhysicalMaterial) {
      paintMaterials.add(m);
      allOriginalMaterials.add(m);
      return m;
    }
    if (!(m instanceof THREE.MeshStandardMaterial)) {
      allOriginalMaterials.add(m);
      return m;
    }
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
      if (studioTextures?.paintFlakeNormal && hasUv) {
        phys.normalMap = studioTextures.paintFlakeNormal;
        phys.normalScale = new THREE.Vector2(0.055, 0.055);
      }
      upgradedMatMap.set(m, phys);
      m.dispose();
    }
    paintMaterials.add(phys);
    allOriginalMaterials.add(phys);
    return phys;
  };

  // First pass: register meshes, measure bounds, upgrade PBR materials, and classify roles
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

    _tmpBox.setFromObject(mesh);
    _tmpBox.getSize(_tmpSize);
    _tmpBox.getCenter(_tmpCenter);

    const primaryRawMat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const rawMatName = (primaryRawMat && primaryRawMat.name) || '';

    const normMeshCenter = {
      x: normSize.x > 1e-4 ? ((_tmpCenter.x - normCenter.x) / (normSize.x * 0.5)) : 0,
      y: normSize.y > 1e-4 ? (_tmpCenter.y - normBox.min.y) / normSize.y : 0.5,
      z: normSize.z > 1e-4 ? ((_tmpCenter.z - normCenter.z) / (normSize.z * 0.5)) : 0,
    };
    const normMeshSize = {
      x: normSize.x > 1e-4 ? _tmpSize.x / normSize.x : 0,
      y: normSize.y > 1e-4 ? _tmpSize.y / normSize.y : 0,
      z: normSize.z > 1e-4 ? _tmpSize.z / normSize.z : 0,
    };

    const autoDetectedRole = classifyVehicleMeshRole(
      {
        rawName,
        materialName: rawMatName,
        normCenter: normMeshCenter,
        normSize: normMeshSize,
      },
      isVehicle,
    );
    const effectiveRole: AutoRigRole = roleOverrides[meshKey] ?? autoDetectedRole;

    const upgradeMaterial = (m: THREE.Material): THREE.Material => {
      if (!(m instanceof THREE.MeshStandardMaterial)) {
        allOriginalMaterials.add(m);
        return m;
      }

      const mLower = `${m.name || ''} ${rawName}`.toLowerCase();
      const isCarPaint =
        effectiveRole === 'paint-body' ||
        /carpaint_mainbody|carpaint_highlights|mainbody|car_paint|carpaint|body_paint|exterior_paint/.test(
          mLower,
        ) ||
        ((effectiveRole === 'hood' ||
          effectiveRole === 'trunk' ||
          isArticulatedDoorRole(effectiveRole) ||
          effectiveRole === 'front-bumper' ||
          effectiveRole === 'rear-bumper') &&
          !/black|trim|plastic|rubber|glass|chrome|grill|matte|interior/i.test(mLower));

      if (isCarPaint) {
        return ensurePhysicalPaintMaterial(m, Boolean(mesh.geometry.attributes.uv));
      }

      if (/chrome|mirror/.test(mLower)) {
        m.envMapIntensity = 1.65;
        m.metalness = Math.max(m.metalness, 0.94);
        m.roughness = Math.min(m.roughness, 0.1);
      } else if (effectiveRole === 'glass' || /glass/.test(mLower)) {
        m.envMapIntensity = 1.45;
      } else {
        m.envMapIntensity = Math.max(0.9, Math.min(1.25, m.envMapIntensity || 1.05));
      }

      if (effectiveRole === 'headlight' || /headlight_reflector|fog_on|lamp_glow/.test(mLower)) {
        headlightMaterials.add(m);
      } else if (effectiveRole === 'taillight' || /redglass/.test(mLower)) {
        taillightMaterials.add(m);
      } else if (
        effectiveRole === 'hazard' ||
        /orange_bulb|indicator|turn_signal|blinker/.test(mLower)
      ) {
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
        if (m.bumpMap) m.needsUpdate = true;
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
      rigRole: effectiveRole,
      autoDetectedRole,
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

    const isWheelOrTire =
      isArticulatedWheelRole(effectiveRole) ||
      /wheel|tyre|tire|rim|alloy|brake|caliper/i.test(`${rawName} ${materialName}`);

    parts.push({
      mesh,
      info,
      isWheelOrTire,
      restParent: mesh.parent ?? modelWrapper,
      restLocalMatrix: mesh.matrix.clone(),
      restLocalPos: mesh.position.clone(),
      explodeLocalDelta: new THREE.Vector3(),
      explodeWorldDelta: new THREE.Vector3(),
      originalMaterials: mesh.material,
      baseWorldPos: _tmpCenter.clone(),
      volumeScore: _tmpSize.x * _tmpSize.y * _tmpSize.z,
    });
  });

  // Fallback paint detection: if a generic uploaded car .GLB had zero named paint materials,
  // auto-upgrade the largest non-wheel/non-glass exterior mesh material so factory paint swatches work!
  if (isVehicle && paintMaterials.size === 0 && parts.length > 0) {
    const candidate = parts
      .filter(
        (p) =>
          !p.isWheelOrTire &&
          p.info.rigRole !== 'glass' &&
          p.info.rigRole !== 'headlight' &&
          p.info.rigRole !== 'taillight' &&
          !/tire|tyre|glass|interior|seat|floor|underbody|shadow/i.test(
            `${p.info.rawName} ${p.info.materialName}`,
          ),
      )
      .sort((a, b) => b.volumeScore - a.volumeScore)[0];
    if (candidate) {
      const m = candidate.mesh.material;
      if (Array.isArray(m)) {
        candidate.mesh.material = m.map((mat) =>
          ensurePhysicalPaintMaterial(mat, Boolean(candidate.mesh.geometry.attributes.uv)),
        );
      } else if (m) {
        candidate.mesh.material = ensurePhysicalPaintMaterial(
          m,
          Boolean(candidate.mesh.geometry.attributes.uv),
        );
      }
      candidate.originalMaterials = candidate.mesh.material;
      if (candidate.info.rigRole === 'fixed') {
        candidate.info.rigRole = 'paint-body';
        candidate.info.autoDetectedRole = 'paint-body';
      }
    }
  }

  // Articulated rig pivot state
  let rigPivots: RigPivots = {
    hood: null,
    trunk: null,
    doorFL: null,
    doorFR: null,
    doorRL: null,
    doorRR: null,
    frontBumper: null,
    rearBumper: null,
    frontBumperRestZ: 0,
    rearBumperRestZ: 0,
    wheels: [],
    allRuntimeGroups: [],
  };

  let latestPaintFinish: ExteriorFinish | null = null;
  let activeClipPlanes: THREE.Plane[] = [];

  const summary: CustomModelSummary = {
    fileName,
    partCount: parts.length,
    totalTriangles,
    matchedPartsCount,
    scaleFactor,
    parts: partInfos,
    autoRigReport: {
      isVehicle,
      hasArticulatedHood: false,
      detectedHoodCount: 0,
      detectedDoorCount: 0,
      detectedTrunkCount: 0,
      detectedWheelCount: 0,
      detectedBumperCount: 0,
      detectedPaintCount: paintMaterials.size,
      detectedLightCount: headlightMaterials.size + taillightMaterials.size + hazardMaterials.size,
      autoYawDeg,
    },
  };

  // Rebuilds all articulated hinge pivots, wheel hubs, and Stark explode vectors cleanly in place!
  const rebuildAutoRigPivots = () => {
    // 1. Restore every mesh to its exact rest parent & rest local transform
    for (const rec of parts) {
      if (rec.mesh.parent !== rec.restParent) {
        rec.restParent.add(rec.mesh);
      }
      rec.mesh.matrix.copy(rec.restLocalMatrix);
      rec.mesh.matrix.decompose(rec.mesh.position, rec.mesh.quaternion, rec.mesh.scale);
      rec.mesh.updateMatrix();
    }
    for (const grp of rigPivots.allRuntimeGroups) {
      grp.parent?.remove(grp);
    }

    rigPivots = {
      hood: null,
      trunk: null,
      doorFL: null,
      doorFR: null,
      doorRL: null,
      doorRR: null,
      frontBumper: null,
      rearBumper: null,
      frontBumperRestZ: 0,
      rearBumperRestZ: 0,
      wheels: [],
      allRuntimeGroups: [],
    };

    applyYawTransform();

    // Group meshes by rig role
    const byRole = new Map<AutoRigRole, ExplodablePartRecord[]>();
    for (const rec of parts) {
      const list = byRole.get(rec.info.rigRole) ?? [];
      list.push(rec);
      byRole.set(rec.info.rigRole, list);
      rec.isWheelOrTire =
        isArticulatedWheelRole(rec.info.rigRole) ||
        /wheel|tyre|tire|rim|alloy|brake|caliper/i.test(`${rec.info.rawName} ${rec.info.materialName}`);
    }

    const computeGroupWorldBox = (recs: ExplodablePartRecord[]): THREE.Box3 => {
      const box = new THREE.Box3();
      for (const r of recs) {
        box.expandByObject(r.mesh);
      }
      return box;
    };

    // Helper: create a hinge pivot in root world space and attach all role meshes preserving exact pose!
    const buildHingeGroup = (
      name: string,
      pivotWorldPos: THREE.Vector3,
      recs: ExplodablePartRecord[],
    ): THREE.Group => {
      const grp = new THREE.Group();
      grp.name = name;
      grp.position.copy(pivotWorldPos);
      root.add(grp);
      root.updateMatrixWorld(true);
      for (const r of recs) {
        grp.attach(r.mesh);
      }
      rigPivots.allRuntimeGroups.push(grp);
      return grp;
    };

    // Hood hinge: rear-top edge (windshield cowl) so rotation.x opens smoothly upward
    const hoodRecs = byRole.get('hood') ?? [];
    if (hoodRecs.length > 0) {
      const b = computeGroupWorldBox(hoodRecs);
      const c = b.getCenter(new THREE.Vector3());
      rigPivots.hood = buildHingeGroup(
        'AutoRig_HoodPivot',
        new THREE.Vector3(c.x, b.max.y, b.min.z),
        hoodRecs,
      );
    }

    // Trunk hinge: front-top edge (below rear backlight) so rotation.x opens upward
    const trunkRecs = byRole.get('trunk') ?? [];
    if (trunkRecs.length > 0) {
      const b = computeGroupWorldBox(trunkRecs);
      const c = b.getCenter(new THREE.Vector3());
      rigPivots.trunk = buildHingeGroup(
        'AutoRig_TrunkPivot',
        new THREE.Vector3(c.x, b.max.y, b.max.z),
        trunkRecs,
      );
    }

    // 4 Doors: hinge on forward outer edge (A-pillar / B-pillar)
    const setupDoor = (role: AutoRigRole, name: string, isLeft: boolean): THREE.Group | null => {
      const recs = byRole.get(role) ?? [];
      if (recs.length === 0) return null;
      const b = computeGroupWorldBox(recs);
      const c = b.getCenter(new THREE.Vector3());
      return buildHingeGroup(
        name,
        new THREE.Vector3(isLeft ? b.max.x : b.min.x, c.y, b.max.z),
        recs,
      );
    };
    rigPivots.doorFL = setupDoor('door-fl', 'AutoRig_DoorFL', true);
    rigPivots.doorFR = setupDoor('door-fr', 'AutoRig_DoorFR', false);
    rigPivots.doorRL = setupDoor('door-rl', 'AutoRig_DoorRL', true);
    rigPivots.doorRR = setupDoor('door-rr', 'AutoRig_DoorRR', false);

    // Front & Rear Bumpers: slide cleanly forward / backward
    const fbRecs = byRole.get('front-bumper') ?? [];
    if (fbRecs.length > 0) {
      const c = computeGroupWorldBox(fbRecs).getCenter(new THREE.Vector3());
      rigPivots.frontBumper = buildHingeGroup('AutoRig_FrontBumper', c, fbRecs);
      rigPivots.frontBumperRestZ = c.z;
    }
    const rbRecs = byRole.get('rear-bumper') ?? [];
    if (rbRecs.length > 0) {
      const c = computeGroupWorldBox(rbRecs).getCenter(new THREE.Vector3());
      rigPivots.rearBumper = buildHingeGroup('AutoRig_RearBumper', c, rbRecs);
      rigPivots.rearBumperRestZ = c.z;
    }

    // 4 Wheel Spin Hubs + 2 Front Steering Knuckles
    const wheelConfigs: Array<{ role: AutoRigRole; name: string; isFront: boolean }> = [
      { role: 'wheel-fl', name: 'AutoRig_WheelFL', isFront: true },
      { role: 'wheel-fr', name: 'AutoRig_WheelFR', isFront: true },
      { role: 'wheel-rl', name: 'AutoRig_WheelRL', isFront: false },
      { role: 'wheel-rr', name: 'AutoRig_WheelRR', isFront: false },
    ];
    for (const wc of wheelConfigs) {
      const recs = byRole.get(wc.role) ?? [];
      if (recs.length === 0) continue;
      const c = computeGroupWorldBox(recs).getCenter(new THREE.Vector3());
      const steerPivot = new THREE.Group();
      steerPivot.name = `${wc.name}_Steer`;
      steerPivot.position.copy(c);
      root.add(steerPivot);

      const spinPivot = new THREE.Group();
      spinPivot.name = `${wc.name}_Spin`;
      steerPivot.add(spinPivot);
      root.updateMatrixWorld(true);

      for (const r of recs) {
        spinPivot.attach(r.mesh);
      }
      rigPivots.allRuntimeGroups.push(steerPivot);
      rigPivots.wheels.push({ steerPivot, spinPivot, isFront: wc.isFront });
    }

    // Recompute exact Stark explode local/world deltas relative to each mesh's current pivot parent!
    root.updateMatrixWorld(true);
    const fullBox = new THREE.Box3().setFromObject(root);
    const fullCenter = fullBox.getCenter(new THREE.Vector3());
    const fullRadius = Math.max(fullBox.getBoundingSphere(new THREE.Sphere()).radius, 0.4);

    parts.forEach((rec, idx) => {
      _tmpBox.setFromObject(rec.mesh);
      _tmpBox.getCenter(_tmpCenter);
      rec.baseWorldPos.copy(_tmpCenter);
      rec.restLocalPos.copy(rec.mesh.position);

      const worldDelta = computeStarkExplodeVector(
        { x: _tmpCenter.x, y: _tmpCenter.y, z: _tmpCenter.z },
        { x: fullCenter.x, y: fullCenter.y, z: fullCenter.z },
        fullRadius,
        idx,
        parts.length,
      );
      rec.explodeWorldDelta.set(worldDelta.x, worldDelta.y, worldDelta.z);

      const parent = rec.mesh.parent ?? root;
      _tmpParentInv.copy(parent.matrixWorld).invert();
      _tmpLocalDelta
        .set(worldDelta.x, worldDelta.y, worldDelta.z)
        .transformDirection(_tmpParentInv);
      const parentScale = new THREE.Vector3();
      parent.getWorldScale(parentScale);
      const sx = Math.abs(parentScale.x) > 1e-4 ? parentScale.x : 1;
      const sy = Math.abs(parentScale.y) > 1e-4 ? parentScale.y : 1;
      const sz = Math.abs(parentScale.z) > 1e-4 ? parentScale.z : 1;
      const worldLen = Math.hypot(worldDelta.x, worldDelta.y, worldDelta.z);
      rec.explodeLocalDelta.set(
        (_tmpLocalDelta.x * worldLen) / sx,
        (_tmpLocalDelta.y * worldLen) / sy,
        (_tmpLocalDelta.z * worldLen) / sz,
      );
    });

    // Update Auto-Rig Report summary
    const doorCount =
      (rigPivots.doorFL ? 1 : 0) +
      (rigPivots.doorFR ? 1 : 0) +
      (rigPivots.doorRL ? 1 : 0) +
      (rigPivots.doorRR ? 1 : 0);
    const bumperCount = (rigPivots.frontBumper ? 1 : 0) + (rigPivots.rearBumper ? 1 : 0);

    summary.autoRigReport = {
      isVehicle,
      hasArticulatedHood: rigPivots.hood !== null,
      detectedHoodCount: hoodRecs.length,
      detectedDoorCount: doorCount,
      detectedTrunkCount: trunkRecs.length,
      detectedWheelCount: rigPivots.wheels.length,
      detectedBumperCount: bumperCount,
      detectedPaintCount: paintMaterials.size,
      detectedLightCount: headlightMaterials.size + taillightMaterials.size + hazardMaterials.size,
      autoYawDeg,
    };
  };

  rebuildAutoRigPivots();

  // Lightweight additive headlight & taillight glow sprites (shine on all mobile tiers)
  const glowSpritesGroup = new THREE.Group();
  const headlightGlowSprites: THREE.Sprite[] = [];
  const taillightGlowSprites: THREE.Sprite[] = [];
  const spriteMaterials: THREE.SpriteMaterial[] = [];

  if (isVehicle && studioTextures?.lightGlowSprite) {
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

  // Architectural Stark explode tether lines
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

  // Damped kinematic state for smooth panel actuation
  let currentExplode = 0;
  let currentXray = 0;
  let currentHood = 0;
  let currentDoors = 0;
  let currentTrunk = 0;
  let currentFrontBumper = 0;
  let currentRearBumper = 0;
  let currentSteerRad = 0;
  let wheelSpinRad = 0;
  let activeVisualMode: 'normal' | 'holo' | 'xray' = 'normal';
  let isolatedKey: string | null = null;
  let activeHighlightedKey: string | null = null;

  const applyPaint = (finish: ExteriorFinish) => {
    latestPaintFinish = finish;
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
    activeClipPlanes = planes;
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

  const setYawOffsetDeg = (deg: YawOffsetDeg): CustomModelSummary => {
    userYawOffsetDeg = normalizeYawDeg(deg);
    rebuildAutoRigPivots();
    return { ...summary, parts: [...partInfos], autoRigReport: { ...summary.autoRigReport } };
  };

  const setMeshRole = (meshKey: string, role: AutoRigRole): CustomModelSummary => {
    const rec = parts.find((p) => p.info.meshKey === meshKey);
    if (!rec) return summary;

    roleOverrides[meshKey] = role;
    rec.info.rigRole = role;

    // Live material reclassification if user assigns Paint / Headlight / Taillight / Hazard
    const mats = Array.isArray(rec.originalMaterials)
      ? rec.originalMaterials
      : [rec.originalMaterials];

    if (role === 'paint-body') {
      const upgraded = mats.map((m) =>
        ensurePhysicalPaintMaterial(m, Boolean(rec.mesh.geometry.attributes.uv)),
      );
      rec.originalMaterials = Array.isArray(rec.originalMaterials) ? upgraded : upgraded[0];
      if (activeVisualMode === 'normal') {
        rec.mesh.material = rec.originalMaterials;
      }
      if (latestPaintFinish) applyPaint(latestPaintFinish);
    } else if (role === 'headlight') {
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial) headlightMaterials.add(m);
      }
    } else if (role === 'taillight') {
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial) taillightMaterials.add(m);
      }
    } else if (role === 'hazard') {
      for (const m of mats) {
        if (m instanceof THREE.MeshStandardMaterial) hazardMaterials.add(m);
      }
    }

    setClippingPlanes(activeClipPlanes);
    rebuildAutoRigPivots();
    return { ...summary, parts: [...partInfos], autoRigReport: { ...summary.autoRigReport } };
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
    vehicleState: VehicleInteractiveState,
    effectiveXray: number,
    dt: number,
  ): boolean => {
    let moving = false;

    const clampedXrayTarget = Math.max(0, Math.min(1, effectiveXray));
    const nextXray = dampValue(currentXray, clampedXrayTarget, 7.5, dt);
    if (Math.abs(nextXray - currentXray) > 0.001) moving = true;
    currentXray = Math.abs(clampedXrayTarget - nextXray) < 0.002 ? clampedXrayTarget : nextXray;

    const nextMode: 'normal' | 'holo' | 'xray' = vehicleState.hologramMode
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
      xrayBodyMat.uniforms.uStrength.value = 1.0 - currentXray * 0.42;
      xrayWheelMat.opacity = 0.78 - currentXray * 0.34;
    }

    // 1. Articulated Panel Hinges (Hood, Doors, Trunk, Front & Rear Bumpers)
    const dampPanel = (curr: number, target: number): number => {
      const next = dampValue(curr, target, 7.2, dt);
      if (Math.abs(next - curr) > 0.0008) moving = true;
      return Math.abs(target - next) < 0.001 ? target : next;
    };

    currentHood = dampPanel(currentHood, vehicleState.hoodOpen ? 1 : 0);
    currentDoors = dampPanel(currentDoors, vehicleState.doorsOpen ? 1 : 0);
    currentTrunk = dampPanel(currentTrunk, vehicleState.trunkOpen ? 1 : 0);
    currentFrontBumper = dampPanel(currentFrontBumper, vehicleState.frontBumperOpen ? 1 : 0);
    currentRearBumper = dampPanel(currentRearBumper, vehicleState.rearBumperOpen ? 1 : 0);

    if (rigPivots.hood) {
      rigPivots.hood.rotation.x = -currentHood * 0.92;
    }
    if (rigPivots.trunk) {
      rigPivots.trunk.rotation.x = currentTrunk * 0.94;
    }
    if (rigPivots.doorFL) rigPivots.doorFL.rotation.y = -currentDoors * 1.02;
    if (rigPivots.doorRL) rigPivots.doorRL.rotation.y = -currentDoors * 0.96;
    if (rigPivots.doorFR) rigPivots.doorFR.rotation.y = currentDoors * 1.02;
    if (rigPivots.doorRR) rigPivots.doorRR.rotation.y = currentDoors * 0.96;
    if (rigPivots.frontBumper) {
      rigPivots.frontBumper.position.z = rigPivots.frontBumperRestZ + currentFrontBumper * 0.48;
    }
    if (rigPivots.rearBumper) {
      rigPivots.rearBumper.position.z = rigPivots.rearBumperRestZ - currentRearBumper * 0.48;
    }

    // 2. Articulated Front Steering Knuckles + Wheel Spin Hubs
    const targetSteerRad = THREE.MathUtils.degToRad(vehicleState.steerAngleDeg);
    const nextSteer = dampValue(currentSteerRad, targetSteerRad, 9.0, dt);
    if (Math.abs(nextSteer - currentSteerRad) > 0.0008) moving = true;
    currentSteerRad = Math.abs(targetSteerRad - nextSteer) < 0.001 ? targetSteerRad : nextSteer;

    const shouldSpin =
      rigPivots.wheels.length > 0 &&
      (vehicleState.wheelSpin || (vehicleState.engineRunning && vehicleState.gearPosition !== 'P'));
    if (shouldSpin) {
      const dir = vehicleState.gearPosition === 'R' ? -1 : 1;
      const rpmFactor = vehicleState.engineRunning
        ? Math.max(0.35, (vehicleState.engineRpmTarget || 900) / 1400)
        : 0.72;
      wheelSpinRad += dir * rpmFactor * 4.2 * dt;
      moving = true;
    }

    for (const w of rigPivots.wheels) {
      if (w.isFront) {
        w.steerPivot.rotation.y = currentSteerRad;
      }
      w.spinPivot.rotation.x = wheelSpinRad;
    }

    // 3. Stark Explode & Architectural Tethers
    const explodeTarget = vehicleState.starkExplode;
    const nextExplode = dampValue(currentExplode, explodeTarget, 6.2, dt);
    if (Math.abs(nextExplode - currentExplode) > 0.0008) moving = true;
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
    isVehicle,
    summary,
    interactiveMeshes,
    applyPaint,
    applyLights,
    setClippingPlanes,
    setSelectedPart,
    setYawOffsetDeg,
    setMeshRole,
    update,
    setPartHidden,
    setIsolatedPart,
    getPartWorldBounds,
    dispose,
  };
}

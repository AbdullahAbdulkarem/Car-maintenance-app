import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { VehicleInteractiveState } from '../domain/accentSpecs';
import { InteractivePartId } from '../domain/interactiveComponents';
import { dampValue } from '../domain/studioLogic';
import { createFresnelXrayMaterial, setMaterialHighlightPulse } from './cadHelpers';
import { CarTextureBundle } from './carTextures';
import cadEngineDataRaw from './cadEngineData.json';

interface CadKinEntry {
  t: 'crank' | 'belt' | 'spin' | 'chain' | 'cam' | 'valve' | 'spring' | 'piston' | 'rod';
  axis?: [number, number];
  ratio?: number;
  kind?: 'in' | 'ex';
  cyl?: number;
  seat?: [number, number, number];
  free?: number;
}

interface CadBone {
  id: string;
  unit: string;
  mat: string;
  layer: number;
  ex: Array<[number, number, number, number]>;
  kin: CadKinEntry | null;
  shell: boolean;
}

interface CadEngineData {
  kin: {
    cr: number;
    rod: number;
    ch: number;
    deck: number;
    bore: number;
    roof: number;
    cylX: [number, number, number, number];
    phase: [number, number, number, number];
    fireAt: [number, number, number, number];
    firingOrder: [number, number, number, number];
    camY: number;
    camZ: number;
    axis: {
      in: [number, number, number];
      ex: [number, number, number];
    };
    inOpen: [number, number];
    exOpen: [number, number];
    lift: number;
    plugY: number;
  };
  palette: Record<string, { c: string; r: number; m: number }>;
  bones: CadBone[];
}

const CAD_DATA = cadEngineDataRaw as unknown as CadEngineData;
const KIN = CAD_DATA.kin;

export const CAD_ENGINE_MODEL_URL = '/models/smartstream-engine.glb';

export interface CadEngineHandle {
  root: THREE.Group;
  interactiveMeshes: THREE.Mesh[];
  update: (
    state: VehicleInteractiveState,
    dt: number,
    elapsed: number,
    allowIdleHover: boolean,
  ) => boolean;
  setClippingPlanes: (planes: THREE.Plane[]) => void;
  setHologram: (enabled: boolean) => void;
  setSelectedPart: (partId: InteractivePartId | null, elapsedSec: number) => void;
  setIsolatedPart: (partId: InteractivePartId | null) => void;
  getPartWorldBounds: (partId: InteractivePartId) => { center: THREE.Vector3; radius: number } | null;
  dispose: () => void;
}

/**
 * Maps each of the 61 precision CAD engine sub-units to the corresponding
 * 2020 Hyundai Accent SE OEM InteractivePartId for inspection & pricing.
 */
const UNIT_TO_PART_ID: Record<string, InteractivePartId> = {
  // Upper valvetrain & ignition
  valve_cover: 'valve-cover',
  oil_cap: 'oil-filler-cap',
  ignition_coils: 'ignition-coils',
  spark_plugs: 'ignition-coils',
  cam_sensor: 'camshafts-timing',
  // Camshafts & timing drive
  intake_cam: 'camshafts-timing',
  exhaust_cam: 'camshafts-timing',
  cam_caps: 'camshafts-timing',
  timing_chain: 'camshafts-timing',
  cam_sprockets: 'camshafts-timing',
  crank_sprocket: 'camshafts-timing',
  chain_tensioner: 'camshafts-timing',
  chain_guide: 'camshafts-timing',
  timing_cover: 'camshafts-timing',
  // Cylinder head & 16-valve assembly
  head: 'cylinder-head',
  head_gasket: 'cylinder-head',
  head_bolts: 'cylinder-head',
  tappets: 'cylinder-head',
  retainers: 'cylinder-head',
  valve_springs: 'cylinder-head',
  intake_valves: 'cylinder-head',
  exhaust_valves: 'cylinder-head',
  // Reciprocating pistons & rods
  pistons: 'pistons-rods',
  comp_rings: 'pistons-rods',
  oil_rings: 'pistons-rods',
  piston_pins: 'pistons-rods',
  rods: 'pistons-rods',
  rod_caps: 'pistons-rods',
  rod_bearings: 'pistons-rods',
  // Crankshaft & flywheel
  crankshaft: 'crankshaft-assembly',
  main_bearings: 'crankshaft-assembly',
  main_caps: 'crankshaft-assembly',
  flywheel: 'crankshaft-assembly',
  crank_sensor: 'crankshaft-assembly',
  starter: 'crankshaft-assembly',
  // Engine block core & cooling/exhaust
  block: 'engine-block-core',
  knock_sensor: 'engine-block-core',
  exhaust_manifold: 'engine-block-core',
  cat: 'engine-block-core',
  o2_sensor: 'engine-block-core',
  thermostat_housing: 'coolant-reservoir',
  thermostat: 'coolant-reservoir',
  coolant_sensor: 'coolant-reservoir',
  water_pump: 'serpentine-belt',
  // Oil pan, pump, filter & dipstick
  oil_pan: 'oil-sump-pan',
  drain_plug: 'oil-sump-pan',
  oil_pump: 'oil-sump-pan',
  oil_pickup: 'oil-sump-pan',
  oil_filter: 'oil-sump-pan',
  oil_pressure_switch: 'oil-sump-pan',
  dipstick: 'oil-dipstick',
  // Fuel & intake
  fuel_rail: 'fuel-rail',
  injectors: 'fuel-rail',
  intake_manifold: 'fuel-rail',
  throttle_body: 'air-filter-box',
  // Accessory serpentine belt drive
  crank_pulley: 'serpentine-belt',
  belt: 'serpentine-belt',
  belt_tensioner: 'serpentine-belt',
  idler_pulley: 'serpentine-belt',
  alternator: 'serpentine-belt',
  ac_compressor: 'serpentine-belt',
};

const CAD_LABEL_OVERRIDES: Record<string, string> = {
  block: 'Cast Aluminum Engine Block',
  head: '16-Valve DOHC Cylinder Head',
  head_gasket: 'Multi-Layer Steel Head Gasket',
  head_bolts: 'Cylinder Head Torque Bolts',
  valve_cover: 'Smartstream DOHC Valve Cover',
  valve_cover_bolts: 'Valve Cover Perimeter Bolts',
  oil_cap: 'SAE 0W-20 Oil Filler Cap',
  cam_in: 'Intake Camshaft (8 Lobes)',
  cam_ex: 'Exhaust Camshaft (8 Lobes)',
  cam_sprocket_in: 'Intake CVVT Cam Sprocket',
  cam_sprocket_ex: 'Exhaust CVVT Cam Sprocket',
  crank_sprocket: 'Crankshaft Timing Sprocket',
  chain: 'Steel Roller Timing Chain',
  chain_guide: 'Fixed Timing Chain Guide',
  timing_cover: 'Front Timing Chain Cover',
  crank: 'Forged Steel Crankshaft',
  crank_pulley: 'Harmonic Balancer Crank Pulley',
  flywheel: 'Ring-Gear Flywheel',
  oil_pan: 'Stamped Oil Sump Pan',
  drain_plug: 'Oil Drain Plug (17mm)',
  oil_pickup: 'Oil Sump Pickup Strainer',
  oil_pump: 'Gerotor Oil Pump',
  oil_filter: 'Spin-On Oil Filter',
  dipstick_tube: 'Oil Dipstick Guide Tube',
  dipstick_handle: 'Engine Oil Level Dipstick',
  intake_manifold: '4-Runner Intake Manifold',
  throttle_body: 'Electronic Throttle Body',
  fuel_rail: 'High-Pressure Fuel Rail',
  exhaust_manifold: '4-into-1 Exhaust Manifold',
  cat: 'Close-Coupled Catalytic Converter',
  o2_sensor: 'Upstream O₂ Lambda Sensor',
  belt: '6-Rib Serpentine Drive Belt',
  alt_housing: 'Alternator Cast Housing',
  alt_stator: 'Alternator Copper Stator',
  alt_pulley: 'Alternator Overrunning Pulley',
  ac_body: 'A/C Compressor Body',
  ac_clutch: 'A/C Electromagnetic Clutch',
  pump_body: 'Water Pump Housing',
  pump_pulley: 'Water Pump Pulley',
  starter_body: '12V Starter Motor',
  starter_solenoid: 'Starter Solenoid',
  thermostat_housing: 'Thermostat Coolant Neck',
  thermostat: 'Wax-Pellet Thermostat',
};

function formatCadPartLabel(boneId: string): string {
  if (CAD_LABEL_OVERRIDES[boneId]) return CAD_LABEL_OVERRIDES[boneId];
  const m = boneId.match(/^(piston|rod|rod_cap|pin|coil|plug|injector|main_cap)_(\d+)$/);
  if (m) {
    const map: Record<string, string> = {
      piston: 'Aluminum Piston',
      rod: 'Forged Connecting Rod',
      rod_cap: 'Connecting Rod Cap',
      pin: 'Wrist Pin',
      coil: 'Ignition Coil Pack',
      plug: 'Iridium Spark Plug',
      injector: 'Fuel Injector',
      main_cap: 'Main Bearing Cap',
    };
    return `${map[m[1]] ?? m[1]} #${m[2]}`;
  }
  const vm = boneId.match(/^(valve|spring|retainer|tappet)_(in|ex)_(\d)([ab])$/);
  if (vm) {
    const partMap: Record<string, string> = {
      valve: 'Poppet Valve',
      spring: 'Helical Valve Spring',
      retainer: 'Valve Spring Retainer',
      tappet: 'Bucket Tappet',
    };
    return `${vm[2] === 'in' ? 'Intake' : 'Exhaust'} ${partMap[vm[1]]} · Cyl #${vm[3]}`;
  }
  return boneId
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

const DEG_TO_RAD = Math.PI / 180;

function smoothstep(x: number): number {
  const t = x <= 0 ? 0 : x >= 1 ? 1 : x;
  return t * t * (3 - 2 * t);
}

function stageFactor(explodeLevel: number, stage: number): number {
  return smoothstep(explodeLevel - (stage - 1));
}

function pinY(cylIdx: number, thetaDeg: number): number {
  const a = (thetaDeg + KIN.phase[cylIdx]) * DEG_TO_RAD;
  const s = KIN.cr * Math.sin(a);
  return KIN.cr * Math.cos(a) + Math.sqrt(Math.max(1e-7, KIN.rod * KIN.rod - s * s));
}

const PIN_Y_ZERO: [number, number, number, number] = [
  pinY(0, 0),
  pinY(1, 0),
  pinY(2, 0),
  pinY(3, 0),
];

function valveLift(kind: 'in' | 'ex', cylIdx: number, thetaDeg: number): number {
  const localDeg = ((thetaDeg - KIN.fireAt[cylIdx]) % 720 + 720) % 720;
  const [startDeg, endDeg] = kind === 'in' ? KIN.inOpen : KIN.exOpen;
  if (localDeg <= startDeg || localDeg >= endDeg) return 0;
  const s = Math.sin(((localDeg - startDeg) / (endDeg - startDeg)) * Math.PI);
  return KIN.lift * s * s;
}

const VALVE_LIFT_ZERO_IN = [0, 1, 2, 3].map((c) => valveLift('in', c, 0));
const VALVE_LIFT_ZERO_EX = [0, 1, 2, 3].map((c) => valveLift('ex', c, 0));

/**
 * Loads the precision 211-piece OpenCascade/CadQuery 4-cylinder DOHC engine `.glb`,
 * applies automotive PBR materials paired with procedural bump/roughness maps, and
 * wires exact 4-stroke kinematics + 3-stage CAD teardown + live glass cutaway.
 */
export async function loadCadEngineModel(textures: CarTextureBundle): Promise<CadEngineHandle> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  const gltf = await loader.loadAsync(CAD_ENGINE_MODEL_URL);

  const root = new THREE.Group();
  root.name = 'RealCadSmartstreamEngine';

  const ownedGeometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];
  const interactiveMeshes: THREE.Mesh[] = [];
  const meshesByPartId = new Map<InteractivePartId, THREE.Mesh[]>();

  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMaterials.push(m);
    return m;
  };
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeometries.push(g);
    return g;
  };

  const iTex = textures.internals;

  // Build enhanced automotive PBR materials for all 38 CAD palette keys
  const paletteMats = new Map<string, THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial>();
  const cutawayShellMats = new Map<string, THREE.MeshPhysicalMaterial>();

  const CAST_KEYS = new Set([
    'block_iron',
    'cast_alu',
    'head_alu',
    'cover_alu',
    'pump_alu',
    'intake_alu',
    'cast_iron',
    'exhaust',
    'cat',
  ]);
  const MACHINED_KEYS = new Set([
    'steel',
    'polished',
    'forged',
    'piston',
    'ring',
    'bearing',
    'valve_in',
    'valve_ex',
    'plug_metal',
    'brass',
    'zinc',
    'spring',
  ]);
  const PLASTIC_KEYS = new Set(['coil', 'black_plastic', 'guide', 'injector', 'cap_yellow', 'starter_black']);

  // Authentic Hyundai Smartstream G4FM color tweaks (cast-aluminum block + satin anodized charcoal valve cover)
  const PALETTE_COLOR_OVERRIDES: Record<string, { c: string; r: number; m: number }> = {
    block_iron: { c: '#b8c1cb', r: 0.44, m: 0.84 }, // Smartstream G4FM uses a die-cast aluminum block
    cover_red: { c: '#232831', r: 0.4, m: 0.34 }, // Satin charcoal Hyundai Smartstream DOHC cover
    filter_blue: { c: '#002c5f', r: 0.28, m: 0.24 }, // Genuine Hyundai OEM navy-blue oil filter
  };

  for (const [key, baseSpec] of Object.entries(CAD_DATA.palette)) {
    const spec = PALETTE_COLOR_OVERRIDES[key] ?? baseSpec;
    const isClearcoat = key === 'cover_red' || key === 'filter_blue' || key === 'pan' || key === 'cap_yellow';

    const commonOpts: THREE.MeshStandardMaterialParameters = {
      color: new THREE.Color(spec.c),
      roughness: spec.r,
      metalness: spec.m,
      envMapIntensity: spec.m > 0.65 ? 1.45 : 1.05,
    };

    if (CAST_KEYS.has(key)) {
      commonOpts.bumpMap = textures.castAlumBump;
      commonOpts.bumpScale = key === 'exhaust' || key === 'cast_iron' ? 0.008 : 0.0045;
      commonOpts.roughnessMap = iTex.castAlumRoughness;
    } else if (MACHINED_KEYS.has(key)) {
      commonOpts.bumpMap = textures.brushedMetalBump;
      commonOpts.bumpScale = key === 'polished' || key === 'piston' ? 0.0018 : 0.0032;
    } else if (key === 'copper') {
      commonOpts.bumpMap = iTex.copperWindingBump;
      commonOpts.bumpScale = 0.006;
    } else if (key === 'rubber') {
      commonOpts.bumpMap = iTex.ribbedBeltBump;
      commonOpts.bumpScale = 0.006;
    } else if (PLASTIC_KEYS.has(key)) {
      commonOpts.bumpMap = iTex.moldedPlasticBump;
      commonOpts.bumpScale = 0.0035;
    }

    const mat = isClearcoat
      ? trackMat(
          new THREE.MeshPhysicalMaterial({
            ...commonOpts,
            clearcoat: key === 'filter_blue' ? 0.65 : 0.32,
            clearcoatRoughness: 0.24,
          }),
        )
      : trackMat(new THREE.MeshStandardMaterial(commonOpts));

    paletteMats.set(key, mat);
  }

  // Translucent architectural glass cutaway material per shell material key
  const getShellCutawayMat = (matKey: string): THREE.MeshPhysicalMaterial => {
    let cm = cutawayShellMats.get(matKey);
    if (!cm) {
      cm = trackMat(
        new THREE.MeshPhysicalMaterial({
          color: matKey === 'oil_pan' ? 0x3b485b : 0x9ec5e8,
          metalness: 0.12,
          roughness: 0.14,
          transparent: true,
          opacity: 0.17,
          depthWrite: false,
          envMapIntensity: 1.2,
          side: THREE.DoubleSide,
        }),
      );
      cutawayShellMats.set(matKey, cm);
    }
    return cm;
  };

  // Fresnel X-Ray material for Isolate/Ghost-Rest mode on the CAD engine
  const isolateGhostMat = trackMat(createFresnelXrayMaterial(0x7fb4e6, 0xe8f5ff));
  isolateGhostMat.uniforms.uStrength.value = 0.48;

  // Index GLB nodes by name
  const glbNodesByName = new Map<string, THREE.Object3D>();
  gltf.scene.traverse((obj) => {
    if (obj.name) {
      glbNodesByName.set(obj.name, obj);
    }
    const m = obj as THREE.Mesh;
    if (m.isMesh && m.geometry) {
      ownedGeometries.push(m.geometry);
    }
  });

  interface RigBone {
    bone: CadBone;
    holder: THREE.Group;
    meshes: THREE.Mesh[];
    baseMat: THREE.Material;
    cutawayMat: THREE.Material | null;
    partId: InteractivePartId;
    isValveCoverGroup: boolean;
    isDipstickHandle: boolean;
  }

  const rigBones: RigBone[] = [];
  const allCadMeshes = new Set<THREE.Mesh>();

  const engineAssembly = new THREE.Group();
  engineAssembly.name = 'CadEngineAssembly';
  root.add(engineAssembly);

  for (const bone of CAD_DATA.bones) {
    const node = glbNodesByName.get(bone.id);
    if (!node) continue;

    const holder = new THREE.Group();
    holder.name = `cad_holder_${bone.id}`;
    holder.matrixAutoUpdate = false;
    holder.matrix.identity();
    holder.add(node);
    engineAssembly.add(holder);

    const partId: InteractivePartId = UNIT_TO_PART_ID[bone.unit] ?? 'engine-block-core';
    const cadLabel = formatCadPartLabel(bone.id);
    const baseMat = paletteMats.get(bone.mat) ?? paletteMats.get('cast_alu')!;
    const cutawayMat = bone.shell ? getShellCutawayMat(bone.mat) : null;

    const boneMeshes: THREE.Mesh[] = [];
    node.traverse((child) => {
      const m = child as THREE.Mesh;
      if (!m.isMesh) return;
      m.material = baseMat;
      m.castShadow = bone.layer <= 1;
      m.receiveShadow = true;
      m.userData.partId = partId;
      m.userData.cadPartLabel = cadLabel;
      m.userData.cadBoneId = bone.id;
      m.userData.cadUnit = bone.unit;
      boneMeshes.push(m);
      interactiveMeshes.push(m);
      allCadMeshes.add(m);

      let list = meshesByPartId.get(partId);
      if (!list) {
        list = [];
        meshesByPartId.set(partId, list);
      }
      list.push(m);
    });

    rigBones.push({
      bone,
      holder,
      meshes: boneMeshes,
      baseMat,
      cutawayMat,
      partId,
      isValveCoverGroup:
        bone.id === 'valve_cover' || bone.id === 'valve_cover_bolts' || bone.id === 'oil_cap',
      isDipstickHandle: bone.id === 'dipstick_handle',
    });
  }

  // =========================================================================
  // 4-STROKE LIVE COMBUSTION CHAMBERS & SPARK IGNITION FLASHES (INSIDE BORES)
  // =========================================================================
  const chamberGroup = new THREE.Group();
  chamberGroup.name = 'CadCombustionChambers';
  chamberGroup.visible = false;
  engineAssembly.add(chamberGroup);

  const gasGeo = trackGeo(new THREE.CylinderGeometry(KIN.bore * 0.46, KIN.bore * 0.46, 1, 20));
  const sparkGeo = trackGeo(new THREE.SphereGeometry(0.013, 12, 10));

  const gasMeshes: THREE.Mesh[] = [];
  const gasMats: THREE.MeshBasicMaterial[] = [];
  const sparkMeshes: THREE.Mesh[] = [];
  const sparkMats: THREE.MeshBasicMaterial[] = [];

  for (let c = 0; c < 4; c++) {
    const gMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    const gMesh = new THREE.Mesh(gasGeo, gMat);
    gMesh.position.set(KIN.cylX[c], KIN.deck - 0.02, 0);
    chamberGroup.add(gMesh);
    gasMeshes.push(gMesh);
    gasMats.push(gMat);

    const sMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    const sMesh = new THREE.Mesh(sparkGeo, sMat);
    sMesh.position.set(KIN.cylX[c], KIN.plugY - 0.012, 0);
    chamberGroup.add(sMesh);
    sparkMeshes.push(sMesh);
    sparkMats.push(sMat);
  }

  // =========================================================================
  // ZERO-GC SCRATCH MATH OBJECTS FOR KINEMATICS & 3-STAGE CAD EXPLODE
  // =========================================================================
  const _mEx = new THREE.Matrix4();
  const _mKin = new THREE.Matrix4();
  const _mTmpA = new THREE.Matrix4();
  const _mTmpB = new THREE.Matrix4();
  const _mTmpC = new THREE.Matrix4();
  const _colIntake = new THREE.Color(0x38bdf8);
  const _colCompress = new THREE.Color(0x818cf8);
  const _colPower = new THREE.Color(0xf97316);
  const _colExhaust = new THREE.Color(0x94a3b8);

  const setRotAboutX = (out: THREE.Matrix4, ay: number, az: number, angleRad: number) => {
    _mTmpA.makeTranslation(0, ay, az);
    _mTmpB.makeRotationX(angleRad);
    _mTmpC.makeTranslation(0, -ay, -az);
    out.multiplyMatrices(_mTmpA, _mTmpB).multiply(_mTmpC);
  };

  // Spring axial compression around seat along unit valve axis
  const setSpringMatrix = (
    out: THREE.Matrix4,
    seat: [number, number, number],
    dir: [number, number, number],
    freeLen: number,
    liftNow: number,
    liftZero: number,
  ) => {
    const scale = (freeLen - liftNow) / Math.max(0.004, freeLen - liftZero);
    const k = scale - 1;
    const dx = dir[0];
    const dy = dir[1];
    const dz = dir[2];
    const sx = seat[0];
    const sy = seat[1];
    const sz = seat[2];
    const dot = sx * dx + sy * dy + sz * dz;
    const tx = -k * dot * dx;
    const ty = -k * dot * dy;
    const tz = -k * dot * dz;

    out.set(
      1 + k * dx * dx,
      k * dx * dy,
      k * dx * dz,
      tx,
      k * dy * dx,
      1 + k * dy * dy,
      k * dy * dz,
      ty,
      k * dz * dx,
      k * dz * dy,
      1 + k * dz * dz,
      tz,
      0,
      0,
      0,
      1,
    );
  };

  // =========================================================================
  // STATE & CUTAWAY / ISOLATION / HIGHLIGHT / HOLOGRAM SYNCHRONIZATION
  // =========================================================================
  let explodeNow = 0; // 0..1 normalized
  let coverLiftNow = 0; // 0..1
  let dipstickNow = 0; // 0..1
  let currentRpm = 0;
  let thetaDeg = 0;
  let cutawayActive = false;
  let hologramActive = false;
  let isolatedPartId: InteractivePartId | null = null;
  let highlightedPartId: InteractivePartId | null = null;
  let highlightMaterials: Set<THREE.Material> = new Set();

  const syncMaterials = () => {
    const isolateTarget = isolatedPartId ? new Set(meshesByPartId.get(isolatedPartId) ?? []) : null;

    for (const rb of rigBones) {
      for (const m of rb.meshes) {
        if (isolateTarget) {
          m.material = isolateTarget.has(m) ? rb.baseMat : isolateGhostMat;
        } else if (cutawayActive && rb.cutawayMat && !hologramActive) {
          m.material = rb.cutawayMat;
        } else {
          m.material = rb.baseMat;
        }
      }
    }
  };

  const setClippingPlanes = (planes: THREE.Plane[]) => {
    const activePlanes = planes.length > 0 ? planes : null;
    for (const mat of ownedMaterials) {
      mat.clippingPlanes = activePlanes;
    }
  };

  const setHologram = (enabled: boolean) => {
    if (hologramActive === enabled) return;
    hologramActive = enabled;
    for (const mat of paletteMats.values()) {
      mat.wireframe = enabled;
      mat.emissive.setHex(enabled ? 0x0ea5e9 : 0x000000);
      mat.emissiveIntensity = enabled ? 0.35 : 0;
    }
    syncMaterials();
  };

  const setSelectedPart = (partId: InteractivePartId | null, elapsedSec: number) => {
    if (highlightedPartId !== partId) {
      for (const mat of highlightMaterials) {
        setMaterialHighlightPulse(mat, 0);
      }
      highlightMaterials.clear();
      highlightedPartId = partId;
      if (partId) {
        const meshes = meshesByPartId.get(partId) ?? [];
        for (const m of meshes) {
          const mat = m.material;
          if (!Array.isArray(mat) && mat !== isolateGhostMat) {
            highlightMaterials.add(mat);
          }
        }
      }
    }
    if (partId && highlightMaterials.size > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 4.5);
      for (const mat of highlightMaterials) {
        setMaterialHighlightPulse(mat, pulse);
      }
    }
  };

  const setIsolatedPart = (partId: InteractivePartId | null) => {
    if (isolatedPartId === partId) return;
    isolatedPartId = partId;
    syncMaterials();
    // Refresh highlight material set if selection is active
    if (highlightedPartId) {
      const prev = highlightedPartId;
      highlightedPartId = null;
      setSelectedPart(prev, 0);
    }
  };

  const getPartWorldBounds = (partId: InteractivePartId) => {
    const meshes = meshesByPartId.get(partId);
    if (!meshes || meshes.length === 0) return null;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3();
    for (const m of meshes) {
      if (m.visible) box.expandByObject(m);
    }
    if (box.isEmpty()) return null;
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    return { center: sphere.center.clone(), radius: Math.max(sphere.radius, 0.14) };
  };

  const update = (
    state: VehicleInteractiveState,
    dt: number,
    elapsed: number,
    allowIdleHover: boolean,
  ): boolean => {
    let moving = false;

    const targetExplode = THREE.MathUtils.clamp(
      Math.max(state.engineExplode, state.starkExplode * 0.85),
      0,
      1,
    );
    const targetCover = state.engineCoverRemoved ? 1 : 0;
    const targetDipstick = state.oilDipstickPulled ? 1 : 0;
    const targetRpm = state.engineRunning ? Math.max(780, state.engineRpmTarget) : 0;

    explodeNow = dampValue(explodeNow, targetExplode, 8.5, dt);
    coverLiftNow = dampValue(coverLiftNow, targetCover, 12.0, dt);
    dipstickNow = dampValue(dipstickNow, targetDipstick, 12.0, dt);
    currentRpm = dampValue(currentRpm, targetRpm, 5.5, dt);

    if (
      Math.abs(explodeNow - targetExplode) > 0.0015 ||
      Math.abs(coverLiftNow - targetCover) > 0.002 ||
      Math.abs(dipstickNow - targetDipstick) > 0.002 ||
      Math.abs(currentRpm - targetRpm) > 5
    ) {
      moving = true;
    }

    if (allowIdleHover && explodeNow > 0.02) {
      moving = true;
    }

    // Advance crankshaft phase angle smoothly (visually readable cadence scaled to RPM)
    const isRunning = currentRpm > 40;
    if (isRunning) {
      moving = true;
      // 780 RPM idle -> ~210 deg/s visual speed; 6,300 RPM redline -> ~980 deg/s
      const degPerSec = 130 + (currentRpm / 6300) * 860;
      thetaDeg = (thetaDeg + degPerSec * dt) % 720;
    }

    // Switch outer housing shells (block, head, timing cover, oil pan) to translucent glass cutaway
    // when the engine is running (so the user sees live pistons, crank, cams, and valves inside!)
    const wantCutaway = (isRunning && explodeNow < 0.35) || (state.bodyXray > 0.55 && explodeNow < 0.2);
    if (wantCutaway !== cutawayActive) {
      cutawayActive = wantCutaway;
      syncMaterials();
    }

    // Lift the entire CAD engine assembly smoothly up out of the bay during teardown
    // + add subtle realistic idle vibration when running
    const vibAmp = isRunning ? 0.0012 + (currentRpm / 6300) * 0.0014 : 0;
    const hoverBob = allowIdleHover && explodeNow > 0.04 ? Math.sin(elapsed * 1.8) * 0.008 * explodeNow : 0;
    engineAssembly.position.set(
      Math.sin(elapsed * 52) * vibAmp,
      explodeNow * 0.42 + hoverBob + Math.cos(elapsed * 104) * (vibAmp * 0.5),
      explodeNow * 0.06,
    );

    // 3-stage CAD explode parameter E in [0..3]
    const E = explodeNow * 3.0;
    const thRad = thetaDeg * DEG_TO_RAD;

    // Precompute piston heights & valve lifts for all 4 cylinders once per frame
    const py0 = pinY(0, thetaDeg);
    const py1 = pinY(1, thetaDeg);
    const py2 = pinY(2, thetaDeg);
    const py3 = pinY(3, thetaDeg);
    const pinYs = [py0, py1, py2, py3];

    for (let i = 0; i < rigBones.length; i++) {
      const rb = rigBones[i];
      const b = rb.bone;

      // 1. Accumulate 3-stage CAD explode translation vector
      let exX = 0;
      let exY = 0;
      let exZ = 0;
      if (E > 0.0005 && b.ex.length > 0) {
        for (let s = 0; s < b.ex.length; s++) {
          const entry = b.ex[s];
          const k = stageFactor(E, entry[0]);
          if (k > 0) {
            exX += entry[1] * k;
            exY += entry[2] * k;
            exZ += entry[3] * k;
          }
        }
      }

      // Manual valve cover removal (when not already exploded)
      if (rb.isValveCoverGroup) {
        if (explodeNow < 0.08) {
          exY += coverLiftNow * 0.24;
          exZ += coverLiftNow * 0.05;
          rb.holder.visible = coverLiftNow < 0.58;
        } else {
          rb.holder.visible = true;
        }
      }

      // Manual oil dipstick pull-out
      if (rb.isDipstickHandle && dipstickNow > 0.001) {
        exY += dipstickNow * 0.17;
        exZ -= dipstickNow * 0.025;
      }

      _mEx.makeTranslation(exX, exY, exZ);

      // 2. Exact 4-stroke mechanical kinematics
      const kin = b.kin;
      if (kin && (thetaDeg > 0.001 || isRunning)) {
        let hasKin = true;
        switch (kin.t) {
          case 'crank':
            _mKin.makeRotationX(thRad);
            break;
          case 'cam':
            setRotAboutX(
              _mKin,
              KIN.camY,
              kin.kind === 'in' ? KIN.camZ : -KIN.camZ,
              thRad * 0.5,
            );
            break;
          case 'spin':
            if (kin.axis) {
              // CAD spin axes are stored in millimeters [y_mm, z_mm]
              setRotAboutX(
                _mKin,
                kin.axis[0] * 0.001,
                kin.axis[1] * 0.001,
                thRad * (kin.ratio ?? 1),
              );
            } else {
              hasKin = false;
            }
            break;
          case 'piston': {
            const c = kin.cyl ?? 0;
            _mKin.makeTranslation(0, pinYs[c] - PIN_Y_ZERO[c], 0);
            break;
          }
          case 'rod': {
            const c = kin.cyl ?? 0;
            const a = (thetaDeg + KIN.phase[c]) * DEG_TO_RAD;
            const yp = pinYs[c];
            const phi = Math.atan2(KIN.cr * Math.sin(a), KIN.cr * Math.cos(a) - yp) - Math.PI;
            _mTmpA.makeTranslation(0, yp, 0);
            _mTmpB.makeRotationX(phi);
            _mTmpC.makeTranslation(0, -PIN_Y_ZERO[c], 0);
            _mKin.multiplyMatrices(_mTmpA, _mTmpB).multiply(_mTmpC);
            break;
          }
          case 'valve': {
            const c = kin.cyl ?? 0;
            const kind = kin.kind === 'ex' ? 'ex' : 'in';
            const dl =
              valveLift(kind, c, thetaDeg) -
              (kind === 'in' ? VALVE_LIFT_ZERO_IN[c] : VALVE_LIFT_ZERO_EX[c]);
            const axis = KIN.axis[kind];
            _mKin.makeTranslation(0, -axis[1] * dl, -axis[2] * dl);
            break;
          }
          case 'spring': {
            const c = kin.cyl ?? 0;
            const kind = kin.kind === 'ex' ? 'ex' : 'in';
            if (kin.seat) {
              const liftNow = valveLift(kind, c, thetaDeg);
              const liftZero = kind === 'in' ? VALVE_LIFT_ZERO_IN[c] : VALVE_LIFT_ZERO_EX[c];
              setSpringMatrix(_mKin, kin.seat, KIN.axis[kind], kin.free ?? 0.039, liftNow, liftZero);
            } else {
              hasKin = false;
            }
            break;
          }
          default:
            hasKin = false;
            break;
        }

        if (hasKin) {
          rb.holder.matrix.multiplyMatrices(_mEx, _mKin);
        } else {
          rb.holder.matrix.copy(_mEx);
        }
      } else {
        rb.holder.matrix.copy(_mEx);
      }
      rb.holder.matrixWorldNeedsUpdate = true;
    }

    // 3. Update live 4-stroke combustion chamber gas glow & spark flashes when running
    const showCombustion = isRunning && explodeNow < 0.28;
    chamberGroup.visible = showCombustion;
    if (showCombustion) {
      for (let c = 0; c < 4; c++) {
        const crownY = pinYs[c] + KIN.ch;
        const height = Math.max(0.008, KIN.deck - crownY);
        const gm = gasMeshes[c];
        gm.scale.set(1, height, 1);
        gm.position.y = crownY + height * 0.5;

        const localDeg = ((thetaDeg - KIN.fireAt[c]) % 720 + 720) % 720;
        const gMat = gasMats[c];
        const sMat = sparkMats[c];

        if (localDeg < 180) {
          // Power / Combustion stroke (0°..180°)
          const fade = Math.max(0, 1 - localDeg / 165);
          gMat.color.copy(_colPower);
          gMat.opacity = 0.14 + fade * 0.56;
          // Bright spark flash right around TDC ignition (0°..24°)
          sMat.opacity = localDeg < 26 ? (1 - localDeg / 26) * 0.95 : 0;
        } else if (localDeg < 360) {
          // Exhaust stroke (180°..360°)
          gMat.color.copy(_colExhaust);
          gMat.opacity = 0.14;
          sMat.opacity = 0;
        } else if (localDeg < 540) {
          // Intake stroke (360°..540°)
          gMat.color.copy(_colIntake);
          gMat.opacity = 0.2;
          sMat.opacity = 0;
        } else {
          // Compression stroke (540°..720°)
          const compT = (localDeg - 540) / 180;
          gMat.color.copy(_colCompress);
          gMat.opacity = 0.16 + compT * 0.28;
          sMat.opacity = localDeg > 708 ? ((localDeg - 708) / 12) * 0.85 : 0;
        }
      }
    }

    return moving;
  };

  const dispose = () => {
    for (const g of ownedGeometries) g.dispose();
    for (const m of ownedMaterials) m.dispose();
  };

  return {
    root,
    interactiveMeshes,
    update,
    setClippingPlanes,
    setHologram,
    setSelectedPart,
    setIsolatedPart,
    getPartWorldBounds,
    dispose,
  };
}

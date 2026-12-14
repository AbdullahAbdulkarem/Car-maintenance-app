import * as THREE from 'three';
import {
  ExteriorFinish,
  InteriorFinish,
  VehicleInteractiveState,
} from '../domain/accentSpecs';
import {
  clampSteerAngle,
  dampValue,
} from '../domain/studioLogic';
import {
  buildGcc16InchTurbineWheelSpinGroup,
  buildGccCascadingGrilleAndFogs,
  buildGccFixedGreenhouse,
  buildGccHeadlampAssembly,
  buildGccRearBumperAssembly,
  buildGccSculptedSideMirror,
  buildGccTailLampSegment,
  createGccFixedRearQuarterCapGeometry,
  createGccFrontBumperFasciaGeometry,
  createGccFrontDoorChromeBeltGeometry,
  createGccFrontDoorGlassGeometry,
  createGccFrontFenderShoulderGeometry,
  createGccHoodPanelGeometry,
  createGccHyundaiEmblem,
  createGccSideFlankSegment,
  createGccTrunkDeckGeometry,
  createGccTrunkRearFaceGeometry,
  createGccWheelArchReturnLip,
  evalFrontSurfacePoint,
  evalGccFlank,
  evalGccFlankAtTrueY,
  evalGccHeadlampPt,
  evalHoodDeckPoint,
  evalRearFasciaSculpted,
  evalRearZAtXY,
  evalTrunkDeckPoint,
  GCC_ACCENT_DIMS,
  makeGridGeo,
} from './accent2020GccGeometry';
import { PerformanceProfile } from '../domain/performanceProfile';
import { InteractivePartId } from '../domain/interactiveComponents';
import { buildHyperCabinInterior } from './buildCabinInterior';
import { buildHyperEngineBay } from './buildEngineBay';
import { CarTextureBundle } from './carTextures';
import {
  createBeveledBoxGeometry,
  createFresnelXrayMaterial,
  createHelicalSpringGeometry,
  setMaterialHighlightPulse,
} from './cadHelpers';

export interface CalloutAnchor {
  partId: InteractivePartId;
  label: string;
  costHint: string;
  worldPos: THREE.Vector3;
}

export interface AccentModelHandle {
  root: THREE.Group;
  triangleCount: number;
  interactiveMeshes: THREE.Object3D[];
  engineInteractiveMeshes: THREE.Object3D[];
  cadEngineMount: THREE.Group;
  setProceduralEngineCoreVisible: (visible: boolean) => void;
  setEngineOnlyMode: (engineOnly: boolean) => void;
  setClippingPlanes: (planes: THREE.Plane[]) => void;
  setSelectedPart: (partId: InteractivePartId | null, elapsedSec: number) => void;
  setIsolatedPart: (partId: InteractivePartId | null) => void;
  getPartWorldBounds: (partId: InteractivePartId) => { center: THREE.Vector3; radius: number } | null;
  applyPaint: (finish: ExteriorFinish) => void;
  applyInterior: (finish: InteriorFinish) => void;
  applyQuality: (profile: PerformanceProfile) => void;
  applyHologram: (enabled: boolean) => void;
  getCalloutAnchors: (state: VehicleInteractiveState) => CalloutAnchor[];
  updateKinematics: (
    state: VehicleInteractiveState,
    dt: number,
    elapsed: number,
    allowIdleHover: boolean,
  ) => boolean;
  dispose: () => void;
}

export function buildAccent2020Model(
  textures: CarTextureBundle,
  isSoftwareGl: boolean,
  initialProfile: PerformanceProfile,
  initialPaint: ExteriorFinish,
  initialInterior: InteriorFinish,
  engineOnlyFast = false,
): AccentModelHandle {
  const root = new THREE.Group();
  root.name = 'HyundaiAccent2020GCC';

  const ownedGeometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];
  const interactiveMeshes: THREE.Object3D[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMaterials.push(m);
    return m;
  };
  const registerInteractive = (obj: THREE.Object3D, partId: InteractivePartId) => {
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.userData.partId = partId;
        interactiveMeshes.push(child);
      }
    });
  };

  // Hyper-Realistic 3,000,000+ Triangle Class-A surface density (full fidelity on all devices;
  // lean exterior shell only when launching hidden-body engine-bay-only mode)
  const meshDensity = engineOnlyFast ? 0.25 : 1.82;

  // =========================================================================
  // CALIBRATED LIQUID-CLEARCOAT AUTOMOTIVE PBR MATERIALS
  // =========================================================================
  const paintMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(initialPaint.hex),
      metalness: initialPaint.metalness,
      roughness: Math.max(0.08, initialPaint.roughness * 0.65),
      clearcoat: 1.0,
      clearcoatRoughness: Math.max(0.018, initialPaint.clearcoatRoughness * 0.36),
      normalMap: textures.paintFlakeNormal,
      normalScale: new THREE.Vector2(
        0.012 + initialPaint.flakeIntensity * 0.032,
        0.012 + initialPaint.flakeIntensity * 0.032,
      ),
      envMapIntensity: 2.38,
      side: THREE.DoubleSide,
    }),
  );

  const proceduralXrayMat = trackMat(createFresnelXrayMaterial(0x8bb6df, 0xe4f4ff));

  const deepBlackMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x07090d,
      roughness: 0.86,
      metalness: 0.05,
      side: THREE.DoubleSide,
    }),
  );

  const matteTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b1f26,
      map: textures.internals.moldedPlasticAlbedo,
      bumpMap: textures.internals.moldedPlasticBump,
      bumpScale: 0.006,
      roughness: 0.84,
      metalness: 0.08,
      side: THREE.DoubleSide,
    }),
  );

  const glossBlackMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0e1117,
      roughness: 0.12,
      metalness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.45,
      side: THREE.DoubleSide,
    }),
  );

  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf6f9fc,
      metalness: 0.98,
      roughness: 0.06,
      envMapIntensity: 2.15,
    }),
  );

  const darkChromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2a313c,
      metalness: 0.92,
      roughness: 0.18,
      envMapIntensity: 2.0,
    }),
  );

  const grilleMeshMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.grilleMesh,
      roughness: 0.72,
      metalness: 0.25,
      side: THREE.DoubleSide,
    }),
  );

  const silverWheelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xecf1f7,
      metalness: 0.94,
      roughness: 0.12,
      envMapIntensity: 1.95,
    }),
  );

  const gunmetalAlloyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262d38,
      metalness: 0.82,
      roughness: 0.22,
      envMapIntensity: 1.55,
    }),
  );

  const darkSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.internals.stampedSteelAlbedo,
      bumpMap: textures.internals.stampedSteelBump,
      bumpScale: 0.009,
      metalness: 0.62,
      roughness: 0.46,
    }),
  );

  const rotorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.brakeRotor,
      bumpMap: textures.brushedMetalBump,
      bumpScale: 0.005,
      metalness: 0.88,
      roughness: 0.28,
    }),
  );

  const caliperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c6572,
      map: textures.internals.castAlumAlbedo,
      bumpMap: textures.castAlumBump,
      bumpScale: 0.008,
      metalness: 0.68,
      roughness: 0.42,
    }),
  );

  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0b0d11,
      roughness: 0.88,
      metalness: 0.03,
      bumpMap: textures.tireBump,
      bumpScale: 0.016,
    }),
  );

  const tireSidewallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x161920,
      map: textures.tireSidewall,
      roughness: 0.86,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
  );

  const useTransmission = initialProfile.transmission && !isSoftwareGl;
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x020408,
      metalness: 0.04,
      roughness: 0.055,
      transmission: useTransmission ? 0.14 : 0,
      ior: 1.5,
      thickness: 0.02,
      transparent: true,
      opacity: useTransmission ? 0.96 : 0.94,
      clearcoat: 0.18,
      clearcoatRoughness: 0.07,
      envMapIntensity: 0.32,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const headlampLensMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xeaf3ff,
      metalness: 0.08,
      roughness: 0.025,
      transmission: useTransmission ? 0.88 : 0,
      ior: 1.5,
      transparent: true,
      opacity: useTransmission ? 0.86 : 0.18,
      clearcoat: 1.0,
      envMapIntensity: 2.1,
      depthWrite: false,
    }),
  );

  const halogenBulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fbff,
      emissive: new THREE.Color(0xe6f2ff),
      emissiveIntensity: 3.0,
      roughness: 0.1,
      metalness: 0.15,
    }),
  );

  const drlBarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xe2f0ff),
      emissiveIntensity: 2.6,
      roughness: 0.08,
    }),
  );

  const amberTurnMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9a4a04,
      emissive: new THREE.Color(0xd96b00),
      emissiveIntensity: 0.1,
      roughness: 0.18,
    }),
  );

  const tailRedLensMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x4f0309,
      emissive: new THREE.Color(0x8c0812),
      emissiveIntensity: 0.52,
      roughness: 0.05,
      metalness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: 2.2,
    }),
  );

  const tailLightBarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff3b46,
      emissive: new THREE.Color(0xff1e2a),
      emissiveIntensity: 2.45,
      roughness: 0.08,
    }),
  );

  const chmslMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8b1118,
      emissive: new THREE.Color(0xc81e1e),
      emissiveIntensity: 0.42,
      roughness: 0.22,
    }),
  );

  const reflectorRedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      emissive: new THREE.Color(0x6b0b0b),
      emissiveIntensity: 0.35,
      roughness: 0.18,
    }),
  );

  const tailReverseMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6ecf2,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.0,
      roughness: 0.14,
      metalness: 0.18,
    }),
  );

  // Interior & engine shared materials
  const seatClothMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(initialInterior.seatHex),
      roughness: 0.92,
      metalness: 0.0,
      bumpMap: textures.clothBump,
      bumpScale: 0.008,
    }),
  );

  const bolsterClothMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(initialInterior.bolsterHex),
      roughness: 0.88,
      metalness: 0.0,
      bumpMap: textures.clothBump,
      bumpScale: 0.006,
    }),
  );

  const dashCharcoalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.internals.dashGrainAlbedo,
      bumpMap: textures.internals.dashGrainBump,
      bumpScale: 0.007,
      roughness: 0.78,
      metalness: 0.06,
    }),
  );

  const carpetMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(initialInterior.carpetHex),
      map: textures.internals.carpetFiberAlbedo,
      bumpMap: textures.internals.carpetFiberBump,
      bumpScale: 0.011,
      roughness: 0.96,
      metalness: 0.0,
    }),
  );

  const headlinerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(initialInterior.headlinerHex),
      map: textures.internals.headlinerKnitAlbedo,
      bumpMap: textures.internals.headlinerKnitBump,
      bumpScale: 0.006,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );

  const aluminumMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc8d2dc,
      map: textures.internals.castAlumAlbedo,
      roughnessMap: textures.internals.castAlumRoughness,
      bumpMap: textures.castAlumBump,
      bumpScale: 0.007,
      metalness: 0.86,
      roughness: 0.34,
    }),
  );

  const engineCoverMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.engineCover,
      bumpMap: textures.internals.moldedPlasticBump,
      bumpScale: 0.005,
      roughness: 0.56,
      metalness: 0.14,
    }),
  );

  const crashBeamSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9aa4b0,
      map: textures.internals.honedSteelAlbedo,
      bumpMap: textures.brushedMetalBump,
      bumpScale: 0.005,
      metalness: 0.86,
      roughness: 0.3,
    }),
  );

  const eppFoamMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x20242b,
      roughness: 0.94,
      metalness: 0.02,
    }),
  );

  const hornWireRedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc22a2a,
      roughness: 0.65,
      metalness: 0.05,
    }),
  );

  // =========================================================================
  // 1. CLASS-A 2020 HYUNDAI ACCENT (GCC) UNIBODY SHELL & WHEEL-WELL LINERS
  // =========================================================================
  const underbody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.42, 0.06, 3.8)),
    deepBlackMat,
  );
  underbody.position.set(0, 0.21, 0.0);
  root.add(underbody);

  for (const side of [-1, 1] as const) {
    // Rear quarter panel + rear door (exact boundary match with shared analytical G2 normals)
    const rearFlank = new THREE.Mesh(
      trackGeo(
        createGccSideFlankSegment(
          side,
          GCC_ACCENT_DIMS.zRear,
          GCC_ACCENT_DIMS.doorRearZ,
          0,
          1,
          [0, 0, 0],
          meshDensity,
        ),
      ),
      paintMat,
    );
    rearFlank.castShadow = true;
    rearFlank.receiveShadow = true;
    root.add(rearFlank);

    // Front fender (exact boundary match with shared analytical G2 normals)
    const frontFlank = new THREE.Mesh(
      trackGeo(
        createGccSideFlankSegment(
          side,
          GCC_ACCENT_DIMS.doorFrontZ,
          GCC_ACCENT_DIMS.zFront,
          0,
          1,
          [0, 0, 0],
          meshDensity,
        ),
      ),
      paintMat,
    );
    frontFlank.castShadow = true;
    frontFlank.receiveShadow = true;
    root.add(frontFlank);

    // Continuous sculpted rocker sill directly beneath the articulated front door
    const rockerSill = new THREE.Mesh(
      trackGeo(
        createGccSideFlankSegment(
          side,
          GCC_ACCENT_DIMS.doorRearZ,
          GCC_ACCENT_DIMS.doorFrontZ,
          0,
          GCC_ACCENT_DIMS.doorBottomV,
          [0, 0, 0],
          meshDensity,
        ),
      ),
      paintMat,
    );
    rockerSill.castShadow = true;
    rockerSill.receiveShadow = true;
    root.add(rockerSill);

    // Fixed upper front fender shoulder beside the articulated hood seam
    const frontShoulder = new THREE.Mesh(
      trackGeo(createGccFrontFenderShoulderGeometry(side, meshDensity)),
      paintMat,
    );
    frontShoulder.castShadow = true;
    frontShoulder.receiveShadow = true;
    root.add(frontShoulder);

    // Fixed upper rear quarter shoulder + rear outer corner beside the articulated trunk lid
    const { topShoulder, rearCorner } = createGccFixedRearQuarterCapGeometry(side, meshDensity);
    const rearShoulderMesh = new THREE.Mesh(trackGeo(topShoulder), paintMat);
    rearShoulderMesh.castShadow = true;
    rearShoulderMesh.receiveShadow = true;
    root.add(rearShoulderMesh);

    const rearCornerMesh = new THREE.Mesh(trackGeo(rearCorner), paintMat);
    rearCornerMesh.castShadow = true;
    rearCornerMesh.receiveShadow = true;
    root.add(rearCornerMesh);

    // Rolled 3D steel inner wheel-arch return lips + 100% light-tight arched wheel-well liners
    for (const az of [GCC_ACCENT_DIMS.frontAxleZ, GCC_ACCENT_DIMS.rearAxleZ]) {
      const archReturnLip = new THREE.Mesh(
        trackGeo(createGccWheelArchReturnLip(side, az, meshDensity)),
        paintMat,
      );
      root.add(archReturnLip);

      // Explicit world-coordinate light-tight arch liner STRICTLY clamped inside fender width (ZERO clipping!)
      const rLiner = GCC_ACCENT_DIMS.archCutoutR - 0.002;
      const archSeg = Math.max(24, Math.round(48 * meshDensity));
      const linerGeo = trackGeo(
        makeGridGeo(
          archSeg,
          6,
          (ia, ix) => {
            const angle = THREE.MathUtils.lerp(-0.18, Math.PI + 0.18, ia / archSeg);
            const z = THREE.MathUtils.clamp(
              az - Math.cos(angle) * rLiner,
              GCC_ACCENT_DIMS.zRear + 0.04,
              GCC_ACCENT_DIMS.zFront - 0.04,
            );
            const y = Math.max(0.185, GCC_ACCENT_DIMS.archCenterY + Math.sin(angle) * rLiner);
            const [fx] = evalGccFlankAtTrueY(z, y, side, false);
            const outerX = Math.max(0.54, Math.abs(fx) - 0.026);
            const x = side * THREE.MathUtils.lerp(0.47, outerX, ix / 6);
            return [x, y, z];
          },
          side < 0,
        ),
      );
      const liner = new THREE.Mesh(linerGeo, deepBlackMat);
      root.add(liner);

      // Solid inner wheelhouse bulkhead sealing the entire arch radius so zero light leaks behind tires
      const wheelhouseBack = new THREE.Mesh(
        trackGeo(new THREE.CircleGeometry(GCC_ACCENT_DIMS.archCutoutR + 0.016, 36)),
        deepBlackMat,
      );
      wheelhouseBack.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      wheelhouseBack.position.set(side * 0.48, GCC_ACCENT_DIMS.archCenterY - 0.004, az);
      root.add(wheelhouseBack);
    }

    // Crisp, authentic OEM multi-panel 3D recessed dark automotive shutlines!
    const addShutline = (pts3: Array<[number, number, number]>, r = 0.0032) => {
      const curve = new THREE.CatmullRomCurve3(pts3.map((p) => new THREE.Vector3(...p)));
      root.add(
        new THREE.Mesh(
          trackGeo(new THREE.TubeGeometry(curve, Math.max(12, pts3.length * 4), r, 6, false)),
          deepBlackMat,
        ),
      );
    };

    // 1) Hood-to-fender longitudinal shutline (cowl to headlamp nose)
    const hoodSideSeam: Array<[number, number, number]> = [];
    for (let k = 0; k <= 16; k++) {
      const z = THREE.MathUtils.lerp(GCC_ACCENT_DIMS.hoodHingeZ, GCC_ACCENT_DIMS.zFront, k / 16);
      const [hx, hy, hz] = evalHoodDeckPoint(z, side * GCC_ACCENT_DIMS.hoodSeamNx);
      hoodSideSeam.push([hx, hy + 0.0014, hz]);
    }
    addShutline(hoodSideSeam, 0.0030);

    // 2) Front bumper-to-fender cutline (outer headlamp tip cleanly into front wheel-arch edge!)
    const frontBumperCut: Array<[number, number, number]> = [];
    for (let k = 0; k <= 10; k++) {
      const t = k / 10;
      const bz = THREE.MathUtils.lerp(1.64, 1.654, t);
      const by = THREE.MathUtils.lerp(0.72, 0.49, t);
      const [px, py, pz] = evalGccFlankAtTrueY(bz, by, side, false);
      frontBumperCut.push([px + side * 0.0018, py, pz]);
    }
    addShutline(frontBumperCut, 0.0030);

    // 3) Front door leading vertical shutline (doorFrontZ = 0.78)
    const frontDoorLead: Array<[number, number, number]> = [];
    for (let k = 0; k <= 14; k++) {
      const v = THREE.MathUtils.lerp(GCC_ACCENT_DIMS.doorBottomV, 1.0, k / 14);
      const [px, py, pz] = evalGccFlank(GCC_ACCENT_DIMS.doorFrontZ, v, side, false);
      frontDoorLead.push([px + side * 0.0018, py, pz]);
    }
    addShutline(frontDoorLead, 0.0032);

    // 4) Center B-pillar vertical door split (doorRearZ = -0.10)
    const bPillarSplit: Array<[number, number, number]> = [];
    for (let k = 0; k <= 14; k++) {
      const v = THREE.MathUtils.lerp(GCC_ACCENT_DIMS.doorBottomV, 1.0, k / 14);
      const [px, py, pz] = evalGccFlank(GCC_ACCENT_DIMS.doorRearZ, v, side, false);
      bPillarSplit.push([px + side * 0.0018, py, pz]);
    }
    addShutline(bPillarSplit, 0.0034);

    // 5) Crisp horizontal lower door-to-rocker sill shutline spanning both doors
    const rockerDoorSeam: Array<[number, number, number]> = [];
    for (let k = 0; k <= 18; k++) {
      const dz = THREE.MathUtils.lerp(-0.84, GCC_ACCENT_DIMS.doorFrontZ, k / 18);
      const [px, py, pz] = evalGccFlank(dz, GCC_ACCENT_DIMS.doorBottomV, side, false);
      rockerDoorSeam.push([px + side * 0.0018, py, pz]);
    }
    addShutline(rockerDoorSeam, 0.0032);

    // 6) Authentic curved rear-door shutline hugging forward curve of rear wheel arch!
    const rearDoorSeam: Array<[number, number, number]> = [];
    for (let k = 0; k <= 16; k++) {
      const t = k / 16;
      const v = THREE.MathUtils.lerp(GCC_ACCENT_DIMS.doorBottomV, 1.0, t);
      // Stays forward of rear wheel arch (-0.879) at lower half, sweeping smoothly back toward C-pillar DLO (-0.98)
      const archCurve = Math.sin(t * Math.PI * 0.65) * 0.055;
      const dz = THREE.MathUtils.lerp(-0.84, -0.98, Math.pow(t, 1.35)) - archCurve * (1 - t);
      const [px, py, pz] = evalGccFlank(dz, v, side, false);
      rearDoorSeam.push([px + side * 0.0018, py, pz]);
    }
    addShutline(rearDoorSeam, 0.0032);

    // 7) Rear bumper-to-quarter-panel cutline (tail-lamp lower corner cleanly into rear wheel-arch edge!)
    const rearBumperCut: Array<[number, number, number]> = [];
    for (let k = 0; k <= 10; k++) {
      const t = k / 10;
      const bz = THREE.MathUtils.lerp(-1.82, -1.524, t);
      const by = THREE.MathUtils.lerp(0.835, 0.49, t);
      const [px, py, pz] = evalGccFlankAtTrueY(bz, by, side, false);
      rearBumperCut.push([px + side * 0.0014, py, pz]);
    }
    addShutline(rearBumperCut, 0.0024);

    // 8) Trunk-lid side deck + clean vertical rear trunk shutline
    const trunkSideSeam: Array<[number, number, number]> = [];
    for (let k = 0; k <= 10; k++) {
      const [tx, ty, tz] = evalTrunkDeckPoint(k / 10, side * GCC_ACCENT_DIMS.trunkSeamNx);
      trunkSideSeam.push([tx, ty + 0.0014, tz]);
    }
    addShutline(trunkSideSeam, 0.0024);

    const trunkRearCut: Array<[number, number, number]> = [];
    for (let k = 0; k <= 10; k++) {
      const ty = THREE.MathUtils.lerp(GCC_ACCENT_DIMS.rearBumperSplitTy + 0.02, 0.99, k / 10);
      const [rx, ry, rz] = evalRearFasciaSculpted(side * GCC_ACCENT_DIMS.trunkSeamNx, ty);
      trunkRearCut.push([rx, ry, rz - 0.0014]);
    }
    addShutline(trunkRearCut, 0.0024);

    if (side === 1) {
      // Circular fuel filler door shutline on left rear quarter
      const fuelPts: Array<[number, number, number]> = [];
      for (let k = 0; k <= 20; k++) {
        const a = (k / 20) * Math.PI * 2;
        const fz = -1.44 + Math.cos(a) * 0.072;
        const fv = 0.8 + Math.sin(a) * 0.088;
        const [px, py, pz] = evalGccFlank(fz, fv, 1, false);
        fuelPts.push([px + 0.002, py, pz]);
      }
      addShutline(fuelPts, 0.0022);
    }

    // Rear door sculpted chrome pull handle + recessed dark finger-cup pocket along upper tornado crease
    const [rhx, rhy, rhz] = evalGccFlank(-0.74, 0.8, side, false);
    const rearHandleGroup = new THREE.Group();
    rearHandleGroup.position.set(rhx + side * 0.008, rhy, rhz);
    const rearCup = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.015, 0.088, 6, 10)),
      deepBlackMat,
    );
    rearCup.rotation.x = Math.PI / 2;
    rearCup.scale.set(0.28, 1.0, 1.0);
    rearCup.position.set(side * -0.006, -0.004, 0);
    rearHandleGroup.add(rearCup);
    const rearGrip = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.012, 0.124, 6, 10)),
      chromeMat,
    );
    rearGrip.rotation.x = Math.PI / 2;
    rearHandleGroup.add(rearGrip);
    const rearBase = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.016, 0.02, 0.138)),
      paintMat,
    );
    rearBase.position.x = side * -0.005;
    rearHandleGroup.add(rearBase);
    root.add(rearHandleGroup);
  }

  // Hood leading-edge horizontal shutline across front fascia above grille & headlamps
  {
    const hoodNosePts: THREE.Vector3[] = [];
    for (let k = 0; k <= 28; k++) {
      const nx = THREE.MathUtils.lerp(-GCC_ACCENT_DIMS.hoodSeamNx, GCC_ACCENT_DIMS.hoodSeamNx, k / 28);
      const p = evalFrontSurfacePoint(nx, 1.0);
      hoodNosePts.push(new THREE.Vector3(p.x, p.y + 0.001, p.z + 0.0024));
    }
    root.add(
      new THREE.Mesh(
        trackGeo(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hoodNosePts), 48, 0.0032, 6, false),
        ),
        deepBlackMat,
      ),
    );

    // Trunk-to-rear-bumper horizontal shutline seated cleanly on rear trunk lip
    const trunkBotPts: THREE.Vector3[] = [];
    for (let k = 0; k <= 28; k++) {
      const nx = THREE.MathUtils.lerp(-GCC_ACCENT_DIMS.trunkSeamNx, GCC_ACCENT_DIMS.trunkSeamNx, k / 28);
      const [rx, ry, rz] = evalRearFasciaSculpted(nx, GCC_ACCENT_DIMS.rearBumperSplitTy + 0.02);
      trunkBotPts.push(new THREE.Vector3(rx, ry, rz - 0.0014));
    }
    root.add(
      new THREE.Mesh(
        trackGeo(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(trunkBotPts), 48, 0.0024, 6, false),
        ),
        deepBlackMat,
      ),
    );
  }

  // =========================================================================
  // 2. FASTBACK GREENHOUSE & LIFT-OFF ROOF ASSEMBLY + ANIMATED WIPERS
  // =========================================================================
  const roofAssemblyGroup = buildGccFixedGreenhouse(
    {
      paint: paintMat,
      glass: glassMat,
      deepBlack: deepBlackMat,
      glossBlack: glossBlackMat,
      chrome: chromeMat,
      chmsl: chmslMat,
    },
    trackGeo,
    meshDensity,
  );
  root.add(roofAssemblyGroup);

  // Recessed Matte-Black Wiper Cowl + Twin Animated Wiper Arms/Blades (synced with forward cowl z = 0.94)
  const cowlGeo = trackGeo(
    makeGridGeo(
      14,
      44,
      (iz, ix) => {
        const z = THREE.MathUtils.lerp(0.86, 0.94, iz / 14);
        const nx = (ix / 44 - 0.5) * 2;
        const x = nx * 0.72;
        const y = 0.898 + (1 - nx * nx) * 0.016;
        return [x, y, z - nx * nx * 0.044];
      },
      true,
    ),
  );
  root.add(new THREE.Mesh(cowlGeo, deepBlackMat));

  const wiperPivots: THREE.Group[] = [];
  for (const [px, armLen] of [
    [-0.08, 0.52],
    [0.44, 0.44],
  ] as const) {
    const wPivot = new THREE.Group();
    wPivot.position.set(px, 0.922, 0.905);
    wPivot.rotation.x = -0.56;
    root.add(wPivot);
    wiperPivots.push(wPivot);

    const arm = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(armLen, 0.012, 0.01)),
      deepBlackMat,
    );
    arm.position.set(-armLen * 0.46, 0, 0);
    wPivot.add(arm);

    const blade = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(armLen * 0.85, 0.008, 0.014)),
      matteTrimMat,
    );
    blade.position.set(-armLen * 0.56, -0.004, 0.005);
    wPivot.add(blade);
  }

  // =========================================================================
  // 3. DETACHABLE FRONT BUMPER + CASCADING DIAMOND GRILLE + CRASH BEAM
  // =========================================================================
  const frontBumperGroup = new THREE.Group();
  frontBumperGroup.name = 'FrontBumperAssembly';
  root.add(frontBumperGroup);

  const frontFasciaMesh = new THREE.Mesh(
    trackGeo(createGccFrontBumperFasciaGeometry(meshDensity)),
    paintMat,
  );
  frontFasciaMesh.castShadow = true;
  frontFasciaMesh.receiveShadow = true;
  frontBumperGroup.add(frontFasciaMesh);

  frontBumperGroup.add(
    buildGccCascadingGrilleAndFogs(
      {
        darkChrome: darkChromeMat,
        chrome: chromeMat,
        deepBlack: deepBlackMat,
        glossBlack: glossBlackMat,
        projectorGlass: halogenBulbMat,
        grilleMeshMat,
      },
      trackGeo,
      meshDensity,
    ),
  );
  registerInteractive(frontBumperGroup, 'front-bumper');

  // Internal Front Crash Reinforcement Beam, EPP Foam, A/C Condenser & Horns (revealed on detach/explode!)
  const frontCrashBarGroup = new THREE.Group();
  frontCrashBarGroup.name = 'FrontCrashBarAssembly';
  frontCrashBarGroup.visible = false;
  root.add(frontCrashBarGroup);

  for (const side of [-1, 1] as const) {
    const crushCan = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.11, 0.115, 0.16)),
      darkSteelMat,
    );
    crushCan.position.set(side * 0.44, 0.44, 1.9);
    frontCrashBarGroup.add(crushCan);

    const flange = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.14, 0.14, 0.018)),
      crashBeamSteelMat,
    );
    flange.position.set(side * 0.44, 0.44, 1.975);
    frontCrashBarGroup.add(flange);
  }

  const frontBeamGeo = trackGeo(new THREE.BoxGeometry(1.24, 0.105, 0.06, 16, 1, 1));
  const fbPos = frontBeamGeo.attributes.position;
  for (let i = 0; i < fbPos.count; i++) {
    const x = fbPos.getX(i);
    fbPos.setZ(i, fbPos.getZ(i) - x * x * 0.24);
  }
  frontBeamGeo.computeVertexNormals();
  const frontCrashBeam = new THREE.Mesh(frontBeamGeo, crashBeamSteelMat);
  frontCrashBeam.position.set(0, 0.44, 2.01);
  frontCrashBarGroup.add(frontCrashBeam);

  const eppFoamGeo = trackGeo(new THREE.BoxGeometry(1.08, 0.088, 0.05, 14, 1, 1));
  const efPos = eppFoamGeo.attributes.position;
  for (let i = 0; i < efPos.count; i++) {
    const x = efPos.getX(i);
    efPos.setZ(i, efPos.getZ(i) - x * x * 0.24);
  }
  eppFoamGeo.computeVertexNormals();
  const eppFoamBlock = new THREE.Mesh(eppFoamGeo, eppFoamMat);
  eppFoamBlock.position.set(0, 0.44, 2.058);
  frontCrashBarGroup.add(eppFoamBlock);

  const condenserCore = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.76, 0.34, 0.024)),
    aluminumMat,
  );
  condenserCore.position.set(0, 0.46, 1.87);
  frontCrashBarGroup.add(condenserCore);

  for (const side of [-1, 1] as const) {
    const tank = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.35, 12)),
      aluminumMat,
    );
    tank.position.set(side * 0.39, 0.46, 1.87);
    frontCrashBarGroup.add(tank);
  }
  for (let r = 0; r < 7; r++) {
    const fin = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.74, 0.008, 0.028)),
      darkSteelMat,
    );
    fin.position.set(0, 0.32 + r * 0.045, 1.872);
    frontCrashBarGroup.add(fin);
  }

  for (const side of [-1, 1] as const) {
    const hornBracket = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.022, 0.075, 0.012)),
      darkSteelMat,
    );
    hornBracket.position.set(side * 0.2, 0.56, 1.93);
    frontCrashBarGroup.add(hornBracket);

    const hornBody = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.046, 0.046, 0.032, 18)),
      matteTrimMat,
    );
    hornBody.rotation.x = Math.PI / 2;
    hornBody.position.set(side * 0.2, 0.58, 1.955);
    frontCrashBarGroup.add(hornBody);

    const hornCenterNut = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.038, 10)),
      chromeMat,
    );
    hornCenterNut.rotation.x = Math.PI / 2;
    hornCenterNut.position.set(side * 0.2, 0.58, 1.958);
    frontCrashBarGroup.add(hornCenterNut);

    const hornLead = new THREE.Mesh(
      trackGeo(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(side * 0.2, 0.58, 1.935),
            new THREE.Vector3(side * 0.14, 0.61, 1.91),
            new THREE.Vector3(side * 0.06, 0.63, 1.87),
          ]),
          8,
          0.004,
          6,
          false,
        ),
      ),
      side > 0 ? hornWireRedMat : matteTrimMat,
    );
    frontCrashBarGroup.add(hornLead);
  }

  const centerStrut = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.036, 0.36, 0.024)),
    darkSteelMat,
  );
  centerStrut.position.set(0, 0.51, 1.925);
  frontCrashBarGroup.add(centerStrut);

  const ambientSensor = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.008, 0.006, 0.045, 10)),
    glossBlackMat,
  );
  ambientSensor.rotation.x = Math.PI / 2;
  ambientSensor.position.set(0.03, 0.36, 1.955);
  frontCrashBarGroup.add(ambientSensor);

  registerInteractive(frontCrashBarGroup, 'front-crash-bar');

  // =========================================================================
  // 4. SEAM-EXACT 100% FLUSH SWEPT POLYGONAL HEADLAMPS + GLOW HALOS
  // =========================================================================
  const headlampSpots: THREE.SpotLight[] = [];
  const headGlowSprites: THREE.Sprite[] = [];
  const tailGlowSprites: THREE.Sprite[] = [];
  const headGlowSpriteMat = trackMat(
    new THREE.SpriteMaterial({
      map: textures.lightGlowSprite,
      color: 0xf4f9ff,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const tailGlowSpriteMat = trackMat(
    new THREE.SpriteMaterial({
      map: textures.lightGlowSprite,
      color: 0xff2626,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  for (const side of [-1, 1] as const) {
    const headlamp = buildGccHeadlampAssembly(
      side,
      {
        deepBlack: deepBlackMat,
        chrome: chromeMat,
        drlLed: drlBarMat,
        projectorBulb: halogenBulbMat,
        clearLens: headlampLensMat,
        amberTurn: amberTurnMat,
      },
      trackGeo,
      meshDensity,
    );
    root.add(headlamp);

    const [hx, hy, hz] = evalGccHeadlampPt(0.44, 0.52, side, 0.0045);
    const hlSprite = new THREE.Sprite(headGlowSpriteMat);
    hlSprite.position.set(hx, hy, hz + 0.001);
    hlSprite.scale.set(0.075, 0.055, 1);
    hlSprite.raycast = () => {};
    root.add(hlSprite);
    headGlowSprites.push(hlSprite);

    const spot = new THREE.SpotLight(0xf6f9ff, 2.2, 8.5, Math.PI / 5, 0.65, 1.8);
    spot.position.set(hx, hy, hz + 0.14);
    spot.target.position.set(side * 0.42, 0.05, 6.2);
    root.add(spot);
    root.add(spot.target);
    headlampSpots.push(spot);
  }

  // =========================================================================
  // 5. DETACHABLE REAR BUMPER + CHROME U-WING DIFFUSER + CRASH BEAM + OUTER TAILLAMPS
  // =========================================================================
  const rearBumperGroup = buildGccRearBumperAssembly(
    {
      paint: paintMat,
      deepBlack: deepBlackMat,
      glossBlack: glossBlackMat,
      chrome: chromeMat,
      reflectorRed: reflectorRedMat,
    },
    trackGeo,
    meshDensity,
  );
  root.add(rearBumperGroup);
  registerInteractive(rearBumperGroup, 'rear-bumper');

  // Outer quarter-mounted half of the 2-piece wrap-around ruby-red LED tail lamps (u = 0.34..1.0)
  for (const side of [-1, 1] as const) {
    const outerTail = buildGccTailLampSegment(
      side,
      0.34,
      1.0,
      [0, 0, 0],
      {
        deepBlack: deepBlackMat,
        tailRed: tailRedLensMat,
        tailLedBright: tailLightBarMat,
        tailReverseClear: tailReverseMat,
        amberTurn: amberTurnMat,
      },
      trackGeo,
      meshDensity,
    );
    root.add(outerTail);

    const tlSprite = new THREE.Sprite(tailGlowSpriteMat);
    tlSprite.position.set(side * 0.54, 0.86, evalRearZAtXY(0.54, 0.86, -0.022));
    tlSprite.scale.set(0.24, 0.14, 1);
    tlSprite.raycast = () => {};
    root.add(tlSprite);
    tailGlowSprites.push(tlSprite);
  }

  // Internal Rear Crash Reinforcement Beam (revealed when rear bumper opens!)
  const rearCrashBarGroup = new THREE.Group();
  rearCrashBarGroup.name = 'RearCrashBarAssembly';
  rearCrashBarGroup.visible = false;
  root.add(rearCrashBarGroup);

  for (const side of [-1, 1] as const) {
    const rearCrushCan = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.1, 0.1, 0.14)),
      darkSteelMat,
    );
    rearCrushCan.position.set(side * 0.44, 0.46, -1.94);
    rearCrashBarGroup.add(rearCrushCan);

    const cabinVent = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.14, 0.09, 0.025)),
      matteTrimMat,
    );
    cabinVent.position.set(side * 0.56, 0.36, -1.93);
    rearCrashBarGroup.add(cabinVent);
  }

  const rearBeamGeo = trackGeo(new THREE.BoxGeometry(1.22, 0.095, 0.058, 16, 1, 1));
  const rbPos = rearBeamGeo.attributes.position;
  for (let i = 0; i < rbPos.count; i++) {
    const x = rbPos.getX(i);
    rbPos.setZ(i, rbPos.getZ(i) + x * x * 0.2);
  }
  rearBeamGeo.computeVertexNormals();
  const rearCrashBeam = new THREE.Mesh(rearBeamGeo, crashBeamSteelMat);
  rearCrashBeam.position.set(0, 0.46, -2.02);
  rearCrashBarGroup.add(rearCrashBeam);

  const rearFoamGeo = trackGeo(new THREE.BoxGeometry(1.04, 0.078, 0.045, 14, 1, 1));
  const rfPos = rearFoamGeo.attributes.position;
  for (let i = 0; i < rfPos.count; i++) {
    const x = rfPos.getX(i);
    rfPos.setZ(i, rfPos.getZ(i) + x * x * 0.2);
  }
  rearFoamGeo.computeVertexNormals();
  const rearFoam = new THREE.Mesh(rearFoamGeo, eppFoamMat);
  rearFoam.position.set(0, 0.46, -2.068);
  rearCrashBarGroup.add(rearFoam);

  // =========================================================================
  // 6. ARTICULATED HOOD + HYPER-DETAILED 1.6L SMARTSTREAM G1.6 ENGINE BAY
  // =========================================================================
  const engineBayHandle = buildHyperEngineBay({
    textures,
    trackGeo,
    trackMat,
    registerInteractive,
    sharedMats: {
      matteTrim: matteTrimMat,
      glossBlack: glossBlackMat,
      aluminum: aluminumMat,
      darkSteel: darkSteelMat,
      chrome: chromeMat,
      engineCover: engineCoverMat,
    },
  });
  // Nestled cleanly lower so every cap, cover & hose clears the sleek curved 2020 GCC hood
  engineBayHandle.group.position.set(0, 0.432, 1.38);
  root.add(engineBayHandle.group);

  const hoodPivotPos: [number, number, number] = [
    0,
    GCC_ACCENT_DIMS.hoodHingeY,
    GCC_ACCENT_DIMS.hoodHingeZ,
  ];
  const hoodPivot = new THREE.Group();
  hoodPivot.position.set(...hoodPivotPos);
  root.add(hoodPivot);

  const hoodPanel = new THREE.Mesh(
    trackGeo(createGccHoodPanelGeometry(hoodPivotPos, meshDensity)),
    paintMat,
  );
  hoodPanel.castShadow = true;
  hoodPanel.receiveShadow = true;
  hoodPivot.add(hoodPanel);

  // Molded acoustic under-hood insulation pad, stamped rails & latch striker (tucked cleanly under hood skin)
  const hoodLiner = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.86, 0.012, 0.68, 0.05, 0.004)),
    matteTrimMat,
  );
  hoodLiner.position.set(0, -0.145, 0.56);
  hoodLiner.rotation.x = 0.24;
  hoodPivot.add(hoodLiner);

  for (const side of [-1, 1] as const) {
    const hoodRail = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.042, 0.016, 0.72, 0.01, 0.004)),
      darkSteelMat,
    );
    hoodRail.position.set(side * 0.46, -0.155, 0.56);
    hoodRail.rotation.x = 0.245;
    hoodPivot.add(hoodRail);
  }

  const hoodStriker = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.018, 0.004, 8, 16, Math.PI)),
    chromeMat,
  );
  hoodStriker.position.set(0, -0.275, 1.16);
  hoodStriker.rotation.z = Math.PI;
  hoodPivot.add(hoodStriker);

  // =========================================================================
  // 7. ARTICULATED REAR TRUNK DECKLID + 13.7 CU. FT. CARGO BAY
  // =========================================================================
  const trunkCargo = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.98, 0.05, 0.4)),
    carpetMat,
  );
  trunkCargo.position.set(0, 0.6, -1.78);
  root.add(trunkCargo);

  const trunkWallLeft = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.04, 0.24, 0.38)),
    carpetMat,
  );
  trunkWallLeft.position.set(0.47, 0.72, -1.78);
  root.add(trunkWallLeft);

  const trunkWallRight = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.04, 0.24, 0.38)),
    carpetMat,
  );
  trunkWallRight.position.set(-0.47, 0.72, -1.78);
  root.add(trunkWallRight);

  const trunkPivotPos: [number, number, number] = [
    0,
    GCC_ACCENT_DIMS.trunkHingeY,
    GCC_ACCENT_DIMS.trunkHingeZ,
  ];
  const trunkPivot = new THREE.Group();
  trunkPivot.position.set(...trunkPivotPos);
  root.add(trunkPivot);

  const trunkDeckMesh = new THREE.Mesh(
    trackGeo(createGccTrunkDeckGeometry(trunkPivotPos, meshDensity)),
    paintMat,
  );
  trunkDeckMesh.castShadow = true;
  trunkDeckMesh.receiveShadow = true;
  trunkPivot.add(trunkDeckMesh);

  const trunkRearFaceMesh = new THREE.Mesh(
    trackGeo(createGccTrunkRearFaceGeometry(trunkPivotPos, meshDensity)),
    paintMat,
  );
  trunkRearFaceMesh.castShadow = true;
  trunkRearFaceMesh.receiveShadow = true;
  trunkPivot.add(trunkRearFaceMesh);

  // Inner trunk-mounted half of 2-piece ruby-red LED tail lamps (moves up with trunk lid!)
  for (const side of [-1, 1] as const) {
    trunkPivot.add(
      buildGccTailLampSegment(
        side,
        0.0,
        0.34,
        trunkPivotPos,
        {
          deepBlack: deepBlackMat,
          tailRed: tailRedLensMat,
          tailLedBright: tailLightBarMat,
          tailReverseClear: tailReverseMat,
          amberTurn: amberTurnMat,
        },
        trackGeo,
        meshDensity,
      ),
    );
  }

  // Molded inner trunk liner & gooseneck hinges (tucked cleanly under decklid)
  const trunkInnerLiner = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.84, 0.014, 0.26, 0.04, 0.004)),
    matteTrimMat,
  );
  trunkInnerLiner.position.set(0, -0.068, -0.18);
  trunkInnerLiner.rotation.x = -0.1;
  trunkPivot.add(trunkInnerLiner);

  for (const side of [-1, 1] as const) {
    const hingeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.44, -0.02, -0.04),
      new THREE.Vector3(side * 0.44, -0.14, -0.13),
      new THREE.Vector3(side * 0.44, -0.04, -0.24),
    ]);
    trunkPivot.add(
      new THREE.Mesh(
        trackGeo(new THREE.TubeGeometry(hingeCurve, 10, 0.0085, 6, false)),
        darkSteelMat,
      ),
    );
  }

  // Centered Rear Hyundai H Emblem + dark-chrome backing + reverse camera pod (seated proud on sculpted trunk face!)
  const [, embY, embSurfZ] = evalRearFasciaSculpted(0, 0.87);
  const rearEmbRimGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.072, 0.012, 28));
  rearEmbRimGeo.rotateX(Math.PI / 2);
  rearEmbRimGeo.scale(1.0, 0.52, 1.0);
  const rearEmbRim = new THREE.Mesh(rearEmbRimGeo, darkChromeMat);
  rearEmbRim.position.set(0, embY - trunkPivotPos[1], embSurfZ - 0.008 - trunkPivotPos[2]);
  trunkPivot.add(rearEmbRim);

  const rearEmblem = createGccHyundaiEmblem(0.068, chromeMat, trackGeo, meshDensity);
  rearEmblem.position.set(0, embY - trunkPivotPos[1], embSurfZ - 0.019 - trunkPivotPos[2]);
  rearEmblem.rotation.y = Math.PI;
  trunkPivot.add(rearEmblem);

  const revCamPod = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.052, 0.018, 0.02)),
    glossBlackMat,
  );
  revCamPod.position.set(
    0,
    0.848 - trunkPivotPos[1],
    evalRearZAtXY(0, 0.848, 0.006) - trunkPivotPos[2],
  );
  trunkPivot.add(revCamPod);

  // Clean recessed GCC rear license plate sitting flush on the visible face of the trapezoidal trunk trough
  const [, plateY, recessWallZ] = evalRearFasciaSculpted(0, 0.68);
  const plateFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.395, 0.102, 0.008)),
    darkChromeMat,
  );
  plateFrame.position.set(0, plateY - trunkPivotPos[1], recessWallZ - 0.006 - trunkPivotPos[2]);
  trunkPivot.add(plateFrame);

  const rearPlateMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.licensePlate,
      roughness: 0.34,
      metalness: 0.06,
    }),
  );
  const rearPlate = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.376, 0.086, 0.009)),
    rearPlateMat,
  );
  rearPlate.position.set(0, plateY - trunkPivotPos[1], recessWallZ - 0.011 - trunkPivotPos[2]);
  rearPlate.rotation.y = Math.PI;
  trunkPivot.add(rearPlate);

  // Upper-left trunk ACCENT chrome badge (+X is left when looking at the rear)
  const accentBadgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.rearBadgeAccent,
      transparent: true,
      roughness: 0.16,
      metalness: 0.94,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
  );
  const accentBadge = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.18, 0.032)),
    accentBadgeMat,
  );
  accentBadge.position.set(
    0.46,
    0.945 - trunkPivotPos[1],
    evalRearZAtXY(0.46, 0.945, -0.015) - trunkPivotPos[2],
  );
  accentBadge.rotation.y = Math.PI;
  trunkPivot.add(accentBadge);

  // =========================================================================
  // 8. ARTICULATED FRONT DOORS (EXACT FLANK SURFACE + GLASS + MIRROR + DOOR CARD)
  // =========================================================================
  const leftDoorPivotPos: [number, number, number] = [0.84, 0.54, GCC_ACCENT_DIMS.doorFrontZ];
  const rightDoorPivotPos: [number, number, number] = [-0.84, 0.54, GCC_ACCENT_DIMS.doorFrontZ];

  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.position.set(...leftDoorPivotPos);
  root.add(leftDoorPivot);

  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.position.set(...rightDoorPivotPos);
  root.add(rightDoorPivot);

  // Recessed body-side door jamb sills & B-pillar striker posts (visible when doors open!)
  for (const side of [-1, 1] as const) {
    const sillJamb = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.085, 0.055, 0.88, 0.015, 0.005)),
      matteTrimMat,
    );
    sillJamb.position.set(side * 0.77, 0.24, 0.31);
    root.add(sillJamb);

    const bStrikerPost = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.072, 0.66, 0.075, 0.012, 0.005)),
      darkSteelMat,
    );
    bStrikerPost.position.set(side * 0.775, 0.58, -0.15);
    root.add(bStrikerPost);

    const doorStrikerU = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.014, 0.0035, 8, 14, Math.PI)),
      chromeMat,
    );
    doorStrikerU.rotation.y = Math.PI / 2;
    doorStrikerU.position.set(side * 0.81, 0.68, -0.15);
    root.add(doorStrikerU);
  }

  const buildFrontDoor = (pivot: THREE.Group, side: 1 | -1) => {
    const pPos: [number, number, number] = [pivot.position.x, pivot.position.y, pivot.position.z];

    // Exact vertex-matched Class-A front door outer sheetmetal skin with G2 seam normals!
    const doorSkin = new THREE.Mesh(
      trackGeo(
        createGccSideFlankSegment(
          side,
          GCC_ACCENT_DIMS.doorRearZ,
          GCC_ACCENT_DIMS.doorFrontZ,
          GCC_ACCENT_DIMS.doorBottomV,
          1.0,
          pPos,
          meshDensity,
        ),
      ),
      paintMat,
    );
    doorSkin.castShadow = true;
    doorSkin.receiveShadow = true;
    pivot.add(doorSkin);

    // Inner sheetmetal perimeter flanges tucked strictly inside outer door skin (zero clipping!)
    const doorEndCap = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.044, 0.58, 0.026, 0.008, 0.004)),
      paintMat,
    );
    doorEndCap.position.set(-side * 0.062, 0.03, -0.885);
    pivot.add(doorEndCap);

    const doorBottomHem = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.044, 0.024, 0.85, 0.008, 0.004)),
      paintMat,
    );
    doorBottomHem.position.set(-side * 0.062, -0.275, -0.45);
    pivot.add(doorBottomHem);

    // Molded interior door card, cloth armrest, switches, chrome latch & speaker grille
    const card = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.04, 0.56, 0.82, 0.02, 0.006)),
      dashCharcoalMat,
    );
    card.position.set(-side * 0.048, 0.02, -0.44);
    pivot.add(card);

    const armrest = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.06, 0.05, 0.4, 0.016, 0.006)),
      bolsterClothMat,
    );
    armrest.position.set(-side * 0.07, -0.02, -0.45);
    pivot.add(armrest);

    const switchPod = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.032, 0.014, 0.14)),
      glossBlackMat,
    );
    switchPod.position.set(-side * 0.072, 0.01, -0.34);
    pivot.add(switchPod);

    const innerLatch = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.02, 0.024, 0.092)),
      chromeMat,
    );
    innerLatch.position.set(-side * 0.064, 0.15, -0.24);
    pivot.add(innerLatch);

    const speakerGrille = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.072, 0.072, 0.012, 18)),
      matteTrimMat,
    );
    speakerGrille.rotation.z = Math.PI / 2;
    speakerGrille.position.set(-side * 0.062, -0.15, -0.22);
    pivot.add(speakerGrille);

    // Sculpted chrome-topped pull exterior front door handle + dark finger-cup recess along tornado crease
    const [hx, hy, hz] = evalGccFlank(0.02, 0.8, side, false);
    const handleGroup = new THREE.Group();
    handleGroup.position.set(hx + side * 0.008 - pPos[0], hy - pPos[1], hz - pPos[2]);
    const frontCup = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.015, 0.088, 6, 10)),
      deepBlackMat,
    );
    frontCup.rotation.x = Math.PI / 2;
    frontCup.scale.set(0.28, 1.0, 1.0);
    frontCup.position.set(side * -0.006, -0.004, 0);
    handleGroup.add(frontCup);
    const grip = new THREE.Mesh(
      trackGeo(new THREE.CapsuleGeometry(0.012, 0.124, 10, 16)),
      chromeMat,
    );
    grip.rotation.x = Math.PI / 2;
    handleGroup.add(grip);
    const base = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.016, 0.02, 0.138, 0.006, 0.004)),
      paintMat,
    );
    base.position.x = side * -0.005;
    handleGroup.add(base);
    pivot.add(handleGroup);

    // Exact-fit curved front-door side glass (swings open with the door!)
    const frontGlass = new THREE.Mesh(
      trackGeo(createGccFrontDoorGlassGeometry(side, pPos, meshDensity)),
      glassMat,
    );
    frontGlass.renderOrder = 4;
    pivot.add(frontGlass);

    // Front-door bright chrome lower window beltline molding
    const frontBeltStrip = new THREE.Mesh(
      trackGeo(createGccFrontDoorChromeBeltGeometry(side, pPos, meshDensity)),
      chromeMat,
    );
    pivot.add(frontBeltStrip);

    // Sculpted Organic Dual-Tone Side Mirror with Curved Aerodynamic Fairing & LED Repeater (synced to forward A-pillar!)
    const mirrorZ = 0.70;
    const [mx, my] = evalGccFlank(mirrorZ, 1.0, side, false);
    const mirrorGroup = buildGccSculptedSideMirror(
      side,
      {
        paint: paintMat,
        deepBlack: deepBlackMat,
        amberTurn: amberTurnMat,
        chrome: chromeMat,
      },
      trackGeo,
      meshDensity,
    );
    mirrorGroup.position.set(mx - pPos[0], my + 0.012 - pPos[1], mirrorZ - pPos[2]);
    pivot.add(mirrorGroup);
  };

  buildFrontDoor(leftDoorPivot, 1);
  buildFrontDoor(rightDoorPivot, -1);

  // =========================================================================
  // 9. HYPER-DETAILED INTERACTIVE CABIN INTERIOR
  // =========================================================================
  const cabinHandle = buildHyperCabinInterior({
    textures,
    isSoftwareGl,
    trackGeo,
    trackMat,
    registerInteractive,
    sharedMats: {
      matteTrim: matteTrimMat,
      glossBlack: glossBlackMat,
      aluminum: aluminumMat,
      chrome: chromeMat,
      dashCharcoal: dashCharcoalMat,
      seatCloth: seatClothMat,
      bolsterCloth: bolsterClothMat,
      carpet: carpetMat,
      headliner: headlinerMat,
    },
  });
  // Precision cabin alignment inside the sleek fastback Class-A greenhouse (zero glass poke-through!)
  cabinHandle.group.position.set(0, -0.042, -0.085);
  root.add(cabinHandle.group);
  const { steeringWheelPivot } = cabinHandle;

  // =========================================================================
  // 10. SUSPENSION, EXHAUST & 16" DUAL-TONE SPLIT-5-SPOKE TURBINE WHEELS
  // =========================================================================
  const springCoilMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a1e24,
      metalness: 0.42,
      roughness: 0.36,
    }),
  );
  const exhaustSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8e96a0,
      bumpMap: textures.brushedMetalBump,
      bumpScale: 0.004,
      metalness: 0.78,
      roughness: 0.44,
    }),
  );

  const suspensionGroup = new THREE.Group();
  suspensionGroup.name = 'AccentChassisSuspensionAndExhaust';
  root.add(suspensionGroup);

  const frontCoilSpringGeo = trackGeo(createHelicalSpringGeometry(0.056, 0.25, 6, 0.0075, 48, 6));
  const rearCoilSpringGeo = trackGeo(createHelicalSpringGeometry(0.048, 0.21, 5.5, 0.007, 42, 6));

  for (const side of [-1, 1] as const) {
    const strutPivot = new THREE.Group();
    strutPivot.position.set(side * 0.56, 0.34, GCC_ACCENT_DIMS.frontAxleZ);
    strutPivot.rotation.z = side * 0.14;
    suspensionGroup.add(strutPivot);

    const strutTube = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.024, 0.026, 0.4, 14)),
      glossBlackMat,
    );
    strutTube.position.y = 0.17;
    strutPivot.add(strutTube);

    const chromePistonRod = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.24, 12)),
      chromeMat,
    );
    chromePistonRod.position.y = 0.34;
    strutPivot.add(chromePistonRod);

    const frontSpring = new THREE.Mesh(frontCoilSpringGeo, springCoilMat);
    frontSpring.position.y = 0.21;
    strutPivot.add(frontSpring);

    const springPerch = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.068, 0.045, 0.018, 16)),
      darkSteelMat,
    );
    springPerch.position.y = 0.21;
    strutPivot.add(springPerch);

    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.31, 0.24, GCC_ACCENT_DIMS.frontAxleZ + 0.06),
      new THREE.Vector3(side * 0.61, 0.245, GCC_ACCENT_DIMS.frontAxleZ),
      new THREE.Vector3(side * 0.32, 0.24, GCC_ACCENT_DIMS.frontAxleZ - 0.18),
    ]);
    suspensionGroup.add(
      new THREE.Mesh(trackGeo(new THREE.TubeGeometry(armCurve, 14, 0.017, 8, false)), darkSteelMat),
    );

    const cvShaft = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.44, 12)),
      darkSteelMat,
    );
    cvShaft.rotation.z = Math.PI / 2;
    cvShaft.position.set(side * 0.44, 0.32, GCC_ACCENT_DIMS.frontAxleZ + 0.02);
    suspensionGroup.add(cvShaft);

    for (const bx of [0.26, 0.59]) {
      const cvBoot = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.022, 0.044, 0.085, 14)),
        matteTrimMat,
      );
      cvBoot.rotation.z = (side * Math.PI) / 2;
      cvBoot.position.set(side * bx, 0.32, GCC_ACCENT_DIMS.frontAxleZ + 0.02);
      suspensionGroup.add(cvBoot);
    }

    const trailingArm = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.046, 0.056, 0.42, 0.01, 0.005)),
      darkSteelMat,
    );
    trailingArm.position.set(side * 0.58, 0.29, GCC_ACCENT_DIMS.rearAxleZ + 0.16);
    suspensionGroup.add(trailingArm);

    const rearSpring = new THREE.Mesh(rearCoilSpringGeo, springCoilMat);
    rearSpring.position.set(side * 0.54, 0.29, GCC_ACCENT_DIMS.rearAxleZ + 0.05);
    suspensionGroup.add(rearSpring);

    const rearShock = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 12)),
      glossBlackMat,
    );
    rearShock.position.set(side * 0.58, 0.42, GCC_ACCENT_DIMS.rearAxleZ - 0.07);
    rearShock.rotation.x = 0.14;
    suspensionGroup.add(rearShock);
  }

  const frontSubframe = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.68, 0.042, 0.48, 0.03, 0.006)),
    darkSteelMat,
  );
  frontSubframe.position.set(0, 0.23, GCC_ACCENT_DIMS.frontAxleZ - 0.04);
  suspensionGroup.add(frontSubframe);

  const rearTorsionBeam = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(1.16, 0.052, 0.068, 0.014, 0.006)),
    darkSteelMat,
  );
  rearTorsionBeam.position.set(0, 0.29, GCC_ACCENT_DIMS.rearAxleZ + 0.22);
  suspensionGroup.add(rearTorsionBeam);

  // Underbody Exhaust System
  const exhaustPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.02, 0.24, 1.18),
    new THREE.Vector3(0.04, 0.21, 0.58),
    new THREE.Vector3(0.04, 0.21, -0.35),
    new THREE.Vector3(0.18, 0.23, -1.08),
    new THREE.Vector3(0.32, 0.25, -1.55),
    new THREE.Vector3(0.36, 0.24, -2.04),
  ]);
  suspensionGroup.add(
    new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(exhaustPath, 32, 0.022, 10, false)),
      exhaustSteelMat,
    ),
  );

  const catConverter = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.054, 0.054, 0.34, 16)).rotateX(Math.PI / 2),
    exhaustSteelMat,
  );
  catConverter.position.set(0.04, 0.21, 0.45);
  suspensionGroup.add(catConverter);

  const midResonator = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.38, 16)).rotateX(Math.PI / 2),
    exhaustSteelMat,
  );
  midResonator.position.set(0.04, 0.21, -0.38);
  suspensionGroup.add(midResonator);

  const rearMuffler = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.24, 0.125, 0.42, 0.036, 0.012)),
    exhaustSteelMat,
  );
  rearMuffler.position.set(0.32, 0.25, -1.68);
  suspensionGroup.add(rearMuffler);

  const tailpipeTip = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.028, 0.025, 0.12, 16)).rotateX(Math.PI / 2),
    chromeMat,
  );
  tailpipeTip.position.set(0.36, 0.235, -2.06);
  suspensionGroup.add(tailpipeTip);

  // Wheels, Calipers & Tire Contact Shadows
  const frontSteerPivots: THREE.Group[] = [];
  const wheelSpinGroups: THREE.Group[] = [];
  const wheelShadowMeshes: THREE.Mesh[] = [];
  const wheelShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.wheelShadowDisc,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
  );
  const sharedWheelShadowGeo = trackGeo(new THREE.PlaneGeometry(0.46, 0.72));
  sharedWheelShadowGeo.rotateX(-Math.PI / 2);

  const sharedCaliperBodyGeo = trackGeo(
    createBeveledBoxGeometry(0.052, 0.105, 0.068, 0.012, 0.007),
  );
  const sharedDrumBackingGeo = trackGeo(new THREE.CylinderGeometry(0.122, 0.122, 0.012, 24));
  sharedDrumBackingGeo.rotateZ(Math.PI / 2);

  const wheelKnuckles: Array<{
    group: THREE.Group;
    baseX: number;
    baseY: number;
    baseZ: number;
    side: 1 | -1;
    isFront: boolean;
  }> = [];

  const wheelCoords: Array<{ x: number; z: number; isFront: boolean; side: 1 | -1 }> = [
    { x: GCC_ACCENT_DIMS.wheelTrackHalf, z: GCC_ACCENT_DIMS.frontAxleZ, isFront: true, side: 1 },
    { x: -GCC_ACCENT_DIMS.wheelTrackHalf, z: GCC_ACCENT_DIMS.frontAxleZ, isFront: true, side: -1 },
    { x: GCC_ACCENT_DIMS.wheelTrackHalf, z: GCC_ACCENT_DIMS.rearAxleZ, isFront: false, side: 1 },
    { x: -GCC_ACCENT_DIMS.wheelTrackHalf, z: GCC_ACCENT_DIMS.rearAxleZ, isFront: false, side: -1 },
  ];

  for (const wc of wheelCoords) {
    const knuckle = new THREE.Group();
    knuckle.position.set(wc.x, GCC_ACCENT_DIMS.tireOuterRadius, wc.z);
    root.add(knuckle);
    wheelKnuckles.push({
      group: knuckle,
      baseX: wc.x,
      baseY: GCC_ACCENT_DIMS.tireOuterRadius,
      baseZ: wc.z,
      side: wc.side,
      isFront: wc.isFront,
    });

    const wShadow = new THREE.Mesh(sharedWheelShadowGeo, wheelShadowMat);
    wShadow.position.set(wc.x, 0.004, wc.z);
    wShadow.raycast = () => {};
    root.add(wShadow);
    wheelShadowMeshes.push(wShadow);

    if (wc.isFront) {
      frontSteerPivots.push(knuckle);
      const caliper = new THREE.Mesh(sharedCaliperBodyGeo, caliperMat);
      caliper.position.set(wc.side * 0.018, 0.032, -0.105);
      knuckle.add(caliper);
    } else {
      const backingPlate = new THREE.Mesh(sharedDrumBackingGeo, darkSteelMat);
      backingPlate.position.x = -wc.side * 0.022;
      knuckle.add(backingPlate);
    }

    const spinGroup = buildGcc16InchTurbineWheelSpinGroup(
      {
        tireRubber: tireMat,
        tireSidewall: tireSidewallMat,
        alloySilver: silverWheelMat,
        gunmetalAlloy: gunmetalAlloyMat,
        deepBlack: deepBlackMat,
        brakeSteel: rotorMat,
        chrome: chromeMat,
      },
      wc.side,
      wc.isFront,
      trackGeo,
      meshDensity,
    );
    knuckle.add(spinGroup);
    wheelSpinGroups.push(spinGroup);

    registerInteractive(knuckle, 'wheel-brake-assembly');
  }

  // =========================================================================
  // 11. ZERO-GC STARK OUTER DISASSEMBLY TETHER LINES
  // =========================================================================
  const STARK_TETHER_COUNT = 11;
  const starkTetherPositions = new Float32Array(STARK_TETHER_COUNT * 2 * 3);
  const starkTetherGeo = trackGeo(new THREE.BufferGeometry());
  starkTetherGeo.setAttribute('position', new THREE.BufferAttribute(starkTetherPositions, 3));
  const starkTetherMat = trackMat(
    new THREE.LineBasicMaterial({
      color: 0x60a5fa,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
  );
  const starkTetherLines = new THREE.LineSegments(starkTetherGeo, starkTetherMat);
  starkTetherLines.frustumCulled = false;
  starkTetherLines.visible = false;
  root.add(starkTetherLines);

  const setStarkTether = (
    idx: number,
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
  ) => {
    const o = idx * 6;
    starkTetherPositions[o] = ax;
    starkTetherPositions[o + 1] = ay;
    starkTetherPositions[o + 2] = az;
    starkTetherPositions[o + 3] = bx;
    starkTetherPositions[o + 4] = by;
    starkTetherPositions[o + 5] = bz;
  };

  // =========================================================================
  // 12. ANIMATION, KINEMATICS, PAINT, X-RAY, SECTION-CUT & CALLOUTS
  // =========================================================================
  let doorAngle = 0;
  let hoodAngle = 0;
  let trunkAngle = 0;
  let frontBumperVal = 0;
  let rearBumperVal = 0;
  let starkExplodeVal = 0;
  let engineExplodeVal = 0;
  let steerRad = THREE.MathUtils.degToRad(clampSteerAngle(-12));

  let spotLightsEnabled = initialProfile.headlightSpotLights;
  let currentTransmissionOn = useTransmission;
  cabinHandle.applyQuality(initialProfile);
  for (const spot of headlampSpots) {
    spot.visible = spotLightsEnabled;
  }

  const applyPaint = (finish: ExteriorFinish) => {
    paintMat.color.set(finish.hex);
    paintMat.metalness = finish.metalness;
    paintMat.roughness = Math.max(0.08, finish.roughness * 0.65);
    paintMat.clearcoat = 1.0;
    paintMat.clearcoatRoughness = Math.max(0.018, finish.clearcoatRoughness * 0.36);
    const flakeScale = 0.012 + finish.flakeIntensity * 0.032;
    paintMat.normalScale.set(flakeScale, flakeScale);
    proceduralXrayMat.uniforms.uBaseColor.value
      .set(finish.hex)
      .lerp(new THREE.Color(0xaed4f4), 0.48);
  };

  const applyInterior = (finish: InteriorFinish) => {
    seatClothMat.color.set(finish.seatHex);
    bolsterClothMat.color.set(finish.bolsterHex);
    headlinerMat.color.set(finish.headlinerHex);
    carpetMat.color.set(finish.carpetHex);
  };

  const applyQuality = (profile: PerformanceProfile) => {
    spotLightsEnabled = profile.headlightSpotLights;
    for (const spot of headlampSpots) {
      spot.visible = spotLightsEnabled;
      if (!spotLightsEnabled) spot.intensity = 0;
    }

    const nextTransmission = profile.transmission && !isSoftwareGl;
    if (nextTransmission !== currentTransmissionOn) {
      currentTransmissionOn = nextTransmission;
      glassMat.transmission = nextTransmission ? 0.14 : 0;
      glassMat.opacity = nextTransmission ? 0.96 : 0.94;
      glassMat.needsUpdate = true;
      headlampLensMat.transmission = nextTransmission ? 0.88 : 0;
      headlampLensMat.opacity = nextTransmission ? 0.88 : 0.2;
      headlampLensMat.needsUpdate = true;
    }

    cabinHandle.applyQuality(profile);
  };

  // Track painted exterior meshes so procedural bodyXray swaps cleanly to Fresnel shader
  const paintedExteriorMeshes: THREE.Mesh[] = [];
  const exteriorClipMaterials = new Set<THREE.Material>([
    paintMat,
    proceduralXrayMat,
    deepBlackMat,
    glossBlackMat,
    matteTrimMat,
    glassMat,
    chromeMat,
    darkChromeMat,
    headlampLensMat,
    tailRedLensMat,
    reflectorRedMat,
  ]);
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && m.material === paintMat) {
      paintedExteriorMeshes.push(m);
    }
  });

  let xrayActiveOnProcedural = false;
  let isolatedPartId: InteractivePartId | null = null;

  const syncProceduralXray = (bodyXray: number, hologramOn: boolean) => {
    if (isolatedPartId !== null) return;
    const shouldXray = !hologramOn && bodyXray > 0.02;
    if (shouldXray !== xrayActiveOnProcedural) {
      xrayActiveOnProcedural = shouldXray;
      for (const m of paintedExteriorMeshes) {
        m.material = shouldXray ? proceduralXrayMat : paintMat;
      }
    }
    if (shouldXray) {
      proceduralXrayMat.uniforms.uStrength.value = 1.0 - Math.min(1, bodyXray) * 0.42;
    }
  };

  const updateKinematics = (
    state: VehicleInteractiveState,
    dt: number,
    elapsed: number,
    allowIdleHover: boolean,
  ): boolean => {
    let stillMoving = false;

    const targetDoor = state.doorsOpen ? THREE.MathUtils.degToRad(68) : 0;
    const targetHood = state.hoodOpen ? THREE.MathUtils.degToRad(58) : 0;
    const targetTrunk = state.trunkOpen ? THREE.MathUtils.degToRad(54) : 0;
    const targetFrontBumper = state.frontBumperOpen ? 1 : 0;
    const targetRearBumper = state.rearBumperOpen ? 1 : 0;
    const targetStark = THREE.MathUtils.clamp(state.starkExplode, 0, 1);
    const targetEngineExplode = THREE.MathUtils.clamp(state.engineExplode, 0, 1);
    const targetSteer = THREE.MathUtils.degToRad(clampSteerAngle(state.steerAngleDeg));

    const prevDoor = doorAngle;
    const prevHood = hoodAngle;
    const prevTrunk = trunkAngle;
    const prevFrontBumper = frontBumperVal;
    const prevRearBumper = rearBumperVal;
    const prevStark = starkExplodeVal;
    const prevEngineExplode = engineExplodeVal;
    const prevSteer = steerRad;

    doorAngle = dampValue(doorAngle, targetDoor, 9.0, dt);
    hoodAngle = dampValue(hoodAngle, targetHood, 8.5, dt);
    trunkAngle = dampValue(trunkAngle, targetTrunk, 8.0, dt);
    frontBumperVal = dampValue(frontBumperVal, targetFrontBumper, 7.5, dt);
    rearBumperVal = dampValue(rearBumperVal, targetRearBumper, 7.5, dt);
    starkExplodeVal = dampValue(starkExplodeVal, targetStark, 5.2, dt);
    engineExplodeVal = dampValue(engineExplodeVal, targetEngineExplode, 5.2, dt);
    steerRad = dampValue(steerRad, targetSteer, 10.0, dt);

    if (
      Math.abs(doorAngle - targetDoor) > 0.001 ||
      Math.abs(hoodAngle - targetHood) > 0.001 ||
      Math.abs(trunkAngle - targetTrunk) > 0.001 ||
      Math.abs(frontBumperVal - targetFrontBumper) > 0.001 ||
      Math.abs(rearBumperVal - targetRearBumper) > 0.001 ||
      Math.abs(starkExplodeVal - targetStark) > 0.001 ||
      Math.abs(engineExplodeVal - targetEngineExplode) > 0.001 ||
      Math.abs(steerRad - targetSteer) > 0.001 ||
      Math.abs(doorAngle - prevDoor) > 0.0005 ||
      Math.abs(hoodAngle - prevHood) > 0.0005 ||
      Math.abs(trunkAngle - prevTrunk) > 0.0005 ||
      Math.abs(frontBumperVal - prevFrontBumper) > 0.0005 ||
      Math.abs(rearBumperVal - prevRearBumper) > 0.0005 ||
      Math.abs(starkExplodeVal - prevStark) > 0.0005 ||
      Math.abs(engineExplodeVal - prevEngineExplode) > 0.0005 ||
      Math.abs(steerRad - prevSteer) > 0.0005
    ) {
      stillMoving = true;
    }

    const hoverAmp = allowIdleHover && starkExplodeVal > 0.04 ? starkExplodeVal * 0.018 : 0;
    if (allowIdleHover && starkExplodeVal > 0.04) {
      stillMoving = true;
    }

    // Front Bumper Detach + Stark Forward Float
    const frontSlide = Math.max(frontBumperVal * 0.62, starkExplodeVal * 1.02);
    frontBumperGroup.position.set(
      0,
      starkExplodeVal * 0.08 + Math.sin(elapsed * 1.55) * hoverAmp,
      frontSlide,
    );
    const showFrontCrash = frontBumperVal > 0.02 || starkExplodeVal > 0.02;
    frontCrashBarGroup.visible = showFrontCrash;
    if (showFrontCrash) {
      frontCrashBarGroup.position.set(0, starkExplodeVal * 0.02, starkExplodeVal * 0.34);
    }

    // Rear Bumper Detach + Stark Rearward Float
    const rearSlide = Math.max(rearBumperVal * 0.68, starkExplodeVal * 0.98);
    rearBumperGroup.position.set(
      0,
      starkExplodeVal * 0.07 + Math.sin(elapsed * 1.45 + 1.1) * hoverAmp,
      -rearSlide,
    );
    const showRearCrash = rearBumperVal > 0.02 || starkExplodeVal > 0.02;
    rearCrashBarGroup.visible = showRearCrash;
    if (showRearCrash) {
      rearCrashBarGroup.position.set(0, starkExplodeVal * 0.02, -starkExplodeVal * 0.28);
    }

    // Roof / Greenhouse Assembly Floats Upward in Stark Explode
    roofAssemblyGroup.position.set(
      0,
      starkExplodeVal * 0.82 + Math.sin(elapsed * 1.25 + 2.0) * hoverAmp,
      -starkExplodeVal * 0.06,
    );

    // Front Doors Hinge Outward
    const doorOutX = starkExplodeVal * 0.76;
    const doorUpY = starkExplodeVal * 0.14;
    leftDoorPivot.position.set(
      leftDoorPivotPos[0] + doorOutX,
      leftDoorPivotPos[1] + doorUpY + Math.sin(elapsed * 1.65 + 0.6) * hoverAmp,
      leftDoorPivotPos[2],
    );
    rightDoorPivot.position.set(
      rightDoorPivotPos[0] - doorOutX,
      rightDoorPivotPos[1] + doorUpY + Math.sin(elapsed * 1.65 + 1.9) * hoverAmp,
      rightDoorPivotPos[2],
    );
    leftDoorPivot.rotation.y = -(doorAngle + starkExplodeVal * 0.34);
    rightDoorPivot.rotation.y = doorAngle + starkExplodeVal * 0.34;

    // Articulated Hood Lifts Cleanly From Cowl Hinge
    const hoodLiftY = Math.max(starkExplodeVal * 0.86, engineExplodeVal * 0.56);
    const hoodSlideZ = Math.max(starkExplodeVal * 0.24, engineExplodeVal * -0.16);
    const hoodExtraTilt = Math.max(starkExplodeVal * 0.18, engineExplodeVal * 0.24);
    hoodPivot.position.set(
      hoodPivotPos[0],
      hoodPivotPos[1] + hoodLiftY + Math.sin(elapsed * 1.35 + 0.3) * hoverAmp,
      hoodPivotPos[2] + hoodSlideZ,
    );
    hoodPivot.rotation.x = -(hoodAngle + hoodExtraTilt);

    // Articulated Trunk Decklid Lifts From Rear Glass Base Hinge
    trunkPivot.position.set(
      trunkPivotPos[0],
      trunkPivotPos[1] + starkExplodeVal * 0.52 + Math.sin(elapsed * 1.4 + 2.5) * hoverAmp,
      trunkPivotPos[2] - starkExplodeVal * 0.36,
    );
    trunkPivot.rotation.x = trunkAngle + starkExplodeVal * 0.22;

    // Wheels Slide Outward in Stark Explode & Track Contact Shadows
    for (let i = 0; i < wheelKnuckles.length; i++) {
      const wk = wheelKnuckles[i];
      wk.group.position.set(
        wk.baseX + wk.side * starkExplodeVal * 0.64,
        wk.baseY + starkExplodeVal * 0.06 + Math.sin(elapsed * 1.7 + i * 0.85) * hoverAmp,
        wk.baseZ + (wk.isFront ? 1 : -1) * starkExplodeVal * 0.12,
      );
      const ws = wheelShadowMeshes[i];
      if (ws) {
        ws.position.x = wk.group.position.x;
        ws.position.z = wk.group.position.z;
        ws.rotation.y = wk.isFront ? steerRad : 0;
        const heightFade = Math.max(0.25, 1 - starkExplodeVal * 0.55);
        ws.scale.setScalar(1 + starkExplodeVal * 0.16);
        wheelShadowMat.opacity = 0.78 * heightFade;
      }
    }

    for (const pivot of frontSteerPivots) {
      pivot.rotation.y = steerRad;
    }

    // Update Zero-GC Stark Outer Assembly Guide Tethers
    const showOuterTethers =
      starkExplodeVal > 0.03 || frontBumperVal > 0.03 || rearBumperVal > 0.03;
    const outerTethersDirty =
      showOuterTethers !== starkTetherLines.visible ||
      allowIdleHover ||
      Math.abs(starkExplodeVal - prevStark) > 0.0005 ||
      Math.abs(frontBumperVal - prevFrontBumper) > 0.0005 ||
      Math.abs(rearBumperVal - prevRearBumper) > 0.0005 ||
      Math.abs(engineExplodeVal - prevEngineExplode) > 0.0005 ||
      Math.abs(doorAngle - prevDoor) > 0.0005 ||
      Math.abs(hoodAngle - prevHood) > 0.0005 ||
      Math.abs(trunkAngle - prevTrunk) > 0.0005;
    starkTetherLines.visible = showOuterTethers;
    if (showOuterTethers && outerTethersDirty) {
      setStarkTether(
        0,
        0,
        0.45,
        2.02,
        0,
        0.45 + frontBumperGroup.position.y,
        2.08 + frontBumperGroup.position.z,
      );
      setStarkTether(
        1,
        0,
        0.48,
        -2.02,
        0,
        0.48 + rearBumperGroup.position.y,
        -2.08 + rearBumperGroup.position.z,
      );
      setStarkTether(
        2,
        0,
        1.38,
        -0.3,
        0,
        1.38 + roofAssemblyGroup.position.y,
        -0.3 + roofAssemblyGroup.position.z,
      );
      setStarkTether(
        3,
        0,
        0.92,
        1.35,
        0,
        hoodPivot.position.y,
        hoodPivot.position.z + 0.45,
      );
      setStarkTether(
        4,
        0,
        1.02,
        -1.85,
        0,
        trunkPivot.position.y,
        trunkPivot.position.z - 0.2,
      );
      setStarkTether(
        5,
        leftDoorPivotPos[0],
        leftDoorPivotPos[1],
        leftDoorPivotPos[2],
        leftDoorPivot.position.x,
        leftDoorPivot.position.y,
        leftDoorPivot.position.z,
      );
      setStarkTether(
        6,
        rightDoorPivotPos[0],
        rightDoorPivotPos[1],
        rightDoorPivotPos[2],
        rightDoorPivot.position.x,
        rightDoorPivot.position.y,
        rightDoorPivot.position.z,
      );
      for (let i = 0; i < 4; i++) {
        const wk = wheelKnuckles[i];
        setStarkTether(
          7 + i,
          wk.baseX * 0.84,
          wk.baseY,
          wk.baseZ,
          wk.group.position.x,
          wk.group.position.y,
          wk.group.position.z,
        );
      }
      starkTetherGeo.attributes.position.needsUpdate = true;
    }

    steeringWheelPivot.rotation.z = -steerRad * 3.2;

    if (state.wheelSpin) {
      const omega = 5.2 * dt;
      for (const wg of wheelSpinGroups) {
        wg.rotation.x += omega;
      }
      stillMoving = true;
    }

    // Animated twin windshield wipers
    if (state.wiperActive) {
      const sweep = (Math.sin(elapsed * 4.2) * 0.5 + 0.5) * 1.15;
      for (const wp of wiperPivots) {
        wp.rotation.z = -sweep;
      }
      stillMoving = true;
    } else {
      for (const wp of wiperPivots) {
        if (Math.abs(wp.rotation.z) > 0.002) {
          wp.rotation.z = dampValue(wp.rotation.z, 0, 8.0, dt);
          stillMoving = true;
        }
      }
    }

    const lightsActive = state.headlightsOn;
    halogenBulbMat.emissiveIntensity = lightsActive ? 3.2 : 0.0;
    drlBarMat.emissiveIntensity = lightsActive ? 2.6 : 0.2;
    tailRedLensMat.emissiveIntensity = lightsActive ? 1.05 : 0.08;
    tailLightBarMat.emissiveIntensity = lightsActive ? 2.4 : 0.08;
    chmslMat.emissiveIntensity = lightsActive ? 1.4 : 0.06;
    tailReverseMat.emissiveIntensity = state.gearPosition === 'R' ? 2.4 : 0.0;

    for (const spot of headlampSpots) {
      spot.intensity = lightsActive && spotLightsEnabled ? 2.2 : 0;
    }
    const showGlowSprites = starkExplodeVal < 0.08 && state.bodyXray < 0.2;
    for (const s of headGlowSprites) {
      s.visible = lightsActive && showGlowSprites;
    }
    for (const s of tailGlowSprites) {
      s.visible = lightsActive && showGlowSprites;
    }

    syncProceduralXray(state.bodyXray, state.hologramMode);

    if (state.hazardsOn) {
      const blinkOn = Math.floor(elapsed * 2.2) % 2 === 0;
      amberTurnMat.emissiveIntensity = blinkOn ? 4.4 : 0.12;
      stillMoving = true;
    } else {
      amberTurnMat.emissiveIntensity = lightsActive ? 0.32 : 0.05;
    }

    if (engineBayHandle.update(state, dt, elapsed, allowIdleHover)) {
      stillMoving = true;
    }
    if (cabinHandle.update(state, dt, elapsed)) {
      stillMoving = true;
    }

    return stillMoving;
  };

  const applyHologram = (enabled: boolean) => {
    paintMat.wireframe = enabled;
    paintMat.emissive.setHex(enabled ? 0x0ea5e9 : 0x000000);
    paintMat.emissiveIntensity = enabled ? 0.52 : 0;
    deepBlackMat.wireframe = enabled;
    glossBlackMat.wireframe = enabled;
    matteTrimMat.wireframe = enabled;
    chromeMat.wireframe = enabled;
    darkChromeMat.wireframe = enabled;
    silverWheelMat.wireframe = enabled;
    gunmetalAlloyMat.wireframe = enabled;
    darkSteelMat.wireframe = enabled;
  };

  const calloutAnchors: Record<string, THREE.Vector3> = {
    'front-bumper': new THREE.Vector3(),
    'front-crash-bar': new THREE.Vector3(),
    'rear-bumper': new THREE.Vector3(),
    'wheel-brake-assembly': new THREE.Vector3(),
    'valve-cover': new THREE.Vector3(),
    'camshafts-timing': new THREE.Vector3(),
    'cylinder-head': new THREE.Vector3(),
    'pistons-rods': new THREE.Vector3(),
    'crankshaft-assembly': new THREE.Vector3(),
    'battery-12v': new THREE.Vector3(),
  };

  const getCalloutAnchors = (state: VehicleInteractiveState): CalloutAnchor[] => {
    const out: CalloutAnchor[] = [];
    const eExplode = engineExplodeVal;
    const cExplode = starkExplodeVal;

    if (eExplode > 0.25) {
      calloutAnchors['valve-cover'].set(0.28, 0.82 + eExplode * 0.56, 1.38 - eExplode * 0.06);
      calloutAnchors['camshafts-timing'].set(-0.34, 0.72 + eExplode * 0.4, 1.46 + eExplode * 0.03);
      calloutAnchors['cylinder-head'].set(0.36, 0.62 + eExplode * 0.25, 1.44);
      calloutAnchors['pistons-rods'].set(-0.34, 0.52 + eExplode * 0.12, 1.52 + eExplode * 0.06);
      calloutAnchors['crankshaft-assembly'].set(0.32, 0.34 - eExplode * 0.14, 1.48 + eExplode * 0.05);

      out.push(
        { partId: 'valve-cover', label: 'Valve Cover', costHint: '$285 OEM', worldPos: calloutAnchors['valve-cover'] },
        { partId: 'camshafts-timing', label: 'DOHC Cams & CVVT', costHint: '$490 OEM', worldPos: calloutAnchors['camshafts-timing'] },
        { partId: 'cylinder-head', label: '16V Cylinder Head', costHint: '$1,650 OEM', worldPos: calloutAnchors['cylinder-head'] },
        { partId: 'pistons-rods', label: 'Pistons & Rods', costHint: '$420 OEM', worldPos: calloutAnchors['pistons-rods'] },
        { partId: 'crankshaft-assembly', label: 'Crankshaft', costHint: '$920 OEM', worldPos: calloutAnchors['crankshaft-assembly'] },
      );

      if (cExplode > 0.35) {
        calloutAnchors['front-bumper'].set(0, 0.5, GCC_ACCENT_DIMS.zFront + Math.max(frontBumperVal * 0.72, cExplode * 1.05));
        out.push({
          partId: 'front-bumper',
          label: 'Front Bumper',
          costHint: '$385 OEM',
          worldPos: calloutAnchors['front-bumper'],
        });
      }
      return out;
    }

    if (state.frontBumperOpen || cExplode > 0.25) {
      calloutAnchors['front-bumper'].set(0.45, 0.46, GCC_ACCENT_DIMS.zFront + Math.max(frontBumperVal * 0.72, cExplode * 1.05));
      calloutAnchors['front-crash-bar'].set(-0.35, 0.45, GCC_ACCENT_DIMS.zFront - 0.12 + cExplode * 0.34);
      out.push(
        { partId: 'front-bumper', label: 'Front Bumper', costHint: '$385 OEM', worldPos: calloutAnchors['front-bumper'] },
        { partId: 'front-crash-bar', label: 'Crash Bar & Horns', costHint: '$245 OEM', worldPos: calloutAnchors['front-crash-bar'] },
      );
    }

    if (state.rearBumperOpen || cExplode > 0.25) {
      calloutAnchors['rear-bumper'].set(0, 0.46, GCC_ACCENT_DIMS.zRear - Math.max(rearBumperVal * 0.68, cExplode * 0.98));
      out.push({ partId: 'rear-bumper', label: 'Rear Bumper', costHint: '$360 OEM', worldPos: calloutAnchors['rear-bumper'] });
    }

    if (cExplode > 0.25) {
      const fl = wheelKnuckles[0];
      if (fl) {
        calloutAnchors['wheel-brake-assembly'].set(
          fl.group.position.x + 0.12,
          fl.group.position.y + 0.22,
          fl.group.position.z,
        );
        out.push({
          partId: 'wheel-brake-assembly',
          label: 'Wheel & Brake',
          costHint: '$290 OEM',
          worldPos: calloutAnchors['wheel-brake-assembly'],
        });
      }
    } else if (state.hoodOpen) {
      calloutAnchors['battery-12v'].set(0.46, 0.7, 1.52);
      calloutAnchors['valve-cover'].set(-0.04, 0.74, 1.44);
      out.push(
        { partId: 'valve-cover', label: '1.6L Smartstream', costHint: 'Tap to Teardown', worldPos: calloutAnchors['valve-cover'] },
        { partId: 'battery-12v', label: '12V Battery', costHint: '$185 OEM', worldPos: calloutAnchors['battery-12v'] },
      );
    }

    return out;
  };

  const engineInteractiveMeshes: THREE.Object3D[] = [];
  engineBayHandle.group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh && child.userData?.partId) {
      engineInteractiveMeshes.push(child);
    }
  });

  const setClippingPlanes = (planes: THREE.Plane[]) => {
    const activePlanes = planes.length > 0 ? planes : null;
    for (const mat of exteriorClipMaterials) {
      mat.clippingPlanes = activePlanes;
    }
  };

  const meshesByPartId = new Map<InteractivePartId, THREE.Mesh[]>();
  const allInteractiveSet = new Set<THREE.Mesh>();
  for (const obj of [...interactiveMeshes, ...engineInteractiveMeshes]) {
    const mesh = obj as THREE.Mesh;
    const pid = mesh.userData?.partId as InteractivePartId | undefined;
    if (mesh.isMesh && pid) {
      allInteractiveSet.add(mesh);
      let list = meshesByPartId.get(pid);
      if (!list) {
        list = [];
        meshesByPartId.set(pid, list);
      }
      if (!list.includes(mesh)) {
        list.push(mesh);
      }
    }
  }

  let highlightedPartId: InteractivePartId | null = null;
  const setSelectedPart = (partId: InteractivePartId | null, elapsedSec: number) => {
    if (highlightedPartId && highlightedPartId !== partId) {
      const prevMeshes = meshesByPartId.get(highlightedPartId) ?? [];
      for (const mesh of prevMeshes) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) setMaterialHighlightPulse(mat, 0);
      }
    }
    highlightedPartId = partId;
    if (partId) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsedSec * 4.5);
      const nextMeshes = meshesByPartId.get(partId) ?? [];
      for (const mesh of nextMeshes) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const mat of mats) setMaterialHighlightPulse(mat, pulse);
      }
    }
  };

  const originalMatBeforeGhost = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  const setIsolatedPart = (partId: InteractivePartId | null) => {
    if (isolatedPartId === partId) return;
    for (const [mesh, orig] of originalMatBeforeGhost.entries()) {
      mesh.material = orig;
    }
    originalMatBeforeGhost.clear();
    isolatedPartId = partId;
    if (!partId) return;

    const targetMeshes = new Set(meshesByPartId.get(partId) ?? []);
    for (const mesh of allInteractiveSet) {
      if (!targetMeshes.has(mesh)) {
        originalMatBeforeGhost.set(mesh, mesh.material);
        mesh.material = proceduralXrayMat;
      }
    }
    for (const mesh of paintedExteriorMeshes) {
      if (!targetMeshes.has(mesh) && !originalMatBeforeGhost.has(mesh)) {
        originalMatBeforeGhost.set(mesh, mesh.material);
        mesh.material = proceduralXrayMat;
      }
    }
    proceduralXrayMat.uniforms.uStrength.value = 0.52;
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
    return { center: sphere.center.clone(), radius: Math.max(sphere.radius, 0.16) };
  };

  const setEngineOnlyMode = (engineOnly: boolean) => {
    for (const child of root.children) {
      if (child === engineBayHandle.group) {
        child.visible = true;
      } else {
        child.visible = !engineOnly;
      }
    }
  };

  if (engineOnlyFast) {
    setEngineOnlyMode(true);
  }

  let totalTriangles = 0;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) {
      const idx = mesh.geometry.getIndex();
      if (idx) {
        totalTriangles += Math.floor(idx.count / 3);
      } else {
        const pos = mesh.geometry.getAttribute('position');
        if (pos) totalTriangles += Math.floor(pos.count / 3);
      }
    }
  });

  const dispose = () => {
    for (const g of ownedGeometries) g.dispose();
    for (const m of ownedMaterials) m.dispose();
  };

  return {
    root,
    triangleCount: totalTriangles,
    interactiveMeshes,
    engineInteractiveMeshes,
    cadEngineMount: engineBayHandle.cadEngineMount,
    setProceduralEngineCoreVisible: engineBayHandle.setProceduralCoreVisible,
    setEngineOnlyMode,
    setClippingPlanes,
    setSelectedPart,
    setIsolatedPart,
    getPartWorldBounds,
    applyPaint,
    applyInterior,
    applyQuality,
    applyHologram,
    getCalloutAnchors,
    updateKinematics,
    dispose,
  };
}

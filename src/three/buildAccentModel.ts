import * as THREE from 'three';
import {
  ExteriorFinish,
  InteriorFinish,
  VehicleInteractiveState,
} from '../domain/accentSpecs';
import {
  ACCENT_DIMENSIONS,
  clampSteerAngle,
  dampValue,
} from '../domain/studioLogic';
import {
  createAccent2022DiamondMeshGeometry,
  createAccent2022DrlTubeGeometry,
  createAccent2022FogPocketGeometry,
  createAccent2022GrilleBackingGeometry,
  createAccent2022RearChromeTrimGeometry,
  createAccent2022ReflectorLowerChromeGeometry,
  createAccent2022SecondarySpokeGeometry,
  createCascadingGrilleFrameGeometry,
  createCurvedFrontChinGeometry,
  createCurvedGlassGeometry,
  createCurvedRearDiffuserGeometry,
  createFrontBumperSurfaceGeometry,
  createGreenhousePatchGeometry,
  createHoodPanelGeometry,
  createHyundaiEmblem,
  createRadialTireGeometry,
  createRearBumperSurfaceGeometry,
  createRoofPanelGeometry,
  createSculptedFrontDoorSkinGeometry,
  createSculptedMirrorCapGeometry,
  createSculptedSideFlankGeometry,
  createSculptedWheelSpokeGeometry,
  createSweptHeadlampGeometry,
  createSweptTaillampGeometry,
  createTrunkLidGeometry,
  createUpperFenderShoulderGeometry,
  createWheelCoverDishGeometry,
  evaluateSideSurface,
  FRONT_NOSE_Z,
  GREENHOUSE,
  REAR_TAIL_Z,
} from './carGeometry';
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
): AccentModelHandle {
  const root = new THREE.Group();
  root.name = 'HyundaiAccent2022KSA';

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

  // --- Calibrated Automotive PBR Materials ---
  const paintMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(initialPaint.hex),
      metalness: initialPaint.metalness,
      roughness: initialPaint.roughness,
      clearcoat: initialPaint.clearcoat,
      clearcoatRoughness: Math.max(0.035, initialPaint.clearcoatRoughness),
      normalMap: textures.paintFlakeNormal,
      normalScale: new THREE.Vector2(
        0.02 + initialPaint.flakeIntensity * 0.065,
        0.02 + initialPaint.flakeIntensity * 0.065,
      ),
      envMapIntensity: 1.55,
      side: THREE.DoubleSide,
    }),
  );

  // Architectural Fresnel X-Ray material for procedural exterior bodywork cutaway
  const proceduralXrayMat = trackMat(createFresnelXrayMaterial(0x8bb6df, 0xe4f4ff));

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

  const shutlineMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x090b0f,
    }),
  );

  const glossBlackMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0e1117,
      roughness: 0.12,
      metalness: 0.22,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.4,
      side: THREE.DoubleSide,
    }),
  );

  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf2f6fa,
      metalness: 0.98,
      roughness: 0.08,
      envMapIntensity: 1.85,
    }),
  );

  // Signature 2022 GCC Facelift smoked dark-chrome metallic finish for the diamond cascading grille
  const darkChromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x454d59,
      metalness: 0.94,
      roughness: 0.14,
      envMapIntensity: 1.85,
    }),
  );

  // Machined diamond-cut bright aluminum alloy face + gloss gunmetal inner pockets (16" GCC wheels)
  const silverWheelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6ecf2,
      metalness: 0.9,
      roughness: 0.15,
      envMapIntensity: 1.7,
    }),
  );

  const gunmetalAlloyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262b33,
      metalness: 0.78,
      roughness: 0.26,
      envMapIntensity: 1.35,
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
      color: 0x6b7582,
      map: textures.internals.castAlumAlbedo,
      bumpMap: textures.castAlumBump,
      bumpScale: 0.008,
      metalness: 0.68,
      roughness: 0.42,
    }),
  );

  const tireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1a1d22,
      roughness: 0.84,
      metalness: 0.04,
      bumpMap: textures.tireBump,
      bumpScale: 0.016,
    }),
  );

  const tireSidewallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.tireSidewall,
      roughness: 0.82,
      metalness: 0.05,
    }),
  );

  const grilleMeshMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.grilleMesh,
      roughness: 0.82,
      metalness: 0.15,
    }),
  );

  // Dark-tinted automotive tempered glass with glossy clearcoat studio reflections
  // Transmission is enabled ONLY on Ultra desktop GPU (avoids an extra full-scene render pass on mobile/Android!)
  const useTransmission = initialProfile.transmission && !isSoftwareGl;
  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x121d28,
      metalness: 0.12,
      roughness: 0.04,
      transmission: useTransmission ? 0.72 : 0,
      ior: 1.52,
      thickness: 0.02,
      transparent: true,
      opacity: useTransmission ? 0.9 : 0.52,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.85,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const headlampLensMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4f8ff,
      metalness: 0.08,
      roughness: 0.03,
      transmission: useTransmission ? 0.88 : 0,
      ior: 1.5,
      transparent: true,
      opacity: useTransmission ? 0.9 : 0.36,
      clearcoat: 1.0,
      envMapIntensity: 1.9,
      depthWrite: false,
    }),
  );

  const halogenBulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff6df,
      emissive: new THREE.Color(0xffe7b3),
      emissiveIntensity: 3.4,
      roughness: 0.12,
      metalness: 0.1,
    }),
  );

  const drlBarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xdbeeff),
      emissiveIntensity: 2.8,
      roughness: 0.08,
    }),
  );

  const amberTurnMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: new THREE.Color(0xff8c00),
      emissiveIntensity: 0.2,
      roughness: 0.22,
    }),
  );

  const tailRedLensMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x8c0c14,
      emissive: new THREE.Color(0xd81420),
      emissiveIntensity: 1.25,
      roughness: 0.1,
      metalness: 0.12,
      clearcoat: 1.0,
      envMapIntensity: 1.6,
    }),
  );

  const tailLightBarMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff3b3b,
      emissive: new THREE.Color(0xff1e27),
      emissiveIntensity: 2.6,
      roughness: 0.12,
    }),
  );

  const tailReverseMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6ecf2,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.0,
      roughness: 0.16,
      metalness: 0.15,
    }),
  );

  // Interior materials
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

  // =========================================================================
  // 1. CLASS-A CONTINUOUS UNIBODY SHELL (FLANKS, FENDERS, BUMPERS, WHEEL ARCHES)
  // =========================================================================
  for (const side of [-1, 1] as const) {
    // Rear quarter panel + rear door (exact boundary match at REAR_TAIL_Z)
    const rearFlank = new THREE.Mesh(
      trackGeo(createSculptedSideFlankGeometry(side, REAR_TAIL_Z, -0.095)),
      paintMat,
    );
    rearFlank.castShadow = true;
    rearFlank.receiveShadow = true;
    root.add(rearFlank);

    // Front fender (exact boundary match at FRONT_NOSE_Z)
    const frontFlank = new THREE.Mesh(
      trackGeo(createSculptedSideFlankGeometry(side, 0.775, FRONT_NOSE_Z)),
      paintMat,
    );
    frontFlank.castShadow = true;
    frontFlank.receiveShadow = true;
    root.add(frontFlank);

    // Continuous lower rocker sill beneath the front door opening
    const rockerSill = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.10, 0.08, 0.92)),
      paintMat,
    );
    rockerSill.position.set(side * 0.785, 0.20, 0.34);
    root.add(rockerSill);

    // Smooth upper fender shoulder blending side flank cleanly to hood seam
    const frontShoulder = new THREE.Mesh(
      trackGeo(createUpperFenderShoulderGeometry(side, 0.86, FRONT_NOSE_Z - 0.02, 0.138)),
      paintMat,
    );
    frontShoulder.castShadow = true;
    frontShoulder.receiveShadow = true;
    root.add(frontShoulder);

    // Smooth upper rear quarter shoulder blending cleanly to trunk lid seam
    const rearShoulder = new THREE.Mesh(
      trackGeo(createUpperFenderShoulderGeometry(side, -2.075, -1.49, 0.145)),
      paintMat,
    );
    rearShoulder.castShadow = true;
    rearShoulder.receiveShadow = true;
    root.add(rearShoulder);

    // Crisp 3mm dark rear-door & fuel-filler shutlines (subtle real-world sheetmetal realism)
    const doorSeamPts: THREE.Vector3[] = [];
    for (let k = 0; k <= 12; k++) {
      const v = THREE.MathUtils.lerp(0.06, 0.98, k / 12);
      const [sx, sy, sz] = evaluateSideSurface(-0.98, v, side);
      doorSeamPts.push(new THREE.Vector3(sx + side * 0.0025, sy, sz));
    }
    const rearDoorSeamCurve = new THREE.CatmullRomCurve3(doorSeamPts);
    const rearDoorSeam = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(rearDoorSeamCurve, 12, 0.0022, 5, false)),
      shutlineMat,
    );
    root.add(rearDoorSeam);

    // Front-to-rear B-pillar vertical door shutline
    const bSeamPts: THREE.Vector3[] = [];
    for (let k = 0; k <= 12; k++) {
      const v = THREE.MathUtils.lerp(0.06, 0.99, k / 12);
      const [sx, sy, sz] = evaluateSideSurface(-0.095, v, side);
      bSeamPts.push(new THREE.Vector3(sx + side * 0.0025, sy, sz));
    }
    const bSeam = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bSeamPts), 12, 0.0024, 5, false)),
      shutlineMat,
    );
    root.add(bSeam);

    // Authentic circular fuel-filler flap shutline on left rear quarter (matches side blueprint!)
    if (side === 1) {
      const [fx, fy, fz] = evaluateSideSurface(-1.51, 0.81, side);
      const fuelRing = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.068, 0.0024, 6, 28)),
        shutlineMat,
      );
      fuelRing.rotation.y = Math.PI / 2;
      fuelRing.position.set(fx + 0.004, fy, fz);
      root.add(fuelRing);
    }
  }

  // Smooth wrap-around Front & Rear Bumper Assemblies (detachable & clickable!)
  const frontBumperGroup = new THREE.Group();
  frontBumperGroup.name = 'FrontBumperAssembly';
  root.add(frontBumperGroup);

  const frontBumper = new THREE.Mesh(trackGeo(createFrontBumperSurfaceGeometry()), paintMat);
  frontBumper.castShadow = true;
  frontBumper.receiveShadow = true;
  frontBumperGroup.add(frontBumper);

  const frontChin = new THREE.Mesh(trackGeo(createCurvedFrontChinGeometry()), matteTrimMat);
  frontBumperGroup.add(frontChin);

  const rearBumperGroup = new THREE.Group();
  rearBumperGroup.name = 'RearBumperAssembly';
  root.add(rearBumperGroup);

  const rearBumper = new THREE.Mesh(trackGeo(createRearBumperSurfaceGeometry()), paintMat);
  rearBumper.castShadow = true;
  rearBumper.receiveShadow = true;
  rearBumperGroup.add(rearBumper);

  const rearDiffuser = new THREE.Mesh(trackGeo(createCurvedRearDiffuserGeometry()), matteTrimMat);
  rearBumperGroup.add(rearDiffuser);

  // Dark chassis floor pan underbody & discreet single angled tailpipe
  const underbody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.42, 0.045, 3.80)), matteTrimMat);
  underbody.position.set(0, 0.175, -0.02);
  root.add(underbody);

  const exhaustPipe = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.22, 16)),
    aluminumMat,
  );
  exhaustPipe.rotation.x = Math.PI / 2 + 0.14;
  exhaustPipe.position.set(0.42, 0.225, -2.02);
  root.add(exhaustPipe);

  // Four clean upper-semicircle matte-black wheelhouse arch liners (strictly above axle — zero floor protrusion!)
  const archLinerGeo = trackGeo(
    new THREE.CylinderGeometry(0.354, 0.354, 0.25, 32, 1, true, 0, Math.PI),
  );
  archLinerGeo.rotateZ(Math.PI / 2);
  const archWallGeo = trackGeo(new THREE.CircleGeometry(0.352, 24, 0, Math.PI));
  const lowerArchWallGeo = trackGeo(new THREE.PlaneGeometry(0.62, 0.11));

  for (const zAxle of [ACCENT_DIMENSIONS.frontAxleZ, ACCENT_DIMENSIONS.rearAxleZ]) {
    for (const side of [-1, 1]) {
      // Strictly upper half-arch over tire (theta 0..PI after rotateZ(PI/2) sits purely at y >= 0!)
      const liner = new THREE.Mesh(archLinerGeo, matteTrimMat);
      liner.position.set(side * 0.71, 0.312, zAxle);
      root.add(liner);

      // Upper semicircle inner wheel-well bulkhead
      const wall = new THREE.Mesh(archWallGeo, matteTrimMat);
      wall.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      wall.position.set(side * 0.59, 0.312, zAxle);
      root.add(wall);

      // Short vertical skirt down to y = 0.205 (strictly above rocker sill)
      const lowerWall = new THREE.Mesh(lowerArchWallGeo, matteTrimMat);
      lowerWall.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      lowerWall.position.set(side * 0.59, 0.26, zAxle);
      root.add(lowerWall);
    }
  }

  // =========================================================================
  // 2. CONTINUOUS CLASS-A GREENHOUSE: ROOF, FLUSH PILLARS & EXACT-FIT GLASS
  // =========================================================================
  const roofAssemblyGroup = new THREE.Group();
  roofAssemblyGroup.name = 'RoofAssembly';
  root.add(roofAssemblyGroup);

  const roofMesh = new THREE.Mesh(trackGeo(createRoofPanelGeometry()), paintMat);
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  roofAssemblyGroup.add(roofMesh);

  // Interior headliner tucked cleanly inside roof
  const headliner = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.10, 0.02, 1.24)), headlinerMat);
  headliner.position.set(0, 1.385, -0.32);
  roofAssemblyGroup.add(headliner);

  // Sleek shark-fin roof antenna
  const antennaShape = new THREE.Shape();
  antennaShape.moveTo(0, 0);
  antennaShape.lineTo(0.135, 0);
  antennaShape.lineTo(0.03, 0.054);
  antennaShape.lineTo(-0.02, 0.048);
  antennaShape.closePath();
  const antennaGeo = trackGeo(
    new THREE.ExtrudeGeometry(antennaShape, {
      depth: 0.02,
      bevelEnabled: true,
      bevelSize: 0.004,
      bevelThickness: 0.004,
      bevelSegments: 2,
    }),
  );
  antennaGeo.center();
  antennaGeo.rotateY(Math.PI / 2);
  const antenna = new THREE.Mesh(antennaGeo, paintMat);
  antenna.position.set(0, 1.425, -0.80);
  roofAssemblyGroup.add(antenna);

  // Surface-conforming pillars, cant rails, window gaskets & rear glass from ONE parametric greenhouse!
  for (const side of [-1, 1] as const) {
    // Sleek sweeping C-pillar (u: 0.00..0.155, v: 0..1)
    const cPillar = new THREE.Mesh(
      trackGeo(createGreenhousePatchGeometry({ side, u0: 0.0, u1: 0.155, v0: 0, v1: 1, segU: 10, segV: 10 })),
      paintMat,
    );
    cPillar.castShadow = true;
    root.add(cPillar);

    // Slimmer sweeping A-pillar (u: 0.922..1.00, v: 0..1)
    const aPillar = new THREE.Mesh(
      trackGeo(createGreenhousePatchGeometry({ side, u0: 0.922, u1: 1.0, v0: 0, v1: 1, segU: 8, segV: 10 })),
      paintMat,
    );
    aPillar.castShadow = true;
    root.add(aPillar);

    // Continuous arched upper roof cant rail (u: 0.15..0.925, v: 0.90..1.0)
    const cantRail = new THREE.Mesh(
      trackGeo(createGreenhousePatchGeometry({ side, u0: 0.15, u1: 0.925, v0: 0.90, v1: 1.0, segU: 24, segV: 4 })),
      paintMat,
    );
    root.add(cantRail);

    // Sleek matte-black upper window surround molding (u: 0.15..0.925, v: 0.87..0.905)
    const upperWindowTrim = new THREE.Mesh(
      trackGeo(createGreenhousePatchGeometry({ side, u0: 0.15, u1: 0.925, v0: 0.868, v1: 0.904, inset: 0.002, segU: 20, segV: 2 })),
      matteTrimMat,
    );
    root.add(upperWindowTrim);

    // Gloss-black flush B-pillar applique (u: 0.505..0.562, v: 0.02..0.89)
    const bPillar = new THREE.Mesh(
      trackGeo(createGreenhousePatchGeometry({ side, u0: 0.505, u1: 0.562, v0: 0.02, v1: 0.89, inset: 0.003, segU: 4, segV: 8 })),
      glossBlackMat,
    );
    root.add(bPillar);

    // Authentic 2020 Accent SE slim vertical rear-door fixed quarter-glass division bar (u: 0.245..0.262)
    const quarterDivider = new THREE.Mesh(
      trackGeo(createGreenhousePatchGeometry({ side, u0: 0.245, u1: 0.262, v0: 0.03, v1: 0.88, inset: 0.004, segU: 2, segV: 8 })),
      glossBlackMat,
    );
    root.add(quarterDivider);

    // Sleek GCC chrome lower window beltline molding along rear-door base
    const beltWeatherstrip = new THREE.Mesh(
      trackGeo(createGreenhousePatchGeometry({ side, u0: 0.145, u1: 0.512, v0: 0.0, v1: 0.036, inset: 0.001, segU: 10, segV: 2 })),
      chromeMat,
    );
    root.add(beltWeatherstrip);

    // Exact-fit rear passenger + fixed quarter curved tinted glass (u: 0.152..0.508, v: 0.04..0.885)
    const rearSideGlass = new THREE.Mesh(
      trackGeo(createGreenhousePatchGeometry({ side, u0: 0.152, u1: 0.508, v0: 0.04, v1: 0.885, inset: 0.009, segU: 14, segV: 8 })),
      glassMat,
    );
    rearSideGlass.renderOrder = 4;
    root.add(rearSideGlass);
  }

  // Windshield glass flush between A-pillars
  const G = GREENHOUSE;
  const windshield = new THREE.Mesh(
    trackGeo(
      createCurvedGlassGeometry({
        zBottom: G.cowlZ,
        yBottom: G.cowlY + 0.004,
        halfWBottom: G.cowlX - 0.012,
        zTop: G.aTopZ,
        yTop: G.aTopY,
        halfWTop: G.aTopX - 0.006,
        bulgeZ: 0.058,
      }),
    ),
    glassMat,
  );
  windshield.renderOrder = 4;
  root.add(windshield);

  // Dark contoured cowl vent deck & curved windshield-hugging articulated wipers
  const cowlVent = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(1.44, 0.032, 0.12, 0.012, 0.005)),
    matteTrimMat,
  );
  cowlVent.position.set(0, 0.935, 0.89);
  root.add(cowlVent);

  const wiperPivots: THREE.Group[] = [];
  const wiperArmCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.006, 0),
    new THREE.Vector3(-0.14, 0.012, 0.018),
    new THREE.Vector3(-0.28, 0.016, 0.014),
    new THREE.Vector3(-0.44, 0.006, 0.004),
  ]);
  const sharedWiperArmGeo = trackGeo(new THREE.TubeGeometry(wiperArmCurve, 14, 0.0055, 6, false));
  const wiperBladeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.16, 0.002, 0.006),
    new THREE.Vector3(-0.31, 0.008, 0.013),
    new THREE.Vector3(-0.48, 0.001, 0.004),
  ]);
  const sharedWiperBladeGeo = trackGeo(new THREE.TubeGeometry(wiperBladeCurve, 14, 0.0042, 6, false));

  for (const pivotX of [-0.04, 0.42]) {
    const wp = new THREE.Group();
    wp.position.set(pivotX, 0.958, 0.908);
    wp.rotation.x = -0.68; // Tilt cleanly along windshield rake plane!
    root.add(wp);
    const pivotCap = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.012, 0.014, 0.016, 12)),
      glossBlackMat,
    );
    wp.add(pivotCap);
    const arm = new THREE.Mesh(sharedWiperArmGeo, matteTrimMat);
    wp.add(arm);
    const blade = new THREE.Mesh(sharedWiperBladeGeo, glossBlackMat);
    wp.add(blade);
    wiperPivots.push(wp);
  }

  // Rear window (backlight) glass flush between C-pillars
  const rearGlass = new THREE.Mesh(
    trackGeo(
      createCurvedGlassGeometry({
        zBottom: G.cBaseZ,
        yBottom: G.cBaseY + 0.008,
        halfWBottom: G.cBaseX - 0.018,
        zTop: G.cTopZ,
        yTop: G.cTopY,
        halfWTop: G.cTopX - 0.006,
        bulgeZ: -0.052,
        flipNormals: true,
      }),
    ),
    glassMat,
  );
  rearGlass.renderOrder = 4;
  root.add(rearGlass);

  // High-mount third LED stop lamp inside rear backlight base
  const chmslMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xaa1118,
      emissive: new THREE.Color(0xff1e27),
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
  );
  const thirdBrake = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.018, 0.022)), chmslMat);
  thirdBrake.position.set(0, 1.045, -1.45);
  root.add(thirdBrake);

  // =========================================================================
  // 3. SIGNATURE 2022 HYUNDAI ACCENT (SAUDI ARABIA / GCC HC FACELIFT) FRONT FASCIA
  //    Wide Dark-Chrome Diamond Cascading Grille + Triangular Projector Fog Pockets
  // =========================================================================
  const grilleGroup = new THREE.Group();
  grilleGroup.name = 'Grille_Diamond_2022_KSA';
  grilleGroup.position.set(0, 0.502, 2.192);
  grilleGroup.rotation.x = 0.035;
  frontBumperGroup.add(grilleGroup);

  // Sleek dark-chrome beveled perimeter cascading frame
  const grilleFrame = new THREE.Mesh(
    trackGeo(createCascadingGrilleFrameGeometry()),
    darkChromeMat,
  );
  grilleGroup.add(grilleFrame);

  // Curved deep matte-black radiator backing plate strictly inside the 2022 GCC opening
  const grilleBacking = new THREE.Mesh(
    trackGeo(createAccent2022GrilleBackingGeometry()),
    matteTrimMat,
  );
  grilleGroup.add(grilleBacking);

  // True 3D parametric dark-chrome diamond cascading mesh lattice catching studio HDR speculars!
  const diamondMesh = new THREE.Mesh(
    trackGeo(createAccent2022DiamondMeshGeometry()),
    darkChromeMat,
  );
  grilleGroup.add(diamondMesh);

  // Recessed satin-black GCC front license plate plinth nestled in lower-center of diamond mesh
  const frontPlatePlinth = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.38, 0.088, 0.024, 0.008, 0.004)),
    matteTrimMat,
  );
  frontPlatePlinth.position.set(0, -0.068, 0.014);
  grilleGroup.add(frontPlatePlinth);

  // Centered 3D Chrome Hyundai "H" emblem proud in upper-center of the diamond grille
  const frontEmblem = createHyundaiEmblem(1.22, chromeMat, glossBlackMat);
  frontEmblem.position.set(0, 0.046, 0.026);
  grilleGroup.add(frontEmblem);

  // Curved flush lower air intake dam below cascading grille
  const lowerIntakeGeo = trackGeo(new THREE.PlaneGeometry(0.72, 0.062, 14, 1));
  const liPos = lowerIntakeGeo.attributes.position;
  for (let i = 0; i < liPos.count; i++) {
    const x = liPos.getX(i);
    liPos.setZ(i, -x * x * 0.36);
  }
  lowerIntakeGeo.computeVertexNormals();
  const lowerIntake = new THREE.Mesh(lowerIntakeGeo, matteTrimMat);
  lowerIntake.position.set(0, 0.272, 2.186);
  frontBumperGroup.add(lowerIntake);

  // Signature 2022 GCC Vertical Black Triangular Fog-Lamp Housings + Circular Projector Fog Lamps!
  for (const side of [-1, 1] as const) {
    const fogGroup = new THREE.Group();
    fogGroup.name = side > 0 ? 'FogLamp_L_2022' : 'FogLamp_R_2022';
    fogGroup.position.set(side * 0.568, 0.352, 2.094);
    fogGroup.rotation.y = side * 0.46;
    fogGroup.rotation.x = 0.04;
    frontBumperGroup.add(fogGroup);

    const pocket = new THREE.Mesh(
      trackGeo(createAccent2022FogPocketGeometry(side)),
      glossBlackMat,
    );
    fogGroup.add(pocket);

    // Recessed circular projector fog lamp + bright chrome bezel ring
    const fogRim = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.032, 0.0045, 10, 22)),
      chromeMat,
    );
    fogRim.position.set(-side * 0.004, -0.024, 0.013);
    fogGroup.add(fogRim);

    const fogLens = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.026, 16, 14)),
      halogenBulbMat,
    );
    fogLens.scale.set(1, 1, 0.55);
    fogLens.position.set(-side * 0.004, -0.024, 0.011);
    fogGroup.add(fogLens);
  }
  registerInteractive(frontBumperGroup, 'front-bumper');

  // --- INTERNAL FRONT IMPACT STRUCTURE (Revealed when Front Bumper opens!) ---
  const frontCrashBarGroup = new THREE.Group();
  frontCrashBarGroup.name = 'FrontCrashBarAssembly';
  frontCrashBarGroup.visible = false;
  root.add(frontCrashBarGroup);

  const crashBeamSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9aa4b2,
      metalness: 0.84,
      roughness: 0.36,
    }),
  );
  const eppFoamMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d2128,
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

  // Twin frame-rail crush cans bolted to front radiator core support
  for (const side of [-1, 1] as const) {
    const crushCan = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.11, 0.115, 0.16)),
      darkSteelMat,
    );
    crushCan.position.set(side * 0.44, 0.44, 1.91);
    frontCrashBarGroup.add(crushCan);

    const flange = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.14, 0.14, 0.018)),
      crashBeamSteelMat,
    );
    flange.position.set(side * 0.44, 0.44, 1.985);
    frontCrashBarGroup.add(flange);
  }

  // Curved boron-steel front crash reinforcement beam (OEM 86530-H9000)
  const frontBeamGeo = trackGeo(new THREE.BoxGeometry(1.26, 0.105, 0.062, 16, 1, 1));
  const fbPos = frontBeamGeo.attributes.position;
  for (let i = 0; i < fbPos.count; i++) {
    const x = fbPos.getX(i);
    fbPos.setZ(i, fbPos.getZ(i) - x * x * 0.24);
  }
  frontBeamGeo.computeVertexNormals();
  const frontCrashBeam = new THREE.Mesh(frontBeamGeo, crashBeamSteelMat);
  frontCrashBeam.position.set(0, 0.44, 2.025);
  frontCrashBarGroup.add(frontCrashBeam);

  // Molded matte-black EPP impact energy-absorber foam block
  const eppFoamGeo = trackGeo(new THREE.BoxGeometry(1.10, 0.088, 0.052, 14, 1, 1));
  const efPos = eppFoamGeo.attributes.position;
  for (let i = 0; i < efPos.count; i++) {
    const x = efPos.getX(i);
    efPos.setZ(i, efPos.getZ(i) - x * x * 0.24);
  }
  eppFoamGeo.computeVertexNormals();
  const eppFoamBlock = new THREE.Mesh(eppFoamGeo, eppFoamMat);
  eppFoamBlock.position.set(0, 0.44, 2.075);
  frontCrashBarGroup.add(eppFoamBlock);

  // Aluminum finned A/C condenser core & header tanks directly behind crash beam
  const condenserCore = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.76, 0.34, 0.024)),
    aluminumMat,
  );
  condenserCore.position.set(0, 0.47, 1.88);
  frontCrashBarGroup.add(condenserCore);

  for (const side of [-1, 1] as const) {
    const tank = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.35, 12)),
      aluminumMat,
    );
    tank.position.set(side * 0.39, 0.47, 1.88);
    frontCrashBarGroup.add(tank);
  }
  // Horizontal condenser louver fins
  for (let r = 0; r < 7; r++) {
    const fin = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.74, 0.008, 0.028)),
      darkSteelMat,
    );
    fin.position.set(0, 0.33 + r * 0.045, 1.882);
    frontCrashBarGroup.add(fin);
  }

  // Twin spiral electric horns (high-tone + low-tone) + brackets & wiring leads
  for (const side of [-1, 1] as const) {
    const hornBracket = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.022, 0.075, 0.012)),
      darkSteelMat,
    );
    hornBracket.position.set(side * 0.20, 0.57, 1.94);
    frontCrashBarGroup.add(hornBracket);

    const hornBody = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.046, 0.046, 0.032, 18)),
      matteTrimMat,
    );
    hornBody.rotation.x = Math.PI / 2;
    hornBody.position.set(side * 0.20, 0.59, 1.965);
    frontCrashBarGroup.add(hornBody);

    const hornCenterNut = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.038, 10)),
      chromeMat,
    );
    hornCenterNut.rotation.x = Math.PI / 2;
    hornCenterNut.position.set(side * 0.20, 0.59, 1.968);
    frontCrashBarGroup.add(hornCenterNut);

    const hornLead = new THREE.Mesh(
      trackGeo(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(side * 0.20, 0.59, 1.945),
            new THREE.Vector3(side * 0.14, 0.62, 1.92),
            new THREE.Vector3(side * 0.06, 0.64, 1.88),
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

  // Center vertical hood-latch support strut & ambient outside air temperature sensor
  const centerStrut = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.036, 0.36, 0.024)),
    darkSteelMat,
  );
  centerStrut.position.set(0, 0.52, 1.935);
  frontCrashBarGroup.add(centerStrut);

  const ambientSensor = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.008, 0.006, 0.045, 10)),
    glossBlackMat,
  );
  ambientSensor.rotation.x = Math.PI / 2;
  ambientSensor.position.set(0.03, 0.36, 1.965);
  frontCrashBarGroup.add(ambientSensor);

  registerInteractive(frontCrashBarGroup, 'front-crash-bar');

  // Large, Crisp Swept-Back Multi-Reflector Headlamps with parabolic cones + mobile-ready glow sprites
  const headlampSpots: THREE.SpotLight[] = [];
  const headGlowSprites: THREE.Sprite[] = [];
  const tailGlowSprites: THREE.Sprite[] = [];
  const headGlowSpriteMat = trackMat(
    new THREE.SpriteMaterial({
      map: textures.lightGlowSprite,
      color: 0xfff5e4,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const tailGlowSpriteMat = trackMat(
    new THREE.SpriteMaterial({
      map: textures.lightGlowSprite,
      color: 0xff2828,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );

  for (const side of [-1, 1] as const) {
    const lampGroup = new THREE.Group();
    lampGroup.name = side > 0 ? 'Headlamp_L_2022' : 'Headlamp_R_2022';
    lampGroup.position.set(side * 0.592, 0.712, 2.022);
    lampGroup.rotation.y = side * 0.58;
    lampGroup.rotation.x = 0.095;
    root.add(lampGroup);

    const housing = new THREE.Mesh(
      trackGeo(createSweptHeadlampGeometry(side, 0.036)),
      glossBlackMat,
    );
    lampGroup.add(housing);

    const innerReflector = new THREE.Mesh(
      trackGeo(createSweptHeadlampGeometry(side, 0.014)),
      darkChromeMat,
    );
    innerReflector.scale.set(0.88, 0.80, 1);
    innerReflector.position.z = 0.011;
    lampGroup.add(innerReflector);

    // Bi-Function Circular LED Projector Lens + Precision Chrome Shroud Ring
    const coneGeo = trackGeo(new THREE.CylinderGeometry(0.038, 0.015, 0.032, 18, 1, true));
    coneGeo.rotateX(Math.PI / 2);
    const lowBeamBowl = new THREE.Mesh(coneGeo, chromeMat);
    lowBeamBowl.position.set(side * 0.022, -0.002, 0.015);
    lampGroup.add(lowBeamBowl);

    const projectorRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.036, 0.0045, 10, 28)),
      chromeMat,
    );
    projectorRing.position.set(side * 0.022, -0.002, 0.028);
    lampGroup.add(projectorRing);

    const highBeamCone = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.028, 0.011, 0.026, 12, 1, true)).rotateX(Math.PI / 2),
      chromeMat,
    );
    highBeamCone.position.set(-side * 0.078, -0.012, 0.013);
    lampGroup.add(highBeamCone);

    const mainBulb = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.026, 18, 16)),
      halogenBulbMat,
    );
    mainBulb.position.set(side * 0.022, -0.002, 0.022);
    lampGroup.add(mainBulb);

    const innerBulb = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.019, 16, 14)),
      halogenBulbMat,
    );
    innerBulb.position.set(-side * 0.078, -0.012, 0.017);
    lampGroup.add(innerBulb);

    // Signature 2022 GCC L-Shaped 3D Curved White LED DRL Light-Guide Bar
    const drlGuide = new THREE.Mesh(
      trackGeo(createAccent2022DrlTubeGeometry(side)),
      drlBarMat,
    );
    lampGroup.add(drlGuide);

    // Inner-wing amber turn signal reflector
    const amberMarker = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.044, 0.032, 0.012)),
      amberTurnMat,
    );
    amberMarker.position.set(-side * 0.138, -0.014, 0.006);
    lampGroup.add(amberMarker);

    // Glossy clear curved outer polycarbonate lens
    const lens = new THREE.Mesh(
      trackGeo(createSweptHeadlampGeometry(side, 0.012)),
      headlampLensMat,
    );
    lens.scale.set(1.015, 1.015, 1);
    lens.position.z = 0.026;
    lens.renderOrder = 5;
    lampGroup.add(lens);

    // Lightweight additive radial glow halo (ensures luminous headlights on mobile/Fast tier without Bloom!)
    const hlSprite = new THREE.Sprite(headGlowSpriteMat);
    hlSprite.position.set(side * 0.60, 0.715, 2.08);
    hlSprite.scale.set(0.66, 0.42, 1);
    hlSprite.raycast = () => {};
    root.add(hlSprite);
    headGlowSprites.push(hlSprite);

    const spot = new THREE.SpotLight(0xfff4e2, 2.2, 8.5, Math.PI / 5, 0.65, 1.8);
    spot.position.set(side * 0.56, 0.71, 2.20);
    spot.target.position.set(side * 0.42, 0.05, 6.2);
    root.add(spot);
    root.add(spot.target);
    headlampSpots.push(spot);
  }

  // =========================================================================
  // 4. SIGNATURE 2022 HYUNDAI ACCENT (GCC FACELIFT) REAR FASCIA
  //    Faceted 2-Piece LED Taillamps + Chrome U-Wing Diffuser + Twin Reflectors
  // =========================================================================
  for (const side of [-1, 1] as const) {
    const tailGroup = new THREE.Group();
    tailGroup.name = side > 0 ? 'Taillamp_L_2022' : 'Taillamp_R_2022';
    tailGroup.position.set(side * 0.556, 0.876, -2.126);
    tailGroup.rotation.y = Math.PI - side * 0.30;
    root.add(tailGroup);

    const redHousing = new THREE.Mesh(
      trackGeo(createSweptTaillampGeometry(-side as 1 | -1, 0.036)),
      tailRedLensMat,
    );
    tailGroup.add(redHousing);

    // Segmented angular 2022 GCC LED tail-signature blades (upper sweep + lower chevron)
    const upperSig = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.014, 0.015)), tailLightBarMat);
    upperSig.position.set(-side * 0.01, 0.034, 0.017);
    upperSig.rotation.z = side * 0.05;
    tailGroup.add(upperSig);

    const lowerSig = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.013, 0.015)), tailLightBarMat);
    lowerSig.position.set(-side * 0.018, -0.034, 0.017);
    lowerSig.rotation.z = -side * 0.04;
    tailGroup.add(lowerSig);

    // Clear crystalline reverse light bar
    const revStrip = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.18, 0.022, 0.016)),
      tailReverseMat,
    );
    revStrip.position.set(side * 0.068, -0.003, 0.017);
    tailGroup.add(revStrip);

    // Rear amber turn signal chamber
    const rearTurn = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.082, 0.034, 0.016)),
      amberTurnMat,
    );
    rearTurn.position.set(-side * 0.128, -0.002, 0.015);
    tailGroup.add(rearTurn);

    // Lightweight additive taillight halo sprite
    const tlSprite = new THREE.Sprite(tailGlowSpriteMat);
    tlSprite.position.set(side * 0.58, 0.88, -2.15);
    tlSprite.scale.set(0.58, 0.32, 1);
    tlSprite.raycast = () => {};
    root.add(tlSprite);
    tailGlowSprites.push(tlSprite);

    // Twin horizontal ruby-red lower bumper reflectors framed by the continuous chrome U-wing trim!
    const bumperRef = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.22, 0.032, 0.014)),
      tailRedLensMat,
    );
    bumperRef.position.set(side * 0.485, 0.32, -2.152);
    bumperRef.rotation.y = side * -0.22;
    rearBumperGroup.add(bumperRef);

    // Lower chrome return bar framing the bottom of each rear reflector
    const lowerChromeBar = new THREE.Mesh(
      trackGeo(createAccent2022ReflectorLowerChromeGeometry(side)),
      chromeMat,
    );
    rearBumperGroup.add(lowerChromeBar);

    // Vertical matte-black aerodynamic side-vent slit on outer rear bumper corners (exact Rear 3/4 match!)
    const sideSlit = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.022, 0.21, 0.014, 0.006, 0.003)),
      glossBlackMat,
    );
    sideSlit.position.set(side * 0.728, 0.505, -2.062);
    sideSlit.rotation.y = side * -0.78;
    sideSlit.rotation.z = side * -0.14;
    rearBumperGroup.add(sideSlit);
  }

  // Continuous bright-chrome U-wing diffuser outline strip across the entire 2022 GCC rear bumper!
  const rearDiffuserChrome = new THREE.Mesh(
    trackGeo(createAccent2022RearChromeTrimGeometry()),
    chromeMat,
  );
  rearDiffuserChrome.name = 'Rear_Diffuser_Chrome_2022';
  rearBumperGroup.add(rearDiffuserChrome);

  // 4 sculpted vertical aerodynamic diffuser fins across lower rear diffuser center
  for (const fx of [-0.21, -0.07, 0.07, 0.21]) {
    const fin = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.016, 0.068, 0.032, 0.004, 0.003)),
      glossBlackMat,
    );
    fin.position.set(fx, 0.268, -2.185 + Math.abs(fx) * 0.035);
    rearBumperGroup.add(fin);
  }

  // Rear license plate mounted cleanly on trunk/bumper pocket (2022 KSA / GCC studio plate)
  const rearPlateMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.licensePlate,
      roughness: 0.34,
      metalness: 0.14,
    }),
  );
  const rearPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.112, 0.01)), rearPlateMat);
  rearPlate.position.set(0, 0.805, -2.142);
  rearPlate.rotation.y = Math.PI;
  rearBumperGroup.add(rearPlate);
  registerInteractive(rearBumperGroup, 'rear-bumper');

  // --- INTERNAL REAR CRASH REINFORCEMENT BEAM (Revealed when Rear Bumper opens!) ---
  const rearCrashBarGroup = new THREE.Group();
  rearCrashBarGroup.name = 'RearCrashBarAssembly';
  rearCrashBarGroup.visible = false;
  root.add(rearCrashBarGroup);

  for (const side of [-1, 1] as const) {
    const rearCrushCan = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.10, 0.10, 0.14)),
      darkSteelMat,
    );
    rearCrushCan.position.set(side * 0.44, 0.48, -1.94);
    rearCrashBarGroup.add(rearCrushCan);

    // Cabin air pressure relief louver vent behind bumper corners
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
    rbPos.setZ(i, rbPos.getZ(i) + x * x * 0.20);
  }
  rearBeamGeo.computeVertexNormals();
  const rearCrashBeam = new THREE.Mesh(rearBeamGeo, crashBeamSteelMat);
  rearCrashBeam.position.set(0, 0.48, -2.02);
  rearCrashBarGroup.add(rearCrashBeam);

  const rearFoamGeo = trackGeo(new THREE.BoxGeometry(1.04, 0.078, 0.045, 14, 1, 1));
  const rfPos = rearFoamGeo.attributes.position;
  for (let i = 0; i < rfPos.count; i++) {
    const x = rfPos.getX(i);
    rfPos.setZ(i, rfPos.getZ(i) + x * x * 0.20);
  }
  rearFoamGeo.computeVertexNormals();
  const rearFoam = new THREE.Mesh(rearFoamGeo, eppFoamMat);
  rearFoam.position.set(0, 0.48, -2.068);
  rearCrashBarGroup.add(rearFoam);

  // =========================================================================
  // 5. ARTICULATED HOOD + HYPER-DETAILED 1.6L SMARTSTREAM G1.6 ENGINE BAY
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
  root.add(engineBayHandle.group);

  // Articulated Hood Hinge Group (pivots cleanly at cowl z = +0.86, y = 0.942)
  const hoodPivot = new THREE.Group();
  hoodPivot.position.set(0, 0.942, 0.86);
  root.add(hoodPivot);

  const hoodPanel = new THREE.Mesh(trackGeo(createHoodPanelGeometry()), paintMat);
  hoodPanel.castShadow = true;
  hoodPanel.receiveShadow = true;
  hoodPivot.add(hoodPanel);

  const hoodLiner = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(1.06, 0.016, 0.84, 0.05, 0.005)),
    matteTrimMat,
  );
  hoodLiner.position.set(0, -0.078, 0.52);
  hoodLiner.rotation.x = 0.18;
  hoodPivot.add(hoodLiner);

  // Stamped inner hood perimeter stiffening frame & latch striker (gives real thickness when hood opens)
  for (const side of [-1, 1] as const) {
    const hoodRail = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.055, 0.022, 0.94, 0.01, 0.004)),
      darkSteelMat,
    );
    hoodRail.position.set(side * 0.59, -0.088, 0.54);
    hoodRail.rotation.x = 0.185;
    hoodPivot.add(hoodRail);
  }
  const hoodFrontBeam = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(1.16, 0.022, 0.06, 0.01, 0.004)),
    darkSteelMat,
  );
  hoodFrontBeam.position.set(0, -0.172, 1.01);
  hoodPivot.add(hoodFrontBeam);

  const hoodStriker = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.018, 0.004, 8, 16, Math.PI)),
    chromeMat,
  );
  hoodStriker.position.set(0, -0.188, 1.01);
  hoodStriker.rotation.z = Math.PI;
  hoodPivot.add(hoodStriker);

  // =========================================================================
  // 6. ARTICULATED REAR TRUNK LID & 13.7 CU. FT. CARGO BAY
  // =========================================================================
  const trunkCargo = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.16, 0.06, 0.54)), carpetMat);
  trunkCargo.position.set(0, 0.62, -1.78);
  root.add(trunkCargo);

  // Trunk gutter lip & weatherstrip seal around cargo opening
  const trunkSeal = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(1.18, 0.018, 0.52, 0.04, 0.004)),
    matteTrimMat,
  );
  trunkSeal.position.set(0, 0.94, -1.80);
  root.add(trunkSeal);

  const trunkPivot = new THREE.Group();
  trunkPivot.position.set(0, 1.015, -1.50);
  root.add(trunkPivot);

  const trunkLid = new THREE.Mesh(trackGeo(createTrunkLidGeometry()), paintMat);
  trunkLid.castShadow = true;
  trunkLid.receiveShadow = true;
  trunkPivot.add(trunkLid);

  // Molded inner trunk liner panel & gooseneck hinges (gives trunk lid real structural depth!)
  const trunkInnerLiner = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(1.06, 0.018, 0.52, 0.04, 0.005)),
    matteTrimMat,
  );
  trunkInnerLiner.position.set(0, -0.022, -0.32);
  trunkPivot.add(trunkInnerLiner);

  for (const side of [-1, 1] as const) {
    const hingeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.48, -0.02, -0.05),
      new THREE.Vector3(side * 0.48, -0.14, -0.14),
      new THREE.Vector3(side * 0.48, -0.04, -0.26),
    ]);
    const hingeArm = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(hingeCurve, 10, 0.009, 6, false)),
      darkSteelMat,
    );
    trunkPivot.add(hingeArm);
  }

  const rearEmblem = createHyundaiEmblem(0.96, chromeMat, glossBlackMat);
  rearEmblem.position.set(0, -0.075, -0.635);
  rearEmblem.rotation.y = Math.PI;
  trunkPivot.add(rearEmblem);

  // Subtle recessed reverse-camera pod directly under the Hyundai emblem above the trunk plate
  const revCamPod = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.056, 0.02, 0.022)), glossBlackMat);
  revCamPod.position.set(0, -0.145, -0.625);
  trunkPivot.add(revCamPod);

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
  // Upper-left trunk lid "ACCENT" chrome lettering (exact Rear Elevation match for 2022 GCC spec!)
  const accentBadge = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.20, 0.036)), accentBadgeMat);
  accentBadge.position.set(0.42, -0.068, -0.618);
  accentBadge.rotation.y = Math.PI;
  trunkPivot.add(accentBadge);

  // =========================================================================
  // 7. ARTICULATED FRONT DOORS (SURFACE-CONFORMING CURVED SHEETMETAL, JAMBS & HEM FLANGES)
  // =========================================================================
  const leftDoorPivot = new THREE.Group();
  leftDoorPivot.position.set(0.84, 0.56, 0.775);
  root.add(leftDoorPivot);

  const rightDoorPivot = new THREE.Group();
  rightDoorPivot.position.set(-0.84, 0.56, 0.775);
  root.add(rightDoorPivot);

  // Recessed body-side door jamb sills & B-pillar striker posts (visible when doors open!)
  for (const side of [-1, 1] as const) {
    const sillJamb = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.085, 0.06, 0.92, 0.015, 0.005)),
      matteTrimMat,
    );
    sillJamb.position.set(side * 0.77, 0.24, 0.28);
    root.add(sillJamb);

    const bStrikerPost = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.075, 0.68, 0.08, 0.012, 0.005)),
      darkSteelMat,
    );
    bStrikerPost.position.set(side * 0.775, 0.58, -0.17);
    root.add(bStrikerPost);

    const doorStrikerU = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.014, 0.0035, 8, 14, Math.PI)),
      chromeMat,
    );
    doorStrikerU.rotation.y = Math.PI / 2;
    doorStrikerU.position.set(side * 0.81, 0.68, -0.17);
    root.add(doorStrikerU);
  }

  const sharedMirrorCapGeo = trackGeo(createSculptedMirrorCapGeometry());
  // Sculpted beveled ergonomic pull handle (not a raw sausage capsule!)
  const sharedHandleGeo = trackGeo(createBeveledBoxGeometry(0.022, 0.026, 0.165, 0.008, 0.006));
  const sharedHandleCupGeo = trackGeo(createBeveledBoxGeometry(0.014, 0.052, 0.145, 0.016, 0.004));

  const buildFrontDoor = (pivot: THREE.Group, side: 1 | -1) => {
    const pPos: [number, number, number] = [pivot.position.x, pivot.position.y, pivot.position.z];

    // True curved Class-A front door outer sheetmetal skin!
    const doorSkin = new THREE.Mesh(
      trackGeo(createSculptedFrontDoorSkinGeometry(side, pPos)),
      paintMat,
    );
    doorSkin.castShadow = true;
    doorSkin.receiveShadow = true;
    pivot.add(doorSkin);

    // Inner sheetmetal perimeter hem flange & rubber weatherstrip gasket (gives door real physical thickness!)
    const doorEndCap = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.068, 0.64, 0.032, 0.008, 0.004)),
      paintMat,
    );
    doorEndCap.position.set(-side * 0.018, 0.03, -0.92);
    pivot.add(doorEndCap);

    const doorBottomHem = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.068, 0.028, 0.90, 0.008, 0.004)),
      paintMat,
    );
    doorBottomHem.position.set(-side * 0.018, -0.295, -0.47);
    pivot.add(doorBottomHem);

    // Interior molded door card + armrest + power window switches + inner latch + speaker grille
    const card = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.042, 0.58, 0.84, 0.02, 0.006)),
      dashCharcoalMat,
    );
    card.position.set(-side * 0.042, 0.03, -0.45);
    pivot.add(card);

    const armrest = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.062, 0.052, 0.42, 0.016, 0.006)),
      bolsterClothMat,
    );
    armrest.position.set(-side * 0.066, -0.01, -0.46);
    pivot.add(armrest);

    const switchPod = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.034, 0.014, 0.14)), glossBlackMat);
    switchPod.position.set(-side * 0.068, 0.02, -0.34);
    pivot.add(switchPod);

    const innerLatch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.02, 0.026, 0.095)), chromeMat);
    innerLatch.position.set(-side * 0.06, 0.16, -0.24);
    pivot.add(innerLatch);

    const speakerGrille = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.012, 18)), matteTrimMat);
    speakerGrille.rotation.z = Math.PI / 2;
    speakerGrille.position.set(-side * 0.058, -0.15, -0.22);
    pivot.add(speakerGrille);

    // Sculpted ergonomic pull-type exterior door handle + chrome accent trim (2022 GCC spec!)
    const handleCup = new THREE.Mesh(sharedHandleCupGeo, matteTrimMat);
    handleCup.position.set(side * 0.022, 0.235, -0.71);
    pivot.add(handleCup);

    const handle = new THREE.Mesh(sharedHandleGeo, chromeMat);
    handle.position.set(side * 0.043, 0.238, -0.71);
    pivot.add(handle);

    // Exact-fit curved front door window pane from the shared greenhouse surface!
    const frontGlass = new THREE.Mesh(
      trackGeo(
        createGreenhousePatchGeometry({
          side,
          u0: 0.560,
          u1: 0.924,
          v0: 0.04,
          v1: 0.885,
          inset: 0.009,
          segU: 14,
          segV: 8,
          originOffset: pPos,
        }),
      ),
      glassMat,
    );
    frontGlass.renderOrder = 4;
    pivot.add(frontGlass);

    // Moving front-door chrome lower window beltline molding (swings cleanly with the door!)
    const frontBeltStrip = new THREE.Mesh(
      trackGeo(
        createGreenhousePatchGeometry({
          side,
          u0: 0.560,
          u1: 0.924,
          v0: 0.0,
          v1: 0.036,
          inset: 0.001,
          segU: 10,
          segV: 2,
          originOffset: pPos,
        }),
      ),
      chromeMat,
    );
    pivot.add(frontBeltStrip);

    // Authentic 2022 Accent GCC Dual-Tone Side Mirror with Integrated LED Turn Repeater Strip!
    const mirrorGroup = new THREE.Group();
    mirrorGroup.position.set(side * -0.018, 0.40, -0.11);
    pivot.add(mirrorGroup);

    const sailShape = new THREE.Shape();
    sailShape.moveTo(-0.075, -0.02);
    sailShape.lineTo(0.075, -0.02);
    sailShape.lineTo(0.055, 0.085);
    sailShape.closePath();
    const sailGeo = trackGeo(new THREE.ExtrudeGeometry(sailShape, { depth: 0.022, bevelEnabled: false }));
    sailGeo.center();
    sailGeo.rotateY(Math.PI / 2);
    const sail = new THREE.Mesh(sailGeo, matteTrimMat);
    mirrorGroup.add(sail);

    const stalk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.015, 0.02, 0.088, 12)), matteTrimMat);
    stalk.rotation.z = side * -1.28;
    stalk.position.set(side * 0.048, 0.018, -0.005);
    mirrorGroup.add(stalk);

    const lowerBase = new THREE.Mesh(sharedMirrorCapGeo, matteTrimMat);
    lowerBase.scale.set(0.96, 0.72, 0.96);
    lowerBase.position.set(side * 0.122, 0.034, -0.01);
    lowerBase.rotation.y = side * -0.18;
    mirrorGroup.add(lowerBase);

    const cap = new THREE.Mesh(sharedMirrorCapGeo, paintMat);
    cap.position.set(side * 0.122, 0.052, -0.008);
    cap.rotation.y = side * -0.18;
    cap.castShadow = true;
    mirrorGroup.add(cap);

    // Integrated slim amber/clear LED turn signal repeater on mirror front edge
    const mirrorRepeater = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.092, 0.011, 0.01)),
      amberTurnMat,
    );
    mirrorRepeater.position.set(side * 0.132, 0.047, 0.036);
    mirrorRepeater.rotation.y = side * -0.18;
    mirrorGroup.add(mirrorRepeater);

    const mirrorFace = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(0.14, 0.072)),
      chromeMat,
    );
    mirrorFace.position.set(side * 0.122, 0.048, -0.036);
    mirrorFace.rotation.y = Math.PI + side * -0.18;
    mirrorGroup.add(mirrorFace);
  };

  buildFrontDoor(leftDoorPivot, 1);
  buildFrontDoor(rightDoorPivot, -1);

  // Rear sculpted chrome pull door handles + recessed dark finger cups
  for (const side of [-1, 1] as const) {
    const [hx, hy, hz] = evaluateSideSurface(-0.90, 0.78, side);
    const rearCup = new THREE.Mesh(sharedHandleCupGeo, matteTrimMat);
    rearCup.position.set(hx + side * 0.004, hy, hz);
    root.add(rearCup);

    const rearHandle = new THREE.Mesh(sharedHandleGeo, chromeMat);
    rearHandle.position.set(hx + side * 0.022, hy + 0.003, hz);
    root.add(rearHandle);
  }

  // =========================================================================
  // 8. HYPER-DETAILED INTERACTIVE CABIN INTERIOR (LIVE GAUGES, 5" SCREEN, PEDALS)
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
  root.add(cabinHandle.group);
  const { steeringWheelPivot } = cabinHandle;

  // =========================================================================
  // 9. AUTHENTIC 2022 GCC RUNNING GEAR: 16" DUAL-TONE DIAMOND-CUT TURBINE ALLOYS
  //    (195/55 R16), FRONT VENTED DISCS + MACPHERSON STRUTS, REAR TORSION AXLE
  // =========================================================================
  const RIM_RADIUS_16IN = 0.214; // Authentic 16-inch GCC alloy rim diameter (406mm + flange)
  const sharedTireGeo = trackGeo(createRadialTireGeometry(RIM_RADIUS_16IN));
  const sharedSidewallDiscGeo = trackGeo(
    new THREE.RingGeometry(RIM_RADIUS_16IN, ACCENT_DIMENSIONS.tireOuterRadius - 0.014, 48),
  );
  const sharedSteelRimGeo = trackGeo(
    new THREE.CylinderGeometry(
      RIM_RADIUS_16IN,
      RIM_RADIUS_16IN,
      ACCENT_DIMENSIONS.tireWidth * 0.86,
      36,
    ),
  );
  sharedSteelRimGeo.rotateZ(Math.PI / 2);

  // Front vented cast-iron rotor (10.1" / 256mm) + Rear authentic cast-iron drum brake (203mm)!
  const sharedRotorGeo = trackGeo(new THREE.CylinderGeometry(0.138, 0.138, 0.024, 32));
  sharedRotorGeo.rotateZ(Math.PI / 2);
  const sharedRearDrumGeo = trackGeo(new THREE.CylinderGeometry(0.114, 0.118, 0.058, 28));
  sharedRearDrumGeo.rotateZ(Math.PI / 2);
  const sharedDrumBackingGeo = trackGeo(new THREE.CylinderGeometry(0.12, 0.12, 0.012, 24));
  sharedDrumBackingGeo.rotateZ(Math.PI / 2);
  const sharedCaliperBodyGeo = trackGeo(createBeveledBoxGeometry(0.062, 0.112, 0.072, 0.014, 0.008));
  const sharedCaliperBridgeGeo = trackGeo(createBeveledBoxGeometry(0.046, 0.048, 0.088, 0.008, 0.005));

  const sharedOuterLipGeo = trackGeo(new THREE.TorusGeometry(0.208, 0.011, 14, 48));
  sharedOuterLipGeo.rotateY(Math.PI / 2);

  const sharedDishGeo = trackGeo(createWheelCoverDishGeometry());
  const sharedSpokeBladeGeo = trackGeo(createSculptedWheelSpokeGeometry());
  const sharedSecondarySpokeGeo = trackGeo(createAccent2022SecondarySpokeGeometry());
  const sharedLugGeo = trackGeo(new THREE.CylinderGeometry(0.0085, 0.0085, 0.014, 10));
  sharedLugGeo.rotateZ(Math.PI / 2);

  const castDrumMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b4048,
      bumpMap: textures.castAlumBump,
      bumpScale: 0.008,
      metalness: 0.72,
      roughness: 0.56,
    }),
  );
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

  // Full Front MacPherson Strut + Coil Spring + Lower A-Arm + CV Half-Shaft + Rear Torsion Beam + Exhaust!
  const suspensionGroup = new THREE.Group();
  suspensionGroup.name = 'AccentChassisSuspensionAndExhaust';
  root.add(suspensionGroup);

  const frontCoilSpringGeo = trackGeo(createHelicalSpringGeometry(0.056, 0.25, 6, 0.0075, 48, 6));
  const rearCoilSpringGeo = trackGeo(createHelicalSpringGeometry(0.048, 0.21, 5.5, 0.007, 42, 6));

  for (const side of [-1, 1] as const) {
    // Front MacPherson strut damper tube + helical coil spring + top mount + lower A-arm + CV axle
    const strutPivot = new THREE.Group();
    strutPivot.position.set(side * 0.57, 0.34, ACCENT_DIMENSIONS.frontAxleZ);
    strutPivot.rotation.z = side * 0.14;
    suspensionGroup.add(strutPivot);

    const strutTube = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.024, 0.026, 0.42, 14)),
      glossBlackMat,
    );
    strutTube.position.y = 0.18;
    strutPivot.add(strutTube);

    const chromePistonRod = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.26, 12)),
      chromeMat,
    );
    chromePistonRod.position.y = 0.36;
    strutPivot.add(chromePistonRod);

    const frontSpring = new THREE.Mesh(frontCoilSpringGeo, springCoilMat);
    frontSpring.position.y = 0.22;
    strutPivot.add(frontSpring);

    const springPerch = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.068, 0.045, 0.018, 16)),
      darkSteelMat,
    );
    springPerch.position.y = 0.22;
    strutPivot.add(springPerch);

    // Lower forged L/A-arm control arm connecting subframe to front hub knuckle
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.31, 0.24, ACCENT_DIMENSIONS.frontAxleZ + 0.06),
      new THREE.Vector3(side * 0.62, 0.245, ACCENT_DIMENSIONS.frontAxleZ),
      new THREE.Vector3(side * 0.32, 0.24, ACCENT_DIMENSIONS.frontAxleZ - 0.18),
    ]);
    const lowerArm = new THREE.Mesh(
      trackGeo(new THREE.TubeGeometry(armCurve, 14, 0.017, 8, false)),
      darkSteelMat,
    );
    suspensionGroup.add(lowerArm);

    // Front FWD CV half-shaft + outer/inner ribbed rubber CV boots
    const cvShaft = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.44, 12)),
      darkSteelMat,
    );
    cvShaft.rotation.z = Math.PI / 2;
    cvShaft.position.set(side * 0.44, 0.32, ACCENT_DIMENSIONS.frontAxleZ + 0.02);
    suspensionGroup.add(cvShaft);

    for (const bx of [0.26, 0.60]) {
      const cvBoot = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.022, 0.044, 0.085, 14)),
        matteTrimMat,
      );
      cvBoot.rotation.z = (side * Math.PI) / 2;
      cvBoot.position.set(side * bx, 0.32, ACCENT_DIMENSIONS.frontAxleZ + 0.02);
      suspensionGroup.add(cvBoot);
    }

    // Rear trailing arm + helical coil spring + telescopic shock absorber
    const trailingArm = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.046, 0.056, 0.42, 0.01, 0.005)),
      darkSteelMat,
    );
    trailingArm.position.set(side * 0.59, 0.29, ACCENT_DIMENSIONS.rearAxleZ + 0.16);
    suspensionGroup.add(trailingArm);

    const rearSpring = new THREE.Mesh(rearCoilSpringGeo, springCoilMat);
    rearSpring.position.set(side * 0.55, 0.29, ACCENT_DIMENSIONS.rearAxleZ + 0.05);
    suspensionGroup.add(rearSpring);

    const rearShock = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.34, 12)),
      glossBlackMat,
    );
    rearShock.position.set(side * 0.59, 0.42, ACCENT_DIMENSIONS.rearAxleZ - 0.07);
    rearShock.rotation.x = 0.14;
    suspensionGroup.add(rearShock);
  }

  // Front sway bar + Rear coupled torsion twist-beam axle (authentic 2020 Hyundai Accent HC architecture!)
  const frontSubframe = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.68, 0.042, 0.48, 0.03, 0.006)),
    darkSteelMat,
  );
  frontSubframe.position.set(0, 0.23, ACCENT_DIMENSIONS.frontAxleZ - 0.04);
  suspensionGroup.add(frontSubframe);

  const rearTorsionBeam = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(1.18, 0.052, 0.068, 0.014, 0.006)),
    darkSteelMat,
  );
  rearTorsionBeam.position.set(0, 0.29, ACCENT_DIMENSIONS.rearAxleZ + 0.22);
  suspensionGroup.add(rearTorsionBeam);

  // Full Underbody Exhaust System (Downpipe -> Catalytic Converter -> Resonator -> Rear Muffler -> Tailpipe)
  const exhaustPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.02, 0.24, 1.18),
    new THREE.Vector3(0.04, 0.19, 0.58),
    new THREE.Vector3(0.04, 0.185, -0.35),
    new THREE.Vector3(0.18, 0.22, -1.08),
    new THREE.Vector3(0.32, 0.24, -1.55),
    new THREE.Vector3(0.36, 0.23, -2.06),
  ]);
  const underbodyExhaustPipe = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(exhaustPath, 32, 0.022, 10, false)),
    exhaustSteelMat,
  );
  suspensionGroup.add(underbodyExhaustPipe);

  const catConverter = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.054, 0.054, 0.34, 16)).rotateX(Math.PI / 2),
    exhaustSteelMat,
  );
  catConverter.position.set(0.04, 0.19, 0.45);
  suspensionGroup.add(catConverter);

  const midResonator = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.38, 16)).rotateX(Math.PI / 2),
    exhaustSteelMat,
  );
  midResonator.position.set(0.04, 0.19, -0.38);
  suspensionGroup.add(midResonator);

  const rearMuffler = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.24, 0.125, 0.42, 0.036, 0.012)),
    exhaustSteelMat,
  );
  rearMuffler.position.set(0.32, 0.24, -1.68);
  suspensionGroup.add(rearMuffler);

  const tailpipeTip = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.028, 0.025, 0.12, 16)).rotateX(Math.PI / 2),
    chromeMat,
  );
  tailpipeTip.position.set(0.36, 0.225, -2.08);
  suspensionGroup.add(tailpipeTip);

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

  const wheelKnuckles: Array<{
    group: THREE.Group;
    baseX: number;
    baseY: number;
    baseZ: number;
    side: 1 | -1;
    isFront: boolean;
  }> = [];

  const wheelCoords: Array<{ x: number; z: number; isFront: boolean; side: 1 | -1 }> = [
    { x: ACCENT_DIMENSIONS.halfTrackX, z: ACCENT_DIMENSIONS.frontAxleZ, isFront: true, side: 1 },
    { x: -ACCENT_DIMENSIONS.halfTrackX, z: ACCENT_DIMENSIONS.frontAxleZ, isFront: true, side: -1 },
    { x: ACCENT_DIMENSIONS.halfTrackX, z: ACCENT_DIMENSIONS.rearAxleZ, isFront: false, side: 1 },
    { x: -ACCENT_DIMENSIONS.halfTrackX, z: ACCENT_DIMENSIONS.rearAxleZ, isFront: false, side: -1 },
  ];

  for (const wc of wheelCoords) {
    const knuckle = new THREE.Group();
    knuckle.position.set(wc.x, ACCENT_DIMENSIONS.tireOuterRadius, wc.z);
    root.add(knuckle);
    wheelKnuckles.push({
      group: knuckle,
      baseX: wc.x,
      baseY: ACCENT_DIMENSIONS.tireOuterRadius,
      baseZ: wc.z,
      side: wc.side,
      isFront: wc.isFront,
    });

    // Dynamic per-wheel tire contact shadow patch on showroom floor
    const wShadow = new THREE.Mesh(sharedWheelShadowGeo, wheelShadowMat);
    wShadow.position.set(wc.x, 0.004, wc.z);
    wShadow.raycast = () => {};
    root.add(wShadow);
    wheelShadowMeshes.push(wShadow);

    if (wc.isFront) {
      frontSteerPivots.push(knuckle);
      // Sculpted multi-part front floating brake caliper (piston body + pad bridge + bleed nipple)
      const caliperGroup = new THREE.Group();
      caliperGroup.position.set(-wc.side * 0.018, 0.015, -0.098);
      const calBody = new THREE.Mesh(sharedCaliperBodyGeo, caliperMat);
      caliperGroup.add(calBody);
      const calBridge = new THREE.Mesh(sharedCaliperBridgeGeo, darkSteelMat);
      calBridge.position.set(wc.side * 0.018, 0, 0);
      caliperGroup.add(calBridge);
      const bleedNipple = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.005, 0.005, 0.018, 8)),
        chromeMat,
      );
      bleedNipple.position.set(-wc.side * 0.015, 0.062, -0.01);
      caliperGroup.add(bleedNipple);
      knuckle.add(caliperGroup);
    } else {
      // Authentic 2020 Hyundai Accent SE Rear Drum Brake Backing Plate (NO rear disc calipers!)
      const backingPlate = new THREE.Mesh(sharedDrumBackingGeo, darkSteelMat);
      backingPlate.position.x = -wc.side * 0.022;
      knuckle.add(backingPlate);
    }

    const spinGroup = new THREE.Group();
    knuckle.add(spinGroup);
    wheelSpinGroups.push(spinGroup);

    // 56-segment rounded-shoulder radial tire
    const tire = new THREE.Mesh(sharedTireGeo, tireMat);
    tire.castShadow = true;
    tire.receiveShadow = true;
    spinGroup.add(tire);

    // Subtle textured outer sidewall face
    const swDisc = new THREE.Mesh(sharedSidewallDiscGeo, tireSidewallMat);
    swDisc.position.x = wc.side * (ACCENT_DIMENSIONS.tireWidth * 0.505);
    swDisc.rotation.y = wc.side > 0 ? Math.PI / 2 : -Math.PI / 2;
    spinGroup.add(swDisc);

    // Recessed gloss gunmetal-graphite inner alloy rim barrel
    const steelRim = new THREE.Mesh(sharedSteelRimGeo, gunmetalAlloyMat);
    spinGroup.add(steelRim);

    if (wc.isFront) {
      // Front brushed vented cast-iron brake disc rotor visible behind spokes
      const rotor = new THREE.Mesh(sharedRotorGeo, rotorMat);
      rotor.position.x = wc.side * 0.014;
      spinGroup.add(rotor);
    } else {
      // Rear finned cast-iron drum brake housing
      const rearDrum = new THREE.Mesh(sharedRearDrumGeo, castDrumMat);
      rearDrum.position.x = wc.side * 0.004;
      spinGroup.add(rearDrum);
    }

    // Authentic 2022 Hyundai Accent GCC 16-inch 5-Spoke Dual-Tone Diamond-Cut Turbine Alloy!
    const coverOuterX = wc.side * (ACCENT_DIMENSIONS.tireWidth * 0.435);
    const outerLip = new THREE.Mesh(sharedOuterLipGeo, silverWheelMat);
    outerLip.position.x = coverOuterX;
    spinGroup.add(outerLip);

    const dishHub = new THREE.Mesh(sharedDishGeo, gunmetalAlloyMat);
    dishHub.position.x = coverOuterX + wc.side * 0.002;
    if (wc.side < 0) dishHub.rotation.y = Math.PI;
    spinGroup.add(dishHub);

    // Gloss-black & chrome Hyundai center alloy cap
    const hubBacking = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.028, 0.03, 0.008, 22)),
      glossBlackMat,
    );
    hubBacking.rotation.z = Math.PI / 2;
    hubBacking.position.x = coverOuterX + wc.side * 0.011;
    spinGroup.add(hubBacking);

    const hubEmblem = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.015, 0.0026, 8, 20)),
      chromeMat,
    );
    hubEmblem.rotation.y = Math.PI / 2;
    hubEmblem.scale.set(1.2, 0.65, 1);
    hubEmblem.position.x = coverOuterX + wc.side * 0.016;
    spinGroup.add(hubEmblem);

    // 4 chrome lug nuts arranged in 4×100 bolt circle (authentic Hyundai Accent bolt pattern!)
    for (let l = 0; l < 4; l++) {
      const la = (l / 4) * Math.PI * 2 + Math.PI / 4;
      const lug = new THREE.Mesh(sharedLugGeo, chromeMat);
      lug.position.set(
        coverOuterX + wc.side * 0.002,
        Math.cos(la) * 0.052,
        Math.sin(la) * 0.052,
      );
      spinGroup.add(lug);
    }

    // 5 sweeping diamond-cut machined-aluminum turbine blades + 5 gunmetal recessed split vanes!
    for (let s = 0; s < 5; s++) {
      const baseAngle = (s / 5) * Math.PI * 2;
      const spokeGroup = new THREE.Group();
      spokeGroup.position.x = coverOuterX - wc.side * 0.006;
      spokeGroup.rotation.x = baseAngle;

      const primaryBlade = new THREE.Mesh(sharedSpokeBladeGeo, silverWheelMat);
      if (wc.side < 0) primaryBlade.scale.x = -1;
      spokeGroup.add(primaryBlade);

      const secondaryVane = new THREE.Mesh(sharedSecondarySpokeGeo, gunmetalAlloyMat);
      secondaryVane.position.x = -wc.side * 0.005;
      if (wc.side < 0) secondaryVane.scale.x = -1;
      spokeGroup.add(secondaryVane);

      spinGroup.add(spokeGroup);
    }

    registerInteractive(knuckle, 'wheel-brake-assembly');
  }

  // --- ZERO-GC STARK OUTER DISASSEMBLY TETHER LINES ---
  const STARK_TETHER_COUNT = 11;
  const starkTetherPositions = new Float32Array(STARK_TETHER_COUNT * 2 * 3);
  const starkTetherGeo = trackGeo(new THREE.BufferGeometry());
  starkTetherGeo.setAttribute(
    'position',
    new THREE.BufferAttribute(starkTetherPositions, 3),
  );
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
  // 10. ANIMATION & KINEMATICS STATE (EXPONENTIAL DAMPING)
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
    // Updating scalar/color uniforms on MeshPhysicalMaterial requires ZERO shader recompilation!
    paintMat.color.set(finish.hex);
    paintMat.metalness = finish.metalness;
    paintMat.roughness = finish.roughness;
    paintMat.clearcoat = finish.clearcoat;
    paintMat.clearcoatRoughness = Math.max(0.035, finish.clearcoatRoughness);
    const flakeScale = 0.02 + finish.flakeIntensity * 0.065;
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
      glassMat.transmission = nextTransmission ? 0.72 : 0;
      glassMat.opacity = nextTransmission ? 0.9 : 0.52;
      glassMat.needsUpdate = true;
      headlampLensMat.transmission = nextTransmission ? 0.88 : 0;
      headlampLensMat.opacity = nextTransmission ? 0.9 : 0.36;
      headlampLensMat.needsUpdate = true;
    }

    cabinHandle.applyQuality(profile);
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
      frontCrashBarGroup.position.set(
        0,
        starkExplodeVal * 0.02,
        starkExplodeVal * 0.34,
      );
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

    // Roof Assembly Floats Upward in Stark Explode (revealing complete cabin from above!)
    roofAssemblyGroup.position.set(
      0,
      starkExplodeVal * 0.82 + Math.sin(elapsed * 1.25 + 2.0) * hoverAmp,
      -starkExplodeVal * 0.06,
    );

    // Doors hinge at front (+Z) and extend rearward (-Z): negative Y rotates +X left door OUTWARD!
    const doorOutX = starkExplodeVal * 0.76;
    const doorUpY = starkExplodeVal * 0.14;
    leftDoorPivot.position.set(
      0.84 + doorOutX,
      0.56 + doorUpY + Math.sin(elapsed * 1.65 + 0.6) * hoverAmp,
      0.775,
    );
    rightDoorPivot.position.set(
      -0.84 - doorOutX,
      0.56 + doorUpY + Math.sin(elapsed * 1.65 + 1.9) * hoverAmp,
      0.775,
    );
    leftDoorPivot.rotation.y = -(doorAngle + starkExplodeVal * 0.34);
    rightDoorPivot.rotation.y = doorAngle + starkExplodeVal * 0.34;

    // Hood lifts and floats up-clear during Stark Explode OR Engine Teardown so all 12 engine layers stay unobstructed!
    const hoodLiftY = Math.max(starkExplodeVal * 0.86, engineExplodeVal * 0.56);
    const hoodSlideZ = Math.max(starkExplodeVal * 0.24, engineExplodeVal * -0.16);
    const hoodExtraTilt = Math.max(starkExplodeVal * 0.18, engineExplodeVal * 0.24);
    hoodPivot.position.set(
      0,
      0.942 + hoodLiftY + Math.sin(elapsed * 1.35 + 0.3) * hoverAmp,
      0.86 + hoodSlideZ,
    );
    hoodPivot.rotation.x = -(hoodAngle + hoodExtraTilt);

    // Trunk lifts and floats rearward-up during Stark Explode
    trunkPivot.position.set(
      0,
      1.015 + starkExplodeVal * 0.52 + Math.sin(elapsed * 1.4 + 2.5) * hoverAmp,
      -1.50 - starkExplodeVal * 0.36,
    );
    trunkPivot.rotation.x = trunkAngle + starkExplodeVal * 0.22;

    // All 4 Wheel & Brake Assemblies slide outward laterally in Stark Explode + dynamic tire shadows track!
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

    // Update Zero-GC Stark Outer Assembly Guide Tethers only when positions changed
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
        -0.30,
        0,
        1.38 + roofAssemblyGroup.position.y,
        -0.30 + roofAssemblyGroup.position.z,
      );
      setStarkTether(
        3,
        0,
        0.94,
        1.35,
        0,
        hoodPivot.position.y,
        hoodPivot.position.z + 0.45,
      );
      setStarkTether(
        4,
        0,
        1.01,
        -1.75,
        0,
        trunkPivot.position.y,
        trunkPivot.position.z - 0.25,
      );
      setStarkTether(
        5,
        0.84,
        0.56,
        0.775,
        leftDoorPivot.position.x,
        leftDoorPivot.position.y,
        leftDoorPivot.position.z,
      );
      setStarkTether(
        6,
        -0.84,
        0.56,
        0.775,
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

    // Animated twin windshield wiper blades
    if (state.wiperActive) {
      const sweep = (Math.sin(elapsed * 4.2) * 0.5 + 0.5) * 1.18;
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
    halogenBulbMat.emissiveIntensity = lightsActive ? 3.6 : 0.0;
    drlBarMat.emissiveIntensity = lightsActive ? 2.8 : 0.15;
    tailRedLensMat.emissiveIntensity = lightsActive ? 1.25 : 0.08;
    tailLightBarMat.emissiveIntensity = lightsActive ? 2.8 : 0.08;
    chmslMat.emissiveIntensity = lightsActive ? 1.5 : 0.06;
    // Illuminate bright white rear reverse lamps whenever shifter is in Reverse ('R')!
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

    // Apply Fresnel X-Ray cutaway to procedural exterior painted panels when bodyXray > 0.02
    syncProceduralXray(state.bodyXray, state.hologramMode);

    if (state.hazardsOn) {
      const blinkOn = Math.floor(elapsed * 2.2) % 2 === 0;
      amberTurnMat.emissiveIntensity = blinkOn ? 4.4 : 0.12;
      stillMoving = true;
    } else {
      amberTurnMat.emissiveIntensity = lightsActive ? 0.35 : 0.05;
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
    glossBlackMat.wireframe = enabled;
    matteTrimMat.wireframe = enabled;
    chromeMat.wireframe = enabled;
    darkChromeMat.wireframe = enabled;
    silverWheelMat.wireframe = enabled;
    gunmetalAlloyMat.wireframe = enabled;
    darkSteelMat.wireframe = enabled;
  };

  // Pre-allocated anchor vectors for zero-GC 3D callout projection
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

    // When 1.6L Engine Teardown is open, spotlight the key floating internal engine layers cleanly staggered left/right
    if (eExplode > 0.25) {
      calloutAnchors['valve-cover'].set(0.28, 0.84 + eExplode * 0.56, 1.38 - eExplode * 0.06);
      calloutAnchors['camshafts-timing'].set(-0.34, 0.74 + eExplode * 0.40, 1.46 + eExplode * 0.03);
      calloutAnchors['cylinder-head'].set(0.36, 0.64 + eExplode * 0.25, 1.44);
      calloutAnchors['pistons-rods'].set(-0.34, 0.54 + eExplode * 0.12, 1.52 + eExplode * 0.06);
      calloutAnchors['crankshaft-assembly'].set(0.32, 0.36 - eExplode * 0.14, 1.48 + eExplode * 0.05);

      out.push(
        { partId: 'valve-cover', label: 'Valve Cover', costHint: '$285 OEM', worldPos: calloutAnchors['valve-cover'] },
        { partId: 'camshafts-timing', label: 'DOHC Cams & CVVT', costHint: '$490 OEM', worldPos: calloutAnchors['camshafts-timing'] },
        { partId: 'cylinder-head', label: '16V Cylinder Head', costHint: '$1,650 OEM', worldPos: calloutAnchors['cylinder-head'] },
        { partId: 'pistons-rods', label: 'Pistons & Rods', costHint: '$420 OEM', worldPos: calloutAnchors['pistons-rods'] },
        { partId: 'crankshaft-assembly', label: 'Crankshaft', costHint: '$920 OEM', worldPos: calloutAnchors['crankshaft-assembly'] },
      );

      if (cExplode > 0.35) {
        calloutAnchors['front-bumper'].set(0, 0.52, FRONT_NOSE_Z + Math.max(frontBumperVal * 0.72, cExplode * 1.05));
        out.push({
          partId: 'front-bumper',
          label: 'Front Bumper',
          costHint: '$385 OEM',
          worldPos: calloutAnchors['front-bumper'],
        });
      }
      return out;
    }

    // When bumpers are popped or car is exploded without engine teardown
    if (state.frontBumperOpen || cExplode > 0.25) {
      calloutAnchors['front-bumper'].set(0.45, 0.48, FRONT_NOSE_Z + Math.max(frontBumperVal * 0.72, cExplode * 1.05));
      calloutAnchors['front-crash-bar'].set(-0.35, 0.46, FRONT_NOSE_Z - 0.12 + cExplode * 0.34);
      out.push(
        { partId: 'front-bumper', label: 'Front Bumper', costHint: '$385 OEM', worldPos: calloutAnchors['front-bumper'] },
        { partId: 'front-crash-bar', label: 'Crash Bar & Horns', costHint: '$245 OEM', worldPos: calloutAnchors['front-crash-bar'] },
      );
    }

    if (state.rearBumperOpen || cExplode > 0.25) {
      calloutAnchors['rear-bumper'].set(0, 0.48, REAR_TAIL_Z - Math.max(rearBumperVal * 0.68, cExplode * 0.98));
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
      calloutAnchors['battery-12v'].set(0.46, 0.72, 1.52);
      calloutAnchors['valve-cover'].set(-0.04, 0.76, 1.44);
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

  // Track painted exterior meshes so procedural bodyXray swaps cleanly to Fresnel shader
  const paintedExteriorMeshes: THREE.Mesh[] = [];
  const exteriorClipMaterials = new Set<THREE.Material>([
    paintMat,
    proceduralXrayMat,
    glossBlackMat,
    matteTrimMat,
    glassMat,
    chromeMat,
    darkChromeMat,
    headlampLensMat,
    tailRedLensMat,
    grilleMeshMat,
  ]);
  root.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && m.material === paintMat) {
      paintedExteriorMeshes.push(m);
    }
  });

  let xrayActiveOnProcedural = false;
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

  // Live 3D Section-Cut Clipping Plane across exterior body panels (leaves engine bay & mechanicals unclipped!)
  const setClippingPlanes = (planes: THREE.Plane[]) => {
    const activePlanes = planes.length > 0 ? planes : null;
    for (const mat of exteriorClipMaterials) {
      mat.clippingPlanes = activePlanes;
    }
  };

  // Index interactive meshes by InteractivePartId for fast highlight pulse, isolate/ghost, and camera focus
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

  // Isolate / Ghost Rest for built-in Accent parts (ghosts non-selected interactive sub-parts so inspected component pops)
  let isolatedPartId: InteractivePartId | null = null;
  const originalMatBeforeGhost = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  const setIsolatedPart = (partId: InteractivePartId | null) => {
    if (isolatedPartId === partId) return;
    // Restore previous ghosted meshes first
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
    // Also ghost exterior painted body panels when isolating an internal/mechanical part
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

  const dispose = () => {
    for (const g of ownedGeometries) g.dispose();
    for (const m of ownedMaterials) m.dispose();
  };

  return {
    root,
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

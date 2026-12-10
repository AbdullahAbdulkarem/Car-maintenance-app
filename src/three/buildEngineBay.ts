import * as THREE from 'three';
import { VehicleInteractiveState } from '../domain/accentSpecs';
import { InteractivePartId } from '../domain/interactiveComponents';
import { dampValue } from '../domain/studioLogic';
import { buildSmartstreamEngineInternals } from './buildEngineInternals';
import { createBeveledBoxGeometry, createFlatBeltGeometry } from './cadHelpers';
import { CarTextureBundle } from './carTextures';

export interface EngineBayBuildContext {
  textures: CarTextureBundle;
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  registerInteractive: (obj: THREE.Object3D, partId: InteractivePartId) => void;
  sharedMats: {
    matteTrim: THREE.Material;
    glossBlack: THREE.Material;
    aluminum: THREE.Material;
    darkSteel: THREE.Material;
    chrome: THREE.Material;
    engineCover: THREE.Material;
  };
}

export interface EngineBayHandle {
  group: THREE.Group;
  cadEngineMount: THREE.Group;
  setProceduralCoreVisible: (visible: boolean) => void;
  update: (
    state: VehicleInteractiveState,
    dt: number,
    elapsed: number,
    allowIdleHover: boolean,
  ) => boolean;
}

/**
 * Helper to create a curved 3D hose, cable, wiring loom, or steel brake line along 3D control points.
 */
function makeTube(
  ctx: EngineBayBuildContext,
  pts: Array<[number, number, number]>,
  radius: number,
  mat: THREE.Material,
  tubularSegments = 20,
  radialSegments = 8,
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const geo = ctx.trackGeo(new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false));
  const mesh = new THREE.Mesh(geo, mat);
  return mesh;
}

/**
 * Builds the hyper-detailed, fully wired, fully interactable 1.6L Smartstream G1.6 engine bay
 * of the 2020 Hyundai Accent SE (located at world origin `(0, 0.48, 1.44)`).
 */
export function buildHyperEngineBay(ctx: EngineBayBuildContext): EngineBayHandle {
  const group = new THREE.Group();
  group.name = 'SmartstreamG16EngineBay';
  group.position.set(0, 0.48, 1.44);

  const { trackGeo, trackMat, registerInteractive, sharedMats, textures } = ctx;

  const iTex = textures.internals;

  // Specialized automotive under-hood materials with procedural cast, woven, braided & stamped PBR maps
  const castAlumMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd0d8e2,
      map: iTex.castAlumAlbedo,
      roughnessMap: iTex.castAlumRoughness,
      bumpMap: textures.castAlumBump,
      bumpScale: 0.009,
      metalness: 0.82,
      roughness: 0.42,
      envMapIntensity: 1.35,
    }),
  );
  const brushedSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: iTex.honedSteelAlbedo,
      bumpMap: textures.brushedMetalBump,
      bumpScale: 0.005,
      metalness: 0.94,
      roughness: 0.2,
      envMapIntensity: 1.55,
    }),
  );
  const hoseBlackMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: iTex.epdmRubberAlbedo,
      bumpMap: iTex.epdmRubberBump,
      bumpScale: 0.008,
      roughness: 0.82,
      metalness: 0.04,
    }),
  );
  const loomCorrugatedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: iTex.corrugatedLoomAlbedo,
      bumpMap: iTex.corrugatedLoomBump,
      bumpScale: 0.015,
      roughness: 0.84,
      metalness: 0.08,
    }),
  );
  const moldedPlasticMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: iTex.moldedPlasticAlbedo,
      bumpMap: iTex.moldedPlasticBump,
      bumpScale: 0.006,
      roughness: 0.78,
      metalness: 0.08,
    }),
  );
  const firewallAcousticMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: iTex.firewallAcousticAlbedo,
      bumpMap: iTex.firewallAcousticBump,
      bumpScale: 0.014,
      roughness: 0.9,
      metalness: 0.05,
    }),
  );
  const braidedFuelHoseMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: iTex.braidedSteelHoseAlbedo,
      bumpMap: iTex.braidedSteelHoseBump,
      bumpScale: 0.012,
      metalness: 0.88,
      roughness: 0.28,
    }),
  );
  const heatShieldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: iTex.heatShieldDimpleAlbedo,
      bumpMap: iTex.heatShieldDimpleBump,
      bumpScale: 0.016,
      metalness: 0.86,
      roughness: 0.34,
    }),
  );
  const ribbedBeltMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: iTex.ribbedBeltAlbedo,
      bumpMap: iTex.ribbedBeltBump,
      bumpScale: 0.012,
      roughness: 0.84,
      metalness: 0.06,
    }),
  );
  const redCableMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc81e1e,
      bumpMap: iTex.epdmRubberBump,
      bumpScale: 0.005,
      roughness: 0.44,
      metalness: 0.08,
    }),
  );
  const blueCapMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d68c4,
      bumpMap: iTex.moldedPlasticBump,
      bumpScale: 0.004,
      roughness: 0.38,
      metalness: 0.08,
    }),
  );
  const yellowCapMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xeab308,
      bumpMap: iTex.moldedPlasticBump,
      bumpScale: 0.004,
      roughness: 0.38,
      metalness: 0.08,
    }),
  );
  const oilCapTopMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: iTex.oilCapTopAlbedo,
      roughness: 0.45,
      metalness: 0.08,
    }),
  );
  const coolantCapTopMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: iTex.coolantCapAlbedo,
      roughness: 0.4,
      metalness: 0.08,
    }),
  );
  const washerCapTopMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: iTex.washerCapAlbedo,
      roughness: 0.4,
      metalness: 0.08,
    }),
  );
  const ecuLabelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: iTex.ecuLabelAlbedo,
      roughness: 0.42,
      metalness: 0.14,
    }),
  );
  const greenClipMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.42, metalness: 0.1 }),
  );
  const copperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: iTex.copperWindingAlbedo,
      bumpMap: iTex.copperWindingBump,
      bumpScale: 0.012,
      metalness: 0.88,
      roughness: 0.28,
    }),
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd1a84a,
      bumpMap: textures.brushedMetalBump,
      bumpScale: 0.004,
      metalness: 0.88,
      roughness: 0.24,
    }),
  );
  const translucentTankMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xe6edf2,
      bumpMap: iTex.moldedPlasticBump,
      bumpScale: 0.003,
      roughness: 0.28,
      metalness: 0.02,
      transparent: true,
      opacity: 0.78,
    }),
  );
  const coolantFluidMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: new THREE.Color(0x054a34),
      emissiveIntensity: 0.35,
      roughness: 0.2,
    }),
  );
  const filterPaperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: iTex.filterPaperAlbedo,
      bumpMap: textures.clothBump,
      bumpScale: 0.008,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  const coilGlowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x222730,
      map: iTex.moldedPlasticAlbedo,
      bumpMap: iTex.moldedPlasticBump,
      bumpScale: 0.006,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 0.0,
      roughness: 0.48,
      metalness: 0.22,
    }),
  );
  const batteryLabelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.batteryLabel,
      roughness: 0.42,
      metalness: 0.06,
    }),
  );
  const fuseDiagramMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.fuseDiagram,
      roughness: 0.55,
      metalness: 0.08,
    }),
  );
  const radiatorCoreMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.radiatorCore,
      bumpMap: textures.radiatorCore,
      bumpScale: 0.009,
      metalness: 0.72,
      roughness: 0.35,
    }),
  );

  // =========================================================================
  // 1. STRUCTURAL ENGINE BAY TUB, FIREWALL, CORE SUPPORT & STRUT TOWERS
  // =========================================================================
  const bayFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.22, 0.03, 0.94)), firewallAcousticMat);
  bayFloor.position.set(0, -0.14, 0.02);
  group.add(bayFloor);

  // Rear stamped firewall with quilted acoustic insulation mat
  const firewall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.24, 0.36, 0.035)), firewallAcousticMat);
  firewall.position.set(0, 0.04, -0.44);
  group.add(firewall);

  for (let r = -4; r <= 4; r++) {
    const rib = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.025, 0.28, 0.012)), loomCorrugatedMat);
    rib.position.set(r * 0.12, 0.04, -0.418);
    group.add(rib);
  }

  // Front radiator core support tie-bar, upper rubber hood weatherstrip & central hood latch
  const coreSupport = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(1.30, 0.045, 0.075, 0.012, 0.005)),
    sharedMats.darkSteel,
  );
  coreSupport.position.set(0, 0.14, 0.45);
  group.add(coreSupport);

  const hoodSeal = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.26, 0.014, 0.022)), hoseBlackMat);
  hoodSeal.position.set(0, 0.168, 0.475);
  group.add(hoodSeal);

  // Dedicated warm-white Under-Hood Inspection Fill Light (ramps smoothly when hood opens or engine explodes!)
  const bayInspectLight = new THREE.PointLight(0xfff6ea, 0, 2.2, 1.8);
  bayInspectLight.position.set(0, 0.46, 0.08);
  group.add(bayInspectLight);

  // Inter-subsystem flexible hoses/looms container (cleanly hidden during Stark/Engine Explode so ZERO severed hoses float!)
  const bayRoutingGroup = new THREE.Group();
  bayRoutingGroup.name = 'BayInterconnectRouting';
  group.add(bayRoutingGroup);

  // Dark inner fender apron panels + twin boxed steel longitudinal frame rails + stamped hood hinge arms
  for (const side of [-1, 1]) {
    const apronWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.30, 0.92)), sharedMats.matteTrim);
    apronWall.position.set(side * 0.62, 0.02, 0.01);
    group.add(apronWall);

    const apronRail = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.11, 0.026, 0.88, 0.01, 0.004)),
      sharedMats.darkSteel,
    );
    apronRail.position.set(side * 0.60, 0.165, 0.01);
    group.add(apronRail);

    // Boxed steel structural frame rail running longitudinally under engine bay
    const frameRail = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.085, 0.095, 0.94, 0.014, 0.005)),
      sharedMats.darkSteel,
    );
    frameRail.position.set(side * 0.43, -0.14, 0.02);
    group.add(frameRail);

    // Stamped scissor hood hinge bracket near rear firewall corner
    const hoodHinge = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.024, 0.052, 0.16, 0.008, 0.004)),
      sharedMats.darkSteel,
    );
    hoodHinge.position.set(side * 0.58, 0.195, -0.36);
    hoodHinge.rotation.x = 0.22;
    group.add(hoodHinge);
  }

  const hoodLatch = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.085, 0.055, 0.065, 0.012, 0.005)),
    brushedSteelMat,
  );
  hoodLatch.position.set(0, 0.148, 0.46);
  group.add(hoodLatch);

  // Left & Right MacPherson Strut Towers with 3 hex mounting bolts + top cap
  const hexBoltGeo = trackGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.012, 6));
  for (const side of [-1, 1]) {
    const tower = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.095, 0.118, 0.21, 22)),
      sharedMats.darkSteel,
    );
    tower.position.set(side * 0.50, 0.05, -0.18);
    group.add(tower);

    const mountRing = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.068, 0.072, 0.014, 20)),
      sharedMats.matteTrim,
    );
    mountRing.position.set(side * 0.50, 0.16, -0.18);
    group.add(mountRing);

    const centerCap = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.022, 0.024, 0.018, 16)),
      castAlumMat,
    );
    centerCap.position.set(side * 0.50, 0.172, -0.18);
    group.add(centerCap);

    for (let b = 0; b < 3; b++) {
      const a = (b / 3) * Math.PI * 2 + 0.35;
      const bolt = new THREE.Mesh(hexBoltGeo, brushedSteelMat);
      bolt.position.set(side * 0.50 + Math.cos(a) * 0.054, 0.17, -0.18 + Math.sin(a) * 0.054);
      group.add(bolt);
    }
  }

  // Animated folding steel Hood Prop Rod (lifts up cleanly to brace hood when hoodOpen = true)
  const propRodPivot = new THREE.Group();
  propRodPivot.position.set(-0.42, 0.16, 0.44);
  group.add(propRodPivot);
  const propRod = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0055, 0.0055, 0.62, 10)), sharedMats.darkSteel);
  propRod.rotation.z = Math.PI / 2;
  propRod.position.set(0.31, 0, 0);
  propRodPivot.add(propRod);
  const propClip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.018, 0.022)), yellowCapMat);
  propClip.position.set(0.18, 0.005, 0);
  propRodPivot.add(propClip);

  // =========================================================================
  // 2. 1.6L SMARTSTREAM G1.6 ENGINE CORE (7-LAYER STARK INTERNAL TEARDOWN!)
  // =========================================================================
  const engineBlockGroup = new THREE.Group();
  engineBlockGroup.position.set(-0.06, 0.0, 0.02);
  group.add(engineBlockGroup);

  // Precision mount node for the real 211-piece OpenCascade/CadQuery DOHC engine GLB
  const cadEngineMount = new THREE.Group();
  cadEngineMount.name = 'RealCadEngineMount';
  cadEngineMount.position.set(-0.06, -0.025, 0.02);
  cadEngineMount.scale.setScalar(0.68);
  group.add(cadEngineMount);

  let proceduralCoreVisible = true;
  const setProceduralCoreVisible = (visible: boolean) => {
    proceduralCoreVisible = visible;
    engineBlockGroup.visible = visible;
  };

  const internals = buildSmartstreamEngineInternals({
    textures,
    trackGeo,
    trackMat,
    registerInteractive,
    mats: {
      castAlum: castAlumMat,
      brushedSteel: brushedSteelMat,
      darkSteel: sharedMats.darkSteel,
      matteTrim: moldedPlasticMat,
      copper: copperMat,
      brass: brassMat,
    },
  });
  engineBlockGroup.add(internals.group);

  // Interactive SAE 0W-20 Oil Filler Cap mounted directly on the floating Valve Cover layer
  const oilCapGroup = new THREE.Group();
  oilCapGroup.position.set(-0.145, 0.162, 0.058);
  internals.layers.valveCover.add(oilCapGroup);
  const oilCapNeck = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.026, 0.028, 0.026, 18)),
    [moldedPlasticMat, oilCapTopMat, moldedPlasticMat],
  );
  oilCapGroup.add(oilCapNeck);
  const oilCapGrip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.056, 0.012, 0.014)), sharedMats.glossBlack);
  oilCapGrip.position.y = 0.016;
  oilCapGroup.add(oilCapGrip);
  registerInteractive(oilCapGroup, 'oil-filler-cap');

  // 4× INDIVIDUAL IGNITION COIL-ON-PLUG PACKS + WATERPROOF PLUGS + BRAIDED LOOM
  const coilsGroup = new THREE.Group();
  engineBlockGroup.add(coilsGroup);
  const coilGlowMeshes: THREE.Mesh[] = [];
  for (let c = 0; c < 4; c++) {
    const cx = -0.135 + c * 0.09;
    const coilTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.044, 0.026, 0.054)), coilGlowMat.clone());
    coilTop.position.set(cx, 0.16, -0.005);
    coilsGroup.add(coilTop);
    coilGlowMeshes.push(coilTop);

    // Securing bolt boss
    const coilBolt = new THREE.Mesh(hexBoltGeo, brushedSteelMat);
    coilBolt.position.set(cx + 0.018, 0.155, 0.024);
    coilsGroup.add(coilBolt);

    // Grey waterproof 2-pin locking electrical plug
    const plug = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.024, 0.022, 0.028)), castAlumMat);
    plug.position.set(cx, 0.162, -0.044);
    coilsGroup.add(plug);

    // Individual sensor pigtail joining main corrugated ignition loom
    const pigtail = makeTube(
      ctx,
      [
        [cx, 0.162, -0.056],
        [cx, 0.155, -0.088],
        [cx + 0.015, 0.146, -0.105],
      ],
      0.005,
      loomCorrugatedMat,
      8,
      6,
    );
    coilsGroup.add(pigtail);
  }
  // Main horizontal ignition coil corrugated loom snaking right toward ECU
  const ignitionMainLoom = makeTube(
    ctx,
    [
      [-0.14, 0.148, -0.105],
      [0.02, 0.148, -0.108],
      [0.18, 0.142, -0.105],
      [0.29, 0.105, -0.145],
    ],
    0.0105,
    loomCorrugatedMat,
    18,
    8,
  );
  coilsGroup.add(ignitionMainLoom);
  registerInteractive(coilsGroup, 'ignition-coils');

  // DUAL-PORT INJECTION (DPI) STAINLESS FUEL RAIL + 8 INJECTORS + BRAIDED SUPPLY LINE
  const fuelRailGroup = new THREE.Group();
  engineBlockGroup.add(fuelRailGroup);

  const railBar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.37, 14)), brushedSteelMat);
  railBar.rotation.z = Math.PI / 2;
  railBar.position.set(0, 0.125, 0.138);
  fuelRailGroup.add(railBar);

  // 4 pairs of dual-port injectors + blue/grey connectors
  for (let inj = 0; inj < 4; inj++) {
    const ix = -0.135 + inj * 0.09;
    const injectorBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.009, 0.007, 0.046, 10)), sharedMats.matteTrim);
    injectorBody.position.set(ix, 0.102, 0.145);
    injectorBody.rotation.x = 0.28;
    fuelRailGroup.add(injectorBody);

    const injPlug = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.018, 0.016, 0.018)), blueCapMat);
    injPlug.position.set(ix, 0.118, 0.162);
    fuelRailGroup.add(injPlug);
  }
  // Braided steel fuel supply hose with green quick-disconnect clip routing back to firewall
  const fuelHose = makeTube(
    ctx,
    [
      [0.18, 0.125, 0.138],
      [0.24, 0.115, 0.08],
      [0.26, 0.08, -0.12],
      [0.18, 0.06, -0.40],
    ],
    0.0085,
    braidedFuelHoseMat,
    20,
    8,
  );
  fuelRailGroup.add(fuelHose);
  const quickClip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.022, 0.022, 0.022)), greenClipMat);
  quickClip.position.set(0.20, 0.124, 0.125);
  fuelRailGroup.add(quickClip);
  registerInteractive(fuelRailGroup, 'fuel-rail');

  // 4-RUNNER COMPOSITE INTAKE MANIFOLD + ELECTRONIC THROTTLE BODY (FRONT SIDE)
  const intakeManifoldGroup = new THREE.Group();
  engineBlockGroup.add(intakeManifoldGroup);

  const intakePlenum = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.36, 16)), moldedPlasticMat);
  intakePlenum.rotation.z = Math.PI / 2;
  intakePlenum.position.set(0.0, 0.078, 0.215);
  intakeManifoldGroup.add(intakePlenum);

  for (let r = 0; r < 4; r++) {
    const rx = -0.135 + r * 0.09;
    const runner = makeTube(
      ctx,
      [
        [rx, 0.095, 0.115],
        [rx, 0.12, 0.175],
        [rx, 0.082, 0.215],
      ],
      0.024,
      moldedPlasticMat,
      10,
      10,
    );
    intakeManifoldGroup.add(runner);
  }

  // Electronic Throttle Body (ETC) with aluminum housing & sensor plug
  const throttleBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.036, 0.036, 0.068, 18)), castAlumMat);
  throttleBody.rotation.z = Math.PI / 2;
  throttleBody.position.set(0.215, 0.078, 0.215);
  intakeManifoldGroup.add(throttleBody);

  // Rear Exhaust Manifold Curved Stamped Dimpled Heat Shield + O2 Lambda Sensor
  const exhaustManifoldGroup = new THREE.Group();
  engineBlockGroup.add(exhaustManifoldGroup);

  const curvedShieldGeo = trackGeo(
    new THREE.CylinderGeometry(0.11, 0.125, 0.36, 16, 1, true, Math.PI * 0.22, Math.PI * 0.56),
  );
  curvedShieldGeo.rotateZ(Math.PI / 2);
  const heatShield = new THREE.Mesh(curvedShieldGeo, heatShieldMat);
  heatShield.position.set(0, 0.042, -0.095);
  heatShield.rotation.x = 0.18;
  exhaustManifoldGroup.add(heatShield);

  const o2Sensor = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.008, 0.01, 0.055, 10)), brushedSteelMat);
  o2Sensor.position.set(0.02, 0.095, -0.185);
  o2Sensor.rotation.x = -0.45;
  exhaustManifoldGroup.add(o2Sensor);
  const o2Wire = makeTube(
    ctx,
    [
      [0.02, 0.118, -0.198],
      [0.06, 0.135, -0.25],
      [0.14, 0.12, -0.32],
    ],
    0.0045,
    loomCorrugatedMat,
    12,
    6,
  );
  exhaustManifoldGroup.add(o2Wire);

  // REMOVABLE BEVELED ACOUSTIC ENGINE COVER (Click to lift & slide aside!)
  const removableCoverGroup = new THREE.Group();
  removableCoverGroup.position.set(0, 0.178, 0.02);
  engineBlockGroup.add(removableCoverGroup);
  const coverShell = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.45, 0.036, 0.34, 0.034, 0.009)),
    sharedMats.engineCover,
  );
  coverShell.castShadow = true;
  removableCoverGroup.add(coverShell);
  const coverTopPlate = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.41, 0.30)),
    sharedMats.engineCover,
  );
  coverTopPlate.rotation.x = -Math.PI / 2;
  coverTopPlate.position.y = 0.019;
  removableCoverGroup.add(coverTopPlate);
  registerInteractive(removableCoverGroup, 'engine-cover');

  // INTERACTIVE YELLOW OIL DIPSTICK (Aligned along exact tube exit tangent — zero wall clipping!)
  const dipstickTube = makeTube(
    ctx,
    [
      [-0.17, -0.08, 0.16],
      [-0.185, 0.04, 0.195],
      [-0.19, 0.13, 0.21],
    ],
    0.007,
    sharedMats.darkSteel,
    12,
    8,
  );
  engineBlockGroup.add(dipstickTube);

  const dipstickHandleGroup = new THREE.Group();
  dipstickHandleGroup.position.set(-0.191, 0.146, 0.213);
  // Tilt strictly to match upper tube tangent (-0.055, +0.985, +0.164) so blade glides straight out!
  dipstickHandleGroup.rotation.set(0.165, 0, 0.055);
  engineBlockGroup.add(dipstickHandleGroup);
  const dipstickRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.017, 0.0055, 10, 20)), yellowCapMat);
  dipstickRing.position.y = 0.018;
  dipstickHandleGroup.add(dipstickRing);
  const dipstickBlade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.005, 0.19, 0.0018)), brushedSteelMat);
  dipstickBlade.position.y = -0.095;
  dipstickHandleGroup.add(dipstickBlade);
  // Amber 0W-20 oil meniscus tip on bottom of blade
  const oilTip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.0055, 0.028, 0.0024)), brassMat);
  oilTip.position.y = -0.175;
  dipstickHandleGroup.add(oilTip);
  registerInteractive(dipstickHandleGroup, 'oil-dipstick');

  // =========================================================================
  // 3. SERPENTINE BELT DRIVE, FINNED ALTERNATOR, WATER PUMP & A/C COMPRESSOR
  // =========================================================================
  const beltSystemGroup = new THREE.Group();
  beltSystemGroup.position.set(-0.275, 0.0, 0.03);
  engineBlockGroup.add(beltSystemGroup);

  const spinningPulleys: THREE.Object3D[] = [];
  const makePulley = (radius: number, y: number, z: number, spokeCount = 5): THREE.Group => {
    const pGroup = new THREE.Group();
    pGroup.position.set(0, y, z);
    const wheel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(radius, radius, 0.024, 22)), sharedMats.darkSteel);
    wheel.rotation.z = Math.PI / 2;
    pGroup.add(wheel);
    const hub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(radius * 0.35, radius * 0.35, 0.028, 12)), brushedSteelMat);
    hub.rotation.z = Math.PI / 2;
    pGroup.add(hub);
    for (let s = 0; s < spokeCount; s++) {
      const a = (s / spokeCount) * Math.PI * 2;
      const mark = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.029, 0.006, radius * 0.55)), castAlumMat);
      mark.position.set(0, Math.cos(a) * radius * 0.52, Math.sin(a) * radius * 0.52);
      mark.rotation.x = -a;
      pGroup.add(mark);
    }
    beltSystemGroup.add(pGroup);
    spinningPulleys.push(pGroup);
    return pGroup;
  };

  // Crankshaft harmonic balancer, Alternator pulley, Water pump pulley, A/C compressor pulley
  // Crankshaft harmonic balancer, Alternator pulley, Water pump pulley, A/C compressor + Spring Tensioner Idler!
  makePulley(0.056, -0.075, -0.01, 6); // Crank
  makePulley(0.034, 0.072, 0.075, 4); // Alternator
  makePulley(0.038, 0.025, -0.055, 5); // Water Pump
  makePulley(0.044, -0.058, 0.115, 5); // A/C Compressor
  makePulley(0.024, 0.012, 0.068, 4); // Automatic Spring Tensioner Idler Pulley

  // Cast-aluminum automatic spring belt tensioner arm & coil pivot housing
  const tensionerArm = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.018, 0.064, 0.022, 0.006, 0.003)),
    castAlumMat,
  );
  tensionerArm.position.set(0.022, -0.014, 0.052);
  tensionerArm.rotation.x = 0.42;
  beltSystemGroup.add(tensionerArm);
  const tensionerBoss = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.018, 0.02, 0.024, 14)).rotateZ(Math.PI / 2),
    castAlumMat,
  );
  tensionerBoss.position.set(0.024, -0.036, 0.038);
  beltSystemGroup.add(tensionerBoss);

  // Finned Aluminum 110A Alternator Body with visible copper stator coils inside vents!
  const altBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.054, 0.054, 0.095, 18)), castAlumMat);
  altBody.rotation.z = Math.PI / 2;
  altBody.position.set(0.068, 0.072, 0.075);
  beltSystemGroup.add(altBody);
  const copperStator = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.042, 18)), copperMat);
  copperStator.rotation.z = Math.PI / 2;
  copperStator.position.set(0.068, 0.072, 0.075);
  beltSystemGroup.add(copperStator);

  // A/C Compressor + Dual Brushed Aluminum A/C Refrigerant Hardlines with H/L Service Caps
  const acBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.05, 0.05, 0.11, 16)), castAlumMat);
  acBody.rotation.z = Math.PI / 2;
  acBody.position.set(0.072, -0.058, 0.115);
  beltSystemGroup.add(acBody);

  const acHighLine = makeTube(
    ctx,
    [
      [-0.22, -0.02, 0.15],
      [-0.36, 0.06, 0.18],
      [-0.41, 0.11, -0.06],
      [-0.34, 0.09, -0.41],
    ],
    0.0075,
    brushedSteelMat,
    20,
    8,
  );
  bayRoutingGroup.add(acHighLine);
  const acLowLine = makeTube(
    ctx,
    [
      [-0.22, -0.04, 0.19],
      [-0.39, 0.04, 0.22],
      [-0.44, 0.09, -0.04],
      [-0.38, 0.07, -0.41],
    ],
    0.0095,
    brushedSteelMat,
    20,
    8,
  );
  bayRoutingGroup.add(acLowLine);
  const acCapH = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.016, 12)), redCableMat);
  acCapH.position.set(-0.41, 0.125, -0.04);
  bayRoutingGroup.add(acCapH);
  const acCapL = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.016, 12)), blueCapMat);
  acCapL.position.set(-0.44, 0.108, -0.02);
  bayRoutingGroup.add(acCapL);

  // True FLAT 6-Rib Rectangular Ribbon EPDM Serpentine Belt wrapping tangentially around all 5 pulleys!
  const beltPts = [
    new THREE.Vector3(0, -0.132, -0.01),
    new THREE.Vector3(0, -0.104, 0.115),
    new THREE.Vector3(0, -0.052, 0.160),
    new THREE.Vector3(0, 0.012, 0.094),
    new THREE.Vector3(0, 0.074, 0.110),
    new THREE.Vector3(0, 0.107, 0.074),
    new THREE.Vector3(0, 0.064, -0.056),
    new THREE.Vector3(0, 0.022, -0.095),
    new THREE.Vector3(0, -0.088, -0.068),
  ];
  const beltMesh = new THREE.Mesh(
    trackGeo(createFlatBeltGeometry(beltPts, 0.021, 0.0045, 96)),
    ribbedBeltMat,
  );
  beltSystemGroup.add(beltMesh);
  registerInteractive(beltSystemGroup, 'serpentine-belt');

  // =========================================================================
  // 4. RADIATOR CORE, SHROUDED 7-BLADE SWEPT COOLING FAN, HOSES & BLOW-MOLDED TANK
  // =========================================================================
  const radiatorGroup = new THREE.Group();
  group.add(radiatorGroup);

  const radCore = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.84, 0.24, 0.04)), radiatorCoreMat);
  radCore.position.set(0, -0.01, 0.41);
  radiatorGroup.add(radCore);

  // Beveled black composite top & bottom radiator end tanks
  const radTopTank = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.86, 0.036, 0.058, 0.012, 0.006)),
    sharedMats.matteTrim,
  );
  radTopTank.position.set(0, 0.12, 0.41);
  radiatorGroup.add(radTopTank);

  // Full molded rectangular radiator fan shroud housing with circular vent duct + swept 7-blade airfoil fan!
  const shroudShape = new THREE.Shape();
  shroudShape.moveTo(-0.34, -0.115);
  shroudShape.lineTo(0.34, -0.115);
  shroudShape.lineTo(0.34, 0.115);
  shroudShape.lineTo(-0.34, 0.115);
  shroudShape.closePath();
  const fanHole = new THREE.Path();
  fanHole.absarc(-0.08, 0, 0.108, 0, Math.PI * 2, true);
  shroudShape.holes.push(fanHole);
  const shroudPanelGeo = trackGeo(
    new THREE.ExtrudeGeometry(shroudShape, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1 }),
  );
  const shroudPanel = new THREE.Mesh(shroudPanelGeo, sharedMats.matteTrim);
  shroudPanel.position.set(0, -0.01, 0.365);
  radiatorGroup.add(shroudPanel);

  const fanShroudRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.111, 0.009, 10, 28)), sharedMats.matteTrim);
  fanShroudRing.position.set(-0.08, -0.01, 0.372);
  radiatorGroup.add(fanShroudRing);

  // Swept airfoil curved fan blade geometry
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, 0.025);
  bladeShape.quadraticCurveTo(0.026, 0.058, 0.018, 0.098);
  bladeShape.lineTo(-0.006, 0.098);
  bladeShape.quadraticCurveTo(0.002, 0.058, -0.012, 0.025);
  bladeShape.closePath();
  const sweptBladeGeo = trackGeo(new THREE.ExtrudeGeometry(bladeShape, { depth: 0.0035, bevelEnabled: false }));

  const coolingFanPivot = new THREE.Group();
  coolingFanPivot.position.set(-0.08, -0.01, 0.378);
  radiatorGroup.add(coolingFanPivot);
  const fanHub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.024, 18)), sharedMats.darkSteel);
  fanHub.rotation.x = Math.PI / 2;
  coolingFanPivot.add(fanHub);
  for (let fb = 0; fb < 7; fb++) {
    const a = (fb / 7) * Math.PI * 2;
    const bladePivot = new THREE.Group();
    bladePivot.rotation.z = a;
    const blade = new THREE.Mesh(sweptBladeGeo, sharedMats.matteTrim);
    blade.rotation.y = 0.38;
    bladePivot.add(blade);
    coolingFanPivot.add(bladePivot);
  }

  // Thick Curved Upper & Lower EPDM Radiator Coolant Hoses (mounted in bayRoutingGroup so zero severed floating tubes on explode!)
  const upperRadHose = makeTube(
    ctx,
    [
      [-0.22, 0.08, 0.14],
      [-0.26, 0.115, 0.28],
      [-0.22, 0.112, 0.39],
    ],
    0.019,
    hoseBlackMat,
    16,
    10,
  );
  bayRoutingGroup.add(upperRadHose);

  const lowerRadHose = makeTube(
    ctx,
    [
      [0.14, -0.06, 0.16],
      [0.24, -0.08, 0.28],
      [0.28, -0.07, 0.39],
    ],
    0.018,
    hoseBlackMat,
    16,
    10,
  );
  bayRoutingGroup.add(lowerRadHose);

  // Stainless hose clamps at radiator ends
  for (const [hx, hy, hz] of [
    [-0.22, 0.112, 0.382],
    [-0.225, 0.085, 0.155],
    [0.275, -0.07, 0.382],
  ] as Array<[number, number, number]>) {
    const clamp = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.021, 0.0035, 8, 18)), brushedSteelMat);
    clamp.position.set(hx, hy, hz);
    bayRoutingGroup.add(clamp);
  }
  registerInteractive(radiatorGroup, 'radiator-assembly');

  // Blow-Molded Pressurized Coolant Expansion Reservoir Tank (rounded vessel + MIN/MAX ribs + animated twist-off cap!)
  const coolantTankGroup = new THREE.Group();
  coolantTankGroup.position.set(-0.41, 0.055, 0.24);
  group.add(coolantTankGroup);

  const tankShell = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.142, 0.125, 0.148, 0.036, 0.014)),
    translucentTankMat,
  );
  coolantTankGroup.add(tankShell);
  const coolantLiquid = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.122, 0.07, 0.126, 0.028, 0.01)),
    coolantFluidMat,
  );
  coolantLiquid.position.y = -0.02;
  coolantTankGroup.add(coolantLiquid);

  // Molded horizontal MIN / MAX level indicator ribs along outer tank wall
  for (const [ry, ribMat] of [
    [0.016, sharedMats.matteTrim],
    [-0.028, sharedMats.matteTrim],
  ] as Array<[number, THREE.Material]>) {
    const levelRib = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.052, 0.004, 0.004)), ribMat);
    levelRib.position.set(0, ry, 0.075);
    coolantTankGroup.add(levelRib);
  }

  const coolantCapPivot = new THREE.Group();
  coolantCapPivot.position.set(0, 0.074, 0);
  coolantTankGroup.add(coolantCapPivot);
  const coolantCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.028, 0.03, 0.022, 18)), moldedPlasticMat);
  coolantCapPivot.add(coolantCap);
  const coolantWarn = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.023, 0.023, 0.003, 16)),
    [yellowCapMat, coolantCapTopMat, yellowCapMat],
  );
  coolantWarn.position.y = 0.012;
  coolantCapPivot.add(coolantWarn);

  // Overflow coolant tube from radiator top tank to expansion reservoir
  const overflowHose = makeTube(
    ctx,
    [
      [-0.32, 0.125, 0.39],
      [-0.38, 0.125, 0.34],
      [-0.41, 0.118, 0.28],
    ],
    0.0055,
    hoseBlackMat,
    12,
    6,
  );
  bayRoutingGroup.add(overflowHose);
  registerInteractive(coolantTankGroup, 'coolant-reservoir');

  // Windshield Washer Fluid Reservoir (blue flip cap + printed washer icon + fluid line)
  const washerGroup = new THREE.Group();
  washerGroup.position.set(-0.46, 0.02, 0.04);
  group.add(washerGroup);
  const washerNeck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.026, 0.11, 14)), translucentTankMat);
  washerGroup.add(washerNeck);
  const washerCap = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.026, 0.026, 0.014, 16)),
    [blueCapMat, washerCapTopMat, blueCapMat],
  );
  washerCap.position.y = 0.06;
  washerGroup.add(washerCap);
  const washerLine = makeTube(
    ctx,
    [
      [-0.46, 0.01, 0.01],
      [-0.51, 0.05, -0.18],
      [-0.44, 0.16, -0.40],
    ],
    0.004,
    hoseBlackMat,
    14,
    6,
  );
  bayRoutingGroup.add(washerLine);
  registerInteractive(washerGroup, 'washer-reservoir');

  // =========================================================================
  // 5. HINGED BEVELED COLD AIR FILTER BOX + PLEATED ELEMENT + ACCORDION INTAKE BOOT
  // =========================================================================
  const airboxGroup = new THREE.Group();
  airboxGroup.position.set(0.36, 0.02, 0.22);
  group.add(airboxGroup);

  // Lower beveled airbox tub
  const airboxBase = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.22, 0.11, 0.23, 0.022, 0.007)),
    sharedMats.matteTrim,
  );
  airboxBase.position.y = -0.02;
  airboxGroup.add(airboxBase);

  // Pleated yellow cellulose paper air filter element visible when lid opens!
  const filterFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.195, 0.036, 0.205)), sharedMats.matteTrim);
  filterFrame.position.y = 0.032;
  airboxGroup.add(filterFrame);
  for (let p = 0; p < 11; p++) {
    const pleat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.175, 0.032, 0.010)), filterPaperMat);
    pleat.position.set(0, 0.035, -0.085 + p * 0.017);
    pleat.rotation.x = 0.24;
    airboxGroup.add(pleat);
  }

  // Hinged beveled top lid of airbox (swings smoothly open when clicked!)
  const airboxLidPivot = new THREE.Group();
  airboxLidPivot.position.set(0.11, 0.048, 0);
  airboxGroup.add(airboxLidPivot);
  const airboxLid = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.225, 0.034, 0.235, 0.022, 0.007)),
    sharedMats.matteTrim,
  );
  airboxLid.position.set(-0.11, 0.015, 0);
  airboxLidPivot.add(airboxLid);
  // 2 stainless quick-release airbox spring clips
  for (const cz of [-0.07, 0.07]) {
    const clip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.012, 0.032, 0.018)), brushedSteelMat);
    clip.position.set(-0.224, 0.0, cz);
    airboxLidPivot.add(clip);
  }

  // Front beveled cold-air snorkel duct into core support
  const snorkel = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.12, 0.046, 0.16, 0.014, 0.005)),
    sharedMats.matteTrim,
  );
  snorkel.position.set(0.02, 0.06, 0.17);
  airboxGroup.add(snorkel);

  // Ribbed accordion rubber intake duct from airbox to throttle body + stainless worm clamps
  const intakeBoot = makeTube(
    ctx,
    [
      [0.25, 0.088, 0.23],
      [0.20, 0.095, 0.24],
      [0.16, 0.082, 0.235],
    ],
    0.032,
    hoseBlackMat,
    12,
    12,
  );
  bayRoutingGroup.add(intakeBoot);
  for (const rx of [0.24, 0.215, 0.19, 0.168]) {
    const ribRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.034, 0.004, 8, 16)),
      rx === 0.24 || rx === 0.168 ? brushedSteelMat : hoseBlackMat,
    );
    ribRing.rotation.y = Math.PI / 2;
    ribRing.position.set(rx, 0.088, 0.236);
    bayRoutingGroup.add(ribRing);
  }
  registerInteractive(airboxGroup, 'air-filter-box');

  // =========================================================================
  // 6. BEVELED 12V HYUNDAI AGM BATTERY (6 CELL CAPS), HINGED RED BOOT & POWER CABLES
  // =========================================================================
  const batteryGroup = new THREE.Group();
  batteryGroup.position.set(0.37, 0.01, -0.06);
  group.add(batteryGroup);

  const batBody = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.22, 0.165, 0.175, 0.018, 0.007)),
    sharedMats.matteTrim,
  );
  batteryGroup.add(batBody);
  const batTopLabel = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.175, 0.115)), batteryLabelMat);
  batTopLabel.rotation.x = -Math.PI / 2;
  batTopLabel.position.set(0, 0.084, 0);
  batteryGroup.add(batTopLabel);

  // 6 Molded AGM Battery Vent Cell Caps recessed along upper lip
  const cellCapGeo = trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.006, 10));
  for (let cc = 0; cc < 6; cc++) {
    const cap = new THREE.Mesh(cellCapGeo, sharedMats.glossBlack);
    cap.position.set(-0.075 + cc * 0.03, 0.085, -0.066);
    batteryGroup.add(cap);
  }

  // Battery hold-down bracket & J-bolts
  const holdBar = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.23, 0.01, 0.022, 0.004, 0.002)),
    sharedMats.darkSteel,
  );
  holdBar.position.set(0, 0.087, 0);
  batteryGroup.add(holdBar);

  // Negative brass post + braided chassis ground strap bolted to fender apron
  const negPost = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.012, 0.014, 0.026, 12)), brassMat);
  negPost.position.set(-0.075, 0.095, -0.055);
  batteryGroup.add(negPost);
  const groundStrap = makeTube(
    ctx,
    [
      [0.295, 0.105, -0.115],
      [0.32, 0.095, -0.19],
      [0.46, 0.08, -0.22],
    ],
    0.0075,
    sharedMats.darkSteel,
    12,
    6,
  );
  bayRoutingGroup.add(groundStrap);

  // Positive brass terminal clamp + fusible link + HINGED BEVELED RED PROTECTIVE BOOT!
  const posPost = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.013, 0.015, 0.028, 12)), copperMat);
  posPost.position.set(0.072, 0.095, 0.052);
  batteryGroup.add(posPost);

  const posClampBlock = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.044, 0.022, 0.048, 0.008, 0.003)),
    brassMat,
  );
  posClampBlock.position.set(0.072, 0.098, 0.048);
  batteryGroup.add(posClampBlock);

  const redBootPivot = new THREE.Group();
  redBootPivot.position.set(0.072, 0.112, 0.072);
  batteryGroup.add(redBootPivot);
  const redBootCap = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.054, 0.028, 0.062, 0.01, 0.005)),
    redCableMat,
  );
  redBootCap.position.set(0, 0.004, -0.026);
  redBootPivot.add(redBootCap);

  // Thick Red Starter & Alternator Positive Power Cables snaking out from battery positive post
  const redStarterCable = makeTube(
    ctx,
    [
      [0.44, 0.105, -0.01],
      [0.45, 0.095, -0.12],
      [0.36, 0.06, -0.22],
      [0.16, 0.01, -0.15],
    ],
    0.0085,
    redCableMat,
    18,
    8,
  );
  bayRoutingGroup.add(redStarterCable);

  const redFuseFeed = makeTube(
    ctx,
    [
      [0.44, 0.108, 0.00],
      [0.49, 0.105, -0.06],
      [0.50, 0.095, -0.16],
    ],
    0.0075,
    redCableMat,
    12,
    8,
  );
  bayRoutingGroup.add(redFuseFeed);
  registerInteractive(batteryGroup, 'battery-12v');

  // =========================================================================
  // 7. HINGED BEVELED ENGINE BAY FUSE & RELAY BOX (COLOR-CODED FUSES + RELAYS INSIDE!)
  // =========================================================================
  const fuseBoxGroup = new THREE.Group();
  fuseBoxGroup.position.set(0.49, 0.01, -0.27);
  group.add(fuseBoxGroup);

  const fuseBase = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.155, 0.12, 0.185, 0.016, 0.006)),
    sharedMats.matteTrim,
  );
  fuseBoxGroup.add(fuseBase);

  // Internal PCB fuse carrier + 12 color-coded mini blade fuses + 5 relays!
  const fuseCarrier = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.138, 0.012, 0.168)), sharedMats.darkSteel);
  fuseCarrier.position.y = 0.056;
  fuseBoxGroup.add(fuseCarrier);

  const fuseColors = [0xdc2626, 0x2563eb, 0xeab308, 0x16a34a, 0xf97316, 0x2563eb];
  const fuseMats = fuseColors.map((hex) =>
    trackMat(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.35, metalness: 0.1 })),
  );
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 6; col++) {
      const fuse = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.014, 0.014, 0.018)),
        fuseMats[(row * 3 + col) % fuseMats.length],
      );
      fuse.position.set(-0.048 + row * 0.026, 0.068, -0.062 + col * 0.025);
      fuseBoxGroup.add(fuse);
    }
  }
  for (let r = 0; r < 5; r++) {
    const relay = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.026, 0.026, 0.024)), sharedMats.glossBlack);
    relay.position.set(0.032, 0.072, -0.062 + r * 0.031);
    fuseBoxGroup.add(relay);
  }

  // Hinged Beveled Fuse Box Lid with schematic diagram printed on its underside!
  const fuseLidPivot = new THREE.Group();
  fuseLidPivot.position.set(0.076, 0.086, 0);
  fuseBoxGroup.add(fuseLidPivot);
  const fuseLid = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.16, 0.018, 0.19, 0.016, 0.005)),
    sharedMats.matteTrim,
  );
  fuseLid.position.set(-0.078, 0, 0);
  fuseLidPivot.add(fuseLid);
  const fuseDiagramPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.135, 0.16)), fuseDiagramMat);
  fuseDiagramPlane.rotation.x = Math.PI / 2;
  fuseDiagramPlane.position.set(-0.078, -0.01, 0);
  fuseLidPivot.add(fuseDiagramPlane);
  registerInteractive(fuseBoxGroup, 'fuse-relay-box');

  // =========================================================================
  // 8. BOSCH SMARTSTREAM ECU + MULTI-PIN CORRUGATED WIRING HARNESSES
  // =========================================================================
  const ecuGroup = new THREE.Group();
  ecuGroup.position.set(0.32, 0.02, -0.26);
  group.add(ecuGroup);

  const ecuBody = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.042, 0.145, 0.14, 0.012, 0.005)),
    castAlumMat,
  );
  ecuGroup.add(ecuBody);
  const ecuLabelPlate = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.115, 0.115)), ecuLabelMat);
  ecuLabelPlate.rotation.y = Math.PI / 2;
  ecuLabelPlate.position.x = 0.022;
  ecuGroup.add(ecuLabelPlate);
  // Cooling fins on ECU edges
  for (let f = -2; f <= 2; f++) {
    const fin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.046, 0.006, 0.125)), brushedSteelMat);
    fin.position.set(0, f * 0.026, 0);
    ecuGroup.add(fin);
  }
  // Dual 64-pin waterproof ECU harness plugs with grey locking levers
  for (const pz of [-0.036, 0.036]) {
    const connector = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.036, 0.048, 0.056, 0.008, 0.003)),
      sharedMats.matteTrim,
    );
    connector.position.set(0.005, 0.09, pz);
    ecuGroup.add(connector);
    const lockLever = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.042, 0.012, 0.048)), castAlumMat);
    lockLever.position.set(0.005, 0.116, pz);
    ecuGroup.add(lockLever);
  }

  // Primary ECU corrugated split-loom wiring harness trunks with yellow/blue electrical tape wraps!
  const harnessPaths: Array<Array<[number, number, number]>> = [
    // ECU -> Fuse Box trunk
    [
      [0.32, 0.11, -0.29],
      [0.40, 0.10, -0.32],
      [0.46, 0.08, -0.30],
    ],
    // ECU -> Firewall grommet main CAN-Bus loom
    [
      [0.32, 0.11, -0.22],
      [0.24, 0.11, -0.35],
      [0.10, 0.095, -0.41],
      [-0.22, 0.095, -0.41],
    ],
    // ECU -> Throttle body / MAF sensor harness
    [
      [0.32, 0.10, -0.20],
      [0.26, 0.095, -0.04],
      [0.22, 0.105, 0.12],
      [0.18, 0.10, 0.21],
    ],
    // Front headlamp & radiator fan harness along core support
    [
      [0.48, 0.07, -0.18],
      [0.52, 0.09, 0.14],
      [0.46, 0.11, 0.41],
      [0.0, 0.115, 0.425],
      [-0.44, 0.11, 0.41],
    ],
  ];
  for (const path of harnessPaths) {
    const loom = makeTube(ctx, path, 0.011, loomCorrugatedMat, 22, 8);
    bayRoutingGroup.add(loom);
    // Authentic yellow/blue factory harness tape bands at midpoints
    const mid = path[Math.floor(path.length / 2)];
    const tapeBand = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.0125, 0.003, 6, 12)),
      path.length % 2 === 0 ? yellowCapMat : blueCapMat,
    );
    tapeBand.position.set(mid[0], mid[1], mid[2]);
    bayRoutingGroup.add(tapeBand);
  }
  registerInteractive(ecuGroup, 'ecu-module');

  // =========================================================================
  // 9. VACUUM BRAKE BOOSTER, MASTER CYLINDER, DOT 4 RESERVOIR & 6-LINE ABS MODULE
  // =========================================================================
  const brakeGroup = new THREE.Group();
  group.add(brakeGroup);

  // Round Vacuum Brake Booster bolted to driver-side firewall (+X is driver side in our LHD cabin!)
  const booster = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.105, 0.105, 0.072, 24)), sharedMats.glossBlack);
  booster.rotation.x = Math.PI / 2;
  booster.position.set(0.14, 0.06, -0.385);
  brakeGroup.add(booster);

  // Dual-circuit Aluminum Master Cylinder
  const masterCyl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.024, 0.026, 0.135, 16)), castAlumMat);
  masterCyl.rotation.x = Math.PI / 2;
  masterCyl.position.set(0.14, 0.06, -0.285);
  brakeGroup.add(masterCyl);

  // Translucent Blow-Molded DOT 4 Brake Fluid Reservoir + Yellow Cap
  const brakeRes = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.068, 0.065, 0.088, 0.016, 0.008)),
    translucentTankMat,
  );
  brakeRes.position.set(0.14, 0.112, -0.295);
  brakeGroup.add(brakeRes);
  const brakeCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.021, 0.021, 0.015, 16)), yellowCapMat);
  brakeCap.position.set(0.14, 0.15, -0.295);
  brakeGroup.add(brakeCap);

  // Vacuum check-valve hose from brake booster to intake manifold (retracted cleanly during explode!)
  const vacHose = makeTube(
    ctx,
    [
      [0.09, 0.10, -0.35],
      [0.04, 0.135, -0.20],
      [0.05, 0.115, 0.06],
      [0.04, 0.095, 0.21],
    ],
    0.008,
    hoseBlackMat,
    18,
    8,
  );
  bayRoutingGroup.add(vacHose);

  // Beveled ABS Hydraulic Modulator Block + 6 gleaming bent stainless-steel hard brake lines!
  const absBlock = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.095, 0.085, 0.082, 0.012, 0.005)),
    castAlumMat,
  );
  absBlock.position.set(-0.28, 0.03, -0.34);
  brakeGroup.add(absBlock);
  const absMotor = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.034, 0.034, 0.065, 16)), sharedMats.matteTrim);
  absMotor.rotation.x = Math.PI / 2;
  absMotor.position.set(-0.28, 0.03, -0.28);
  brakeGroup.add(absMotor);

  for (let lineIdx = 0; lineIdx < 6; lineIdx++) {
    const ox = -0.31 + lineIdx * 0.012;
    const hardline = makeTube(
      ctx,
      [
        [ox, 0.072, -0.34],
        [ox, 0.125 + (lineIdx % 2) * 0.012, -0.36],
        [ox + 0.08 + lineIdx * 0.065, 0.115, -0.40],
        [lineIdx < 2 ? 0.12 + lineIdx * 0.02 : -0.44 + lineIdx * 0.16, 0.05, -0.32],
      ],
      0.0032,
      brushedSteelMat,
      16,
      6,
    );
    brakeGroup.add(hardline);
  }
  registerInteractive(brakeGroup, 'brake-booster');

  // =========================================================================
  // 10. STARK HOLOGRAPHIC ASSEMBLY GUIDE TETHER LINES (ZERO-GC BUFFER)
  // =========================================================================
  const tetherPositions = new Float32Array(12 * 2 * 3); // 12 guide lines
  const tetherGeo = trackGeo(new THREE.BufferGeometry());
  tetherGeo.setAttribute('position', new THREE.BufferAttribute(tetherPositions, 3));
  const tetherMat = trackMat(
    new THREE.LineBasicMaterial({
      color: 0x60a5fa,
      transparent: true,
      opacity: 0.48,
    }),
  );
  const engineTethers = new THREE.LineSegments(tetherGeo, tetherMat);
  engineTethers.visible = false;
  engineTethers.frustumCulled = false;
  engineBlockGroup.add(engineTethers);

  // =========================================================================
  // 11. ANIMATION STATE FOR EVERY ENGINE BAY & STARK TEARDOWN INTERACTION
  // =========================================================================
  let coverLift = 0;
  let dipstickPull = 0;
  let fuseLidAngle = 0;
  let airboxLidAngle = 0;
  let redBootAngle = 0;
  let coolantCapLift = 0;
  let propRodAngle = 0;
  let currentRpm = 0;
  let crankAngle = 0;
  let engineExplodeVal = 0;
  let starkExplodeVal = 0;

  const setTether = (idx: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) => {
    const o = idx * 6;
    tetherPositions[o] = x0;
    tetherPositions[o + 1] = y0;
    tetherPositions[o + 2] = z0;
    tetherPositions[o + 3] = x1;
    tetherPositions[o + 4] = y1;
    tetherPositions[o + 5] = z1;
  };

  const update = (
    state: VehicleInteractiveState,
    dt: number,
    elapsed: number,
    allowIdleHover: boolean,
  ): boolean => {
    let moving = false;

    const targetCover = state.engineCoverRemoved ? 1 : 0;
    const targetDipstick = state.oilDipstickPulled ? 1 : 0;
    const targetFuse = state.fuseBoxOpen ? 1.85 : 0;
    const targetAirbox = state.airboxOpen ? 1.05 : 0;
    const targetBoot = state.batteryCoverOpen ? 1.65 : 0;
    const targetCoolant = state.coolantCapOpen ? 1 : 0;
    const targetProp = state.hoodOpen || state.starkExplode > 0.1 ? 1.08 : 0;
    const targetRpm = state.engineRunning ? Math.max(780, state.engineRpmTarget) : 0;
    const targetEngineExplode = THREE.MathUtils.clamp(
      Math.max(state.engineExplode, state.starkExplode * 0.85),
      0,
      1,
    );
    const targetStarkExplode = THREE.MathUtils.clamp(state.starkExplode, 0, 1);

    const prevEngineExplode = engineExplodeVal;
    const prevStarkExplode = starkExplodeVal;

    coverLift = dampValue(coverLift, targetCover, 14.0, dt);
    dipstickPull = dampValue(dipstickPull, targetDipstick, 12.0, dt);
    fuseLidAngle = dampValue(fuseLidAngle, targetFuse, 12.0, dt);
    airboxLidAngle = dampValue(airboxLidAngle, targetAirbox, 12.0, dt);
    redBootAngle = dampValue(redBootAngle, targetBoot, 12.0, dt);
    coolantCapLift = dampValue(coolantCapLift, targetCoolant, 12.0, dt);
    propRodAngle = dampValue(propRodAngle, targetProp, 9.0, dt);
    currentRpm = dampValue(currentRpm, targetRpm, 5.5, dt);
    engineExplodeVal = dampValue(engineExplodeVal, targetEngineExplode, 9.0, dt);
    starkExplodeVal = dampValue(starkExplodeVal, targetStarkExplode, 8.0, dt);

    if (
      Math.abs(coverLift - targetCover) > 0.002 ||
      Math.abs(dipstickPull - targetDipstick) > 0.002 ||
      Math.abs(fuseLidAngle - targetFuse) > 0.002 ||
      Math.abs(airboxLidAngle - targetAirbox) > 0.002 ||
      Math.abs(redBootAngle - targetBoot) > 0.002 ||
      Math.abs(coolantCapLift - targetCoolant) > 0.002 ||
      Math.abs(propRodAngle - targetProp) > 0.002 ||
      Math.abs(engineExplodeVal - targetEngineExplode) > 0.002 ||
      Math.abs(starkExplodeVal - targetStarkExplode) > 0.002 ||
      Math.abs(currentRpm - targetRpm) > 5
    ) {
      moving = true;
    }

    // Keep gentle Stark zero-G floating motion alive ONLY in Ultra desktop mode so mobile drops to 0% idle GPU!
    if (allowIdleHover && (engineExplodeVal > 0.02 || starkExplodeVal > 0.02)) {
      moving = true;
    }

    // Advance internal crank angle & live serpentine belt UV scroll when engine is running
    if (currentRpm > 40) {
      moving = true;
      const radPerSec = (currentRpm / 60) * 0.35;
      crankAngle += radPerSec * dt;
      for (const p of spinningPulleys) {
        p.rotation.x += radPerSec * dt;
      }
      // Live multi-rib serpentine belt UV travel synchronized to crank angular velocity
      const beltScroll = (crankAngle * 0.48) % 1;
      iTex.ribbedBeltAlbedo.offset.x = beltScroll;
      iTex.ribbedBeltBump.offset.x = beltScroll;

      coolingFanPivot.rotation.z -= (8.0 + (currentRpm / 6000) * 14.0) * dt;

      // Subtle 1-3-4-2 firing order indicator pulse on exposed ignition coils
      const firingOrder = [0, 2, 3, 1];
      const activeStep = Math.floor(elapsed * (6 + currentRpm / 500)) % 4;
      const activeCoil = firingOrder[activeStep];
      coilGlowMeshes.forEach((m, idx) => {
        const mat = m.material as THREE.MeshStandardMaterial;
        mat.emissiveIntensity = idx === activeCoil ? 0.85 : 0.08;
      });
    } else {
      for (const m of coilGlowMeshes) {
        (m.material as THREE.MeshStandardMaterial).emissiveIntensity = 0;
      }
    }

    // Smoothly ramp dedicated warm-white under-hood inspection light when bay is opened/exploded!
    const targetInspectIntensity =
      state.hoodOpen || engineExplodeVal > 0.05 || starkExplodeVal > 0.12 || state.bodyXray > 0.25 || state.sectionCut > 0.15
        ? 2.25
        : 0;
    bayInspectLight.intensity = dampValue(bayInspectLight.intensity, targetInspectIntensity, 7.0, dt);

    // Hide inter-subsystem bridging hoses/cables cleanly during Explode/Teardown so ZERO severed spaghetti floats!
    bayRoutingGroup.visible = starkExplodeVal < 0.08 && engineExplodeVal < 0.12;

    if (proceduralCoreVisible) {
      // Lift entire 1.6L engine core smoothly up out of engine bay during Stark teardown!
      const vibAmp = currentRpm > 40 ? 0.0014 + (currentRpm / 6300) * 0.0016 : 0;
      const engineCoreLiftY = engineExplodeVal * 0.62;
      engineBlockGroup.position.set(
        -0.06 + Math.sin(elapsed * 48) * vibAmp,
        engineCoreLiftY + Math.cos(elapsed * 96) * (vibAmp * 0.6),
        0.02 + engineExplodeVal * 0.10,
      );

      // Update all 7 internal Smartstream engine layers (cams, head, pistons, block, crank, oil pan)
      internals.update(engineExplodeVal, crankAngle, elapsed, allowIdleHover);

      // Float peripheral engine attachments radially outward during Engine Teardown!
      const eBob = allowIdleHover ? engineExplodeVal * 0.012 : 0;
      coilsGroup.position.set(
        0,
        engineExplodeVal * 0.72 + Math.sin(elapsed * 2.1) * eBob,
        engineExplodeVal * -0.04,
      );
      fuelRailGroup.position.set(
        engineExplodeVal * 0.06,
        engineExplodeVal * 0.34 + Math.sin(elapsed * 1.8 + 0.7) * eBob,
        engineExplodeVal * 0.24,
      );
      intakeManifoldGroup.position.set(
        0,
        engineExplodeVal * 0.16 + Math.sin(elapsed * 1.7 + 1.4) * eBob,
        engineExplodeVal * 0.34,
      );
      exhaustManifoldGroup.position.set(
        0,
        engineExplodeVal * 0.14 + Math.sin(elapsed * 1.9 + 2.2) * eBob,
        engineExplodeVal * -0.32,
      );
      beltSystemGroup.position.set(
        -0.275 - engineExplodeVal * 0.30,
        engineExplodeVal * 0.04 + Math.sin(elapsed * 2.0 + 3.0) * eBob,
        0.03,
      );

      // Acoustic Engine Cover: either floats at top of Stark teardown stack OR lifts/hides when manually removed
      if (engineExplodeVal > 0.08) {
        removableCoverGroup.visible = true;
        removableCoverGroup.position.set(
          0,
          0.178 + engineExplodeVal * 0.88 + Math.sin(elapsed * 1.6 + 0.2) * eBob,
          0.02 + engineExplodeVal * -0.10,
        );
        removableCoverGroup.rotation.x = engineExplodeVal * 0.08;
      } else {
        removableCoverGroup.position.set(0, 0.178 + coverLift * 0.24, 0.02 + coverLift * 0.06);
        removableCoverGroup.rotation.x = coverLift * 0.22;
        removableCoverGroup.visible = coverLift < 0.42;
      }

      // Update Stark precision tether guide lines only when positions actually changed
      const showEngineTethers = engineExplodeVal > 0.04;
      const tethersDirty =
        showEngineTethers !== engineTethers.visible ||
        allowIdleHover ||
        Math.abs(engineExplodeVal - prevEngineExplode) > 0.0005 ||
        Math.abs(starkExplodeVal - prevStarkExplode) > 0.0005;
      engineTethers.visible = showEngineTethers;
      if (showEngineTethers && tethersDirty) {
        const cy = internals.layers.blockCore.position.y;
        setTether(0, 0, cy + 0.06, 0, 0, removableCoverGroup.position.y, removableCoverGroup.position.z);
        setTether(1, 0, cy + 0.06, 0, 0, coilsGroup.position.y + 0.15, coilsGroup.position.z);
        setTether(2, 0, cy + 0.06, 0, 0, internals.layers.valveCover.position.y + 0.11, internals.layers.valveCover.position.z);
        setTether(3, 0, cy + 0.06, 0, internals.layers.camshafts.position.x, internals.layers.camshafts.position.y + 0.09, internals.layers.camshafts.position.z);
        setTether(4, 0, cy + 0.06, 0, 0, internals.layers.cylinderHead.position.y + 0.05, 0);
        setTether(5, 0, cy + 0.06, 0, 0, internals.layers.pistonsRods.position.y, internals.layers.pistonsRods.position.z);
        setTether(6, 0, cy - 0.08, 0, 0, internals.layers.crankshaft.position.y - 0.10, internals.layers.crankshaft.position.z);
        setTether(7, 0, cy - 0.08, 0, 0, internals.layers.oilSump.position.y - 0.15, 0);
        setTether(8, 0, cy + 0.06, 0.11, 0, intakeManifoldGroup.position.y + 0.08, intakeManifoldGroup.position.z + 0.20);
        setTether(9, 0, cy + 0.04, -0.11, 0, exhaustManifoldGroup.position.y + 0.04, exhaustManifoldGroup.position.z - 0.16);
        setTether(10, -0.22, cy, 0.02, beltSystemGroup.position.x, beltSystemGroup.position.y, beltSystemGroup.position.z);
        setTether(11, 0, cy + 0.08, 0.12, fuelRailGroup.position.x, fuelRailGroup.position.y + 0.12, fuelRailGroup.position.z + 0.14);
        tetherGeo.attributes.position.needsUpdate = true;
      }
    }

    // Float surrounding engine-bay subsystems outward radially during Full Car Stark Explode!
    const sBob = allowIdleHover ? starkExplodeVal * 0.015 : 0;
    batteryGroup.position.set(
      0.37 + starkExplodeVal * 0.42,
      0.01 + starkExplodeVal * 0.28 + Math.sin(elapsed * 1.7 + 0.4) * sBob,
      -0.06 + starkExplodeVal * 0.08,
    );
    fuseBoxGroup.position.set(
      0.49 + starkExplodeVal * 0.48,
      0.01 + starkExplodeVal * 0.36 + Math.sin(elapsed * 1.9 + 1.2) * sBob,
      -0.27 - starkExplodeVal * 0.12,
    );
    airboxGroup.position.set(
      0.36 + starkExplodeVal * 0.40,
      0.02 + starkExplodeVal * 0.18 + Math.sin(elapsed * 1.8 + 2.1) * sBob,
      0.22 + starkExplodeVal * 0.36,
    );
    coolantTankGroup.position.set(
      -0.42 - starkExplodeVal * 0.44,
      0.02 + starkExplodeVal * 0.28 + Math.sin(elapsed * 2.0 + 2.8) * sBob,
      0.24 + starkExplodeVal * 0.24,
    );
    washerGroup.position.set(
      -0.46 - starkExplodeVal * 0.52,
      0.02 + starkExplodeVal * 0.22 + Math.sin(elapsed * 1.6 + 3.5) * sBob,
      0.04 + starkExplodeVal * 0.06,
    );
    ecuGroup.position.set(
      0.32 + starkExplodeVal * 0.32,
      0.02 + starkExplodeVal * 0.46 + Math.sin(elapsed * 2.1 + 4.0) * sBob,
      -0.26 - starkExplodeVal * 0.16,
    );
    radiatorGroup.position.set(
      0,
      starkExplodeVal * -0.04,
      starkExplodeVal * 0.42,
    );

    // Pull oil dipstick strictly along the exact exit tangent vector of the dipstick tube (zero wall clipping!)
    const pullDist = dipstickPull * 0.168;
    dipstickHandleGroup.position.set(
      -0.191 - pullDist * 0.055,
      0.146 + pullDist * 0.985,
      0.213 + pullDist * 0.164,
    );

    // Hinged lids & caps
    fuseLidPivot.rotation.z = -fuseLidAngle;
    airboxLidPivot.rotation.z = -airboxLidAngle;
    redBootPivot.rotation.x = redBootAngle;
    coolantCapPivot.position.y = 0.074 + coolantCapLift * 0.065;
    coolantCapPivot.rotation.y = coolantCapLift * Math.PI * 1.5;

    // Hood prop rod unfolds upward cleanly to meet opened hood edge (tucked away during Stark explode)
    propRodPivot.rotation.z = starkExplodeVal > 0.2 ? 0 : propRodAngle;

    return moving;
  };

  return { group, cadEngineMount, setProceduralCoreVisible, update };
}

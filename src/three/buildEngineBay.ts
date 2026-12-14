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
 * Helper to create a curved 3D hose, cable, wiring loom, or intake runner along 3D control points.
 */
function makeTube(
  ctx: EngineBayBuildContext,
  pts: Array<[number, number, number]>,
  radius: number,
  mat: THREE.Material,
  tubularSegments = 20,
  radialSegments = 10,
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const geo = ctx.trackGeo(new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false));
  return new THREE.Mesh(geo, mat);
}

/**
 * Builds Hyundai's signature sculpted acoustic engine cover shell matching the real 2020 Accent SE
 * photo: softly rounded trapezoidal silhouette with a real recessed circular cutout on the left
 * side exposing the oil filler cap, and a raised contoured U-island on the right half.
 */
function createSculptedEngineCoverGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  // Coordinates in (x, y) where +x is right (driver side), +y maps to -z after rotateX(-PI/2)
  // So +y = rear (toward firewall), -y = front (toward intake manifold)
  shape.moveTo(-0.185, -0.115);
  shape.quadraticCurveTo(-0.225, -0.105, -0.225, -0.045);
  shape.lineTo(-0.215, 0.082);
  shape.quadraticCurveTo(-0.205, 0.132, -0.145, 0.136);
  shape.lineTo(0.155, 0.134);
  shape.quadraticCurveTo(0.215, 0.128, 0.218, 0.068);
  shape.lineTo(0.205, -0.065);
  shape.quadraticCurveTo(0.195, -0.124, 0.128, -0.130);
  shape.lineTo(-0.125, -0.126);
  shape.quadraticCurveTo(-0.165, -0.124, -0.185, -0.115);
  shape.closePath();

  // Real circular oil-filler cutout hole on the left side (matches exact photo position!)
  const oilHole = new THREE.Path();
  oilHole.absarc(-0.112, -0.008, 0.044, 0, Math.PI * 2, true);
  shape.holes.push(oilHole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 4,
    curveSegments: 20,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the photo-accurate, densely packed, fully interactable 2020 Hyundai Accent SE
 * 1.6L Smartstream G1.6 engine bay (world origin `(0, 0.48, 1.44)`).
 *
 * Coordinate orientation facing into the open hood from the front of the car:
 *   +Z = front slam panel / radiator support
 *   -Z = rear firewall / windshield cowl grille
 *   -X = LEFT of photo (passenger side: washer cap, hydraulic mount, alternator, engine)
 *   +X = RIGHT of photo (driver side: radiator cap, accordion intake, airbox, battery, fuse box, brake fluid)
 */
export function buildHyperEngineBay(ctx: EngineBayBuildContext): EngineBayHandle {
  const group = new THREE.Group();
  group.name = 'SmartstreamG16EngineBay';
  group.position.set(0, 0.48, 1.44);

  const { trackGeo, trackMat, registerInteractive, sharedMats, textures } = ctx;
  const iTex = textures.internals;

  // =========================================================================
  // SPECIALIZED AUTOMOTIVE UNDER-HOOD PBR MATERIALS
  // =========================================================================
  const castAlumMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc8d0da,
      map: iTex.castAlumAlbedo,
      roughnessMap: iTex.castAlumRoughness,
      bumpMap: textures.castAlumBump,
      bumpScale: 0.009,
      metalness: 0.82,
      roughness: 0.44,
      envMapIntensity: 1.35,
    }),
  );
  const darkCastAlumMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7e8792,
      map: iTex.castAlumAlbedo,
      roughnessMap: iTex.castAlumRoughness,
      bumpMap: textures.castAlumBump,
      bumpScale: 0.01,
      metalness: 0.78,
      roughness: 0.52,
      envMapIntensity: 1.15,
    }),
  );
  const brushedSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: iTex.honedSteelAlbedo,
      bumpMap: textures.brushedMetalBump,
      bumpScale: 0.005,
      metalness: 0.94,
      roughness: 0.22,
      envMapIntensity: 1.55,
    }),
  );
  const fenderApronPaintMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x56626d,
      bumpMap: textures.castAlumBump,
      bumpScale: 0.002,
      metalness: 0.55,
      roughness: 0.36,
      envMapIntensity: 1.25,
    }),
  );
  const intakeNylonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x202328,
      bumpMap: iTex.moldedPlasticBump,
      bumpScale: 0.005,
      roughness: 0.46,
      metalness: 0.12,
      envMapIntensity: 1.15,
    }),
  );
  const acousticCoverMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2a2e34,
      bumpMap: iTex.moldedPlasticBump,
      bumpScale: 0.008,
      roughness: 0.72,
      metalness: 0.06,
      envMapIntensity: 0.95,
    }),
  );
  const acousticCoverTopMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.engineCover,
      bumpMap: iTex.moldedPlasticBump,
      bumpScale: 0.007,
      roughness: 0.68,
      metalness: 0.07,
      envMapIntensity: 0.95,
    }),
  );
  const hoseBlackMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: iTex.epdmRubberAlbedo,
      bumpMap: iTex.epdmRubberBump,
      bumpScale: 0.008,
      roughness: 0.78,
      metalness: 0.05,
    }),
  );
  const accordionRubberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x24282e,
      bumpMap: iTex.epdmRubberBump,
      bumpScale: 0.01,
      roughness: 0.68,
      metalness: 0.06,
    }),
  );
  const loomCorrugatedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: iTex.corrugatedLoomAlbedo,
      bumpMap: iTex.corrugatedLoomBump,
      bumpScale: 0.016,
      roughness: 0.82,
      metalness: 0.08,
    }),
  );
  const moldedPlasticMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262a31,
      map: iTex.moldedPlasticAlbedo,
      bumpMap: iTex.moldedPlasticBump,
      bumpScale: 0.006,
      roughness: 0.72,
      metalness: 0.08,
    }),
  );
  const cowlPlasticMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d2025,
      bumpMap: iTex.moldedPlasticBump,
      bumpScale: 0.007,
      roughness: 0.76,
      metalness: 0.06,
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
      color: 0x1b75d0,
      bumpMap: iTex.moldedPlasticBump,
      bumpScale: 0.004,
      roughness: 0.34,
      metalness: 0.06,
    }),
  );
  const yellowCapMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xeab308,
      bumpMap: iTex.moldedPlasticBump,
      bumpScale: 0.004,
      roughness: 0.36,
      metalness: 0.06,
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
      roughness: 0.38,
      metalness: 0.14,
    }),
  );
  const washerCapTopMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: iTex.washerCapAlbedo,
      roughness: 0.36,
      metalness: 0.06,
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
  const slamDecalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.slamPanelDecals,
      roughness: 0.42,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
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
      color: 0xdde4ea,
      bumpMap: iTex.moldedPlasticBump,
      bumpScale: 0.003,
      roughness: 0.32,
      metalness: 0.02,
      transparent: true,
      opacity: 0.82,
    }),
  );
  const brakeFluidMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc2934b,
      roughness: 0.25,
      metalness: 0.05,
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
      roughness: 0.46,
      metalness: 0.06,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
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
  // 1. STRUCTURAL ENGINE BAY TUB, FIREWALL, COWL GRILLE, WIPERS & FENDER APRONS
  // =========================================================================
  const bayFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.26, 0.03, 0.96)), firewallAcousticMat);
  bayFloor.position.set(0, -0.15, 0.02);
  group.add(bayFloor);

  // Cast-aluminum Smartstream IVT (CVT) Transmission Bellhousing tucked beneath battery/airbox (+X side)
  // Eliminates any empty black gap between the engine, battery, and airbox!
  const ivtCase = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.32, 0.19, 0.28, 0.04, 0.012)),
    darkCastAlumMat,
  );
  ivtCase.position.set(0.22, -0.075, 0.06);
  group.add(ivtCase);
  const ivtRibs = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.125, 0.16, 16)), darkCastAlumMat);
  ivtRibs.rotation.z = Math.PI / 2;
  ivtRibs.position.set(0.11, -0.06, 0.04);
  group.add(ivtRibs);

  // Rear stamped firewall with quilted acoustic insulation mat
  const firewall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.28, 0.36, 0.038)), firewallAcousticMat);
  firewall.position.set(0, 0.04, -0.43);
  group.add(firewall);

  for (let r = -4; r <= 4; r++) {
    const rib = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.024, 0.26, 0.012)), loomCorrugatedMat);
    rib.position.set(r * 0.12, 0.04, -0.408);
    group.add(rib);
  }

  // Full-Width Sculpted Black Windshield Cowl Grille + Louver Vents + Curved Rubber Weatherstrip + Wipers!
  const cowlGroup = new THREE.Group();
  cowlGroup.position.set(0, 0.215, -0.425);
  group.add(cowlGroup);

  const cowlDeck = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(1.30, 0.042, 0.155, 0.016, 0.006)),
    cowlPlasticMat,
  );
  cowlDeck.rotation.x = 0.08;
  cowlGroup.add(cowlDeck);

  // Continuous raised curved black rubber hood-to-cowl weatherstrip gasket across entire width
  const cowlWeatherstrip = makeTube(
    ctx,
    [
      [-0.63, 0.024, 0.055],
      [-0.36, 0.027, 0.068],
      [0.0, 0.029, 0.072],
      [0.36, 0.027, 0.068],
      [0.63, 0.024, 0.055],
    ],
    0.0115,
    hoseBlackMat,
    24,
    8,
  );
  cowlGroup.add(cowlWeatherstrip);

  // Crisp recessed cowl intake grille louver slots (matching the photo's horizontal grille strip)
  const louverGeo = trackGeo(new THREE.BoxGeometry(0.016, 0.006, 0.042));
  for (let i = -18; i <= 18; i++) {
    if (Math.abs(i) === 0) continue;
    const slot = new THREE.Mesh(louverGeo, sharedMats.glossBlack);
    slot.position.set(i * 0.028, 0.022, -0.006);
    cowlGroup.add(slot);
  }

  // Twin articulated windshield wiper arms resting along the rear cowl edge (top of photo!)
  const leftWiperArm = makeTube(
    ctx,
    [
      [-0.56, 0.042, -0.055],
      [-0.32, 0.056, -0.048],
      [-0.08, 0.052, -0.042],
    ],
    0.0075,
    sharedMats.matteTrim,
    12,
    6,
  );
  cowlGroup.add(leftWiperArm);
  const rightWiperArm = makeTube(
    ctx,
    [
      [0.04, 0.044, -0.055],
      [0.28, 0.058, -0.052],
      [0.54, 0.052, -0.046],
    ],
    0.0075,
    sharedMats.matteTrim,
    12,
    6,
  );
  cowlGroup.add(rightWiperArm);

  // Full-Width Front Radiator Core Support Slam Panel Shroud + Fastener Clips + Caution Decals!
  const slamPanel = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(1.32, 0.044, 0.095, 0.014, 0.006)),
    cowlPlasticMat,
  );
  slamPanel.position.set(0, 0.145, 0.442);
  group.add(slamPanel);

  // Subtle stepped front weatherstrip molding along leading edge of slam panel
  const hoodSeal = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.28, 0.012, 0.018)), hoseBlackMat);
  hoodSeal.position.set(0, 0.172, 0.478);
  group.add(hoodSeal);

  // Authentic yellow/red/white A/C & cooling fan caution stickers on left-center of slam panel!
  const slamDecalPlate = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.24, 0.046)), slamDecalMat);
  slamDecalPlate.rotation.x = -Math.PI / 2;
  slamDecalPlate.position.set(-0.20, 0.1685, 0.44);
  group.add(slamDecalPlate);

  // Molded plastic push-pin retainers across slam panel
  const pushPinGeo = trackGeo(new THREE.CylinderGeometry(0.0075, 0.0075, 0.005, 10));
  for (const px of [-0.56, -0.40, -0.08, 0.08, 0.34, 0.54]) {
    const pin = new THREE.Mesh(pushPinGeo, sharedMats.glossBlack);
    pin.position.set(px, 0.169, 0.435);
    group.add(pin);
  }

  // Central Hood Latch Assembly recessed in front slam panel
  const hoodLatch = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.085, 0.052, 0.062, 0.012, 0.005)),
    brushedSteelMat,
  );
  hoodLatch.position.set(0.0, 0.142, 0.452);
  group.add(hoodLatch);

  // Dedicated warm-white Under-Hood Inspection Fill Light (ramps smoothly when hood opens or engine explodes!)
  const bayInspectLight = new THREE.PointLight(0xfff8f0, 0, 2.6, 1.6);
  bayInspectLight.position.set(0, 0.56, 0.12);
  group.add(bayInspectLight);

  // Inter-subsystem flexible hoses/looms container (cleanly hidden during Stark/Engine Explode so ZERO severed hoses float!)
  const bayRoutingGroup = new THREE.Group();
  bayRoutingGroup.name = 'BayInterconnectRouting';
  group.add(bayRoutingGroup);

  // Metallic-Grey Stamped Inner Fender Aprons, Boxed Frame Rails, Strut Towers & Hood Hinges
  const hexBoltGeo = trackGeo(new THREE.CylinderGeometry(0.0075, 0.0075, 0.011, 6));
  for (const side of [-1, 1]) {
    const apronWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.048, 0.30, 0.92)), fenderApronPaintMat);
    apronWall.position.set(side * 0.625, 0.03, 0.01);
    group.add(apronWall);

    // Upper stepped painted fender ledge with stamped bolt rail
    const apronRail = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.115, 0.028, 0.88, 0.01, 0.005)),
      fenderApronPaintMat,
    );
    apronRail.position.set(side * 0.595, 0.168, 0.01);
    group.add(apronRail);

    // Inner black plastic weatherstrip lip along fender edge
    const fenderSeal = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.018, 0.012, 0.82)), hoseBlackMat);
    fenderSeal.position.set(side * 0.635, 0.186, 0.01);
    group.add(fenderSeal);

    // Fender mounting bolts
    for (const bz of [-0.28, -0.06, 0.16, 0.34]) {
      const fBolt = new THREE.Mesh(hexBoltGeo, brushedSteelMat);
      fBolt.position.set(side * 0.60, 0.186, bz);
      group.add(fBolt);
    }

    // Boxed steel structural frame rail running longitudinally under engine bay
    const frameRail = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.085, 0.095, 0.94, 0.014, 0.005)),
      sharedMats.darkSteel,
    );
    frameRail.position.set(side * 0.44, -0.135, 0.02);
    group.add(frameRail);

    // Stamped hood hinge bracket near rear firewall corner
    const hoodHinge = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.026, 0.06, 0.17, 0.008, 0.004)),
      fenderApronPaintMat,
    );
    hoodHinge.position.set(side * 0.58, 0.21, -0.35);
    hoodHinge.rotation.x = 0.24;
    group.add(hoodHinge);

    // MacPherson Strut Tower Dome + 3 hex nuts + top rubber cap
    const tower = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.092, 0.116, 0.21, 22)),
      fenderApronPaintMat,
    );
    tower.position.set(side * 0.515, 0.06, -0.22);
    group.add(tower);

    const mountRing = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.064, 0.068, 0.014, 20)),
      cowlPlasticMat,
    );
    mountRing.position.set(side * 0.515, 0.168, -0.22);
    group.add(mountRing);

    const centerCap = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.02, 0.022, 0.016, 16)),
      castAlumMat,
    );
    centerCap.position.set(side * 0.515, 0.178, -0.22);
    group.add(centerCap);

    for (let b = 0; b < 3; b++) {
      const a = (b / 3) * Math.PI * 2 + 0.35;
      const bolt = new THREE.Mesh(hexBoltGeo, brushedSteelMat);
      bolt.position.set(side * 0.515 + Math.cos(a) * 0.052, 0.178, -0.22 + Math.sin(a) * 0.052);
      group.add(bolt);
    }
  }

  // Left-Side Black Steel Hood Prop Rod (anchored on far-left apron, rests cleanly inside bay behind slam panel)
  const propRodPivot = new THREE.Group();
  propRodPivot.position.set(-0.56, 0.175, -0.24);
  group.add(propRodPivot);
  const propRod = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.005, 0.005, 0.56, 10)), sharedMats.glossBlack);
  propRod.rotation.x = Math.PI / 2;
  propRod.position.set(0, 0, 0.28);
  propRodPivot.add(propRod);
  const propClip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.024, 0.016, 0.024)), cowlPlasticMat);
  propClip.position.set(0, 0.004, 0.14);
  propRodPivot.add(propClip);

  // =========================================================================
  // 2. 1.6L SMARTSTREAM G1.6 ENGINE CORE (LEFT-CENTER — EXACT PHOTO POSITION!)
  // =========================================================================
  const ENGINE_X = -0.14;
  const ENGINE_Z = 0.01;

  const engineBlockGroup = new THREE.Group();
  engineBlockGroup.position.set(ENGINE_X, 0.0, ENGINE_Z);
  group.add(engineBlockGroup);

  // Precision mount node for the real 211-piece OpenCascade/CadQuery DOHC engine GLB
  const cadEngineMount = new THREE.Group();
  cadEngineMount.name = 'RealCadEngineMount';
  cadEngineMount.position.set(ENGINE_X, -0.025, ENGINE_Z);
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

  // 4× INDIVIDUAL IGNITION COIL-ON-PLUG PACKS + WATERPROOF PLUGS + BRAIDED LOOM (procedural fallback core)
  const coilsGroup = new THREE.Group();
  engineBlockGroup.add(coilsGroup);
  const coilGlowMeshes: THREE.Mesh[] = [];
  for (let c = 0; c < 4; c++) {
    const cx = -0.135 + c * 0.09;
    const coilTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.044, 0.026, 0.054)), coilGlowMat.clone());
    coilTop.position.set(cx, 0.16, -0.005);
    coilsGroup.add(coilTop);
    coilGlowMeshes.push(coilTop);

    const coilBolt = new THREE.Mesh(hexBoltGeo, brushedSteelMat);
    coilBolt.position.set(cx + 0.018, 0.155, 0.024);
    coilsGroup.add(coilBolt);

    const plug = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.024, 0.022, 0.028)), castAlumMat);
    plug.position.set(cx, 0.162, -0.044);
    coilsGroup.add(plug);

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

  // DUAL-PORT INJECTION (DPI) STAINLESS FUEL RAIL + 4 INJECTORS + BRAIDED SUPPLY LINE
  const fuelRailGroup = new THREE.Group();
  engineBlockGroup.add(fuelRailGroup);

  const railBar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.37, 14)), brushedSteelMat);
  railBar.rotation.z = Math.PI / 2;
  railBar.position.set(0, 0.125, 0.138);
  fuelRailGroup.add(railBar);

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

  // =========================================================================
  // 2B. ALWAYS-ON PHOTO-ACCURATE OEM ENGINE DRESS LAYER (WORKS OVER CAD GLB!)
  // Stays mounted cleanly above/in front of the 211-piece CAD engine when assembled,
  // and lifts/retracts smoothly during Engine Cover Removal or Engine Teardown!
  // =========================================================================
  const oemDressGroup = new THREE.Group();
  oemDressGroup.name = 'PhotoAccurateOemEngineDress';
  oemDressGroup.position.set(ENGINE_X, 0.0, ENGINE_Z);
  group.add(oemDressGroup);

  // (A) PHOTO-ACCURATE SCULPTED MATTE-CHARCOAL HYUNDAI 16V ACOUSTIC ENGINE COVER
  const removableCoverGroup = new THREE.Group();
  removableCoverGroup.position.set(0.0, 0.176, -0.015);
  oemDressGroup.add(removableCoverGroup);

  const coverShell = new THREE.Mesh(
    trackGeo(createSculptedEngineCoverGeometry()),
    acousticCoverMat,
  );
  coverShell.castShadow = true;
  coverShell.receiveShadow = true;
  removableCoverGroup.add(coverShell);

  // Contoured matte-textured top skin with embossed 16V shield & dark oil-pocket rim
  const coverTopShape = new THREE.Shape();
  coverTopShape.moveTo(-0.175, -0.105);
  coverTopShape.quadraticCurveTo(-0.208, -0.095, -0.208, -0.042);
  coverTopShape.lineTo(-0.198, 0.075);
  coverTopShape.quadraticCurveTo(-0.188, 0.118, -0.135, 0.122);
  coverTopShape.lineTo(0.145, 0.120);
  coverTopShape.quadraticCurveTo(0.198, 0.114, 0.200, 0.062);
  coverTopShape.lineTo(0.188, -0.058);
  coverTopShape.quadraticCurveTo(0.180, -0.112, 0.120, -0.118);
  coverTopShape.lineTo(-0.120, -0.114);
  coverTopShape.closePath();
  const topOilHole = new THREE.Path();
  topOilHole.absarc(-0.112, -0.008, 0.045, 0, Math.PI * 2, true);
  coverTopShape.holes.push(topOilHole);

  const coverTopGeo = trackGeo(new THREE.ShapeGeometry(coverTopShape, 20));
  // Normalize UVs cleanly onto [0..1] for our 512x384 engineCover texture
  const posAttr = coverTopGeo.attributes.position;
  const uvArr = new Float32Array(posAttr.count * 2);
  for (let i = 0; i < posAttr.count; i++) {
    const px = posAttr.getX(i);
    const py = posAttr.getY(i);
    uvArr[i * 2] = (px + 0.215) / 0.425;
    uvArr[i * 2 + 1] = (py + 0.125) / 0.255;
  }
  coverTopGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  coverTopGeo.rotateX(-Math.PI / 2);

  const coverTopSkin = new THREE.Mesh(coverTopGeo, acousticCoverTopMat);
  coverTopSkin.position.y = 0.051;
  removableCoverGroup.add(coverTopSkin);

  // Raised molded U-contour framing around the right-half 16V badge island (matches photo highlight!)
  const badgeRimPts: Array<[number, number, number]> = [
    [-0.005, 0.052, -0.105],
    [-0.005, 0.055, 0.005],
    [0.015, 0.055, 0.048],
    [0.145, 0.055, 0.048],
    [0.168, 0.055, 0.005],
    [0.168, 0.052, -0.105],
  ];
  removableCoverGroup.add(makeTube(ctx, badgeRimPts, 0.0085, acousticCoverMat, 20, 8));

  // Recessed oil-pocket inner collar ring
  const oilPocketCollar = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.044, 0.006, 10, 24)),
    cowlPlasticMat,
  );
  oilPocketCollar.rotation.x = Math.PI / 2;
  oilPocketCollar.position.set(-0.112, 0.046, 0.008);
  removableCoverGroup.add(oilPocketCollar);
  registerInteractive(removableCoverGroup, 'engine-cover');

  // Interactive SAE 0W-20 Oil Filler Cap seated INSIDE the circular cutout pocket of the cover!
  const oilCapGroup = new THREE.Group();
  oilCapGroup.position.set(-0.112, 0.194, -0.007);
  oemDressGroup.add(oilCapGroup);
  const oilCapNeck = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.025, 0.027, 0.028, 18)),
    [moldedPlasticMat, oilCapTopMat, moldedPlasticMat],
  );
  oilCapGroup.add(oilCapNeck);
  const oilCapGrip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.052, 0.011, 0.013)), sharedMats.glossBlack);
  oilCapGrip.position.y = 0.016;
  oilCapGroup.add(oilCapGrip);
  registerInteractive(oilCapGroup, 'oil-filler-cap');

  // (B) PHOTO-ACCURATE MASSIVE 4-RUNNER SWEPT BLACK COMPOSITE INTAKE MANIFOLD (FRONT OF ENGINE!)
  // Look at the photo: 4 thick curved glossy-satin black runners sweep diagonally down-right from
  // under the engine cover into the heavy lower plenum right behind the radiator!
  const intakeManifoldGroup = new THREE.Group();
  oemDressGroup.add(intakeManifoldGroup);

  // Heavy lower horizontal plenum collector barrel
  const intakePlenum = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.37, 0.095, 0.105, 0.032, 0.012)),
    intakeNylonMat,
  );
  intakePlenum.position.set(0.03, 0.025, 0.255);
  intakeManifoldGroup.add(intakePlenum);

  // 4 Massive S-curved diagonal sweeping black intake runners + molded inter-runner stiffening ribs!
  for (let r = 0; r < 4; r++) {
    const rxTop = -0.145 + r * 0.088;
    const rxMid = rxTop + 0.035;
    const rxBot = rxTop + 0.068;

    const runner = makeTube(
      ctx,
      [
        [rxTop, 0.132, 0.105],
        [rxTop + 0.010, 0.138, 0.165],
        [rxMid, 0.095, 0.228],
        [rxBot, 0.035, 0.268],
      ],
      0.0285,
      intakeNylonMat,
      18,
      12,
    );
    runner.castShadow = true;
    intakeManifoldGroup.add(runner);

    // Molded longitudinal ridge along the outer spine of each runner (catches crisp studio highlights!)
    const spineRib = makeTube(
      ctx,
      [
        [rxTop, 0.156, 0.118],
        [rxMid, 0.118, 0.236],
        [rxBot, 0.056, 0.278],
      ],
      0.0055,
      moldedPlasticMat,
      12,
      6,
    );
    intakeManifoldGroup.add(spineRib);

    // Transverse structural webbing bridging adjacent runners (gives authentic OEM injection-molded mass)
    if (r < 3) {
      const web = new THREE.Mesh(
        trackGeo(createBeveledBoxGeometry(0.052, 0.082, 0.035, 0.008, 0.004)),
        intakeNylonMat,
      );
      web.position.set((rxTop + rxBot) * 0.5 + 0.044, 0.072, 0.232);
      web.rotation.set(-0.42, 0, -0.34);
      intakeManifoldGroup.add(web);
    }
  }

  // Electronic Throttle Body (cast aluminum housing + black stepper motor) at right end of intake plenum
  const throttleBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.038, 0.038, 0.075, 18)), castAlumMat);
  throttleBody.rotation.z = Math.PI / 2;
  throttleBody.position.set(0.225, 0.058, 0.252);
  intakeManifoldGroup.add(throttleBody);
  const etcMotor = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.046, 0.052, 0.044, 0.008, 0.004)),
    cowlPlasticMat,
  );
  etcMotor.position.set(0.225, 0.095, 0.225);
  intakeManifoldGroup.add(etcMotor);
  registerInteractive(intakeManifoldGroup, 'fuel-rail');

  // (C) FRONT-LEFT INTERACTIVE YELLOW OIL DIPSTICK PULL-RING (NESTLED BETWEEN ALTERNATOR & RUNNER #1!)
  const dipstickTube = makeTube(
    ctx,
    [
      [-0.175, -0.07, 0.21],
      [-0.165, 0.01, 0.255],
      [-0.155, 0.065, 0.285],
    ],
    0.0065,
    sharedMats.darkSteel,
    12,
    8,
  );
  oemDressGroup.add(dipstickTube);

  const dipstickHandleGroup = new THREE.Group();
  dipstickHandleGroup.position.set(-0.154, 0.078, 0.292);
  dipstickHandleGroup.rotation.set(0.28, 0.15, 0.08);
  oemDressGroup.add(dipstickHandleGroup);
  const dipstickRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.018, 0.006, 10, 20)), yellowCapMat);
  dipstickRing.position.y = 0.018;
  dipstickHandleGroup.add(dipstickRing);
  const dipstickBlade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.005, 0.18, 0.0018)), brushedSteelMat);
  dipstickBlade.position.y = -0.09;
  dipstickHandleGroup.add(dipstickBlade);
  const oilTip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.0055, 0.026, 0.0024)), brassMat);
  oilTip.position.y = -0.168;
  dipstickHandleGroup.add(oilTip);
  registerInteractive(dipstickHandleGroup, 'oil-dipstick');

  // (D) PASSENGER-SIDE HYDRAULIC CAST-ALUMINUM ENGINE MOUNT BRACKET (MID-LEFT OF PHOTO!)
  const engineMountGroup = new THREE.Group();
  engineMountGroup.position.set(-0.44, 0.075, 0.08);
  group.add(engineMountGroup);
  const mountIsolator = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.052, 0.056, 0.078, 18)), cowlPlasticMat);
  engineMountGroup.add(mountIsolator);
  const mountArm = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.18, 0.032, 0.058, 0.012, 0.005)),
    castAlumMat,
  );
  mountArm.position.set(0.065, 0.028, 0.0);
  mountArm.rotation.z = -0.08;
  engineMountGroup.add(mountArm);
  const mountCenterBolt = new THREE.Mesh(hexBoltGeo, brushedSteelMat);
  mountCenterBolt.position.set(0, 0.048, 0);
  engineMountGroup.add(mountCenterBolt);
  for (const bx of [-0.042, 0.042]) {
    const mb = new THREE.Mesh(hexBoltGeo, brushedSteelMat);
    mb.position.set(bx, 0.044, 0.035);
    engineMountGroup.add(mb);
  }

  // =========================================================================
  // 3. FRONT-LEFT FINNED ALTERNATOR & SERPENTINE BELT DRIVE (ALWAYS VISIBLE!)
  // =========================================================================
  const beltSystemGroup = new THREE.Group();
  beltSystemGroup.position.set(-0.375, 0.0, 0.05);
  group.add(beltSystemGroup);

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

  makePulley(0.052, -0.075, 0.0, 6); // Crank
  makePulley(0.032, 0.025, 0.195, 4); // Front-mounted Alternator (exact photo position!)
  makePulley(0.036, 0.022, -0.045, 5); // Water Pump
  makePulley(0.042, -0.062, 0.135, 5); // A/C Compressor
  makePulley(0.022, -0.005, 0.088, 4); // Tensioner Idler

  // Photo-Accurate Finned Cast-Aluminum 110A Alternator right at front-left of intake manifold!
  const altGroup = new THREE.Group();
  altGroup.position.set(0.065, 0.025, 0.195);
  beltSystemGroup.add(altGroup);
  const altBodyFront = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.062, 0.062, 0.034, 20)), castAlumMat);
  altBodyFront.rotation.z = Math.PI / 2;
  altBodyFront.position.x = -0.034;
  altGroup.add(altBodyFront);
  const altBodyRear = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.060, 0.060, 0.034, 20)), castAlumMat);
  altBodyRear.rotation.z = Math.PI / 2;
  altBodyRear.position.x = 0.034;
  altGroup.add(altBodyRear);
  // Visible dark laminated stator core + copper windings between the two slotted aluminum shells
  const altStator = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.042, 20)), copperMat);
  altStator.rotation.z = Math.PI / 2;
  altGroup.add(altStator);
  // 10 radial cooling fin bridges around alternator body (signature bright slotted look in photo!)
  for (let fin = 0; fin < 10; fin++) {
    const a = (fin / 10) * Math.PI * 2;
    const bridge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.092, 0.011, 0.014)), castAlumMat);
    bridge.position.set(0, Math.cos(a) * 0.058, Math.sin(a) * 0.058);
    bridge.rotation.x = -a;
    altGroup.add(bridge);
  }

  // A/C Compressor + Dual Brushed Aluminum A/C Refrigerant Hardlines with H/L Service Caps
  const acBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.048, 0.048, 0.10, 16)), darkCastAlumMat);
  acBody.rotation.z = Math.PI / 2;
  acBody.position.set(0.068, -0.062, 0.135);
  beltSystemGroup.add(acBody);

  const acHighLine = makeTube(
    ctx,
    [
      [-0.31, -0.03, 0.19],
      [-0.45, 0.05, 0.21],
      [-0.48, 0.115, -0.05],
      [-0.38, 0.095, -0.40],
    ],
    0.0072,
    brushedSteelMat,
    20,
    8,
  );
  bayRoutingGroup.add(acHighLine);
  const acLowLine = makeTube(
    ctx,
    [
      [-0.31, -0.05, 0.22],
      [-0.48, 0.035, 0.24],
      [-0.51, 0.095, -0.02],
      [-0.42, 0.075, -0.40],
    ],
    0.009,
    brushedSteelMat,
    20,
    8,
  );
  bayRoutingGroup.add(acLowLine);
  const acCapH = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.010, 0.010, 0.016, 12)), cowlPlasticMat);
  acCapH.position.set(-0.48, 0.13, -0.03);
  bayRoutingGroup.add(acCapH);
  const acCapL = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.010, 0.010, 0.016, 12)), cowlPlasticMat);
  acCapL.position.set(-0.51, 0.11, -0.01);
  bayRoutingGroup.add(acCapL);

  // Flat 6-Rib EPDM Serpentine Belt wrapping cleanly around all 5 pulleys
  const beltPts = [
    new THREE.Vector3(0, -0.128, 0.0),
    new THREE.Vector3(0, -0.106, 0.135),
    new THREE.Vector3(0, -0.052, 0.185),
    new THREE.Vector3(0, 0.025, 0.228),
    new THREE.Vector3(0, 0.058, 0.195),
    new THREE.Vector3(0, 0.058, -0.045),
    new THREE.Vector3(0, 0.020, -0.082),
    new THREE.Vector3(0, -0.088, -0.056),
  ];
  const beltMesh = new THREE.Mesh(
    trackGeo(createFlatBeltGeometry(beltPts, 0.020, 0.0045, 96)),
    ribbedBeltMat,
  );
  beltSystemGroup.add(beltMesh);
  registerInteractive(beltSystemGroup, 'serpentine-belt');

  // =========================================================================
  // 4. RADIATOR CORE, SHROUDED FAN, PRESSURE CAP (FRONT-RIGHT-CENTER!) & WASHER BOTTLE (FRONT-LEFT!)
  // =========================================================================
  const radiatorGroup = new THREE.Group();
  group.add(radiatorGroup);

  const radCore = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.86, 0.24, 0.038)), radiatorCoreMat);
  radCore.position.set(0, -0.02, 0.395);
  radiatorGroup.add(radCore);

  const radTopTank = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.88, 0.034, 0.056, 0.012, 0.006)),
    cowlPlasticMat,
  );
  radTopTank.position.set(0, 0.108, 0.395);
  radiatorGroup.add(radTopTank);

  // Molded Fan Shroud Housing + 7-Blade Swept Airfoil Fan
  const shroudShape = new THREE.Shape();
  shroudShape.moveTo(-0.34, -0.11);
  shroudShape.lineTo(0.34, -0.11);
  shroudShape.lineTo(0.34, 0.11);
  shroudShape.lineTo(-0.34, 0.11);
  shroudShape.closePath();
  const fanHole = new THREE.Path();
  fanHole.absarc(-0.08, 0, 0.102, 0, Math.PI * 2, true);
  shroudShape.holes.push(fanHole);
  const shroudPanelGeo = trackGeo(
    new THREE.ExtrudeGeometry(shroudShape, {
      depth: 0.020,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 1,
    }),
  );
  const shroudPanel = new THREE.Mesh(shroudPanelGeo, cowlPlasticMat);
  shroudPanel.position.set(0, -0.02, 0.352);
  radiatorGroup.add(shroudPanel);

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, 0.024);
  bladeShape.quadraticCurveTo(0.025, 0.055, 0.017, 0.094);
  bladeShape.lineTo(-0.005, 0.094);
  bladeShape.quadraticCurveTo(0.002, 0.055, -0.011, 0.024);
  bladeShape.closePath();
  const sweptBladeGeo = trackGeo(new THREE.ExtrudeGeometry(bladeShape, { depth: 0.0035, bevelEnabled: false }));

  const coolingFanPivot = new THREE.Group();
  coolingFanPivot.position.set(-0.08, -0.02, 0.365);
  radiatorGroup.add(coolingFanPivot);
  const fanHub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.030, 0.030, 0.022, 18)), sharedMats.darkSteel);
  fanHub.rotation.x = Math.PI / 2;
  coolingFanPivot.add(fanHub);
  for (let fb = 0; fb < 7; fb++) {
    const a = (fb / 7) * Math.PI * 2;
    const bladePivot = new THREE.Group();
    bladePivot.rotation.z = a;
    const blade = new THREE.Mesh(sweptBladeGeo, cowlPlasticMat);
    blade.rotation.y = 0.38;
    bladePivot.add(blade);
    coolingFanPivot.add(bladePivot);
  }
  registerInteractive(radiatorGroup, 'radiator-assembly');

  // PHOTO-ACCURATE FRONT-RIGHT-CENTER RADIATOR PRESSURE CAP + FRONT-RIGHT COOLANT OVERFLOW RESERVOIR!
  const coolantTankGroup = new THREE.Group();
  coolantTankGroup.position.set(0.145, 0.068, 0.355);
  group.add(coolantTankGroup);

  // Cast aluminum filler neck right next to the upper radiator hose
  const radFillerNeck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.024, 0.027, 0.055, 18)), castAlumMat);
  coolantTankGroup.add(radFillerNeck);

  // Animated Twist-Off Chrome/Silver Radiator Cap with black & yellow "1.1" caution disc!
  const coolantCapPivot = new THREE.Group();
  coolantCapPivot.position.set(0, 0.036, 0);
  coolantTankGroup.add(coolantCapPivot);
  const coolantCapRim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.030, 0.031, 0.015, 20)), brushedSteelMat);
  coolantCapPivot.add(coolantCapRim);
  // Iconic dual metal grip ears on Hyundai pressure cap
  const capEars = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.072, 0.008, 0.018)), brushedSteelMat);
  capEars.position.y = 0.004;
  coolantCapPivot.add(capEars);
  const coolantWarn = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.023, 0.023, 0.003, 18)),
    [cowlPlasticMat, coolantCapTopMat, cowlPlasticMat],
  );
  coolantWarn.position.y = 0.009;
  coolantCapPivot.add(coolantWarn);

  // Sleek Matte-Black Front-Right Coolant Overflow & Snorkel Collector Tank tucked right behind slam panel!
  const overflowCollector = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.24, 0.105, 0.095, 0.014, 0.006)),
    moldedPlasticMat,
  );
  overflowCollector.position.set(0.22, -0.012, 0.008);
  coolantTankGroup.add(overflowCollector);
  registerInteractive(coolantTankGroup, 'coolant-reservoir');

  // Thick Curved Upper Radiator Coolant Hose (sweeps from right side of engine forward to radiator cap!)
  const upperRadHose = makeTube(
    ctx,
    [
      [0.04, 0.075, 0.14],
      [0.095, 0.092, 0.245],
      [0.125, 0.088, 0.345],
    ],
    0.020,
    hoseBlackMat,
    18,
    10,
  );
  bayRoutingGroup.add(upperRadHose);

  // Lower Radiator Hose
  const lowerRadHose = makeTube(
    ctx,
    [
      [0.02, -0.065, 0.16],
      [0.12, -0.078, 0.27],
      [0.18, -0.068, 0.38],
    ],
    0.019,
    hoseBlackMat,
    16,
    10,
  );
  bayRoutingGroup.add(lowerRadHose);

  // Thin overflow hose from radiator neck across to front-right collector box
  const overflowHose = makeTube(
    ctx,
    [
      [0.165, 0.095, 0.355],
      [0.215, 0.105, 0.365],
      [0.265, 0.098, 0.365],
    ],
    0.005,
    hoseBlackMat,
    12,
    6,
  );
  bayRoutingGroup.add(overflowHose);

  // Spring steel clamps on upper coolant hose
  for (const [hx, hy, hz] of [
    [0.120, 0.089, 0.335],
    [0.058, 0.082, 0.172],
  ] as Array<[number, number, number]>) {
    const clamp = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.022, 0.0032, 8, 18)), brushedSteelMat);
    clamp.position.set(hx, hy, hz);
    bayRoutingGroup.add(clamp);
  }

  // PHOTO-ACCURATE FRONT-LEFT WINDSHIELD WASHER RESERVOIR NECK + BRIGHT ROYAL-BLUE FLIP CAP!
  const washerGroup = new THREE.Group();
  washerGroup.position.set(-0.535, 0.052, 0.345);
  washerGroup.rotation.set(0.14, 0, -0.22);
  group.add(washerGroup);
  const washerBodyLower = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.10, 0.095, 0.105, 0.022, 0.008)),
    translucentTankMat,
  );
  washerBodyLower.position.y = -0.055;
  washerGroup.add(washerBodyLower);
  const washerNeck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.032, 0.095, 16)), translucentTankMat);
  washerNeck.position.y = 0.022;
  washerGroup.add(washerNeck);
  const washerCap = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.031, 0.031, 0.016, 18)),
    [blueCapMat, washerCapTopMat, blueCapMat],
  );
  washerCap.position.y = 0.072;
  washerGroup.add(washerCap);
  // Iconic blue flip-cap pull tab sticking out on front-left side
  const washerTab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.026, 0.008, 0.018)), blueCapMat);
  washerTab.position.set(-0.026, 0.072, 0.012);
  washerGroup.add(washerTab);

  const washerLine = makeTube(
    ctx,
    [
      [-0.535, 0.02, 0.31],
      [-0.555, 0.06, 0.04],
      [-0.54, 0.14, -0.26],
      [-0.45, 0.18, -0.40],
    ],
    0.004,
    hoseBlackMat,
    16,
    6,
  );
  bayRoutingGroup.add(washerLine);
  registerInteractive(washerGroup, 'washer-reservoir');

  // =========================================================================
  // 5. FRONT-RIGHT COLD-AIR FILTER BOX + MASSIVE RIBBED ACCORDION INTAKE ELBOW!
  // =========================================================================
  const airboxGroup = new THREE.Group();
  airboxGroup.position.set(0.385, 0.042, 0.215);
  group.add(airboxGroup);

  const airboxBase = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.245, 0.115, 0.195, 0.02, 0.007)),
    moldedPlasticMat,
  );
  airboxBase.position.y = -0.022;
  airboxGroup.add(airboxBase);

  // Pleated yellow cellulose paper air filter visible when lid opens!
  const filterFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.215, 0.034, 0.168)), cowlPlasticMat);
  filterFrame.position.y = 0.034;
  airboxGroup.add(filterFrame);
  for (let p = 0; p < 10; p++) {
    const pleat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.195, 0.030, 0.009)), filterPaperMat);
    pleat.position.set(0, 0.038, -0.070 + p * 0.0155);
    pleat.rotation.x = 0.24;
    airboxGroup.add(pleat);
  }

  // Hinged Beveled Airbox Lid (swings open smoothly on click!)
  const airboxLidPivot = new THREE.Group();
  airboxLidPivot.position.set(0.122, 0.052, 0);
  airboxGroup.add(airboxLidPivot);
  const airboxLid = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.25, 0.044, 0.20, 0.02, 0.008)),
    moldedPlasticMat,
  );
  airboxLid.position.set(-0.122, 0.018, 0);
  airboxLidPivot.add(airboxLid);
  // Subtle molded top reinforcement ridges on airbox lid
  for (const rz of [-0.048, 0.048]) {
    const lidRib = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.19, 0.008, 0.010)), cowlPlasticMat);
    lidRib.position.set(-0.122, 0.042, rz);
    airboxLidPivot.add(lidRib);
  }
  for (const cz of [-0.058, 0.058]) {
    const clip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.012, 0.032, 0.018)), brushedSteelMat);
    clip.position.set(-0.248, 0.0, cz);
    airboxLidPivot.add(clip);
  }

  // MASSIVE 90° RIBBED ACCORDION RUBBER INTAKE DUCT (exact signature piece on right-front of photo!)
  const intakeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.268, 0.082, 0.215),
    new THREE.Vector3(0.205, 0.095, 0.248),
    new THREE.Vector3(0.145, 0.084, 0.270),
    new THREE.Vector3(0.088, 0.064, 0.262),
  ]);
  const intakeBootGeo = trackGeo(new THREE.TubeGeometry(intakeCurve, 24, 0.038, 16, false));
  const intakeBoot = new THREE.Mesh(intakeBootGeo, accordionRubberMat);
  intakeBoot.castShadow = true;
  bayRoutingGroup.add(intakeBoot);

  // 10 crisp molded accordion bellows rings + 2 brushed-steel worm clamps along the exact curve tangent!
  const bellowsRingGeo = trackGeo(new THREE.TorusGeometry(0.0415, 0.0055, 8, 20));
  const clampRingGeo = trackGeo(new THREE.TorusGeometry(0.041, 0.0042, 8, 20));
  const _upAxis = new THREE.Vector3(0, 0, 1);
  for (let b = 0; b <= 10; b++) {
    const t = 0.06 + (b / 10) * 0.88;
    const pt = intakeCurve.getPointAt(t);
    const tan = intakeCurve.getTangentAt(t).normalize();
    const isClamp = b === 0 || b === 10;
    const ring = new THREE.Mesh(isClamp ? clampRingGeo : bellowsRingGeo, isClamp ? brushedSteelMat : accordionRubberMat);
    ring.position.copy(pt);
    ring.quaternion.setFromUnitVectors(_upAxis, tan);
    bayRoutingGroup.add(ring);
  }

  // Prominent Curved Black PCV / Crankcase Breather Hose crossing from right side of engine cover to intake elbow!
  const pcvHose = makeTube(
    ctx,
    [
      [0.055, 0.162, 0.045],
      [0.145, 0.145, 0.095],
      [0.195, 0.118, 0.165],
      [0.210, 0.098, 0.228],
    ],
    0.011,
    hoseBlackMat,
    18,
    8,
  );
  bayRoutingGroup.add(pcvHose);
  registerInteractive(airboxGroup, 'air-filter-box');

  // =========================================================================
  // 6. MID-RIGHT 12V HYUNDAI AGM BATTERY (EXACT PHOTO POSITION BEHIND AIRBOX!)
  // =========================================================================
  const batteryGroup = new THREE.Group();
  batteryGroup.position.set(0.295, 0.058, -0.045);
  group.add(batteryGroup);

  const batBody = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.245, 0.175, 0.18, 0.016, 0.007)),
    cowlPlasticMat,
  );
  batBody.castShadow = true;
  batteryGroup.add(batBody);

  // Photo-Accurate Multi-Icon Safety Strip + White Barcode Decal on top of Battery!
  const batTopLabel = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.215, 0.145)), batteryLabelMat);
  batTopLabel.rotation.x = -Math.PI / 2;
  batTopLabel.position.set(0.01, 0.089, 0.005);
  batteryGroup.add(batTopLabel);

  // Battery Top Hold-Down Strap
  const holdBar = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.024, 0.012, 0.188, 0.004, 0.002)),
    sharedMats.darkSteel,
  );
  holdBar.position.set(0.01, 0.092, 0);
  batteryGroup.add(holdBar);

  // Negative Brass Terminal Post + Smart Battery Sensor (rear-right corner of battery, matches photo!)
  const negPost = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.012, 0.014, 0.026, 12)), brassMat);
  negPost.position.set(0.082, 0.098, -0.058);
  batteryGroup.add(negPost);
  const ibsSensor = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.036, 0.022, 0.034, 0.006, 0.003)),
    cowlPlasticMat,
  );
  ibsSensor.position.set(0.082, 0.10, -0.068);
  batteryGroup.add(ibsSensor);

  const groundStrap = makeTube(
    ctx,
    [
      [0.377, 0.156, -0.115],
      [0.415, 0.148, -0.175],
      [0.485, 0.135, -0.225],
    ],
    0.0075,
    sharedMats.darkSteel,
    12,
    6,
  );
  bayRoutingGroup.add(groundStrap);

  // Positive Terminal Post + Fusible Link + Chunky Molded Black Positive Terminal Box Cover on inner-rear corner!
  const posPost = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.013, 0.015, 0.028, 12)), copperMat);
  posPost.position.set(-0.086, 0.098, -0.052);
  batteryGroup.add(posPost);
  const posClampBlock = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.044, 0.022, 0.048, 0.008, 0.003)),
    brassMat,
  );
  posClampBlock.position.set(-0.086, 0.10, -0.052);
  batteryGroup.add(posClampBlock);

  // Hinged Molded Black Positive Terminal Fuse-Block Cover (exact chunky square cover on inner corner of battery in photo!)
  const redBootPivot = new THREE.Group();
  redBootPivot.position.set(-0.086, 0.114, -0.082);
  batteryGroup.add(redBootPivot);
  const posCoverBox = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.078, 0.036, 0.072, 0.01, 0.005)),
    moldedPlasticMat,
  );
  posCoverBox.position.set(-0.008, 0.006, 0.030);
  redBootPivot.add(posCoverBox);
  // Subtle red "+" embossed marker badge on positive cover
  const posRedMark = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.018, 0.004, 0.006)), redCableMat);
  posRedMark.position.set(-0.008, 0.025, 0.030);
  redBootPivot.add(posRedMark);
  const posRedMark2 = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.006, 0.004, 0.018)), redCableMat);
  posRedMark2.position.set(-0.008, 0.025, 0.030);
  redBootPivot.add(posRedMark2);

  // Thick Power Feed Cables running from positive terminal box to fuse box & starter
  const posMainHarness = makeTube(
    ctx,
    [
      [0.20, 0.152, -0.10],
      [0.145, 0.135, -0.155],
      [0.08, 0.08, -0.14],
    ],
    0.010,
    loomCorrugatedMat,
    14,
    8,
  );
  bayRoutingGroup.add(posMainHarness);
  const posFuseFeed = makeTube(
    ctx,
    [
      [0.21, 0.155, -0.11],
      [0.34, 0.152, -0.155],
      [0.48, 0.135, -0.125],
    ],
    0.0085,
    loomCorrugatedMat,
    14,
    8,
  );
  bayRoutingGroup.add(posFuseFeed);
  registerInteractive(batteryGroup, 'battery-12v');

  // =========================================================================
  // 7. FAR-RIGHT ENGINE BAY FUSE & RELAY BOX (SIDE-BY-SIDE TO RIGHT OF BATTERY!)
  // =========================================================================
  const fuseBoxGroup = new THREE.Group();
  fuseBoxGroup.position.set(0.505, 0.052, -0.035);
  group.add(fuseBoxGroup);

  const fuseBase = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.145, 0.135, 0.235, 0.016, 0.006)),
    cowlPlasticMat,
  );
  fuseBase.castShadow = true;
  fuseBoxGroup.add(fuseBase);

  // Internal PCB fuse carrier + 12 color-coded mini blade fuses + 5 relays!
  const fuseCarrier = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.126, 0.012, 0.212)), sharedMats.darkSteel);
  fuseCarrier.position.y = 0.064;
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
      fuse.position.set(-0.042 + row * 0.025, 0.076, -0.078 + col * 0.030);
      fuseBoxGroup.add(fuse);
    }
  }
  for (let r = 0; r < 5; r++) {
    const relay = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.026, 0.026, 0.026)), sharedMats.glossBlack);
    relay.position.set(0.028, 0.080, -0.075 + r * 0.037);
    fuseBoxGroup.add(relay);
  }

  // Hinged Beveled Ribbed Fuse Box Lid with schematic diagram printed on its underside!
  const fuseLidPivot = new THREE.Group();
  fuseLidPivot.position.set(0.072, 0.095, 0);
  fuseBoxGroup.add(fuseLidPivot);
  const fuseLid = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.150, 0.022, 0.240, 0.016, 0.006)),
    moldedPlasticMat,
  );
  fuseLid.position.set(-0.074, 0, 0);
  fuseLidPivot.add(fuseLid);
  // Signature molded horizontal step-ribs on the fuse box lid (exact photo detail!)
  for (const lz of [-0.07, -0.02, 0.03, 0.08]) {
    const lidRidge = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.125, 0.007, 0.012)), cowlPlasticMat);
    lidRidge.position.set(-0.074, 0.013, lz);
    fuseLidPivot.add(lidRidge);
  }
  const fuseDiagramPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.125, 0.20)), fuseDiagramMat);
  fuseDiagramPlane.rotation.x = Math.PI / 2;
  fuseDiagramPlane.position.set(-0.074, -0.012, 0);
  fuseLidPivot.add(fuseDiagramPlane);
  registerInteractive(fuseBoxGroup, 'fuse-relay-box');

  // =========================================================================
  // 8. BOSCH SMARTSTREAM ECU + MULTI-PIN CORRUGATED WIRING HARNESSES
  // =========================================================================
  const ecuGroup = new THREE.Group();
  ecuGroup.position.set(0.39, 0.055, -0.25);
  group.add(ecuGroup);

  const ecuBody = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.044, 0.14, 0.135, 0.012, 0.005)),
    castAlumMat,
  );
  ecuGroup.add(ecuBody);
  const ecuLabelPlate = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.11, 0.11)), ecuLabelMat);
  ecuLabelPlate.rotation.y = Math.PI / 2;
  ecuLabelPlate.position.x = 0.023;
  ecuGroup.add(ecuLabelPlate);
  for (const pz of [-0.035, 0.035]) {
    const connector = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.036, 0.046, 0.054, 0.008, 0.003)),
      cowlPlasticMat,
    );
    connector.position.set(0.005, 0.086, pz);
    ecuGroup.add(connector);
    const lockLever = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.042, 0.011, 0.046)), castAlumMat);
    lockLever.position.set(0.005, 0.112, pz);
    ecuGroup.add(lockLever);
  }

  // Dense OEM Corrugated Split-Loom Wiring Harness Trunks across the bay
  const harnessPaths: Array<Array<[number, number, number]>> = [
    // ECU -> Fuse Box trunk
    [
      [0.39, 0.13, -0.22],
      [0.46, 0.125, -0.18],
      [0.50, 0.105, -0.14],
    ],
    // Firewall main CAN-Bus loom
    [
      [0.38, 0.13, -0.28],
      [0.24, 0.125, -0.35],
      [0.02, 0.115, -0.38],
      [-0.32, 0.115, -0.37],
    ],
    // Engine-to-Battery central harness
    [
      [0.14, 0.135, -0.16],
      [0.12, 0.125, -0.02],
      [0.11, 0.115, 0.12],
      [0.09, 0.105, 0.22],
    ],
    // Front headlamp & radiator fan harness along core support
    [
      [0.51, 0.09, 0.08],
      [0.53, 0.10, 0.28],
      [0.46, 0.115, 0.405],
      [0.0, 0.118, 0.415],
      [-0.46, 0.115, 0.405],
    ],
  ];
  for (const path of harnessPaths) {
    const loom = makeTube(ctx, path, 0.0115, loomCorrugatedMat, 22, 8);
    bayRoutingGroup.add(loom);
    const mid = path[Math.floor(path.length / 2)];
    const tapeBand = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.013, 0.003, 6, 12)),
      path.length % 2 === 0 ? yellowCapMat : blueCapMat,
    );
    tapeBand.position.set(mid[0], mid[1], mid[2]);
    bayRoutingGroup.add(tapeBand);
  }
  registerInteractive(ecuGroup, 'ecu-module');

  // =========================================================================
  // 9. VACUUM BRAKE BOOSTER, MASTER CYLINDER, DOT 4 RESERVOIR (REAR-RIGHT-CENTER!) & ABS MODULE
  // =========================================================================
  const brakeGroup = new THREE.Group();
  group.add(brakeGroup);

  // Round Vacuum Brake Booster bolted to driver-side firewall (+X)
  const booster = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.105, 0.105, 0.072, 24)), sharedMats.glossBlack);
  booster.rotation.x = Math.PI / 2;
  booster.position.set(0.17, 0.085, -0.37);
  brakeGroup.add(booster);

  // Dual-circuit Aluminum Master Cylinder
  const masterCyl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.024, 0.026, 0.14, 16)), castAlumMat);
  masterCyl.rotation.x = Math.PI / 2;
  masterCyl.position.set(0.17, 0.085, -0.265);
  brakeGroup.add(masterCyl);

  // PHOTO-ACCURATE Translucent Cylindrical DOT-4 Brake Fluid Reservoir + Dark Grey Cap perched visibly behind battery!
  const brakeRes = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.036, 0.040, 0.088, 20)),
    translucentTankMat,
  );
  brakeRes.position.set(0.17, 0.152, -0.255);
  brakeGroup.add(brakeRes);
  const brakeFluid = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.031, 0.034, 0.052, 16)),
    brakeFluidMat,
  );
  brakeFluid.position.set(0.17, 0.140, -0.255);
  brakeGroup.add(brakeFluid);
  const brakeCap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.030, 0.031, 0.018, 18)), cowlPlasticMat);
  brakeCap.position.set(0.17, 0.202, -0.255);
  brakeGroup.add(brakeCap);

  // Vacuum check-valve hose from brake booster to intake manifold
  const vacHose = makeTube(
    ctx,
    [
      [0.12, 0.125, -0.34],
      [0.08, 0.145, -0.18],
      [0.08, 0.125, 0.06],
      [0.06, 0.095, 0.22],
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
  absBlock.position.set(-0.34, 0.055, -0.32);
  brakeGroup.add(absBlock);
  const absMotor = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.034, 0.034, 0.065, 16)), cowlPlasticMat);
  absMotor.rotation.x = Math.PI / 2;
  absMotor.position.set(-0.34, 0.055, -0.26);
  brakeGroup.add(absMotor);

  for (let lineIdx = 0; lineIdx < 6; lineIdx++) {
    const ox = -0.37 + lineIdx * 0.012;
    const hardline = makeTube(
      ctx,
      [
        [ox, 0.095, -0.32],
        [ox, 0.142 + (lineIdx % 2) * 0.012, -0.35],
        [ox + 0.09 + lineIdx * 0.072, 0.132, -0.39],
        [lineIdx < 2 ? 0.14 + lineIdx * 0.02 : -0.44 + lineIdx * 0.16, 0.07, -0.31],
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
  const tetherPositions = new Float32Array(12 * 2 * 3);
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
    const targetProp = state.hoodOpen || state.starkExplode > 0.1 ? 1.16 : 0;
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

    if (allowIdleHover && (engineExplodeVal > 0.02 || starkExplodeVal > 0.02)) {
      moving = true;
    }

    // Advance pulleys, serpentine belt UV scroll & cooling fan when engine is running
    if (currentRpm > 40) {
      moving = true;
      const radPerSec = (currentRpm / 60) * 0.35;
      crankAngle += radPerSec * dt;
      for (const p of spinningPulleys) {
        p.rotation.x += radPerSec * dt;
      }
      const beltScroll = (crankAngle * 0.48) % 1;
      iTex.ribbedBeltAlbedo.offset.x = beltScroll;
      iTex.ribbedBeltBump.offset.x = beltScroll;
      coolingFanPivot.rotation.z -= (8.0 + (currentRpm / 6000) * 14.0) * dt;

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

    // Smoothly ramp under-hood inspection light when bay is opened/exploded
    const targetInspectIntensity =
      state.hoodOpen || engineExplodeVal > 0.05 || starkExplodeVal > 0.12 || state.bodyXray > 0.25 || state.sectionCut > 0.15
        ? 2.6
        : 0;
    bayInspectLight.intensity = dampValue(bayInspectLight.intensity, targetInspectIntensity, 7.0, dt);

    // Hide bridging hoses/looms cleanly during Explode/Teardown so ZERO severed tubes float
    bayRoutingGroup.visible = starkExplodeVal < 0.08 && engineExplodeVal < 0.12;

    // OEM Dress Layer (Sculpted 16V Cover, Swept 4-Runner Intake Manifold, Oil Cap, Dipstick):
    // Always visible on assembled engine (even with CAD GLB active!) and lifts/retracts cleanly
    // during Engine Cover Removal, X-Ray/Running Cutaway, or Engine Teardown!
    const vibAmp = currentRpm > 40 ? 0.0012 + (currentRpm / 6300) * 0.0014 : 0;
    const eBob = allowIdleHover ? engineExplodeVal * 0.012 : 0;
    const hideDressForCadCutaway =
      !proceduralCoreVisible && (engineExplodeVal > 0.12 || state.bodyXray > 0.55 || currentRpm > 40);

    oemDressGroup.position.set(
      ENGINE_X + Math.sin(elapsed * 48) * vibAmp,
      (proceduralCoreVisible ? engineExplodeVal * 0.62 : 0) + Math.cos(elapsed * 96) * (vibAmp * 0.5),
      ENGINE_Z + (proceduralCoreVisible ? engineExplodeVal * 0.10 : 0),
    );

    // Sculpted 16V Acoustic Engine Cover animation
    if (proceduralCoreVisible && engineExplodeVal > 0.08) {
      removableCoverGroup.visible = true;
      removableCoverGroup.position.set(
        0,
        0.176 + engineExplodeVal * 0.88 + Math.sin(elapsed * 1.6 + 0.2) * eBob,
        -0.015 + engineExplodeVal * -0.10,
      );
      removableCoverGroup.rotation.x = engineExplodeVal * 0.08;
    } else if (!proceduralCoreVisible && (engineExplodeVal > 0.08 || hideDressForCadCutaway)) {
      // Lift cover smoothly up & hide so 211-piece CAD engine internals & cutaway shine unobstructed!
      removableCoverGroup.visible = false;
    } else {
      removableCoverGroup.position.set(0, 0.176 + coverLift * 0.24, -0.015 + coverLift * 0.06);
      removableCoverGroup.rotation.x = coverLift * 0.22;
      removableCoverGroup.visible = coverLift < 0.42;
    }

    // 4-Runner Sweeping Intake Manifold & Oil Cap & Dipstick visibility/teardown
    intakeManifoldGroup.visible = !hideDressForCadCutaway;
    oilCapGroup.visible = !hideDressForCadCutaway && coverLift < 0.42;
    dipstickTube.visible = !hideDressForCadCutaway;
    dipstickHandleGroup.visible = !hideDressForCadCutaway;
    beltSystemGroup.visible = proceduralCoreVisible || engineExplodeVal < 0.12;

    if (proceduralCoreVisible) {
      engineBlockGroup.position.set(
        ENGINE_X + Math.sin(elapsed * 48) * vibAmp,
        engineExplodeVal * 0.62 + Math.cos(elapsed * 96) * (vibAmp * 0.6),
        ENGINE_Z + engineExplodeVal * 0.10,
      );

      internals.update(engineExplodeVal, crankAngle, elapsed, allowIdleHover);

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
        -0.375 - engineExplodeVal * 0.30,
        engineExplodeVal * 0.04 + Math.sin(elapsed * 2.0 + 3.0) * eBob,
        0.05,
      );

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
        setTether(8, 0, cy + 0.06, 0.11, 0, intakeManifoldGroup.position.y + 0.08, intakeManifoldGroup.position.z + 0.22);
        setTether(9, 0, cy + 0.04, -0.11, 0, exhaustManifoldGroup.position.y + 0.04, exhaustManifoldGroup.position.z - 0.16);
        setTether(10, -0.22, cy, 0.02, beltSystemGroup.position.x - ENGINE_X, beltSystemGroup.position.y, beltSystemGroup.position.z - ENGINE_Z);
        setTether(11, 0, cy + 0.08, 0.12, fuelRailGroup.position.x, fuelRailGroup.position.y + 0.12, fuelRailGroup.position.z + 0.14);
        tetherGeo.attributes.position.needsUpdate = true;
      }
    } else {
      intakeManifoldGroup.position.set(0, 0, 0);
      beltSystemGroup.position.set(-0.375, 0.0, 0.05);
    }

    // Float surrounding engine-bay subsystems outward radially during Full Car Stark Explode!
    const sBob = allowIdleHover ? starkExplodeVal * 0.015 : 0;
    batteryGroup.position.set(
      0.295 + starkExplodeVal * 0.42,
      0.058 + starkExplodeVal * 0.28 + Math.sin(elapsed * 1.7 + 0.4) * sBob,
      -0.045 + starkExplodeVal * 0.06,
    );
    fuseBoxGroup.position.set(
      0.505 + starkExplodeVal * 0.48,
      0.052 + starkExplodeVal * 0.34 + Math.sin(elapsed * 1.9 + 1.2) * sBob,
      -0.035 - starkExplodeVal * 0.10,
    );
    airboxGroup.position.set(
      0.385 + starkExplodeVal * 0.40,
      0.042 + starkExplodeVal * 0.18 + Math.sin(elapsed * 1.8 + 2.1) * sBob,
      0.215 + starkExplodeVal * 0.34,
    );
    coolantTankGroup.position.set(
      0.145 + starkExplodeVal * 0.26,
      0.068 + starkExplodeVal * 0.26 + Math.sin(elapsed * 2.0 + 2.8) * sBob,
      0.355 + starkExplodeVal * 0.32,
    );
    washerGroup.position.set(
      -0.535 - starkExplodeVal * 0.48,
      0.052 + starkExplodeVal * 0.22 + Math.sin(elapsed * 1.6 + 3.5) * sBob,
      0.345 + starkExplodeVal * 0.22,
    );
    ecuGroup.position.set(
      0.39 + starkExplodeVal * 0.34,
      0.055 + starkExplodeVal * 0.44 + Math.sin(elapsed * 2.1 + 4.0) * sBob,
      -0.25 - starkExplodeVal * 0.16,
    );
    radiatorGroup.position.set(
      0,
      starkExplodeVal * -0.04,
      starkExplodeVal * 0.42,
    );

    // Pull oil dipstick strictly along tube tangent
    const pullDist = dipstickPull * 0.165;
    dipstickHandleGroup.position.set(
      -0.154 + pullDist * 0.08,
      0.078 + pullDist * 0.94,
      0.292 + pullDist * 0.28,
    );

    // Hinged lids & caps
    fuseLidPivot.rotation.z = -fuseLidAngle;
    airboxLidPivot.rotation.z = -airboxLidAngle;
    redBootPivot.rotation.x = -redBootAngle;
    coolantCapPivot.position.y = 0.036 + coolantCapLift * 0.065;
    coolantCapPivot.rotation.y = coolantCapLift * Math.PI * 1.5;

    // Left-side hood prop rod unfolds upward-left cleanly to brace the open hood (exact photo angle!)
    const activeProp = starkExplodeVal > 0.2 ? 0 : propRodAngle;
    propRodPivot.rotation.x = -activeProp;
    propRodPivot.rotation.z = activeProp * 0.28;

    return moving;
  };

  return { group, cadEngineMount, setProceduralCoreVisible, update };
}

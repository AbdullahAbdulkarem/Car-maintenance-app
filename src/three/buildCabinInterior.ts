import * as THREE from 'three';
import { VehicleInteractiveState } from '../domain/accentSpecs';
import { InteractivePartId } from '../domain/interactiveComponents';
import { PerformanceProfile } from '../domain/performanceProfile';
import { dampValue } from '../domain/studioLogic';
import { CarTextureBundle } from './carTextures';

export interface CabinBuildContext {
  textures: CarTextureBundle;
  isSoftwareGl: boolean;
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  registerInteractive: (obj: THREE.Object3D, partId: InteractivePartId) => void;
  sharedMats: {
    matteTrim: THREE.Material;
    glossBlack: THREE.Material;
    aluminum: THREE.Material;
    chrome: THREE.Material;
    dashCharcoal: THREE.Material;
    seatCloth: THREE.Material;
    bolsterCloth: THREE.Material;
    carpet: THREE.Material;
    headliner: THREE.Material;
  };
}

export interface CabinHandle {
  group: THREE.Group;
  steeringWheelPivot: THREE.Group;
  applyQuality: (profile: PerformanceProfile) => void;
  update: (state: VehicleInteractiveState, dt: number, elapsed: number) => boolean;
}

/**
 * Builds the hyper-detailed, fully wired, fully interactable 2020 Hyundai Accent SE cabin interior:
 * live-needle instrument cluster, swappable 5" touchscreen, USB-cabled phone tray, tri-dial HVAC,
 * column stalks & turning flip-key, tilting P-R-N-D shifter, handbrake, hinged glovebox with manual,
 * animated pedals + under-dash harness, folding sun visors, seatbelts, and real interior dome light.
 */
export function buildHyperCabinInterior(ctx: CabinBuildContext): CabinHandle {
  const group = new THREE.Group();
  group.name = 'AccentSECabinInterior';

  const { trackGeo, trackMat, registerInteractive, sharedMats, textures, isSoftwareGl } = ctx;

  const iTex = textures.internals;

  // Specialized textured cabin materials
  const silverTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: iTex.honedSteelAlbedo,
      bumpMap: textures.brushedMetalBump,
      bumpScale: 0.004,
      metalness: 0.78,
      roughness: 0.26,
    }),
  );
  const redAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: new THREE.Color(0xff2e2e),
      emissiveIntensity: 1.4,
      roughness: 0.2,
    }),
  );
  const blueBacklightMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 1.3,
      roughness: 0.2,
    }),
  );
  const domeLensMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff8e6,
      emissive: new THREE.Color(0xffe8b6),
      emissiveIntensity: 1.6,
      roughness: 0.22,
    }),
  );
  const manualCoverMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: iTex.ownersManualAlbedo,
      roughness: 0.58,
      metalness: 0.05,
    }),
  );
  const mirrorGlassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe6eef6, metalness: 0.96, roughness: 0.06 }),
  );
  const beltWebbingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: iTex.seatbeltWeaveAlbedo,
      bumpMap: iTex.seatbeltWeaveBump,
      bumpScale: 0.009,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );
  const rubberTreadMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: iTex.moldedPlasticAlbedo,
      bumpMap: iTex.rubberMatTreadBump,
      bumpScale: 0.012,
      roughness: 0.86,
      metalness: 0.04,
    }),
  );
  const buckleRedMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc81e1e, roughness: 0.35, metalness: 0.08 }),
  );

  // =========================================================================
  // 1. CABIN FLOOR CARPET, FOOTWELL MATS & SCULPTED DASHBOARD ARCHITECTURE
  // =========================================================================
  const cabinFloor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.44, 0.04, 1.74)), sharedMats.carpet);
  cabinFloor.position.set(0, 0.30, -0.08);
  group.add(cabinFloor);

  // Front sculpted all-weather ribbed rubber floor mats
  for (const fx of [-0.36, 0.36]) {
    const floorMat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.01, 0.56)), rubberTreadMat);
    floorMat.position.set(fx, 0.326, 0.38);
    group.add(floorMat);
  }

  // Multi-tiered charcoal dashboard upper pad & lower knee bolsters
  const dashUpper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.42, 0.16, 0.44)), sharedMats.dashCharcoal);
  dashUpper.position.set(0, 0.88, 0.62);
  group.add(dashUpper);

  const dashLower = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.40, 0.20, 0.34)), sharedMats.dashCharcoal);
  dashLower.position.set(0, 0.72, 0.65);
  group.add(dashLower);

  // Sculpted silver horizontal Accent SE dashboard spear trim
  const dashSpear = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.36, 0.018, 0.02)), silverTrimMat);
  dashSpear.position.set(0, 0.82, 0.415);
  group.add(dashSpear);

  // 4 Detailed Louvered HVAC Air Vents (outer driver/passenger + twin center stack vents)
  const buildAirVent = (x: number, y: number, z: number, w: number, h: number, rotY = 0) => {
    const vGroup = new THREE.Group();
    vGroup.position.set(x, y, z);
    vGroup.rotation.y = rotY;
    const frame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, 0.024)), silverTrimMat);
    vGroup.add(frame);
    const cavity = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w - 0.014, h - 0.014, 0.026)), sharedMats.matteTrim);
    vGroup.add(cavity);
    for (let s = -2; s <= 2; s++) {
      const slat = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w - 0.018, 0.004, 0.028)), sharedMats.dashCharcoal);
      slat.position.y = s * ((h - 0.024) / 5);
      vGroup.add(slat);
    }
    const tab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.014, 0.012, 0.032)), silverTrimMat);
    vGroup.add(tab);
    group.add(vGroup);
  };
  buildAirVent(0.60, 0.85, 0.415, 0.11, 0.075, -0.18);
  buildAirVent(-0.60, 0.85, 0.415, 0.11, 0.075, 0.18);
  buildAirVent(0.185, 0.885, 0.405, 0.068, 0.11, -0.06);
  buildAirVent(-0.185, 0.885, 0.405, 0.068, 0.11, 0.06);

  // =========================================================================
  // 2. LIVE-NEEDLE ANALOG INSTRUMENT CLUSTER (TACH + SPEEDO + 3.5" LCD)
  // =========================================================================
  const clusterGroup = new THREE.Group();
  clusterGroup.position.set(0.36, 0.945, 0.56);
  group.add(clusterGroup);

  const binnacleHood = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.40, 0.15, 0.20)), sharedMats.dashCharcoal);
  binnacleHood.position.set(0, 0.01, 0.03);
  clusterGroup.add(binnacleHood);

  const gaugeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.gaugeCluster,
      emissive: new THREE.Color(0x93c5fd),
      emissiveMap: textures.gaugeCluster,
      emissiveIntensity: 0.45,
      roughness: 0.22,
    }),
  );
  const gaugeFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.33, 0.116)), gaugeMat);
  gaugeFace.position.set(0, 0.0, -0.072);
  gaugeFace.rotation.y = Math.PI;
  clusterGroup.add(gaugeFace);

  // Chrome gauge bezel rings around Tachometer & Speedometer
  for (const gx of [0.098, -0.098]) {
    const bezel = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.044, 0.0035, 10, 28)), silverTrimMat);
    bezel.position.set(gx, 0.0, -0.074);
    clusterGroup.add(bezel);
  }

  // Physical 3D Illuminated Red Tachometer & Speedometer Needles!
  const makeNeedle = (x: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.0, -0.076);
    const cap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.006, 12)), sharedMats.glossBlack);
    cap.rotation.x = Math.PI / 2;
    pivot.add(cap);
    const pointer = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.003, 0.036, 0.002)), redAccentMat);
    pointer.position.y = 0.016;
    pivot.add(pointer);
    clusterGroup.add(pivot);
    return pivot;
  };
  // Note: viewing from rear (-Z looking toward +Z), left dial is +X (Tach), right dial is -X (Speedo)
  const tachNeedlePivot = makeNeedle(0.098);
  const speedoNeedlePivot = makeNeedle(-0.098);
  registerInteractive(clusterGroup, 'gauge-cluster');

  // =========================================================================
  // 3. INTERACTIVE 5-INCH TOUCHSCREEN + TACTILE KNOBS + TRI-DIAL HVAC + USB CABLE
  // =========================================================================
  const centerStackGroup = new THREE.Group();
  centerStackGroup.position.set(0, 0.77, 0.445);
  centerStackGroup.rotation.x = -0.18;
  group.add(centerStackGroup);

  const stackBezel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.31, 0.44, 0.13)), sharedMats.glossBlack);
  centerStackGroup.add(stackBezel);

  // Interactive 2022 GCC Floating 8-inch Color Touchscreen (swaps texture live on click!)
  const screenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.infotainmentScreens.home,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: textures.infotainmentScreens.home,
      emissiveIntensity: 0.48,
      roughness: 0.1,
    }),
  );
  const screenGroup = new THREE.Group();
  centerStackGroup.add(screenGroup);

  // Floating gloss-black tablet bezel rising cleanly proud of the center air vents (exact 2022 Panel 2!)
  const floatingHousing = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.285, 0.175, 0.028)),
    sharedMats.glossBlack,
  );
  floatingHousing.position.set(0, 0.132, -0.068);
  screenGroup.add(floatingHousing);

  const screenMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.252, 0.146)), screenMat);
  screenMesh.position.set(0, 0.132, -0.083);
  screenMesh.rotation.y = Math.PI;
  screenGroup.add(screenMesh);

  // Sleek silver shortcut & rotary control bar beneath the floating 8" display
  const shortcutBar = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.265, 0.022, 0.012)),
    silverTrimMat,
  );
  shortcutBar.position.set(0, 0.036, -0.069);
  screenGroup.add(shortcutBar);

  for (const kx of [-0.118, 0.118]) {
    const knob = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.011, 0.012, 0.018, 16)), silverTrimMat);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(kx, 0.036, -0.074);
    screenGroup.add(knob);
  }
  // Red Hazard Triangle Switch right below infotainment
  const hazardBtn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.026, 0.016, 0.012)), redAccentMat);
  hazardBtn.position.set(0, 0.036, -0.075);
  screenGroup.add(hazardBtn);
  registerInteractive(screenGroup, 'infotainment-screen');

  // Tri-Dial HVAC Climate Control Panel
  const hvacGroup = new THREE.Group();
  centerStackGroup.add(hvacGroup);
  for (let d = 0; d < 3; d++) {
    const dx = -0.08 + d * 0.08;
    const dial = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.022, 0.024, 0.024, 20)), silverTrimMat);
    dial.rotation.x = Math.PI / 2;
    dial.position.set(dx, -0.032, -0.072);
    hvacGroup.add(dial);
    const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.025, 0.0022, 8, 20)), blueBacklightMat);
    ring.position.set(dx, -0.032, -0.067);
    hvacGroup.add(ring);
  }
  // A/C, Recirculate & Rear Defogger glowing tactile push buttons
  for (const bx of [-0.06, 0, 0.06]) {
    const acBtn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.042, 0.016, 0.01)), sharedMats.dashCharcoal);
    acBtn.position.set(bx, -0.085, -0.068);
    hvacGroup.add(acBtn);
    const led = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.014, 0.004, 0.004)), blueBacklightMat);
    led.position.set(bx, -0.085, -0.074);
    hvacGroup.add(led);
  }
  registerInteractive(hvacGroup, 'climate-controls');

  // Recessed Lower Connectivity Tray: 12V Socket + USB Port + Smartphone + Curved USB Charging Cable!
  const trayBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.085, 0.09)), sharedMats.matteTrim);
  trayBack.position.set(0, -0.155, -0.03);
  centerStackGroup.add(trayBack);
  const usbPort = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.022, 0.014, 0.01)), silverTrimMat);
  usbPort.position.set(-0.045, -0.135, -0.072);
  centerStackGroup.add(usbPort);
  const power12v = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.013, 0.013, 0.01, 14)), sharedMats.glossBlack);
  power12v.rotation.x = Math.PI / 2;
  power12v.position.set(0.052, -0.135, -0.072);
  centerStackGroup.add(power12v);

  // Smartphone resting in tray + coiled USB cable plugged straight into USB port!
  const phone = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.072, 0.008, 0.135)), sharedMats.glossBlack);
  phone.position.set(0.02, -0.188, -0.085);
  phone.rotation.y = 0.14;
  centerStackGroup.add(phone);
  const usbCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.045, -0.135, -0.076),
    new THREE.Vector3(-0.055, -0.165, -0.115),
    new THREE.Vector3(-0.025, -0.186, -0.145),
    new THREE.Vector3(0.015, -0.186, -0.148),
  ]);
  const usbCable = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(usbCurve, 18, 0.0032, 6, false)), sharedMats.matteTrim);
  centerStackGroup.add(usbCable);

  // =========================================================================
  // 4. INTERACTIVE STEERING WHEEL, COLUMN STALKS & TURNING KEY IGNITION
  // =========================================================================
  const columnShroud = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.052, 0.062, 0.24, 16)), sharedMats.dashCharcoal);
  columnShroud.rotation.x = Math.PI / 2 - 0.34;
  columnShroud.position.set(0.36, 0.85, 0.44);
  group.add(columnShroud);

  // Left Headlight Stalk & Right Windshield Wiper Stalk
  const leftStalk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.007, 0.009, 0.14, 10)), sharedMats.matteTrim);
  leftStalk.rotation.z = Math.PI / 2 - 0.18;
  leftStalk.position.set(0.46, 0.885, 0.40);
  group.add(leftStalk);

  const rightStalk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.007, 0.009, 0.14, 10)), sharedMats.matteTrim);
  rightStalk.rotation.z = Math.PI / 2 + 0.18;
  rightStalk.position.set(0.26, 0.885, 0.40);
  group.add(rightStalk);

  // Interactive Key Ignition Cylinder & Hyundai Flip-Key Fob (physically turns when engine starts!)
  const ignitionPivot = new THREE.Group();
  ignitionPivot.position.set(0.295, 0.84, 0.43);
  ignitionPivot.rotation.y = Math.PI / 2;
  group.add(ignitionPivot);
  const ignRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.016, 0.0035, 8, 18)), silverTrimMat);
  ignitionPivot.add(ignRing);
  const keyBlade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.006, 0.012, 0.032)), silverTrimMat);
  keyBlade.position.z = 0.016;
  ignitionPivot.add(keyBlade);
  const keyFob = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.016, 0.032, 0.054)), sharedMats.glossBlack);
  keyFob.position.z = 0.052;
  ignitionPivot.add(keyFob);
  registerInteractive(ignitionPivot, 'ignition-start');

  // 3-Spoke Multifunction Steering Wheel
  const steeringWheelPivot = new THREE.Group();
  steeringWheelPivot.position.set(0.36, 0.88, 0.34);
  steeringWheelPivot.rotation.x = 0.38;
  group.add(steeringWheelPivot);

  const wheelRim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.162, 0.018, 16, 40)), sharedMats.dashCharcoal);
  steeringWheelPivot.add(wheelRim);
  const wheelHub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.056, 0.06, 0.04, 22)), sharedMats.dashCharcoal);
  wheelHub.rotation.x = Math.PI / 2;
  steeringWheelPivot.add(wheelHub);
  const wheelEmblem = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.019, 0.003, 8, 20)), sharedMats.chrome);
  wheelEmblem.scale.set(1.2, 0.65, 1);
  wheelEmblem.position.z = -0.022;
  steeringWheelPivot.add(wheelEmblem);

  const spokeH = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.295, 0.032, 0.018)), silverTrimMat);
  steeringWheelPivot.add(spokeH);
  const spokeB = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.038, 0.148, 0.018)), silverTrimMat);
  spokeB.position.y = -0.072;
  steeringWheelPivot.add(spokeB);

  // Audio/Bluetooth & Cruise Control thumb switch pods on horizontal spokes
  for (const sx of [-0.095, 0.095]) {
    const pod = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.044, 0.026, 0.022)), sharedMats.glossBlack);
    pod.position.set(sx, 0, -0.004);
    steeringWheelPivot.add(pod);
  }
  registerInteractive(steeringWheelPivot, 'steering-wheel');

  // =========================================================================
  // 5. CENTER CONSOLE: TILTING P-R-N-D SHIFTER, CUPHOLDERS & HANDBRAKE LEVER
  // =========================================================================
  const consoleTunnel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.22, 1.12)), sharedMats.dashCharcoal);
  consoleTunnel.position.set(0, 0.43, -0.04);
  group.add(consoleTunnel);

  const consoleTopPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.21, 0.014, 0.44)), sharedMats.glossBlack);
  consoleTopPlate.position.set(0, 0.545, 0.18);
  group.add(consoleTopPlate);

  // Illuminated P-R-N-D Shift Gate Indicators
  const gearLedMats: Record<VehicleInteractiveState['gearPosition'], THREE.MeshStandardMaterial> = {
    P: trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: new THREE.Color(0x38bdf8), emissiveIntensity: 1.5 })),
    R: trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: new THREE.Color(0xef4444), emissiveIntensity: 0.1 })),
    N: trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: new THREE.Color(0xfacc15), emissiveIntensity: 0.1 })),
    D: trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: new THREE.Color(0x4ade80), emissiveIntensity: 0.1 })),
  };
  (['P', 'R', 'N', 'D'] as const).forEach((g, idx) => {
    const led = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.014, 0.006, 0.014)), gearLedMats[g]);
    led.position.set(0.056, 0.553, 0.27 - idx * 0.032);
    group.add(led);
  });

  // Pivoting Gear Shifter with Leatherette Boot & Ergonomic Knob
  const shifterPivot = new THREE.Group();
  shifterPivot.position.set(0, 0.55, 0.22);
  group.add(shifterPivot);

  const shiftBoot = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.048, 0.09, 14)), sharedMats.matteTrim);
  shiftBoot.position.y = 0.042;
  shifterPivot.add(shiftBoot);
  const shiftShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.012, 0.015, 0.11, 12)), silverTrimMat);
  shiftShaft.position.y = 0.075;
  shifterPivot.add(shiftShaft);
  const shiftKnob = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.022, 0.036, 8, 12)), sharedMats.glossBlack);
  shiftKnob.position.y = 0.135;
  shifterPivot.add(shiftKnob);
  const shiftThumbBtn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.018, 0.022, 0.014)), sharedMats.chrome);
  shiftThumbBtn.position.set(0, 0.135, 0.022);
  shifterPivot.add(shiftThumbBtn);
  registerInteractive(shifterPivot, 'gear-shifter');

  // Twin Recessed Cupholders with Brushed Silver Trim Rings
  for (const cz of [-0.01, -0.105]) {
    const cupWell = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.038, 0.034, 0.05, 20)), sharedMats.matteTrim);
    cupWell.position.set(0.025, 0.528, cz);
    group.add(cupWell);
    const cupRing = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.039, 0.003, 8, 22)), silverTrimMat);
    cupRing.rotation.x = Math.PI / 2;
    cupRing.position.set(0.025, 0.548, cz);
    group.add(cupRing);
  }

  // Pivoting Mechanical Handbrake Lever with Chrome Release Button
  const handbrakePivot = new THREE.Group();
  handbrakePivot.position.set(-0.068, 0.545, -0.13);
  group.add(handbrakePivot);
  const hbArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.028, 0.034, 0.22)), sharedMats.matteTrim);
  hbArm.position.set(0, 0.018, 0.105);
  handbrakePivot.add(hbArm);
  const hbBtn = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.009, 0.009, 0.018, 12)), sharedMats.chrome);
  hbBtn.rotation.x = Math.PI / 2;
  hbBtn.position.set(0, 0.018, 0.22);
  handbrakePivot.add(hbBtn);
  registerInteractive(handbrakePivot, 'handbrake-lever');

  // Padded Center Armrest Lid
  const armrestLid = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.065, 0.34)), sharedMats.bolsterCloth);
  armrestLid.position.set(0, 0.59, -0.38);
  group.add(armrestLid);

  // =========================================================================
  // 6. INTERACTIVE HINGED PASSENGER GLOVEBOX (WITH OWNER'S MANUAL INSIDE!)
  // =========================================================================
  const gloveboxBin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.40, 0.16, 0.18)), sharedMats.matteTrim);
  gloveboxBin.position.set(-0.42, 0.69, 0.56);
  group.add(gloveboxBin);

  const gloveboxPivot = new THREE.Group();
  gloveboxPivot.position.set(-0.42, 0.61, 0.47);
  group.add(gloveboxPivot);

  const gloveboxDoor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.41, 0.175, 0.026)), sharedMats.dashCharcoal);
  gloveboxDoor.position.set(0, 0.088, 0);
  gloveboxPivot.add(gloveboxDoor);
  const gloveboxLatch = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.075, 0.018, 0.014)), silverTrimMat);
  gloveboxLatch.position.set(0.11, 0.145, -0.015);
  gloveboxPivot.add(gloveboxLatch);

  // 2020 Hyundai Accent Owner's Manual tucked inside the glovebox door!
  const manualBook = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.115, 0.028)), manualCoverMat);
  manualBook.position.set(-0.02, 0.075, 0.048);
  gloveboxPivot.add(manualBook);
  registerInteractive(gloveboxPivot, 'glovebox');

  // =========================================================================
  // 7. FOOTWELL PEDAL CLUSTER, STEERING SHAFT & UNDER-DASH WIRING HARNESS
  // =========================================================================
  const pedalGroup = new THREE.Group();
  pedalGroup.position.set(0.36, 0.44, 0.66);
  group.add(pedalGroup);

  // Steering intermediate column shaft & universal joint
  const steerShaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.36, 12)), silverTrimMat);
  steerShaft.rotation.x = 0.68;
  steerShaft.position.set(0, 0.22, -0.04);
  pedalGroup.add(steerShaft);

  // Under-dash OBD-II diagnostic port & multi-wire harness bundle
  const obdPort = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.042, 0.022, 0.024)), sharedMats.matteTrim);
  obdPort.position.set(0.16, 0.20, -0.10);
  pedalGroup.add(obdPort);
  const dashLoomCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.22, 0.22, -0.08),
    new THREE.Vector3(0.06, 0.24, -0.02),
    new THREE.Vector3(-0.14, 0.22, -0.04),
  ]);
  const dashLoom = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(dashLoomCurve, 14, 0.0085, 6, false)), sharedMats.matteTrim);
  pedalGroup.add(dashLoom);

  // Left Dead Pedal Footrest (ribbed rubber tread)
  const deadPedal = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.07, 0.14, 0.02)), rubberTreadMat);
  deadPedal.position.set(0.19, -0.02, 0.02);
  deadPedal.rotation.x = -0.55;
  pedalGroup.add(deadPedal);

  // Wide Ribbed Rubber Brake Pedal + Brushed Steel Lever Arm
  const brakeArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.018, 0.18, 0.014)), silverTrimMat);
  brakeArm.position.set(0.02, 0.08, 0.01);
  pedalGroup.add(brakeArm);
  const brakePad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.062, 0.018)), rubberTreadMat);
  brakePad.position.set(0.02, -0.01, -0.005);
  brakePad.rotation.x = -0.32;
  pedalGroup.add(brakePad);

  // Drive-by-Wire Pivoting Accelerator Pedal (ribbed tread, depresses when revving engine!)
  const accelPivot = new THREE.Group();
  accelPivot.position.set(-0.10, 0.16, 0.04);
  pedalGroup.add(accelPivot);
  const accelArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.014, 0.16, 0.012)), silverTrimMat);
  accelArm.position.set(0, -0.08, -0.01);
  accelPivot.add(accelArm);
  const accelPad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.046, 0.115, 0.014)), rubberTreadMat);
  accelPad.position.set(0, -0.15, -0.025);
  accelPad.rotation.x = -0.45;
  accelPivot.add(accelPad);
  registerInteractive(pedalGroup, 'pedal-cluster');

  // =========================================================================
  // 8. OVERHEAD DOME LIGHT CONSOLE + REAL INTERIOR POINT LIGHT + SUN VISORS
  // =========================================================================
  const domeGroup = new THREE.Group();
  domeGroup.position.set(0, 1.372, 0.10);
  group.add(domeGroup);

  const domeHousing = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.20, 0.024, 0.15)), sharedMats.headliner);
  domeGroup.add(domeHousing);
  for (const lx of [-0.048, 0.048]) {
    const lens = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.064, 0.008, 0.056)), domeLensMat);
    lens.position.set(lx, -0.013, 0.02);
    domeGroup.add(lens);
  }
  registerInteractive(domeGroup, 'dome-light');

  // Real warm interior cabin illumination lights (makes inspecting the dash, screen, USB cable & pedals crisp!)
  const cabinLight = new THREE.PointLight(0xffeed4, isSoftwareGl ? 2.4 : 3.0, 3.4, 1.4);
  cabinLight.position.set(0, 1.28, 0.16);
  group.add(cabinLight);

  const dashFillLight = new THREE.PointLight(0xeef5ff, isSoftwareGl ? 1.15 : 1.35, 2.4, 1.5);
  dashFillLight.position.set(0.18, 0.98, 0.22);
  group.add(dashFillLight);

  // Rearview Mirror mounted on windshield header
  const innerMirror = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.195, 0.05, 0.024)), sharedMats.matteTrim);
  innerMirror.position.set(0, 1.275, 0.36);
  group.add(innerMirror);
  const innerMirrorFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.182, 0.04)), mirrorGlassMat);
  innerMirrorFace.position.set(0, 1.275, 0.347);
  innerMirrorFace.rotation.y = Math.PI;
  group.add(innerMirrorFace);

  // Dual Hinged Cloth Sun Visors with Vanity Mirror!
  const visorPivots: THREE.Group[] = [];
  for (const side of [-1, 1] as const) {
    const vPivot = new THREE.Group();
    vPivot.position.set(side * 0.34, 1.355, 0.28);
    group.add(vPivot);

    const visorBoard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.016, 0.14)), sharedMats.headliner);
    visorBoard.position.set(0, 0, -0.07);
    vPivot.add(visorBoard);

    const vanityMirror = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.14, 0.072)), mirrorGlassMat);
    vanityMirror.rotation.x = -Math.PI / 2;
    vanityMirror.position.set(0, 0.009, -0.07);
    vPivot.add(vanityMirror);

    registerInteractive(vPivot, 'sun-visors');
    visorPivots.push(vPivot);
  }

  // =========================================================================
  // 9. CONTOURED FRONT BUCKET SEATS, B-PILLAR SEATBELTS & 60/40 REAR BENCH
  // =========================================================================
  const buildFrontSeat = (xPos: number, side: 1 | -1) => {
    const seat = new THREE.Group();
    seat.position.set(xPos, 0.44, -0.08);
    group.add(seat);

    const cushion = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 0.10, 0.46)), sharedMats.seatCloth);
    seat.add(cushion);

    for (const bx of [-0.20, 0.20]) {
      const bolster = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.042, 0.36, 6, 10)), sharedMats.bolsterCloth);
      bolster.rotation.x = Math.PI / 2;
      bolster.position.set(bx, 0.03, 0);
      seat.add(bolster);
    }

    const back = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.44, 0.54, 0.11)), sharedMats.seatCloth);
    back.position.set(0, 0.29, -0.21);
    back.rotation.x = -0.22;
    seat.add(back);

    for (const bx of [-0.20, 0.20]) {
      const bBack = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.044, 0.42, 6, 10)), sharedMats.bolsterCloth);
      bBack.position.set(bx, 0.28, -0.19);
      bBack.rotation.x = -0.22;
      seat.add(bBack);
    }

    // Twin chrome headrest posts + contoured headrest
    for (const px of [-0.065, 0.065]) {
      const post = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.09, 10)), silverTrimMat);
      post.position.set(px, 0.59, -0.27);
      seat.add(post);
    }
    const headrest = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.068, 0.09, 8, 12)), sharedMats.bolsterCloth);
    headrest.rotation.z = Math.PI / 2;
    headrest.position.set(0, 0.65, -0.28);
    seat.add(headrest);

    // Seatbelt buckle with red release button beside center console
    const buckle = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.032, 0.055, 0.028)), sharedMats.matteTrim);
    buckle.position.set(-side * 0.24, 0.08, -0.05);
    seat.add(buckle);
    const buckleBtn = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.022, 0.016, 0.022)), buckleRedMat);
    buckleBtn.position.set(-side * 0.24, 0.112, -0.05);
    seat.add(buckleBtn);

    // Woven B-pillar seatbelt strap running cleanly from upper pillar anchor down to sill retractor
    const strap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.006, 0.78, 0.044)), beltWebbingMat);
    strap.position.set(side * 0.71, 0.85, -0.22);
    strap.rotation.z = side * 0.16;
    group.add(strap);
  };
  buildFrontSeat(0.36, 1);
  buildFrontSeat(-0.36, -1);

  // 60/40 Split-Folding Rear Bench Seat
  const rearCushion = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.22, 0.12, 0.44)), sharedMats.seatCloth);
  rearCushion.position.set(0, 0.47, -0.82);
  group.add(rearCushion);

  const rearBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.22, 0.50, 0.13)), sharedMats.seatCloth);
  rearBack.position.set(0, 0.74, -1.03);
  rearBack.rotation.x = -0.24;
  group.add(rearBack);

  for (const hx of [-0.40, 0, 0.40]) {
    const rh = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.056, 0.09, 6, 10)), sharedMats.bolsterCloth);
    rh.rotation.z = Math.PI / 2;
    rh.position.set(hx, 1.03, -1.08);
    group.add(rh);
  }

  // =========================================================================
  // 10. LIVE CABIN KINEMATICS (NEEDLES, SHIFTER, GLOVEBOX, VISORS, PEDALS, SCREEN)
  // =========================================================================
  let gloveboxAngle = 0;
  let visorAngle = 0;
  let handbrakeAngle = 0.46;
  let shifterTilt = -0.22;
  let keyTurnAngle = 0;
  let accelDepress = 0;
  let tachRpm = 0;
  let speedMph = 0;
  let activeScreenMode: VehicleInteractiveState['infotainmentMode'] = 'home';

  const GEAR_TILT_MAP: Record<VehicleInteractiveState['gearPosition'], number> = {
    P: -0.22,
    R: -0.07,
    N: 0.08,
    D: 0.24,
  };

  const update = (state: VehicleInteractiveState, dt: number, _elapsed: number): boolean => {
    let moving = false;

    // Swap live 5" infotainment display texture whenever mode changes
    if (state.infotainmentMode !== activeScreenMode) {
      activeScreenMode = state.infotainmentMode;
      const nextTex = textures.infotainmentScreens[activeScreenMode];
      screenMat.map = nextTex;
      screenMat.emissiveMap = nextTex;
      screenMat.needsUpdate = true;
    }

    const targetGlove = state.gloveboxOpen ? 1.15 : 0;
    const targetVisor = state.sunVisorsDown ? -1.42 : 0;
    const targetHb = state.handbrakeUp ? 0.46 : 0.06;
    const targetShift = GEAR_TILT_MAP[state.gearPosition];
    const targetKey = state.engineRunning ? 1.05 : 0;
    const targetRpm = state.engineRunning ? Math.max(780, state.engineRpmTarget) : 0;
    const targetAccel = state.engineRunning && state.engineRpmTarget > 1500 ? 0.42 : 0;
    const targetSpeed = state.wheelSpin ? 48 : 0;

    gloveboxAngle = dampValue(gloveboxAngle, targetGlove, 8.0, dt);
    visorAngle = dampValue(visorAngle, targetVisor, 8.0, dt);
    handbrakeAngle = dampValue(handbrakeAngle, targetHb, 9.0, dt);
    shifterTilt = dampValue(shifterTilt, targetShift, 10.0, dt);
    keyTurnAngle = dampValue(keyTurnAngle, targetKey, 10.0, dt);
    accelDepress = dampValue(accelDepress, targetAccel, 9.0, dt);
    tachRpm = dampValue(tachRpm, targetRpm, 5.5, dt);
    speedMph = dampValue(speedMph, targetSpeed, 3.5, dt);

    if (
      Math.abs(gloveboxAngle - targetGlove) > 0.002 ||
      Math.abs(visorAngle - targetVisor) > 0.002 ||
      Math.abs(handbrakeAngle - targetHb) > 0.002 ||
      Math.abs(shifterTilt - targetShift) > 0.002 ||
      Math.abs(keyTurnAngle - targetKey) > 0.002 ||
      Math.abs(accelDepress - targetAccel) > 0.002 ||
      Math.abs(tachRpm - targetRpm) > 8 ||
      Math.abs(speedMph - targetSpeed) > 0.4
    ) {
      moving = true;
    }

    gloveboxPivot.rotation.x = -gloveboxAngle;
    for (const vp of visorPivots) {
      vp.rotation.x = visorAngle;
    }
    handbrakePivot.rotation.x = -handbrakeAngle;
    shifterPivot.rotation.x = shifterTilt;
    ignitionPivot.rotation.z = keyTurnAngle;
    accelPivot.rotation.x = accelDepress;

    // Live analog tachometer (0..8000 RPM) & speedometer (0..140 MPH) needle rotation
    const tachNorm = THREE.MathUtils.clamp(tachRpm / 8000, 0, 1);
    const speedNorm = THREE.MathUtils.clamp(speedMph / 140, 0, 1);
    tachNeedlePivot.rotation.z = 2.25 - tachNorm * 4.5;
    speedoNeedlePivot.rotation.z = 2.25 - speedNorm * 4.5;

    // Illuminated P-R-N-D gate indicators
    (['P', 'R', 'N', 'D'] as const).forEach((g) => {
      gearLedMats[g].emissiveIntensity = state.gearPosition === g ? 2.2 : 0.12;
    });

    // Overhead dome light & interior PointLight (disabled on Fast mobile mode to save 2 dynamic lights!)
    domeLensMat.emissiveIntensity = state.domeLightOn ? 1.8 : 0.05;
    cabinLight.intensity = pointLightsEnabled
      ? state.domeLightOn
        ? isSoftwareGl
          ? 1.85
          : 2.45
        : 0.15
      : 0;

    // Instrument cluster backlighting intensifies when ignition is ON
    gaugeMat.emissiveIntensity = state.engineRunning ? 0.85 : 0.35;

    return moving;
  };

  let pointLightsEnabled = true;
  const applyQuality = (profile: PerformanceProfile) => {
    pointLightsEnabled = profile.cabinPointLights;
    cabinLight.visible = pointLightsEnabled;
    dashFillLight.visible = pointLightsEnabled;
    dashFillLight.intensity = pointLightsEnabled ? (isSoftwareGl ? 1.15 : 1.35) : 0;
  };

  return { group, steeringWheelPivot, applyQuality, update };
}

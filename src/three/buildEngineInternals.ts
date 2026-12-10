import * as THREE from 'three';
import { InteractivePartId } from '../domain/interactiveComponents';
import { createBeveledBoxGeometry, createHelicalSpringGeometry } from './cadHelpers';
import { CarTextureBundle } from './carTextures';

export interface EngineInternalsDeps {
  textures: CarTextureBundle;
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  registerInteractive: (obj: THREE.Object3D, partId: InteractivePartId) => void;
  mats: {
    castAlum: THREE.Material;
    brushedSteel: THREE.Material;
    darkSteel: THREE.Material;
    matteTrim: THREE.Material;
    copper: THREE.Material;
    brass: THREE.Material;
  };
}

export interface EngineInternalsHandle {
  /** Container mounted inside engineBlockGroup */
  group: THREE.Group;
  /** Individual floating Stark teardown layers */
  layers: {
    valveCover: THREE.Group;
    camshafts: THREE.Group;
    cylinderHead: THREE.Group;
    pistonsRods: THREE.Group;
    blockCore: THREE.Group;
    crankshaft: THREE.Group;
    oilSump: THREE.Group;
  };
  /** Update internal motion (spinning cams, crankshaft, reciprocating pistons & Stark explode spread) */
  update: (
    explodeFactor: number,
    crankAngle: number,
    elapsed: number,
    allowIdleHover: boolean,
  ) => void;
}

/** Creates an authentic eccentric teardrop camshaft lobe geometry (rounded heel + lift nose) */
function createCamLobeGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const rBase = 0.0115;
  const noseY = 0.022;
  const rNose = 0.0068;

  shape.absarc(0, 0, rBase, Math.PI * 0.85, Math.PI * 2.15, false);
  shape.absarc(0, noseY, rNose, -Math.PI * 0.15, Math.PI * 1.15, false);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.0014,
    bevelSize: 0.0012,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.translate(0, 0, -0.006);
  geo.rotateY(Math.PI / 2);
  return geo;
}

/** Creates an authentic scalloped forged-steel crankshaft counterweight web */
function createCrankWebGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.016, 0.030);
  shape.quadraticCurveTo(0, 0.036, 0.016, 0.030);
  shape.lineTo(0.025, -0.012);
  shape.absarc(0, -0.014, 0.027, 0.08, Math.PI - 0.08, true);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.011,
    bevelEnabled: true,
    bevelThickness: 0.0012,
    bevelSize: 0.001,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.translate(0, 0, -0.0055);
  geo.rotateY(Math.PI / 2);
  return geo;
}

export function buildSmartstreamEngineInternals(deps: EngineInternalsDeps): EngineInternalsHandle {
  const { textures, trackGeo, trackMat, registerInteractive, mats } = deps;
  const tex = textures.internals;
  const group = new THREE.Group();
  group.name = 'SmartstreamG16Internals';

  // =========================================================================
  // REALISTIC TEXTURED PBR MATERIALS FOR EVERY INTERNAL ENGINE COMPONENT
  // =========================================================================
  const castAlumRibbedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc2cbd6,
      map: tex.castAlumAlbedo,
      roughnessMap: tex.castAlumRoughness,
      bumpMap: tex.transaxleRibbedBump,
      bumpScale: 0.016,
      metalness: 0.78,
      roughness: 0.48,
      envMapIntensity: 1.15,
    }),
  );

  const headDeckMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6edf5,
      map: tex.cylinderHeadDeckAlbedo,
      bumpMap: textures.brushedMetalBump,
      bumpScale: 0.005,
      metalness: 0.84,
      roughness: 0.28,
      envMapIntensity: 1.2,
    }),
  );

  const blockDeckMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      map: tex.blockTopDeckAlbedo,
      bumpMap: textures.brushedMetalBump,
      bumpScale: 0.005,
      metalness: 0.84,
      roughness: 0.28,
      envMapIntensity: 1.15,
    }),
  );

  const gasketGreenMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.vitonGasketAlbedo,
      bumpMap: tex.moldedPlasticBump,
      bumpScale: 0.004,
      roughness: 0.68,
      metalness: 0.12,
    }),
  );

  const mlsGasketMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.mlsGasketAlbedo,
      bumpMap: textures.brushedMetalBump,
      bumpScale: 0.005,
      metalness: 0.82,
      roughness: 0.3,
      envMapIntensity: 1.35,
    }),
  );

  const honedSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.honedSteelAlbedo,
      bumpMap: textures.brushedMetalBump,
      bumpScale: 0.004,
      metalness: 0.94,
      roughness: 0.16,
      envMapIntensity: 1.6,
    }),
  );

  const forgedSteelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.forgedSteelAlbedo,
      bumpMap: tex.forgedSteelBump,
      bumpScale: 0.009,
      metalness: 0.86,
      roughness: 0.36,
      envMapIntensity: 1.35,
    }),
  );

  const cvvtPhaserFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.cvvtPhaserAlbedo,
      bumpMap: textures.brushedMetalBump,
      bumpScale: 0.006,
      metalness: 0.88,
      roughness: 0.26,
      envMapIntensity: 1.5,
    }),
  );

  const cvvtPhaserRimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc29848,
      map: tex.timingChainAlbedo,
      bumpMap: tex.timingChainBump,
      bumpScale: 0.008,
      metalness: 0.88,
      roughness: 0.28,
    }),
  );

  const timingChainMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.timingChainAlbedo,
      bumpMap: tex.timingChainBump,
      bumpScale: 0.012,
      metalness: 0.86,
      roughness: 0.32,
    }),
  );

  const valveSpringMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.valveSpringAlbedo,
      bumpMap: tex.valveSpringBump,
      bumpScale: 0.014,
      metalness: 0.88,
      roughness: 0.28,
    }),
  );

  const pistonCrownMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.pistonCrownAlbedo,
      bumpMap: textures.brushedMetalBump,
      bumpScale: 0.005,
      metalness: 0.88,
      roughness: 0.24,
      envMapIntensity: 1.45,
    }),
  );

  const pistonSkirtMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.pistonSkirtAlbedo,
      bumpMap: textures.brushedMetalBump,
      bumpScale: 0.005,
      metalness: 0.82,
      roughness: 0.32,
      envMapIntensity: 1.35,
    }),
  );

  const cylinderHoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.cylinderHoneAlbedo,
      bumpMap: textures.brushedMetalBump,
      bumpScale: 0.004,
      metalness: 0.92,
      roughness: 0.2,
      side: THREE.DoubleSide,
    }),
  );

  const flywheelFaceMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.flywheelFaceAlbedo,
      bumpMap: textures.brushedMetalBump,
      bumpScale: 0.006,
      metalness: 0.86,
      roughness: 0.3,
      envMapIntensity: 1.4,
    }),
  );

  const stampedSumpMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.stampedSteelAlbedo,
      bumpMap: tex.stampedSteelBump,
      bumpScale: 0.01,
      metalness: 0.52,
      roughness: 0.46,
    }),
  );

  const strainerMeshMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex.wireMeshScreenAlbedo,
      metalness: 0.85,
      roughness: 0.32,
    }),
  );

  const oilFilterBlueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0b3a78,
      roughness: 0.34,
      metalness: 0.25,
      bumpMap: tex.moldedPlasticBump,
      bumpScale: 0.003,
    }),
  );

  const hexBoltGeo = trackGeo(new THREE.CylinderGeometry(0.007, 0.007, 0.012, 6));
  const washerGeo = trackGeo(new THREE.CylinderGeometry(0.0105, 0.0105, 0.003, 12));

  // =========================================================================
  // LAYER 1: DIE-CAST ALUMINUM VALVE COVER, CAM RIDGES & VITON PERIMETER GASKET
  // =========================================================================
  const valveCover = new THREE.Group();
  group.add(valveCover);

  const vcShell = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.41, 0.048, 0.23, 0.02, 0.008)),
    mats.castAlum,
  );
  vcShell.position.set(0, 0.112, 0);
  valveCover.add(vcShell);

  // Twin sculpted beveled overhead camshaft gallery ridges on top of valve cover
  for (const rz of [-0.068, 0.068]) {
    const camRidge = new THREE.Mesh(
      trackGeo(createBeveledBoxGeometry(0.395, 0.026, 0.068, 0.014, 0.006)),
      castAlumRibbedMat,
    );
    camRidge.position.set(0, 0.142, rz);
    valveCover.add(camRidge);
  }

  // 4 CNC-machined Spark Plug Well Bosses down the center valley
  const plugBossGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.025, 0.024, 16));
  const plugWellGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.026, 14));
  for (let c = 0; c < 4; c++) {
    const px = -0.135 + c * 0.09;
    const boss = new THREE.Mesh(plugBossGeo, mats.castAlum);
    boss.position.set(px, 0.14, 0);
    valveCover.add(boss);
    const well = new THREE.Mesh(plugWellGeo, mats.matteTrim);
    well.position.set(px, 0.141, 0);
    valveCover.add(well);
  }

  // Molded Viton Green Perimeter Gasket Seal
  const vcGasket = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.416, 0.01, 0.236, 0.02, 0.003)),
    gasketGreenMat,
  );
  vcGasket.position.set(0, 0.084, 0);
  valveCover.add(vcGasket);

  // 10 Flanged Stainless M6 Valve Cover Bolts + Washers
  for (let i = 0; i < 5; i++) {
    const bx = -0.18 + i * 0.09;
    for (const bz of [-0.102, 0.102]) {
      const washer = new THREE.Mesh(washerGeo, mats.darkSteel);
      washer.position.set(bx, 0.139, bz);
      valveCover.add(washer);
      const bolt = new THREE.Mesh(hexBoltGeo, honedSteelMat);
      bolt.position.set(bx, 0.146, bz);
      valveCover.add(bolt);
    }
  }
  registerInteractive(valveCover, 'valve-cover');

  // =========================================================================
  // LAYER 2: TWIN DOHC CAMSHAFTS, 16 TEARDROP CAM LOBES, CVVT PHASERS & ROLLER TIMING CHAIN
  // =========================================================================
  const camshafts = new THREE.Group();
  camshafts.visible = false;
  group.add(camshafts);

  const camShaftPivots: THREE.Group[] = [];
  const camShaftGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.39, 16));
  camShaftGeo.rotateZ(Math.PI / 2);
  const camJournalGeo = trackGeo(new THREE.CylinderGeometry(0.0145, 0.0145, 0.018, 16));
  camJournalGeo.rotateZ(Math.PI / 2);
  const camLobeGeo = trackGeo(createCamLobeGeometry());
  const phaserGeo = trackGeo(new THREE.CylinderGeometry(0.038, 0.038, 0.018, 24));
  phaserGeo.rotateZ(Math.PI / 2);
  const phaserMaterials = [cvvtPhaserRimMat, cvvtPhaserFaceMat, cvvtPhaserFaceMat];

  for (const cz of [-0.048, 0.048]) {
    const camPivot = new THREE.Group();
    camPivot.position.set(0, 0.095, cz);
    camshafts.add(camPivot);
    camShaftPivots.push(camPivot);

    const shaft = new THREE.Mesh(camShaftGeo, honedSteelMat);
    camPivot.add(shaft);

    // 5 Precision-ground cam bearing journals along each camshaft
    for (let j = 0; j < 5; j++) {
      const jx = -0.18 + j * 0.09;
      const journal = new THREE.Mesh(camJournalGeo, honedSteelMat);
      journal.position.set(jx, 0, 0);
      camPivot.add(journal);
    }

    // 8 sculpted teardrop eccentric cam lobes per shaft (16 total for 16V DOHC!)
    for (let l = 0; l < 8; l++) {
      const lx = -0.155 + l * 0.044;
      const lobe = new THREE.Mesh(camLobeGeo, forgedSteelMat);
      const phase = (l * Math.PI) / 2 + (cz > 0 ? 0.55 : 0);
      lobe.position.set(lx, 0, 0);
      lobe.rotation.x = phase;
      camPivot.add(lobe);
    }

    // Gold-anodized Dual-CVVT Phaser Sprocket with machined tooth rim & laser-etched face
    const phaser = new THREE.Mesh(phaserGeo, phaserMaterials);
    phaser.position.set(-0.205, 0, 0);
    camPivot.add(phaser);

    const phaserHub = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.025, 6)), honedSteelMat);
    phaserHub.rotation.z = Math.PI / 2;
    phaserHub.position.set(-0.207, 0, 0);
    camPivot.add(phaserHub);
  }

  // Linked Steel Roller Timing Chain wrapping both CVVT phasers down toward crank sprocket
  const chainCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-0.205, 0.135, -0.048),
      new THREE.Vector3(-0.205, 0.135, 0.048),
      new THREE.Vector3(-0.205, 0.088, 0.086),
      new THREE.Vector3(-0.205, -0.015, 0.026),
      new THREE.Vector3(-0.205, -0.015, -0.026),
      new THREE.Vector3(-0.205, 0.088, -0.086),
    ],
    true,
  );
  const timingChain = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(chainCurve, 44, 0.0075, 8, true)),
    timingChainMat,
  );
  camshafts.add(timingChain);

  // Nylon-lined timing chain tensioner guide rail beside chain
  const chainGuide = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.014, 0.125, 0.016)), mats.matteTrim);
  chainGuide.position.set(-0.205, 0.04, 0.072);
  chainGuide.rotation.x = -0.35;
  camshafts.add(chainGuide);

  registerInteractive(camshafts, 'camshafts-timing');

  // =========================================================================
  // LAYER 3: 16-VALVE CNC-DECKED CYLINDER HEAD, TRUE 3D HELICAL VALVE SPRINGS & LIVE VALVES
  // =========================================================================
  const cylinderHead = new THREE.Group();
  cylinderHead.visible = false;
  group.add(cylinderHead);

  // Beveled CAD aluminum cylinder head casting + machined CNC upper/lower deck plates
  const headCasting = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.415, 0.066, 0.235, 0.018, 0.007)),
    castAlumRibbedMat,
  );
  headCasting.position.set(0, 0.046, 0);
  cylinderHead.add(headCasting);

  const headDeckPlate = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.398, 0.004, 0.218)),
    headDeckMat,
  );
  headDeckPlate.position.set(0, 0.079, 0);
  cylinderHead.add(headDeckPlate);

  // 4 Machined Side Exhaust/Intake Port Flanges along front & rear of head casting
  const portFlangeGeo = trackGeo(new THREE.CylinderGeometry(0.021, 0.021, 0.016, 14));
  portFlangeGeo.rotateX(Math.PI / 2);
  for (let c = 0; c < 4; c++) {
    const px = -0.135 + c * 0.09;
    for (const pz of [-0.121, 0.121]) {
      const port = new THREE.Mesh(portFlangeGeo, mats.matteTrim);
      port.position.set(px, 0.044, pz);
      cylinderHead.add(port);
    }
  }

  // Multi-Layer Steel (MLS) Embossed Head Gasket with 4 Copper Fire Rings & Coolant Ports
  const mlsMaterials = [
    mats.copper,
    mats.copper,
    mlsGasketMat,
    mlsGasketMat,
    mats.copper,
    mats.copper,
  ];
  const mlsGasket = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.416, 0.005, 0.234)), mlsMaterials);
  mlsGasket.position.set(0, 0.008, 0);
  cylinderHead.add(mlsGasket);

  // 16 TRUE 3D Helical TubeGeometry Valve Springs + Titanium Retainers + Live Reciprocating Valves!
  // Firing order 1-3-4-2 cam phases (in cam radians, 4-stroke cycle = 2*PI cam rev)
  const firingCamOffsets = [0, Math.PI * 1.5, Math.PI * 0.5, Math.PI];
  const helicalValveSpringGeo = trackGeo(createHelicalSpringGeometry(0.0112, 0.028, 5, 0.0021, 32, 6));
  const retainerGeo = trackGeo(new THREE.CylinderGeometry(0.0135, 0.0125, 0.0045, 14));
  const stemTipGeo = trackGeo(new THREE.CylinderGeometry(0.0036, 0.0036, 0.068, 8));
  const valveHeadGeo = trackGeo(new THREE.CylinderGeometry(0.013, 0.009, 0.004, 14));

  const animatedValves: Array<{
    spring: THREE.Mesh;
    movingParts: THREE.Group;
    baseY: number;
    camPhase: number;
  }> = [];

  for (let cyl = 0; cyl < 4; cyl++) {
    const cx = -0.135 + cyl * 0.09;
    for (const vx of [-0.018, 0.018]) {
      for (const vz of [-0.044, 0.044]) {
        const isIntake = vz > 0;
        const camPhase = firingCamOffsets[cyl] + (isIntake ? 0.85 : -0.85);

        // Coiled 3D spring anchored at bottom seat (y = 0.080) so scaling Y compresses downward accurately
        const spring = new THREE.Mesh(helicalValveSpringGeo, valveSpringMat);
        spring.position.set(cx + vx, 0.08, vz);
        cylinderHead.add(spring);

        const movingParts = new THREE.Group();
        movingParts.position.set(cx + vx, 0.108, vz);
        cylinderHead.add(movingParts);

        const ret = new THREE.Mesh(retainerGeo, honedSteelMat);
        movingParts.add(ret);

        const stem = new THREE.Mesh(stemTipGeo, forgedSteelMat);
        stem.position.y = -0.032;
        movingParts.add(stem);

        // Visible poppet valve head protruding under the cylinder head combustion deck when open!
        const valveHead = new THREE.Mesh(valveHeadGeo, honedSteelMat);
        valveHead.position.y = -0.095;
        movingParts.add(valveHead);

        animatedValves.push({
          spring,
          movingParts,
          baseY: 0.108,
          camPhase,
        });
      }
    }
  }
  registerInteractive(cylinderHead, 'cylinder-head');

  // =========================================================================
  // LAYER 4: 4× FORGED PISTONS & TRUE SLIDER-CRANK ARTICULATED H-BEAM CONNECTING RODS
  // =========================================================================
  const pistonsRods = new THREE.Group();
  pistonsRods.visible = false;
  group.add(pistonsRods);

  // Exact kinematic constants matching crankshaft throw radius & wrist-to-journal rod length!
  const CRANK_RADIUS = 0.026;
  const ROD_LENGTH = 0.096;
  const CRANK_CENTER_Y = -0.105;

  const pistonAssemblies: Array<{
    pistonGroup: THREE.Group;
    rodPivot: THREE.Group;
    phase: number;
  }> = [];
  const pistonCrownGeo = trackGeo(new THREE.CylinderGeometry(0.0355, 0.035, 0.044, 24));
  const pistonMats = [pistonSkirtMat, pistonCrownMat, forgedSteelMat];
  const pistonRingGeo = trackGeo(new THREE.TorusGeometry(0.0362, 0.0016, 6, 24));
  pistonRingGeo.rotateX(Math.PI / 2);

  // Sculpted H-Beam Connecting Rod mounted inside rodPivot (origin = wrist pin at 0, big-end at y = -ROD_LENGTH)
  const rodFlangeGeo = trackGeo(new THREE.BoxGeometry(0.005, ROD_LENGTH - 0.008, 0.017));
  const rodWebGeo = trackGeo(new THREE.BoxGeometry(0.011, ROD_LENGTH - 0.012, 0.0075));
  const wristPinGeo = trackGeo(new THREE.CylinderGeometry(0.009, 0.009, 0.062, 14));
  wristPinGeo.rotateZ(Math.PI / 2);
  const wristBushGeo = trackGeo(new THREE.CylinderGeometry(0.0115, 0.0115, 0.02, 14));
  wristBushGeo.rotateZ(Math.PI / 2);
  const bigEndGeo = trackGeo(new THREE.CylinderGeometry(0.0205, 0.0205, 0.022, 18));
  bigEndGeo.rotateZ(Math.PI / 2);
  const bearingShellGeo = trackGeo(new THREE.CylinderGeometry(0.0155, 0.0155, 0.0235, 16));
  bearingShellGeo.rotateZ(Math.PI / 2);
  const rodBoltGeo = trackGeo(new THREE.CylinderGeometry(0.0038, 0.0038, 0.028, 6));

  // Inline-4 flat-plane firing phase: Cylinders 1 & 4 move together, 2 & 3 opposite (180 deg)
  const phases = [0, Math.PI, Math.PI, 0];
  for (let c = 0; c < 4; c++) {
    const px = -0.135 + c * 0.09;
    const pGroup = new THREE.Group();
    pGroup.position.set(px, CRANK_CENTER_Y + ROD_LENGTH, 0);
    pistonsRods.add(pGroup);

    // Piston crown sits above wrist pin origin (y = 0 is the exact wrist pin centerline!)
    const crown = new THREE.Mesh(pistonCrownGeo, pistonMats);
    crown.position.y = 0.018;
    pGroup.add(crown);

    // 3 Distinct Metallic Piston Rings (Chrome top compression, dark iron scraper, bronze/steel oil ring)
    const ringSpecs: Array<[number, THREE.Material]> = [
      [0.032, honedSteelMat],
      [0.025, mats.darkSteel],
      [0.018, mats.brass],
    ];
    for (const [ry, rMat] of ringSpecs) {
      const ring = new THREE.Mesh(pistonRingGeo, rMat);
      ring.position.y = ry;
      pGroup.add(ring);
    }

    // Polished Steel Wrist Pin + Bronze Small-End Bushing at local (0, 0, 0)
    const wristPin = new THREE.Mesh(wristPinGeo, honedSteelMat);
    pGroup.add(wristPin);
    const wristBush = new THREE.Mesh(wristBushGeo, mats.brass);
    pGroup.add(wristBush);

    // Independent Rod Pivot swinging around wrist pin (stays locked to spinning crank throw!)
    const rodPivot = new THREE.Group();
    pGroup.add(rodPivot);

    for (const rx of [-0.006, 0.006]) {
      const flange = new THREE.Mesh(rodFlangeGeo, forgedSteelMat);
      flange.position.set(rx, -ROD_LENGTH * 0.5, 0);
      rodPivot.add(flange);
    }
    const web = new THREE.Mesh(rodWebGeo, mats.darkSteel);
    web.position.y = -ROD_LENGTH * 0.5;
    rodPivot.add(web);

    // Big-End Bearing Housing, Babbitt Bearing Insert & Twin ARP-style Cap Bolts at y = -ROD_LENGTH
    const bigEnd = new THREE.Mesh(bigEndGeo, forgedSteelMat);
    bigEnd.position.y = -ROD_LENGTH;
    rodPivot.add(bigEnd);
    const bearingInsert = new THREE.Mesh(bearingShellGeo, mats.copper);
    bearingInsert.position.y = -ROD_LENGTH;
    rodPivot.add(bearingInsert);

    for (const bz of [-0.021, 0.021]) {
      const rBolt = new THREE.Mesh(rodBoltGeo, honedSteelMat);
      rBolt.position.set(0, -ROD_LENGTH, bz);
      rodPivot.add(rBolt);
    }

    pistonAssemblies.push({ pistonGroup: pGroup, rodPivot, phase: phases[c] });
  }
  registerInteractive(pistonsRods, 'pistons-rods');

  // =========================================================================
  // LAYER 5: TRUE HOLLOW OPEN-DECK 4-BORE DIE-CAST ENGINE BLOCK & DEEP HONED SLEEVES
  // =========================================================================
  const blockCore = new THREE.Group();
  group.add(blockCore);

  // Build an authentic HOLLOW 4-bore open-deck block by cutting 4 circular cylinder holes through an extruded block!
  const blockW = 0.42;
  const blockD = 0.242;
  const blockH = 0.168;
  const br = 0.016;
  const blockShape = new THREE.Shape();
  blockShape.moveTo(-blockW / 2 + br, -blockD / 2);
  blockShape.lineTo(blockW / 2 - br, -blockD / 2);
  blockShape.quadraticCurveTo(blockW / 2, -blockD / 2, blockW / 2, -blockD / 2 + br);
  blockShape.lineTo(blockW / 2, blockD / 2 - br);
  blockShape.quadraticCurveTo(blockW / 2, blockD / 2, blockW / 2 - br, blockD / 2);
  blockShape.lineTo(-blockW / 2 + br, blockD / 2);
  blockShape.quadraticCurveTo(-blockW / 2, blockD / 2, -blockW / 2, blockD / 2 - br);
  blockShape.lineTo(-blockW / 2, -blockD / 2 + br);
  blockShape.quadraticCurveTo(-blockW / 2, -blockD / 2, -blockW / 2 + br, -blockD / 2);

  for (let c = 0; c < 4; c++) {
    const bx = -0.135 + c * 0.09;
    const hole = new THREE.Path();
    hole.absarc(bx, 0, 0.0395, 0, Math.PI * 2, true);
    blockShape.holes.push(hole);
  }

  const hollowBlockGeo = trackGeo(
    new THREE.ExtrudeGeometry(blockShape, {
      depth: blockH,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
      curveSegments: 20,
    }),
  );
  // Rotate so extrusion runs vertically from y = -0.112 up to y = +0.056 (real hollow bores!)
  hollowBlockGeo.rotateX(Math.PI / 2);
  hollowBlockGeo.translate(0, 0.056, 0);
  const cylBlock = new THREE.Mesh(hollowBlockGeo, [blockDeckMat, castAlumRibbedMat]);
  blockCore.add(cylBlock);

  // 4 Deep 128mm 45° Cross-Honed Steel Cylinder Bore Sleeves extending down inside the hollow block!
  const deepSleeveLipGeo = trackGeo(new THREE.TorusGeometry(0.0392, 0.0028, 8, 28));
  deepSleeveLipGeo.rotateX(Math.PI / 2);
  const deepBoreWallGeo = trackGeo(new THREE.CylinderGeometry(0.0385, 0.0385, 0.138, 24, 1, true));
  for (let c = 0; c < 4; c++) {
    const bx = -0.135 + c * 0.09;
    const lip = new THREE.Mesh(deepSleeveLipGeo, honedSteelMat);
    lip.position.set(bx, 0.06, 0);
    blockCore.add(lip);

    const honedWall = new THREE.Mesh(deepBoreWallGeo, cylinderHoneMat);
    honedWall.position.set(bx, -0.012, 0);
    blockCore.add(honedWall);
  }

  // 3 Brass Freeze Plugs along side of engine block + Spin-On Hyundai Blue Oil Filter!
  const freezePlugGeo = trackGeo(new THREE.CylinderGeometry(0.017, 0.017, 0.008, 16));
  freezePlugGeo.rotateX(Math.PI / 2);
  for (let fp = 0; fp < 3; fp++) {
    const plug = new THREE.Mesh(freezePlugGeo, mats.brass);
    plug.position.set(-0.11 + fp * 0.11, -0.022, 0.124);
    blockCore.add(plug);
  }
  const oilFilter = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.074, 18)),
    oilFilterBlueMat,
  );
  oilFilter.rotation.x = Math.PI / 2 + 0.3;
  oilFilter.position.set(0.11, -0.078, 0.155);
  blockCore.add(oilFilter);

  // Ribbed Beveled Die-Cast Timing Chain Cover + Front Crankshaft Oil Seal
  const timingCover = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.058, 0.25, 0.22, 0.018, 0.006)),
    castAlumRibbedMat,
  );
  timingCover.position.set(-0.23, 0.01, 0.01);
  blockCore.add(timingCover);

  // Ribbed Smartstream IVT Transaxle Bellhousing (+X) + Perimeter Bellhousing Bolts
  const transaxle = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.112, 0.124, 0.225, 24)),
    castAlumRibbedMat,
  );
  transaxle.rotation.z = Math.PI / 2;
  transaxle.position.set(0.28, -0.05, 0.0);
  blockCore.add(transaxle);

  for (let b = 0; b < 8; b++) {
    const a = (b / 8) * Math.PI * 2;
    const bBolt = new THREE.Mesh(hexBoltGeo, honedSteelMat);
    bBolt.rotation.z = Math.PI / 2;
    bBolt.position.set(0.18, -0.05 + Math.cos(a) * 0.116, Math.sin(a) * 0.116);
    blockCore.add(bBolt);
  }
  registerInteractive(blockCore, 'engine-block-core');

  // =========================================================================
  // LAYER 6: FORGED STEEL CRANKSHAFT, SCULPTED COUNTERWEIGHTS & TOOTHED FLYWHEEL
  // =========================================================================
  const crankshaft = new THREE.Group();
  crankshaft.visible = false;
  group.add(crankshaft);

  const crankSpinPivot = new THREE.Group();
  crankSpinPivot.position.set(0, -0.105, 0);
  crankshaft.add(crankSpinPivot);

  const mainJournal = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.45, 18)),
    honedSteelMat,
  );
  mainJournal.rotation.z = Math.PI / 2;
  crankSpinPivot.add(mainJournal);

  const webGeo = trackGeo(createCrankWebGeometry());
  const pinGeo = trackGeo(new THREE.CylinderGeometry(0.0155, 0.0155, 0.038, 16));
  pinGeo.rotateZ(Math.PI / 2);

  for (let c = 0; c < 4; c++) {
    const cx = -0.135 + c * 0.09;
    const dir = phases[c] === 0 ? 1 : -1;
    // Mirror-ground rod journal pin + twin sculpted forged counterweights
    const pin = new THREE.Mesh(pinGeo, honedSteelMat);
    pin.position.set(cx, dir * 0.026, 0);
    crankSpinPivot.add(pin);

    for (const wx of [-0.022, 0.022]) {
      const web = new THREE.Mesh(webGeo, forgedSteelMat);
      web.position.set(cx + wx, 0, 0);
      if (dir < 0) web.rotation.x = Math.PI;
      crankSpinPivot.add(web);
    }
  }

  // Machined Flywheel / Flexplate with Starter Ring Gear Texture & Flange Hub
  const flywheelGeo = trackGeo(new THREE.CylinderGeometry(0.098, 0.098, 0.016, 32));
  flywheelGeo.rotateZ(Math.PI / 2);
  const flywheelMats = [timingChainMat, flywheelFaceMat, flywheelFaceMat];
  const flywheel = new THREE.Mesh(flywheelGeo, flywheelMats);
  flywheel.position.set(0.225, 0, 0);
  crankSpinPivot.add(flywheel);

  // Lower Crankshaft Timing Chain Sprocket at front (-X) end of crankshaft
  const crankSprocket = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 0.016, 18)).rotateZ(Math.PI / 2),
    cvvtPhaserRimMat,
  );
  crankSprocket.position.set(-0.205, 0, 0);
  crankSpinPivot.add(crankSprocket);

  const flywheelRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.099, 0.0055, 8, 32)),
    timingChainMat,
  );
  flywheelRing.rotation.y = Math.PI / 2;
  flywheelRing.position.set(0.225, 0, 0);
  crankSpinPivot.add(flywheelRing);
  registerInteractive(crankshaft, 'crankshaft-assembly');

  // =========================================================================
  // LAYER 7: CONTOURED BEVELED OIL SUMP PAN, DEEP WELL, PICKUP STRAINER & BRASS PLUG
  // =========================================================================
  const oilSump = new THREE.Group();
  oilSump.visible = false;
  group.add(oilSump);

  const sumpUpper = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.39, 0.044, 0.225, 0.024, 0.008)),
    stampedSumpMat,
  );
  sumpUpper.position.set(0, -0.146, 0);
  oilSump.add(sumpUpper);

  // Offset deep oil sump reservoir basin at passenger/drain side (authentic Smartstream G1.6 sump profile)
  const sumpDeepWell = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.22, 0.042, 0.195, 0.026, 0.009)),
    stampedSumpMat,
  );
  sumpDeepWell.position.set(0.06, -0.178, 0);
  oilSump.add(sumpDeepWell);

  const sumpFlange = new THREE.Mesh(
    trackGeo(createBeveledBoxGeometry(0.418, 0.01, 0.248, 0.022, 0.003)),
    stampedSumpMat,
  );
  sumpFlange.position.set(0, -0.122, 0);
  oilSump.add(sumpFlange);

  // Perimeter M6 Oil Pan Flange Bolts
  for (let i = 0; i < 6; i++) {
    const bx = -0.185 + i * 0.074;
    for (const bz of [-0.114, 0.114]) {
      const bolt = new THREE.Mesh(hexBoltGeo, honedSteelMat);
      bolt.position.set(bx, -0.114, bz);
      oilSump.add(bolt);
    }
  }

  // Screened Stainless Steel Oil Pickup Tube & Woven Mesh Strainer Bell
  const pickupTube = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.072, 12)),
    honedSteelMat,
  );
  pickupTube.position.set(-0.04, -0.095, 0.02);
  oilSump.add(pickupTube);
  const pickupHead = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.03, 0.024, 0.022, 16)),
    [honedSteelMat, strainerMeshMat, strainerMeshMat],
  );
  pickupHead.position.set(-0.04, -0.124, 0.02);
  oilSump.add(pickupHead);

  // Brass 17mm Hex Oil Drain Bolt + Copper Crush Washer
  const crushWasher = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.013, 0.013, 0.004, 14)),
    mats.copper,
  );
  crushWasher.rotation.x = Math.PI / 2;
  crushWasher.position.set(0.14, -0.18, 0.114);
  oilSump.add(crushWasher);

  const drainPlug = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0095, 0.0095, 0.018, 6)),
    mats.brass,
  );
  drainPlug.rotation.x = Math.PI / 2;
  drainPlug.position.set(0.14, -0.18, 0.121);
  oilSump.add(drainPlug);
  registerInteractive(oilSump, 'oil-sump-pan');

  // =========================================================================
  // STARK ZERO-G FLOATING LAYER UPDATE (ZERO ALLOCATIONS PER FRAME)
  // =========================================================================
  const update = (
    explodeFactor: number,
    crankAngle: number,
    elapsed: number,
    allowIdleHover: boolean,
  ) => {
    const showInternals = explodeFactor > 0.03;
    camshafts.visible = showInternals;
    cylinderHead.visible = showInternals;
    pistonsRods.visible = showInternals;
    crankshaft.visible = showInternals;
    oilSump.visible = showInternals;

    // Subtle Stark holographic zero-G bobbing ONLY when exploded in Ultra mode
    const bobAmp = allowIdleHover && explodeFactor > 0.04 ? explodeFactor * 0.012 : 0;

    // Vertical & gentle staggered Stark explosion spacing (all cleanly clickable in 3D!)
    valveCover.position.set(
      0,
      explodeFactor * 0.56 + Math.sin(elapsed * 1.9 + 0.4) * bobAmp,
      explodeFactor * -0.06,
    );
    camshafts.position.set(
      explodeFactor * -0.05,
      explodeFactor * 0.40 + Math.sin(elapsed * 2.1 + 1.1) * bobAmp,
      explodeFactor * 0.03,
    );
    cylinderHead.position.set(
      0,
      explodeFactor * 0.25 + Math.sin(elapsed * 1.8 + 1.8) * bobAmp,
      0,
    );
    pistonsRods.position.set(
      0,
      explodeFactor * 0.12 + Math.sin(elapsed * 2.2 + 2.5) * bobAmp,
      explodeFactor * 0.06,
    );
    blockCore.position.set(
      0,
      explodeFactor * -0.04,
      0,
    );
    crankshaft.position.set(
      0,
      explodeFactor * -0.17 + Math.sin(elapsed * 2.0 + 3.4) * bobAmp,
      explodeFactor * 0.05,
    );
    oilSump.position.set(
      0,
      explodeFactor * -0.29 + Math.sin(elapsed * 1.7 + 4.1) * bobAmp,
      0,
    );

    // Live mechanical animation when engine is running (exact slider-crank + 1-3-4-2 cam valves + chain scroll)!
    if (showInternals) {
      crankSpinPivot.rotation.x = crankAngle;
      const camAngle = crankAngle * 0.5;
      for (const cam of camShaftPivots) {
        cam.rotation.x = camAngle; // 4-stroke camshafts spin at 1/2 crank speed!
      }

      // Live steel roller timing chain UV scroll synchronized to crankshaft rotation
      const chainScroll = (crankAngle * 0.35) % 1;
      tex.timingChainAlbedo.offset.x = chainScroll;
      tex.timingChainBump.offset.x = chainScroll;

      // Exact slider-crank kinematics: every rod big-end stays physically locked to its crank throw!
      for (let i = 0; i < pistonAssemblies.length; i++) {
        const p = pistonAssemblies[i];
        const theta = crankAngle + p.phase;
        const pinY = CRANK_CENTER_Y + CRANK_RADIUS * Math.cos(theta);
        const pinZ = CRANK_RADIUS * Math.sin(theta);
        const wristY = pinY + Math.sqrt(Math.max(0.0001, ROD_LENGTH * ROD_LENGTH - pinZ * pinZ));
        p.pistonGroup.position.y = wristY;
        p.rodPivot.rotation.x = Math.atan2(-pinZ, wristY - pinY);
      }

      // Live 16-valve cam-driven reciprocation & helical coil spring compression (firing order 1-3-4-2)
      for (let v = 0; v < animatedValves.length; v++) {
        const va = animatedValves[v];
        const lobePulse = Math.max(0, Math.sin(camAngle + va.camPhase));
        // Sharp cam lobe profile (fourth power opens valve cleanly for ~90 deg of cam rotation)
        const lift = lobePulse * lobePulse * lobePulse * lobePulse * 0.0095;
        va.movingParts.position.y = va.baseY - lift;
        va.spring.scale.y = Math.max(0.62, 1 - lift / 0.028);
      }
    }
  };

  return {
    group,
    layers: {
      valveCover,
      camshafts,
      cylinderHead,
      pistonsRods,
      blockCore,
      crankshaft,
      oilSump,
    },
    update,
  };
}

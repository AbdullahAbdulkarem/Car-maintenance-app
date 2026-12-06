import * as THREE from 'three';
import { InteractivePartId } from '../domain/interactiveComponents';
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

  const vcShell = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.41, 0.048, 0.23)), mats.castAlum);
  vcShell.position.set(0, 0.112, 0);
  valveCover.add(vcShell);

  // Twin sculpted overhead camshaft gallery ridges on top of valve cover
  for (const rz of [-0.068, 0.068]) {
    const camRidge = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.395, 0.024, 0.066)),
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
  const vcGasket = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.416, 0.01, 0.236)), gasketGreenMat);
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
  // LAYER 3: 16-VALVE CNC-DECKED CYLINDER HEAD, COILED SPRINGS & MLS HEAD GASKET
  // =========================================================================
  const cylinderHead = new THREE.Group();
  cylinderHead.visible = false;
  group.add(cylinderHead);

  // Multi-material BoxGeometry: +X, -X, +Y (CNC deck), -Y (combustion deck), +Z, -Z
  const headMaterials = [
    mats.castAlum,
    mats.castAlum,
    headDeckMat,
    headDeckMat,
    castAlumRibbedMat,
    castAlumRibbedMat,
  ];
  const headCasting = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.415, 0.068, 0.235)), headMaterials);
  headCasting.position.set(0, 0.046, 0);
  cylinderHead.add(headCasting);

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

  // 16 Helical Coiled Steel Valve Springs + Titanium Retainers + Valve Stems
  const springGeo = trackGeo(new THREE.CylinderGeometry(0.0125, 0.0125, 0.028, 14));
  const retainerGeo = trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.005, 14));
  const stemTipGeo = trackGeo(new THREE.CylinderGeometry(0.004, 0.004, 0.008, 10));
  for (let cyl = 0; cyl < 4; cyl++) {
    const cx = -0.135 + cyl * 0.09;
    for (const vx of [-0.018, 0.018]) {
      for (const vz of [-0.044, 0.044]) {
        const spring = new THREE.Mesh(springGeo, valveSpringMat);
        spring.position.set(cx + vx, 0.093, vz);
        cylinderHead.add(spring);

        const ret = new THREE.Mesh(retainerGeo, honedSteelMat);
        ret.position.set(cx + vx, 0.108, vz);
        cylinderHead.add(ret);

        const stem = new THREE.Mesh(stemTipGeo, forgedSteelMat);
        stem.position.set(cx + vx, 0.112, vz);
        cylinderHead.add(stem);
      }
    }
  }
  registerInteractive(cylinderHead, 'cylinder-head');

  // =========================================================================
  // LAYER 4: 4× FORGED PISTONS (VALVE RELIEFS + GRAPHITE SKIRT), RINGS & H-BEAM RODS
  // =========================================================================
  const pistonsRods = new THREE.Group();
  pistonsRods.visible = false;
  group.add(pistonsRods);

  const pistonAssemblies: Array<{ group: THREE.Group; phase: number; baseY: number }> = [];
  const pistonCrownGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.0355, 0.044, 24));
  const pistonMats = [pistonSkirtMat, pistonCrownMat, forgedSteelMat];
  const pistonRingGeo = trackGeo(new THREE.TorusGeometry(0.0366, 0.0017, 6, 24));
  pistonRingGeo.rotateX(Math.PI / 2);

  // Sculpted H-Beam Connecting Rod: outer flanges + recessed central web + bronze wrist bushing + split cap + rod bolts
  const rodFlangeGeo = trackGeo(new THREE.BoxGeometry(0.005, 0.092, 0.018));
  const rodWebGeo = trackGeo(new THREE.BoxGeometry(0.011, 0.086, 0.008));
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
    const pGroup = new THREE.Group();
    const px = -0.135 + c * 0.09;
    pGroup.position.set(px, 0.0, 0);
    pistonsRods.add(pGroup);

    const crown = new THREE.Mesh(pistonCrownGeo, pistonMats);
    crown.position.y = 0.035;
    pGroup.add(crown);

    // 3 Distinct Metallic Piston Rings (Chrome top compression, dark iron scraper, bronze/steel oil ring)
    const ringSpecs: Array<[number, THREE.Material]> = [
      [0.049, honedSteelMat],
      [0.042, mats.darkSteel],
      [0.035, mats.brass],
    ];
    for (const [ry, rMat] of ringSpecs) {
      const ring = new THREE.Mesh(pistonRingGeo, rMat);
      ring.position.y = ry;
      pGroup.add(ring);
    }

    // Polished Steel Wrist Pin + Bronze Small-End Bushing
    const wristPin = new THREE.Mesh(wristPinGeo, honedSteelMat);
    wristPin.position.y = 0.018;
    pGroup.add(wristPin);
    const wristBush = new THREE.Mesh(wristBushGeo, mats.brass);
    wristBush.position.y = 0.018;
    pGroup.add(wristBush);

    // Forged H-Beam Connecting Rod (twin side rails + central web)
    for (const rx of [-0.006, 0.006]) {
      const flange = new THREE.Mesh(rodFlangeGeo, forgedSteelMat);
      flange.position.set(rx, -0.028, 0);
      pGroup.add(flange);
    }
    const web = new THREE.Mesh(rodWebGeo, mats.darkSteel);
    web.position.y = -0.028;
    pGroup.add(web);

    // Big-End Bearing Housing, Babbitt Bearing Insert & Twin ARP-style Cap Bolts
    const bigEnd = new THREE.Mesh(bigEndGeo, forgedSteelMat);
    bigEnd.position.y = -0.078;
    pGroup.add(bigEnd);
    const bearingInsert = new THREE.Mesh(bearingShellGeo, mats.copper);
    bearingInsert.position.y = -0.078;
    pGroup.add(bearingInsert);

    for (const bz of [-0.021, 0.021]) {
      const rBolt = new THREE.Mesh(rodBoltGeo, honedSteelMat);
      rBolt.position.set(0, -0.078, bz);
      pGroup.add(rBolt);
    }

    pistonAssemblies.push({ group: pGroup, phase: phases[c], baseY: 0 });
  }
  registerInteractive(pistonsRods, 'pistons-rods');

  // =========================================================================
  // LAYER 5: OPEN-DECK DIE-CAST ENGINE BLOCK, 45° HONED BORES & IVT TRANSAXLE
  // =========================================================================
  const blockCore = new THREE.Group();
  group.add(blockCore);

  const blockMaterials = [
    castAlumRibbedMat,
    castAlumRibbedMat,
    blockDeckMat,
    mats.castAlum,
    castAlumRibbedMat,
    castAlumRibbedMat,
  ];
  const cylBlock = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.175, 0.245)), blockMaterials);
  cylBlock.position.set(0, -0.028, 0);
  blockCore.add(cylBlock);

  // 4 Brass Freeze Plugs along side of engine block + Spin-On Hyundai Blue Oil Filter!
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

  // 4 Gleaming 45° Cross-Honed Steel Cylinder Bore Liners on Open-Deck Block Top
  const boreSleeveGeo = trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 0.018, 24, 1, false));
  const boreWallGeo = trackGeo(new THREE.CylinderGeometry(0.034, 0.034, 0.022, 24, 1, true));
  const boreDepthGeo = trackGeo(new THREE.CylinderGeometry(0.033, 0.033, 0.012, 20));
  for (let c = 0; c < 4; c++) {
    const bx = -0.135 + c * 0.09;
    const sleeve = new THREE.Mesh(boreSleeveGeo, honedSteelMat);
    sleeve.position.set(bx, 0.061, 0);
    blockCore.add(sleeve);

    const honedWall = new THREE.Mesh(boreWallGeo, cylinderHoneMat);
    honedWall.position.set(bx, 0.062, 0);
    blockCore.add(honedWall);

    const boreFloor = new THREE.Mesh(boreDepthGeo, mats.matteTrim);
    boreFloor.position.set(bx, 0.056, 0);
    blockCore.add(boreFloor);
  }

  // Ribbed Die-Cast Timing Chain Cover + Front Crankshaft Oil Seal
  const timingCover = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.058, 0.25, 0.22)),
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

  const flywheelRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.099, 0.0055, 8, 32)),
    timingChainMat,
  );
  flywheelRing.rotation.y = Math.PI / 2;
  flywheelRing.position.set(0.225, 0, 0);
  crankSpinPivot.add(flywheelRing);
  registerInteractive(crankshaft, 'crankshaft-assembly');

  // =========================================================================
  // LAYER 7: STAMPED RIBBED STEEL OIL SUMP PAN, WIRE-MESH PICKUP STRAINER & BRASS PLUG
  // =========================================================================
  const oilSump = new THREE.Group();
  oilSump.visible = false;
  group.add(oilSump);

  const sumpBasin = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.39, 0.072, 0.225)),
    stampedSumpMat,
  );
  sumpBasin.position.set(0, -0.16, 0);
  oilSump.add(sumpBasin);

  const sumpFlange = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.418, 0.01, 0.248)),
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

    // Live mechanical animation when engine is running!
    if (showInternals) {
      crankSpinPivot.rotation.x = crankAngle;
      for (const cam of camShaftPivots) {
        cam.rotation.x = crankAngle * 0.5; // 4-stroke camshafts spin at 1/2 crank speed!
      }
      for (const p of pistonAssemblies) {
        p.group.position.y = p.baseY + Math.sin(crankAngle + p.phase) * 0.024;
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

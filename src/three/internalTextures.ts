import * as THREE from 'three';

/**
 * Procedural PBR texture suite for EVERY internal mechanical, under-hood, and cabin surface
 * of the 2020 Hyundai Accent SE. Designed for ultra-low VRAM (< 3 MB total) with automatic
 * 0.5x scaling on low-RAM Android devices and proper sRGB/Linear color-space separation.
 */
export interface InternalTextureSuite {
  // Engine Internals PBR Maps
  castAlumAlbedo: THREE.CanvasTexture;
  castAlumRoughness: THREE.CanvasTexture;
  honedSteelAlbedo: THREE.CanvasTexture;
  forgedSteelAlbedo: THREE.CanvasTexture;
  forgedSteelBump: THREE.CanvasTexture;
  cvvtPhaserAlbedo: THREE.CanvasTexture;
  timingChainAlbedo: THREE.CanvasTexture;
  timingChainBump: THREE.CanvasTexture;
  mlsGasketAlbedo: THREE.CanvasTexture;
  valveSpringAlbedo: THREE.CanvasTexture;
  valveSpringBump: THREE.CanvasTexture;
  pistonCrownAlbedo: THREE.CanvasTexture;
  pistonSkirtAlbedo: THREE.CanvasTexture;
  cylinderHoneAlbedo: THREE.CanvasTexture;
  cylinderHeadDeckAlbedo: THREE.CanvasTexture;
  blockTopDeckAlbedo: THREE.CanvasTexture;
  flywheelFaceAlbedo: THREE.CanvasTexture;
  stampedSteelAlbedo: THREE.CanvasTexture;
  stampedSteelBump: THREE.CanvasTexture;
  vitonGasketAlbedo: THREE.CanvasTexture;
  wireMeshScreenAlbedo: THREE.CanvasTexture;
  transaxleRibbedBump: THREE.CanvasTexture;

  // Under-Hood Engine Bay Auxiliaries
  corrugatedLoomAlbedo: THREE.CanvasTexture;
  corrugatedLoomBump: THREE.CanvasTexture;
  braidedSteelHoseAlbedo: THREE.CanvasTexture;
  braidedSteelHoseBump: THREE.CanvasTexture;
  heatShieldDimpleAlbedo: THREE.CanvasTexture;
  heatShieldDimpleBump: THREE.CanvasTexture;
  ribbedBeltAlbedo: THREE.CanvasTexture;
  ribbedBeltBump: THREE.CanvasTexture;
  copperWindingAlbedo: THREE.CanvasTexture;
  copperWindingBump: THREE.CanvasTexture;
  epdmRubberAlbedo: THREE.CanvasTexture;
  epdmRubberBump: THREE.CanvasTexture;
  moldedPlasticAlbedo: THREE.CanvasTexture;
  moldedPlasticBump: THREE.CanvasTexture;
  firewallAcousticAlbedo: THREE.CanvasTexture;
  firewallAcousticBump: THREE.CanvasTexture;
  filterPaperAlbedo: THREE.CanvasTexture;
  oilCapTopAlbedo: THREE.CanvasTexture;
  ecuLabelAlbedo: THREE.CanvasTexture;
  coolantCapAlbedo: THREE.CanvasTexture;
  washerCapAlbedo: THREE.CanvasTexture;

  // Cabin Interior Surfaces
  dashGrainAlbedo: THREE.CanvasTexture;
  dashGrainBump: THREE.CanvasTexture;
  carpetFiberAlbedo: THREE.CanvasTexture;
  carpetFiberBump: THREE.CanvasTexture;
  headlinerKnitAlbedo: THREE.CanvasTexture;
  headlinerKnitBump: THREE.CanvasTexture;
  seatbeltWeaveAlbedo: THREE.CanvasTexture;
  seatbeltWeaveBump: THREE.CanvasTexture;
  rubberMatTreadBump: THREE.CanvasTexture;
  ownersManualAlbedo: THREE.CanvasTexture;

  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context unavailable for internal textures');
  }
  return [canvas, ctx];
}

/** Deterministic fast PRNG so every procedural metallic/fabric grain is sharp and consistent */
function hash2d(x: number, y: number, seed = 1337): number {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >> 13)) * 1274126177) | 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

export function createInternalTextureSuite(
  maxAnisotropy: number,
  textureScale = 1,
): InternalTextureSuite {
  const scale = textureScale < 0.75 ? 0.5 : 1;
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));
  const textures: THREE.CanvasTexture[] = [];

  const sz = (base: number) => Math.max(64, Math.round(base * scale));

  const finish = (
    canvas: HTMLCanvasElement,
    isColor: boolean,
    repeatX = 1,
    repeatY = 1,
  ): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = aniso;
    if (repeatX !== 1 || repeatY !== 1) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(repeatX, repeatY);
    }
    tex.needsUpdate = true;
    textures.push(tex);
    return tex;
  };

  // =========================================================================
  // 1. DIE-CAST SAND-CAST ALUMINUM ALBEDO + ROUGHNESS (Valve cover, block, head, transaxle)
  // =========================================================================
  const [castColC, castColCtx] = makeCanvas(sz(256), sz(256));
  const [castRghC, castRghCtx] = makeCanvas(sz(128), sz(128));
  if (scale !== 1) {
    castColCtx.scale(scale, scale);
    castRghCtx.scale(scale, scale);
  }
  castColCtx.fillStyle = '#8f9aa7';
  castColCtx.fillRect(0, 0, 256, 256);
  castRghCtx.fillStyle = '#888888';
  castRghCtx.fillRect(0, 0, 128, 128);
  // Foundry mottling, sand-cast micro-grain & parting seam lines
  for (let i = 0; i < 4800; i++) {
    const x = Math.floor(hash2d(i, 1, 11) * 256);
    const y = Math.floor(hash2d(i, 2, 11) * 256);
    const r = hash2d(i, 3, 11);
    const v = Math.round(118 + r * 58);
    castColCtx.fillStyle = `rgba(${v},${v + 4},${v + 9},0.55)`;
    castColCtx.fillRect(x, y, 2, 2);
  }
  // Subtle oil patina & machined cast reinforcement ribs
  castColCtx.strokeStyle = 'rgba(42, 50, 62, 0.42)';
  castColCtx.lineWidth = 3;
  for (let y = 32; y < 256; y += 64) {
    castColCtx.beginPath();
    castColCtx.moveTo(0, y);
    castColCtx.lineTo(256, y);
    castColCtx.stroke();
  }
  castColCtx.strokeStyle = 'rgba(220, 230, 240, 0.22)';
  castColCtx.lineWidth = 2;
  for (let y = 35; y < 256; y += 64) {
    castColCtx.beginPath();
    castColCtx.moveTo(0, y);
    castColCtx.lineTo(256, y);
    castColCtx.stroke();
  }
  for (let i = 0; i < 1400; i++) {
    const x = Math.floor(hash2d(i, 4, 19) * 128);
    const y = Math.floor(hash2d(i, 5, 19) * 128);
    const g = Math.round(88 + hash2d(i, 6, 19) * 78);
    castRghCtx.fillStyle = `rgb(${g},${g},${g})`;
    castRghCtx.fillRect(x, y, 2, 2);
  }
  const castAlumAlbedo = finish(castColC, true, 2, 2);
  const castAlumRoughness = finish(castRghC, false, 2, 2);

  // =========================================================================
  // 2. CNC-TURNED HONED STEEL ALBEDO (Camshaft journals, crank journals, retainers)
  // =========================================================================
  const [honedC, honedCtx] = makeCanvas(sz(256), sz(128));
  if (scale !== 1) honedCtx.scale(scale, scale);
  honedCtx.fillStyle = '#d9e1ea';
  honedCtx.fillRect(0, 0, 256, 128);
  for (let y = 0; y < 128; y++) {
    const n = hash2d(y, 7, 31);
    const v = Math.round(196 + n * 48);
    honedCtx.fillStyle = `rgb(${v},${v + 3},${v + 7})`;
    honedCtx.fillRect(0, y, 256, 1);
  }
  // Faint oil-hole / lathe-turn specular bands
  honedCtx.fillStyle = 'rgba(255,255,255,0.28)';
  honedCtx.fillRect(0, 22, 256, 4);
  honedCtx.fillRect(0, 86, 256, 3);
  honedCtx.fillStyle = 'rgba(40,50,65,0.24)';
  honedCtx.fillRect(0, 56, 256, 2);
  const honedSteelAlbedo = finish(honedC, true, 2, 2);

  // =========================================================================
  // 3. SHOT-PEENED FORGED STEEL ALBEDO + BUMP (Connecting rods, crank webs, cam lobes)
  // =========================================================================
  const [forgC, forgCtx] = makeCanvas(sz(256), sz(256));
  const [forgB, forgBCtx] = makeCanvas(sz(128), sz(128));
  if (scale !== 1) {
    forgCtx.scale(scale, scale);
    forgBCtx.scale(scale, scale);
  }
  forgCtx.fillStyle = '#535e6d';
  forgCtx.fillRect(0, 0, 256, 256);
  forgBCtx.fillStyle = '#808080';
  forgBCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 4200; i++) {
    const x = Math.floor(hash2d(i, 1, 43) * 256);
    const y = Math.floor(hash2d(i, 2, 43) * 256);
    const d = hash2d(i, 3, 43);
    const v = Math.round(64 + d * 48);
    forgCtx.fillStyle = `rgba(${v},${v + 5},${v + 12},0.55)`;
    forgCtx.fillRect(x, y, 2, 2);
  }
  // Heat-treat induction temper sheen bands
  const tempGrad = forgCtx.createLinearGradient(0, 0, 256, 256);
  tempGrad.addColorStop(0, 'rgba(130, 148, 175, 0.16)');
  tempGrad.addColorStop(0.5, 'rgba(92, 74, 58, 0.14)');
  tempGrad.addColorStop(1, 'rgba(148, 163, 184, 0.18)');
  forgCtx.fillStyle = tempGrad;
  forgCtx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1800; i++) {
    const x = Math.floor(hash2d(i, 4, 47) * 128);
    const y = Math.floor(hash2d(i, 5, 47) * 128);
    const g = Math.round(90 + hash2d(i, 6, 47) * 76);
    forgBCtx.fillStyle = `rgb(${g},${g},${g})`;
    forgBCtx.fillRect(x, y, 2, 2);
  }
  const forgedSteelAlbedo = finish(forgC, true, 2, 2);
  const forgedSteelBump = finish(forgB, false, 2, 2);

  // =========================================================================
  // 4. DUAL-CVVT GOLD-ANODIZED PHASER SPROCKET FACE
  // =========================================================================
  const [cvvtC, cvvtCtx] = makeCanvas(sz(256), sz(256));
  if (scale !== 1) cvvtCtx.scale(scale, scale);
  cvvtCtx.fillStyle = '#b48a3e';
  cvvtCtx.fillRect(0, 0, 256, 256);
  cvvtCtx.translate(128, 128);
  // Radial CNC-turned gold rings
  for (let r = 18; r < 122; r += 2) {
    const lum = 152 + Math.round(hash2d(r, 9, 55) * 46);
    cvvtCtx.strokeStyle = `rgb(${lum},${Math.round(lum * 0.78)},${Math.round(lum * 0.34)})`;
    cvvtCtx.lineWidth = 1.6;
    cvvtCtx.beginPath();
    cvvtCtx.arc(0, 0, r, 0, Math.PI * 2);
    cvvtCtx.stroke();
  }
  // Outer sprocket tooth notches
  cvvtCtx.strokeStyle = '#3b2e16';
  cvvtCtx.lineWidth = 4;
  for (let t = 0; t < 36; t++) {
    const a = (t / 36) * Math.PI * 2;
    cvvtCtx.beginPath();
    cvvtCtx.moveTo(Math.cos(a) * 112, Math.sin(a) * 112);
    cvvtCtx.lineTo(Math.cos(a) * 126, Math.sin(a) * 126);
    cvvtCtx.stroke();
  }
  // 4 recessed oil-vane bolt pockets
  for (let b = 0; b < 4; b++) {
    const a = (b / 4) * Math.PI * 2 + Math.PI / 4;
    cvvtCtx.fillStyle = '#2d2417';
    cvvtCtx.beginPath();
    cvvtCtx.arc(Math.cos(a) * 72, Math.sin(a) * 72, 13, 0, Math.PI * 2);
    cvvtCtx.fill();
    cvvtCtx.fillStyle = '#94a3b8';
    cvvtCtx.beginPath();
    cvvtCtx.arc(Math.cos(a) * 72, Math.sin(a) * 72, 6, 0, Math.PI * 2);
    cvvtCtx.fill();
  }
  // Laser-etched timing alignment dot & label
  cvvtCtx.fillStyle = '#fef3c7';
  cvvtCtx.beginPath();
  cvvtCtx.arc(0, -96, 6, 0, Math.PI * 2);
  cvvtCtx.fill();
  cvvtCtx.font = '700 18px monospace';
  cvvtCtx.textAlign = 'center';
  cvvtCtx.fillText('CVVT', 0, 56);
  const cvvtPhaserAlbedo = finish(cvvtC, true);

  // =========================================================================
  // 5. ROLLER TIMING CHAIN LINKED PLATES (ALBEDO + BUMP)
  // =========================================================================
  const [chainC, chainCtx] = makeCanvas(sz(256), sz(64));
  const [chainB, chainBCtx] = makeCanvas(sz(256), sz(64));
  if (scale !== 1) {
    chainCtx.scale(scale, scale);
    chainBCtx.scale(scale, scale);
  }
  chainCtx.fillStyle = '#202630';
  chainCtx.fillRect(0, 0, 256, 64);
  chainBCtx.fillStyle = '#303030';
  chainBCtx.fillRect(0, 0, 256, 64);
  for (let x = 0; x < 256; x += 16) {
    // Outer link figure-8 steel plate
    chainCtx.fillStyle = '#647080';
    chainCtx.fillRect(x + 1, 6, 14, 52);
    chainCtx.fillStyle = '#3c4552';
    chainCtx.fillRect(x + 3, 18, 10, 28);
    // Hardened silver roller pins
    chainCtx.fillStyle = '#cbd5e1';
    chainCtx.beginPath();
    chainCtx.arc(x + 8, 16, 4.2, 0, Math.PI * 2);
    chainCtx.arc(x + 8, 48, 4.2, 0, Math.PI * 2);
    chainCtx.fill();

    chainBCtx.fillStyle = '#e0e0e0';
    chainBCtx.fillRect(x + 2, 8, 12, 48);
    chainBCtx.fillStyle = '#ffffff';
    chainBCtx.beginPath();
    chainBCtx.arc(x + 8, 16, 4.5, 0, Math.PI * 2);
    chainBCtx.arc(x + 8, 48, 4.5, 0, Math.PI * 2);
    chainBCtx.fill();
  }
  const timingChainAlbedo = finish(chainC, true, 12, 1);
  const timingChainBump = finish(chainB, false, 12, 1);

  // =========================================================================
  // 6. MULTI-LAYER STEEL (MLS) EMBOSSED HEAD GASKET (4 Fire-Rings + Coolant Ports)
  // =========================================================================
  const [mlsC, mlsCtx] = makeCanvas(sz(512), sz(256));
  if (scale !== 1) mlsCtx.scale(scale, scale);
  // Dark Viton-coated MLS steel sheet with copper fire-ring beads
  mlsCtx.fillStyle = '#2a221d';
  mlsCtx.fillRect(0, 0, 512, 256);
  mlsCtx.strokeStyle = '#c87d44';
  mlsCtx.lineWidth = 5;
  mlsCtx.strokeRect(10, 10, 492, 236);
  // 4 Inline Cylinder Fire Rings + Water Jacket Slots + Head Bolt Holes
  for (let c = 0; c < 4; c++) {
    const cx = 78 + c * 118;
    const cy = 128;
    // Copper embossed bead ring
    mlsCtx.strokeStyle = '#d98a4a';
    mlsCtx.lineWidth = 8;
    mlsCtx.beginPath();
    mlsCtx.arc(cx, cy, 48, 0, Math.PI * 2);
    mlsCtx.stroke();
    // Dark cylinder bore opening
    mlsCtx.fillStyle = '#090b0f';
    mlsCtx.beginPath();
    mlsCtx.arc(cx, cy, 42, 0, Math.PI * 2);
    mlsCtx.fill();
    // Machined silver fire-ring lip
    mlsCtx.strokeStyle = '#cbd5e1';
    mlsCtx.lineWidth = 2.5;
    mlsCtx.beginPath();
    mlsCtx.arc(cx, cy, 43, 0, Math.PI * 2);
    mlsCtx.stroke();
    // Coolant passages top & bottom
    mlsCtx.fillStyle = '#11161e';
    for (const dy of [-68, 68]) {
      mlsCtx.fillRect(cx - 24, cy + dy - 6, 48, 12);
    }
  }
  // 10 Head-bolt grommet holes
  for (let b = 0; b < 5; b++) {
    const bx = 24 + b * 116;
    for (const by of [28, 228]) {
      mlsCtx.fillStyle = '#94a3b8';
      mlsCtx.beginPath();
      mlsCtx.arc(bx, by, 10, 0, Math.PI * 2);
      mlsCtx.fill();
      mlsCtx.fillStyle = '#090b0f';
      mlsCtx.beginPath();
      mlsCtx.arc(bx, by, 6, 0, Math.PI * 2);
      mlsCtx.fill();
    }
  }
  const mlsGasketAlbedo = finish(mlsC, true);

  // =========================================================================
  // 7. HELICAL COILED STEEL VALVE SPRINGS (ALBEDO + BUMP)
  // =========================================================================
  const [sprC, sprCtx] = makeCanvas(sz(128), sz(128));
  const [sprB, sprBCtx] = makeCanvas(sz(128), sz(128));
  if (scale !== 1) {
    sprCtx.scale(scale, scale);
    sprBCtx.scale(scale, scale);
  }
  sprCtx.fillStyle = '#0b0e13';
  sprCtx.fillRect(0, 0, 128, 128);
  sprBCtx.fillStyle = '#101010';
  sprBCtx.fillRect(0, 0, 128, 128);
  for (let y = -16; y < 144; y += 18) {
    // Diagonal helical coil wire with metallic highlight
    const grad = sprCtx.createLinearGradient(0, y, 0, y + 11);
    grad.addColorStop(0, '#334155');
    grad.addColorStop(0.45, '#e2e8f0');
    grad.addColorStop(1, '#1e293b');
    sprCtx.strokeStyle = grad;
    sprCtx.lineWidth = 9;
    sprCtx.beginPath();
    sprCtx.moveTo(-8, y + 6);
    sprCtx.lineTo(136, y);
    sprCtx.stroke();

    sprBCtx.strokeStyle = '#f0f0f0';
    sprBCtx.lineWidth = 9;
    sprBCtx.beginPath();
    sprBCtx.moveTo(-8, y + 6);
    sprBCtx.lineTo(136, y);
    sprBCtx.stroke();
  }
  const valveSpringAlbedo = finish(sprC, true, 1, 1);
  const valveSpringBump = finish(sprB, false, 1, 1);

  // =========================================================================
  // 8. FORGED PISTON CROWN (4 Valve Reliefs + Carbon Ring + STD Arrow) & SKIRT
  // =========================================================================
  const [pcC, pcCtx] = makeCanvas(sz(256), sz(256));
  if (scale !== 1) pcCtx.scale(scale, scale);
  pcCtx.fillStyle = '#cfd7e0';
  pcCtx.fillRect(0, 0, 256, 256);
  pcCtx.translate(128, 128);
  // Radial CNC lathe turning marks + subtle combustion heat patina
  for (let r = 8; r < 124; r += 2) {
    const shade = 195 + Math.round(hash2d(r, 11, 71) * 35);
    pcCtx.strokeStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    pcCtx.lineWidth = 1.6;
    pcCtx.beginPath();
    pcCtx.arc(0, 0, r, 0, Math.PI * 2);
    pcCtx.stroke();
  }
  // Subtle golden/brown combustion thermal center + outer carbon chamfer
  const heatG = pcCtx.createRadialGradient(0, 0, 14, 0, 0, 124);
  heatG.addColorStop(0, 'rgba(90, 72, 52, 0.28)');
  heatG.addColorStop(0.65, 'rgba(130, 115, 95, 0.14)');
  heatG.addColorStop(0.88, 'rgba(30, 28, 26, 0.42)');
  heatG.addColorStop(1, 'rgba(18, 20, 24, 0.65)');
  pcCtx.fillStyle = heatG;
  pcCtx.beginPath();
  pcCtx.arc(0, 0, 124, 0, Math.PI * 2);
  pcCtx.fill();
  // 4 CNC-machined Valve Relief Pockets (2 larger intake, 2 smaller exhaust)
  const drawRelief = (x: number, y: number, rx: number, ry: number) => {
    pcCtx.fillStyle = 'rgba(42, 48, 58, 0.68)';
    pcCtx.beginPath();
    pcCtx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    pcCtx.fill();
    pcCtx.strokeStyle = '#e2e8f0';
    pcCtx.lineWidth = 2;
    pcCtx.stroke();
  };
  drawRelief(-42, -52, 26, 18);
  drawRelief(42, -52, 26, 18);
  drawRelief(-40, 54, 22, 16);
  drawRelief(40, 54, 22, 16);
  // Laser-etched piston front arrow + spec code
  pcCtx.fillStyle = '#334155';
  pcCtx.font = '700 18px monospace';
  pcCtx.textAlign = 'center';
  pcCtx.fillText('▲ G1.6 STD', 0, 6);
  const pistonCrownAlbedo = finish(pcC, true);

  // Piston Side Skirt (Machined ring lands + dark graphite friction-reducing skirt pad)
  const [psC, psCtx] = makeCanvas(sz(256), sz(128));
  if (scale !== 1) psCtx.scale(scale, scale);
  psCtx.fillStyle = '#c8d1dc';
  psCtx.fillRect(0, 0, 256, 128);
  // Ring grooves near top
  psCtx.fillStyle = '#1e242d';
  psCtx.fillRect(0, 12, 256, 7);
  psCtx.fillRect(0, 26, 256, 7);
  psCtx.fillRect(0, 40, 256, 9);
  // Molybdenum-graphite low-friction black skirt coating panels
  psCtx.fillStyle = '#252b34';
  psCtx.fillRect(24, 62, 76, 56);
  psCtx.fillRect(156, 62, 76, 56);
  // Wrist-pin bore circular reliefs between skirts
  for (const wx of [128, 0, 256]) {
    psCtx.fillStyle = '#0f141b';
    psCtx.beginPath();
    psCtx.arc(wx, 88, 16, 0, Math.PI * 2);
    psCtx.fill();
    psCtx.strokeStyle = '#94a3b8';
    psCtx.lineWidth = 3;
    psCtx.stroke();
  }
  const pistonSkirtAlbedo = finish(psC, true);

  // =========================================================================
  // 9. 45° DIAMOND CROSS-HONED STEEL CYLINDER BORE WALL
  // =========================================================================
  const [honeC, honeCtx] = makeCanvas(sz(256), sz(256));
  if (scale !== 1) honeCtx.scale(scale, scale);
  honeCtx.fillStyle = '#94a0ae';
  honeCtx.fillRect(0, 0, 256, 256);
  honeCtx.strokeStyle = 'rgba(235, 242, 250, 0.34)';
  honeCtx.lineWidth = 1.5;
  for (let i = -256; i < 512; i += 10) {
    honeCtx.beginPath();
    honeCtx.moveTo(i, 0);
    honeCtx.lineTo(i + 256, 256);
    honeCtx.moveTo(i, 256);
    honeCtx.lineTo(i + 256, 0);
    honeCtx.stroke();
  }
  honeCtx.strokeStyle = 'rgba(30, 38, 48, 0.24)';
  for (let i = -256; i < 512; i += 14) {
    honeCtx.beginPath();
    honeCtx.moveTo(i + 5, 0);
    honeCtx.lineTo(i + 261, 256);
    honeCtx.stroke();
  }
  const cylinderHoneAlbedo = finish(honeC, true, 2, 2);

  // =========================================================================
  // 10. CNC-DECKED CYLINDER HEAD TOP DECK (Cam Saddles, Oil Galleries, Bolt Bosses)
  // =========================================================================
  const [hdC, hdCtx] = makeCanvas(sz(512), sz(256));
  if (scale !== 1) hdCtx.scale(scale, scale);
  hdCtx.fillStyle = '#c5ced8';
  hdCtx.fillRect(0, 0, 512, 256);
  // Subtle CNC fly-cut mill swirl streaks across deck
  hdCtx.strokeStyle = 'rgba(255,255,255,0.22)';
  hdCtx.lineWidth = 2;
  for (let x = -128; x < 640; x += 28) {
    hdCtx.beginPath();
    hdCtx.arc(x, 128, 160, -0.7, 0.7);
    hdCtx.stroke();
  }
  // Recessed dark oil valley pockets & cam carrier journal bridges
  hdCtx.fillStyle = '#4a5564';
  hdCtx.fillRect(28, 36, 456, 184);
  for (let j = 0; j < 5; j++) {
    const jx = 22 + j * 112;
    hdCtx.fillStyle = '#d4dce6';
    hdCtx.fillRect(jx, 24, 24, 208);
    // Oil gallery drillings
    hdCtx.fillStyle = '#11161e';
    hdCtx.beginPath();
    hdCtx.arc(jx + 12, 74, 5, 0, Math.PI * 2);
    hdCtx.arc(jx + 12, 182, 5, 0, Math.PI * 2);
    hdCtx.fill();
  }
  // 4 Spark plug center tubes
  for (let c = 0; c < 4; c++) {
    const cx = 88 + c * 112;
    hdCtx.fillStyle = '#94a3b8';
    hdCtx.beginPath();
    hdCtx.arc(cx, 128, 22, 0, Math.PI * 2);
    hdCtx.fill();
    hdCtx.fillStyle = '#0f131a';
    hdCtx.beginPath();
    hdCtx.arc(cx, 128, 14, 0, Math.PI * 2);
    hdCtx.fill();
  }
  const cylinderHeadDeckAlbedo = finish(hdC, true);

  // =========================================================================
  // 10b. OPEN-DECK ENGINE BLOCK TOP DECK (Water Jackets, Oil Drainbacks, Head Bolt Holes)
  // =========================================================================
  const [bdC, bdCtx] = makeCanvas(sz(512), sz(256));
  if (scale !== 1) bdCtx.scale(scale, scale);
  bdCtx.fillStyle = '#9aa5b2';
  bdCtx.fillRect(0, 0, 512, 256);
  // CNC fly-cut machining swirl lines across block deck
  bdCtx.strokeStyle = 'rgba(235, 242, 250, 0.25)';
  bdCtx.lineWidth = 2;
  for (let x = -128; x < 640; x += 22) {
    bdCtx.beginPath();
    bdCtx.arc(x, 128, 170, -0.75, 0.75);
    bdCtx.stroke();
  }
  // Dark recessed open-deck coolant water-jacket moat surrounding all 4 cylinder sleeves!
  bdCtx.fillStyle = '#141921';
  bdCtx.beginPath();
  bdCtx.roundRect(22, 48, 468, 160, 44);
  bdCtx.fill();
  // 4 Machined aluminum cylinder sleeve lands inside water jacket
  for (let c = 0; c < 4; c++) {
    const cx = 86 + c * 114;
    bdCtx.fillStyle = '#c4cdd8';
    bdCtx.beginPath();
    bdCtx.arc(cx, 128, 52, 0, Math.PI * 2);
    bdCtx.fill();
    bdCtx.fillStyle = '#0c1016';
    bdCtx.beginPath();
    bdCtx.arc(cx, 128, 42, 0, Math.PI * 2);
    bdCtx.fill();
  }
  // 10 Threaded M10 Head-Bolt Holes + 6 Oil Return Galleries around perimeter flange
  for (let b = 0; b < 5; b++) {
    const bx = 30 + b * 113;
    for (const by of [24, 232]) {
      bdCtx.fillStyle = '#475569';
      bdCtx.beginPath();
      bdCtx.arc(bx, by, 10, 0, Math.PI * 2);
      bdCtx.fill();
      bdCtx.fillStyle = '#0b0e13';
      bdCtx.beginPath();
      bdCtx.arc(bx, by, 6, 0, Math.PI * 2);
      bdCtx.fill();
    }
  }
  for (let g = 0; g < 4; g++) {
    const gx = 86 + g * 114;
    bdCtx.fillStyle = '#0f141c';
    bdCtx.fillRect(gx - 14, 16, 28, 12);
    bdCtx.fillRect(gx - 14, 228, 28, 12);
  }
  const blockTopDeckAlbedo = finish(bdC, true);

  // =========================================================================
  // 11. MACHINED FLYWHEEL / FLEXPLATE FACE (Ring Gear + Bolt Circle + Cutouts)
  // =========================================================================
  const [fwC, fwCtx] = makeCanvas(sz(256), sz(256));
  if (scale !== 1) fwCtx.scale(scale, scale);
  fwCtx.fillStyle = '#333b46';
  fwCtx.fillRect(0, 0, 256, 256);
  fwCtx.translate(128, 128);
  // Machined friction ring surface
  for (let r = 36; r < 114; r += 2) {
    const v = 96 + Math.round(hash2d(r, 15, 83) * 44);
    fwCtx.strokeStyle = `rgb(${v},${v + 4},${v + 8})`;
    fwCtx.lineWidth = 1.6;
    fwCtx.beginPath();
    fwCtx.arc(0, 0, r, 0, Math.PI * 2);
    fwCtx.stroke();
  }
  // Outer starter ring-gear teeth
  fwCtx.strokeStyle = '#cbd5e1';
  fwCtx.lineWidth = 3;
  for (let t = 0; t < 48; t++) {
    const a = (t / 48) * Math.PI * 2;
    fwCtx.beginPath();
    fwCtx.moveTo(Math.cos(a) * 112, Math.sin(a) * 112);
    fwCtx.lineTo(Math.cos(a) * 126, Math.sin(a) * 126);
    fwCtx.stroke();
  }
  // 6 lightening cutouts & 6 crankshaft flange bolts
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    fwCtx.fillStyle = '#11161e';
    fwCtx.beginPath();
    fwCtx.arc(Math.cos(a) * 78, Math.sin(a) * 78, 16, 0, Math.PI * 2);
    fwCtx.fill();
    fwCtx.fillStyle = '#e2e8f0';
    fwCtx.beginPath();
    fwCtx.arc(Math.cos(a + 0.52) * 26, Math.sin(a + 0.52) * 26, 5, 0, Math.PI * 2);
    fwCtx.fill();
  }
  const flywheelFaceAlbedo = finish(fwC, true);

  // =========================================================================
  // 12. STAMPED POWDER-COATED DARK STEEL (Oil sump pan, core support, brackets)
  // =========================================================================
  const [stC, stCtx] = makeCanvas(sz(256), sz(256));
  const [stB, stBCtx] = makeCanvas(sz(128), sz(128));
  if (scale !== 1) {
    stCtx.scale(scale, scale);
    stBCtx.scale(scale, scale);
  }
  stCtx.fillStyle = '#1b2028';
  stCtx.fillRect(0, 0, 256, 256);
  stBCtx.fillStyle = '#787878';
  stBCtx.fillRect(0, 0, 128, 128);
  // Wrinkle powder-coat speckle + stamped stiffening ribs
  for (let i = 0; i < 3200; i++) {
    const x = Math.floor(hash2d(i, 1, 97) * 256);
    const y = Math.floor(hash2d(i, 2, 97) * 256);
    const v = 20 + Math.round(hash2d(i, 3, 97) * 26);
    stCtx.fillStyle = `rgb(${v},${v + 3},${v + 7})`;
    stCtx.fillRect(x, y, 2, 2);
  }
  for (let y = 24; y < 256; y += 44) {
    stCtx.fillStyle = 'rgba(255,255,255,0.06)';
    stCtx.fillRect(16, y, 224, 6);
    stCtx.fillStyle = 'rgba(0,0,0,0.35)';
    stCtx.fillRect(16, y + 6, 224, 4);

    stBCtx.fillStyle = '#d4d4d4';
    stBCtx.fillRect(8, Math.round(y / 2), 112, 4);
    stBCtx.fillStyle = '#383838';
    stBCtx.fillRect(8, Math.round(y / 2) + 4, 112, 2);
  }
  const stampedSteelAlbedo = finish(stC, true, 2, 2);
  const stampedSteelBump = finish(stB, false, 2, 2);

  // =========================================================================
  // 13. MOLDED VITON ELASTOMER GASKET & STAINLESS OIL PICKUP STRAINER MESH
  // =========================================================================
  const [vitC, vitCtx] = makeCanvas(sz(128), sz(128));
  if (scale !== 1) vitCtx.scale(scale, scale);
  vitCtx.fillStyle = '#15664b';
  vitCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    vitCtx.fillStyle = y % 16 === 0 ? '#1d8260' : '#0f4c37';
    vitCtx.fillRect(0, y, 128, 4);
  }
  const vitonGasketAlbedo = finish(vitC, true, 4, 1);

  const [meshC, meshCtx] = makeCanvas(sz(128), sz(128));
  if (scale !== 1) meshCtx.scale(scale, scale);
  meshCtx.fillStyle = '#181e26';
  meshCtx.fillRect(0, 0, 128, 128);
  meshCtx.strokeStyle = '#9aa7b8';
  meshCtx.lineWidth = 2.5;
  for (let i = 0; i < 128; i += 8) {
    meshCtx.beginPath();
    meshCtx.moveTo(i, 0);
    meshCtx.lineTo(i, 128);
    meshCtx.moveTo(0, i);
    meshCtx.lineTo(128, i);
    meshCtx.stroke();
  }
  const wireMeshScreenAlbedo = finish(meshC, true, 3, 3);

  // =========================================================================
  // 14. CROSS-RIBBED DIE-CAST TRANSAXLE / ENGINE BLOCK STRUCTURAL WEBBING BUMP
  // =========================================================================
  const [ribC, ribCtx] = makeCanvas(sz(256), sz(256));
  if (scale !== 1) ribCtx.scale(scale, scale);
  ribCtx.fillStyle = '#606060';
  ribCtx.fillRect(0, 0, 256, 256);
  ribCtx.strokeStyle = '#e8e8e8';
  ribCtx.lineWidth = 8;
  for (let i = 0; i < 256; i += 42) {
    ribCtx.beginPath();
    ribCtx.moveTo(i, 0);
    ribCtx.lineTo(i, 256);
    ribCtx.moveTo(0, i);
    ribCtx.lineTo(256, i);
    ribCtx.stroke();
  }
  const transaxleRibbedBump = finish(ribC, false, 2, 2);

  // =========================================================================
  // 15. CORRUGATED CONVOLUTED WIRING LOOM (ALBEDO + BUMP)
  // =========================================================================
  const [loomC, loomCtx] = makeCanvas(sz(128), sz(64));
  const [loomB, loomBCtx] = makeCanvas(sz(128), sz(64));
  if (scale !== 1) {
    loomCtx.scale(scale, scale);
    loomBCtx.scale(scale, scale);
  }
  for (let x = 0; x < 128; x += 8) {
    loomCtx.fillStyle = '#242933';
    loomCtx.fillRect(x, 0, 5, 64);
    loomCtx.fillStyle = '#0a0c10';
    loomCtx.fillRect(x + 5, 0, 3, 64);

    loomBCtx.fillStyle = '#efefef';
    loomBCtx.fillRect(x, 0, 5, 64);
    loomBCtx.fillStyle = '#181818';
    loomBCtx.fillRect(x + 5, 0, 3, 64);
  }
  const corrugatedLoomAlbedo = finish(loomC, true, 16, 1);
  const corrugatedLoomBump = finish(loomB, false, 16, 1);

  // =========================================================================
  // 16. BRAIDED STAINLESS STEEL FUEL HOSE (ALBEDO + BUMP)
  // =========================================================================
  const [brC, brCtx] = makeCanvas(sz(128), sz(128));
  const [brB, brBCtx] = makeCanvas(sz(128), sz(128));
  if (scale !== 1) {
    brCtx.scale(scale, scale);
    brBCtx.scale(scale, scale);
  }
  brCtx.fillStyle = '#525c69';
  brCtx.fillRect(0, 0, 128, 128);
  brBCtx.fillStyle = '#404040';
  brBCtx.fillRect(0, 0, 128, 128);
  for (let i = -128; i < 256; i += 12) {
    brCtx.strokeStyle = '#dce4ee';
    brCtx.lineWidth = 4.5;
    brCtx.beginPath();
    brCtx.moveTo(i, 0);
    brCtx.lineTo(i + 128, 128);
    brCtx.stroke();
    brCtx.strokeStyle = '#9aa6b5';
    brCtx.beginPath();
    brCtx.moveTo(i, 128);
    brCtx.lineTo(i + 128, 0);
    brCtx.stroke();

    brBCtx.strokeStyle = '#ececec';
    brBCtx.lineWidth = 4.5;
    brBCtx.beginPath();
    brBCtx.moveTo(i, 0);
    brBCtx.lineTo(i + 128, 128);
    brBCtx.moveTo(i, 128);
    brBCtx.lineTo(i + 128, 0);
    brBCtx.stroke();
  }
  const braidedSteelHoseAlbedo = finish(brC, true, 10, 2);
  const braidedSteelHoseBump = finish(brB, false, 10, 2);

  // =========================================================================
  // 17. DIMPLED EMBOSSED ALUMINUM EXHAUST HEAT SHIELD (ALBEDO + BUMP)
  // =========================================================================
  const [hsC, hsCtx] = makeCanvas(sz(128), sz(128));
  const [hsB, hsBCtx] = makeCanvas(sz(128), sz(128));
  if (scale !== 1) {
    hsCtx.scale(scale, scale);
    hsBCtx.scale(scale, scale);
  }
  hsCtx.fillStyle = '#bfc8d2';
  hsCtx.fillRect(0, 0, 128, 128);
  hsBCtx.fillStyle = '#7c7c7c';
  hsBCtx.fillRect(0, 0, 128, 128);
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const cx = col * 16 + (row % 2 === 0 ? 4 : 12);
      const cy = row * 16 + 8;
      const g = hsCtx.createRadialGradient(cx - 2, cy - 2, 1, cx, cy, 6.5);
      g.addColorStop(0, '#eef4fa');
      g.addColorStop(0.65, '#9ea9b5');
      g.addColorStop(1, '#6a7480');
      hsCtx.fillStyle = g;
      hsCtx.beginPath();
      hsCtx.arc(cx, cy, 6, 0, Math.PI * 2);
      hsCtx.fill();

      const bg = hsBCtx.createRadialGradient(cx, cy, 1, cx, cy, 6.5);
      bg.addColorStop(0, '#ffffff');
      bg.addColorStop(1, '#303030');
      hsBCtx.fillStyle = bg;
      hsBCtx.beginPath();
      hsBCtx.arc(cx, cy, 6, 0, Math.PI * 2);
      hsBCtx.fill();
    }
  }
  const heatShieldDimpleAlbedo = finish(hsC, true, 3, 2);
  const heatShieldDimpleBump = finish(hsB, false, 3, 2);

  // =========================================================================
  // 18. 6-RIBBED EPDM SERPENTINE BELT (ALBEDO + BUMP)
  // =========================================================================
  const [beltC, beltCtx] = makeCanvas(sz(128), sz(128));
  const [beltB, beltBCtx] = makeCanvas(sz(128), sz(128));
  if (scale !== 1) {
    beltCtx.scale(scale, scale);
    beltBCtx.scale(scale, scale);
  }
  beltCtx.fillStyle = '#181b21';
  beltCtx.fillRect(0, 0, 128, 128);
  beltBCtx.fillStyle = '#303030';
  beltBCtx.fillRect(0, 0, 128, 128);
  for (let y = 4; y < 128; y += 20) {
    beltCtx.fillStyle = '#2b303a';
    beltCtx.fillRect(0, y, 128, 10);
    beltBCtx.fillStyle = '#e6e6e6';
    beltBCtx.fillRect(0, y, 128, 10);
  }
  beltCtx.fillStyle = 'rgba(203, 213, 225, 0.55)';
  beltCtx.font = '700 13px monospace';
  beltCtx.fillText('6PK1255 EPDM', 12, 68);
  const ribbedBeltAlbedo = finish(beltC, true, 8, 1);
  const ribbedBeltBump = finish(beltB, false, 8, 1);

  // =========================================================================
  // 19. WOUND ENAMELED COPPER ALTERNATOR STATOR COILS (ALBEDO + BUMP)
  // =========================================================================
  const [cuC, cuCtx] = makeCanvas(sz(128), sz(128));
  const [cuB, cuBCtx] = makeCanvas(sz(128), sz(128));
  if (scale !== 1) {
    cuCtx.scale(scale, scale);
    cuBCtx.scale(scale, scale);
  }
  cuCtx.fillStyle = '#6c3818';
  cuCtx.fillRect(0, 0, 128, 128);
  cuBCtx.fillStyle = '#282828';
  cuBCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 6) {
    const cg = cuCtx.createLinearGradient(0, y, 0, y + 6);
    cg.addColorStop(0, '#5a2d11');
    cg.addColorStop(0.5, '#df8845');
    cg.addColorStop(1, '#4d250d');
    cuCtx.fillStyle = cg;
    cuCtx.fillRect(0, y, 128, 5);

    cuBCtx.fillStyle = '#ececec';
    cuBCtx.fillRect(0, y + 1, 128, 3);
  }
  const copperWindingAlbedo = finish(cuC, true, 3, 2);
  const copperWindingBump = finish(cuB, false, 3, 2);

  // =========================================================================
  // 20. REINFORCED EPDM COOLANT HOSE RUBBER & GLASS-FILLED MOLDED PLASTIC
  // =========================================================================
  const [epC, epCtx] = makeCanvas(sz(128), sz(128));
  const [epB, epBCtx] = makeCanvas(sz(128), sz(128));
  if (scale !== 1) {
    epCtx.scale(scale, scale);
    epBCtx.scale(scale, scale);
  }
  epCtx.fillStyle = '#171a20';
  epCtx.fillRect(0, 0, 128, 128);
  epBCtx.fillStyle = '#7a7a7a';
  epBCtx.fillRect(0, 0, 128, 128);
  // Subtle fabric-wrapped vulcanized rubber weave
  for (let y = 0; y < 128; y += 4) {
    for (let x = 0; x < 128; x += 4) {
      const bright = (x + y) % 8 === 0;
      epCtx.fillStyle = bright ? '#22262e' : '#13161b';
      epCtx.fillRect(x, y, 3, 3);
      epBCtx.fillStyle = bright ? '#9e9e9e' : '#646464';
      epBCtx.fillRect(x, y, 3, 3);
    }
  }
  const epdmRubberAlbedo = finish(epC, true, 6, 3);
  const epdmRubberBump = finish(epB, false, 6, 3);

  const [plC, plCtx] = makeCanvas(sz(128), sz(128));
  const [plB, plBCtx] = makeCanvas(sz(128), sz(128));
  if (scale !== 1) {
    plCtx.scale(scale, scale);
    plBCtx.scale(scale, scale);
  }
  plCtx.fillStyle = '#1c2027';
  plCtx.fillRect(0, 0, 128, 128);
  plBCtx.fillStyle = '#808080';
  plBCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 2400; i++) {
    const x = Math.floor(hash2d(i, 1, 131) * 128);
    const y = Math.floor(hash2d(i, 2, 131) * 128);
    const n = hash2d(i, 3, 131);
    const v = Math.round(22 + n * 24);
    plCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    plCtx.fillRect(x, y, 2, 2);
    const b = Math.round(92 + n * 76);
    plBCtx.fillStyle = `rgb(${b},${b},${b})`;
    plBCtx.fillRect(x, y, 2, 2);
  }
  const moldedPlasticAlbedo = finish(plC, true, 3, 3);
  const moldedPlasticBump = finish(plB, false, 3, 3);

  // =========================================================================
  // 21. FIREWALL ACOUSTIC INSULATION MAT + PLEATED CELLULOSE AIR FILTER PAPER
  // =========================================================================
  const [fwAC, fwACtx] = makeCanvas(sz(128), sz(128));
  const [fwAB, fwABCtx] = makeCanvas(sz(128), sz(128));
  if (scale !== 1) {
    fwACtx.scale(scale, scale);
    fwABCtx.scale(scale, scale);
  }
  fwACtx.fillStyle = '#1e222a';
  fwACtx.fillRect(0, 0, 128, 128);
  fwABCtx.fillStyle = '#505050';
  fwABCtx.fillRect(0, 0, 128, 128);
  fwACtx.strokeStyle = '#2d333f';
  fwACtx.lineWidth = 2;
  fwABCtx.strokeStyle = '#d8d8d8';
  fwABCtx.lineWidth = 3;
  for (let i = -128; i < 256; i += 24) {
    fwACtx.beginPath();
    fwACtx.moveTo(i, 0);
    fwACtx.lineTo(i + 128, 128);
    fwACtx.moveTo(i, 128);
    fwACtx.lineTo(i + 128, 0);
    fwACtx.stroke();

    fwABCtx.beginPath();
    fwABCtx.moveTo(i, 0);
    fwABCtx.lineTo(i + 128, 128);
    fwABCtx.moveTo(i, 128);
    fwABCtx.lineTo(i + 128, 0);
    fwABCtx.stroke();
  }
  const firewallAcousticAlbedo = finish(fwAC, true, 4, 2);
  const firewallAcousticBump = finish(fwAB, false, 4, 2);

  const [fpC, fpCtx] = makeCanvas(sz(128), sz(128));
  if (scale !== 1) fpCtx.scale(scale, scale);
  fpCtx.fillStyle = '#ebd498';
  fpCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1600; i++) {
    const x = Math.floor(hash2d(i, 1, 151) * 128);
    const y = Math.floor(hash2d(i, 2, 151) * 128);
    const v = Math.round(200 + hash2d(i, 3, 151) * 44);
    fpCtx.fillStyle = `rgba(${v},${Math.round(v * 0.87)},${Math.round(v * 0.56)},0.55)`;
    fpCtx.fillRect(x, y, 3, 1);
  }
  const filterPaperAlbedo = finish(fpC, true, 2, 2);

  // =========================================================================
  // 22. FACTORY PRINTED CAPS & BOSCH ECU SPEC STICKER
  // =========================================================================
  const [ocC, ocCtx] = makeCanvas(sz(128), sz(128));
  if (scale !== 1) ocCtx.scale(scale, scale);
  ocCtx.fillStyle = '#181c22';
  ocCtx.fillRect(0, 0, 128, 128);
  ocCtx.strokeStyle = '#eab308';
  ocCtx.lineWidth = 4;
  ocCtx.beginPath();
  ocCtx.arc(64, 64, 54, 0, Math.PI * 2);
  ocCtx.stroke();
  ocCtx.fillStyle = '#facc15';
  ocCtx.font = '700 18px sans-serif';
  ocCtx.textAlign = 'center';
  ocCtx.fillText('SAE', 64, 52);
  ocCtx.font = '700 22px monospace';
  ocCtx.fillText('0W-20', 64, 80);
  ocCtx.font = '600 11px sans-serif';
  ocCtx.fillStyle = '#cbd5e1';
  ocCtx.fillText('ENGINE OIL', 64, 102);
  const oilCapTopAlbedo = finish(ocC, true);

  const [ecuC, ecuCtx] = makeCanvas(sz(256), sz(256));
  if (scale !== 1) ecuCtx.scale(scale, scale);
  ecuCtx.fillStyle = '#b9c3ce';
  ecuCtx.fillRect(0, 0, 256, 256);
  // White Bosch/Hyundai Kefico factory ECU barcode sticker
  ecuCtx.fillStyle = '#f1f5f9';
  ecuCtx.fillRect(22, 28, 212, 200);
  ecuCtx.fillStyle = '#002c5f';
  ecuCtx.fillRect(22, 28, 212, 36);
  ecuCtx.fillStyle = '#ffffff';
  ecuCtx.font = '700 16px sans-serif';
  ecuCtx.fillText('HYUNDAI KEFICO · ECU', 32, 52);
  ecuCtx.fillStyle = '#0f172a';
  ecuCtx.font = '700 18px monospace';
  ecuCtx.fillText('MEG17.9.21 G1.6', 32, 92);
  ecuCtx.font = '600 13px monospace';
  ecuCtx.fillText('39110-2B340  12V', 32, 118);
  // Barcode lines
  ecuCtx.fillStyle = '#0f172a';
  for (let x = 36; x < 216; x += 4) {
    const w = hash2d(x, 3, 173) > 0.5 ? 2.5 : 1.2;
    ecuCtx.fillRect(x, 140, w, 46);
  }
  ecuCtx.fillStyle = '#475569';
  ecuCtx.font = '600 12px monospace';
  ecuCtx.fillText('MADE IN KOREA · BOSCH', 32, 210);
  const ecuLabelAlbedo = finish(ecuC, true);

  const [ccC, ccCtx] = makeCanvas(sz(128), sz(128));
  if (scale !== 1) ccCtx.scale(scale, scale);
  ccCtx.fillStyle = '#eab308';
  ccCtx.fillRect(0, 0, 128, 128);
  ccCtx.strokeStyle = '#1e293b';
  ccCtx.lineWidth = 4;
  ccCtx.beginPath();
  ccCtx.arc(64, 64, 52, 0, Math.PI * 2);
  ccCtx.stroke();
  ccCtx.fillStyle = '#0f172a';
  ccCtx.font = '700 15px sans-serif';
  ccCtx.textAlign = 'center';
  ccCtx.fillText('CAUTION', 64, 48);
  ccCtx.font = '700 18px monospace';
  ccCtx.fillText('1.1 BAR', 64, 72);
  ccCtx.font = '600 11px sans-serif';
  ccCtx.fillText('HOT COOLANT', 64, 96);
  const coolantCapAlbedo = finish(ccC, true);

  const [wcC, wcCtx] = makeCanvas(sz(128), sz(128));
  if (scale !== 1) wcCtx.scale(scale, scale);
  wcCtx.fillStyle = '#1d68c4';
  wcCtx.fillRect(0, 0, 128, 128);
  wcCtx.strokeStyle = '#ffffff';
  wcCtx.lineWidth = 5;
  wcCtx.beginPath();
  wcCtx.arc(64, 72, 34, Math.PI * 1.15, Math.PI * 1.85);
  wcCtx.stroke();
  wcCtx.beginPath();
  wcCtx.moveTo(64, 90);
  wcCtx.lineTo(44, 50);
  wcCtx.moveTo(64, 90);
  wcCtx.lineTo(84, 50);
  wcCtx.stroke();
  wcCtx.fillStyle = '#ffffff';
  wcCtx.font = '700 12px sans-serif';
  wcCtx.textAlign = 'center';
  wcCtx.fillText('WASHER', 64, 110);
  const washerCapAlbedo = finish(wcC, true);

  // =========================================================================
  // 23. CABIN INTERIOR SURFACES (Dash Pebble-Grain, Tufted Carpet, Headliner, Seatbelt, Manual)
  // =========================================================================
  const [dgC, dgCtx] = makeCanvas(sz(128), sz(128));
  const [dgB, dgBCtx] = makeCanvas(sz(128), sz(128));
  if (scale !== 1) {
    dgCtx.scale(scale, scale);
    dgBCtx.scale(scale, scale);
  }
  dgCtx.fillStyle = '#22262f';
  dgCtx.fillRect(0, 0, 128, 128);
  dgBCtx.fillStyle = '#787878';
  dgBCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 2600; i++) {
    const x = Math.floor(hash2d(i, 1, 211) * 128);
    const y = Math.floor(hash2d(i, 2, 211) * 128);
    const n = hash2d(i, 3, 211);
    const v = Math.round(28 + n * 18);
    dgCtx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    dgCtx.fillRect(x, y, 2, 2);
    const b = Math.round(92 + n * 74);
    dgBCtx.fillStyle = `rgb(${b},${b},${b})`;
    dgBCtx.fillRect(x, y, 2, 2);
  }
  const dashGrainAlbedo = finish(dgC, true, 6, 4);
  const dashGrainBump = finish(dgB, false, 6, 4);

  // Tufted Cut-Pile Automotive Carpet
  const [cpC, cpCtx] = makeCanvas(sz(128), sz(128));
  const [cpB, cpBCtx] = makeCanvas(sz(128), sz(128));
  if (scale !== 1) {
    cpCtx.scale(scale, scale);
    cpBCtx.scale(scale, scale);
  }
  cpCtx.fillStyle = '#c8c8c8'; // White-tinted so material color tints it accurately (black or beige)!
  cpCtx.fillRect(0, 0, 128, 128);
  cpBCtx.fillStyle = '#606060';
  cpBCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 3200; i++) {
    const x = Math.floor(hash2d(i, 1, 223) * 128);
    const y = Math.floor(hash2d(i, 2, 223) * 128);
    const n = hash2d(i, 3, 223);
    const v = Math.round(150 + n * 105);
    cpCtx.fillStyle = `rgb(${v},${v},${v})`;
    cpCtx.fillRect(x, y, 2, 3);
    const b = Math.round(45 + n * 185);
    cpBCtx.fillStyle = `rgb(${b},${b},${b})`;
    cpBCtx.fillRect(x, y, 2, 2);
  }
  const carpetFiberAlbedo = finish(cpC, true, 8, 8);
  const carpetFiberBump = finish(cpB, false, 8, 8);

  // Fine Knit Tricot Headliner
  const [hlC, hlCtx] = makeCanvas(sz(128), sz(128));
  const [hlB, hlBCtx] = makeCanvas(sz(128), sz(128));
  if (scale !== 1) {
    hlCtx.scale(scale, scale);
    hlBCtx.scale(scale, scale);
  }
  hlCtx.fillStyle = '#ececec';
  hlCtx.fillRect(0, 0, 128, 128);
  hlBCtx.fillStyle = '#808080';
  hlBCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    for (let x = 0; x < 128; x += 4) {
      const alt = ((x + y) / 4) % 2 === 0;
      hlCtx.fillStyle = alt ? '#f6f6f6' : '#dcdcdc';
      hlCtx.fillRect(x, y, 3, 2);
      hlBCtx.fillStyle = alt ? '#a2a2a2' : '#666666';
      hlBCtx.fillRect(x, y, 3, 2);
    }
  }
  const headlinerKnitAlbedo = finish(hlC, true, 8, 8);
  const headlinerKnitBump = finish(hlB, false, 8, 8);

  // Herringbone Woven Seatbelt Webbing
  const [sbC, sbCtx] = makeCanvas(sz(128), sz(128));
  const [sbB, sbBCtx] = makeCanvas(sz(128), sz(128));
  if (scale !== 1) {
    sbCtx.scale(scale, scale);
    sbBCtx.scale(scale, scale);
  }
  sbCtx.fillStyle = '#1b1f26';
  sbCtx.fillRect(0, 0, 128, 128);
  sbBCtx.fillStyle = '#505050';
  sbBCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) {
    for (let col = 0; col < 4; col++) {
      const dir = col % 2 === 0 ? 1 : -1;
      const x0 = col * 32;
      sbCtx.strokeStyle = '#303744';
      sbCtx.lineWidth = 3;
      sbCtx.beginPath();
      sbCtx.moveTo(x0, y + (dir > 0 ? 0 : 8));
      sbCtx.lineTo(x0 + 32, y + (dir > 0 ? 8 : 0));
      sbCtx.stroke();

      sbBCtx.strokeStyle = '#d4d4d4';
      sbBCtx.lineWidth = 3;
      sbBCtx.beginPath();
      sbBCtx.moveTo(x0, y + (dir > 0 ? 0 : 8));
      sbBCtx.lineTo(x0 + 32, y + (dir > 0 ? 8 : 0));
      sbBCtx.stroke();
    }
  }
  const seatbeltWeaveAlbedo = finish(sbC, true, 1, 8);
  const seatbeltWeaveBump = finish(sbB, false, 1, 8);

  // Ribbed All-Weather Rubber Mat & Pedal Pad Tread Bump
  const [rmB, rmBCtx] = makeCanvas(sz(128), sz(128));
  if (scale !== 1) rmBCtx.scale(scale, scale);
  rmBCtx.fillStyle = '#353535';
  rmBCtx.fillRect(0, 0, 128, 128);
  rmBCtx.fillStyle = '#e5e5e5';
  for (let y = 8; y < 128; y += 16) {
    rmBCtx.fillRect(8, y, 112, 6);
  }
  const rubberMatTreadBump = finish(rmB, false, 2, 3);

  // Printed 2020 Hyundai Accent Owner's Manual Cover
  const [manC, manCtx] = makeCanvas(sz(256), sz(192));
  if (scale !== 1) manCtx.scale(scale, scale);
  manCtx.fillStyle = '#0c2a4d';
  manCtx.fillRect(0, 0, 256, 192);
  manCtx.fillStyle = '#1e4b85';
  manCtx.fillRect(0, 0, 256, 44);
  manCtx.fillStyle = '#ffffff';
  manCtx.font = '700 20px sans-serif';
  manCtx.fillText('HYUNDAI', 20, 30);
  manCtx.fillStyle = '#38bdf8';
  manCtx.fillRect(20, 62, 216, 4);
  manCtx.fillStyle = '#f8fafc';
  manCtx.font = '700 24px sans-serif';
  manCtx.fillText('2020 ACCENT', 20, 102);
  manCtx.fillStyle = '#cbd5e1';
  manCtx.font = '600 15px monospace';
  manCtx.fillText("OWNER'S MANUAL", 20, 132);
  manCtx.font = '500 12px sans-serif';
  manCtx.fillStyle = '#94a3b8';
  manCtx.fillText('SMARTSTREAM G1.6 · IVT', 20, 166);
  const ownersManualAlbedo = finish(manC, true);

  return {
    castAlumAlbedo,
    castAlumRoughness,
    honedSteelAlbedo,
    forgedSteelAlbedo,
    forgedSteelBump,
    cvvtPhaserAlbedo,
    timingChainAlbedo,
    timingChainBump,
    mlsGasketAlbedo,
    valveSpringAlbedo,
    valveSpringBump,
    pistonCrownAlbedo,
    pistonSkirtAlbedo,
    cylinderHoneAlbedo,
    cylinderHeadDeckAlbedo,
    blockTopDeckAlbedo,
    flywheelFaceAlbedo,
    stampedSteelAlbedo,
    stampedSteelBump,
    vitonGasketAlbedo,
    wireMeshScreenAlbedo,
    transaxleRibbedBump,
    corrugatedLoomAlbedo,
    corrugatedLoomBump,
    braidedSteelHoseAlbedo,
    braidedSteelHoseBump,
    heatShieldDimpleAlbedo,
    heatShieldDimpleBump,
    ribbedBeltAlbedo,
    ribbedBeltBump,
    copperWindingAlbedo,
    copperWindingBump,
    epdmRubberAlbedo,
    epdmRubberBump,
    moldedPlasticAlbedo,
    moldedPlasticBump,
    firewallAcousticAlbedo,
    firewallAcousticBump,
    filterPaperAlbedo,
    oilCapTopAlbedo,
    ecuLabelAlbedo,
    coolantCapAlbedo,
    washerCapAlbedo,
    dashGrainAlbedo,
    dashGrainBump,
    carpetFiberAlbedo,
    carpetFiberBump,
    headlinerKnitAlbedo,
    headlinerKnitBump,
    seatbeltWeaveAlbedo,
    seatbeltWeaveBump,
    rubberMatTreadBump,
    ownersManualAlbedo,
    dispose: () => {
      for (const tex of textures) {
        tex.dispose();
      }
    },
  };
}

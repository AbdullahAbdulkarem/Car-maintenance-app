import * as THREE from 'three';
import { createInternalTextureSuite, InternalTextureSuite } from './internalTextures';

export interface CarTextureBundle {
  studioEnvMap: THREE.DataTexture;
  studioEnvMapDaylight: THREE.DataTexture;
  floorDiffuse: THREE.CanvasTexture;
  floorRoughness: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  tireBump: THREE.CanvasTexture;
  tireSidewall: THREE.CanvasTexture;
  brakeRotor: THREE.CanvasTexture;
  grilleMesh: THREE.CanvasTexture;
  clothBump: THREE.CanvasTexture;
  gaugeCluster: THREE.CanvasTexture;
  infotainment: THREE.CanvasTexture;
  infotainmentScreens: Record<'home' | 'radio' | 'camera' | 'climate', THREE.CanvasTexture>;
  engineCover: THREE.CanvasTexture;
  batteryLabel: THREE.CanvasTexture;
  fuseDiagram: THREE.CanvasTexture;
  radiatorCore: THREE.CanvasTexture;
  slamPanelDecals: THREE.CanvasTexture;
  licensePlate: THREE.CanvasTexture;
  rearBadgeAccent: THREE.CanvasTexture;
  rearBadgeSe: THREE.CanvasTexture;
  castAlumBump: THREE.CanvasTexture;
  brushedMetalBump: THREE.CanvasTexture;
  paintFlakeNormal: THREE.CanvasTexture;
  lightGlowSprite: THREE.CanvasTexture;
  wheelShadowDisc: THREE.CanvasTexture;
  readonly internals: InternalTextureSuite;
  hasInternalsBaked: () => boolean;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context unavailable for procedural textures');
  }
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a true High-Dynamic-Range (HalfFloatType RGBA) equirectangular automotive
 * light-studio environment map with real >1.0 HDR luminance (up to 14.0 on overhead
 * softbox canopies and crisp studio light banks). WebGL2 supports HalfFloatType +
 * LinearFilter natively on all mobile & desktop GPUs without extensions, giving clearcoat
 * paint, glass, chrome, and machined aluminum authentic studio photography reflections.
 */
function createHdrStudioEnvTexture(
  mode: 'dark' | 'daylight',
  scale = 1,
): THREE.DataTexture {
  const w = scale < 1 ? 256 : 512;
  const h = scale < 1 ? 128 : 256;
  const data = new Uint16Array(w * h * 4);
  const toHalf = THREE.DataUtils.toHalfFloat;

  const isDay = mode === 'daylight';

  // Studio softboxes in normalized equirectangular UV coordinates (u: 0..1 azimuth, v: 0..1 top->bottom)
  interface HdrLightBank {
    u0: number;
    u1: number;
    v0: number;
    v1: number;
    softness: number;
    r: number;
    g: number;
    b: number;
  }

  const banks: HdrLightBank[] = isDay
    ? [
        // Gallery White: true high-EV architectural skylight strips + clean side fill banks
        { u0: 0.12, u1: 0.88, v0: 0.045, v1: 0.115, softness: 0.028, r: 9.2, g: 9.1, b: 9.0 },
        { u0: 0.18, u1: 0.82, v0: 0.175, v1: 0.225, softness: 0.024, r: 6.4, g: 6.6, b: 6.9 },
        { u0: 0.06, u1: 0.34, v0: 0.31, v1: 0.42, softness: 0.032, r: 4.8, g: 4.7, b: 4.55 },
        { u0: 0.62, u1: 0.9, v0: 0.31, v1: 0.42, softness: 0.032, r: 4.1, g: 4.35, b: 4.7 },
        { u0: 0.42, u1: 0.54, v0: 0.35, v1: 0.41, softness: 0.025, r: 3.4, g: 3.5, b: 3.65 },
      ]
    : [
        // Obsidian Commercial Light-Tunnel: true 13-15 EV overhead softbox strips with crisp dark bays between
        { u0: 0.12, u1: 0.88, v0: 0.055, v1: 0.105, softness: 0.016, r: 14.5, g: 14.2, b: 13.8 },
        { u0: 0.18, u1: 0.82, v0: 0.165, v1: 0.198, softness: 0.014, r: 9.6, g: 10.0, b: 10.8 },
        // Warm key flank softbox (sculpts right body crease with razor-sharp specular shoulder line)
        { u0: 0.07, u1: 0.34, v0: 0.315, v1: 0.395, softness: 0.022, r: 8.8, g: 8.1, b: 7.2 },
        // Cool architectural fill flank softbox (sculpts left body crease)
        { u0: 0.63, u1: 0.91, v0: 0.315, v1: 0.395, softness: 0.022, r: 6.8, g: 7.7, b: 9.2 },
        // Crisp rear rim accent strip
        { u0: 0.43, u1: 0.56, v0: 0.355, v1: 0.405, softness: 0.016, r: 7.2, g: 7.6, b: 8.4 },
      ];

  const smoothstep = (edge0: number, edge1: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-5, edge1 - edge0)));
    return t * t * (3 - 2 * t);
  };

  for (let y = 0; y < h; y++) {
    // Three.js DataTexture row 0 is bottom by default unless flipY = true; keep flipY = false and map v=0 as zenith (top)
    const v = 1 - (y + 0.5) / h;

    // Base studio cyclorama ambient luminance (true linear HDR)
    let baseR: number;
    let baseG: number;
    let baseB: number;

    if (isDay) {
      if (v < 0.48) {
        const t = v / 0.48;
        baseR = 0.52 + t * 0.38;
        baseG = 0.54 + t * 0.38;
        baseB = 0.58 + t * 0.36;
      } else if (v < 0.53) {
        // Subtle crisp white gallery horizon bounce
        const peak = 1 - Math.abs(v - 0.5) / 0.03;
        baseR = 0.88 + peak * 0.65;
        baseG = 0.9 + peak * 0.65;
        baseB = 0.94 + peak * 0.68;
      } else {
        const t = (v - 0.53) / 0.47;
        baseR = 0.62 - t * 0.38;
        baseG = 0.64 - t * 0.38;
        baseB = 0.68 - t * 0.39;
      }
    } else {
      if (v < 0.47) {
        const t = v / 0.47;
        baseR = 0.015 + t * 0.055;
        baseG = 0.018 + t * 0.065;
        baseB = 0.024 + t * 0.085;
      } else if (v < 0.525) {
        // Razor-sharp automotive horizon highlight line for sculptural body reflections
        const peak = Math.exp(-Math.pow((v - 0.495) / 0.013, 2));
        baseR = 0.08 + peak * 1.75;
        baseG = 0.095 + peak * 1.9;
        baseB = 0.12 + peak * 2.15;
      } else {
        const t = (v - 0.525) / 0.475;
        const floorBounce = Math.exp(-t * 4.5) * 0.14;
        baseR = 0.014 + floorBounce * 0.9;
        baseG = 0.016 + floorBounce * 0.96;
        baseB = 0.02 + floorBounce * 1.08;
      }
    }

    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w;
      let r = baseR;
      let g = baseG;
      let b = baseB;

      for (let k = 0; k < banks.length; k++) {
        const bank = banks[k];
        const du = Math.max(0, Math.max(bank.u0 - u, u - bank.u1));
        const dv = Math.max(0, Math.max(bank.v0 - v, v - bank.v1));
        const dist = Math.hypot(du, dv);
        if (dist < bank.softness * 2.5) {
          const core = 1 - smoothstep(0, bank.softness, dist);
          const halo = (1 - smoothstep(0, bank.softness * 2.4, dist)) * 0.22;
          const weight = core + halo;
          r += bank.r * weight;
          g += bank.g * weight;
          b += bank.b * weight;
        }
      }

      const idx = (y * w + x) * 4;
      data[idx] = toHalf(r);
      data[idx + 1] = toHalf(g);
      data[idx + 2] = toHalf(b);
      data[idx + 3] = toHalf(1.0);
    }
  }

  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export function createCarTextureBundle(
  maxAnisotropy: number,
  textureScale = 1,
): CarTextureBundle {
  const scale = textureScale < 0.75 ? 0.5 : 1;
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));
  const textures: THREE.Texture[] = [];

  const register = <T extends THREE.Texture>(tex: T): T => {
    textures.push(tex);
    return tex;
  };

  // 0. True HDR HalfFloat Equirectangular Automotive Studio Light-Domes (Obsidian + Gallery White)
  const studioEnvMap = register(createHdrStudioEnvTexture('dark', scale));
  const studioEnvMapDaylight = register(createHdrStudioEnvTexture('daylight', scale));

  // 1. Seamless honed architectural micro-concrete floor (broad soft mineral variation, zero blocky repeating tile dots)
  const [floorCanvas, fCtx] = makeCanvas(Math.round(512 * scale), Math.round(512 * scale));
  if (scale !== 1) fCtx.scale(scale, scale);
  fCtx.fillStyle = '#c4c9d0';
  fCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 32; i++) {
    const cx = (i * 137 + 41) % 512;
    const cy = (i * 211 + 83) % 512;
    const rad = 64 + ((i * 29) % 96);
    const shade = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(20,24,32,0.032)';
    const g = fCtx.createRadialGradient(cx, cy, 8, cx, cy, rad);
    g.addColorStop(0, shade);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    fCtx.fillStyle = g;
    fCtx.beginPath();
    fCtx.arc(cx, cy, rad, 0, Math.PI * 2);
    fCtx.fill();
  }
  const floorDiffuse = register(finalizeTexture(floorCanvas, true, aniso, 4, 4));

  const [floorRoughCanvas, frCtx] = makeCanvas(Math.round(256 * scale), Math.round(256 * scale));
  if (scale !== 1) frCtx.scale(scale, scale);
  // Satin-honed architectural basalt/concrete roughness (~0.66–0.74) with soft seamless mineral clouds
  frCtx.fillStyle = '#adadad';
  frCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 20; i++) {
    const cx = (i * 89 + 23) % 256;
    const cy = (i * 149 + 37) % 256;
    const rad = 36 + ((i * 19) % 44);
    const shade = i % 2 === 0 ? 'rgba(210,210,210,0.08)' : 'rgba(130,130,130,0.08)';
    const g = frCtx.createRadialGradient(cx, cy, 4, cx, cy, rad);
    g.addColorStop(0, shade);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    frCtx.fillStyle = g;
    frCtx.beginPath();
    frCtx.arc(cx, cy, rad, 0, Math.PI * 2);
    frCtx.fill();
  }
  const floorRoughness = register(finalizeTexture(floorRoughCanvas, false, aniso, 4, 4));

  // 2. High-precision multi-layer ambient occlusion contact shadow beneath chassis and 4 tires
  const [shadowCanvas, sCtx] = makeCanvas(Math.round(512 * scale), Math.round(1024 * scale));
  if (scale !== 1) sCtx.scale(scale, scale);
  sCtx.clearRect(0, 0, 512, 1024);

  // Soft wide ambient underbody occlusion
  sCtx.save();
  sCtx.translate(256, 512);
  sCtx.scale(0.45, 0.93);
  const outerGrad = sCtx.createRadialGradient(0, 0, 110, 0, 0, 480);
  outerGrad.addColorStop(0, 'rgba(0,0,0,0.90)');
  outerGrad.addColorStop(0.54, 'rgba(0,0,0,0.72)');
  outerGrad.addColorStop(0.80, 'rgba(0,0,0,0.22)');
  outerGrad.addColorStop(1, 'rgba(0,0,0,0)');
  sCtx.fillStyle = outerGrad;
  sCtx.beginPath();
  sCtx.arc(0, 0, 480, 0, Math.PI * 2);
  sCtx.fill();
  sCtx.restore();

  // Crisp dark inner under-chassis shadow
  sCtx.fillStyle = 'rgba(0,0,0,0.62)';
  sCtx.beginPath();
  sCtx.roundRect(122, 130, 268, 764, 82);
  sCtx.fill();

  // Four tight, intense tire contact footprints directly beneath each rubber contact patch
  const tireSpots: Array<[number, number]> = [
    [120, 234],
    [392, 234],
    [120, 770],
    [392, 770],
  ];
  for (const [cx, cy] of tireSpots) {
    const tg = sCtx.createRadialGradient(cx, cy, 8, cx, cy, 62);
    tg.addColorStop(0, 'rgba(0,0,0,1.0)');
    tg.addColorStop(0.42, 'rgba(0,0,0,0.78)');
    tg.addColorStop(1, 'rgba(0,0,0,0)');
    sCtx.fillStyle = tg;
    sCtx.beginPath();
    sCtx.arc(cx, cy, 62, 0, Math.PI * 2);
    sCtx.fill();
  }
  const contactShadow = register(finalizeTexture(shadowCanvas, true, aniso));

  // 3. Tire tread bump map (185/65R15 touring radial pattern)
  const [tireCanvas, tCtx] = makeCanvas(256, 256);
  tCtx.fillStyle = '#c8c8c8';
  tCtx.fillRect(0, 0, 256, 256);
  tCtx.fillStyle = '#181818';
  for (const gx of [48, 100, 156, 208]) {
    tCtx.fillRect(gx - 5, 0, 10, 256);
  }
  tCtx.strokeStyle = '#242424';
  tCtx.lineWidth = 4;
  for (let y = -32; y < 288; y += 22) {
    tCtx.beginPath();
    tCtx.moveTo(0, y);
    tCtx.lineTo(44, y + 10);
    tCtx.moveTo(256, y);
    tCtx.lineTo(212, y + 10);
    tCtx.moveTo(54, y + 4);
    tCtx.lineTo(94, y + 11);
    tCtx.moveTo(202, y + 4);
    tCtx.lineTo(162, y + 11);
    tCtx.stroke();
  }
  const tireBump = register(finalizeTexture(tireCanvas, false, aniso, 1, 10));

  // 3b. Molded radial tire sidewall texture (subtle ribs & concentric sidewall rings)
  const [swCanvas, swCtx] = makeCanvas(512, 512);
  swCtx.fillStyle = '#1b1e23';
  swCtx.fillRect(0, 0, 512, 512);
  swCtx.translate(256, 256);
  swCtx.strokeStyle = '#252930';
  swCtx.lineWidth = 3;
  for (const r of [168, 188, 224, 240]) {
    swCtx.beginPath();
    swCtx.arc(0, 0, r, 0, Math.PI * 2);
    swCtx.stroke();
  }
  // Subtle molded radial sidewall shoulder ticks
  swCtx.strokeStyle = '#22262d';
  swCtx.lineWidth = 2;
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    swCtx.beginPath();
    swCtx.moveTo(Math.cos(a) * 224, Math.sin(a) * 224);
    swCtx.lineTo(Math.cos(a) * 246, Math.sin(a) * 246);
    swCtx.stroke();
  }
  const tireSidewall = register(finalizeTexture(swCanvas, true, aniso));

  // 4. Brushed radial brake disc rotor
  const [rotorCanvas, rCtx] = makeCanvas(256, 256);
  rCtx.fillStyle = '#8b929a';
  rCtx.fillRect(0, 0, 256, 256);
  rCtx.translate(128, 128);
  for (let r = 34; r < 122; r += 2) {
    const shade = 128 + ((r * 19) % 45);
    rCtx.strokeStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    rCtx.lineWidth = 1.4;
    rCtx.beginPath();
    rCtx.arc(0, 0, r, 0, Math.PI * 2);
    rCtx.stroke();
  }
  rCtx.fillStyle = '#2a2e34';
  rCtx.beginPath();
  rCtx.arc(0, 0, 44, 0, Math.PI * 2);
  rCtx.fill();
  const brakeRotor = register(finalizeTexture(rotorCanvas, true, aniso));

  // 5. Hexagonal lower grille intake mesh
  const [grilleCanvas, gCtx] = makeCanvas(128, 128);
  gCtx.fillStyle = '#090b0e';
  gCtx.fillRect(0, 0, 128, 128);
  gCtx.strokeStyle = '#272c35';
  gCtx.lineWidth = 3;
  const stepX = 22;
  const stepY = 16;
  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 8; col++) {
      const cx = col * stepX + (row % 2 === 0 ? 0 : stepX / 2);
      const cy = row * stepY;
      gCtx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const px = cx + Math.cos(a) * 9;
        const py = cy + Math.sin(a) * 7;
        if (i === 0) gCtx.moveTo(px, py);
        else gCtx.lineTo(px, py);
      }
      gCtx.closePath();
      gCtx.stroke();
    }
  }
  const grilleMesh = register(finalizeTexture(grilleCanvas, true, aniso, 6, 3));

  // 6. Woven automotive cloth bump map
  const [clothCanvas, cCtx] = makeCanvas(128, 128);
  cCtx.fillStyle = '#808080';
  cCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    for (let x = 0; x < 128; x += 4) {
      const bright = (x + y) % 8 === 0 ? 168 : 102;
      cCtx.fillStyle = `rgb(${bright},${bright},${bright})`;
      cCtx.fillRect(x, y, 2, 2);
    }
  }
  const clothBump = register(finalizeTexture(clothCanvas, false, aniso, 10, 10));

  // 7. 2020 Hyundai Accent SE dual-dial gauge cluster + 3.5" LCD
  const [gaugeCanvas, gcCtx] = makeCanvas(512, 180);
  gcCtx.fillStyle = '#0b0e14';
  gcCtx.fillRect(0, 0, 512, 180);
  const drawDial = (cx: number, cy: number, maxLabel: string, unit: string) => {
    gcCtx.strokeStyle = '#d8e3f0';
    gcCtx.lineWidth = 3;
    gcCtx.beginPath();
    gcCtx.arc(cx, cy, 66, Math.PI * 0.78, Math.PI * 2.22);
    gcCtx.stroke();

    for (let i = 0; i <= 12; i++) {
      const a = Math.PI * 0.78 + (i / 12) * Math.PI * 1.44;
      gcCtx.strokeStyle = i >= 10 && unit === 'RPM' ? '#ef4444' : '#e2e8f0';
      gcCtx.lineWidth = i % 2 === 0 ? 2.5 : 1.2;
      gcCtx.beginPath();
      gcCtx.moveTo(cx + Math.cos(a) * 53, cy + Math.sin(a) * 53);
      gcCtx.lineTo(cx + Math.cos(a) * 63, cy + Math.sin(a) * 63);
      gcCtx.stroke();
    }
    gcCtx.fillStyle = '#94a3b8';
    gcCtx.font = '600 13px sans-serif';
    gcCtx.textAlign = 'center';
    gcCtx.fillText(unit, cx, cy + 32);
    gcCtx.fillStyle = '#f8fafc';
    gcCtx.font = '700 11px sans-serif';
    gcCtx.fillText(maxLabel, cx + 30, cy + 44);
  };
  drawDial(105, 92, '8', 'RPM');
  drawDial(407, 92, '220', 'KM/H');
  gcCtx.fillStyle = '#121b28';
  gcCtx.fillRect(198, 34, 116, 112);
  gcCtx.strokeStyle = '#355070';
  gcCtx.lineWidth = 2;
  gcCtx.strokeRect(198, 34, 116, 112);
  gcCtx.fillStyle = '#93c5fd';
  gcCtx.font = '600 12px monospace';
  gcCtx.textAlign = 'center';
  gcCtx.fillText('ACCENT 2022', 256, 62);
  gcCtx.fillStyle = '#f8fafc';
  gcCtx.font = '700 22px monospace';
  gcCtx.fillText('6.4', 256, 98);
  gcCtx.fillStyle = '#cbd5e1';
  gcCtx.font = '500 10px monospace';
  gcCtx.fillText('L/100KM · GCC', 256, 124);
  const gaugeCluster = register(finalizeTexture(gaugeCanvas, true, aniso));

  // 8. 5-inch color display audio (4 interactive modes: home, radio, camera, climate)
  const buildScreen = (mode: 'home' | 'radio' | 'camera' | 'climate'): THREE.CanvasTexture => {
    const [sc, ctx] = makeCanvas(512, 300);
    const sGrad = ctx.createLinearGradient(0, 0, 512, 300);
    sGrad.addColorStop(0, mode === 'camera' ? '#1e2530' : '#0f223d');
    sGrad.addColorStop(1, '#0c131d');
    ctx.fillStyle = sGrad;
    ctx.fillRect(0, 0, 512, 300);

    // Top status bar
    ctx.fillStyle = 'rgba(255,255,255,0.09)';
    ctx.fillRect(0, 0, 512, 40);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '600 17px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('10:20 AM', 20, 26);
    ctx.textAlign = 'right';
    ctx.fillText(mode === 'camera' ? 'REARVIEW CAM' : 'BT · 22°C', 492, 26);
    ctx.textAlign = 'left';

    if (mode === 'home') {
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(22, 62, 224, 206);
      ctx.fillRect(266, 62, 224, 206);
      ctx.fillStyle = '#93c5fd';
      ctx.font = '600 15px sans-serif';
      ctx.fillText('FM RADIO · KSA', 42, 102);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 42px sans-serif';
      ctx.fillText('104.3', 42, 166);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '500 15px sans-serif';
      ctx.fillText('8" Display · CarPlay', 42, 226);

      ctx.fillStyle = '#93c5fd';
      ctx.font = '600 15px sans-serif';
      ctx.fillText('ACCENT 2022 GCC', 286, 102);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 30px monospace';
      ctx.fillText('6.4 L/100', 286, 162);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '500 15px sans-serif';
      ctx.fillText('Tap to Cycle Display', 286, 226);
    } else if (mode === 'radio') {
      ctx.fillStyle = '#93c5fd';
      ctx.font = '600 16px sans-serif';
      ctx.fillText('FM1 · STEREO HD', 28, 82);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 62px sans-serif';
      ctx.fillText('98.5 MHz', 28, 158);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '500 18px sans-serif';
      ctx.fillText('Seoul Drive Classics · 4-Speaker', 28, 196);
      const presets = ['89.1', '95.7', '98.5', '104.3', '106.7'];
      presets.forEach((p, idx) => {
        ctx.fillStyle = idx === 2 ? '#1d4ed8' : 'rgba(255,255,255,0.12)';
        ctx.fillRect(24 + idx * 94, 226, 86, 48);
        ctx.fillStyle = '#ffffff';
        ctx.font = '600 16px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(p, 67 + idx * 94, 256);
      });
    } else if (mode === 'camera') {
      // Simulated studio floor rear-camera perspective with dynamic parking guidelines
      const roadGrad = ctx.createLinearGradient(0, 70, 0, 300);
      roadGrad.addColorStop(0, '#1e293b');
      roadGrad.addColorStop(1, '#334155');
      ctx.fillStyle = roadGrad;
      ctx.fillRect(0, 40, 512, 260);
      // Dynamic guidelines (green -> yellow -> red)
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#22c55e';
      ctx.beginPath();
      ctx.moveTo(155, 92);
      ctx.lineTo(110, 175);
      ctx.moveTo(357, 92);
      ctx.lineTo(402, 175);
      ctx.moveTo(155, 92);
      ctx.lineTo(357, 92);
      ctx.stroke();

      ctx.strokeStyle = '#eab308';
      ctx.beginPath();
      ctx.moveTo(110, 175);
      ctx.lineTo(78, 232);
      ctx.moveTo(402, 175);
      ctx.lineTo(434, 232);
      ctx.moveTo(110, 175);
      ctx.lineTo(402, 175);
      ctx.stroke();

      ctx.strokeStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(78, 232);
      ctx.lineTo(54, 282);
      ctx.moveTo(434, 232);
      ctx.lineTo(458, 282);
      ctx.moveTo(78, 232);
      ctx.lineTo(434, 232);
      ctx.stroke();

      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ctx.fillRect(116, 254, 280, 30);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '600 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Check surroundings for safety', 256, 274);
    } else {
      // Climate & Engine Telemetry mode
      ctx.fillStyle = '#93c5fd';
      ctx.font = '600 16px sans-serif';
      ctx.fillText('CABIN CLIMATE & POWERTRAIN', 28, 82);
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.fillRect(24, 102, 146, 162);
      ctx.fillRect(184, 102, 146, 162);
      ctx.fillRect(344, 102, 146, 162);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#38bdf8';
      ctx.font = '700 34px monospace';
      ctx.fillText('70°F', 97, 175);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 14px sans-serif';
      ctx.fillText('A/C ON · FAN 2', 97, 224);

      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 30px monospace';
      ctx.fillText('194°F', 257, 175);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText('COOLANT', 257, 224);

      ctx.fillStyle = '#4ade80';
      ctx.font = '700 30px monospace';
      ctx.fillText('14.2V', 417, 175);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText('ALTERNATOR', 417, 224);
    }

    return register(finalizeTexture(sc, true, aniso));
  };

  const infotainmentScreens: Record<'home' | 'radio' | 'camera' | 'climate', THREE.CanvasTexture> = {
    home: buildScreen('home'),
    radio: buildScreen('radio'),
    camera: buildScreen('camera'),
    climate: buildScreen('climate'),
  };
  const infotainment = infotainmentScreens.home;

  // 8b. Photo-Accurate 2020 Hyundai Accent 12V Battery Top Label (black casing + multi-icon safety strip + white barcode)
  const [batCanvas, bCtx] = makeCanvas(512, 320);
  bCtx.fillStyle = '#171a20';
  bCtx.fillRect(0, 0, 512, 320);
  // Subtle molded casing texture lines
  bCtx.strokeStyle = '#242932';
  bCtx.lineWidth = 3;
  bCtx.strokeRect(10, 10, 492, 300);

  // Left-center multi-color OEM safety & danger icon sticker (matches real photo!)
  bCtx.fillStyle = '#0f1217';
  bCtx.fillRect(36, 98, 250, 118);
  bCtx.strokeStyle = '#39414f';
  bCtx.lineWidth = 2;
  bCtx.strokeRect(36, 98, 250, 118);
  // Yellow warning header bar
  bCtx.fillStyle = '#eab308';
  bCtx.fillRect(42, 104, 72, 48);
  bCtx.fillStyle = '#111827';
  bCtx.font = '800 24px sans-serif';
  bCtx.textAlign = 'center';
  bCtx.fillText('!', 78, 137);
  // Blue eye-protection icon square
  bCtx.fillStyle = '#2563eb';
  bCtx.fillRect(120, 104, 48, 48);
  bCtx.strokeStyle = '#ffffff';
  bCtx.lineWidth = 3;
  bCtx.beginPath();
  bCtx.arc(144, 128, 13, 0, Math.PI * 2);
  bCtx.stroke();
  // Red no-flame icon square
  bCtx.fillStyle = '#dc2626';
  bCtx.fillRect(174, 104, 48, 48);
  bCtx.strokeStyle = '#ffffff';
  bCtx.beginPath();
  bCtx.arc(198, 128, 13, 0, Math.PI * 2);
  bCtx.moveTo(189, 119);
  bCtx.lineTo(207, 137);
  bCtx.stroke();
  // White manual icon square
  bCtx.fillStyle = '#e5e7eb';
  bCtx.fillRect(228, 104, 52, 48);
  bCtx.fillStyle = '#1e293b';
  bCtx.font = '700 11px monospace';
  bCtx.fillText('12V', 254, 126);
  bCtx.fillText('AGM', 254, 142);
  // Spec text row beneath icons
  bCtx.textAlign = 'left';
  bCtx.fillStyle = '#e2e8f0';
  bCtx.font = '700 13px monospace';
  bCtx.fillText('HYUNDAI · 12V 60Ah 550CCA', 44, 174);
  bCtx.fillStyle = '#facc15';
  bCtx.font = '600 11px sans-serif';
  bCtx.fillText('DANGER / POISON · KEEP OUT OF REACH', 44, 198);

  // Right white factory QR / barcode service sticker (visible on right half of battery in photo)
  bCtx.fillStyle = '#f1f5f9';
  bCtx.fillRect(326, 132, 136, 72);
  bCtx.fillStyle = '#0f172a';
  for (let bx = 338; bx < 448; bx += 5) {
    const bw = (bx * 7) % 3 === 0 ? 3 : 1.5;
    bCtx.fillRect(bx, 142, bw, 34);
  }
  bCtx.font = '700 11px monospace';
  bCtx.fillText('37110-H9000', 338, 194);
  const batteryLabel = register(finalizeTexture(batCanvas, true, aniso));

  // 8c. Fuse Box Lid Underside Schematic Diagram
  const [fuseCanvas, fsCtx] = makeCanvas(256, 256);
  fsCtx.fillStyle = '#181b21';
  fsCtx.fillRect(0, 0, 256, 256);
  fsCtx.strokeStyle = '#94a3b8';
  fsCtx.lineWidth = 3;
  fsCtx.strokeRect(12, 12, 232, 232);
  fsCtx.fillStyle = '#e2e8f0';
  fsCtx.font = '700 16px monospace';
  fsCtx.fillText('FUSE & RELAY BOX', 24, 38);
  fsCtx.font = '600 11px monospace';
  const fuseRows = [
    'ECU1 20A   FUEL 15A   IGN 20A',
    'FAN  40A   ABS1 40A   A/C 10A',
    'H/LP 15A   HORN 10A   WIP 25A',
    'MAIN RLY   START RLY  BLW RLY',
  ];
  fuseRows.forEach((row, idx) => {
    fsCtx.strokeStyle = '#475569';
    fsCtx.lineWidth = 1.5;
    fsCtx.strokeRect(20, 56 + idx * 44, 216, 34);
    fsCtx.fillStyle = '#cbd5e1';
    fsCtx.fillText(row, 28, 78 + idx * 44);
  });
  const fuseDiagram = register(finalizeTexture(fuseCanvas, true, aniso));

  // 8d. Micro-louvered aluminum radiator core fins
  const [radCanvas, radCtx] = makeCanvas(256, 128);
  radCtx.fillStyle = '#5a636e';
  radCtx.fillRect(0, 0, 256, 128);
  for (let y = 0; y < 128; y += 4) {
    radCtx.fillStyle = y % 8 === 0 ? '#7c8794' : '#313740';
    radCtx.fillRect(0, y, 256, 2);
  }
  for (let x = 0; x < 256; x += 6) {
    radCtx.fillStyle = 'rgba(15, 20, 28, 0.45)';
    radCtx.fillRect(x, 0, 1.5, 128);
  }
  const radiatorCore = register(finalizeTexture(radCanvas, true, aniso, 4, 2));

  // 8e. Front Radiator Slam Panel Caution & A/C Refrigerant Stickers (matches bottom-left-center of photo)
  const [decalCanvas, dCtx] = makeCanvas(512, 96);
  dCtx.fillStyle = '#181b20';
  dCtx.fillRect(0, 0, 512, 96);
  // Left yellow cooling-fan caution decal
  dCtx.fillStyle = '#facc15';
  dCtx.fillRect(14, 14, 92, 68);
  dCtx.fillStyle = '#111827';
  dCtx.font = '800 14px sans-serif';
  dCtx.fillText('CAUTION', 24, 34);
  dCtx.font = '700 11px sans-serif';
  dCtx.fillText('COOLING FAN', 20, 54);
  dCtx.fillText('AUTO START', 24, 70);
  // Center red-circle / black-box warning decal
  dCtx.fillStyle = '#0f1318';
  dCtx.fillRect(122, 14, 136, 68);
  dCtx.strokeStyle = '#64748b';
  dCtx.lineWidth = 2;
  dCtx.strokeRect(122, 14, 136, 68);
  dCtx.fillStyle = '#ef4444';
  dCtx.beginPath();
  dCtx.arc(154, 48, 20, 0, Math.PI * 2);
  dCtx.fill();
  dCtx.fillStyle = '#ffffff';
  dCtx.font = '700 11px monospace';
  dCtx.fillText('R-1234yf', 184, 42);
  dCtx.fillText('420±25g', 184, 60);
  // Right white emissions/belt routing spec decal
  dCtx.fillStyle = '#e2e8f0';
  dCtx.fillRect(276, 16, 218, 64);
  dCtx.fillStyle = '#0f172a';
  dCtx.font = '700 12px monospace';
  dCtx.fillText('HYUNDAI MOTOR CO. · 1.6L', 288, 38);
  dCtx.font = '600 10px monospace';
  dCtx.fillText('SMARTSTREAM G1.6 · SAE 0W-20', 288, 56);
  dCtx.fillText('CONFORMS TO U.S. EPA & CARB', 288, 70);
  const slamPanelDecals = register(finalizeTexture(decalCanvas, true, aniso));

  // 9. Photo-Accurate 2020 Hyundai Accent Matte-Charcoal Sculpted Acoustic Engine Cover (tone-on-tone embossed 16V badge)
  const [engCanvas, eCtx] = makeCanvas(512, 384);
  // Soft matte graphite molded foam base with subtle studio sheen gradient
  const ecGrad = eCtx.createLinearGradient(0, 0, 512, 384);
  ecGrad.addColorStop(0, '#383c42');
  ecGrad.addColorStop(0.5, '#2b2f35');
  ecGrad.addColorStop(1, '#23262c');
  eCtx.fillStyle = ecGrad;
  eCtx.fillRect(0, 0, 512, 384);

  // Subtle OEM fine pebble-grain speckle across entire matte cover
  for (let i = 0; i < 9000; i++) {
    const px = (i * 83 + Math.floor(i / 17) * 31) % 512;
    const py = (i * 139 + Math.floor(i / 11) * 23) % 384;
    const bright = 34 + ((i * 29) % 26);
    eCtx.fillStyle = `rgb(${bright},${bright + 2},${bright + 5})`;
    eCtx.fillRect(px, py, 2, 2);
  }

  // Sculpted perimeter contour shadow & inner bevel
  eCtx.strokeStyle = 'rgba(12, 14, 18, 0.72)';
  eCtx.lineWidth = 10;
  eCtx.beginPath();
  eCtx.roundRect(18, 18, 476, 348, 56);
  eCtx.stroke();

  // Molded U-shaped / shield-shaped recessed island on right-center (exact signature shape from photo!)
  eCtx.fillStyle = '#22262b';
  eCtx.beginPath();
  eCtx.roundRect(230, 32, 212, 194, 42);
  eCtx.fill();
  eCtx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  eCtx.lineWidth = 4;
  eCtx.stroke();

  // Subtle recessed inner badge panel + embossed tone-on-tone "16V" & "DOHC" molding
  eCtx.fillStyle = '#272b31';
  eCtx.beginPath();
  eCtx.roundRect(256, 78, 160, 74, 12);
  eCtx.fill();
  eCtx.strokeStyle = 'rgba(0,0,0,0.55)';
  eCtx.lineWidth = 3;
  eCtx.stroke();

  // Embossed highlight/shadow tone-on-tone lettering (subtle dark satin grey just like the real photo!)
  eCtx.textAlign = 'center';
  eCtx.fillStyle = 'rgba(0,0,0,0.65)';
  eCtx.font = '800 34px sans-serif';
  eCtx.fillText('16V', 337, 127);
  eCtx.fillStyle = '#5a6069';
  eCtx.fillText('16V', 336, 125);
  eCtx.fillStyle = '#4a5059';
  eCtx.font = '700 13px sans-serif';
  eCtx.fillText('SMARTSTREAM G1.6', 336, 146);

  // Subtle sculpted crease dividing oil-cap pocket side from center island
  eCtx.strokeStyle = 'rgba(255,255,255,0.08)';
  eCtx.lineWidth = 3;
  eCtx.beginPath();
  eCtx.moveTo(205, 36);
  eCtx.quadraticCurveTo(214, 192, 232, 340);
  eCtx.stroke();

  // Dark recessed circular rim shading around the left oil-filler cutout zone
  const oilGrad = eCtx.createRadialGradient(128, 178, 36, 128, 178, 72);
  oilGrad.addColorStop(0, 'rgba(8,10,12,0.85)');
  oilGrad.addColorStop(0.7, 'rgba(18,20,24,0.45)');
  oilGrad.addColorStop(1, 'rgba(40,44,50,0)');
  eCtx.fillStyle = oilGrad;
  eCtx.beginPath();
  eCtx.arc(128, 178, 72, 0, Math.PI * 2);
  eCtx.fill();
  const engineCover = register(finalizeTexture(engCanvas, true, aniso));

  // 10. Clean 2022 Saudi Arabia / GCC Accent studio license plate
  const [plateCanvas, pCtx] = makeCanvas(512, 192);
  pCtx.fillStyle = '#f5f7fa';
  pCtx.fillRect(0, 0, 512, 192);
  pCtx.fillStyle = '#0f172a';
  pCtx.strokeStyle = '#1e293b';
  pCtx.lineWidth = 8;
  pCtx.strokeRect(6, 6, 500, 180);
  // Crisp right-hand KSA style vertical stripe accent
  pCtx.fillStyle = '#002c5f';
  pCtx.fillRect(438, 10, 64, 172);
  pCtx.fillStyle = '#ffffff';
  pCtx.font = '700 22px sans-serif';
  pCtx.textAlign = 'center';
  pCtx.fillText('KSA', 470, 82);
  pCtx.font = '600 16px sans-serif';
  pCtx.fillText('GCC', 470, 118);
  // Main centered "ACCENT" clean factory showroom lettering
  pCtx.fillStyle = '#0f172a';
  pCtx.font = '700 72px sans-serif';
  pCtx.textAlign = 'center';
  pCtx.fillText('ACCENT', 224, 114);
  pCtx.fillStyle = '#475569';
  pCtx.font = '600 18px monospace';
  pCtx.fillText('HYUNDAI · 2022', 224, 156);
  const licensePlate = register(finalizeTexture(plateCanvas, true, aniso));

  // 11. Rear metallic trunk emblems ("ACCENT" and "SE")
  const [accentCanvas, aCtx] = makeCanvas(512, 96);
  aCtx.clearRect(0, 0, 512, 96);
  aCtx.fillStyle = '#eef2f6';
  aCtx.font = '700 58px sans-serif';
  aCtx.textAlign = 'center';
  aCtx.textBaseline = 'middle';
  aCtx.fillText('A C C E N T', 256, 50);
  const rearBadgeAccent = register(finalizeTexture(accentCanvas, true, aniso));

  const [seCanvas, seCtx] = makeCanvas(160, 96);
  seCtx.clearRect(0, 0, 160, 96);
  seCtx.fillStyle = '#eef2f6';
  seCtx.font = '700 60px sans-serif';
  seCtx.textAlign = 'center';
  seCtx.textBaseline = 'middle';
  seCtx.fillText('S E', 80, 50);
  const rearBadgeSe = register(finalizeTexture(seCanvas, true, aniso));

  // 12. Sand-cast aluminum micro-grain bump map (gives engine block, head & valve cover real metallic texture)
  const [castCanvas, castCtx] = makeCanvas(256, 256);
  castCtx.fillStyle = '#808080';
  castCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6500; i++) {
    const x = (i * 67 + Math.floor(i / 13) * 19) % 256;
    const y = (i * 151 + Math.floor(i / 7) * 29) % 256;
    const v = 96 + ((i * 37) % 68);
    castCtx.fillStyle = `rgb(${v},${v},${v})`;
    castCtx.fillRect(x, y, 2, 2);
  }
  const castAlumBump = register(finalizeTexture(castCanvas, false, aniso, 3, 3));

  // 13. CNC-machined / brushed steel linear grain bump map (pistons, camshafts, crankshaft, rods)
  const [brushCanvas, brushCtx] = makeCanvas(256, 128);
  brushCtx.fillStyle = '#808080';
  brushCtx.fillRect(0, 0, 256, 128);
  for (let y = 0; y < 128; y++) {
    const shade = 104 + ((y * 53 + (y % 5) * 17) % 52);
    brushCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    brushCtx.fillRect(0, y, 256, 1);
  }
  const brushedMetalBump = register(finalizeTexture(brushCanvas, false, aniso, 2, 2));

  // 14. Automotive metallic micro-flake tangent-space normal map (gives clearcoat paint authentic sparkle)
  const [flakeCanvas, flkCtx] = makeCanvas(256, 256);
  const flkImg = flkCtx.createImageData(256, 256);
  let seed = 13374209;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 256 * 256; i++) {
    const isFlake = nextRand() < 0.28;
    const nx = isFlake ? (nextRand() - 0.5) * 0.55 : (nextRand() - 0.5) * 0.04;
    const ny = isFlake ? (nextRand() - 0.5) * 0.55 : (nextRand() - 0.5) * 0.04;
    const nz = Math.sqrt(Math.max(0.1, 1 - nx * nx - ny * ny));
    const o = i * 4;
    flkImg.data[o] = Math.round((nx * 0.5 + 0.5) * 255);
    flkImg.data[o + 1] = Math.round((ny * 0.5 + 0.5) * 255);
    flkImg.data[o + 2] = Math.round((nz * 0.5 + 0.5) * 255);
    flkImg.data[o + 3] = 255;
  }
  flkCtx.putImageData(flkImg, 0, 0);
  const paintFlakeNormal = register(finalizeTexture(flakeCanvas, false, aniso, 18, 18));

  // 15. Lightweight additive headlight/taillight radial halo sprite (shines even on Fast mobile tier without Bloom)
  const [glowCanvas, glowCtx] = makeCanvas(128, 128);
  const glowGrad = glowCtx.createRadialGradient(64, 64, 2, 64, 64, 62);
  glowGrad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  glowGrad.addColorStop(0.18, 'rgba(255, 250, 238, 0.72)');
  glowGrad.addColorStop(0.45, 'rgba(255, 238, 205, 0.24)');
  glowGrad.addColorStop(1.0, 'rgba(255, 220, 180, 0.0)');
  glowCtx.fillStyle = glowGrad;
  glowCtx.fillRect(0, 0, 128, 128);
  const lightGlowSprite = register(finalizeTexture(glowCanvas, true, 1));

  // 16. Tight per-wheel ambient occlusion contact shadow disc (tracks each tire patch dynamically)
  const [wsCanvas, wsCtx] = makeCanvas(128, 128);
  wsCtx.clearRect(0, 0, 128, 128);
  const wsGrad = wsCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  wsGrad.addColorStop(0.0, 'rgba(0, 0, 0, 0.92)');
  wsGrad.addColorStop(0.42, 'rgba(0, 0, 0, 0.65)');
  wsGrad.addColorStop(0.75, 'rgba(0, 0, 0, 0.18)');
  wsGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  wsCtx.fillStyle = wsGrad;
  wsCtx.fillRect(0, 0, 128, 128);
  const wheelShadowDisc = register(finalizeTexture(wsCanvas, false, 1));

  // Lazy on-demand baking of the 49 internal PBR engine & cabin textures (saves cold-start RAM & boot time on mobile)
  let bakedInternals: InternalTextureSuite | null = null;
  const getInternals = (): InternalTextureSuite => {
    if (!bakedInternals) {
      bakedInternals = createInternalTextureSuite(aniso, scale);
    }
    return bakedInternals;
  };

  return {
    studioEnvMap,
    studioEnvMapDaylight,
    floorDiffuse,
    floorRoughness,
    contactShadow,
    tireBump,
    tireSidewall,
    brakeRotor,
    grilleMesh,
    clothBump,
    gaugeCluster,
    infotainment,
    infotainmentScreens,
    engineCover,
    batteryLabel,
    fuseDiagram,
    radiatorCore,
    slamPanelDecals,
    licensePlate,
    rearBadgeAccent,
    rearBadgeSe,
    castAlumBump,
    brushedMetalBump,
    paintFlakeNormal,
    lightGlowSprite,
    wheelShadowDisc,
    get internals() {
      return getInternals();
    },
    hasInternalsBaked: () => bakedInternals !== null,
    dispose: () => {
      bakedInternals?.dispose();
      bakedInternals = null;
      for (const tex of textures) {
        tex.dispose();
      }
    },
  };
}

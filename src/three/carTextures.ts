import * as THREE from 'three';
import { createInternalTextureSuite, InternalTextureSuite } from './internalTextures';

export interface CarTextureBundle {
  studioEnvMap: THREE.CanvasTexture;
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
  licensePlate: THREE.CanvasTexture;
  rearBadgeAccent: THREE.CanvasTexture;
  rearBadgeSe: THREE.CanvasTexture;
  castAlumBump: THREE.CanvasTexture;
  brushedMetalBump: THREE.CanvasTexture;
  internals: InternalTextureSuite;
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
 * Generates an automotive-studio equirectangular reflection map with high-contrast dark walls,
 * elongated bright overhead & side softbox light banks, and a soft studio horizon strip.
 * Produces liquid-smooth clearcoat paint and chrome highlights just like commercial car photography.
 */
function createAutomotiveStudioEnvCanvas(scale = 1): HTMLCanvasElement {
  const w = Math.round(1024 * scale);
  const h = Math.round(512 * scale);
  const [canvas, ctx] = makeCanvas(w, h);
  if (scale !== 1) ctx.scale(scale, scale);

  // Vertical studio cyclorama gradient (deep obsidian ceiling -> razor studio horizon -> dark floor)
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0.0, '#07090d');
  bg.addColorStop(0.22, '#111722');
  bg.addColorStop(0.43, '#263447');
  bg.addColorStop(0.495, '#e2edf8'); // Razor-sharp automotive light-tunnel horizon highlight!
  bg.addColorStop(0.515, '#5b728e');
  bg.addColorStop(0.56, '#1a212d');
  bg.addColorStop(0.76, '#0d1017');
  bg.addColorStop(1.0, '#05070a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 512);

  const drawSoftbox = (
    x: number,
    y: number,
    w: number,
    h: number,
    innerColor: string,
    glowColor: string,
  ) => {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const rad = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.15, cx, cy, Math.max(w, h) * 0.72);
    rad.addColorStop(0, glowColor);
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(x - w * 0.4, y - h * 0.4, w * 1.8, h * 1.8);

    ctx.fillStyle = innerColor;
    ctx.fillRect(x, y, w, h);
  };

  // Automotive Light-Tunnel Overhead Canopy Strips (crisp double reflection lines across hood & roof)
  drawSoftbox(110, 38, 804, 30, '#ffffff', 'rgba(255,252,248,0.75)');
  drawSoftbox(190, 92, 644, 18, '#eaf3ff', 'rgba(205,230,255,0.52)');
  drawSoftbox(290, 134, 444, 10, '#bae6fd', 'rgba(56,189,248,0.32)');

  // Warm key side softbox (right flank sculptural reflection)
  drawSoftbox(65, 168, 315, 48, '#fffaf2', 'rgba(255,244,225,0.62)');
  // Cool architectural fill side softbox (left flank crisp contrast)
  drawSoftbox(605, 174, 325, 44, '#e0f2fe', 'rgba(125,211,252,0.52)');
  // Rear rim kicker strip
  drawSoftbox(420, 192, 145, 28, '#f8fbff', 'rgba(215,232,255,0.46)');

  // Subtle metallic floor bounce reflection under horizon
  const bounce = ctx.createLinearGradient(0, 264, 0, 345);
  bounce.addColorStop(0, 'rgba(165, 195, 226, 0.34)');
  bounce.addColorStop(1, 'rgba(10, 14, 20, 0)');
  ctx.fillStyle = bounce;
  ctx.fillRect(0, 264, 1024, 81);

  return canvas;
}

export function createCarTextureBundle(
  maxAnisotropy: number,
  textureScale = 1,
): CarTextureBundle {
  const scale = textureScale < 0.75 ? 0.5 : 1;
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));
  const textures: THREE.CanvasTexture[] = [];

  const register = (tex: THREE.CanvasTexture) => {
    textures.push(tex);
    return tex;
  };

  // 0. Automotive Studio Equirectangular Reflection Map
  const envCanvas = createAutomotiveStudioEnvCanvas(scale);
  const studioEnvMap = register(finalizeTexture(envCanvas, true, 1));
  studioEnvMap.mapping = THREE.EquirectangularReflectionMapping;

  // 1. Studio architectural resin/concrete floor (diffuse + roughness)
  const [floorCanvas, fCtx] = makeCanvas(Math.round(512 * scale), Math.round(512 * scale));
  if (scale !== 1) fCtx.scale(scale, scale);
  fCtx.fillStyle = '#c4cbd4';
  fCtx.fillRect(0, 0, 512, 512);
  const floorDots = scale < 1 ? 1200 : 4200;
  for (let i = 0; i < floorDots; i++) {
    const x = (i * 73) % 512;
    const y = (i * 197 + Math.floor(i / 7) * 31) % 512;
    const v = 182 + ((i * 29) % 30);
    fCtx.fillStyle = `rgba(${v}, ${v + 2}, ${v + 5}, 0.22)`;
    fCtx.fillRect(x, y, 2, 2);
  }
  fCtx.strokeStyle = 'rgba(85, 96, 112, 0.10)';
  fCtx.lineWidth = 1.5;
  fCtx.strokeRect(1, 1, 510, 510);
  const floorDiffuse = register(finalizeTexture(floorCanvas, true, aniso, 16, 16));

  const [floorRoughCanvas, frCtx] = makeCanvas(Math.round(256 * scale), Math.round(256 * scale));
  if (scale !== 1) frCtx.scale(scale, scale);
  frCtx.fillStyle = '#5e5e5e';
  frCtx.fillRect(0, 0, 256, 256);
  const roughDots = scale < 1 ? 600 : 1800;
  for (let i = 0; i < roughDots; i++) {
    const x = (i * 53) % 256;
    const y = (i * 131) % 256;
    const g = 74 + ((i * 17) % 44);
    frCtx.fillStyle = `rgb(${g},${g},${g})`;
    frCtx.fillRect(x, y, 3, 3);
  }
  const floorRoughness = register(finalizeTexture(floorRoughCanvas, false, aniso, 16, 16));

  // 2. High-precision multi-layer ambient occlusion contact shadow beneath chassis and 4 tires
  const [shadowCanvas, sCtx] = makeCanvas(Math.round(512 * scale), Math.round(1024 * scale));
  if (scale !== 1) sCtx.scale(scale, scale);
  sCtx.clearRect(0, 0, 512, 1024);

  // Soft wide ambient underbody occlusion
  sCtx.save();
  sCtx.translate(256, 512);
  sCtx.scale(0.46, 0.94);
  const outerGrad = sCtx.createRadialGradient(0, 0, 120, 0, 0, 490);
  outerGrad.addColorStop(0, 'rgba(0,0,0,0.84)');
  outerGrad.addColorStop(0.55, 'rgba(0,0,0,0.68)');
  outerGrad.addColorStop(0.82, 'rgba(0,0,0,0.24)');
  outerGrad.addColorStop(1, 'rgba(0,0,0,0)');
  sCtx.fillStyle = outerGrad;
  sCtx.beginPath();
  sCtx.arc(0, 0, 490, 0, Math.PI * 2);
  sCtx.fill();
  sCtx.restore();

  // Crisp dark inner under-chassis shadow rectangle (soft-blurred via layered fills)
  sCtx.fillStyle = 'rgba(0,0,0,0.52)';
  sCtx.beginPath();
  sCtx.roundRect(118, 125, 276, 774, 86);
  sCtx.fill();

  // Four intense tire contact patches directly beneath each tire footprint
  const tireSpots: Array<[number, number]> = [
    [122, 232],
    [390, 232],
    [122, 772],
    [390, 772],
  ];
  for (const [cx, cy] of tireSpots) {
    const tg = sCtx.createRadialGradient(cx, cy, 10, cx, cy, 72);
    tg.addColorStop(0, 'rgba(0,0,0,0.98)');
    tg.addColorStop(0.45, 'rgba(0,0,0,0.65)');
    tg.addColorStop(1, 'rgba(0,0,0,0)');
    sCtx.fillStyle = tg;
    sCtx.beginPath();
    sCtx.arc(cx, cy, 72, 0, Math.PI * 2);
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
  drawDial(407, 92, '140', 'MPH');
  gcCtx.fillStyle = '#121b28';
  gcCtx.fillRect(198, 34, 116, 112);
  gcCtx.strokeStyle = '#355070';
  gcCtx.lineWidth = 2;
  gcCtx.strokeRect(198, 34, 116, 112);
  gcCtx.fillStyle = '#93c5fd';
  gcCtx.font = '600 13px monospace';
  gcCtx.textAlign = 'center';
  gcCtx.fillText('ACCENT SE', 256, 62);
  gcCtx.fillStyle = '#f8fafc';
  gcCtx.font = '700 22px monospace';
  gcCtx.fillText('36.4', 256, 98);
  gcCtx.fillStyle = '#cbd5e1';
  gcCtx.font = '500 11px monospace';
  gcCtx.fillText('AVG MPG · IVT', 256, 124);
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
    ctx.fillText(mode === 'camera' ? 'REARVIEW CAM' : 'BT · 70°F', 492, 26);
    ctx.textAlign = 'left';

    if (mode === 'home') {
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.fillRect(22, 62, 224, 206);
      ctx.fillRect(266, 62, 224, 206);
      ctx.fillStyle = '#93c5fd';
      ctx.font = '600 15px sans-serif';
      ctx.fillText('FM RADIO', 42, 102);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 42px sans-serif';
      ctx.fillText('104.3', 42, 166);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '500 15px sans-serif';
      ctx.fillText('Hyundai Display Audio', 42, 226);

      ctx.fillStyle = '#93c5fd';
      ctx.font = '600 15px sans-serif';
      ctx.fillText('SMARTSTREAM G1.6', 286, 102);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 32px monospace';
      ctx.fillText('36.4 MPG', 286, 162);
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

  // 8b. 12V Battery Top Label
  const [batCanvas, bCtx] = makeCanvas(256, 192);
  bCtx.fillStyle = '#14171d';
  bCtx.fillRect(0, 0, 256, 192);
  bCtx.fillStyle = '#e2e8f0';
  bCtx.fillRect(14, 16, 228, 160);
  bCtx.fillStyle = '#002c5f';
  bCtx.fillRect(14, 16, 228, 42);
  bCtx.fillStyle = '#ffffff';
  bCtx.font = '700 18px sans-serif';
  bCtx.fillText('HYUNDAI · 12V AGM', 26, 44);
  bCtx.fillStyle = '#0f172a';
  bCtx.font = '700 22px monospace';
  bCtx.fillText('60Ah  550CCA', 26, 94);
  bCtx.fillStyle = '#dc2626';
  bCtx.fillRect(26, 114, 204, 24);
  bCtx.fillStyle = '#ffffff';
  bCtx.font = '700 12px sans-serif';
  bCtx.fillText('DANGER / POISON · SHIELD EYES', 34, 131);
  bCtx.fillStyle = '#475569';
  bCtx.font = '600 12px monospace';
  bCtx.fillText('PART NO. 37110-H9000', 26, 160);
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

  // 9. 1.6L Smartstream engine cover texture
  const [engCanvas, eCtx] = makeCanvas(512, 512);
  eCtx.fillStyle = '#20242b';
  eCtx.fillRect(0, 0, 512, 512);
  for (let x = 44; x < 468; x += 28) {
    eCtx.fillStyle = '#2c313a';
    eCtx.fillRect(x, 30, 14, 180);
  }
  eCtx.fillStyle = '#9ca3af';
  eCtx.fillRect(36, 240, 440, 6);
  eCtx.fillStyle = '#e5e7eb';
  eCtx.font = '700 44px sans-serif';
  eCtx.textAlign = 'center';
  eCtx.fillText('HYUNDAI', 256, 320);
  eCtx.fillStyle = '#93c5fd';
  eCtx.font = '600 28px monospace';
  eCtx.fillText('16V SMARTSTREAM G1.6', 256, 372);
  eCtx.fillStyle = '#6b7280';
  eCtx.font = '600 20px sans-serif';
  eCtx.fillText('DUAL PORT INJECTION', 256, 412);
  const engineCover = register(finalizeTexture(engCanvas, true, aniso));

  // 10. Clean studio license plate
  const [plateCanvas, pCtx] = makeCanvas(512, 256);
  pCtx.fillStyle = '#f3f5f8';
  pCtx.fillRect(0, 0, 512, 256);
  pCtx.fillStyle = '#002c5f';
  pCtx.fillRect(0, 0, 512, 52);
  pCtx.strokeStyle = '#1e293b';
  pCtx.lineWidth = 8;
  pCtx.strokeRect(6, 6, 500, 244);
  pCtx.fillStyle = '#ffffff';
  pCtx.font = '600 24px sans-serif';
  pCtx.textAlign = 'center';
  pCtx.fillText('HYUNDAI MOTOR STUDIO', 256, 35);
  pCtx.fillStyle = '#0f172a';
  pCtx.font = '700 76px monospace';
  pCtx.fillText('2020 SE', 256, 166);
  pCtx.fillStyle = '#475569';
  pCtx.font = '600 20px sans-serif';
  pCtx.fillText('ACCENT STANDARD EDITION', 256, 220);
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

  const internals = createInternalTextureSuite(aniso, scale);

  return {
    studioEnvMap,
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
    licensePlate,
    rearBadgeAccent,
    rearBadgeSe,
    castAlumBump,
    brushedMetalBump,
    internals,
    dispose: () => {
      internals.dispose();
      for (const tex of textures) {
        tex.dispose();
      }
    },
  };
}

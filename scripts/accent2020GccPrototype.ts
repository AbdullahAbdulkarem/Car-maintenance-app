import * as THREE from 'three';

/**
 * Standalone Class-A Parametric 3D Sculpt of the 2020 Hyundai Accent (GCC / HC Facelift).
 * Built strictly to exact OEM blueprint proportions:
 *   Length: 4,385 mm  |  Width: 1,729 mm  |  Height: 1,450 mm  |  Wheelbase: 2,580 mm
 *
 * Refinement Pass v3:
 * - Watertight trunk-deck-to-fascia join (eliminates rear dark gap completely!)
 * - 100% flush recessed swept polygonal headlamps (zero corner horn protrusion!)
 * - Deep pitch-black cascading grille cavity + razor-thin satin-chrome diamond lattice + lower chin slot
 * - Fixed wheel-well arch liner orientation (pointing UP inside wheel well, never below tires!)
 * - Sleeker C2 fastback roofline, clearer smoked side glass with bold jet-black B-pillar & quarter divider
 * - Taut OEM wheel arches (flush subtle flare, zero chunky fender boxes)
 * - Authentic 16" dual-tone directional split-5-spoke machined/gloss-black turbine wheels
 * - Bold deep-crimson faceted 2-piece LED tail lamps + crisp recessed license trough + chrome U-wing diffuser
 */

export const PROTOTYPE_DIMS = {
  length: 4.385,
  halfLength: 2.1925,
  width: 1.729,
  halfWidth: 0.8645,
  height: 1.45,
  wheelbase: 2.58,
  frontAxleZ: 1.345,
  rearAxleZ: -1.235,
  tireOuterRadius: 0.311,
  rimRadius: 0.207,
  tireWidth: 0.198,
  wheelTrackHalf: 0.738,
  archCutoutR: 0.340,
  archCenterY: 0.314,
} as const;

interface BodyStation {
  z: number;
  yBot: number;
  yBelt: number;
  yCrown: number;
  hwBot: number;
  hwMid: number;
  hwBelt: number;
  noseSweep: number;
}

const BODY_STATIONS: readonly BodyStation[] = [
  // Rear bumper & tail (matches blueprint upward rear diffuser slant & smooth corner wrap)
  { z: -2.185, yBot: 0.258, yBelt: 0.962, yCrown: 0.996, hwBot: 0.560, hwMid: 0.658, hwBelt: 0.630, noseSweep: 0.140 },
  { z: -2.090, yBot: 0.228, yBelt: 0.998, yCrown: 1.032, hwBot: 0.692, hwMid: 0.778, hwBelt: 0.742, noseSweep: 0.075 },
  { z: -1.920, yBot: 0.196, yBelt: 1.016, yCrown: 1.044, hwBot: 0.774, hwMid: 0.838, hwBelt: 0.802, noseSweep: 0.020 },
  { z: -1.740, yBot: 0.175, yBelt: 1.018, yCrown: 1.044, hwBot: 0.806, hwMid: 0.858, hwBelt: 0.826, noseSweep: 0.0 },
  // Rear quarter & rear axle (-1.235)
  { z: -1.235, yBot: 0.162, yBelt: 0.994, yCrown: 1.018, hwBot: 0.816, hwMid: 0.864, hwBelt: 0.838, noseSweep: 0.0 },
  // Rear door
  { z: -0.680, yBot: 0.156, yBelt: 0.964, yCrown: 0.988, hwBot: 0.814, hwMid: 0.862, hwBelt: 0.836, noseSweep: 0.0 },
  // B-pillar mid (-0.14)
  { z: -0.140, yBot: 0.154, yBelt: 0.936, yCrown: 0.960, hwBot: 0.814, hwMid: 0.862, hwBelt: 0.836, noseSweep: 0.0 },
  // Front door
  { z: 0.360, yBot: 0.155, yBelt: 0.912, yCrown: 0.938, hwBot: 0.814, hwMid: 0.862, hwBelt: 0.836, noseSweep: 0.0 },
  // A-pillar cowl (+0.84) — sleeker longer hood/windshield join matching blueprint!
  { z: 0.840, yBot: 0.158, yBelt: 0.888, yCrown: 0.918, hwBot: 0.816, hwMid: 0.864, hwBelt: 0.838, noseSweep: 0.0 },
  // Front fender over front axle (+1.345) — smooth sloping Accent hood
  { z: 1.345, yBot: 0.162, yBelt: 0.822, yCrown: 0.858, hwBot: 0.814, hwMid: 0.864, hwBelt: 0.834, noseSweep: 0.0 },
  // Swept headlamp fender taper
  { z: 1.720, yBot: 0.168, yBelt: 0.746, yCrown: 0.786, hwBot: 0.780, hwMid: 0.830, hwBelt: 0.796, noseSweep: 0.036 },
  { z: 1.980, yBot: 0.178, yBelt: 0.666, yCrown: 0.708, hwBot: 0.700, hwMid: 0.754, hwBelt: 0.714, noseSweep: 0.105 },
  // Sleek tapered front bumper nose plane
  { z: 2.140, yBot: 0.188, yBelt: 0.608, yCrown: 0.646, hwBot: 0.556, hwMid: 0.626, hwBelt: 0.588, noseSweep: 0.175 },
];

const Z_FRONT = BODY_STATIONS[BODY_STATIONS.length - 1].z;
const Z_REAR = BODY_STATIONS[0].z;

const _zs = BODY_STATIONS.map((s) => s.z);
const _yBots = BODY_STATIONS.map((s) => s.yBot);
const _yBelts = BODY_STATIONS.map((s) => s.yBelt);
const _yCrowns = BODY_STATIONS.map((s) => s.yCrown);
const _hwBots = BODY_STATIONS.map((s) => s.hwBot);
const _hwMids = BODY_STATIONS.map((s) => s.hwMid);
const _hwBelts = BODY_STATIONS.map((s) => s.hwBelt);
const _sweeps = BODY_STATIONS.map((s) => s.noseSweep);

function catmull1D(vals: readonly number[], xs: readonly number[], x: number): number {
  const c = THREE.MathUtils.clamp(x, xs[0], xs[xs.length - 1]);
  let i = 0;
  for (let k = 0; k < xs.length - 1; k++) {
    if (c >= xs[k] && c <= xs[k + 1]) {
      i = k;
      break;
    }
  }
  const t = (c - xs[i]) / Math.max(1e-6, xs[i + 1] - xs[i]);
  const p0 = vals[Math.max(0, i - 1)];
  const p1 = vals[i];
  const p2 = vals[Math.min(vals.length - 1, i + 1)];
  const p3 = vals[Math.min(vals.length - 1, i + 2)];
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function sampleBody(z: number): BodyStation {
  return {
    z,
    yBot: catmull1D(_yBots, _zs, z),
    yBelt: catmull1D(_yBelts, _zs, z),
    yCrown: catmull1D(_yCrowns, _zs, z),
    hwBot: catmull1D(_hwBots, _zs, z),
    hwMid: catmull1D(_hwMids, _zs, z),
    hwBelt: catmull1D(_hwBelts, _zs, z),
    noseSweep: Math.max(0, catmull1D(_sweeps, _zs, z)),
  };
}

function sampleWheelArch(z: number): { cutY: number; flare: number; lip: number } {
  const axles = [PROTOTYPE_DIMS.frontAxleZ, PROTOTYPE_DIMS.rearAxleZ];
  const rCut = PROTOTYPE_DIMS.archCutoutR;
  const cy = PROTOTYPE_DIMS.archCenterY;
  let cutY = 0;
  let flare = 0;
  let lip = 0;
  for (const az of axles) {
    const dz = Math.abs(z - az);
    if (dz < rCut) {
      const h = Math.sqrt(Math.max(0, rCut * rCut - dz * dz));
      cutY = Math.max(cutY, cy + h);
    }
    // Taut factory-stamped subtle wheel-arch swell (never boxy!)
    const rFlare = rCut + 0.12;
    if (dz < rFlare) {
      const u = dz / rFlare;
      const bell = Math.cos(u * Math.PI * 0.5);
      flare = Math.max(flare, bell * bell * 0.011);
    }
    if (dz < rCut + 0.045 && dz > rCut - 0.03) {
      const d = Math.abs(dz - (rCut + 0.008));
      lip = Math.max(lip, Math.exp(-((d / 0.018) ** 2)) * 0.0055);
    }
  }
  return { cutY, flare, lip };
}

function evalFlank(z: number, v: number, side: 1 | -1): [number, number, number] {
  const s = sampleBody(z);
  const { cutY, flare, lip } = sampleWheelArch(z);
  const sillY = Math.max(s.yBot, cutY);
  const y = THREE.MathUtils.lerp(sillY, s.yBelt, v);

  const midWeight = Math.sin(Math.pow(v, 0.84) * Math.PI);
  const baseLinear = THREE.MathUtils.lerp(s.hwBot, s.hwBelt, v);
  const midDiff = s.hwMid - (s.hwBot + s.hwBelt) * 0.5;
  let xAbs = baseLinear + midDiff * midWeight;

  const archVert = Math.sin(THREE.MathUtils.clamp(v * 1.12, 0, 1) * Math.PI);
  xAbs += flare * archVert + lip * (1 - v) * 0.85;

  // Razor-crisp Hyundai Accent rising upper character crease ("tornado line")
  const tornadoV = THREE.MathUtils.lerp(0.84, 0.76, THREE.MathUtils.smoothstep(z, -1.9, 1.8));
  const tornadoMask =
    THREE.MathUtils.smoothstep(z, -2.06, -1.72) * (1 - THREE.MathUtils.smoothstep(z, 1.52, 1.94));
  const dTor = v - tornadoV;
  const tornadoCrease =
    Math.exp(-((dTor / 0.042) ** 2)) * 0.016 -
    Math.exp(-(((dTor - 0.050) / 0.048) ** 2)) * 0.0065;
  xAbs += tornadoCrease * tornadoMask;

  // Sculpted lower door rocker tension groove between wheels
  const betweenWheels =
    THREE.MathUtils.smoothstep(z, -0.92, -0.74) * (1 - THREE.MathUtils.smoothstep(z, 0.82, 1.02));
  const lowerV = THREE.MathUtils.lerp(0.24, 0.16, THREE.MathUtils.smoothstep(z, -0.85, 0.9));
  const lowerGroove = Math.exp(-(((v - lowerV) / 0.064) ** 2)) * 0.018 * betweenWheels;
  const sillKick = Math.exp(-(((v - 0.05) / 0.050) ** 2)) * 0.010 * betweenWheels;
  xAbs = xAbs - lowerGroove + sillKick;

  const zWrap =
    z >= 0
      ? z - s.noseSweep * Math.pow(Math.min(1, xAbs / 0.76), 2.05)
      : z + s.noseSweep * Math.pow(Math.min(1, xAbs / 0.76), 2.05);

  return [side * xAbs, y, zWrap];
}

// Shared exact front bumper surface evaluator so grille, headlamps & fogs conform 100% FLUSH!
function evalFrontSurfacePoint(
  nx: number,
  ty: number,
): { x: number; y: number; z: number; edgeX: number } {
  const [edgeX, edgeY, edgeZ] = evalFlank(Z_FRONT, ty, 1);
  // Aerodynamic Accent nose profile: peaks proudly around grille upper-mid, tucks cleanly under chin!
  const noseCurve =
    Math.sin(Math.pow(ty, 0.85) * Math.PI * 0.94) * 0.082 -
    Math.pow(ty, 2.5) * 0.032 -
    Math.pow(Math.max(0, 0.22 - ty) / 0.22, 1.8) * 0.028;
  const centerZ = Z_FRONT + noseCurve;
  const sFront = sampleBody(Z_FRONT);
  const centerY = edgeY + (sFront.yCrown - edgeY) * Math.pow(ty, 1.35);

  const absNx = Math.abs(nx);
  const x = nx * edgeX;
  const blend = Math.pow(absNx, 2.02);
  const z = THREE.MathUtils.lerp(centerZ, edgeZ, blend);
  const y = THREE.MathUtils.lerp(centerY, edgeY, blend);
  return { x, y, z, edgeX };
}

function evalFrontZAtXY(x: number, y: number, offset = 0): number {
  const sFront = sampleBody(Z_FRONT);
  const ty = THREE.MathUtils.clamp((y - sFront.yBot) / Math.max(0.08, sFront.yBelt - sFront.yBot), 0, 1);
  const [edgeX, , edgeZ] = evalFlank(Z_FRONT, ty, 1);
  const noseCurve =
    Math.sin(Math.pow(ty, 0.85) * Math.PI * 0.94) * 0.082 -
    Math.pow(ty, 2.5) * 0.032 -
    Math.pow(Math.max(0, 0.22 - ty) / 0.22, 1.8) * 0.028;
  const centerZ = Z_FRONT + noseCurve;
  const absNx = THREE.MathUtils.clamp(Math.abs(x) / Math.max(0.1, edgeX), 0, 1);
  return THREE.MathUtils.lerp(centerZ, edgeZ, Math.pow(absNx, 2.02)) + offset;
}

// Shared exact rear fascia surface evaluator so trunk deck, tail lamps, emblem & diffuser join WATERTIGHT!
function evalRearSurfacePoint(
  nx: number,
  ty: number,
): { x: number; y: number; z: number; edgeX: number } {
  const [edgeX, edgeY, edgeZ] = evalFlank(Z_REAR, ty, 1);
  const shelf = Math.exp(-(((ty - 0.42) / 0.22) ** 2)) * 0.040;
  const lowerTuck = ty < 0.22 ? (0.22 - ty) * 0.14 : 0;
  const upperLean = Math.pow(ty, 1.80) * 0.068;
  const centerZ = Z_REAR - shelf + lowerTuck + upperLean;
  const sRear = sampleBody(Z_REAR);
  const centerY = edgeY + (sRear.yCrown - edgeY) * Math.pow(ty, 1.35);

  const absNx = Math.abs(nx);
  const x = nx * edgeX;
  const blend = Math.pow(absNx, 2.05);
  const z = THREE.MathUtils.lerp(centerZ, edgeZ, blend);
  const y = THREE.MathUtils.lerp(centerY, edgeY, blend);
  return { x, y, z, edgeX };
}

function evalRearZAtXY(x: number, y: number, offset = 0): number {
  const sRear = sampleBody(Z_REAR);
  const ty = THREE.MathUtils.clamp((y - sRear.yBot) / Math.max(0.08, sRear.yBelt - sRear.yBot), 0, 1);
  const [edgeX, , edgeZ] = evalFlank(Z_REAR, ty, 1);
  const shelf = Math.exp(-(((ty - 0.42) / 0.22) ** 2)) * 0.040;
  const lowerTuck = ty < 0.22 ? (0.22 - ty) * 0.14 : 0;
  const upperLean = Math.pow(ty, 1.80) * 0.068;
  const centerZ = Z_REAR - shelf + lowerTuck + upperLean;
  const absNx = THREE.MathUtils.clamp(Math.abs(x) / Math.max(0.1, edgeX), 0, 1);
  return THREE.MathUtils.lerp(centerZ, edgeZ, Math.pow(absNx, 2.05)) + offset;
}

// =============================================================================
// FASTBACK GREENHOUSE ANALYTICAL SURFACE (C2 CONTINUOUS COUPE-LIKE SEDAN ARC)
// =============================================================================
interface GhStation {
  z: number;
  yTop: number;
  hwTop: number;
  camber: number;
}

const GH_STATIONS: readonly GhStation[] = [
  // Silky C2 fastback dome matching Side Profile blueprint millimeter-for-millimeter!
  { z: -1.76, yTop: 1.028, hwTop: 0.728, camber: 0.016 },
  { z: -1.52, yTop: 1.122, hwTop: 0.664, camber: 0.022 },
  { z: -1.24, yTop: 1.240, hwTop: 0.606, camber: 0.029 },
  { z: -0.92, yTop: 1.350, hwTop: 0.568, camber: 0.037 },
  { z: -0.58, yTop: 1.410, hwTop: 0.556, camber: 0.044 },
  { z: -0.22, yTop: 1.422, hwTop: 0.554, camber: 0.046 },
  { z: 0.12, yTop: 1.384, hwTop: 0.564, camber: 0.039 },
  { z: 0.46, yTop: 1.192, hwTop: 0.626, camber: 0.028 },
  { z: 0.84, yTop: 0.908, hwTop: 0.752, camber: 0.014 },
];

const _ghZ = GH_STATIONS.map((g) => g.z);
const _ghYTop = GH_STATIONS.map((g) => g.yTop);
const _ghHwTop = GH_STATIONS.map((g) => g.hwTop);
const _ghCamber = GH_STATIONS.map((g) => g.camber);

function sampleGh(z: number): GhStation {
  return {
    z,
    yTop: catmull1D(_ghYTop, _ghZ, z),
    hwTop: catmull1D(_ghHwTop, _ghZ, z),
    camber: catmull1D(_ghCamber, _ghZ, z),
  };
}

function evalGhSide(z: number, v: number, side: 1 | -1, inset = 0): [number, number, number] {
  const g = sampleGh(z);
  const [fx, fy] = evalFlank(z, 1.0, side);
  const botX = Math.abs(fx);
  const botY = fy;
  const glassBow = Math.sin(v * Math.PI) * 0.025;
  const xAbs = THREE.MathUtils.lerp(botX, g.hwTop, v) + glassBow - inset;
  const y = THREE.MathUtils.lerp(botY, g.yTop, v) + Math.sin(v * Math.PI) * 0.011;
  return [side * xAbs, y, z];
}

function makeGridGeo(
  segU: number,
  segV: number,
  evalPt: (iu: number, iv: number) => [number, number, number],
  flipWinding = false,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iu = 0; iu <= segU; iu++) {
    for (let iv = 0; iv <= segV; iv++) {
      const [x, y, z] = evalPt(iu, iv);
      positions.push(x, y, z);
      uvs.push(iu / segU, iv / segV);
    }
  }
  const stride = segV + 1;
  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iu * stride + iv;
      const b = (iu + 1) * stride + iv;
      const c = (iu + 1) * stride + (iv + 1);
      const d = iu * stride + (iv + 1);
      if (flipWinding) {
        indices.push(a, b, d, b, c, d);
      } else {
        indices.push(a, d, b, b, d, c);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildDenseZGrid(): number[] {
  const pts: number[] = [];
  const add = (a: number, b: number, n: number) => {
    for (let i = 0; i < n; i++) pts.push(THREE.MathUtils.lerp(a, b, i / n));
  };
  add(Z_REAR, -1.62, 18);
  add(-1.62, -0.84, 34);
  add(-0.84, 0.94, 26);
  add(0.94, 1.74, 34);
  add(1.74, Z_FRONT, 22);
  pts.push(Z_FRONT);
  return pts;
}

function buildSideFlank(side: 1 | -1): THREE.BufferGeometry {
  const zGrid = buildDenseZGrid();
  const segV = 22;
  return makeGridGeo(
    zGrid.length - 1,
    segV,
    (iz, iv) => evalFlank(zGrid[iz], iv / segV, side),
    side < 0,
  );
}

/**
 * 2. Sculpted Hood + Upper Front Fender Crowns (vertex-matched to front bumper top edge!)
 */
function buildHoodAndFrontFenders(): THREE.BufferGeometry {
  const segZ = 44;
  const segX = 50;
  return makeGridGeo(
    segZ,
    segX,
    (iz, ix) => {
      const tz = iz / segZ;
      const z = THREE.MathUtils.lerp(0.84, Z_FRONT, tz);
      const s = sampleBody(z);
      const [edgeX, edgeY, edgeZ] = evalFlank(z, 1.0, 1);

      const tx = ix / segX;
      const nx = (tx - 0.5) * 2;
      const absNx = Math.abs(nx);
      const x = nx * edgeX;

      const crown = (1 - Math.pow(absNx, 2.15)) * (s.yCrown - edgeY);
      const innerLine = THREE.MathUtils.lerp(0.50, 0.42, tz);
      const innerRidge =
        Math.exp(-(((absNx - innerLine) / 0.058) ** 2)) *
        0.013 *
        Math.sin(tz * Math.PI * 0.92);
      const centerDip =
        Math.exp(-((absNx / 0.28) ** 2)) * 0.004 * Math.sin(tz * Math.PI);
      const outerSwell =
        Math.exp(-(((absNx - 0.82) / 0.11) ** 2)) *
        0.009 *
        THREE.MathUtils.smoothstep(tz, 0.06, 0.34) *
        (1 - THREE.MathUtils.smoothstep(tz, 0.72, 0.98));

      // Lock leading edge (tz = 1.0) EXACTLY onto evalFrontSurfacePoint(nx, 1.0)!
      const frontMatch = evalFrontSurfacePoint(nx, 1.0);
      const yBase = edgeY + crown + innerRidge + outerSwell - centerDip;
      const y = THREE.MathUtils.lerp(yBase, frontMatch.y, Math.pow(tz, 8));

      const centerZ = z + Math.pow(tz, 4.5) * (frontMatch.z - Z_FRONT);
      const zw = THREE.MathUtils.lerp(centerZ, edgeZ, Math.pow(absNx, 2.02));
      return [x, y, zw];
    },
    true,
  );
}

/**
 * 3. Watertight Sculpted Front Bumper Fascia
 */
function buildFrontBumperFascia(): THREE.BufferGeometry {
  const segX = 96;
  const segY = 48;

  const grilleHalfW = (y: number): number => {
    if (y > 0.648 || y < 0.274) return 0;
    if (y >= 0.556) {
      const t = (y - 0.556) / (0.648 - 0.556);
      return THREE.MathUtils.lerp(0.562, 0.494, t);
    }
    if (y >= 0.332) {
      const t = (y - 0.332) / (0.556 - 0.332);
      return THREE.MathUtils.lerp(0.344, 0.562, t);
    }
    const t = (y - 0.274) / (0.332 - 0.274);
    return THREE.MathUtils.lerp(0.268, 0.344, t);
  };

  return makeGridGeo(
    segY,
    segX,
    (iy, ix) => {
      const ty = iy / segY;
      const nx = (ix / segX - 0.5) * 2;
      const base = evalFrontSurfacePoint(nx, ty);
      let { x, y, z } = base;

      // (A) Deep 105mm recessed wide cascading grille cavity right up to hood lip (100% zero silver peek!)
      const ghw = grilleHalfW(y);
      if (ghw > 0.01) {
        const dIn = Math.min(ghw - Math.abs(x), 0.648 - y, y - 0.274);
        if (dIn > 0) {
          z -= THREE.MathUtils.smoothstep(dIn, 0, 0.008) * 0.105;
        }
      }

      // (B) Wide dark lower chin air-dam slot (matches Front Elevation blueprint!)
      const chinDist = Math.min(0.43 - Math.abs(x), 0.246 - y, y - 0.196);
      if (chinDist > 0) {
        z -= THREE.MathUtils.smoothstep(chinDist, 0, 0.015) * 0.052;
      }

      // (C) Sculpted triangular fog-lamp air-curtain pockets (exact blueprint triangular geometry)
      const ax = Math.abs(x);
      if (y >= 0.23 && y <= 0.47 && ax >= 0.48 && ax <= 0.72) {
        const tH = THREE.MathUtils.clamp((y - 0.242) / (0.458 - 0.242), 0, 1);
        const minX = THREE.MathUtils.lerp(0.515, 0.662, tH);
        const maxX = THREE.MathUtils.lerp(0.708, 0.678, tH);
        const dFog = Math.min(ax - minX, maxX - ax, y - 0.242, 0.458 - y);
        if (dFog > 0) {
          z -= THREE.MathUtils.smoothstep(dFog, 0, 0.016) * 0.055;
        }
      }

      // (D) Sharp sculpted cheek blade sweeping diagonally between grille and fog pocket
      const ridgeX = THREE.MathUtils.lerp(0.44, 0.68, THREE.MathUtils.clamp((y - 0.22) / 0.34, 0, 1));
      const dRidge = Math.abs(ax - ridgeX);
      if (y > 0.21 && y < 0.52) {
        z += Math.exp(-((dRidge / 0.030) ** 2)) * 0.014;
      }

      // (E) Smooth recessed headlamp pocket on upper outer bumper corners so the full dark polygonal
      //     headlamp housing sits 100% flush & uncovered with zero silver bumper poking through!
      if (y >= 0.525 && ax >= 0.495) {
        const dLamp = Math.min(ax - 0.495, y - 0.525);
        if (dLamp > 0) {
          z -= THREE.MathUtils.smoothstep(dLamp, 0, 0.018) * 0.026;
        }
      }

      return [x, y, z];
    },
    false,
  );
}

/**
 * 4. Authentic 2020/2022 GCC Deep-Black Cascading Grille with Razor-Thin Chrome Diamond Mesh
 */
function buildCascadingGrille(
  mats: {
    darkChrome: THREE.Material;
    chrome: THREE.Material;
    matteBlack: THREE.Material;
    deepBlack: THREE.Material;
    glossBlack: THREE.Material;
  },
): THREE.Group {
  const g = new THREE.Group();

  const perimeter: Array<[number, number]> = [
    [-0.498, 0.620],
    [0.0, 0.628],
    [0.498, 0.620],
    [0.558, 0.556],
    [0.342, 0.332],
    [0.268, 0.280],
    [-0.268, 0.280],
    [-0.342, 0.332],
    [-0.558, 0.556],
  ];

  // Dense curved pitch-black radiator cavity backing matching the EXACT nose curvature at every point!
  const grilleHalfW = (y: number): number => {
    if (y > 0.638 || y < 0.276) return 0;
    if (y >= 0.556) {
      const t = (y - 0.556) / (0.638 - 0.556);
      return THREE.MathUtils.lerp(0.558, 0.494, t);
    }
    if (y >= 0.332) {
      const t = (y - 0.332) / (0.556 - 0.332);
      return THREE.MathUtils.lerp(0.340, 0.558, t);
    }
    const t = (y - 0.276) / (0.332 - 0.276);
    return THREE.MathUtils.lerp(0.264, 0.340, t);
  };

  const backGeo = makeGridGeo(
    26,
    38,
    (iy, ix) => {
      const y = THREE.MathUtils.lerp(0.278, 0.636, iy / 26);
      const hw = Math.max(0.02, grilleHalfW(y));
      const nx = (ix / 38 - 0.5) * 2;
      const x = nx * hw;
      // Covers 100% of the cascading grille opening right up to y=0.636 (zero silver arch peek!)
      return [x, y, evalFrontZAtXY(x, y, -0.022)];
    },
    false,
  );
  g.add(new THREE.Mesh(backGeo, mats.deepBlack));

  // Sleek outer satin-chrome cascading surround frame
  const ringPts = [...perimeter, perimeter[0]].map(
    ([px, py]) => new THREE.Vector3(px, py, evalFrontZAtXY(px, py, -0.002)),
  );
  const frameCurve = new THREE.CatmullRomCurve3(ringPts, true, 'catmullrom', 0.12);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(frameCurve, 92, 0.010, 10, true), mats.darkChrome));

  // Authentic fine geometric chrome diamond lattice (razor-sharp silver diamonds over pitch-black void!)
  const barPitch = 0.056;
  const slope = 0.64;
  for (const dir of [-1, 1] as const) {
    for (let k = -16; k <= 16; k++) {
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 18; s++) {
        const y = THREE.MathUtils.lerp(0.284, 0.618, s / 18);
        const x = k * barPitch + dir * (y - 0.45) / slope;
        const hw = grilleHalfW(y) - 0.006;
        if (hw > 0.02 && Math.abs(x) <= hw) {
          pts.push(new THREE.Vector3(x, y, evalFrontZAtXY(x, y, -0.012)));
        }
      }
      if (pts.length >= 2) {
        const curve = new THREE.CatmullRomCurve3(pts);
        g.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(curve, Math.max(4, pts.length * 2), 0.0023, 5, false),
            mats.chrome,
          ),
        );
      }
    }
  }

  // Gloss-black emblem plinth + Sculpted 3D Chrome Hyundai Oval-H Emblem
  const embY = 0.514;
  const embZ = evalFrontZAtXY(0, embY, -0.005);
  const plinthGeo = new THREE.CylinderGeometry(0.088, 0.096, 0.022, 28);
  plinthGeo.rotateX(Math.PI / 2);
  plinthGeo.scale(1.0, 0.54, 1.0);
  const plinth = new THREE.Mesh(plinthGeo, mats.deepBlack);
  plinth.position.set(0, embY, embZ - 0.004);
  g.add(plinth);

  const emblem = buildHyundaiEmblem(0.078, mats.chrome);
  emblem.position.set(0, embY, embZ + 0.010);
  g.add(emblem);

  // Matte-black rectangular front license plate holder
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.095, 0.020), mats.deepBlack);
  plate.position.set(0, 0.376, evalFrontZAtXY(0, 0.376, -0.009));
  g.add(plate);

  // Wide deep-black lower chin air-dam intake (sits cleanly in front of -0.052 chin cavity!)
  const chinGeo = makeGridGeo(
    6,
    28,
    (iy, ix) => {
      const y = THREE.MathUtils.lerp(0.198, 0.246, iy / 6);
      const hw = THREE.MathUtils.lerp(0.425, 0.378, iy / 6);
      const x = ((ix / 28) - 0.5) * 2 * hw;
      return [x, y, evalFrontZAtXY(x, y, -0.022)];
    },
    false,
  );
  g.add(new THREE.Mesh(chinGeo, mats.deepBlack));

  return g;
}

function buildHyundaiEmblem(radiusX: number, chromeMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const ovalGeo = new THREE.TorusGeometry(radiusX, radiusX * 0.115, 12, 36);
  ovalGeo.scale(1.0, 0.52, 0.68);
  g.add(new THREE.Mesh(ovalGeo, chromeMat));

  const barH = radiusX * 0.84;
  const barW = radiusX * 0.145;
  const barD = radiusX * 0.15;
  for (const sx of [-1, 1] as const) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(barW, barH, barD), chromeMat);
    leg.position.set(sx * radiusX * 0.33, 0, 0);
    leg.rotation.z = -0.32;
    g.add(leg);
  }
  const cross = new THREE.Mesh(
    new THREE.BoxGeometry(radiusX * 0.72, barW * 0.98, barD),
    chromeMat,
  );
  cross.rotation.z = 0.14;
  g.add(cross);
  return g;
}

/**
 * 5. C2-Continuous, Spike-Free, 100% FLUSH Swept-Back Angular Projector Headlamps + Triangular Fog Pockets
 *    Uses ONE seamless branch-free parametric curve across the front bumper -> corner -> fender shoulder
 *    so there are ZERO corner kinks or spikes from ANY viewing angle!
 */
function buildHeadlampsAndFogs(
  mats: {
    deepBlack: THREE.Material;
    glossBlack: THREE.Material;
    darkChrome: THREE.Material;
    chrome: THREE.Material;
    drlLed: THREE.Material;
    projectorGlass: THREE.Material;
    clearLens: THREE.Material;
    amberBulb: THREE.Material;
  },
): THREE.Group {
  const g = new THREE.Group();

  const evalHoodSurface = (z: number, absNx: number): { x: number; y: number; z: number } => {
    const tz = THREE.MathUtils.clamp((z - 0.84) / (Z_FRONT - 0.84), 0, 1);
    const s = sampleBody(z);
    const [edgeX, edgeY, edgeZ] = evalFlank(z, 1.0, 1);
    const crown = (1 - Math.pow(absNx, 2.15)) * (s.yCrown - edgeY);
    const outerSwell =
      Math.exp(-(((absNx - 0.82) / 0.11) ** 2)) *
      0.009 *
      THREE.MathUtils.smoothstep(tz, 0.06, 0.34) *
      (1 - THREE.MathUtils.smoothstep(tz, 0.72, 0.98));
    const frontMatch = evalFrontSurfacePoint(absNx, 1.0);
    const y = THREE.MathUtils.lerp(edgeY + crown + outerSwell, frontMatch.y, Math.pow(tz, 8));
    const centerZ = z + Math.pow(tz, 4.5) * (frontMatch.z - Z_FRONT);
    const zw = THREE.MathUtils.lerp(centerZ, edgeZ, Math.pow(absNx, 2.02));
    return { x: absNx * edgeX, y, z: zw };
  };

  // Mathematically exact seam-free front-bumper -> corner -> fender headlamp evaluator!
  // At u = 0.42, front bumper edge (fEdgeX, fEdgeZ) === evalFlank(Z_FRONT, fv) to machine precision!
  const evalHeadlampPt = (
    u: number,
    v: number,
    side: 1 | -1,
    skinOffset: number,
  ): [number, number, number] => {
    const uSplit = 0.42;
    const sF = sampleBody(Z_FRONT);

    // Bold authentic 2020/2022 Accent polygonal headlamp height:
    // Inner grille tip (u=0): y = 0.545..0.625 (8cm)
    // Outer front corner (u=0.42): y = 0.535..0.675 (14cm tall bold projector housing!)
    // Swept fender trailing tip (u=1.0): sharp wedge at y = 0.768..0.782 above front wheel arch!
    let yBot: number;
    let yTop: number;
    if (u <= uSplit) {
      const t = u / uSplit;
      yBot = THREE.MathUtils.lerp(0.552, 0.536, Math.sin(t * Math.PI * 0.5));
      yTop = THREE.MathUtils.lerp(0.624, 0.668, t);
    } else {
      const t = (u - uSplit) / (1 - uSplit);
      yBot = THREE.MathUtils.lerp(0.536, 0.772, Math.pow(t, 0.86));
      yTop = THREE.MathUtils.lerp(0.668, 0.784, Math.pow(t, 0.72));
    }
    const y = THREE.MathUtils.lerp(yBot, yTop, v);

    let ax: number;
    let az: number;
    let nx: number;
    let nz: number;

    if (u <= uSplit) {
      const t = u / uSplit;
      const tyF = THREE.MathUtils.clamp((y - sF.yBot) / Math.max(0.08, sF.yBelt - sF.yBot), 0, 1);
      const [edgeX] = evalFlank(Z_FRONT, tyF, 1);
      // Smoothly sweeps from inner grille edge (0.496) right to exact front corner (edgeX) at t=1!
      ax = THREE.MathUtils.lerp(0.496, edgeX, t);
      // Stay cleanly proud of the recessed headlamp pocket along both lower and upper edges!
      const zFront = evalFrontZAtXY(ax, Math.min(y, sF.yBelt), 0);
      const zAbove = y > sF.yBelt ? (y - sF.yBelt) * 0.48 : 0;
      az = zFront - zAbove;
      nx = THREE.MathUtils.lerp(0.28, 0.68, t);
      nz = THREE.MathUtils.lerp(0.96, 0.73, t);
    } else {
      const t = (u - uSplit) / (1 - uSplit);
      // Starts at EXACT z = Z_FRONT (matching t=1 above to 0.000mm!) and sweeps smoothly back to z=1.50!
      const z = THREE.MathUtils.lerp(Z_FRONT, 1.50, Math.pow(t, 0.94));
      const s = sampleBody(z);
      const fv = THREE.MathUtils.clamp((y - s.yBot) / Math.max(0.08, s.yBelt - s.yBot), 0, 1);
      const [fx, , fz] = evalFlank(z, fv, 1);
      const hoodCrown = evalHoodSurface(z, 0.96);
      const overT = THREE.MathUtils.clamp((y - s.yBelt) / 0.06, 0, 1);
      ax = THREE.MathUtils.lerp(fx, hoodCrown.x, overT * 0.35);
      az = fz - overT * 0.015;
      nx = THREE.MathUtils.lerp(0.68, 0.98, t);
      nz = THREE.MathUtils.lerp(0.73, 0.16, t);
    }

    const ny = 0.18 * v;
    const nl = Math.hypot(nx, ny, nz);
    return [
      side * (ax + (nx / nl) * skinOffset),
      y + (ny / nl) * skinOffset,
      az + (nz / nl) * skinOffset,
    ];
  };

  for (const side of [1, -1] as const) {
    // (1) Deep gloss-black sculpted headlamp inner housing locked cleanly (+7mm) inside the recessed corner!
    const bucketGeo = makeGridGeo(
      28,
      12,
      (iu, iv) => evalHeadlampPt(iu / 28, iv / 12, side, 0.007),
      side < 0,
    );
    g.add(new THREE.Mesh(bucketGeo, mats.deepBlack));

    // (2) Sculpted Chrome Upper Eyebrow Accent Bar inside the lamp
    const topPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 20; i++) {
      const [px, py, pz] = evalHeadlampPt(0.03 + (i / 20) * 0.90, 0.88, side, 0.009);
      topPts.push(new THREE.Vector3(px, py, pz));
    }
    g.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(topPts), 28, 0.0058, 6, false),
        mats.chrome,
      ),
    );

    // (3) Bold Signature Bright-White Boomerang / L-Shaped LED DRL framing bottom & outer corner!
    const drlPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const [px, py, pz] = evalHeadlampPt(0.04 + (i / 16) * 0.46, 0.14, side, 0.010);
      drlPts.push(new THREE.Vector3(px, py, pz));
    }
    for (let i = 1; i <= 8; i++) {
      const t = i / 8;
      const [px, py, pz] = evalHeadlampPt(0.50 - t * 0.06, 0.14 + t * 0.72, side, 0.010);
      drlPts.push(new THREE.Vector3(px, py, pz));
    }
    g.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(drlPts), 36, 0.0075, 8, false),
        mats.drlLed,
      ),
    );

    // (4) Large Bi-Function Projector Lens + Chrome Shroud + Inner High-Beam Reflector + Amber Corner
    const [projX, projY, projZ] = evalHeadlampPt(0.32, 0.50, side, 0.011);
    const shroud = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.0072, 10, 24), mats.chrome);
    shroud.position.set(projX, projY, projZ);
    shroud.rotation.y = side * 0.42;
    g.add(shroud);

    const lensDome = new THREE.Mesh(new THREE.SphereGeometry(0.028, 16, 12), mats.projectorGlass);
    lensDome.scale.set(1, 1, 0.48);
    lensDome.position.set(projX, projY, projZ + 0.003);
    g.add(lensDome);

    const [hiX, hiY, hiZ] = evalHeadlampPt(0.15, 0.50, side, 0.0095);
    const hiReflector = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 10), mats.chrome);
    hiReflector.scale.set(1.18, 0.82, 0.36);
    hiReflector.position.set(hiX, hiY, hiZ);
    g.add(hiReflector);

    const [sigX, sigY, sigZ] = evalHeadlampPt(0.62, 0.52, side, 0.0085);
    const sigBulb = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 10), mats.amberBulb);
    sigBulb.scale.set(0.65, 0.85, 1.15);
    sigBulb.position.set(sigX, sigY, sigZ);
    g.add(sigBulb);

    // (5) Flush Clear Polycarbonate Outer Lens Shell (+12mm tight conformance — silky smooth!)
    const outerLensGeo = makeGridGeo(
      28,
      12,
      (iu, iv) => evalHeadlampPt(iu / 28, iv / 12, side, 0.012),
      side < 0,
    );
    g.add(new THREE.Mesh(outerLensGeo, mats.clearLens));

    // (6) Sharp Deep-Black Triangular Fog-Lamp Air Curtain Pocket + Circular Projector Fog Lamp
    const fogGeo = makeGridGeo(
      12,
      12,
      (iy, ix) => {
        const ty = iy / 12;
        const y = THREE.MathUtils.lerp(0.244, 0.456, ty);
        const minX = THREE.MathUtils.lerp(0.515, 0.662, ty);
        const maxX = THREE.MathUtils.lerp(0.708, 0.678, ty);
        const ax = THREE.MathUtils.lerp(minX, maxX, ix / 12);
        const z = evalFrontZAtXY(ax, y, -0.022);
        return [side * ax, y, z];
      },
      side < 0,
    );
    g.add(new THREE.Mesh(fogGeo, mats.deepBlack));

    // Round projector fog lamp + dark chrome ring tucked inside lower-outer corner of triangle
    const fogAx = 0.618;
    const fogY = 0.312;
    const fogZ = evalFrontZAtXY(fogAx, fogY, -0.010);
    const fogRing = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.0055, 10, 22), mats.darkChrome);
    fogRing.position.set(side * fogAx, fogY, fogZ);
    fogRing.rotation.y = side * 0.45;
    g.add(fogRing);

    const fogLamp = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 12), mats.projectorGlass);
    fogLamp.scale.set(1, 1, 0.45);
    fogLamp.position.set(side * fogAx, fogY, fogZ - 0.002);
    g.add(fogLamp);
  }

  return g;
}

/**
 * 6. Seamless Fastback Greenhouse with Clear Smoked Tint, Crisp Jet-Black B-Pillar & Chrome Beltline
 */
function buildFastbackGreenhouse(
  mats: {
    paint: THREE.Material;
    glass: THREE.Material;
    deepBlack: THREE.Material;
    glossBlack: THREE.Material;
    matteBlack: THREE.Material;
    chrome: THREE.Material;
  },
): THREE.Group {
  const g = new THREE.Group();

  // (A) Cambered Roof Panel (z = -0.92 to +0.12)
  const roofGeo = makeGridGeo(
    30,
    24,
    (iz, ix) => {
      const z = THREE.MathUtils.lerp(-0.92, 0.12, iz / 30);
      const gs = sampleGh(z);
      const nx = (ix / 24 - 0.5) * 2;
      const x = nx * gs.hwTop;
      const y = gs.yTop + (1 - nx * nx) * gs.camber;
      return [x, y, z];
    },
    true,
  );
  g.add(new THREE.Mesh(roofGeo, mats.paint));

  // (B) Curved Flush Windshield (z = +0.12 to +0.84)
  const wsGeo = makeGridGeo(
    22,
    26,
    (iz, ix) => {
      const tz = iz / 22;
      const z = THREE.MathUtils.lerp(0.12, 0.84, tz);
      const gs = sampleGh(z);
      const nx = (ix / 26 - 0.5) * 2;
      const halfW = gs.hwTop - 0.044;
      const x = nx * halfW;
      const y = gs.yTop + (1 - nx * nx) * gs.camber - 0.005;
      const zWrap = z - nx * nx * 0.056 * Math.sin((0.25 + tz * 0.75) * Math.PI * 0.65);
      return [x, y, zWrap];
    },
    true,
  );
  g.add(new THREE.Mesh(wsGeo, mats.glass));

  // (C) Curved Flush Fastback Rear Glass (z = -1.76 to -0.92) — locked seamlessly to trunk deck!
  const rearGlassGeo = makeGridGeo(
    24,
    26,
    (iz, ix) => {
      const tz = iz / 24;
      const z = THREE.MathUtils.lerp(-1.76, -0.92, tz);
      const gs = sampleGh(z);
      const nx = (ix / 26 - 0.5) * 2;
      const halfW = gs.hwTop - 0.048;
      const x = nx * halfW;
      const y = gs.yTop + (1 - nx * nx) * gs.camber - 0.004;
      const zWrap = z + nx * nx * 0.040 * Math.sin(tz * Math.PI);
      return [x, y, zWrap];
    },
    true,
  );
  g.add(new THREE.Mesh(rearGlassGeo, mats.glass));

  // Thin black ceramic frit trim line sealing the rear glass base cleanly to the painted trunk deck
  const rearSealPts: THREE.Vector3[] = [];
  for (let ix = 0; ix <= 24; ix++) {
    const nx = (ix / 24 - 0.5) * 2;
    const gs = sampleGh(-1.76);
    const x = nx * (gs.hwTop - 0.036);
    const y = gs.yTop + (1 - nx * nx) * gs.camber + 0.002;
    rearSealPts.push(new THREE.Vector3(x, y, -1.76));
  }
  g.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rearSealPts), 28, 0.008, 6, false),
      mats.deepBlack,
    ),
  );

  // (D) Sculpted Painted A-Pillars, Roof Cantrails, C-Pillars & Side Window DLO Glass
  for (const side of [1, -1] as const) {
    const dloTopV = (z: number): number => {
      if (z >= 0.68 || z <= -1.36) return 0.0;
      const frontOpen = 1 - THREE.MathUtils.smoothstep(z, 0.14, 0.68);
      const rearOpen = THREE.MathUtils.smoothstep(z, -1.36, -0.78);
      return 0.875 * Math.pow(frontOpen, 0.70) * Math.pow(rearOpen, 0.76);
    };

    // 1. Continuous sculpted body-colored A-pillar + roof cantrail + fastback C-pillar shell
    const pillarShellGeo = makeGridGeo(
      68,
      10,
      (iz, iv) => {
        const z = THREE.MathUtils.lerp(-1.76, 0.84, iz / 68);
        const vMin = dloTopV(z);
        const v = THREE.MathUtils.lerp(vMin, 1.0, iv / 10);
        return evalGhSide(z, v, side, 0);
      },
      side < 0,
    );
    g.add(new THREE.Mesh(pillarShellGeo, mats.paint));

    // 2. Crisp dark rubber window-seal gasket running cleanly along the upper DLO arch
    const archSealPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 40; i++) {
      const z = THREE.MathUtils.lerp(-1.36, 0.68, i / 40);
      const [px, py, pz] = evalGhSide(z, dloTopV(z), side, 0.002);
      archSealPts.push(new THREE.Vector3(px, py, pz));
    }
    g.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(archSealPts), 46, 0.0085, 6, false),
        mats.deepBlack,
      ),
    );

    // 3. Flush recessed translucent smoked curved side glass spanning the exact DLO opening!
    const sideGlassGeo = makeGridGeo(
      50,
      10,
      (iz, iv) => {
        const z = THREE.MathUtils.lerp(-1.36, 0.68, iz / 50);
        const vMax = Math.max(0.005, dloTopV(z) + 0.015);
        const v = THREE.MathUtils.lerp(0.0, vMax, iv / 10);
        return evalGhSide(z, v, side, 0.014);
      },
      side < 0,
    );
    g.add(new THREE.Mesh(sideGlassGeo, mats.glass));

    // 4. Prominent Opaque Jet-Black B-Pillar Sash Divider (proud of glass at inset=0.003 so it pops clearly!)
    const bPillarGeo = makeGridGeo(
      8,
      12,
      (iz, iv) => {
        const z = THREE.MathUtils.lerp(-0.22, -0.06, iz / 8);
        const vMax = dloTopV(z) + 0.015;
        const v = THREE.MathUtils.lerp(0.0, vMax, iv / 12);
        return evalGhSide(z, v, side, 0.003);
      },
      side < 0,
    );
    g.add(new THREE.Mesh(bPillarGeo, mats.deepBlack));

    // 5. Crisp Jet-Black Rear Quarter Glass Divider Bar
    const cDivGeo = makeGridGeo(
      4,
      10,
      (iz, iv) => {
        const z = THREE.MathUtils.lerp(-1.02, -0.96, iz / 4);
        const vMax = dloTopV(z) + 0.014;
        const v = THREE.MathUtils.lerp(0.0, vMax, iv / 10);
        return evalGhSide(z, v, side, 0.003);
      },
      side < 0,
    );
    g.add(new THREE.Mesh(cDivGeo, mats.deepBlack));

    // 6. Signature Bright Chrome Lower Window Beltline Molding with smooth rear crescent upturn
    const chromePts: THREE.Vector3[] = [];
    for (let i = 0; i <= 36; i++) {
      const z = THREE.MathUtils.lerp(-1.38, 0.70, i / 36);
      const kick = i < 6 ? Math.pow(1 - i / 6, 1.55) * 0.055 : 0;
      const [px, py, pz] = evalGhSide(z, kick, side, 0.001);
      chromePts.push(new THREE.Vector3(px, py + 0.004, pz));
    }
    g.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(chromePts), 44, 0.008, 6, false),
        mats.chrome,
      ),
    );
  }

  // (E) Sleek Roof Shark-Fin Antenna
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.quadraticCurveTo(0.055, 0.052, 0.135, 0.064);
  finShape.lineTo(0.160, 0.005);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 3,
  });
  finGeo.center();
  finGeo.rotateY(Math.PI / 2);
  const fin = new THREE.Mesh(finGeo, mats.paint);
  fin.position.set(0, 1.434, -0.78);
  fin.rotation.x = 0.12;
  g.add(fin);

  // (E2) Flush Tinted Power Sunroof Glass Panel (matches blueprint Front 3/4 & High 3/4!)
  const sunGeo = makeGridGeo(
    8,
    14,
    (iz, ix) => {
      const z = THREE.MathUtils.lerp(-0.42, 0.04, iz / 8);
      const gs = sampleGh(z);
      const nx = ((ix / 14) - 0.5) * 2 * 0.72;
      const x = nx * gs.hwTop;
      const y = gs.yTop + (1 - nx * nx) * gs.camber + 0.0025;
      return [x, y, z];
    },
    true,
  );
  g.add(new THREE.Mesh(sunGeo, mats.glossBlack));

  // (F) Tight Recessed Matte-Black Wiper Cowl + Twin Wiper Blades cleanly tucked below hood edge
  const cowlGeo = makeGridGeo(
    6,
    22,
    (iz, ix) => {
      const z = THREE.MathUtils.lerp(0.77, 0.84, iz / 6);
      const nx = (ix / 22 - 0.5) * 2;
      const x = nx * 0.72;
      const y = 0.876 + (1 - nx * nx) * 0.018;
      return [x, y, z - nx * nx * 0.045];
    },
    true,
  );
  g.add(new THREE.Mesh(cowlGeo, mats.deepBlack));

  for (const [x0, x1, yOff] of [
    [-0.56, 0.04, 0.902],
    [0.08, 0.58, 0.906],
  ]) {
    const wCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x0, yOff, 0.79),
      new THREE.Vector3((x0 + x1) * 0.5, yOff + 0.009, 0.81),
      new THREE.Vector3(x1, yOff + 0.004, 0.79),
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(wCurve, 12, 0.005, 5, false), mats.deepBlack));
  }

  return g;
}

/**
 * 7. WATERTIGHT Trunk Decklid + Ducktail Spoiler Lip + Rear Fascia + Bold Ruby-Red LED Tail Lamps
 *    + Recessed Trapezoidal License Plate Trough + Chrome U-Wing Diffuser
 */
function buildRearDeckAndFascia(
  mats: {
    paint: THREE.Material;
    matteBlack: THREE.Material;
    deepBlack: THREE.Material;
    glossBlack: THREE.Material;
    chrome: THREE.Material;
    darkChrome: THREE.Material;
    tailRed: THREE.Material;
    tailLedBright: THREE.Material;
    tailReverseClear: THREE.Material;
    reflectorRed: THREE.Material;
  },
): THREE.Group {
  const g = new THREE.Group();

  // (A) 100% WATERTIGHT Trunk Decklid spanning z = Z_REAR (-2.185) to z = -1.76!
  //     At tz = 0 (rear lip), locks VERTEX-FOR-VERTEX onto evalRearSurfacePoint(nx, 1.0)!
  //     At tz = 1 (rear glass base), locks smoothly onto rearGlassGeo & C-pillars!
  const deckGeo = makeGridGeo(
    28,
    44,
    (iz, ix) => {
      const tz = iz / 28;
      const z = THREE.MathUtils.lerp(Z_REAR, -1.76, tz);
      const s = sampleBody(z);
      const [edgeX, edgeY, edgeZ] = evalFlank(z, 1.0, 1);
      const nx = (ix / 44 - 0.5) * 2;
      const absNx = Math.abs(nx);
      const x = nx * edgeX;

      const rearLip = evalRearSurfacePoint(nx, 1.0);
      const ducktail = Math.exp(-(((tz - 0.14) / 0.18) ** 2)) * 0.018 * (1 - absNx * absNx * 0.65);
      const crown = (1 - Math.pow(absNx, 2.15)) * (s.yCrown - edgeY);
      const yBase = edgeY + crown + ducktail;
      const y = THREE.MathUtils.lerp(rearLip.y, yBase, THREE.MathUtils.smoothstep(tz, 0, 0.22));

      const zwBase = THREE.MathUtils.lerp(z, edgeZ, Math.pow(absNx, 2.05));
      const zw = THREE.MathUtils.lerp(rearLip.z, zwBase, THREE.MathUtils.smoothstep(tz, 0, 0.22));
      return [x, y, zw];
    },
    true,
  );
  g.add(new THREE.Mesh(deckGeo, mats.paint));

  // (B) Watertight Sculpted Rear Trunk Vertical Face + Bumper Fascia
  const rearFasciaGeo = makeGridGeo(
    44,
    80,
    (iy, ix) => {
      const ty = iy / 44;
      const nx = (ix / 80 - 0.5) * 2;
      const base = evalRearSurfacePoint(nx, ty);
      let { x, y, z } = base;

      // DEEP TRAPEZOIDAL LICENSE PLATE RECESS (y = 0.63..0.85)
      if (y >= 0.61 && y <= 0.87 && Math.abs(x) <= 0.39) {
        const tH = THREE.MathUtils.clamp((y - 0.63) / (0.85 - 0.63), 0, 1);
        const hw = THREE.MathUtils.lerp(0.245, 0.355, tH);
        const dIn = Math.min(hw - Math.abs(x), y - 0.63, 0.85 - y);
        if (dIn > 0) {
          z += THREE.MathUtils.smoothstep(dIn, 0, 0.026) * 0.052;
        }
      }

      // Crisp horizontal bumper shoulder crease right below the trunk recess
      z -= Math.exp(-(((y - 0.580) / 0.020) ** 2)) * 0.014;

      return [x, y, z];
    },
    true,
  );
  g.add(new THREE.Mesh(rearFasciaGeo, mats.paint));

  // (C) Deep Matte-Black Lower Rear Diffuser Valance (wraps cleanly around rear lower corners!)
  const diffuserGeo = makeGridGeo(
    10,
    48,
    (iy, ix) => {
      const ty = THREE.MathUtils.lerp(0.0, 0.21, iy / 10);
      const nx = (ix / 48 - 0.5) * 2 * 0.96;
      const p = evalRearSurfacePoint(nx, ty);
      return [p.x, p.y, p.z - 0.008];
    },
    true,
  );
  g.add(new THREE.Mesh(diffuserGeo, mats.deepBlack));

  // Side lower rear diffuser corner wrap so Side Profile matches blueprint's black rear skirt!
  for (const side of [1, -1] as const) {
    const sideDiffGeo = makeGridGeo(
      10,
      6,
      (iz, iv) => {
        const z = THREE.MathUtils.lerp(Z_REAR, -1.78, iz / 10);
        const v = THREE.MathUtils.lerp(0.0, 0.16 * (1 - iz / 10 * 0.72), iv / 6);
        const [fx, fy, fz] = evalFlank(z, v, side);
        return [fx + side * 0.003, fy, fz];
      },
      side < 0,
    );
    g.add(new THREE.Mesh(sideDiffGeo, mats.deepBlack));
  }

  // Iconic Continuous Bright-Chrome Double-Bracket / U-Wing Diffuser Molding
  const uWingPts: Array<[number, number]> = [
    [-0.68, 0.376],
    [-0.68, 0.316],
    [-0.42, 0.316],
    [-0.33, 0.372],
    [0.0, 0.376],
    [0.33, 0.372],
    [0.42, 0.316],
    [0.68, 0.316],
    [0.68, 0.376],
  ];
  const uWing3D = uWingPts.map(([px, py]) => new THREE.Vector3(px, py, evalRearZAtXY(px, py, -0.015)));
  g.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(uWing3D, false, 'catmullrom', 0.14), 76, 0.0085, 8, false),
      mats.chrome,
    ),
  );

  for (const side of [1, -1] as const) {
    const topPts = [
      new THREE.Vector3(side * 0.40, 0.376, evalRearZAtXY(side * 0.40, 0.376, -0.015)),
      new THREE.Vector3(side * 0.68, 0.376, evalRearZAtXY(side * 0.68, 0.376, -0.015)),
    ];
    g.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(topPts), 12, 0.008, 6, false),
        mats.chrome,
      ),
    );

    const refMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.036, 0.014), mats.reflectorRed);
    refMesh.position.set(side * 0.55, 0.346, evalRearZAtXY(side * 0.55, 0.346, -0.012));
    refMesh.rotation.y = side * -0.22;
    g.add(refMesh);

    // Flush-angled vertical outer black aero boomerang slits (on far outer lower rear bumper)
    const slitPts = [
      new THREE.Vector3(side * 0.722, 0.405, evalRearZAtXY(side * 0.722, 0.405, -0.004)),
      new THREE.Vector3(side * 0.742, 0.495, evalRearZAtXY(side * 0.742, 0.495, -0.004)),
      new THREE.Vector3(side * 0.715, 0.562, evalRearZAtXY(side * 0.715, 0.562, -0.004)),
    ];
    g.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(slitPts), 12, 0.009, 6, false),
        mats.deepBlack,
      ),
    );
  }

  // 4 subtle vertical rear diffuser fins
  for (const fx of [-0.24, -0.08, 0.08, 0.24]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.072, 0.024), mats.glossBlack);
    fin.position.set(fx, 0.300, evalRearZAtXY(fx, 0.300, -0.012));
    g.add(fin);
  }

  // Prominent Centered Rear Hyundai H Emblem (crisp dark-chrome shadow backing + gleaming H proud of trunk!)
  const embY = 0.912;
  const rearEmbRimGeo = new THREE.CylinderGeometry(0.072, 0.076, 0.010, 28);
  rearEmbRimGeo.rotateX(Math.PI / 2);
  rearEmbRimGeo.scale(1.0, 0.52, 1.0);
  const rearEmbRim = new THREE.Mesh(rearEmbRimGeo, mats.darkChrome);
  rearEmbRim.position.set(0, embY, -2.164);
  g.add(rearEmbRim);

  const rearEmblem = buildHyundaiEmblem(0.072, mats.chrome);
  rearEmblem.position.set(0, embY, -2.174);
  rearEmblem.rotation.y = Math.PI;
  g.add(rearEmblem);

  // Clean recessed GCC rear license plate sitting cleanly IN FRONT of the recessed license trough!
  const plateZ = evalRearZAtXY(0, 0.748, 0.032);
  const plateFrame = new THREE.Mesh(new THREE.BoxGeometry(0.395, 0.102, 0.008), mats.darkChrome);
  plateFrame.position.set(0, 0.748, plateZ + 0.003);
  g.add(plateFrame);

  const rearPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.376, 0.086, 0.009),
    new THREE.MeshStandardMaterial({ color: 0xf6f8fb, roughness: 0.35, metalness: 0.02 }),
  );
  rearPlate.position.set(0, 0.748, plateZ);
  g.add(rearPlate);

  // (D) Bold Deep-Crimson Faceted Wrap-Around 2-Piece LED Tail Lamps (Exact Blueprint Shape!)
  for (const side of [1, -1] as const) {
    const evalTailPt = (u: number, v: number, offset: number): [number, number, number] => {
      if (u <= 0.56) {
        const t = u / 0.56;
        // Authentic inner trunk spacing (x=0.335..0.728) leaving clean generous space around H emblem!
        const ax = THREE.MathUtils.lerp(0.335, 0.728, t);
        const yBot = THREE.MathUtils.lerp(0.842, 0.780, Math.pow(t, 0.85));
        const yTop = THREE.MathUtils.lerp(0.924, 0.948, t);
        const y = THREE.MathUtils.lerp(yBot, yTop, v);
        const z = evalRearZAtXY(ax, y, -offset);
        return [side * ax, y, z];
      }
      const t = (u - 0.56) / 0.44;
      const z = THREE.MathUtils.lerp(Z_REAR + 0.14, -1.62, t);
      const yBot = THREE.MathUtils.lerp(0.780, 0.934, Math.pow(t, 0.80));
      const yTop = THREE.MathUtils.lerp(0.948, 0.954, t);
      const y = THREE.MathUtils.lerp(yBot, yTop, v);
      const s = sampleBody(z);
      const fv = THREE.MathUtils.clamp((y - s.yBot) / Math.max(0.1, s.yBelt - s.yBot), 0, 1);
      const [fx, , fz] = evalFlank(z, fv, 1);
      return [side * (fx + offset * 0.85), y, fz - offset * 0.35];
    };

    // Dark perimeter gasket trim
    const tailTrimGeo = makeGridGeo(
      28,
      12,
      (iu, iv) => evalTailPt(iu / 28, iv / 12, 0.004),
      side > 0,
    );
    g.add(new THREE.Mesh(tailTrimGeo, mats.deepBlack));

    // Deep glossy ruby-crimson sculpted 3D crystal tail lamp lens
    const tailGeo = makeGridGeo(
      28,
      12,
      (iu, iv) => evalTailPt(iu / 28, iv / 12, 0.011),
      side > 0,
    );
    g.add(new THREE.Mesh(tailGeo, mats.tailRed));

    // Subtle rich inner segmented LED light bars (clean OEM depth, never neon sticks!)
    for (const vLine of [0.76, 0.52]) {
      const bladePts: THREE.Vector3[] = [];
      for (let i = 0; i <= 20; i++) {
        const [px, py, pz] = evalTailPt(0.06 + (i / 20) * 0.84, vLine, 0.0135);
        bladePts.push(new THREE.Vector3(px, py, pz));
      }
      g.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bladePts), 28, 0.0055, 6, false),
          mats.tailLedBright,
        ),
      );
    }

    // Crisp smoked-clear reverse & turn signal crystal wedge along lower inner trunk section
    const revGeo = makeGridGeo(
      12,
      5,
      (iu, iv) => evalTailPt(0.06 + (iu / 12) * 0.44, 0.08 + (iv / 5) * 0.28, 0.0135),
      side > 0,
    );
    g.add(new THREE.Mesh(revGeo, mats.tailReverseClear));
  }

  // Authentic upper-left trunk ACCENT micro-badging (+X is LEFT when viewing Rear Elevation from -Z!)
  for (let i = 0; i < 6; i++) {
    const lx = 0.58 - i * 0.022;
    const ly = 0.962;
    const letter = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.012, 0.004), mats.darkChrome);
    letter.position.set(lx, ly, evalRearZAtXY(lx, ly, -0.006));
    g.add(letter);
  }

  return g;
}

/**
 * 8. Authentic 16-Inch Dual-Tone Machined Split-5-Spoke Twisted Turbine Alloy Wheel & Tire
 */
function build16InchTurbineWheel(
  mats: {
    tireRubber: THREE.Material;
    alloySilver: THREE.Material;
    deepBlack: THREE.Material;
    glossBlack: THREE.Material;
    brakeSteel: THREE.Material;
    caliper: THREE.Material;
    chrome: THREE.Material;
  },
  side: 1 | -1,
): THREE.Group {
  const wheel = new THREE.Group();
  const R = PROTOTYPE_DIMS.tireOuterRadius;
  const rRim = PROTOTYPE_DIMS.rimRadius;
  const halfW = PROTOTYPE_DIMS.tireWidth * 0.5;

  // Rounded sidewall 195/55 R16 tire profile
  const tirePts: THREE.Vector2[] = [
    new THREE.Vector2(rRim - 0.006, -halfW * 0.86),
    new THREE.Vector2(rRim + 0.018, -halfW * 0.98),
    new THREE.Vector2(rRim + 0.056, -halfW * 1.03),
    new THREE.Vector2(R - 0.018, -halfW * 0.94),
    new THREE.Vector2(R, -halfW * 0.78),
    new THREE.Vector2(R + 0.002, 0),
    new THREE.Vector2(R, halfW * 0.78),
    new THREE.Vector2(R - 0.018, halfW * 0.94),
    new THREE.Vector2(rRim + 0.056, halfW * 1.03),
    new THREE.Vector2(rRim + 0.018, halfW * 0.98),
    new THREE.Vector2(rRim - 0.006, halfW * 0.86),
  ];
  const tireGeo = new THREE.LatheGeometry(tirePts, 48);
  tireGeo.rotateZ(Math.PI / 2);
  wheel.add(new THREE.Mesh(tireGeo, mats.tireRubber));

  // Deep pitch-black inner rim barrel
  const barrelPts: THREE.Vector2[] = [
    new THREE.Vector2(rRim - 0.004, -halfW * 0.84),
    new THREE.Vector2(rRim - 0.018, -halfW * 0.65),
    new THREE.Vector2(rRim - 0.018, halfW * 0.55),
    new THREE.Vector2(rRim - 0.002, halfW * 0.86),
    new THREE.Vector2(rRim + 0.006, halfW * 0.88),
    new THREE.Vector2(rRim + 0.004, halfW * 0.76),
    new THREE.Vector2(rRim - 0.012, halfW * 0.74),
  ];
  const barrelGeo = new THREE.LatheGeometry(barrelPts, 44);
  barrelGeo.rotateZ(side > 0 ? -Math.PI / 2 : Math.PI / 2);
  wheel.add(new THREE.Mesh(barrelGeo, mats.deepBlack));

  // Crisp machined outer rim flange ring
  const lipRing = new THREE.Mesh(
    new THREE.TorusGeometry(rRim - 0.004, 0.0075, 10, 44),
    mats.alloySilver,
  );
  lipRing.rotation.y = Math.PI / 2;
  lipRing.position.x = side * (halfW * 0.84);
  wheel.add(lipRing);

  // 5 Authentic Hyundai Accent Directional Split-5-Spoke Machined Silver + Gloss-Black Turbine Blades!
  const faceX = side * (halfW * 0.74);
  const spinDir = side > 0 ? 1 : -1;
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const spokeGroup = new THREE.Group();
    spokeGroup.rotation.x = angle;

    // Primary curved diamond-cut machined silver turbine blade (swept hook at rim lip)
    const primaryShape = new THREE.Shape();
    primaryShape.moveTo(0.036, -0.008 * spinDir);
    primaryShape.quadraticCurveTo(0.115, 0.012 * spinDir, rRim - 0.010, 0.056 * spinDir);
    primaryShape.lineTo(rRim - 0.010, 0.082 * spinDir);
    primaryShape.quadraticCurveTo(0.112, 0.036 * spinDir, 0.038, 0.014 * spinDir);
    primaryShape.closePath();

    const primaryGeo = new THREE.ExtrudeGeometry(primaryShape, {
      depth: 0.012,
      bevelEnabled: true,
      bevelThickness: 0.0025,
      bevelSize: 0.002,
      bevelSegments: 2,
    });
    primaryGeo.rotateY(Math.PI / 2);
    const primaryMesh = new THREE.Mesh(primaryGeo, mats.alloySilver);
    primaryMesh.position.x = faceX - (side > 0 ? 0.008 : 0.004);
    primaryMesh.rotation.z = side * -0.09;
    spokeGroup.add(primaryMesh);

    // Secondary slender machined silver accent vane (creates the signature Accent split-spoke look!)
    const secShape = new THREE.Shape();
    secShape.moveTo(0.055, -0.022 * spinDir);
    secShape.quadraticCurveTo(0.120, -0.024 * spinDir, rRim - 0.012, 0.006 * spinDir);
    secShape.lineTo(rRim - 0.012, 0.020 * spinDir);
    secShape.quadraticCurveTo(0.118, -0.012 * spinDir, 0.055, -0.012 * spinDir);
    secShape.closePath();

    const secGeo = new THREE.ExtrudeGeometry(secShape, { depth: 0.010, bevelEnabled: false });
    secGeo.rotateY(Math.PI / 2);
    const secMesh = new THREE.Mesh(secGeo, mats.alloySilver);
    secMesh.position.x = faceX - (side > 0 ? 0.012 : -0.002);
    secMesh.rotation.z = side * -0.10;
    spokeGroup.add(secMesh);

    // Deep gloss-black recessed backing pocket behind each split-spoke pair
    const blackShape = new THREE.Shape();
    blackShape.moveTo(0.034, -0.026 * spinDir);
    blackShape.quadraticCurveTo(0.115, -0.028 * spinDir, rRim - 0.010, -0.006 * spinDir);
    blackShape.lineTo(rRim - 0.010, 0.068 * spinDir);
    blackShape.quadraticCurveTo(0.112, 0.026 * spinDir, 0.036, 0.016 * spinDir);
    blackShape.closePath();

    const blackGeo = new THREE.ExtrudeGeometry(blackShape, { depth: 0.018, bevelEnabled: false });
    blackGeo.rotateY(Math.PI / 2);
    const blackMesh = new THREE.Mesh(blackGeo, mats.deepBlack);
    blackMesh.position.x = faceX - (side > 0 ? 0.026 : -0.008);
    blackMesh.rotation.z = side * -0.11;
    spokeGroup.add(blackMesh);

    wheel.add(spokeGroup);
  }

  // Deep-black hub boss + machined center cap + 5 recessed chrome lug nuts
  const hubGeo = new THREE.CylinderGeometry(0.044, 0.056, 0.032, 24);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, mats.deepBlack);
  hub.position.x = side * (halfW * 0.58);
  wheel.add(hub);

  const capGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.008, 22);
  capGeo.rotateZ(Math.PI / 2);
  const cap = new THREE.Mesh(capGeo, mats.alloySilver);
  cap.position.x = side * (halfW * 0.74);
  wheel.add(cap);

  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.016, 8), mats.chrome);
    lug.rotation.z = Math.PI / 2;
    lug.position.set(side * (halfW * 0.66), Math.sin(a) * 0.033, Math.cos(a) * 0.033);
    wheel.add(lug);
  }

  const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.016, 32), mats.brakeSteel);
  rotor.rotation.z = Math.PI / 2;
  rotor.position.x = side * (halfW * 0.16);
  wheel.add(rotor);

  const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.095, 0.068), mats.caliper);
  caliper.position.set(side * (halfW * 0.18), 0.032, -0.105);
  wheel.add(caliper);

  return wheel;
}

function buildExteriorDetails(
  mats: {
    paint: THREE.Material;
    matteBlack: THREE.Material;
    deepBlack: THREE.Material;
    glossBlack: THREE.Material;
    chrome: THREE.Material;
    drlLed: THREE.Material;
    cabinDark: THREE.Material;
  },
): THREE.Group {
  const g = new THREE.Group();

  // Dark matte underbody floorpan (cleanly tucked at y=0.20 so nothing peeks beneath bumpers)
  const underbody = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.06, 3.82), mats.deepBlack);
  underbody.position.set(0, 0.21, 0.0);
  g.add(underbody);

  for (const side of [1, -1] as const) {
    // EXACT Upward-Arching Wheel-Well Arch Liners: theta=[0..PI] has x>=0 -> rotateZ(+PI/2) maps to y'>=0!
    for (const az of [PROTOTYPE_DIMS.frontAxleZ, PROTOTYPE_DIMS.rearAxleZ]) {
      const linerGeo = new THREE.CylinderGeometry(
        PROTOTYPE_DIMS.archCutoutR + 0.010,
        PROTOTYPE_DIMS.archCutoutR + 0.010,
        0.28,
        24,
        1,
        true,
        0,
        Math.PI,
      );
      linerGeo.rotateZ(Math.PI / 2);
      const liner = new THREE.Mesh(linerGeo, mats.deepBlack);
      liner.position.set(side * 0.68, PROTOTYPE_DIMS.archCenterY, az);
      g.add(liner);
    }

    // Sculpted Side Mirror with black sail triangle + lower black stalk + painted cap + LED repeater
    const mirrorGroup = new THREE.Group();
    const [mx, my] = evalFlank(0.62, 1.0, side);
    mirrorGroup.position.set(mx, my + 0.014, 0.62);

    const sail = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.082, 0.105), mats.deepBlack);
    sail.position.set(side * -0.008, 0.018, 0.01);
    mirrorGroup.add(sail);

    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.028, 0.058), mats.deepBlack);
    stalk.position.set(side * 0.040, 0.024, 0.0);
    stalk.rotation.z = side * 0.24;
    mirrorGroup.add(stalk);

    const capGeo = new THREE.SphereGeometry(0.064, 18, 14);
    capGeo.scale(1.46, 0.68, 1.02);
    const cap = new THREE.Mesh(capGeo, mats.paint);
    cap.position.set(side * 0.114, 0.052, -0.012);
    mirrorGroup.add(cap);

    const lowerCapGeo = new THREE.SphereGeometry(0.060, 14, 10);
    lowerCapGeo.scale(1.38, 0.34, 0.96);
    const lowerCap = new THREE.Mesh(lowerCapGeo, mats.deepBlack);
    lowerCap.position.set(side * 0.112, 0.032, -0.012);
    mirrorGroup.add(lowerCap);

    const rep = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.009, 0.014), mats.drlLed);
    rep.position.set(side * 0.124, 0.050, 0.044);
    mirrorGroup.add(rep);
    g.add(mirrorGroup);

    // Chrome-topped pull door handles right along the upper character crease
    for (const hz of [-0.04, -0.84]) {
      const [hx, hy, hzw] = evalFlank(hz, 0.80, side);
      const handleGroup = new THREE.Group();
      handleGroup.position.set(hx + side * 0.007, hy, hzw);
      const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.122, 6, 10), mats.chrome);
      grip.rotation.x = Math.PI / 2;
      handleGroup.add(grip);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.020, 0.138), mats.paint);
      base.position.x = side * -0.005;
      handleGroup.add(base);
      g.add(handleGroup);
    }

    // Ultra-crisp OEM Panel Shutlines (Door seams + Fuel filler door)
    const addShutline = (pts3: Array<[number, number, number]>, r = 0.0028) => {
      const curve = new THREE.CatmullRomCurve3(pts3.map((p) => new THREE.Vector3(...p)));
      g.add(
        new THREE.Mesh(
          new THREE.TubeGeometry(curve, Math.max(8, pts3.length * 3), r, 4, false),
          mats.deepBlack,
        ),
      );
    };

    for (const dz of [0.76, -0.14]) {
      const seam: Array<[number, number, number]> = [];
      for (let k = 0; k <= 10; k++) {
        const [px, py, pz] = evalFlank(dz, k / 10, side);
        seam.push([px + side * 0.0015, py, pz]);
      }
      addShutline(seam);
    }
    const rearDoorSeam: Array<[number, number, number]> = [];
    for (let k = 0; k <= 12; k++) {
      const v = k / 12;
      const dz = THREE.MathUtils.lerp(-0.88, -1.16, Math.pow(v, 0.75));
      const [px, py, pz] = evalFlank(dz, v, side);
      rearDoorSeam.push([px + side * 0.0015, py, pz]);
    }
    addShutline(rearDoorSeam);

    if (side === 1) {
      const fuelPts: Array<[number, number, number]> = [];
      for (let k = 0; k <= 20; k++) {
        const a = (k / 20) * Math.PI * 2;
        const fz = -1.42 + Math.cos(a) * 0.072;
        const fv = 0.80 + Math.sin(a) * 0.088;
        const [px, py, pz] = evalFlank(fz, fv, 1);
        fuelPts.push([px + 0.002, py, pz]);
      }
      addShutline(fuelPts, 0.0022);
    }
  }

  // Realistic Dark Interior Cabin Silhouette visible through smoked studio glass
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.22, 0.42), mats.cabinDark);
  dash.position.set(0, 0.86, 0.58);
  g.add(dash);

  const steer = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.018, 8, 22), mats.cabinDark);
  steer.position.set(0.36, 0.96, 0.35);
  steer.rotation.x = 0.35;
  g.add(steer);

  const rearMirror = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.050, 0.024), mats.deepBlack);
  rearMirror.position.set(0, 1.26, 0.22);
  g.add(rearMirror);

  for (const sx of [-0.34, 0.34]) {
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.50, 0.12), mats.cabinDark);
    seatBack.position.set(sx, 0.89, -0.14);
    seatBack.rotation.x = -0.22;
    g.add(seatBack);

    const headrest = new THREE.Mesh(new THREE.CapsuleGeometry(0.084, 0.075, 6, 10), mats.cabinDark);
    headrest.scale.set(1.15, 0.9, 0.65);
    headrest.position.set(sx, 1.20, -0.22);
    g.add(headrest);

    const rearHR = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.055, 6, 10), mats.cabinDark);
    rearHR.scale.set(1.1, 0.82, 0.62);
    rearHR.position.set(sx, 1.14, -1.06);
    g.add(rearHR);
  }
  const rearBench = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.36, 0.16), mats.cabinDark);
  rearBench.position.set(0, 0.90, -1.08);
  rearBench.rotation.x = -0.24;
  g.add(rearBench);

  return g;
}

export function buildAccent2020GccPrototype(paintHex = 0xa6aeb8): THREE.Group {
  const root = new THREE.Group();
  root.name = 'HyundaiAccent2020GCC_ClassA';

  const mats = {
    paint: new THREE.MeshPhysicalMaterial({
      color: paintHex,
      metalness: 0.62,
      roughness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    }),
    // Authentic lighter smoked green-gray automotive glass so interior + jet-black B-pillar read crisply!
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x202a2e,
      metalness: 0.12,
      roughness: 0.05,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.54,
    }),
    clearLens: new THREE.MeshPhysicalMaterial({
      color: 0xe6f0fa,
      metalness: 0.08,
      roughness: 0.04,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.24,
    }),
    chrome: new THREE.MeshStandardMaterial({
      color: 0xecf1f7,
      metalness: 0.96,
      roughness: 0.10,
    }),
    darkChrome: new THREE.MeshStandardMaterial({
      color: 0x3a424c,
      metalness: 0.88,
      roughness: 0.22,
    }),
    deepBlack: new THREE.MeshStandardMaterial({
      color: 0x06080b,
      metalness: 0.04,
      roughness: 0.86,
    }),
    glossBlack: new THREE.MeshStandardMaterial({
      color: 0x0d1015,
      metalness: 0.22,
      roughness: 0.16,
    }),
    matteBlack: new THREE.MeshStandardMaterial({
      color: 0x14181e,
      metalness: 0.06,
      roughness: 0.84,
    }),
    tireRubber: new THREE.MeshStandardMaterial({
      color: 0x13161a,
      metalness: 0.03,
      roughness: 0.88,
    }),
    alloySilver: new THREE.MeshStandardMaterial({
      color: 0xdce3ec,
      metalness: 0.92,
      roughness: 0.14,
    }),
    brakeSteel: new THREE.MeshStandardMaterial({
      color: 0x6c747e,
      metalness: 0.82,
      roughness: 0.34,
    }),
    caliper: new THREE.MeshStandardMaterial({
      color: 0x3f4650,
      metalness: 0.6,
      roughness: 0.4,
    }),
    drlLed: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xf0f7ff,
      emissiveIntensity: 1.4,
      roughness: 0.15,
    }),
    projectorGlass: new THREE.MeshStandardMaterial({
      color: 0xf4f9ff,
      emissive: 0xdbeeff,
      emissiveIntensity: 1.0,
      roughness: 0.08,
      metalness: 0.2,
    }),
    amberBulb: new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.2,
      metalness: 0.2,
    }),
    tailRed: new THREE.MeshPhysicalMaterial({
      color: 0x68060e,
      metalness: 0.22,
      roughness: 0.12,
      clearcoat: 1.0,
    }),
    tailLedBright: new THREE.MeshStandardMaterial({
      color: 0xff222e,
      emissive: 0xc9101c,
      emissiveIntensity: 0.85,
      roughness: 0.15,
    }),
    tailReverseClear: new THREE.MeshStandardMaterial({
      color: 0xd8e0e8,
      metalness: 0.28,
      roughness: 0.12,
    }),
    reflectorRed: new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      emissive: 0x6b0b0b,
      emissiveIntensity: 0.35,
      roughness: 0.18,
    }),
    cabinDark: new THREE.MeshStandardMaterial({
      color: 0x161a20,
      metalness: 0.05,
      roughness: 0.88,
    }),
  };

  root.add(new THREE.Mesh(buildSideFlank(1), mats.paint));
  root.add(new THREE.Mesh(buildSideFlank(-1), mats.paint));
  root.add(new THREE.Mesh(buildHoodAndFrontFenders(), mats.paint));
  root.add(new THREE.Mesh(buildFrontBumperFascia(), mats.paint));
  root.add(buildCascadingGrille(mats));
  root.add(buildHeadlampsAndFogs(mats));
  root.add(buildFastbackGreenhouse(mats));
  root.add(buildRearDeckAndFascia(mats));
  root.add(buildExteriorDetails(mats));

  const wheelCoords: Array<[number, number, 1 | -1]> = [
    [PROTOTYPE_DIMS.wheelTrackHalf, PROTOTYPE_DIMS.frontAxleZ, 1],
    [-PROTOTYPE_DIMS.wheelTrackHalf, PROTOTYPE_DIMS.frontAxleZ, -1],
    [PROTOTYPE_DIMS.wheelTrackHalf, PROTOTYPE_DIMS.rearAxleZ, 1],
    [-PROTOTYPE_DIMS.wheelTrackHalf, PROTOTYPE_DIMS.rearAxleZ, -1],
  ];
  for (const [wx, wz, side] of wheelCoords) {
    const w = build16InchTurbineWheel(mats, side);
    w.position.set(wx, PROTOTYPE_DIMS.tireOuterRadius, wz);
    root.add(w);
  }

  root.updateMatrixWorld(true);
  return root;
}

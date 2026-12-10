import * as THREE from 'three';
import { ACCENT_DIMENSIONS } from '../domain/studioLogic';

/**
 * Class-A Continuous Parametric Surface Model for the 2020 Hyundai Accent SE (5th-gen HC Sedan).
 *
 * Every exterior panel — side flanks, front/rear bumpers, fenders, hood, trunk, doors, roof,
 * pillars, and glass — is generated from ONE unified analytical surface field so all panel
 * boundaries match to sub-millimeter tolerance with zero corner slits or protruding primitives.
 */

interface SplineControl {
  z: number;
  hwBot: number;
  hwMid: number;
  hwBelt: number;
  yBot: number;
  yBelt: number;
  yCrown: number;
  noseSweep: number;
}

const BODY_PROFILE_CTRL: readonly SplineControl[] = [
  // Rear bumper wrap & athletic upward diffuser sweep
  { z: -2.18, hwBot: 0.64, hwMid: 0.72, hwBelt: 0.70, yBot: 0.295, yBelt: 0.868, yCrown: 0.892, noseSweep: 0.145 },
  { z: -2.05, hwBot: 0.75, hwMid: 0.815, hwBelt: 0.79, yBot: 0.242, yBelt: 0.958, yCrown: 0.992, noseSweep: 0.078 },
  { z: -1.82, hwBot: 0.815, hwMid: 0.858, hwBelt: 0.83, yBot: 0.20, yBelt: 1.002, yCrown: 1.032, noseSweep: 0.02 },
  // Rear deck / C-pillar base
  { z: -1.50, hwBot: 0.836, hwMid: 0.868, hwBelt: 0.842, yBot: 0.18, yBelt: 1.012, yCrown: 1.042, noseSweep: 0.0 },
  // Rear axle / rear quarter
  { z: -1.245, hwBot: 0.84, hwMid: 0.872, hwBelt: 0.845, yBot: 0.175, yBelt: 1.002, yCrown: 1.028, noseSweep: 0.0 },
  // Rear door
  { z: -0.68, hwBot: 0.842, hwMid: 0.868, hwBelt: 0.842, yBot: 0.165, yBelt: 0.982, yCrown: 1.008, noseSweep: 0.0 },
  // B-pillar mid
  { z: -0.10, hwBot: 0.842, hwMid: 0.868, hwBelt: 0.842, yBot: 0.162, yBelt: 0.96, yCrown: 0.984, noseSweep: 0.0 },
  // Front door / A-pillar cowl
  { z: 0.80, hwBot: 0.84, hwMid: 0.868, hwBelt: 0.84, yBot: 0.165, yBelt: 0.935, yCrown: 0.968, noseSweep: 0.0 },
  // Front fender crown over front axle
  { z: 1.335, hwBot: 0.835, hwMid: 0.868, hwBelt: 0.835, yBot: 0.172, yBelt: 0.90, yCrown: 0.942, noseSweep: 0.0 },
  // Authentic longer horizontal 2020 Accent hood nose taper
  { z: 1.76, hwBot: 0.795, hwMid: 0.832, hwBelt: 0.795, yBot: 0.182, yBelt: 0.835, yCrown: 0.878, noseSweep: 0.035 },
  // Front headlamp corner (crisp Accent nose height)
  { z: 2.02, hwBot: 0.715, hwMid: 0.755, hwBelt: 0.725, yBot: 0.192, yBelt: 0.755, yCrown: 0.792, noseSweep: 0.105 },
  // Front bumper nose / cascading grille surround plane
  { z: 2.165, hwBot: 0.59, hwMid: 0.645, hwBelt: 0.615, yBot: 0.205, yBelt: 0.685, yCrown: 0.715, noseSweep: 0.185 },
];

export const FRONT_NOSE_Z = BODY_PROFILE_CTRL[BODY_PROFILE_CTRL.length - 1].z;
export const REAR_TAIL_Z = BODY_PROFILE_CTRL[0].z;

function catmull1D(vals: number[], zVals: number[], z: number): number {
  const clamped = THREE.MathUtils.clamp(z, zVals[0], zVals[zVals.length - 1]);
  let seg = 0;
  for (let i = 0; i < zVals.length - 1; i++) {
    if (clamped >= zVals[i] && clamped <= zVals[i + 1]) {
      seg = i;
      break;
    }
  }
  const t = (clamped - zVals[seg]) / Math.max(1e-5, zVals[seg + 1] - zVals[seg]);
  const p0 = vals[Math.max(0, seg - 1)];
  const p1 = vals[seg];
  const p2 = vals[Math.min(vals.length - 1, seg + 1)];
  const p3 = vals[Math.min(vals.length - 1, seg + 2)];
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

const _zArr = BODY_PROFILE_CTRL.map((c) => c.z);
const _hwBotArr = BODY_PROFILE_CTRL.map((c) => c.hwBot);
const _hwMidArr = BODY_PROFILE_CTRL.map((c) => c.hwMid);
const _hwBeltArr = BODY_PROFILE_CTRL.map((c) => c.hwBelt);
const _yBotArr = BODY_PROFILE_CTRL.map((c) => c.yBot);
const _yBeltArr = BODY_PROFILE_CTRL.map((c) => c.yBelt);
const _yCrownArr = BODY_PROFILE_CTRL.map((c) => c.yCrown);
const _sweepArr = BODY_PROFILE_CTRL.map((c) => c.noseSweep);

export interface BodySectionSample {
  z: number;
  hwBot: number;
  hwMid: number;
  hwBelt: number;
  yBot: number;
  yBelt: number;
  yCrown: number;
  noseSweep: number;
}

export function sampleBodySection(z: number): BodySectionSample {
  return {
    z,
    hwBot: catmull1D(_hwBotArr, _zArr, z),
    hwMid: catmull1D(_hwMidArr, _zArr, z),
    hwBelt: catmull1D(_hwBeltArr, _zArr, z),
    yBot: catmull1D(_yBotArr, _zArr, z),
    yBelt: catmull1D(_yBeltArr, _zArr, z),
    yCrown: catmull1D(_yCrownArr, _zArr, z),
    noseSweep: Math.max(0, catmull1D(_sweepArr, _zArr, z)),
  };
}

function sampleArchCutout(z: number): { lift: number; flare: number } {
  const arches = [
    { center: ACCENT_DIMENSIONS.frontAxleZ, cutoutR: 0.362, flareR: 0.44 },
    { center: ACCENT_DIMENSIONS.rearAxleZ, cutoutR: 0.362, flareR: 0.44 },
  ];
  let lift = 0;
  let flare = 0;
  for (const a of arches) {
    const dz = Math.abs(z - a.center);
    if (dz < a.cutoutR) {
      const h = Math.sqrt(Math.max(0, 1 - (dz / a.cutoutR) ** 2));
      lift = Math.max(lift, h * 0.472);
    }
    if (dz < a.flareR) {
      const u = dz / a.flareR;
      const bell = Math.cos(u * Math.PI * 0.5);
      flare = Math.max(flare, bell * bell * 0.022);
    }
  }
  return { lift, flare };
}

/**
 * Evaluates a point on the Class-A side flank of the 2020 Hyundai Accent SE at `(z, v)`
 * where `v in [0, 1]` runs from rocker sill (0) up to beltline shoulder (1).
 */
export function evaluateSideSurface(
  z: number,
  v: number,
  side: 1 | -1,
): [number, number, number] {
  const s = sampleBodySection(z);
  const { lift, flare } = sampleArchCutout(z);

  const sillY = s.yBot + lift;
  const topY = s.yBelt;
  const y = THREE.MathUtils.lerp(sillY, topY, v);

  const bulge = Math.sin(v * Math.PI * 0.88);
  let xAbs = THREE.MathUtils.lerp(s.hwBot, s.hwBelt, v) + (s.hwMid - (s.hwBot + s.hwBelt) * 0.5) * bulge;

  xAbs += flare * Math.sin(v * Math.PI);

  // Authentic 5th-gen Hyundai Accent rising character crease ("tornado line") at v ≈ 0.77
  const creaseDist = Math.abs(v - 0.77);
  const creaseWeight = Math.exp(-((creaseDist / 0.062) ** 2));
  const longitudinalMask =
    THREE.MathUtils.smoothstep(z, -2.02, -1.52) * (1 - THREE.MathUtils.smoothstep(z, 1.68, 2.04));
  xAbs += creaseWeight * 0.013 * longitudinalMask;

  // Lower door inward rocker sculpt crease
  const lowerSculpt =
    Math.exp(-(((v - 0.23) / 0.075) ** 2)) * longitudinalMask * (lift < 0.02 ? 1 : 0);
  xAbs -= lowerSculpt * 0.014;

  const zWrap =
    z >= 0
      ? z - s.noseSweep * Math.pow(Math.min(1, xAbs / 0.76), 2)
      : z + s.noseSweep * Math.pow(Math.min(1, xAbs / 0.76), 2);

  return [side * xAbs, y, zWrap];
}

function buildSmoothZGrid(): number[] {
  const pts: number[] = [];
  const addRange = (a: number, b: number, n: number) => {
    for (let i = 0; i < n; i++) {
      pts.push(THREE.MathUtils.lerp(a, b, i / n));
    }
  };
  addRange(REAR_TAIL_Z, -1.66, 12);
  addRange(-1.66, -0.82, 28);
  addRange(-0.82, 0.90, 18);
  addRange(0.90, 1.76, 28);
  addRange(1.76, FRONT_NOSE_Z, 16);
  pts.push(FRONT_NOSE_Z);
  return pts;
}

export function createSculptedSideFlankGeometry(
  side: 1 | -1,
  zStart?: number,
  zEnd?: number,
): THREE.BufferGeometry {
  const fullGrid = buildSmoothZGrid();
  let zGrid: number[];
  if (zStart !== undefined && zEnd !== undefined) {
    zGrid = [zStart, ...fullGrid.filter((z) => z > zStart + 0.002 && z < zEnd - 0.002), zEnd];
  } else {
    zGrid = fullGrid;
  }

  const segV = 16;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iz = 0; iz < zGrid.length; iz++) {
    const z = zGrid[iz];
    const u = iz / (zGrid.length - 1);
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      const [x, y, zw] = evaluateSideSurface(z, v, side);
      positions.push(x, y, zw);
      uvs.push(u, v);
    }
  }

  const stride = segV + 1;
  for (let iz = 0; iz < zGrid.length - 1; iz++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iz * stride + iv;
      const b = (iz + 1) * stride + iv;
      const c = (iz + 1) * stride + (iv + 1);
      const d = iz * stride + (iv + 1);
      if (side > 0) {
        indices.push(a, d, b);
        indices.push(b, d, c);
      } else {
        indices.push(a, b, d);
        indices.push(b, c, d);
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

export function createUpperFenderShoulderGeometry(
  side: 1 | -1,
  zStart: number,
  zEnd: number,
  insetFraction: number,
): THREE.BufferGeometry {
  const segZ = 24;
  const segW = 6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iz = 0; iz <= segZ; iz++) {
    const tz = iz / segZ;
    const z = THREE.MathUtils.lerp(zStart, zEnd, tz);
    const s = sampleBodySection(z);
    const [outerX, outerY, outerZ] = evaluateSideSurface(z, 1.0, side);
    const innerXAbs = Math.abs(outerX) * (1 - insetFraction);
    const innerY = THREE.MathUtils.lerp(outerY, s.yCrown, 0.55);
    const innerZ =
      z >= 0
        ? z - s.noseSweep * Math.pow(innerXAbs / 0.76, 2)
        : z + s.noseSweep * Math.pow(innerXAbs / 0.76, 2);

    for (let iw = 0; iw <= segW; iw++) {
      const tw = iw / segW;
      const x = THREE.MathUtils.lerp(outerX, side * innerXAbs, tw);
      const roll = Math.sin(tw * Math.PI * 0.5);
      const y = THREE.MathUtils.lerp(outerY, innerY, roll) + Math.sin(tw * Math.PI) * 0.007;
      const zw = THREE.MathUtils.lerp(outerZ, innerZ, tw);
      positions.push(x, y, zw);
      uvs.push(tz, tw);
    }
  }

  const stride = segW + 1;
  for (let iz = 0; iz < segZ; iz++) {
    for (let iw = 0; iw < segW; iw++) {
      const a = iz * stride + iw;
      const b = (iz + 1) * stride + iw;
      const c = (iz + 1) * stride + (iw + 1);
      const d = iz * stride + (iw + 1);
      if (side > 0) {
        indices.push(a, d, b);
        indices.push(b, d, c);
      } else {
        indices.push(a, b, d);
        indices.push(b, c, d);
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

/**
 * Watertight Class-A wrap-around Front Bumper Fascia.
 * At `|nx| = 1`, every single row matches `evaluateSideSurface(FRONT_NOSE_Z, ty, ±1)` EXACTLY
 * (0.000mm gap — completely eliminating vertical bumper corner slits!).
 */
export function createFrontBumperSurfaceGeometry(): THREE.BufferGeometry {
  const segX = 48;
  const segY = 24;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Exact 2022 GCC cascading grille opening half-width in world Y so the painted front bumper
  // forms a genuine recessed dark grille cavity with ZERO paint poke-through behind the diamond mesh!
  const grilleCavityHalfWidth = (worldY: number): number => {
    const gy = worldY - 0.502;
    if (gy > 0.125 || gy < -0.15) return 0;
    if (gy >= 0.082) {
      const t = (gy - 0.082) / (0.125 - 0.082);
      return THREE.MathUtils.lerp(0.51, 0.472, THREE.MathUtils.clamp(t, 0, 1));
    }
    if (gy >= -0.104) {
      const t = (gy - -0.104) / (0.082 - -0.104);
      return THREE.MathUtils.lerp(0.365, 0.51, THREE.MathUtils.clamp(t, 0, 1));
    }
    const t = (gy - -0.15) / (-0.104 - -0.15);
    return THREE.MathUtils.lerp(0.262, 0.365, THREE.MathUtils.clamp(t, 0, 1));
  };

  for (let iy = 0; iy <= segY; iy++) {
    const ty = iy / segY;
    // Exact boundary match with left & right side flanks at FRONT_NOSE_Z!
    const [edgeX, edgeY, edgeZ] = evaluateSideSurface(FRONT_NOSE_Z, ty, 1);

    // Sculpted 2022 GCC Accent front nose profile: athletic lower lip, crisp recessed grille opening
    const noseProtrusion = Math.sin(ty * Math.PI * 0.88) * 0.036 - Math.pow(ty, 2) * 0.048;
    const centerZ = FRONT_NOSE_Z + noseProtrusion;
    const centerY = edgeY + 0.028 * ty;

    for (let ix = 0; ix <= segX; ix++) {
      const tx = ix / segX;
      const nx = (tx - 0.5) * 2; // -1..+1
      const absNx = Math.abs(nx);
      const x = nx * edgeX;
      // Smooth continuous blend matching edgeZ and edgeY identically at |nx| = 1
      const blend = Math.pow(absNx, 2.15);
      let z = THREE.MathUtils.lerp(centerZ, edgeZ, blend);
      const y = THREE.MathUtils.lerp(centerY, edgeY, blend);

      // Smooth 58mm inward recess inside the 2022 GCC wide cascading grille polygon
      const hw = grilleCavityHalfWidth(y);
      if (hw > 0.01) {
        const dxIn = hw - Math.abs(x);
        const gy = y - 0.502;
        const dyTop = 0.125 - gy;
        const dyBot = gy - -0.15;
        const edgeDist = Math.min(dxIn, dyTop, dyBot);
        if (edgeDist > 0) {
          const recessFactor = THREE.MathUtils.smoothstep(edgeDist, 0, 0.024);
          z -= recessFactor * 0.058;
        }
      }

      positions.push(x, y, z);
      uvs.push(tx, ty);
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * (segX + 1) + ix;
      const b = (iy + 1) * (segX + 1) + ix;
      const c = (iy + 1) * (segX + 1) + (ix + 1);
      const d = iy * (segX + 1) + (ix + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Watertight Class-A wrap-around Rear Bumper Fascia.
 * At `|nx| = 1`, every row matches `evaluateSideSurface(REAR_TAIL_Z, ty, ±1)` EXACTLY
 * (0.000mm gap — completely eliminating vertical rear corner slits!).
 */
export function createRearBumperSurfaceGeometry(): THREE.BufferGeometry {
  const segX = 32;
  const segY = 16;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segY; iy++) {
    const ty = iy / segY;
    const [edgeX, edgeY, edgeZ] = evaluateSideSurface(REAR_TAIL_Z, ty, 1);

    // Authentic 2020 Accent rear bumper: slight lower bumper shelf at ty ≈ 0.42, sleek upper taper meeting trunk lid
    const shelf = Math.exp(-(((ty - 0.42) / 0.24) ** 2)) * 0.036;
    const lowerTuck = ty < 0.2 ? (0.2 - ty) * 0.12 : 0;
    const upperLean = Math.pow(ty, 1.8) * 0.068;
    const centerZ = REAR_TAIL_Z - shelf + lowerTuck + upperLean;
    const centerY = edgeY + 0.018 * ty;

    for (let ix = 0; ix <= segX; ix++) {
      const tx = ix / segX;
      const nx = (tx - 0.5) * 2;
      const absNx = Math.abs(nx);
      const x = nx * edgeX;
      const blend = Math.pow(absNx, 2.15);
      const z = THREE.MathUtils.lerp(centerZ, edgeZ, blend);
      const y = THREE.MathUtils.lerp(centerY, edgeY, blend);
      positions.push(x, y, z);
      uvs.push(tx, ty);
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * (segX + 1) + ix;
      const b = (iy + 1) * (segX + 1) + ix;
      const c = (iy + 1) * (segX + 1) + (ix + 1);
      const d = iy * (segX + 1) + (ix + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Flush curved matte-black lower rear diffuser valance conforming directly to the rear bumper surface.
 */
export function createCurvedRearDiffuserGeometry(): THREE.BufferGeometry {
  const segX = 28;
  const segY = 5;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segY; iy++) {
    const ty = iy / segY;
    const bumperTy = THREE.MathUtils.lerp(0.0, 0.16, ty);
    const [edgeX, edgeY, edgeZ] = evaluateSideSurface(REAR_TAIL_Z, bumperTy, 1);
    const shelf = Math.exp(-(((bumperTy - 0.42) / 0.24) ** 2)) * 0.036;
    const lowerTuck = bumperTy < 0.2 ? (0.2 - bumperTy) * 0.12 : 0;
    const centerZ = REAR_TAIL_Z - shelf + lowerTuck + Math.pow(bumperTy, 1.8) * 0.068 - 0.005;

    for (let ix = 0; ix <= segX; ix++) {
      const tx = ix / segX;
      const nx = (tx - 0.5) * 2;
      const absNx = Math.abs(nx);
      const x = nx * (edgeX * 0.86);
      const blend = Math.pow(absNx * 0.86, 2.15);
      const z = THREE.MathUtils.lerp(centerZ, edgeZ - 0.005, blend);
      positions.push(x, edgeY, z);
      uvs.push(tx, ty);
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * (segX + 1) + ix;
      const b = (iy + 1) * (segX + 1) + ix;
      const c = (iy + 1) * (segX + 1) + (ix + 1);
      const d = iy * (segX + 1) + (ix + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Flush curved matte-black front lower chin valance hugging the front nose contour cleanly.
 */
export function createCurvedFrontChinGeometry(): THREE.BufferGeometry {
  const segX = 28;
  const segY = 4;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segY; iy++) {
    const ty = iy / segY;
    const bumperTy = THREE.MathUtils.lerp(0.0, 0.10, ty);
    const [edgeX, edgeY, edgeZ] = evaluateSideSurface(FRONT_NOSE_Z, bumperTy, 1);
    const noseProtrusion = Math.sin(bumperTy * Math.PI * 0.88) * 0.036 - Math.pow(bumperTy, 2) * 0.048;
    const centerZ = FRONT_NOSE_Z + noseProtrusion + 0.004;

    for (let ix = 0; ix <= segX; ix++) {
      const tx = ix / segX;
      const nx = (tx - 0.5) * 2;
      const absNx = Math.abs(nx);
      const x = nx * (edgeX * 0.92);
      const blend = Math.pow(absNx * 0.92, 2.15);
      const z = THREE.MathUtils.lerp(centerZ, edgeZ + 0.004, blend);
      positions.push(x, edgeY - 0.014 * (1 - ty), z);
      uvs.push(tx, ty);
    }
  }

  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * (segX + 1) + ix;
      const b = (iy + 1) * (segX + 1) + ix;
      const c = (iy + 1) * (segX + 1) + (ix + 1);
      const d = iy * (segX + 1) + (ix + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Shared exact Greenhouse spline anchor points (2020 Hyundai Accent sleek fastback sedan arc).
 * Uses 5 control points for a fluid, kink-free aerodynamic roofline arch.
 */
export const GREENHOUSE = {
  cowlZ: 0.88,
  cowlY: 0.938,
  cowlX: 0.785,

  bBaseZ: -0.10,
  bBaseY: 0.966,
  bBaseX: 0.816,

  cBaseZ: -1.52,
  cBaseY: 1.012,
  cBaseX: 0.782,

  aTopZ: 0.24,
  aTopY: 1.388,
  aTopX: 0.585,

  bTopZ: -0.22,
  bTopY: 1.438,
  bTopX: 0.582,

  cTopZ: -0.92,
  cTopY: 1.372,
  cTopX: 0.588,
} as const;

const _roofRailCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(GREENHOUSE.cTopX, GREENHOUSE.cTopY, GREENHOUSE.cTopZ),
  new THREE.Vector3(0.584, 1.418, -0.58),
  new THREE.Vector3(GREENHOUSE.bTopX, GREENHOUSE.bTopY, GREENHOUSE.bTopZ),
  new THREE.Vector3(0.584, 1.425, 0.04),
  new THREE.Vector3(GREENHOUSE.aTopX, GREENHOUSE.aTopY, GREENHOUSE.aTopZ),
]);

const _beltRailCurve = new THREE.CatmullRomCurve3([
  new THREE.Vector3(GREENHOUSE.cBaseX, GREENHOUSE.cBaseY, GREENHOUSE.cBaseZ),
  new THREE.Vector3(0.812, 0.985, -0.78),
  new THREE.Vector3(GREENHOUSE.bBaseX, GREENHOUSE.bBaseY, GREENHOUSE.bBaseZ),
  new THREE.Vector3(0.808, 0.952, 0.36),
  new THREE.Vector3(GREENHOUSE.cowlX, GREENHOUSE.cowlY, GREENHOUSE.cowlZ),
]);

export function createRoofPanelGeometry(): THREE.BufferGeometry {
  const segZ = 28;
  const segX = 18;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iz = 0; iz <= segZ; iz++) {
    const tz = iz / segZ;
    const pt = _roofRailCurve.getPoint(tz);
    const halfW = pt.x;

    for (let ix = 0; ix <= segX; ix++) {
      const tx = ix / segX;
      const nx = (tx - 0.5) * 2;
      const x = nx * halfW;
      const camber = (1 - nx * nx) * 0.036;
      positions.push(x, pt.y + camber, pt.z);
      uvs.push(tx, tz);
    }
  }

  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * (segX + 1) + ix;
      const b = (iz + 1) * (segX + 1) + ix;
      const c = (iz + 1) * (segX + 1) + (ix + 1);
      const d = iz * (segX + 1) + (ix + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function evaluateGreenhouseSide(
  u: number,
  v: number,
  side: 1 | -1,
  inset = 0,
): [number, number, number] {
  const bot = _beltRailCurve.getPoint(u);
  const top = _roofRailCurve.getPoint(u);
  const tumbleBulge = Math.sin(v * Math.PI) * 0.024;
  const xAbs = THREE.MathUtils.lerp(bot.x, top.x, v) + tumbleBulge - inset;
  const y = THREE.MathUtils.lerp(bot.y, top.y, v) + Math.sin(v * Math.PI) * 0.01;
  const z = THREE.MathUtils.lerp(bot.z, top.z, v);
  return [side * xAbs, y, z];
}

export function createGreenhousePatchGeometry(opts: {
  side: 1 | -1;
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  inset?: number;
  segU?: number;
  segV?: number;
  originOffset?: [number, number, number];
}): THREE.BufferGeometry {
  const segU = opts.segU ?? 12;
  const segV = opts.segV ?? 8;
  const inset = opts.inset ?? 0;
  const [ox, oy, oz] = opts.originOffset ?? [0, 0, 0];

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iu = 0; iu <= segU; iu++) {
    const tu = iu / segU;
    const u = THREE.MathUtils.lerp(opts.u0, opts.u1, tu);
    for (let iv = 0; iv <= segV; iv++) {
      const tv = iv / segV;
      const v = THREE.MathUtils.lerp(opts.v0, opts.v1, tv);
      const [x, y, z] = evaluateGreenhouseSide(u, v, opts.side, inset);
      positions.push(x - ox, y - oy, z - oz);
      uvs.push(tu, tv);
    }
  }

  const stride = segV + 1;
  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iu * stride + iv;
      const b = (iu + 1) * stride + iv;
      const c = (iu + 1) * stride + (iv + 1);
      const d = iu * stride + (iv + 1);
      if (opts.side > 0) {
        indices.push(a, d, b);
        indices.push(b, d, c);
      } else {
        indices.push(a, b, d);
        indices.push(b, c, d);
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

export function createCurvedGlassGeometry(opts: {
  zBottom: number;
  yBottom: number;
  halfWBottom: number;
  zTop: number;
  yTop: number;
  halfWTop: number;
  bulgeZ: number;
  flipNormals?: boolean;
}): THREE.BufferGeometry {
  const segU = 24;
  const segV = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    const zBase = THREE.MathUtils.lerp(opts.zBottom, opts.zTop, v);
    const yBase = THREE.MathUtils.lerp(opts.yBottom, opts.yTop, v) + Math.sin(v * Math.PI) * 0.014;
    const halfW = THREE.MathUtils.lerp(opts.halfWBottom, opts.halfWTop, v);

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const nx = (u - 0.5) * 2;
      const x = nx * halfW;
      const wrap = (1 - nx * nx) * opts.bulgeZ;
      const camber = (1 - nx * nx) * (0.024 + v * 0.012);
      positions.push(x, yBase + camber, zBase + wrap);
      uvs.push(u, v);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = (iv + 1) * (segU + 1) + iu;
      const c = (iv + 1) * (segU + 1) + (iu + 1);
      const d = iv * (segU + 1) + (iu + 1);
      if (opts.flipNormals) {
        indices.push(a, d, b);
        indices.push(b, d, c);
      } else {
        indices.push(a, b, d);
        indices.push(b, c, d);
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

/**
 * Class-A sculpted 2020 Hyundai Accent Hood Panel (hinged at cowl z = +0.86, y = 0.942)
 * with longer, flatter horizontal sedan stance meeting the top chrome bar of the cascading grille.
 */
export function createHoodPanelGeometry(): THREE.BufferGeometry {
  const segZ = 28;
  const segX = 28;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const hingeZ = 0.86;
  const hingeY = 0.942;
  const zEnd = FRONT_NOSE_Z - 0.02;

  for (let iz = 0; iz <= segZ; iz++) {
    const tz = iz / segZ;
    const worldZ = THREE.MathUtils.lerp(hingeZ, zEnd, tz);
    const s = sampleBodySection(worldZ);
    const [outerX, outerY] = evaluateSideSurface(worldZ, 1.0, 1);

    const halfW = outerX * 0.865;
    const edgeWorldY = THREE.MathUtils.lerp(outerY, s.yCrown, 0.55);

    for (let ix = 0; ix <= segX; ix++) {
      const tx = ix / segX;
      const nx = (tx - 0.5) * 2;
      const x = nx * halfW;

      const noseWrapZ =
        worldZ - s.noseSweep * Math.pow(Math.abs(x) / 0.76, 2) + (1 - nx * nx) * 0.025 * tz * tz;

      const crown = (1 - nx * nx) * (s.yCrown - edgeWorldY + 0.026 - tz * 0.008);
      const creasePos = 0.56 - tz * 0.14;
      const creaseDist = Math.abs(Math.abs(nx) - creasePos);
      const creaseLift = Math.exp(-((creaseDist / 0.072) ** 2)) * 0.011 * (1 - tz * 0.3);

      const frontRoll = tz > 0.86 ? -Math.pow((tz - 0.86) / 0.14, 2) * 0.028 : 0;

      positions.push(x, edgeWorldY + crown + creaseLift + frontRoll - hingeY, noseWrapZ - hingeZ);
      uvs.push(tx, tz);
    }
  }

  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * (segX + 1) + ix;
      const b = (iz + 1) * (segX + 1) + ix;
      const c = (iz + 1) * (segX + 1) + (ix + 1);
      const d = iz * (segX + 1) + (ix + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Class-A sculpted 2020 Hyundai Accent Trunk Lid (hinged at z = -1.50, y = 1.015).
 * Strictly flush with the rear quarter fenders and rear bumper upper edge — ZERO overhang!
 */
export function createTrunkLidGeometry(): THREE.BufferGeometry {
  const segZ = 24;
  const segX = 24;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const hingeZ = -1.50;
  const hingeY = 1.015;

  for (let iz = 0; iz <= segZ; iz++) {
    const tz = iz / segZ;
    let worldZ: number;
    let edgeY: number;
    let crownAdd: number;
    let halfW: number;

    if (tz <= 0.68) {
      // Horizontal sedan trunk deck with subtle upward ducktail kick at z = -2.075
      const u = tz / 0.68;
      worldZ = THREE.MathUtils.lerp(-1.50, -2.075, u);
      const s = sampleBodySection(worldZ);
      const [outerX, outerY] = evaluateSideSurface(worldZ, 1.0, 1);
      halfW = outerX * 0.858;
      edgeY = THREE.MathUtils.lerp(outerY, s.yCrown, 0.55) + Math.pow(u, 3) * 0.015;
      crownAdd = 0.026;
    } else {
      // Crisp vertical rear trunk fascia panel staying strictly flush with rear bumper (z = -2.075 -> -2.125)
      const u = (tz - 0.68) / 0.32;
      worldZ = THREE.MathUtils.lerp(-2.075, -2.125, Math.sin(u * Math.PI * 0.5));
      edgeY = THREE.MathUtils.lerp(0.99, 0.72, u);
      halfW = THREE.MathUtils.lerp(0.675, 0.635, u);
      crownAdd = 0.014 * (1 - u * 0.3);
    }

    for (let ix = 0; ix <= segX; ix++) {
      const tx = ix / segX;
      const nx = (tx - 0.5) * 2;
      const x = nx * halfW;
      const crown = (1 - nx * nx) * crownAdd;
      // Match rear bumper horizontal curvature cleanly (never overhangs!)
      const wrapZ = (1 - nx * nx) * -0.022 * tz;
      positions.push(x, edgeY + crown - hingeY, worldZ + wrapZ - hingeZ);
      uvs.push(tx, tz);
    }
  }

  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iz * (segX + 1) + ix;
      const b = (iz + 1) * (segX + 1) + ix;
      const c = (iz + 1) * (segX + 1) + (ix + 1);
      const d = iz * (segX + 1) + (ix + 1);
      indices.push(a, d, b);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createSculptedFrontDoorSkinGeometry(
  side: 1 | -1,
  pivotPos: [number, number, number],
): THREE.BufferGeometry {
  const segZ = 18;
  const segV = 16;
  const z0 = -0.095;
  const z1 = 0.775;
  const [px, py, pz] = pivotPos;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iz = 0; iz <= segZ; iz++) {
    const tz = iz / segZ;
    const z = THREE.MathUtils.lerp(z0, z1, tz);
    for (let iv = 0; iv <= segV; iv++) {
      const v = THREE.MathUtils.lerp(0.06, 1.0, iv / segV);
      const [x, y, zw] = evaluateSideSurface(z, v, side);
      positions.push(x + side * 0.002 - px, y - py, zw - pz);
      uvs.push(tz, iv / segV);
    }
  }

  const stride = segV + 1;
  for (let iz = 0; iz < segZ; iz++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iz * stride + iv;
      const b = (iz + 1) * stride + iv;
      const c = (iz + 1) * stride + (iv + 1);
      const d = iz * stride + (iv + 1);
      if (side > 0) {
        indices.push(a, d, b);
        indices.push(b, d, c);
      } else {
        indices.push(a, b, d);
        indices.push(b, c, d);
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

export function createCascadingGrilleFrameGeometry(): THREE.ExtrudeGeometry {
  // 2022 Hyundai Accent (Saudi Arabia / GCC HC Facelift) wide diamond-mesh cascading grille surround:
  // Upper corners flare wide (±0.545m) to merge seamlessly into the swept angular projector headlamps,
  // tapering sharply down to a crisp inverted-trapezoid lower chin (±0.285m).
  const outer = new THREE.Shape();
  outer.moveTo(-0.505, 0.145);
  outer.lineTo(0.505, 0.145);
  outer.quadraticCurveTo(0.558, 0.142, 0.545, 0.088);
  outer.lineTo(0.395, -0.118);
  outer.quadraticCurveTo(0.352, -0.168, 0.278, -0.172);
  outer.lineTo(-0.278, -0.172);
  outer.quadraticCurveTo(-0.352, -0.168, -0.395, -0.118);
  outer.lineTo(-0.545, 0.088);
  outer.quadraticCurveTo(-0.558, 0.142, -0.505, 0.145);

  const hole = new THREE.Path();
  hole.moveTo(-0.478, 0.12);
  hole.lineTo(0.478, 0.12);
  hole.lineTo(0.515, 0.082);
  hole.lineTo(0.372, -0.102);
  hole.lineTo(0.268, -0.146);
  hole.lineTo(-0.268, -0.146);
  hole.lineTo(-0.372, -0.102);
  hole.lineTo(-0.515, 0.082);
  hole.closePath();
  outer.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(outer, {
    depth: 0.036,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.006,
    bevelSegments: 4,
    curveSegments: 24,
  });
  geo.center();

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setZ(i, z - x * x * 0.44);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates the solid curved dark honeycomb backing plate inside the 2022 GCC wide diamond grille.
 */
export function createAccent2022GrilleBackingGeometry(): THREE.BufferGeometry {
  const segX = 24;
  const segY = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const yMin = -0.148;
  const yMax = 0.123;

  const halfWidthAtY = (y: number): number => {
    if (y >= 0.084) {
      const t = (y - 0.084) / (yMax - 0.084);
      return THREE.MathUtils.lerp(0.516, 0.48, THREE.MathUtils.clamp(t, 0, 1));
    }
    if (y >= -0.104) {
      const t = (y - -0.104) / (0.084 - -0.104);
      return THREE.MathUtils.lerp(0.372, 0.516, THREE.MathUtils.clamp(t, 0, 1));
    }
    const t = (y - yMin) / (-0.104 - yMin);
    return THREE.MathUtils.lerp(0.268, 0.372, THREE.MathUtils.clamp(t, 0, 1));
  };

  for (let iy = 0; iy <= segY; iy++) {
    const ty = iy / segY;
    const y = THREE.MathUtils.lerp(yMin, yMax, ty);
    const hw = halfWidthAtY(y);
    for (let ix = 0; ix <= segX; ix++) {
      const tx = ix / segX;
      const x = THREE.MathUtils.lerp(-hw, hw, tx);
      const z = -0.015 - x * x * 0.44;
      positions.push(x, y, z);
      uvs.push(tx, ty);
    }
  }

  const stride = segX + 1;
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * stride + ix;
      const b = iy * stride + ix + 1;
      const c = (iy + 1) * stride + ix + 1;
      const d = (iy + 1) * stride + ix;
      indices.push(a, b, c, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * True 3D parametric intersecting diagonal dark-chrome diamond mesh lattice
 * matching the 2022 Hyundai Accent Saudi Arabia / GCC HC Facelift grille.
 */
export function createAccent2022DiamondMeshGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  let vertCount = 0;

  // Returns max half-width of the 2022 GCC grille opening at a given local y in [-0.146, +0.120]
  const grilleHalfWidthAtY = (y: number): number => {
    if (y > 0.122 || y < -0.148) return 0;
    if (y >= 0.082) {
      const t = (y - 0.082) / 0.04;
      return THREE.MathUtils.lerp(0.512, 0.476, t);
    }
    if (y >= -0.102) {
      const t = (y - -0.102) / 0.184;
      return THREE.MathUtils.lerp(0.368, 0.512, t);
    }
    const t = (y - -0.146) / 0.044;
    return THREE.MathUtils.lerp(0.264, 0.368, t);
  };

  // Add a single faceted 3D curved rib strip between two 2D grille points
  const addCurvedRib = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    halfThick: number,
    depth: number,
  ) => {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < 0.008) return;
    const nx = (-dy / len) * halfThick;
    const ny = (dx / len) * halfThick;
    const segs = Math.max(2, Math.ceil(len / 0.045));

    const startIdx = vertCount;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const cx = THREE.MathUtils.lerp(x0, x1, t);
      const cy = THREE.MathUtils.lerp(y0, y1, t);
      const zFront = 0.011 - cx * cx * 0.44;
      const zBack = zFront - depth;
      // 4 verts per ring: front-left, front-right, back-right, back-left
      positions.push(
        cx - nx, cy - ny, zFront,
        cx + nx, cy + ny, zFront,
        cx + nx, cy + ny, zBack,
        cx - nx, cy - ny, zBack,
      );
      vertCount += 4;
    }

    for (let s = 0; s < segs; s++) {
      const a = startIdx + s * 4;
      const b = startIdx + (s + 1) * 4;
      // Front face (bright specular face)
      indices.push(a, a + 1, b + 1, a, b + 1, b);
      // Right bevel wall
      indices.push(a + 1, a + 2, b + 2, a + 1, b + 2, b + 1);
      // Left bevel wall
      indices.push(a + 3, a, b, a + 3, b, b + 3);
    }
  };

  // Clip diagonal line y = slope * x + offset against the 2022 grille boundary
  const slope = 0.62;
  const spacing = 0.044;
  for (const dir of [-1, 1] as const) {
    const m = dir * slope;
    for (let k = -13; k <= 13; k++) {
      const c = k * spacing;
      // Sample along x and collect continuous inside segments
      let inSeg = false;
      let segX0 = 0;
      let segY0 = 0;
      let lastX = 0;
      let lastY = 0;
      const steps = 64;
      for (let i = 0; i <= steps; i++) {
        const x = THREE.MathUtils.lerp(-0.52, 0.52, i / steps);
        const y = m * x + c;
        const hw = grilleHalfWidthAtY(y);
        const inside = hw > 0.01 && Math.abs(x) <= hw;
        if (inside && !inSeg) {
          inSeg = true;
          segX0 = x;
          segY0 = y;
          lastX = x;
          lastY = y;
        } else if (inside && inSeg) {
          lastX = x;
          lastY = y;
        } else if (!inside && inSeg) {
          addCurvedRib(segX0, segY0, lastX, lastY, 0.0038, 0.016);
          inSeg = false;
        }
      }
      if (inSeg) {
        addCurvedRib(segX0, segY0, lastX, lastY, 0.0038, 0.016);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sharp vertical black triangular fog-lamp housing pocket matching the
 * 2022 Hyundai Accent Saudi Arabia / GCC HC Facelift front bumper cheeks.
 */
export function createAccent2022FogPocketGeometry(side: 1 | -1): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  // Tall pointed vertical arrowhead triangle sitting cleanly at outer front bumper cheeks
  s.moveTo(-0.072 * side, -0.075);
  s.lineTo(0.064 * side, -0.095);
  s.quadraticCurveTo(0.088 * side, -0.02, 0.018 * side, 0.118);
  s.quadraticCurveTo(-0.025 * side, 0.045, -0.072 * side, -0.075);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.center();
  return geo;
}

export function createSculptedMirrorCapGeometry(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(0.076, 22, 16);
  geo.scale(1.38, 0.66, 0.78);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (z < -0.024) {
      pos.setZ(i, -0.024);
    }
    if (y < -0.032) {
      pos.setY(i, -0.032);
    }
    pos.setZ(i, pos.getZ(i) - Math.abs(x) * 0.14);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * 2022 Hyundai Accent (Saudi Arabia / GCC HC Facelift) swept angular projector headlamp housing:
 * Inner sharp nose locks directly onto the wide dark-chrome diamond grille shoulder and sweeps
 * aggressively back and up into the front fender crown.
 */
export function createSweptHeadlampGeometry(
  side: 1 | -1,
  depth: number,
  bend = 0.66,
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.198 * side, -0.044);
  s.lineTo(-0.015 * side, -0.056);
  s.quadraticCurveTo(0.125 * side, -0.022, 0.195 * side, 0.046);
  s.quadraticCurveTo(0.208 * side, 0.072, 0.168 * side, 0.078);
  s.quadraticCurveTo(0.02 * side, 0.052, -0.158 * side, 0.014);
  s.quadraticCurveTo(-0.202 * side, -0.012, -0.198 * side, -0.044);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.004,
    bevelSegments: 3,
    curveSegments: 24,
  });
  geo.center();

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setZ(i, z - x * x * bend);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Crisp 3D L-shaped LED DRL light-guide tube hugging the lower & outer edge of the 2022 GCC headlamp.
 */
export function createAccent2022DrlTubeGeometry(side: 1 | -1): THREE.TubeGeometry {
  const pts = [
    new THREE.Vector3(-0.168 * side, -0.036, 0.02 - 0.168 * 0.168 * 0.66),
    new THREE.Vector3(-0.028 * side, -0.046, 0.023 - 0.028 * 0.028 * 0.66),
    new THREE.Vector3(0.092 * side, -0.024, 0.022 - 0.092 * 0.092 * 0.66),
    new THREE.Vector3(0.172 * side, 0.04, 0.018 - 0.172 * 0.172 * 0.66),
    new THREE.Vector3(0.16 * side, 0.06, 0.016 - 0.16 * 0.16 * 0.66),
  ];
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 22, 0.0055, 8, false);
}

/**
 * Authentic wide wrap-around 2-piece 2022 Hyundai Accent (Saudi Arabia / GCC Facelift) LED taillamp
 * with razor-sharp inner trunk taper and wide sculpted quarter wrap.
 */
export function createSweptTaillampGeometry(
  side: 1 | -1,
  depth: number,
): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.258 * side, -0.02);
  s.lineTo(-0.038 * side, -0.06);
  s.quadraticCurveTo(0.168 * side, -0.058, 0.232 * side, -0.016);
  s.quadraticCurveTo(0.256 * side, 0.03, 0.206 * side, 0.068);
  s.quadraticCurveTo(0.015 * side, 0.072, -0.198 * side, 0.042);
  s.quadraticCurveTo(-0.256 * side, 0.02, -0.258 * side, -0.02);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.004,
    bevelSegments: 3,
    curveSegments: 24,
  });
  geo.center();

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setZ(i, z - x * x * 0.34);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Continuous sculpted bright-chrome U-wing trim strip outlining the 2022 GCC Accent rear bumper
 * diffuser and framing both horizontal red lower reflectors (exact signature rear-end facelift detail!).
 */
export function createAccent2022RearChromeTrimGeometry(): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  // Sweeps left-to-right across the curved rear bumper:
  // outer-left reflector surround -> step down across center diffuser top -> outer-right reflector surround
  const profile: Array<[number, number]> = [
    [-0.635, 0.315],
    [-0.605, 0.358],
    [-0.365, 0.358],
    [-0.305, 0.318],
    [0.0, 0.318],
    [0.305, 0.318],
    [0.365, 0.358],
    [0.605, 0.358],
    [0.635, 0.315],
  ];
  for (const [x, y] of profile) {
    // Project onto exact curved rear bumper surface
    const bumperTy = THREE.MathUtils.clamp((y - 0.25) / 0.63, 0, 1);
    const [edgeX, , edgeZ] = evaluateSideSurface(REAR_TAIL_Z, bumperTy, 1);
    const shelf = Math.exp(-(((bumperTy - 0.42) / 0.24) ** 2)) * 0.036;
    const lowerTuck = bumperTy < 0.2 ? (0.2 - bumperTy) * 0.12 : 0;
    const centerZ = REAR_TAIL_Z - shelf + lowerTuck + Math.pow(bumperTy, 1.8) * 0.068 - 0.011;
    const nx = Math.min(1, Math.abs(x) / Math.max(0.01, edgeX));
    const z = THREE.MathUtils.lerp(centerZ, edgeZ - 0.011, Math.pow(nx, 2.15));
    pts.push(new THREE.Vector3(x, y, z));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.18), 56, 0.0085, 8, false);
}

/**
 * Matching lower chrome return accent strip beneath each horizontal red rear bumper reflector.
 */
export function createAccent2022ReflectorLowerChromeGeometry(side: 1 | -1): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const xs = [0.355, 0.48, 0.615];
  for (const ax of xs) {
    const x = side * ax;
    const y = 0.285;
    const bumperTy = THREE.MathUtils.clamp((y - 0.25) / 0.63, 0, 1);
    const [edgeX, , edgeZ] = evaluateSideSurface(REAR_TAIL_Z, bumperTy, 1);
    const shelf = Math.exp(-(((bumperTy - 0.42) / 0.24) ** 2)) * 0.036;
    const lowerTuck = bumperTy < 0.2 ? (0.2 - bumperTy) * 0.12 : 0;
    const centerZ = REAR_TAIL_Z - shelf + lowerTuck + Math.pow(bumperTy, 1.8) * 0.068 - 0.012;
    const nx = Math.min(1, Math.abs(x) / Math.max(0.01, edgeX));
    const z = THREE.MathUtils.lerp(centerZ, edgeZ - 0.012, Math.pow(nx, 2.15));
    pts.push(new THREE.Vector3(x, y, z));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.007, 8, false);
}

export function createRadialTireGeometry(rimRadiusOverride?: number): THREE.LatheGeometry {
  const R = ACCENT_DIMENSIONS.tireOuterRadius;
  const rInner = rimRadiusOverride ?? ACCENT_DIMENSIONS.rimRadius;
  const halfW = ACCENT_DIMENSIONS.tireWidth * 0.5;

  const profile: THREE.Vector2[] = [
    new THREE.Vector2(rInner, -halfW * 0.84),
    new THREE.Vector2(rInner + 0.012, -halfW * 0.94),
    new THREE.Vector2(rInner + 0.036, -halfW * 1.02),
    new THREE.Vector2(rInner + 0.064, -halfW * 1.03),
    new THREE.Vector2(R - 0.02, -halfW * 0.97),
    new THREE.Vector2(R - 0.005, -halfW * 0.8),
    new THREE.Vector2(R, -halfW * 0.46),
    new THREE.Vector2(R, halfW * 0.46),
    new THREE.Vector2(R - 0.005, halfW * 0.8),
    new THREE.Vector2(R - 0.02, halfW * 0.97),
    new THREE.Vector2(rInner + 0.064, halfW * 1.03),
    new THREE.Vector2(rInner + 0.036, halfW * 1.02),
    new THREE.Vector2(rInner + 0.012, halfW * 0.94),
    new THREE.Vector2(rInner, halfW * 0.84),
  ];

  const geo = new THREE.LatheGeometry(profile, 56);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function createWheelCoverDishGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.001, 0.006),
    new THREE.Vector2(0.044, 0.009),
    new THREE.Vector2(0.058, -0.008),
    new THREE.Vector2(0.08, -0.003),
    new THREE.Vector2(0.09, 0.005),
    new THREE.Vector2(0.09, -0.012),
  ];
  const geo = new THREE.LatheGeometry(pts, 36);
  geo.rotateZ(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 2022 Hyundai Accent GCC 16-inch Dual-Tone Diamond-Cut Sweeping Turbine Alloy Spoke.
 * Sculpted directional boomerang blade radiating from center hub out to the 16" outer rim lip.
 */
export function createSculptedWheelSpokeGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.016, 0.048);
  shape.lineTo(0.014, 0.048);
  shape.quadraticCurveTo(0.036, 0.128, 0.024, 0.205);
  shape.lineTo(-0.004, 0.208);
  shape.quadraticCurveTo(0.008, 0.128, -0.016, 0.048);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Recessed gunmetal-graphite secondary split spoke paired behind each diamond-cut turbine blade
 * on the 2022 Hyundai Accent GCC 16-inch dual-tone alloy wheels.
 */
export function createAccent2022SecondarySpokeGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.024, 0.052);
  shape.lineTo(-0.006, 0.052);
  shape.quadraticCurveTo(-0.026, 0.132, -0.042, 0.204);
  shape.lineTo(-0.06, 0.198);
  shape.quadraticCurveTo(-0.042, 0.128, -0.024, 0.052);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.011,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.002,
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.rotateY(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

export function createHyundaiEmblem(
  scale: number,
  chromeMat: THREE.Material,
  backingMat: THREE.Material,
): THREE.Group {
  const group = new THREE.Group();

  const backGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.012, 28);
  backGeo.rotateX(Math.PI / 2);
  backGeo.scale(1.0, 0.54, 1.0);
  const backMesh = new THREE.Mesh(backGeo, backingMat);
  group.add(backMesh);

  const ringGeo = new THREE.TorusGeometry(0.064, 0.0075, 12, 32);
  ringGeo.scale(1.0, 0.54, 0.8);
  const ringMesh = new THREE.Mesh(ringGeo, chromeMat);
  ringMesh.position.z = 0.005;
  group.add(ringMesh);

  const barGeo = new THREE.BoxGeometry(0.011, 0.058, 0.01);
  const leftBar = new THREE.Mesh(barGeo, chromeMat);
  leftBar.position.set(-0.024, 0, 0.007);
  leftBar.rotation.z = -0.26;
  group.add(leftBar);

  const rightBar = new THREE.Mesh(barGeo, chromeMat);
  rightBar.position.set(0.024, 0, 0.007);
  rightBar.rotation.z = -0.26;
  group.add(rightBar);

  const crossGeo = new THREE.BoxGeometry(0.056, 0.01, 0.01);
  const crossBar = new THREE.Mesh(crossGeo, chromeMat);
  crossBar.position.set(0, 0.001, 0.007);
  crossBar.rotation.z = 0.24;
  group.add(crossBar);

  group.scale.setScalar(scale);
  return group;
}

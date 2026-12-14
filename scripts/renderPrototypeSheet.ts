import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import * as THREE from 'three';
import { buildAccent2020GccPrototype } from './accent2020GccPrototype';

/**
 * Pure-Node Software PBR Metallic Clearcoat Studio Rasterizer (with 2x SSAA & Studio Softbox HDR).
 * Renders the ACTUAL 3D triangles of our Three.js prototype mesh into a clean multi-angle PNG
 * verification sheet matching the exact reference blueprint views.
 */

interface RenderTri {
  ax: number; ay: number; az: number;
  bx: number; by: number; bz: number;
  cx: number; cy: number; cz: number;
  anx: number; any: number; anz: number;
  bnx: number; bny: number; bnz: number;
  cnx: number; cny: number; cnz: number;
  r: number; g: number; b: number;
  er: number; eg: number; eb: number;
  metalness: number;
  roughness: number;
  clearcoat: number;
  opacity: number;
}

function collectTriangles(root: THREE.Object3D): { opaque: RenderTri[]; transparent: RenderTri[] } {
  root.updateMatrixWorld(true);
  const opaque: RenderTri[] = [];
  const transparent: RenderTri[] = [];
  const normalMat = new THREE.Matrix3();
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const nA = new THREE.Vector3();
  const nB = new THREE.Vector3();
  const nC = new THREE.Vector3();

  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh || !obj.visible) return;
    const mesh = obj as THREE.Mesh;
    const geo = mesh.geometry;
    const pos = geo.getAttribute('position');
    if (!pos) return;
    let norm = geo.getAttribute('normal');
    if (!norm) {
      geo.computeVertexNormals();
      norm = geo.getAttribute('normal');
    }
    const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshPhysicalMaterial;
    const col = mat.color ?? new THREE.Color(0xcccccc);
    const em = mat.emissive ?? new THREE.Color(0x000000);
    const emI = mat.emissiveIntensity ?? 0;
    const metalness = mat.metalness ?? 0.2;
    const roughness = mat.roughness ?? 0.4;
    const clearcoat = mat.clearcoat ?? 0;
    const opacity = mat.transparent ? (mat.opacity ?? 0.5) : 1.0;

    normalMat.getNormalMatrix(mesh.matrixWorld);
    const idx = geo.getIndex();
    const triCount = idx ? idx.count / 3 : pos.count / 3;
    const target = opacity < 0.99 ? transparent : opaque;

    for (let t = 0; t < triCount; t++) {
      const i0 = idx ? idx.getX(t * 3) : t * 3;
      const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;

      vA.fromBufferAttribute(pos, i0).applyMatrix4(mesh.matrixWorld);
      vB.fromBufferAttribute(pos, i1).applyMatrix4(mesh.matrixWorld);
      vC.fromBufferAttribute(pos, i2).applyMatrix4(mesh.matrixWorld);

      nA.fromBufferAttribute(norm, i0).applyMatrix3(normalMat).normalize();
      nB.fromBufferAttribute(norm, i1).applyMatrix3(normalMat).normalize();
      nC.fromBufferAttribute(norm, i2).applyMatrix3(normalMat).normalize();

      target.push({
        ax: vA.x, ay: vA.y, az: vA.z,
        bx: vB.x, by: vB.y, bz: vB.z,
        cx: vC.x, cy: vC.y, cz: vC.z,
        anx: nA.x, any: nA.y, anz: nA.z,
        bnx: nB.x, bny: nB.y, bnz: nB.z,
        cnx: nC.x, cny: nC.y, cnz: nC.z,
        r: col.r, g: col.g, b: col.b,
        er: em.r * emI, eg: em.g * emI, eb: em.b * emI,
        metalness,
        roughness,
        clearcoat,
        opacity,
      });
    }
  });
  return { opaque, transparent };
}

// Studio photography light-tent reflection lookup (bright overhead softbox + crisp dark horizon strip!)
function sampleStudioEnv(rx: number, ry: number, rz: number, roughness: number): [number, number, number] {
  const blur = roughness * roughness;
  let v = 0.56;
  if (ry > 0.04) {
    // Broad daylight studio overhead softbox + crisp longitudinal light tubes
    const overhead = Math.pow(Math.max(0, ry), 1.35);
    const strip1 = Math.exp(-(((rx - 0.12) / (0.24 + blur * 0.55)) ** 2)) * Math.max(0, ry - 0.18);
    const strip2 = Math.exp(-(((rx + 0.52) / (0.30 + blur * 0.55)) ** 2)) * Math.max(0, ry - 0.08);
    v = 0.58 + overhead * 0.42 + strip1 * 0.85 + strip2 * 0.50;
  } else if (ry > -0.16) {
    // Classic automotive studio dark horizon reflection band -> makes tornado crease & flanks pop!
    const t = (ry + 0.16) / 0.20;
    v = THREE.MathUtils.lerp(0.18, 0.52, t);
  } else {
    // Soft neutral studio cyclorama floor bounce
    v = 0.24 + (1 + ry) * 0.18;
  }
  const coolTint = rz > 0 ? 1.02 : 0.99;
  return [v * 0.98, v * 0.995, v * coolTint];
}

function renderPanel(
  tris: { opaque: RenderTri[]; transparent: RenderTri[] },
  camera: THREE.Camera,
  width: number,
  height: number,
  camPos: THREE.Vector3,
  orthoShadow?: { kind: 'front' | 'rear' | 'side' },
): Uint8Array {
  const colorBuf = new Float32Array(width * height * 3);
  const depthBuf = new Float32Array(width * height);
  depthBuf.fill(Infinity);

  // Clean light-grey photography studio cyclorama background gradient
  for (let y = 0; y < height; y++) {
    const ty = y / height;
    const bg = 0.87 - ty * 0.07;
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 3;
      colorBuf[idx] = bg;
      colorBuf[idx + 1] = bg + 0.004;
      colorBuf[idx + 2] = bg + 0.008;
    }
  }

  camera.updateMatrixWorld(true);
  const projView = new THREE.Matrix4().multiplyMatrices(
    camera.projectionMatrix,
    camera.matrixWorldInverse,
  );
  const m = projView.elements;

  // Soft studio ground contact shadow projected onto Y = 0
  if (orthoShadow) {
    // Grounding soft shadow right at Y = 0 plane in orthographic studio elevations
    const floorNdcY = (m[13]) / (m[15] || 1);
    const floorPy = (0.5 - floorNdcY * 0.5) * height;
    const halfSpanX = orthoShadow.kind === 'side' ? width * 0.43 : width * 0.25;
    const cx = width * 0.5;
    for (let y = Math.max(0, Math.floor(floorPy - 6)); y < Math.min(height, Math.ceil(floorPy + 22)); y++) {
      const dy = (y - (floorPy + 4)) / 10;
      for (let x = 0; x < width; x++) {
        const dx = (x - cx) / halfSpanX;
        const d2 = dx * dx + dy * dy;
        if (d2 < 2.2) {
          const sh = Math.exp(-d2 * 2.2) * 0.34;
          const idx = (y * width + x) * 3;
          colorBuf[idx] *= 1 - sh;
          colorBuf[idx + 1] *= 1 - sh;
          colorBuf[idx + 2] *= 1 - sh;
        }
      }
    }
  } else {
    const invProjView = projView.clone().invert();
    const nearPt = new THREE.Vector3();
    const farPt = new THREE.Vector3();
    for (let y = Math.floor(height * 0.42); y < height; y++) {
      const ndcY = 1 - (2 * (y + 0.5)) / height;
      for (let x = 0; x < width; x++) {
        const ndcX = (2 * (x + 0.5)) / width - 1;
        nearPt.set(ndcX, ndcY, -1).applyMatrix4(invProjView);
        farPt.set(ndcX, ndcY, 1).applyMatrix4(invProjView);
        const dy = farPt.y - nearPt.y;
        if (Math.abs(dy) < 1e-5) continue;
        const t = -nearPt.y / dy;
        if (t <= 0) continue;
        const wx = nearPt.x + (farPt.x - nearPt.x) * t;
        const wz = nearPt.z + (farPt.z - nearPt.z) * t;
        const rx = wx / 1.00;
        const rz = wz / 2.32;
        const r2 = rx * rx + rz * rz;
        if (r2 < 1.35) {
          const sh = Math.exp(-r2 * 2.6) * 0.48;
          const idx = (y * width + x) * 3;
          colorBuf[idx] *= 1 - sh;
          colorBuf[idx + 1] *= 1 - sh;
          colorBuf[idx + 2] *= 1 - sh;
        }
      }
    }
  }

  // Key, Fill, Rim light directions
  const lKey = new THREE.Vector3(0.55, 0.78, 0.52).normalize();
  const lFill = new THREE.Vector3(-0.65, 0.52, -0.35).normalize();

  const rasterizeList = (list: RenderTri[], isTransparent: boolean) => {
    for (let ti = 0; ti < list.length; ti++) {
      const tr = list[ti];
      const aw = m[3] * tr.ax + m[7] * tr.ay + m[11] * tr.az + m[15];
      const bw = m[3] * tr.bx + m[7] * tr.by + m[11] * tr.bz + m[15];
      const cw = m[3] * tr.cx + m[7] * tr.cy + m[11] * tr.cz + m[15];
      if (aw <= 0.01 || bw <= 0.01 || cw <= 0.01) continue;

      const sax = ((m[0] * tr.ax + m[4] * tr.ay + m[8] * tr.az + m[12]) / aw * 0.5 + 0.5) * width;
      const say = (0.5 - (m[1] * tr.ax + m[5] * tr.ay + m[9] * tr.az + m[13]) / aw * 0.5) * height;
      const saz = (m[2] * tr.ax + m[6] * tr.ay + m[10] * tr.az + m[14]) / aw;

      const sbx = ((m[0] * tr.bx + m[4] * tr.by + m[8] * tr.bz + m[12]) / bw * 0.5 + 0.5) * width;
      const sby = (0.5 - (m[1] * tr.bx + m[5] * tr.by + m[9] * tr.bz + m[13]) / bw * 0.5) * height;
      const sbz = (m[2] * tr.bx + m[6] * tr.by + m[10] * tr.bz + m[14]) / bw;

      const scx = ((m[0] * tr.cx + m[4] * tr.cy + m[8] * tr.cz + m[12]) / cw * 0.5 + 0.5) * width;
      const scy = (0.5 - (m[1] * tr.cx + m[5] * tr.cy + m[9] * tr.cz + m[13]) / cw * 0.5) * height;
      const scz = (m[2] * tr.cx + m[6] * tr.cy + m[10] * tr.cz + m[14]) / cw;

      const area = (sbx - sax) * (scy - say) - (scx - sax) * (sby - say);
      if (Math.abs(area) < 1e-4) continue;
      const invArea = 1 / area;

      const minX = Math.max(0, Math.floor(Math.min(sax, sbx, scx)));
      const maxX = Math.min(width - 1, Math.ceil(Math.max(sax, sbx, scx)));
      const minY = Math.max(0, Math.floor(Math.min(say, sby, scy)));
      const maxY = Math.min(height - 1, Math.ceil(Math.max(say, sby, scy)));

      for (let py = minY; py <= maxY; py++) {
        const y = py + 0.5;
        for (let px = minX; px <= maxX; px++) {
          const x = px + 0.5;
          const w0 = ((sbx - x) * (scy - y) - (scx - x) * (sby - y)) * invArea;
          const w1 = ((scx - x) * (say - y) - (sax - x) * (scy - y)) * invArea;
          const w2 = 1 - w0 - w1;
          if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;

          const z = w0 * saz + w1 * sbz + w2 * scz;
          const pIdx = py * width + px;
          if (z >= depthBuf[pIdx]) continue;
          if (!isTransparent) depthBuf[pIdx] = z;

          // Interpolated world position & normal
          const wx = w0 * tr.ax + w1 * tr.bx + w2 * tr.cx;
          const wy = w0 * tr.ay + w1 * tr.by + w2 * tr.cy;
          const wz = w0 * tr.az + w1 * tr.bz + w2 * tr.cz;
          let nx = w0 * tr.anx + w1 * tr.bnx + w2 * tr.cnx;
          let ny = w0 * tr.any + w1 * tr.bny + w2 * tr.cny;
          let nz = w0 * tr.anz + w1 * tr.bnz + w2 * tr.cnz;
          const nLen = Math.hypot(nx, ny, nz) || 1;
          nx /= nLen; ny /= nLen; nz /= nLen;

          let vx = camPos.x - wx;
          let vy = camPos.y - wy;
          let vz = camPos.z - wz;
          const vLen = Math.hypot(vx, vy, vz) || 1;
          vx /= vLen; vy /= vLen; vz /= vLen;

          let ndotv = nx * vx + ny * vy + nz * vz;
          if (ndotv < 0) {
            nx = -nx; ny = -ny; nz = -nz;
            ndotv = -ndotv;
          }

          // Reflection vector R = 2*(N·V)*N - V
          const rx = 2 * ndotv * nx - vx;
          const ry = 2 * ndotv * ny - vy;
          const rz = 2 * ndotv * nz - vz;

          const [envR, envG, envB] = sampleStudioEnv(rx, ry, rz, tr.roughness);
          const [ccR, ccG, ccB] = tr.clearcoat > 0 ? sampleStudioEnv(rx, ry, rz, 0.06) : [0, 0, 0];

          const diffKey = Math.max(0, nx * lKey.x + ny * lKey.y + nz * lKey.z);
          const diffFill = Math.max(0, nx * lFill.x + ny * lFill.y + nz * lFill.z);
          const hemi = 0.42 + 0.58 * (ny * 0.5 + 0.5);
          // Ground ambient occlusion near Y = 0
          const groundAo = THREE.MathUtils.clamp(0.45 + wy * 1.15, 0.45, 1.0);

          const diffuseLight = (diffKey * 0.62 + diffFill * 0.24 + hemi * 0.44) * groundAo;

          // Blinn-Phong specular highlight
          let hx = lKey.x + vx;
          let hy = lKey.y + vy;
          let hz = lKey.z + vz;
          const hLen = Math.hypot(hx, hy, hz) || 1;
          hx /= hLen; hy /= hLen; hz /= hLen;
          const ndoth = Math.max(0, nx * hx + ny * hy + nz * hz);
          const smooth = 1 - tr.roughness;
          const shininess = Math.max(10, 220 * smooth * smooth);
          const specEnergy = smooth * smooth * 0.42 + tr.clearcoat * 0.52;
          const spec = Math.pow(ndoth, shininess) * specEnergy;

          // Schlick Fresnel (damped by roughness on matte plastics/rubber!)
          const fresnel = (0.04 + 0.96 * Math.pow(1 - ndotv, 5)) * (0.15 + 0.85 * smooth);
          const metal = tr.metalness;
          const envWeight = THREE.MathUtils.lerp(fresnel, 0.92, metal) * (0.12 + 0.88 * smooth * smooth);

          const baseDiff = 1 - metal * 0.72;
          let sr = tr.r * diffuseLight * baseDiff + envR * envWeight * THREE.MathUtils.lerp(1, tr.r * 1.15, metal) + ccR * tr.clearcoat * fresnel * 0.65 + spec + tr.er;
          let sg = tr.g * diffuseLight * baseDiff + envG * envWeight * THREE.MathUtils.lerp(1, tr.g * 1.15, metal) + ccG * tr.clearcoat * fresnel * 0.65 + spec + tr.eg;
          let sb = tr.b * diffuseLight * baseDiff + envB * envWeight * THREE.MathUtils.lerp(1, tr.b * 1.15, metal) + ccB * tr.clearcoat * fresnel * 0.65 + spec + tr.eb;

          // ACES-like filmic tone mapping + sRGB gamma
          const mapTone = (c: number) => {
            const x2 = Math.max(0, c);
            const t = (x2 * (2.51 * x2 + 0.03)) / (x2 * (2.43 * x2 + 0.59) + 0.14);
            return Math.pow(THREE.MathUtils.clamp(t, 0, 1), 1 / 2.2);
          };
          sr = mapTone(sr);
          sg = mapTone(sg);
          sb = mapTone(sb);

          const cIdx = pIdx * 3;
          if (isTransparent) {
            const a = tr.opacity;
            colorBuf[cIdx] = colorBuf[cIdx] * (1 - a) + sr * a;
            colorBuf[cIdx + 1] = colorBuf[cIdx + 1] * (1 - a) + sg * a;
            colorBuf[cIdx + 2] = colorBuf[cIdx + 2] * (1 - a) + sb * a;
          } else {
            colorBuf[cIdx] = sr;
            colorBuf[cIdx + 1] = sg;
            colorBuf[cIdx + 2] = sb;
          }
        }
      }
    }
  };

  rasterizeList(tris.opaque, false);
  rasterizeList(tris.transparent, true);

  const out = new Uint8Array(width * height * 3);
  for (let i = 0; i < out.length; i++) {
    out[i] = Math.round(THREE.MathUtils.clamp(colorBuf[i], 0, 1) * 255);
  }
  return out;
}

function encodePngRgb(rgb: Uint8Array, width: number, height: number): Buffer {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf: Buffer) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const t = Buffer.from(type, 'ascii');
    const body = Buffer.concat([t, data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body), 0);
    return Buffer.concat([len, body, crc]);
  };

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const raw = Buffer.alloc(height * (width * 3 + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 0;
    const row = rgb.subarray(y * width * 3, (y + 1) * width * 3);
    raw.set(row, y * (width * 3 + 1) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function downsample2x(hi: Uint8Array, w: number, h: number): Uint8Array {
  const hw = w / 2;
  const hh = h / 2;
  const out = new Uint8Array(hw * hh * 3);
  for (let y = 0; y < hh; y++) {
    for (let x = 0; x < hw; x++) {
      const i0 = ((y * 2) * w + x * 2) * 3;
      const i1 = ((y * 2) * w + x * 2 + 1) * 3;
      const i2 = ((y * 2 + 1) * w + x * 2) * 3;
      const i3 = ((y * 2 + 1) * w + x * 2 + 1) * 3;
      const o = (y * hw + x) * 3;
      out[o] = (hi[i0] + hi[i1] + hi[i2] + hi[i3]) >> 2;
      out[o + 1] = (hi[i0 + 1] + hi[i1 + 1] + hi[i2 + 1] + hi[i3 + 1]) >> 2;
      out[o + 2] = (hi[i0 + 2] + hi[i1 + 2] + hi[i2 + 2] + hi[i3 + 2]) >> 2;
    }
  }
  return out;
}

const model = buildAccent2020GccPrototype(0xa6aeb8);
const tris = collectTriangles(model);
console.log(
  `Prototype built: ${(tris.opaque.length + tris.transparent.length).toLocaleString()} triangles (${tris.opaque.length.toLocaleString()} opaque, ${tris.transparent.length.toLocaleString()} glass/lens)`,
);

const pw = 640;
const ph = 380;
const ssW = pw * 2;
const ssH = ph * 2;
const aspect = pw / ph;

interface Shot {
  col: number;
  row: number;
  label: string;
  orthoShadow?: { kind: 'front' | 'rear' | 'side' };
  makeCam: () => { cam: THREE.Camera; pos: THREE.Vector3 };
}

const shots: Shot[] = [
  // Row 0, Col 0: Front Elevation (Orthographic)
  {
    col: 0,
    row: 0,
    label: 'FRONT ELEVATION (ORTHO)',
    orthoShadow: { kind: 'front' },
    makeCam: () => {
      const h = 1.04;
      const cam = new THREE.OrthographicCamera(-h * aspect, h * aspect, h, -h, 0.1, 30);
      const pos = new THREE.Vector3(0, 0.72, 6.0);
      cam.position.copy(pos);
      cam.lookAt(0, 0.72, 0);
      return { cam, pos };
    },
  },
  // Row 0, Col 1: Rear Elevation (Orthographic)
  {
    col: 1,
    row: 0,
    label: 'REAR ELEVATION (ORTHO)',
    orthoShadow: { kind: 'rear' },
    makeCam: () => {
      const h = 1.04;
      const cam = new THREE.OrthographicCamera(-h * aspect, h * aspect, h, -h, 0.1, 30);
      const pos = new THREE.Vector3(0, 0.72, -6.0);
      cam.position.copy(pos);
      cam.lookAt(0, 0.72, 0);
      return { cam, pos };
    },
  },
  // Row 1, Col 0: Pure Side Profile (Orthographic)
  {
    col: 0,
    row: 1,
    label: 'PURE SIDE PROFILE (ORTHO)',
    orthoShadow: { kind: 'side' },
    makeCam: () => {
      const h = 1.54;
      const cam = new THREE.OrthographicCamera(-h * aspect, h * aspect, h, -h, 0.1, 30);
      const pos = new THREE.Vector3(7.0, 0.72, 0);
      cam.position.copy(pos);
      cam.lookAt(0, 0.72, 0);
      return { cam, pos };
    },
  },
  // Row 1, Col 1: Front Three-Quarter Studio Perspective
  {
    col: 1,
    row: 1,
    label: 'FRONT 3/4 STUDIO PERSPECTIVE',
    makeCam: () => {
      const cam = new THREE.PerspectiveCamera(27, aspect, 0.1, 40);
      const pos = new THREE.Vector3(3.95, 1.34, 4.85);
      cam.position.copy(pos);
      cam.lookAt(0, 0.66, 0.12);
      return { cam, pos };
    },
  },
  // Row 2, Col 0: Rear Three-Quarter Studio Perspective
  {
    col: 0,
    row: 2,
    label: 'REAR 3/4 STUDIO PERSPECTIVE',
    makeCam: () => {
      const cam = new THREE.PerspectiveCamera(27, aspect, 0.1, 40);
      const pos = new THREE.Vector3(3.85, 1.38, -4.75);
      cam.position.copy(pos);
      cam.lookAt(0, 0.68, -0.10);
      return { cam, pos };
    },
  },
  // Row 2, Col 1: High Hero 3/4 Overhead Studio Shot
  {
    col: 1,
    row: 2,
    label: 'HIGH 3/4 STUDIO PERSPECTIVE',
    makeCam: () => {
      const cam = new THREE.PerspectiveCamera(29, aspect, 0.1, 40);
      const pos = new THREE.Vector3(-3.75, 2.08, 4.35);
      cam.position.copy(pos);
      cam.lookAt(0, 0.62, 0.05);
      return { cam, pos };
    },
  },
];

// Minimal crisp 5x7 uppercase bitmap font for clean studio panel titles
const FONT_5X7: Record<string, string[]> = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '/': ['00001', '00010', '00010', '00100', '01000', '01000', '10000'],
  '(': ['00010', '00100', '01000', '01000', '01000', '00100', '00010'],
  ')': ['01000', '00100', '00010', '00010', '00010', '00100', '01000'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
};

function drawText(
  buf: Uint8Array,
  bufW: number,
  x0: number,
  y0: number,
  text: string,
  scale = 2,
) {
  let cx = x0;
  for (const ch of text) {
    const glyph = FONT_5X7[ch] ?? FONT_5X7[' '];
    for (let gy = 0; gy < 7; gy++) {
      for (let gx = 0; gx < 5; gx++) {
        if (glyph[gy][gx] !== '1') continue;
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            const px = cx + gx * scale + sx;
            const py = y0 + gy * scale + sy;
            const o = (py * bufW + px) * 3;
            buf[o] = 42;
            buf[o + 1] = 48;
            buf[o + 2] = 56;
          }
        }
      }
    }
    cx += 6 * scale;
  }
}

const sheetW = pw * 2;
const sheetH = ph * 3;
const sheet = new Uint8Array(sheetW * sheetH * 3);

for (const shot of shots) {
  const { cam, pos } = shot.makeCam();
  const hi = renderPanel(tris, cam, ssW, ssH, pos, shot.orthoShadow);
  const panel = downsample2x(hi, ssW, ssH);
  const ox = shot.col * pw;
  const oy = shot.row * ph;
  for (let y = 0; y < ph; y++) {
    const srcStart = y * pw * 3;
    const dstStart = ((oy + y) * sheetW + ox) * 3;
    sheet.set(panel.subarray(srcStart, srcStart + pw * 3), dstStart);
  }
  drawText(sheet, sheetW, ox + 16, oy + 14, shot.label, 2);
}

// Thin 2px divider lines between panels
for (let x = 0; x < sheetW; x++) {
  for (const dy of [ph, ph * 2]) {
    const o = (dy * sheetW + x) * 3;
    sheet[o] = 180; sheet[o + 1] = 184; sheet[o + 2] = 190;
  }
}
for (let y = 0; y < sheetH; y++) {
  const o = (y * sheetW + pw) * 3;
  sheet[o] = 180; sheet[o + 1] = 184; sheet[o + 2] = 190;
}

const outPath = process.argv[2] || 'scripts/accent_2020_gcc_prototype_sheet.png';
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, encodePngRgb(sheet, sheetW, sheetH));
console.log('Saved 6-angle 3D prototype render sheet to:', outPath);

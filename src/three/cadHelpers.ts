import * as THREE from 'three';

/**
 * Builds a centered, chamfered/beveled CAD block using a rounded-rectangle ExtrudeGeometry.
 * Catches specular studio highlights cleanly on every edge, eliminating raw 90-degree BoxGeometry bricks.
 */
export function createBeveledBoxGeometry(
  width: number,
  height: number,
  depth: number,
  cornerRadius = Math.min(width, height) * 0.14,
  bevelSize = Math.min(width, height, depth) * 0.08,
  curveSegments = 5,
): THREE.ExtrudeGeometry {
  const safeBevel = Math.min(bevelSize, width * 0.22, height * 0.22, depth * 0.28);
  const innerW = Math.max(0.002, width - safeBevel * 2);
  const innerH = Math.max(0.002, height - safeBevel * 2);
  const innerD = Math.max(0.002, depth - safeBevel * 2);
  const r = Math.min(cornerRadius, innerW * 0.45, innerH * 0.45);

  const hw = innerW * 0.5;
  const hh = innerH * 0.5;

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerD,
    bevelEnabled: safeBevel > 0.0005,
    bevelThickness: safeBevel,
    bevelSize: safeBevel,
    bevelSegments: 2,
    curveSegments,
  });
  geo.translate(0, 0, -innerD * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a true 3D helical coil spring (centered vertically from y = 0 to y = height)
 * used for engine valve springs and front/rear suspension coilovers.
 */
export function createHelicalSpringGeometry(
  coilRadius: number,
  height: number,
  turns: number,
  wireRadius: number,
  tubularSegments = 56,
  radialSegments = 6,
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const sampleCount = Math.max(24, Math.round(turns * 14));
  for (let i = 0; i <= sampleCount; i++) {
    const t = i / sampleCount;
    const angle = t * turns * Math.PI * 2;
    // Flatten first & last half-turn slightly like real ground-end automotive coil springs
    const easedT =
      t < 0.08
        ? (t / 0.08) * 0.04
        : t > 0.92
          ? 0.96 + ((t - 0.92) / 0.08) * 0.04
          : 0.04 + ((t - 0.08) / 0.84) * 0.92;
    pts.push(
      new THREE.Vector3(
        Math.cos(angle) * coilRadius,
        easedT * height,
        Math.sin(angle) * coilRadius,
      ),
    );
  }
  const curve = new THREE.CatmullRomCurve3(pts, false);
  return new THREE.TubeGeometry(curve, tubularSegments, wireRadius, radialSegments, false);
}

/**
 * Sweeps a true flat rectangular cross-section ribbon along a 3D closed or open path
 * (e.g., 6-rib EPDM serpentine belt with continuous length-wise UVs for live UV scrolling).
 * Normal faces radially outward in the YZ plane; width extends along X.
 */
export function createFlatBeltGeometry(
  controlPoints: THREE.Vector3[],
  widthX: number,
  thickness: number,
  samples = 96,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(controlPoints, true, 'catmullrom', 0.25);
  const pts = curve.getSpacedPoints(samples);
  const hw = widthX * 0.5;
  const ht = thickness * 0.5;

  // 4-corner profile around each sample -> 4 quads per segment
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Compute centroid in YZ to orient outward normal cleanly
  let cy = 0;
  let cz = 0;
  for (let i = 0; i < samples; i++) {
    cy += pts[i].y;
    cz += pts[i].z;
  }
  cy /= samples;
  cz /= samples;

  const ringStride = 5; // 0..4 with seam duplicate for clean UV wrapping
  const totalLen = curve.getLength();

  for (let i = 0; i <= samples; i++) {
    const p = pts[i % samples];
    const prev = pts[(i - 1 + samples) % samples];
    const next = pts[(i + 1) % samples];
    const ty = next.y - prev.y;
    const tz = next.z - prev.z;
    const tLen = Math.hypot(ty, tz) || 1;
    // Perpendicular in YZ plane
    let ny = -tz / tLen;
    let nz = ty / tLen;
    // Ensure outward away from centroid
    if (ny * (p.y - cy) + nz * (p.z - cz) < 0) {
      ny = -ny;
      nz = -nz;
    }

    const u = (i / samples) * (totalLen * 12);

    // 4 rectangular corners + close seam: outer-left, outer-right, inner-right, inner-left, outer-left
    const corners: Array<[number, number, number]> = [
      [p.x - hw, p.y + ny * ht, p.z + nz * ht],
      [p.x + hw, p.y + ny * ht, p.z + nz * ht],
      [p.x + hw, p.y - ny * ht, p.z - nz * ht],
      [p.x - hw, p.y - ny * ht, p.z - nz * ht],
      [p.x - hw, p.y + ny * ht, p.z + nz * ht],
    ];
    const vCoords = [0, 0.35, 0.5, 0.85, 1.0];

    for (let c = 0; c < ringStride; c++) {
      positions.push(corners[c][0], corners[c][1], corners[c][2]);
      uvs.push(u, vCoords[c]);
    }
  }

  for (let i = 0; i < samples; i++) {
    const r0 = i * ringStride;
    const r1 = (i + 1) * ringStride;
    for (let c = 0; c < ringStride - 1; c++) {
      const a = r0 + c;
      const b = r0 + c + 1;
      const d = r1 + c;
      const e = r1 + c + 1;
      indices.push(a, d, b);
      indices.push(b, d, e);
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
 * Architectural Fresnel edge-rim X-Ray material.
 * Optically clear in the center (zero muddy grey soup), luminous architectural contour at grazing edges,
 * with full support for Three.js live clipping planes.
 */
export function createFresnelXrayMaterial(
  baseColorHex = 0x8fb8de,
  rimColorHex = 0xdaf0ff,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uBaseColor: { value: new THREE.Color(baseColorHex) },
      uRimColor: { value: new THREE.Color(rimColorHex) },
      uStrength: { value: 0.9 },
      uRimPower: { value: 2.55 },
    },
    vertexShader: `
      #include <common>
      #include <clipping_planes_pars_vertex>
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewPos = -mvPosition.xyz;
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <clipping_planes_pars_fragment>
      uniform vec3 uBaseColor;
      uniform vec3 uRimColor;
      uniform float uStrength;
      uniform float uRimPower;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        #include <clipping_planes_fragment>
        vec3 n = normalize(vNormalView);
        vec3 v = normalize(vViewPos);
        float ndotv = abs(dot(n, v));
        float fresnel = pow(1.0 - clamp(ndotv, 0.0, 1.0), uRimPower);
        vec3 color = mix(uBaseColor, uRimColor, fresnel);
        float alpha = clamp((0.035 + fresnel * 0.62) * uStrength, 0.0, 0.78);
        gl_FragColor = vec4(color, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    clipping: true,
  });
}

const _highlightTint = new THREE.Color(0x38bdf8);

/**
 * Applies a subtle architectural selection emissive pulse onto a set of standard/physical materials,
 * caching original emissive state once and cleanly restoring when pulseStrength <= 0.
 */
export function setMaterialHighlightPulse(
  mat: THREE.Material,
  pulseStrength: number,
  tintColor: THREE.Color = _highlightTint,
): void {
  if (
    !(mat instanceof THREE.MeshStandardMaterial) &&
    !(mat instanceof THREE.MeshPhysicalMaterial)
  ) {
    return;
  }
  const ud = mat.userData as {
    _origEmissive?: THREE.Color;
    _origEmissiveIntensity?: number;
    _isHighlighted?: boolean;
  };
  if (!ud._origEmissive) {
    ud._origEmissive = mat.emissive.clone();
    ud._origEmissiveIntensity = mat.emissiveIntensity;
  }

  if (pulseStrength > 0.001) {
    mat.emissive.copy(ud._origEmissive).lerp(tintColor, Math.min(1, 0.55 + pulseStrength * 0.35));
    mat.emissiveIntensity = Math.max(ud._origEmissiveIntensity ?? 0, 0.32 + pulseStrength * 0.42);
    ud._isHighlighted = true;
  } else if (ud._isHighlighted) {
    mat.emissive.copy(ud._origEmissive);
    mat.emissiveIntensity = ud._origEmissiveIntensity ?? 0;
    ud._isHighlighted = false;
  }
}

import { AutoRigReport, AutoRigRole } from './autoRigLogic';
import { InteractivePartId } from './interactiveComponents';

export const BUNDLED_HYUNDAI_GLB_URL = './models/hyundai-accent-studio.glb';
export const BUNDLED_HYUNDAI_MODEL_NAME = '2020 Hyundai Accent GCC (.GLB)';

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface CustomPartInfo {
  meshKey: string;
  displayName: string;
  rawName: string;
  matchedAccentPartId: InteractivePartId | null;
  rigRole: AutoRigRole;
  autoDetectedRole: AutoRigRole;
  triangleCount: number;
  materialName: string;
  dimensionsMm: { x: number; y: number; z: number };
  hidden: boolean;
}

export interface CustomModelSummary {
  fileName: string;
  partCount: number;
  totalTriangles: number;
  matchedPartsCount: number;
  scaleFactor: number;
  parts: CustomPartInfo[];
  autoRigReport: AutoRigReport;
}

const PART_MATCH_RULES: Array<{ pattern: RegExp; partId: InteractivePartId }> = [
  { pattern: /front.?bump|f.?bump|bumper.?f|fascia.?front|black.?grill|grille|head.?light|glass.?lights|fog.?on|lamp.?glow/i, partId: 'front-bumper' },
  { pattern: /crash.?bar|reinforce|horn|condenser/i, partId: 'front-crash-bar' },
  { pattern: /rear.?bump|r.?bump|bumper.?r|diffuser|red.?glass|tail.?light/i, partId: 'rear-bumper' },
  { pattern: /wheel|rim|tire|tyre|brake|rotor|caliper/i, partId: 'wheel-brake-assembly' },
  { pattern: /valve.?cover|rocker.?cover/i, partId: 'valve-cover' },
  { pattern: /cam.?shaft|timing.?chain|cvvt|sprocket/i, partId: 'camshafts-timing' },
  { pattern: /cyl.?head|cylinder.?head|head.?gasket/i, partId: 'cylinder-head' },
  { pattern: /piston|con.?rod|connecting.?rod/i, partId: 'pistons-rods' },
  { pattern: /crank.?shaft|flywheel|flexplate/i, partId: 'crankshaft-assembly' },
  { pattern: /engine.?block|cyl.?block|cylinder.?block|transaxle|transmission/i, partId: 'engine-block-core' },
  { pattern: /oil.?pan|oil.?sump|sump/i, partId: 'oil-sump-pan' },
  { pattern: /engine.?cover|plastic.?cover/i, partId: 'engine-cover' },
  { pattern: /ignition.?coil|spark.?plug/i, partId: 'ignition-coils' },
  { pattern: /fuel.?rail|injector/i, partId: 'fuel-rail' },
  { pattern: /intake.?manifold|throttle.?body|plenum|air.?filter|air.?box|intake.?duct/i, partId: 'air-filter-box' },
  { pattern: /battery|12v/i, partId: 'battery-12v' },
  { pattern: /fuse|relay/i, partId: 'fuse-relay-box' },
  { pattern: /alternator|serpentine|drive.?belt|pulley/i, partId: 'serpentine-belt' },
  { pattern: /radiator|cooling.?fan|shroud/i, partId: 'radiator-assembly' },
  { pattern: /coolant|overflow|expansion.?tank/i, partId: 'coolant-reservoir' },
  { pattern: /washer.?tank|washer.?reservoir/i, partId: 'washer-reservoir' },
  { pattern: /oil.?cap|oil.?filler/i, partId: 'oil-filler-cap' },
  { pattern: /brake.?boost|master.?cyl/i, partId: 'brake-booster' },
  { pattern: /ecu|pcm|ecm/i, partId: 'ecu-module' },
  { pattern: /dipstick/i, partId: 'oil-dipstick' },
  { pattern: /steering/i, partId: 'steering-wheel' },
  { pattern: /gauge|cluster|speedometer|tachometer|dashboard/i, partId: 'gauge-cluster' },
  { pattern: /screen|infotainment|radio|display|head.?unit|intdevices|speaker/i, partId: 'infotainment-screen' },
  { pattern: /hvac|climate|ac.?panel/i, partId: 'climate-controls' },
  { pattern: /shifter|gear.?lever|gear.?cloth/i, partId: 'gear-shifter' },
  { pattern: /handbrake|parking.?brake|e.?brake/i, partId: 'handbrake-lever' },
  { pattern: /glove.?box/i, partId: 'glovebox' },
  { pattern: /visor/i, partId: 'sun-visors' },
  { pattern: /dome.?light|map.?light|int.?light/i, partId: 'dome-light' },
  { pattern: /pedal|accelerator/i, partId: 'pedal-cluster' },
  { pattern: /ignition|key.?cyl/i, partId: 'ignition-start' },
];

/**
 * Cleans up raw CAD / Blender / Sketchfab mesh names into crisp human-readable labels.
 */
export function formatCustomMeshName(rawName: string, fallbackIndex: number): string {
  const cleaned = rawName
    .replace(/\.(00\d+|\d+)$/g, '')
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned || /^mesh(\s*\d+)?$/i.test(cleaned) || /^object(\s*\d+)?$/i.test(cleaned)) {
    return `Component ${fallbackIndex + 1}`;
  }

  return cleaned
    .split(' ')
    .map((word) => (word.length <= 2 ? word.toUpperCase() : word[0].toUpperCase() + word.slice(1)))
    .join(' ');
}

/**
 * Attempts to match an imported 3D mesh name to a known 2020 Hyundai Accent SE OEM catalog part
 * so users automatically get real OEM part numbers, dealer/aftermarket costs, and symptoms.
 */
export function matchCustomMeshToAccentPart(rawName: string): InteractivePartId | null {
  if (!rawName) return null;
  for (const rule of PART_MATCH_RULES) {
    if (rule.pattern.test(rawName)) {
      return rule.partId;
    }
  }
  return null;
}

/**
 * Computes a clean real-world studio scale factor for any imported GLB model.
 * Full vehicles normalize to the 2020 Hyundai Accent length (~4.385 m); compact assemblies
 * (like standalone engines or wheels) normalize to ~1.85 m so they fill the turntable cleanly.
 */
export function computeNormalizedModelScale(size: Vec3Tuple): number {
  const maxDim = Math.max(size.x, size.y, size.z);
  if (!Number.isFinite(maxDim) || maxDim <= 0.0001) return 1;

  const horizontal = [size.x, size.z].sort((a, b) => b - a);
  const lengthToWidth = horizontal[1] > 0.0001 ? horizontal[0] / horizontal[1] : 1;
  const isCarProportion = lengthToWidth >= 1.75 && size.y / horizontal[0] <= 0.65;
  const targetMaxDim = isCarProportion ? 4.385 : 1.95;
  return Number((targetMaxDim / maxDim).toFixed(5));
}

/**
 * Computes a smooth, balanced radial + vertical Stark explosion vector for any mesh inside
 * an imported GLB model based on its offset from the model center.
 */
export function computeStarkExplodeVector(
  meshCenter: Vec3Tuple,
  modelCenter: Vec3Tuple,
  modelRadius: number,
  partIndex: number,
  totalParts: number,
): Vec3Tuple {
  const safeRadius = Math.max(modelRadius, 0.25);
  let dx = meshCenter.x - modelCenter.x;
  let dy = meshCenter.y - modelCenter.y;
  let dz = meshCenter.z - modelCenter.z;
  const len = Math.hypot(dx, dy, dz);

  if (len < 0.02 * safeRadius) {
    // Co-located central meshes fan cleanly around a golden-angle spiral so nothing overlaps
    const angle = partIndex * 2.3999632;
    const elev = 0.25 + ((partIndex % Math.max(1, Math.min(totalParts, 8))) / 8) * 0.7;
    dx = Math.cos(angle) * 0.6;
    dy = elev;
    dz = Math.sin(angle) * 0.6;
  } else {
    dx /= len;
    dy /= len;
    dz /= len;
  }

  // Spread distance proportional to studio scale, biasing slightly upward so parts never clip under the floor
  const spread = Math.min(1.65, Math.max(0.55, safeRadius * 0.58));
  const yLift = Math.max(0.18, dy * spread + spread * 0.36);

  return {
    x: Number((dx * spread * 1.15).toFixed(4)),
    y: Number(yLift.toFixed(4)),
    z: Number((dz * spread * 1.15).toFixed(4)),
  };
}

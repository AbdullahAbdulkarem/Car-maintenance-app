export type AutoRigRole =
  | 'fixed'
  | 'hood'
  | 'door-fl'
  | 'door-fr'
  | 'door-rl'
  | 'door-rr'
  | 'trunk'
  | 'front-bumper'
  | 'rear-bumper'
  | 'wheel-fl'
  | 'wheel-fr'
  | 'wheel-rl'
  | 'wheel-rr'
  | 'paint-body'
  | 'headlight'
  | 'taillight'
  | 'hazard'
  | 'glass';

export type YawOffsetDeg = 0 | 90 | 180 | 270;

export interface EngineBayOffset {
  x: number;
  y: number;
  z: number;
  scale: number;
}

export const DEFAULT_ENGINE_BAY_OFFSET: EngineBayOffset = {
  x: 0,
  y: 0,
  z: 0,
  scale: 1,
};

export interface AutoRigCalibration {
  yawOffsetDeg: YawOffsetDeg;
  roleOverrides: Record<string, AutoRigRole>;
  engineBayOffset: EngineBayOffset;
}

export const DEFAULT_AUTO_RIG_CALIBRATION: AutoRigCalibration = {
  yawOffsetDeg: 0,
  roleOverrides: {},
  engineBayOffset: { ...DEFAULT_ENGINE_BAY_OFFSET },
};

export interface MeshClassificationInput {
  rawName: string;
  materialName: string;
  /** Mesh center normalized into vehicle box: x in [-1, 1] (+X = driver/left), y in [0, 1], z in [-1, 1] (+Z = front nose) */
  normCenter: { x: number; y: number; z: number };
  /** Mesh dimensions relative to full vehicle dimensions (0..1) */
  normSize: { x: number; y: number; z: number };
}

export interface AutoRigReport {
  isVehicle: boolean;
  hasArticulatedHood: boolean;
  detectedHoodCount: number;
  detectedDoorCount: number;
  detectedTrunkCount: number;
  detectedWheelCount: number;
  detectedBumperCount: number;
  detectedPaintCount: number;
  detectedLightCount: number;
  autoYawDeg: YawOffsetDeg;
}

export const RIG_ROLE_OPTIONS: Array<{ value: AutoRigRole; label: string }> = [
  { value: 'fixed', label: 'Fixed Body' },
  { value: 'paint-body', label: 'Body Paint' },
  { value: 'hood', label: 'Hood / Bonnet' },
  { value: 'door-fl', label: 'Front Left Door' },
  { value: 'door-fr', label: 'Front Right Door' },
  { value: 'door-rl', label: 'Rear Left Door' },
  { value: 'door-rr', label: 'Rear Right Door' },
  { value: 'trunk', label: 'Trunk / Boot Lid' },
  { value: 'front-bumper', label: 'Front Bumper' },
  { value: 'rear-bumper', label: 'Rear Bumper' },
  { value: 'wheel-fl', label: 'Front Left Wheel' },
  { value: 'wheel-fr', label: 'Front Right Wheel' },
  { value: 'wheel-rl', label: 'Rear Left Wheel' },
  { value: 'wheel-rr', label: 'Rear Right Wheel' },
  { value: 'headlight', label: 'Headlight / DRL' },
  { value: 'taillight', label: 'Taillight / Brake' },
  { value: 'hazard', label: 'Turn Signal / Hazard' },
  { value: 'glass', label: 'Glass / Window' },
];

export function getRigRoleLabel(role: AutoRigRole): string {
  return RIG_ROLE_OPTIONS.find((r) => r.value === role)?.label ?? 'Fixed Body';
}

/**
 * Determines if a raw 3D bounding box has full passenger-car proportions
 * and computes the automatic yaw rotation (0 or 90 deg) needed to align the vehicle's
 * long axis along the studio's Z axis.
 */
export function detectVehicleOrientation(rawSize: {
  x: number;
  y: number;
  z: number;
}): { isVehicle: boolean; autoYawDeg: YawOffsetDeg } {
  const ax = Math.abs(rawSize.x);
  const ay = Math.abs(rawSize.y);
  const az = Math.abs(rawSize.z);
  const longAxis = Math.max(ax, az);
  const shortAxis = Math.min(ax, az);
  if (longAxis < 1e-4 || shortAxis < 1e-4) {
    return { isVehicle: false, autoYawDeg: 0 };
  }
  const aspect = longAxis / shortAxis;
  const heightRatio = ay / longAxis;
  const isVehicle = aspect >= 1.65 && heightRatio <= 0.68;
  // If the car's length runs along X instead of Z, rotate 90° so it faces along Z
  const autoYawDeg: YawOffsetDeg = isVehicle && ax > az * 1.15 ? 90 : 0;
  return { isVehicle, autoYawDeg };
}

/**
 * Normalizes any manual or automatic yaw delta cleanly into {0, 90, 180, 270}.
 */
export function normalizeYawDeg(deg: number): YawOffsetDeg {
  const snapped = (((Math.round(deg / 90) * 90) % 360) + 360) % 360;
  if (snapped === 90 || snapped === 180 || snapped === 270) return snapped;
  return 0;
}

/**
 * Hybrid Auto-Rigging Classifier: combines multi-language automotive mesh/material names
 * with 3D bounding-box quadrant & aspect heuristics so both cleanly named Blender/CAD
 * exports and generically named Sketchfab models rig automatically.
 */
export function classifyVehicleMeshRole(
  input: MeshClassificationInput,
  isVehicle = true,
): AutoRigRole {
  const name = `${input.rawName || ''} ${input.materialName || ''}`.toLowerCase();
  const meshOnly = (input.rawName || '').toLowerCase();
  const { normCenter: c, normSize: s } = input;

  // Guard against treating the entire merged unibody shell as a movable door/hood/wheel
  const isWholeBodyShell = s.z > 0.72 && s.x > 0.72;

  // 1. Lighting & Glass materials (checked first for exact light wiring)
  if (/orange.?bulb|indicator|turn.?signal|blinker|amber.?turn/i.test(name)) {
    return 'hazard';
  }
  if (/headlight.?reflector|head.?lamp|headlight|fog.?on|lamp.?glow|drl|low.?beam|high.?beam/i.test(name) && !/tail|rear|red/i.test(name)) {
    if (!isVehicle || c.z > 0.35) return 'headlight';
  }
  if (/red.?glass|tail.?lamp|tail.?light|brake.?light|rear.?lamp|stop.?lamp/i.test(name)) {
    if (!isVehicle || c.z < -0.35) return 'taillight';
  }
  if (/windshield|windscreen|window.?glass|glass|glazing/i.test(name) && !/light|lamp|red.?glass/i.test(name)) {
    return 'glass';
  }

  if (!isVehicle) {
    return /carpaint|car_paint|body.?paint|mainbody/i.test(name) ? 'paint-body' : 'fixed';
  }

  // 2. Articulated Wheels (by name OR unmistakable corner-quadrant wheel geometry)
  const matchesWheelName = /wheel|tire|tyre|rim|alloy|hubcap|spoke|brake.?disc|brake.?rotor|brakedisk/i.test(meshOnly) ||
    (/wheel|tire|tyre|rim|alloy/i.test(name) && s.z < 0.35 && s.x < 0.45);
  const looksLikeCornerWheel =
    !isWholeBodyShell &&
    Math.abs(c.x) > 0.56 &&
    Math.abs(c.z) > 0.32 &&
    Math.abs(c.z) < 0.84 &&
    c.y < 0.42 &&
    s.y > 0.24 &&
    s.y < 0.58 &&
    s.z > 0.1 &&
    s.z < 0.28 &&
    s.x < 0.32;

  if (!isWholeBodyShell && (matchesWheelName || looksLikeCornerWheel) && s.z < 0.38) {
    const isFront = /front|\bfl\b|\bfr\b|_f\b|f_|lf|rf/i.test(meshOnly)
      ? true
      : /rear|\brl\b|\brr\b|_r\b|r_|lr|rr/i.test(meshOnly)
        ? false
        : c.z >= 0;
    const isLeft = /left|\bfl\b|\brl\b|_l\b|l_|lf|lr/i.test(meshOnly)
      ? true
      : /right|\bfr\b|\brr\b|_r\b|r_|rf|rr/i.test(meshOnly)
        ? false
        : c.x >= 0;
    if (isFront) return isLeft ? 'wheel-fl' : 'wheel-fr';
    return isLeft ? 'wheel-rl' : 'wheel-rr';
  }

  // 3. Articulated Hood / Bonnet
  if (
    !isWholeBodyShell &&
    ((/hood|bonnet|capot|frunk/i.test(meshOnly) && !/hinge|latch|strut|liner/i.test(meshOnly)) ||
      (c.z > 0.34 && c.z < 0.88 && c.y > 0.48 && c.y < 0.78 && Math.abs(c.x) < 0.22 && s.x > 0.45 && s.z > 0.18 && s.z < 0.42 && s.y < 0.22))
  ) {
    return 'hood';
  }

  // 4. Articulated Trunk / Boot Lid
  if (
    !isWholeBodyShell &&
    /trunk|boot.?lid|tailgate|deck.?lid|luggage|hatch/i.test(meshOnly) &&
    !/floor|mat|carpet|hinge/i.test(meshOnly) &&
    c.z < -0.25
  ) {
    return 'trunk';
  }

  // 5. Articulated Doors (Front Left / Front Right / Rear Left / Rear Right)
  if (
    !isWholeBodyShell &&
    /door|porte|puerta/i.test(meshOnly) &&
    !/sill|frame|jam|interior.?trim|card/i.test(meshOnly) &&
    Math.abs(c.x) > 0.42 &&
    s.x < 0.42
  ) {
    const isLeft = /left|\bfl\b|\brl\b|_l\b|driver/i.test(meshOnly)
      ? true
      : /right|\bfr\b|\brr\b|_r\b|pass/i.test(meshOnly)
        ? false
        : c.x >= 0;
    const isFront = /front|\bfl\b|\bfr\b|_f\b/i.test(meshOnly)
      ? true
      : /rear|back|\brl\b|\brr\b|_r\b/i.test(meshOnly)
        ? false
        : c.z >= -0.08;
    if (isFront) return isLeft ? 'door-fl' : 'door-fr';
    return isLeft ? 'door-rl' : 'door-rr';
  }

  // 6. Front & Rear Bumpers
  if (!isWholeBodyShell && /bumper|fascia|valance|diffuser/i.test(meshOnly)) {
    if (/front|f.?bump|bump.?f/i.test(meshOnly) || c.z > 0.55) {
      return 'front-bumper';
    }
    if (/rear|back|r.?bump|bump.?r|diffuser/i.test(meshOnly) || c.z < -0.55) {
      return 'rear-bumper';
    }
  }

  // 7. Car Body Paint (works across Sketchfab, Blender, CGTrader, TurboSquid naming conventions)
  if (
    /carpaint|car.?paint|mainbody|body.?paint|exterior.?paint|paint.?body|chassis.?paint|metallic.?paint|\bbody\b|fender|quarter|roof/i.test(
      name,
    ) &&
    !/black|matte|plastic|rubber|interior|seat|carpet|glass|chrome|tire|tyre|rim|wheel|grill|vent|underbody/i.test(
      name,
    )
  ) {
    return 'paint-body';
  }

  return 'fixed';
}

export function isArticulatedWheelRole(role: AutoRigRole): boolean {
  return (
    role === 'wheel-fl' ||
    role === 'wheel-fr' ||
    role === 'wheel-rl' ||
    role === 'wheel-rr'
  );
}

export function isArticulatedDoorRole(role: AutoRigRole): boolean {
  return (
    role === 'door-fl' ||
    role === 'door-fr' ||
    role === 'door-rl' ||
    role === 'door-rr'
  );
}

export function isSteerableWheelRole(role: AutoRigRole): boolean {
  return role === 'wheel-fl' || role === 'wheel-fr';
}

export function clampEngineBayOffset(offset: Partial<EngineBayOffset>): EngineBayOffset {
  const clamp = (val: number | undefined, min: number, max: number, fallback: number) => {
    if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
    return Number(Math.max(min, Math.min(max, val)).toFixed(3));
  };
  return {
    x: clamp(offset.x, -0.35, 0.35, 0),
    y: clamp(offset.y, -0.35, 0.35, 0),
    z: clamp(offset.z, -0.55, 0.55, 0),
    scale: clamp(offset.scale, 0.7, 1.35, 1),
  };
}

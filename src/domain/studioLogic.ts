import {
  type AspectRatioOption,
  type ChatModelId,
  EXTERIOR_FINISHES,
  type ExteriorFinish,
  type ImageSizeOption,
  INTERIOR_FINISHES,
  type InteriorFinish,
  STUDIO_ENVIRONMENTS,
  type StudioEnvironment,
  type TtsVoiceName,
  type VehicleInteractiveState,
} from './accentSpecs.ts';

export const ALLOWED_IMAGE_SIZES: readonly ImageSizeOption[] = ['1K', '2K', '4K'];
export const ALLOWED_ASPECT_RATIOS: readonly AspectRatioOption[] = ['16:9', '4:3', '1:1'];
export const ALLOWED_CHAT_MODELS: readonly ChatModelId[] = [
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
  'gemini-4-neon',
  'gemini-4-carbon',
];
export const ALLOWED_TTS_VOICES: readonly TtsVoiceName[] = [
  'Kore',
  'Puck',
  'Charon',
  'Fenrir',
  'Zephyr',
];

/** Real-world 2020 Hyundai Accent SE dimensions in meters (1 unit = 1 meter) */
export const ACCENT_DIMENSIONS = {
  length: 4.385,
  width: 1.729,
  height: 1.45,
  wheelbase: 2.58,
  frontAxleZ: 1.335,
  rearAxleZ: -1.245,
  halfTrackX: 0.752,
  tireOuterRadius: 0.311,
  tireWidth: 0.19,
  rimRadius: 0.195,
  groundClearance: 0.145,
} as const;

export function getExteriorFinish(paintId: string): ExteriorFinish {
  return EXTERIOR_FINISHES.find((f) => f.id === paintId) ?? EXTERIOR_FINISHES[0];
}

export function getInteriorFinish(interiorId: string): InteriorFinish {
  return INTERIOR_FINISHES.find((f) => f.id === interiorId) ?? INTERIOR_FINISHES[0];
}

export function getStudioEnvironment(envId: string): StudioEnvironment {
  return STUDIO_ENVIRONMENTS.find((e) => e.id === envId) ?? STUDIO_ENVIRONMENTS[0];
}

export function clampSteerAngle(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  return Math.max(-28, Math.min(28, deg));
}

/** Frame-rate independent exponential damping */
export function dampValue(current: number, target: number, lambda: number, dt: number): number {
  const safeDt = Math.max(0, Math.min(dt, 0.1));
  const factor = 1 - Math.exp(-lambda * safeDt);
  return current + (target - current) * factor;
}

export interface BodyProfilePoint {
  z: number;
  bottomY: number;
  beltY: number;
  roofY: number;
  halfWidthBottom: number;
  halfWidthBelt: number;
  halfWidthRoof: number;
}

/**
 * Parametric longitudinal station profile for the 2020 Hyundai Accent SE (5th gen HC sedan).
 * Z ranges from -2.19 (rear bumper) to +2.19 (front bumper nose).
 * Units in meters, matching real 4.385m × 1.729m × 1.450m proportions.
 */
export const ACCENT_BODY_STATIONS: readonly BodyProfilePoint[] = [
  // Rear bumper & lower valance
  { z: -2.185, bottomY: 0.28, beltY: 0.56, roofY: 0.62, halfWidthBottom: 0.62, halfWidthBelt: 0.68, halfWidthRoof: 0.61 },
  { z: -2.12, bottomY: 0.24, beltY: 0.85, roofY: 0.92, halfWidthBottom: 0.74, halfWidthBelt: 0.80, halfWidthRoof: 0.71 },
  { z: -1.96, bottomY: 0.21, beltY: 0.97, roofY: 1.03, halfWidthBottom: 0.80, halfWidthBelt: 0.855, halfWidthRoof: 0.73 },
  // Rear decklid / trunk
  { z: -1.68, bottomY: 0.18, beltY: 1.01, roofY: 1.07, halfWidthBottom: 0.83, halfWidthBelt: 0.865, halfWidthRoof: 0.72 },
  // Rear window base (C-pillar start)
  { z: -1.48, bottomY: 0.17, beltY: 1.01, roofY: 1.11, halfWidthBottom: 0.84, halfWidthBelt: 0.865, halfWidthRoof: 0.69 },
  // Sloping rear glass / C-pillar mid
  { z: -1.12, bottomY: 0.165, beltY: 0.995, roofY: 1.32, halfWidthBottom: 0.845, halfWidthBelt: 0.865, halfWidthRoof: 0.635 },
  // Roof rear crown
  { z: -0.72, bottomY: 0.16, beltY: 0.98, roofY: 1.432, halfWidthBottom: 0.848, halfWidthBelt: 0.862, halfWidthRoof: 0.605 },
  // Roof peak above B-pillar / front seats
  { z: -0.15, bottomY: 0.155, beltY: 0.96, roofY: 1.45, halfWidthBottom: 0.85, halfWidthBelt: 0.862, halfWidthRoof: 0.598 },
  // Roof front header (windshield top)
  { z: 0.34, bottomY: 0.155, beltY: 0.945, roofY: 1.415, halfWidthBottom: 0.85, halfWidthBelt: 0.862, halfWidthRoof: 0.605 },
  // Windshield base / cowl (A-pillar base)
  { z: 0.92, bottomY: 0.16, beltY: 0.93, roofY: 0.99, halfWidthBottom: 0.845, halfWidthBelt: 0.862, halfWidthRoof: 0.725 },
  // Hood mid section
  { z: 1.38, bottomY: 0.165, beltY: 0.875, roofY: 0.92, halfWidthBottom: 0.84, halfWidthBelt: 0.858, halfWidthRoof: 0.72 },
  // Hood front taper
  { z: 1.78, bottomY: 0.175, beltY: 0.79, roofY: 0.825, halfWidthBottom: 0.80, halfWidthBelt: 0.825, halfWidthRoof: 0.68 },
  // Front fascia / headlamp corner
  { z: 2.04, bottomY: 0.19, beltY: 0.69, roofY: 0.725, halfWidthBottom: 0.72, halfWidthBelt: 0.755, halfWidthRoof: 0.61 },
  // Front bumper nose / cascading grille chin
  { z: 2.185, bottomY: 0.22, beltY: 0.52, roofY: 0.57, halfWidthBottom: 0.54, halfWidthBelt: 0.60, halfWidthRoof: 0.50 },
];

/** Evaluates smooth wheel-arch cutout clearance at longitudinal Z */
export function evaluateWheelArchOffset(z: number): number {
  const arches = [
    { center: ACCENT_DIMENSIONS.frontAxleZ, radius: 0.375 },
    { center: ACCENT_DIMENSIONS.rearAxleZ, radius: 0.375 },
  ];
  let lift = 0;
  for (const arch of arches) {
    const dz = Math.abs(z - arch.center);
    if (dz < arch.radius) {
      const normalized = Math.sqrt(Math.max(0, 1 - (dz / arch.radius) ** 2));
      lift = Math.max(lift, normalized * 0.44);
    }
  }
  return lift;
}

/** Synthesizes a photorealistic automotive photography prompt tied to the live 3D car state */
export function buildStudioPhotoPrompt(
  userScene: string,
  state: VehicleInteractiveState,
): string {
  const finish = getExteriorFinish(state.paintId);
  const interior = getInteriorFinish(state.interiorId);
  const cleanedScene = userScene.trim();
  const lightingCue = state.headlightsOn
    ? 'with illuminated warm halogen headlamps and crisp daytime accent lights'
    : 'with headlamps turned off showing crystal-clear lens housings';

  return `Photorealistic commercial automotive photograph of a 2020 Hyundai Accent Standard Edition (SE) 4-door subcompact sedan finished in factory ${finish.name} (${finish.code}) paint with ${interior.name.toLowerCase()} interior visible through lightly tinted glass, featuring its signature hexagonal cascading chrome grille, matte-black lower bumper air curtains, and 15-inch 5-twin-spoke silver wheel covers, ${lightingCue}. Scene: ${cleanedScene}. Ultra-sharp automotive catalog photography, natural global illumination, accurate body proportions, zero text or watermarks.`;
}

export interface ValidationResult<T> {
  ok: true;
  value: T;
}
export interface ValidationError {
  ok: false;
  error: string;
}

export function validateChatRequest(body: unknown): ValidationResult<{
  message: string;
  model: ChatModelId;
  history: Array<{ role: 'user' | 'model'; text: string }>;
  vehicleSummary: string;
}> | ValidationError {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Request payload must be a JSON object.' };
  }
  const rec = body as Record<string, unknown>;
  const message = typeof rec.message === 'string' ? rec.message.trim() : '';
  if (!message) {
    return { ok: false, error: 'Please enter a question for the product specialist.' };
  }
  if (message.length > 2000) {
    return { ok: false, error: 'Message is too long (maximum 2,000 characters).' };
  }

  const requestedModel = typeof rec.model === 'string' ? rec.model : 'gemini-4-hydrogen';
  const model: ChatModelId = (ALLOWED_CHAT_MODELS as readonly string[]).includes(requestedModel)
    ? (requestedModel as ChatModelId)
    : 'gemini-4-hydrogen';

  const rawHistory = Array.isArray(rec.history) ? rec.history : [];
  const history: Array<{ role: 'user' | 'model'; text: string }> = [];
  for (const entry of rawHistory.slice(-20)) {
    if (
      entry &&
      typeof entry === 'object' &&
      ((entry as Record<string, unknown>).role === 'user' ||
        (entry as Record<string, unknown>).role === 'model') &&
      typeof (entry as Record<string, unknown>).text === 'string'
    ) {
      const text = ((entry as Record<string, unknown>).text as string).trim();
      if (text) {
        history.push({
          role: (entry as Record<string, unknown>).role as 'user' | 'model',
          text: text.slice(0, 4000),
        });
      }
    }
  }

  const vehicleSummary =
    typeof rec.vehicleSummary === 'string' ? rec.vehicleSummary.trim().slice(0, 600) : '';

  return { ok: true, value: { message, model, history, vehicleSummary } };
}

export function validateTtsRequest(body: unknown): ValidationResult<{
  text: string;
  voiceName: TtsVoiceName;
  style: string;
}> | ValidationError {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Request payload must be a JSON object.' };
  }
  const rec = body as Record<string, unknown>;
  const text = typeof rec.text === 'string' ? rec.text.trim() : '';
  if (!text) {
    return { ok: false, error: 'Enter narration text before generating audio.' };
  }
  if (text.length > 2500) {
    return { ok: false, error: 'Narration text must be 2,500 characters or fewer.' };
  }

  const rawVoice = typeof rec.voiceName === 'string' ? rec.voiceName : 'Kore';
  const voiceName: TtsVoiceName = (ALLOWED_TTS_VOICES as readonly string[]).includes(rawVoice)
    ? (rawVoice as TtsVoiceName)
    : 'Kore';

  const style =
    typeof rec.style === 'string' && rec.style.trim()
      ? rec.style.trim().slice(0, 140)
      : 'Clear, refined automotive showroom narrator';

  return { ok: true, value: { text, voiceName, style } };
}

export function validateImageRequest(body: unknown): ValidationResult<{
  prompt: string;
  imageSize: ImageSizeOption;
  aspectRatio: AspectRatioOption;
}> | ValidationError {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Request payload must be a JSON object.' };
  }
  const rec = body as Record<string, unknown>;
  const prompt = typeof rec.prompt === 'string' ? rec.prompt.trim() : '';
  if (!prompt) {
    return { ok: false, error: 'Describe the studio setting or select a preset scene first.' };
  }
  if (prompt.length > 1800) {
    return { ok: false, error: 'Image prompt must be 1,800 characters or fewer.' };
  }

  const rawSize = typeof rec.imageSize === 'string' ? rec.imageSize : '1K';
  if (!(ALLOWED_IMAGE_SIZES as readonly string[]).includes(rawSize)) {
    return { ok: false, error: 'Image size must be 1K, 2K, or 4K.' };
  }

  const rawRatio = typeof rec.aspectRatio === 'string' ? rec.aspectRatio : '16:9';
  if (!(ALLOWED_ASPECT_RATIOS as readonly string[]).includes(rawRatio)) {
    return { ok: false, error: 'Aspect ratio must be 16:9, 4:3, or 1:1.' };
  }

  return {
    ok: true,
    value: {
      prompt,
      imageSize: rawSize as ImageSizeOption,
      aspectRatio: rawRatio as AspectRatioOption,
    },
  };
}

export function formatVehicleSummary(state: VehicleInteractiveState): string {
  const paint = getExteriorFinish(state.paintId);
  const interior = getInteriorFinish(state.interiorId);
  const env = getStudioEnvironment(state.environmentId);
  const openParts = [
    state.doorsOpen ? 'front doors open' : null,
    state.hoodOpen ? 'hood open' : null,
    state.trunkOpen ? 'trunk open' : null,
  ].filter(Boolean);

  return `Exterior: ${paint.name} (${paint.code}); Interior: ${interior.name}; Lighting: ${env.label}; Headlights: ${state.headlightsOn ? 'On' : 'Off'}; Open panels: ${openParts.length ? openParts.join(', ') : 'all closed'}.`;
}

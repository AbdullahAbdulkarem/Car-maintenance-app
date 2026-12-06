export type QualityMode = 'auto' | 'fast' | 'balanced' | 'ultra';
export type ResolvedQualityTier = 'fast' | 'balanced' | 'ultra';

export interface HardwareProbeInput {
  isSoftwareGl: boolean;
  gpuRenderer: string;
  userAgent: string;
  coarsePointer: boolean;
  hardwareConcurrency: number;
  deviceMemoryGb: number | null;
  devicePixelRatio: number;
  viewportWidth: number;
}

export interface PerformanceProfile {
  tier: ResolvedQualityTier;
  pixelRatio: number;
  antialias: boolean;
  shadows: boolean;
  softShadows: boolean;
  transmission: boolean;
  rectAreaLights: boolean;
  headlightSpotLights: boolean;
  cabinPointLights: boolean;
  idleHoverBob: boolean;
  enableDamping: boolean;
  maxAnisotropy: number;
  textureScale: number;
  minFrameIntervalMs: number;
}

const WEAK_MOBILE_GPU_RE =
  /Mali-|Adreno\s*\(TM\)\s*[345]|Adreno\s*\(TM\)\s*6[01234]\d|PowerVR|IMG|Tegra|Vivante|VideoCore|Intel\(R\)\s*(HD|UHD)\s*Graphics\s*[456]\d\d/i;

const MOBILE_UA_RE = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i;

export function isWeakOrMobileHardware(probe: HardwareProbeInput): boolean {
  if (probe.isSoftwareGl) return true;
  if (WEAK_MOBILE_GPU_RE.test(probe.gpuRenderer)) return true;
  if (MOBILE_UA_RE.test(probe.userAgent)) return true;
  if (probe.coarsePointer && probe.viewportWidth <= 1024) return true;
  if (probe.hardwareConcurrency > 0 && probe.hardwareConcurrency <= 4) return true;
  if (probe.deviceMemoryGb !== null && probe.deviceMemoryGb <= 4) return true;
  return false;
}

export function resolvePerformanceProfile(
  mode: QualityMode,
  probe: HardwareProbeInput,
  emergencyScale = 1,
): PerformanceProfile {
  const safeDpr = Number.isFinite(probe.devicePixelRatio) && probe.devicePixelRatio > 0
    ? probe.devicePixelRatio
    : 1;
  const clampedScale = Math.min(1, Math.max(0.65, emergencyScale));

  const weakMobile = isWeakOrMobileHardware(probe);
  const tier: ResolvedQualityTier =
    mode === 'auto' ? (weakMobile ? 'fast' : 'balanced') : mode;

  // Software WebGL always enforces strict CPU-safe rendering budgets regardless of mode
  if (probe.isSoftwareGl) {
    return {
      tier: 'fast',
      pixelRatio: 1,
      antialias: false,
      shadows: false,
      softShadows: false,
      transmission: false,
      rectAreaLights: false,
      headlightSpotLights: false,
      cabinPointLights: true,
      idleHoverBob: false,
      enableDamping: false,
      maxAnisotropy: 2,
      textureScale: 1,
      minFrameIntervalMs: 0,
    };
  }

  if (tier === 'fast') {
    // Weak Android phones often have 1080p/1440p high-DPI screens: cap DPR <= 1.0 (down to 0.75 under load)
    const fastDpr = Math.min(safeDpr, 1.0) * clampedScale;
    return {
      tier: 'fast',
      pixelRatio: Math.max(0.65, Number(fastDpr.toFixed(2))),
      antialias: false,
      shadows: false,
      softShadows: false,
      transmission: false,
      rectAreaLights: false,
      headlightSpotLights: false,
      cabinPointLights: false,
      idleHoverBob: false,
      enableDamping: false,
      maxAnisotropy: 1,
      textureScale: 0.5,
      minFrameIntervalMs: 32, // Smooth ~30 FPS cap during live motion so touch orbiting never stalls
    };
  }

  if (tier === 'balanced') {
    const balDpr = Math.min(safeDpr, 1.5) * clampedScale;
    return {
      tier: 'balanced',
      pixelRatio: Math.max(0.85, Number(balDpr.toFixed(2))),
      antialias: true,
      shadows: true,
      softShadows: false,
      transmission: false,
      rectAreaLights: !weakMobile,
      headlightSpotLights: false,
      cabinPointLights: true,
      idleHoverBob: false,
      enableDamping: true,
      maxAnisotropy: 4,
      textureScale: weakMobile ? 0.5 : 1,
      minFrameIntervalMs: 0,
    };
  }

  // Ultra (High-end desktop GPUs)
  const ultraDpr = Math.min(safeDpr, 2.0) * clampedScale;
  return {
    tier: 'ultra',
    pixelRatio: Math.max(1.0, Number(ultraDpr.toFixed(2))),
    antialias: true,
    shadows: true,
    softShadows: true,
    transmission: true,
    rectAreaLights: true,
    headlightSpotLights: true,
    cabinPointLights: true,
    idleHoverBob: true,
    enableDamping: true,
    maxAnisotropy: 8,
    textureScale: 1,
    minFrameIntervalMs: 0,
  };
}

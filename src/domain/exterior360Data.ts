import type { StudioEnvironmentId } from './accentSpecs';
import type { InteractivePartId } from './interactiveComponents';

export interface Exterior360Hotspot {
  id: string;
  label: string;
  sublabel: string;
  /** Normalized horizontal coordinate inside the 16:9 image frame (0-100%) */
  xPct: number;
  /** Normalized vertical coordinate inside the 16:9 image frame (0-100%) */
  yPct: number;
  action: 'open-engine-3d' | 'inspect-part';
  partId?: InteractivePartId;
}

export interface Exterior360Frame {
  index: number;
  angleDeg: number;
  id: string;
  label: string;
  shortLabel: string;
  src: string;
  mirrorX?: boolean;
  hotspots: Exterior360Hotspot[];
}

export const EXTERIOR_360_FRAMES: readonly Exterior360Frame[] = [
  {
    index: 0,
    angleDeg: 0,
    id: 'front',
    label: 'Front Elevation',
    shortLabel: 'Front',
    src: '/src/assets/images/accent_front_view_1797024206343.jpg',
    hotspots: [
      {
        id: 'front-engine',
        label: '1.6L Engine Bay',
        sublabel: 'Open 3D',
        xPct: 50,
        yPct: 48,
        action: 'open-engine-3d',
      },
      {
        id: 'front-grille',
        label: 'Front Fascia & Grille',
        sublabel: 'OEM Specs',
        xPct: 50,
        yPct: 65,
        action: 'inspect-part',
        partId: 'front-bumper',
      },
    ],
  },
  {
    index: 1,
    angleDeg: 45,
    id: 'front-left',
    label: 'Front-Left 3/4',
    shortLabel: 'Front 3/4',
    src: '/src/assets/images/accent_2022_studio_preview_1796898940001.jpg',
    hotspots: [
      {
        id: 'fl-engine',
        label: '1.6L Engine Bay',
        sublabel: 'Open 3D',
        xPct: 33,
        yPct: 47,
        action: 'open-engine-3d',
      },
      {
        id: 'fl-wheel',
        label: '16" Turbine Alloy',
        sublabel: 'Wheel & Brake',
        xPct: 50,
        yPct: 70,
        action: 'inspect-part',
        partId: 'wheel-brake-assembly',
      },
      {
        id: 'fl-bumper',
        label: 'Front Bumper',
        sublabel: 'OEM Specs',
        xPct: 24,
        yPct: 63,
        action: 'inspect-part',
        partId: 'front-bumper',
      },
    ],
  },
  {
    index: 2,
    angleDeg: 90,
    id: 'side-left',
    label: 'Left Profile',
    shortLabel: 'Side',
    src: '/src/assets/images/accent_side_left_1797024208839.jpg',
    hotspots: [
      {
        id: 'sl-engine',
        label: '1.6L Engine Bay',
        sublabel: 'Open 3D',
        xPct: 23,
        yPct: 49,
        action: 'open-engine-3d',
      },
      {
        id: 'sl-wheel',
        label: '16" Turbine Alloy',
        sublabel: 'Wheel & Brake',
        xPct: 24,
        yPct: 68,
        action: 'inspect-part',
        partId: 'wheel-brake-assembly',
      },
    ],
  },
  {
    index: 3,
    angleDeg: 135,
    id: 'rear-left',
    label: 'Rear-Left 3/4',
    shortLabel: 'Rear 3/4',
    src: '/src/assets/images/accent_rear_right_1797024211890.jpg',
    hotspots: [
      {
        id: 'rl-wheel',
        label: '16" Turbine Alloy',
        sublabel: 'Wheel & Brake',
        xPct: 52,
        yPct: 69,
        action: 'inspect-part',
        partId: 'wheel-brake-assembly',
      },
      {
        id: 'rl-bumper',
        label: 'Rear Bumper & Diffuser',
        sublabel: 'OEM Specs',
        xPct: 76,
        yPct: 62,
        action: 'inspect-part',
        partId: 'rear-bumper',
      },
    ],
  },
  {
    index: 4,
    angleDeg: 180,
    id: 'rear',
    label: 'Rear Elevation',
    shortLabel: 'Rear',
    src: '/src/assets/images/accent_rear_view_1797024210385.jpg',
    hotspots: [
      {
        id: 'rear-bumper',
        label: 'Rear Bumper & Diffuser',
        sublabel: 'OEM Specs',
        xPct: 50,
        yPct: 68,
        action: 'inspect-part',
        partId: 'rear-bumper',
      },
    ],
  },
  {
    index: 5,
    angleDeg: 225,
    id: 'rear-right',
    label: 'Rear-Right 3/4',
    shortLabel: 'Rear R',
    src: '/src/assets/images/accent_rear_right_1797024211890.jpg',
    mirrorX: true,
    hotspots: [
      {
        id: 'rr-wheel',
        label: '16" Turbine Alloy',
        sublabel: 'Wheel & Brake',
        xPct: 48,
        yPct: 69,
        action: 'inspect-part',
        partId: 'wheel-brake-assembly',
      },
      {
        id: 'rr-bumper',
        label: 'Rear Bumper & Diffuser',
        sublabel: 'OEM Specs',
        xPct: 24,
        yPct: 62,
        action: 'inspect-part',
        partId: 'rear-bumper',
      },
    ],
  },
  {
    index: 6,
    angleDeg: 270,
    id: 'side-right',
    label: 'Right Profile',
    shortLabel: 'Side R',
    src: '/src/assets/images/accent_side_left_1797024208839.jpg',
    mirrorX: true,
    hotspots: [
      {
        id: 'sr-engine',
        label: '1.6L Engine Bay',
        sublabel: 'Open 3D',
        xPct: 77,
        yPct: 49,
        action: 'open-engine-3d',
      },
      {
        id: 'sr-wheel',
        label: '16" Turbine Alloy',
        sublabel: 'Wheel & Brake',
        xPct: 76,
        yPct: 68,
        action: 'inspect-part',
        partId: 'wheel-brake-assembly',
      },
    ],
  },
  {
    index: 7,
    angleDeg: 315,
    id: 'front-right',
    label: 'Front-Right 3/4',
    shortLabel: 'Front R',
    src: '/src/assets/images/accent_2022_studio_preview_1796898940001.jpg',
    mirrorX: true,
    hotspots: [
      {
        id: 'fr-engine',
        label: '1.6L Engine Bay',
        sublabel: 'Open 3D',
        xPct: 67,
        yPct: 47,
        action: 'open-engine-3d',
      },
      {
        id: 'fr-wheel',
        label: '16" Turbine Alloy',
        sublabel: 'Wheel & Brake',
        xPct: 50,
        yPct: 70,
        action: 'inspect-part',
        partId: 'wheel-brake-assembly',
      },
      {
        id: 'fr-bumper',
        label: 'Front Bumper',
        sublabel: 'OEM Specs',
        xPct: 76,
        yPct: 63,
        action: 'inspect-part',
        partId: 'front-bumper',
      },
    ],
  },
];

export const QUICK_ANGLE_STOPS: ReadonlyArray<{ frameIndex: number; label: string }> = [
  { frameIndex: 0, label: 'Front' },
  { frameIndex: 1, label: '3/4' },
  { frameIndex: 2, label: 'Side' },
  { frameIndex: 3, label: 'Rear 3/4' },
  { frameIndex: 4, label: 'Rear' },
];

export function computeStudioImageFilter(
  paintId: string,
  environmentId: StudioEnvironmentId,
  headlightsOn: boolean,
): { filter: string; tintOverlay: string | null } {
  const envMod =
    environmentId === 'daylight'
      ? { b: 1.07, c: 1.02, s: 1.0 }
      : environmentId === 'dusk'
        ? { b: 0.93, c: 1.08, s: 1.06 }
        : { b: 1.0, c: 1.0, s: 1.0 };

  const lightBoost = headlightsOn ? 1.02 : 0.98;

  switch (paintId) {
    case 'frost-white-pearl':
      return {
        filter: `brightness(${(1.12 * envMod.b * lightBoost).toFixed(3)}) contrast(${(1.04 * envMod.c).toFixed(3)}) saturate(${(0.86 * envMod.s).toFixed(3)})`,
        tintOverlay: null,
      };
    case 'urban-gray':
      return {
        filter: `brightness(${(0.84 * envMod.b * lightBoost).toFixed(3)}) contrast(${(1.13 * envMod.c).toFixed(3)}) saturate(${(0.92 * envMod.s).toFixed(3)})`,
        tintOverlay: null,
      };
    case 'absolute-black':
      return {
        filter: `brightness(${(0.66 * envMod.b * lightBoost).toFixed(3)}) contrast(${(1.32 * envMod.c).toFixed(3)}) saturate(${(0.84 * envMod.s).toFixed(3)})`,
        tintOverlay: null,
      };
    case 'admiral-blue':
      return {
        filter: `brightness(${(0.88 * envMod.b * lightBoost).toFixed(3)}) contrast(${(1.12 * envMod.c).toFixed(3)}) sepia(0.24) hue-rotate(184deg) saturate(${(1.62 * envMod.s).toFixed(3)})`,
        tintOverlay: 'radial-gradient(ellipse at 50% 56%, rgba(18,54,108,0.16), transparent 68%)',
      };
    case 'pomegranate-red':
      return {
        filter: `brightness(${(0.9 * envMod.b * lightBoost).toFixed(3)}) contrast(${(1.12 * envMod.c).toFixed(3)}) sepia(0.32) hue-rotate(312deg) saturate(${(1.88 * envMod.s).toFixed(3)})`,
        tintOverlay: 'radial-gradient(ellipse at 50% 56%, rgba(126,23,34,0.16), transparent 68%)',
      };
    case 'olympus-silver':
    default:
      return {
        filter: `brightness(${(1.0 * envMod.b * lightBoost).toFixed(3)}) contrast(${(1.0 * envMod.c).toFixed(3)}) saturate(${(1.0 * envMod.s).toFixed(3)})`,
        tintOverlay: null,
      };
  }
}

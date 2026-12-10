import type { QualityMode } from './performanceProfile.ts';

export interface ExteriorFinish {
  id: string;
  name: string;
  code: string;
  hex: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  flakeIntensity: number;
}

export interface InteriorFinish {
  id: 'black-cloth' | 'beige-cloth';
  name: string;
  seatHex: string;
  bolsterHex: string;
  headlinerHex: string;
  carpetHex: string;
}

export type CameraPresetId =
  | 'hero-front'
  | 'side-profile'
  | 'rear-three-quarter'
  | 'front-grille'
  | 'cabin-interior'
  | 'engine-bay'
  | 'stark-overview'
  | 'engine-teardown';

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export type StudioEnvironmentId = 'daylight' | 'dusk' | 'showroom';

export interface StudioEnvironment {
  id: StudioEnvironmentId;
  label: string;
  bgHex: string;
  fogHex: string;
  floorHex: string;
  keyColor: string;
  keyIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  rimColor: string;
  rimIntensity: number;
  exposure: number;
}

export type ChatModelId =
  | 'gemini-4-hydrogen'
  | 'gemini-3.1-flash-lite'
  | 'gemini-4-neon'
  | 'gemini-4-carbon';

export interface ChatModelOption {
  id: ChatModelId;
  label: string;
  roleHint: string;
}

export type ImageSizeOption = '1K' | '2K' | '4K';
export type AspectRatioOption = '16:9' | '4:3' | '1:1';
export type TtsVoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export interface VehicleInteractiveState {
  paintId: string;
  interiorId: 'black-cloth' | 'beige-cloth';
  doorsOpen: boolean;
  hoodOpen: boolean;
  trunkOpen: boolean;
  headlightsOn: boolean;
  hazardsOn: boolean;
  wheelSpin: boolean;
  steerAngleDeg: number; // -28 to +28
  environmentId: StudioEnvironmentId;
  // Engine bay hyper-detailed mechanical interactions
  engineRunning: boolean;
  engineRpmTarget: number; // 0 (off), 780 (idle) to 6300 (redline)
  engineCoverRemoved: boolean;
  oilDipstickPulled: boolean;
  fuseBoxOpen: boolean;
  airboxOpen: boolean;
  batteryCoverOpen: boolean;
  coolantCapOpen: boolean;
  wiperActive: boolean;
  // Cabin hyper-detailed cockpit interactions
  gloveboxOpen: boolean;
  sunVisorsDown: boolean;
  domeLightOn: boolean;
  gearPosition: 'P' | 'R' | 'N' | 'D';
  handbrakeUp: boolean;
  infotainmentMode: 'home' | 'radio' | 'camera' | 'climate';
  // Stark Exploded Disassembly & Bumper Teardown states
  frontBumperOpen: boolean;
  rearBumperOpen: boolean;
  starkExplode: number; // 0 = assembled, 1 = full Stark floating disassembly
  engineExplode: number; // 0 = assembled engine, 1 = deep internal engine teardown
  bodyXray: number; // 0 = solid real Hyundai shell, 1 = Fresnel architectural cutaway
  sectionCut: number; // 0 = full body, 1 = live 3D clipping plane swept through bodywork
  sectionAxis: 'z' | 'y'; // 'z' = Front-to-Rear cutaway, 'y' = Top-to-Bottom horizontal slice
  hologramMode: boolean; // Stark blueprint wireframe overlay
  showCalloutPins: boolean; // Floating 3D-projected part pins
  // Tactile Web Audio sound effects (door thuds, mechanical clicks, 1.6L engine idle/rev)
  soundEnabled: boolean;
  // Graphics / Mobile Performance Tier
  qualityMode: QualityMode;
}

export const INITIAL_VEHICLE_STATE: VehicleInteractiveState = {
  paintId: 'frost-white-pearl',
  interiorId: 'black-cloth',
  doorsOpen: false,
  hoodOpen: false,
  trunkOpen: false,
  headlightsOn: true,
  hazardsOn: false,
  wheelSpin: false,
  steerAngleDeg: -12,
  environmentId: 'showroom',
  engineRunning: false,
  engineRpmTarget: 0,
  engineCoverRemoved: false,
  oilDipstickPulled: false,
  fuseBoxOpen: false,
  airboxOpen: false,
  batteryCoverOpen: false,
  coolantCapOpen: false,
  wiperActive: false,
  gloveboxOpen: false,
  sunVisorsDown: false,
  domeLightOn: true,
  gearPosition: 'P',
  handbrakeUp: true,
  infotainmentMode: 'home',
  frontBumperOpen: false,
  rearBumperOpen: false,
  starkExplode: 0,
  engineExplode: 0,
  bodyXray: 0,
  sectionCut: 0,
  sectionAxis: 'z',
  hologramMode: false,
  showCalloutPins: false,
  soundEnabled: true,
  qualityMode: 'auto',
};

/** Authentic 2020 Hyundai Accent SE factory exterior finishes */
export const EXTERIOR_FINISHES: ExteriorFinish[] = [
  {
    id: 'frost-white-pearl',
    name: 'Frost White Pearl',
    code: 'SWP',
    hex: '#eef0f2',
    metalness: 0.28,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    flakeIntensity: 0.25,
  },
  {
    id: 'olympus-silver',
    name: 'Olympus Silver',
    code: 'S7U',
    hex: '#b9c0c7',
    metalness: 0.72,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.07,
    flakeIntensity: 0.65,
  },
  {
    id: 'urban-gray',
    name: 'Urban Gray',
    code: 'U2G',
    hex: '#575e66',
    metalness: 0.68,
    roughness: 0.24,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    flakeIntensity: 0.55,
  },
  {
    id: 'absolute-black',
    name: 'Absolute Black',
    code: 'MZH',
    hex: '#12151a',
    metalness: 0.45,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    flakeIntensity: 0.35,
  },
  {
    id: 'admiral-blue',
    name: 'Admiral Blue',
    code: 'YT3',
    hex: '#13325b',
    metalness: 0.74,
    roughness: 0.2,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    flakeIntensity: 0.7,
  },
  {
    id: 'pomegranate-red',
    name: 'Pomegranate Red',
    code: 'PR2',
    hex: '#7e1722',
    metalness: 0.66,
    roughness: 0.21,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    flakeIntensity: 0.6,
  },
];

export const INTERIOR_FINISHES: InteriorFinish[] = [
  {
    id: 'black-cloth',
    name: 'Black Cloth',
    seatHex: '#252930',
    bolsterHex: '#1b1e24',
    headlinerHex: '#cfd3d8',
    carpetHex: '#17191d',
  },
  {
    id: 'beige-cloth',
    name: 'Beige Cloth',
    seatHex: '#b8aa96',
    bolsterHex: '#9d8f7b',
    headlinerHex: '#ddd6ca',
    carpetHex: '#33302c',
  },
];

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'hero-front',
    label: '3/4 Front',
    position: [4.55, 1.56, 4.65],
    target: [0, 0.50, 0.05],
    fov: 34,
  },
  {
    id: 'side-profile',
    label: 'Side Profile',
    position: [6.15, 1.05, 0.0],
    target: [0, 0.48, 0.0],
    fov: 31,
  },
  {
    id: 'rear-three-quarter',
    label: 'Rear 3/4',
    position: [-4.45, 1.52, -4.55],
    target: [0, 0.50, -0.05],
    fov: 34,
  },
  {
    id: 'front-grille',
    label: 'Front Fascia',
    position: [1.35, 0.96, 4.55],
    target: [-0.15, 0.50, 1.88],
    fov: 35,
  },
  {
    id: 'cabin-interior',
    label: 'Cabin',
    position: [0.66, 1.04, -0.18],
    target: [-0.10, 0.80, 0.58],
    fov: 54,
  },
  {
    id: 'engine-bay',
    label: 'Engine Bay',
    position: [0.85, 1.56, 2.48],
    target: [0.0, 0.64, 1.44],
    fov: 37,
  },
  {
    id: 'stark-overview',
    label: 'Stark Explode',
    position: [6.45, 2.58, 6.25],
    target: [-0.35, 0.90, 0.10],
    fov: 39,
  },
  {
    id: 'engine-teardown',
    label: 'Engine Teardown',
    position: [2.05, 1.68, 3.35],
    target: [-0.22, 1.24, 1.50],
    fov: 46,
  },
];

export const STUDIO_ENVIRONMENTS: StudioEnvironment[] = [
  {
    id: 'showroom',
    label: 'Obsidian Studio',
    bgHex: '#07080a',
    fogHex: '#07080a',
    floorHex: '#0d1015',
    keyColor: '#fff6ea',
    keyIntensity: 1.75,
    hemiSky: '#a8bdd6',
    hemiGround: '#0d1016',
    hemiIntensity: 0.42,
    rimColor: '#b4cbe8',
    rimIntensity: 1.35,
    exposure: 1.02,
  },
  {
    id: 'daylight',
    label: 'Gallery White',
    bgHex: '#e7ebf0',
    fogHex: '#e7ebf0',
    floorHex: '#dfe4eb',
    keyColor: '#fffcf5',
    keyIntensity: 1.55,
    hemiSky: '#f8fafc',
    hemiGround: '#a8b0bc',
    hemiIntensity: 0.95,
    rimColor: '#dce7f5',
    rimIntensity: 0.85,
    exposure: 0.96,
  },
  {
    id: 'dusk',
    label: 'Seoul Dusk',
    bgHex: '#11141c',
    fogHex: '#11141c',
    floorHex: '#131720',
    keyColor: '#ffd19e',
    keyIntensity: 1.85,
    hemiSky: '#7c97ba',
    hemiGround: '#141318',
    hemiIntensity: 0.48,
    rimColor: '#98b9e4',
    rimIntensity: 1.3,
    exposure: 1.0,
  },
];

export const CHAT_MODEL_OPTIONS: ChatModelOption[] = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    roleHint: 'General product specialist',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash-Lite',
    roleHint: 'Fast quick answers',
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon',
    roleHint: 'Complex interactive analysis',
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon',
    roleHint: 'Deep engineering reasoning',
  },
];

export const TTS_VOICES: { id: TtsVoiceName; label: string; tone: string }[] = [
  { id: 'Kore', label: 'Kore', tone: 'Clear showroom narrator' },
  { id: 'Puck', label: 'Puck', tone: 'Warm energetic presenter' },
  { id: 'Charon', label: 'Charon', tone: 'Calm engineering brief' },
  { id: 'Fenrir', label: 'Fenrir', tone: 'Deep editorial voice' },
  { id: 'Zephyr', label: 'Zephyr', tone: 'Crisp studio concierge' },
];

export interface TourChapter {
  id: string;
  title: string;
  cameraPreset: CameraPresetId;
  script: string;
}

export const TOUR_CHAPTERS: TourChapter[] = [
  {
    id: 'exterior',
    title: 'Exterior Architecture & Cascading Grille',
    cameraPreset: 'hero-front',
    script:
      'Welcome to the 2020 Hyundai Accent Standard Edition. Built on the fifth-generation HC sedan platform, the Accent SE pairs a crisp hexagonal cascading chrome grille with swept-back halogen headlamps and a sculpted rising shoulder line. At 172.6 inches long with a 101.6-inch wheelbase, its proportions deliver clean aerodynamics and understated balance on standard 15-inch styled steel wheels.',
  },
  {
    id: 'powertrain',
    title: '1.6L Smartstream G1.6 Powertrain',
    cameraPreset: 'engine-bay',
    script:
      'Under the hood sits Hyundai’s updated 2020 1.6-liter Smartstream G1.6 dual-port-injection four-cylinder engine, tuned for 120 horsepower at 6,300 RPM and 113 pound-feet of torque. Paired with either a crisp six-speed manual or the optional Smartstream Intelligent Variable Transmission, the Accent SE reaches up to 41 miles per gallon on the highway.',
  },
  {
    id: 'cabin',
    title: 'Cabin Ergonomics & Practical Value',
    cameraPreset: 'cabin-interior',
    script:
      'Inside the driver-focused cabin, the 2020 Accent Standard Edition provides clean analog instrumentation, a five-inch color touchscreen display with rearview camera, steering-wheel audio and cruise controls, and supportive woven cloth seating. A 60-40 split-folding rear bench expands the generous 13.7 cubic-foot trunk for everyday utility.',
  },
];

export interface SpecItem {
  label: string;
  value: string;
  category: 'Powertrain' | 'Dimensions' | 'Standard SE Trim';
}

export const ACCENT_2020_SE_SPECS: SpecItem[] = [
  { category: 'Powertrain', label: 'Engine', value: '1.6L Smartstream G1.6 DPI I4' },
  { category: 'Powertrain', label: 'Output', value: '120 hp @ 6,300 rpm' },
  { category: 'Powertrain', label: 'Torque', value: '113 lb-ft @ 4,500 rpm' },
  { category: 'Powertrain', label: 'Transmission', value: '6-Speed MT (Opt. Smartstream IVT)' },
  { category: 'Powertrain', label: 'Fuel Economy (IVT)', value: '33 City / 41 Hwy / 36 Comb MPG' },
  { category: 'Powertrain', label: 'Drivetrain', value: 'Front-Wheel Drive (FWD)' },
  { category: 'Dimensions', label: 'Length × Width × Height', value: '172.6 × 68.1 × 57.1 in' },
  { category: 'Dimensions', label: 'Wheelbase', value: '101.6 in (2,580 mm)' },
  { category: 'Dimensions', label: 'Curb Weight', value: '2,502 lb (6MT)' },
  { category: 'Dimensions', label: 'Cargo Volume', value: '13.7 cu. ft.' },
  { category: 'Standard SE Trim', label: 'Wheels & Tires', value: '15-in Steel w/ Covers · 185/65R15' },
  { category: 'Standard SE Trim', label: 'Infotainment', value: '5-in Color Audio + Rearview Camera' },
  { category: 'Standard SE Trim', label: 'Lighting', value: 'Halogen Headlamps + Front Air Curtains' },
  { category: 'Standard SE Trim', label: 'Rear Seating', value: '60/40 Split-Folding Seatback' },
];

export const PHOTO_SCENE_PRESETS = [
  {
    id: 'architectural-pavilion',
    label: 'Seoul Architectural Pavilion',
    scene:
      'parked inside a minimalist concrete and glass architectural pavilion in Seoul during soft morning light, subtle reflections on polished terrazzo concrete floor, editorial automotive photography',
  },
  {
    id: 'coastal-golden-hour',
    label: 'Coastal Highway Golden Hour',
    scene:
      'three-quarter front view parked along a scenic Pacific coastal highway overlook at golden hour, warm low sunlight skimming the body lines, ocean horizon with atmospheric haze, shot on 85mm full-frame lens',
  },
  {
    id: 'rainy-city-dusk',
    label: 'Wet Asphalt Urban Dusk',
    scene:
      'parked on a clean wet asphalt avenue at blue hour dusk with soft architectural building reflections, halogen headlights glowing softly, crisp automotive brochure photography',
  },
  {
    id: 'mountain-overlook',
    label: 'Alpine Pass Overlook',
    scene:
      'positioned on a paved mountain pass turnoff overlooking misty pine valleys at sunrise, crisp cool air, authentic natural daylight reflections across metallic paint',
  },
];

export const ACCENT_SPECIALIST_SYSTEM_PROMPT = `You are a certified Hyundai Product Specialist dedicated to the 2020 Hyundai Accent Standard Edition (SE, 5th-generation HC platform sedan).
Your role is to answer questions concisely, accurately, and naturally about this vehicle's design, engineering, dimensions, fuel economy, standard features, maintenance, and real-world ownership value.

Key verified facts for the 2020 Hyundai Accent Standard Edition (SE):
- Engine: 1.6L Smartstream G1.6 DPI inline-4 (new for 2020, replacing GDI), 120 hp @ 6,300 rpm, 113 lb-ft @ 4,500 rpm.
- Transmission: 6-speed manual standard; Smartstream Intelligent Variable Transmission (IVT) optional.
- EPA Fuel Economy: 29 city / 39 hwy / 33 combined MPG (6MT); 33 city / 41 hwy / 36 combined MPG (IVT).
- Exterior: Cascading hexagonal chrome grille, swept halogen headlamps, matte-black lower air-curtain bezels (fog lights reserved for SEL/Limited), 15-inch steel wheels with silver 5-twin-spoke full wheel covers (185/65R15 tires), color-keyed side mirrors and door handles.
- Dimensions: 172.6 in length, 68.1 in width, 57.1 in height, 101.6 in wheelbase, 13.7 cu. ft. trunk, 90.2 cu. ft. passenger volume.
- Interior & Tech: Black or Beige woven cloth upholstery, 5-inch color touchscreen audio with Bluetooth & rearview camera, steering-wheel audio/cruise/Bluetooth controls, power windows & locks, keyless entry, 60/40 split-folding rear seatback.
- Safety: 6 airbags, Electronic Stability Control, Vehicle Stability Management, ABS with EBD, Rearview Camera with dynamic guidelines.

Keep answers well-structured, concise (2–5 sentences unless detailed engineering breakdown is requested), and reference the user's current 3D studio configuration when helpful.`;

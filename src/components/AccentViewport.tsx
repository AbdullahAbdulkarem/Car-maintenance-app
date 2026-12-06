import { DragEvent, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
  CAMERA_PRESETS,
  CameraPresetId,
  VehicleInteractiveState,
} from '../domain/accentSpecs';
import { CustomModelSummary, CustomPartInfo } from '../domain/customModelLogic';
import {
  INTERACTIVE_PARTS_CATALOG,
  InteractivePartId,
} from '../domain/interactiveComponents';
import {
  HardwareProbeInput,
  PerformanceProfile,
  QualityMode,
  ResolvedQualityTier,
  resolvePerformanceProfile,
} from '../domain/performanceProfile';
import {
  dampValue,
  getExteriorFinish,
  getInteriorFinish,
  getStudioEnvironment,
} from '../domain/studioLogic';
import { AccentModelHandle, buildAccent2020Model } from '../three/buildAccentModel';
import { createCarTextureBundle } from '../three/carTextures';
import { CustomGlbHandle, CustomGlbSource, loadCustomGlbModel } from '../three/customGlbLoader';

interface AccentViewportProps {
  vehicleState: VehicleInteractiveState;
  activeCameraPreset: CameraPresetId;
  cameraTriggerNonce: number;
  customModelSource: CustomGlbSource | null;
  isolatedCustomMeshKey: string | null;
  hiddenCustomMeshKeys: Set<string>;
  focusCustomMeshReq: { meshKey: string; nonce: number } | null;
  selectedPartId: InteractivePartId | null;
  onInteractPart: (partId: InteractivePartId) => void;
  onSelectCustomPart: (part: CustomPartInfo) => void;
  onClearSelectedPart: () => void;
  onResolvedQualityChange?: (tier: ResolvedQualityTier) => void;
  onCustomModelLoaded?: (summary: CustomModelSummary) => void;
  onCustomModelError?: (message: string) => void;
  onDropGlbFile?: (file: File) => void;
}

const MAX_CALLOUT_PINS = 6;
const _desiredCamPos = new THREE.Vector3();
const _desiredTarget = new THREE.Vector3();
const _currOffset = new THREE.Vector3();
const _destOffset = new THREE.Vector3();
const _currSph = new THREE.Spherical();
const _destSph = new THREE.Spherical();
const _projVec = new THREE.Vector3();

function isObjectVisibleInTree(obj: THREE.Object3D): boolean {
  let curr: THREE.Object3D | null = obj;
  while (curr) {
    if (!curr.visible) return false;
    curr = curr.parent;
  }
  return true;
}

function probeHardwareCapabilities(): HardwareProbeInput {
  let gpuRenderer = '';
  let isSoftwareGl = false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) {
      isSoftwareGl = true;
    } else {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      gpuRenderer = String(gl.getParameter(param) ?? '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuRenderer);
    }
  } catch {
    isSoftwareGl = true;
  }

  const nav = navigator as Navigator & { deviceMemory?: number };
  const coarsePointer =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;

  return {
    isSoftwareGl,
    gpuRenderer,
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
    coarsePointer,
    hardwareConcurrency: typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4,
    deviceMemoryGb: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
    devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    viewportWidth: typeof window !== 'undefined' ? window.innerWidth : 1280,
  };
}

export function AccentViewport({
  vehicleState,
  activeCameraPreset,
  cameraTriggerNonce,
  customModelSource,
  isolatedCustomMeshKey,
  hiddenCustomMeshKeys,
  focusCustomMeshReq,
  selectedPartId,
  onInteractPart,
  onSelectCustomPart,
  onClearSelectedPart,
  onResolvedQualityChange,
  onCustomModelLoaded,
  onCustomModelError,
  onDropGlbFile,
}: AccentViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const pinContainerRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const pinLabelRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const pinCostRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const pinPartIdsRef = useRef<Array<InteractivePartId | null>>(Array(MAX_CALLOUT_PINS).fill(null));

  const stateRef = useRef<VehicleInteractiveState>(vehicleState);
  const selectedPartIdRef = useRef<InteractivePartId | null>(selectedPartId);
  const onInteractPartRef = useRef(onInteractPart);
  const onSelectCustomPartRef = useRef(onSelectCustomPart);
  const onClearSelectedPartRef = useRef(onClearSelectedPart);
  const onResolvedQualityChangeRef = useRef(onResolvedQualityChange);
  const onCustomModelLoadedRef = useRef(onCustomModelLoaded);
  const onCustomModelErrorRef = useRef(onCustomModelError);

  const requestRenderRef = useRef<() => void>(() => {});
  const applyEnvRef = useRef<(envId: string) => void>(() => {});
  const applyMaterialsRef = useRef<(state: VehicleInteractiveState) => void>(() => {});
  const applyQualityModeRef = useRef<(mode: QualityMode) => void>(() => {});
  const applyHologramRef = useRef<(enabled: boolean) => void>(() => {});
  const startCameraTransitionRef = useRef<(presetId: CameraPresetId) => void>(() => {});
  const loadCustomSourceRef = useRef<(source: CustomGlbSource | null) => void>(() => {});
  const syncCustomVisibilityRef = useRef<
    (isolatedKey: string | null, hiddenKeys: Set<string>) => void
  >(() => {});
  const focusCustomMeshRef = useRef<(meshKey: string) => void>(() => {});

  // Track previous visual toggles so slider drags NEVER trigger needless shader/material updates
  const prevVisualsRef = useRef({
    paintId: vehicleState.paintId,
    interiorId: vehicleState.interiorId,
    headlightsOn: vehicleState.headlightsOn,
    environmentId: vehicleState.environmentId,
    qualityMode: vehicleState.qualityMode,
    hologramMode: vehicleState.hologramMode,
  });

  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [hoveredPart, setHoveredPart] = useState<{
    name: string;
    hint: string;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    onInteractPartRef.current = onInteractPart;
    onSelectCustomPartRef.current = onSelectCustomPart;
    onClearSelectedPartRef.current = onClearSelectedPart;
    onResolvedQualityChangeRef.current = onResolvedQualityChange;
    onCustomModelLoadedRef.current = onCustomModelLoaded;
    onCustomModelErrorRef.current = onCustomModelError;
  }, [
    onInteractPart,
    onSelectCustomPart,
    onClearSelectedPart,
    onResolvedQualityChange,
    onCustomModelLoaded,
    onCustomModelError,
  ]);

  useEffect(() => {
    selectedPartIdRef.current = selectedPartId;
    requestRenderRef.current();
  }, [selectedPartId]);

  useEffect(() => {
    stateRef.current = vehicleState;
    const prev = prevVisualsRef.current;

    if (
      prev.paintId !== vehicleState.paintId ||
      prev.interiorId !== vehicleState.interiorId ||
      prev.headlightsOn !== vehicleState.headlightsOn
    ) {
      prev.paintId = vehicleState.paintId;
      prev.interiorId = vehicleState.interiorId;
      prev.headlightsOn = vehicleState.headlightsOn;
      applyMaterialsRef.current(vehicleState);
    }

    if (prev.environmentId !== vehicleState.environmentId) {
      prev.environmentId = vehicleState.environmentId;
      applyEnvRef.current(vehicleState.environmentId);
    }

    if (prev.qualityMode !== vehicleState.qualityMode) {
      prev.qualityMode = vehicleState.qualityMode;
      applyQualityModeRef.current(vehicleState.qualityMode);
    }

    if (prev.hologramMode !== vehicleState.hologramMode) {
      prev.hologramMode = vehicleState.hologramMode;
      applyHologramRef.current(vehicleState.hologramMode);
    }

    requestRenderRef.current();
  }, [vehicleState]);

  useEffect(() => {
    startCameraTransitionRef.current(activeCameraPreset);
  }, [activeCameraPreset, cameraTriggerNonce]);

  useEffect(() => {
    loadCustomSourceRef.current(customModelSource);
  }, [customModelSource]);

  useEffect(() => {
    syncCustomVisibilityRef.current(isolatedCustomMeshKey, hiddenCustomMeshKeys);
  }, [isolatedCustomMeshKey, hiddenCustomMeshKeys]);

  useEffect(() => {
    if (focusCustomMeshReq) {
      focusCustomMeshRef.current(focusCustomMeshReq.meshKey);
    }
  }, [focusCustomMeshReq]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const hardwareProbe = probeHardwareCapabilities();
    const isSoftwareGl = hardwareProbe.isSoftwareGl;
    let emergencyScale = 1.0;
    let activeProfile: PerformanceProfile = resolvePerformanceProfile(
      stateRef.current.qualityMode,
      hardwareProbe,
      emergencyScale,
    );
    onResolvedQualityChangeRef.current?.(activeProfile.tier);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: activeProfile.antialias,
        powerPreference: activeProfile.tier === 'fast' ? 'low-power' : 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = getStudioEnvironment(stateRef.current.environmentId).exposure;
    renderer.setPixelRatio(activeProfile.pixelRatio);
    renderer.shadowMap.enabled = activeProfile.shadows;
    renderer.shadowMap.type = activeProfile.softShadows
      ? THREE.PCFSoftShadowMap
      : THREE.PCFShadowMap;

    const initW = Math.max(container.clientWidth, 1);
    const initH = Math.max(container.clientHeight, 1);
    renderer.setSize(initW, initH);

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    canvas.setAttribute('data-testid', 'accent-3d-canvas');
    container.appendChild(canvas);

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      setWebglUnavailable(true);
    };
    const handleContextRestored = () => {
      setWebglUnavailable(false);
      requestRender();
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    // Procedural Textures (scaled down 4x in VRAM on weak Android/mobile GPUs)
    const maxAniso = Math.min(
      activeProfile.maxAnisotropy,
      renderer.capabilities.getMaxAnisotropy(),
    );
    const textures = createCarTextureBundle(maxAniso, activeProfile.textureScale);

    // Scene & Automotive Light-Tunnel Environment Map
    const scene = new THREE.Scene();
    const initialEnv = getStudioEnvironment(stateRef.current.environmentId);
    scene.background = new THREE.Color(initialEnv.bgHex);
    scene.fog = new THREE.FogExp2(initialEnv.fogHex, 0.038);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();
    const envTargetDark = pmremGenerator.fromEquirectangular(textures.studioEnvMap);
    const envTargetDaylight = pmremGenerator.fromEquirectangular(textures.studioEnvMapDaylight);
    scene.environment =
      stateRef.current.environmentId === 'daylight'
        ? envTargetDaylight.texture
        : envTargetDark.texture;
    pmremGenerator.dispose();

    // Camera & OrbitControls (portrait-responsive distance so full car fits bumper-to-bumper on mobile)
    const heroPreset = CAMERA_PRESETS[0];
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const playIntroSweep = !isSoftwareGl && !prefersReducedMotion;

    const getPortraitScale = (w: number, h: number) => {
      const aspect = w / Math.max(h, 1);
      if (aspect >= 1.0) return 1.0;
      return Math.min(2.04, Math.max(1.0, 1.08 / Math.max(0.42, aspect)));
    };

    const setResponsivePresetPos = (
      preset: (typeof CAMERA_PRESETS)[number],
      w: number,
      h: number,
      outPos: THREE.Vector3,
    ) => {
      const scale = getPortraitScale(w, h);
      const tx = preset.target[0];
      const ty = preset.target[1];
      const tz = preset.target[2];
      outPos.set(
        tx + (preset.position[0] - tx) * scale,
        ty + (preset.position[1] - ty) * (1 + (scale - 1) * 0.55),
        tz + (preset.position[2] - tz) * scale,
      );
    };

    const camera = new THREE.PerspectiveCamera(
      playIntroSweep ? 38 : heroPreset.fov,
      initW / initH,
      0.05,
      80,
    );
    const initHeroPos = new THREE.Vector3();
    setResponsivePresetPos(heroPreset, initW, initH, initHeroPos);
    if (playIntroSweep) {
      const introScale = getPortraitScale(initW, initH);
      camera.position.set(5.45 * introScale, 1.02 + (introScale - 1) * 0.45, 5.25 * introScale);
    } else {
      camera.position.copy(initHeroPos);
    }

    const controls = new OrbitControls(camera, canvas);
    controls.target.set(
      playIntroSweep ? 0.18 : heroPreset.target[0],
      heroPreset.target[1],
      playIntroSweep ? 0.22 : heroPreset.target[2],
    );
    controls.enableDamping = activeProfile.enableDamping;
    controls.dampingFactor = 0.08;
    controls.enablePan = true;
    controls.panSpeed = 0.65;
    controls.minDistance = 0.6;
    controls.maxDistance = 13.5;
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.update();

    // Lazy on-demand procedural 2020 Hyundai Accent SE internal engine & cabin rig.
    // Deferred until X-Ray, hood/doors open, engine teardown, or built-in model switch
    // so cold-start boot & mobile RAM stay ultra-lean!
    let carModel: AccentModelHandle | null = null;
    const ensureCarModel = (): AccentModelHandle => {
      if (!carModel) {
        carModel = buildAccent2020Model(
          textures,
          isSoftwareGl,
          activeProfile,
          getExteriorFinish(stateRef.current.paintId),
          getInteriorFinish(stateRef.current.interiorId),
        );
        carModel.applyHologram(stateRef.current.hologramMode);
        scene.add(carModel.root);
      }
      return carModel;
    };

    // If no bundled/custom GLB is supplied at mount, build the procedural model immediately
    if (!customModelSource) {
      ensureCarModel();
    }

    // Optional Active Custom .GLB Model Handle
    let customModel: CustomGlbHandle | null = null;
    let loadSeq = 0;

    // =========================================================================
    // ARCHITECTURAL SHOWROOM FLOOR (POLISHED MICRO-CONCRETE + FLUSH TITANIUM INLAY)
    // =========================================================================
    const studioDisposables: Array<{ dispose: () => void }> = [];

    const isInitDay = initialEnv.id === 'daylight';
    const floorMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(initialEnv.floorHex),
      map: textures.floorDiffuse,
      roughnessMap: textures.floorRoughness,
      roughness: isInitDay ? 0.64 : 0.78,
      metalness: 0.04,
      clearcoat: isSoftwareGl ? 0 : isInitDay ? 0.12 : 0.16,
      clearcoatRoughness: 0.42,
      envMapIntensity: isInitDay ? 0.36 : 0.2,
    });
    const floorGeo = new THREE.CircleGeometry(30, 56);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.y = -0.022;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);
    studioDisposables.push(floorMat, floorGeo);

    // Subtle recessed architectural turntable plinth (matte honed obsidian basalt / gallery limestone)
    const plinthGeo = new THREE.CylinderGeometry(3.15, 3.22, 0.022, 72);
    const plinthMat = new THREE.MeshPhysicalMaterial({
      color: isInitDay ? 0xd6dce4 : 0x0b0d12,
      roughness: isInitDay ? 0.56 : 0.68,
      metalness: 0.08,
      clearcoat: isSoftwareGl ? 0 : 0.15,
      clearcoatRoughness: 0.4,
      envMapIntensity: isInitDay ? 0.34 : 0.22,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -0.011;
    plinth.receiveShadow = true;
    scene.add(plinth);
    studioDisposables.push(plinthGeo, plinthMat);

    // Flush hairline brushed-titanium architectural inlay (replaces dated glowing cyan rings)
    const inlayGeo = new THREE.RingGeometry(3.148, 3.164, 96);
    inlayGeo.rotateX(-Math.PI / 2);
    const inlayMat = new THREE.MeshStandardMaterial({
      color: isInitDay ? 0x9aa4b2 : 0x2f3640,
      metalness: 0.78,
      roughness: 0.36,
      envMapIntensity: isInitDay ? 0.5 : 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const plinthInlay = new THREE.Mesh(inlayGeo, inlayMat);
    plinthInlay.position.y = 0.002;
    scene.add(plinthInlay);
    studioDisposables.push(inlayGeo, inlayMat);

    // Tight grounded radial ambient-occlusion contact shadow directly beneath chassis & 4 tires
    const shadowPlaneGeo = new THREE.PlaneGeometry(2.3, 4.9);
    shadowPlaneGeo.rotateX(-Math.PI / 2);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.84,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const contactShadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    contactShadowPlane.position.set(0, 0.004, 0.02);
    scene.add(contactShadowPlane);
    studioDisposables.push(shadowPlaneGeo, shadowPlaneMat);

    // Architectural overhead studio canopy softbox rails (high enough to stay out of portrait camera frame)
    const softboxBarGeo = new THREE.BoxGeometry(0.16, 0.028, 5.4);
    const softboxBarMat = new THREE.MeshBasicMaterial({ color: 0xf4f7fb });
    for (const sx of [-1.25, 0, 1.25]) {
      const bar = new THREE.Mesh(softboxBarGeo, softboxBarMat);
      bar.position.set(sx, 6.4, 0);
      scene.add(bar);
    }
    studioDisposables.push(softboxBarGeo, softboxBarMat);

    // =========================================================================
    // 3-POINT STUDIO LIGHTING RIG + QUALITY-GATED SOFTBOX RECT AREA LIGHTS
    // =========================================================================
    const keyLight = new THREE.DirectionalLight(initialEnv.keyColor, initialEnv.keyIntensity);
    keyLight.position.set(5.5, 7.2, 4.8);
    keyLight.castShadow = activeProfile.shadows;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 20;
    const d = 3.6;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(
      initialEnv.hemiSky,
      initialEnv.hemiGround,
      initialEnv.hemiIntensity,
    );
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(initialEnv.rimColor, initialEnv.rimIntensity * 1.15);
    rimLight.position.set(-5.2, 3.8, -5.4);
    scene.add(rimLight);

    let rectAreaInitialized = false;
    let topSoftbox: THREE.RectAreaLight | null = null;
    let sideSoftbox: THREE.RectAreaLight | null = null;

    const syncRectAreaLights = (enabled: boolean) => {
      if (enabled && !isSoftwareGl) {
        if (!rectAreaInitialized) {
          RectAreaLightUniformsLib.init();
          topSoftbox = new THREE.RectAreaLight(0xffffff, 2.3, 2.8, 5.2);
          topSoftbox.position.set(0, 3.85, 0);
          topSoftbox.lookAt(0, 0.6, 0);
          scene.add(topSoftbox);

          sideSoftbox = new THREE.RectAreaLight(0xdff0ff, 1.55, 5.0, 1.4);
          sideSoftbox.position.set(4.6, 1.8, 0.5);
          sideSoftbox.lookAt(0, 0.7, 0);
          scene.add(sideSoftbox);
          rectAreaInitialized = true;
        }
        if (topSoftbox) topSoftbox.visible = true;
        if (sideSoftbox) sideSoftbox.visible = true;
      } else {
        if (topSoftbox) topSoftbox.visible = false;
        if (sideSoftbox) sideSoftbox.visible = false;
      }
    };
    syncRectAreaLights(activeProfile.rectAreaLights);

    // Selective HDR Headlight/Taillight Bloom Composer (strictly hardware GPU Balanced/Ultra only!)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    const ensureComposer = () => {
      if (composer || isSoftwareGl) return;
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(activeProfile.pixelRatio);
      composer.setSize(Math.max(container.clientWidth, 1), Math.max(container.clientHeight, 1));
      composer.addPass(new RenderPass(scene, camera));
      // Threshold > 1.18 ensures ONLY HDR emissive headlights, DRLs, and taillights bloom softly
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(
          Math.max(1, Math.floor(container.clientWidth / 2)),
          Math.max(1, Math.floor(container.clientHeight / 2)),
        ),
        0.26,
        0.42,
        1.18,
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    };
    const shouldUseBloom = () => !isSoftwareGl && activeProfile.tier !== 'fast';
    if (shouldUseBloom()) {
      ensureComposer();
    }

    const applyResolvedProfile = (nextProfile: PerformanceProfile) => {
      activeProfile = nextProfile;
      renderer.setPixelRatio(nextProfile.pixelRatio);
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      renderer.setSize(w, h, false);
      if (shouldUseBloom()) {
        ensureComposer();
        composer?.setPixelRatio(nextProfile.pixelRatio);
        composer?.setSize(w, h);
        bloomPass?.resolution.set(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
      }

      renderer.shadowMap.enabled = nextProfile.shadows;
      renderer.shadowMap.type = nextProfile.softShadows
        ? THREE.PCFSoftShadowMap
        : THREE.PCFShadowMap;
      keyLight.castShadow = nextProfile.shadows;
      renderer.shadowMap.needsUpdate = true;

      syncRectAreaLights(nextProfile.rectAreaLights);
      controls.enableDamping = nextProfile.enableDamping;
      carModel?.applyQuality(nextProfile);
      onResolvedQualityChangeRef.current?.(nextProfile.tier);
    };

    if (!isSoftwareGl && activeProfile.tier !== 'fast') {
      renderer.compile(scene, camera);
    }

    // =========================================================================
    // CUSTOM & BUNDLED .GLB MODEL LOADER & SYNCHRONIZATION HOOKS
    // =========================================================================
    loadCustomSourceRef.current = (source: CustomGlbSource | null) => {
      const seq = ++loadSeq;
      if (!source) {
        if (customModel) {
          scene.remove(customModel.root);
          customModel.dispose();
          customModel = null;
        }
        const rig = ensureCarModel();
        rig.setEngineOnlyMode(false);
        rig.root.visible = true;
        contactShadowPlane.visible = true;
        requestRender();
        return;
      }

      loadCustomGlbModel(source, textures)
        .then((loaded) => {
          if (disposed || seq !== loadSeq) {
            loaded.dispose();
            return;
          }
          if (customModel) {
            scene.remove(customModel.root);
            customModel.dispose();
          }
          customModel = loaded;
          loaded.applyPaint(getExteriorFinish(stateRef.current.paintId));
          loaded.applyLights(stateRef.current.headlightsOn);
          if (carModel) {
            carModel.root.visible = false;
          }
          contactShadowPlane.visible = loaded.isBundledCar;
          scene.add(loaded.root);
          loaded.update(
            stateRef.current.starkExplode,
            stateRef.current.hologramMode,
            stateRef.current.bodyXray,
            1,
          );
          onCustomModelLoadedRef.current?.(loaded.summary);

          if (!loaded.isBundledCar) {
            _desiredCamPos.set(3.8, 1.85, 4.1);
            _desiredTarget.set(0, 0.72, 0);
            targetFov = 36;
            camTransitionActive = true;
          }
          requestRender();
        })
        .catch((err: unknown) => {
          if (disposed || seq !== loadSeq) return;
          const msg =
            err instanceof Error
              ? err.message
              : 'Could not parse 3D file. Make sure it is a valid .glb or .gltf model.';
          onCustomModelErrorRef.current?.(msg);
        });
    };

    syncCustomVisibilityRef.current = (isolatedKey: string | null, hiddenKeys: Set<string>) => {
      if (!customModel) return;
      for (const p of customModel.summary.parts) {
        customModel.setPartHidden(p.meshKey, hiddenKeys.has(p.meshKey));
      }
      customModel.setIsolatedPart(isolatedKey);
      requestRender();
    };

    focusCustomMeshRef.current = (meshKey: string) => {
      if (!customModel) return;
      const bounds = customModel.getPartWorldBounds(meshKey);
      if (!bounds) return;
      const dist = Math.max(1.15, bounds.radius * 3.1);
      _desiredTarget.copy(bounds.center);
      _desiredCamPos.set(
        bounds.center.x + dist * 0.78,
        Math.max(0.45, bounds.center.y + dist * 0.45),
        bounds.center.z + dist * 0.78,
      );
      targetFov = 35;
      camTransitionActive = true;
      requestRender();
    };

    // =========================================================================
    // ENVIRONMENT, MATERIAL, HOLOGRAM, QUALITY & CAMERA TRANSITION HOOKS
    // =========================================================================
    applyEnvRef.current = (envId: string) => {
      const env = getStudioEnvironment(envId);
      const isDay = envId === 'daylight';
      scene.environment = isDay ? envTargetDaylight.texture : envTargetDark.texture;
      if (scene.background instanceof THREE.Color) {
        scene.background.set(env.bgHex);
      } else {
        scene.background = new THREE.Color(env.bgHex);
      }
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.set(env.fogHex);
      }
      floorMat.color.set(env.floorHex);
      floorMat.roughness = isDay ? 0.64 : 0.78;
      floorMat.envMapIntensity = isDay ? 0.36 : 0.2;
      plinthMat.color.set(isDay ? '#d6dce4' : '#0b0d12');
      plinthMat.roughness = isDay ? 0.56 : 0.68;
      plinthMat.envMapIntensity = isDay ? 0.34 : 0.22;
      inlayMat.color.set(isDay ? '#9aa4b2' : '#2f3640');
      inlayMat.envMapIntensity = isDay ? 0.5 : 0.35;
      keyLight.color.set(env.keyColor);
      keyLight.intensity = env.keyIntensity;
      hemiLight.color.set(env.hemiSky);
      hemiLight.groundColor.set(env.hemiGround);
      hemiLight.intensity = env.hemiIntensity;
      rimLight.color.set(env.rimColor);
      rimLight.intensity = env.rimIntensity;
      renderer.toneMappingExposure = env.exposure;
    };

    applyMaterialsRef.current = (nextState: VehicleInteractiveState) => {
      const paint = getExteriorFinish(nextState.paintId);
      carModel?.applyPaint(paint);
      carModel?.applyInterior(getInteriorFinish(nextState.interiorId));
      if (customModel) {
        customModel.applyPaint(paint);
        customModel.applyLights(nextState.headlightsOn);
      }
    };

    applyHologramRef.current = (enabled: boolean) => {
      carModel?.applyHologram(enabled);
      requestRender();
    };

    applyQualityModeRef.current = (mode: QualityMode) => {
      emergencyScale = 1.0;
      slowFrameStreak = 0;
      const nextProfile = resolvePerformanceProfile(mode, hardwareProbe, emergencyScale);
      applyResolvedProfile(nextProfile);
      requestRender();
    };

    let camTransitionActive = playIntroSweep;
    let targetFov = heroPreset.fov;
    if (playIntroSweep) {
      setResponsivePresetPos(heroPreset, initW, initH, _desiredCamPos);
      _desiredTarget.set(...heroPreset.target);
    }

    startCameraTransitionRef.current = (presetId: CameraPresetId) => {
      const preset = CAMERA_PRESETS.find((p) => p.id === presetId) ?? CAMERA_PRESETS[0];
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      setResponsivePresetPos(preset, w, h, _desiredCamPos);
      _desiredTarget.set(...preset.target);
      targetFov = preset.fov;
      camTransitionActive = true;
      requestRender();
    };

    const onControlStart = () => {
      camTransitionActive = false;
    };
    const onControlChange = () => {
      controls.target.x = THREE.MathUtils.clamp(controls.target.x, -1.65, 1.65);
      controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.2, 1.85);
      controls.target.z = THREE.MathUtils.clamp(controls.target.z, -2.5, 2.5);
      requestRender();
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    // =========================================================================
    // DIRECT 3D RAYCAST INTERACTION (BUILT-IN ACCENT + CUSTOM .GLB MESHES)
    // =========================================================================
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownX = 0;
    let pointerDownY = 0;
    let isPointerDown = false;
    let lastHoverCheckMs = 0;
    let lastHoveredKey: string | null = null;

    type PickResult =
      | { kind: 'accent'; partId: InteractivePartId }
      | { kind: 'custom'; part: CustomPartInfo };

    const pickScenePart = (clientX: number, clientY: number): PickResult | null => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      if (customModel) {
        const engineOverlayActive =
          customModel.isBundledCar &&
          carModel !== null &&
          carModel.root.visible &&
          (stateRef.current.bodyXray > 0.08 ||
            stateRef.current.engineExplode > 0.02 ||
            stateRef.current.hoodOpen ||
            stateRef.current.starkExplode > 0.15);
        const ghostEngineFocus =
          engineOverlayActive &&
          (stateRef.current.bodyXray > 0.25 || stateRef.current.engineExplode > 0.02) &&
          stateRef.current.starkExplode < 0.2;

        // When X-ray cutaway or engine teardown is active inside the bundled GLB, taps pass straight to internal parts
        if (engineOverlayActive && carModel) {
          const engineHits = raycaster.intersectObjects(carModel.engineInteractiveMeshes, false);
          for (const hit of engineHits) {
            if (!isObjectVisibleInTree(hit.object)) continue;
            const partId = hit.object.userData?.partId as InteractivePartId | undefined;
            if (partId && INTERACTIVE_PARTS_CATALOG[partId]) {
              if (ghostEngineFocus) {
                return { kind: 'accent', partId };
              }
              const bodyHits = raycaster.intersectObjects(customModel.interactiveMeshes, false);
              const firstBody = bodyHits.find((b) => isObjectVisibleInTree(b.object));
              if (!firstBody || hit.distance <= firstBody.distance) {
                return { kind: 'accent', partId };
              }
              break;
            }
          }
        }

        const hits = raycaster.intersectObjects(customModel.interactiveMeshes, false);
        for (const hit of hits) {
          if (!isObjectVisibleInTree(hit.object)) continue;
          const key = hit.object.userData?.customMeshKey as string | undefined;
          if (key) {
            const info = customModel.summary.parts.find((p) => p.meshKey === key);
            if (info) return { kind: 'custom', part: info };
          }
        }
        return null;
      }

      if (!carModel) return null;
      const hits = raycaster.intersectObjects(carModel.interactiveMeshes, false);
      for (const hit of hits) {
        if (!isObjectVisibleInTree(hit.object)) continue;
        const partId = hit.object.userData?.partId as InteractivePartId | undefined;
        if (partId && INTERACTIVE_PARTS_CATALOG[partId]) {
          return { kind: 'accent', partId };
        }
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType !== 'touch') return;
      isPointerDown = true;
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (isPointerDown) {
        if (lastHoveredKey !== null) {
          lastHoveredKey = null;
          setHoveredPart(null);
        }
        return;
      }
      const now = performance.now();
      if (now - lastHoverCheckMs < 64) return;
      lastHoverCheckMs = now;

      const hit = pickScenePart(e.clientX, e.clientY);
      canvas.style.cursor = hit ? 'pointer' : 'grab';
      if (hit) {
        if (hit.kind === 'accent') {
          const spec = INTERACTIVE_PARTS_CATALOG[hit.partId];
          lastHoveredKey = hit.partId;
          setHoveredPart({
            name: spec.name,
            hint: `${spec.estimatedCostOem} · ${spec.actionLabel(stateRef.current)}`,
            x: e.clientX,
            y: e.clientY,
          });
        } else {
          lastHoveredKey = hit.part.meshKey;
          const oem = hit.part.matchedAccentPartId
            ? INTERACTIVE_PARTS_CATALOG[hit.part.matchedAccentPartId]
            : null;
          setHoveredPart({
            name: hit.part.displayName,
            hint: oem
              ? `Matched OEM · ${oem.estimatedCostOem}`
              : `${hit.part.triangleCount.toLocaleString()} tris · Click to inspect`,
            x: e.clientX,
            y: e.clientY,
          });
        }
      } else if (lastHoveredKey !== null) {
        lastHoveredKey = null;
        setHoveredPart(null);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isPointerDown) return;
      isPointerDown = false;
      const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      const maxTapDrift = e.pointerType === 'touch' ? 10 : 6;
      if (dist > maxTapDrift) return;

      const hit = pickScenePart(e.clientX, e.clientY);
      if (hit) {
        if (hit.kind === 'accent') {
          onInteractPartRef.current(hit.partId);
        } else {
          onSelectCustomPartRef.current(hit.part);
        }
      } else {
        onClearSelectedPartRef.current();
      }
    };

    const onPointerLeave = () => {
      isPointerDown = false;
      canvas.style.cursor = 'grab';
      if (lastHoveredKey !== null) {
        lastHoveredKey = null;
        setHoveredPart(null);
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointerleave', onPointerLeave);

    // =========================================================================
    // ZERO-REACT-RERENDER 3D FLOATING CALLOUT PIN PROJECTION
    // =========================================================================
    const updateCalloutPinsDom = () => {
      const bundledEnginePins =
        Boolean(customModel?.isBundledCar) &&
        (stateRef.current.bodyXray > 0.15 ||
          stateRef.current.engineExplode > 0.08 ||
          stateRef.current.hoodOpen);
      const showPins =
        stateRef.current.showCalloutPins &&
        carModel !== null &&
        (!customModel || bundledEnginePins);
      const anchors = showPins && carModel ? carModel.getCalloutAnchors(stateRef.current) : [];
      const w = container.clientWidth;
      const h = container.clientHeight;
      const activePartId = selectedPartIdRef.current;

      for (let i = 0; i < MAX_CALLOUT_PINS; i++) {
        const el = pinContainerRefs.current[i];
        if (!el) continue;
        const anchor = anchors[i];
        if (!anchor || w <= 0 || h <= 0) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          pinPartIdsRef.current[i] = null;
          continue;
        }

        _projVec.copy(anchor.worldPos).project(camera);
        if (_projVec.z > 1 || _projVec.z < -1) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          pinPartIdsRef.current[i] = null;
          continue;
        }

        const sxRaw = (_projVec.x * 0.5 + 0.5) * w;
        const sy = (-_projVec.y * 0.5 + 0.5) * h;
        // Keep pins cleanly inside the unobstructed central viewport band
        const marginTop = w < 640 ? 68 : 74;
        const marginBottom = w < 640 ? 205 : 195;
        if (sxRaw < 12 || sxRaw > w - 12 || sy < marginTop || sy > h - marginBottom) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          pinPartIdsRef.current[i] = null;
          continue;
        }
        const edgePad = w < 640 ? 96 : 112;
        const sx = Math.min(Math.max(sxRaw, edgePad), Math.max(edgePad, w - edgePad));

        pinPartIdsRef.current[i] = anchor.partId;
        el.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -100%)`;
        el.style.opacity = '1';
        el.style.pointerEvents = 'auto';
        el.dataset.active = activePartId === anchor.partId ? 'true' : 'false';
        el.setAttribute('aria-label', `Inspect ${anchor.label} (${anchor.costHint})`);

        const lbl = pinLabelRefs.current[i];
        if (lbl && lbl.textContent !== anchor.label) lbl.textContent = anchor.label;
        const cost = pinCostRefs.current[i];
        if (cost && cost.textContent !== anchor.costHint) cost.textContent = anchor.costHint;
      }
    };

    // =========================================================================
    // COALESCED ON-DEMAND RENDER LOOP + ADAPTIVE FPS WATCHDOG FOR WEAK ANDROID
    // =========================================================================
    let frameId = 0;
    let paceTimerId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();
    let slowFrameStreak = 0;
    const startTime = lastTime;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = window.requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;

        const frameStart = performance.now();
        const dt = Math.min((frameStart - lastTime) / 1000, 0.08);
        lastTime = frameStart;
        const elapsed = (frameStart - startTime) / 1000;

        let needsMoreFrames = false;

        if (camTransitionActive) {
          const lambda = isSoftwareGl || activeProfile.tier === 'fast' ? 12 : 6.8;

          controls.target.x = dampValue(controls.target.x, _desiredTarget.x, lambda, dt);
          controls.target.y = dampValue(controls.target.y, _desiredTarget.y, lambda, dt);
          controls.target.z = dampValue(controls.target.z, _desiredTarget.z, lambda, dt);

          _currOffset.copy(camera.position).sub(controls.target);
          _destOffset.copy(_desiredCamPos).sub(_desiredTarget);
          _currSph.setFromVector3(_currOffset);
          _destSph.setFromVector3(_destOffset);

          let dTheta = _destSph.theta - _currSph.theta;
          while (dTheta > Math.PI) dTheta -= Math.PI * 2;
          while (dTheta < -Math.PI) dTheta += Math.PI * 2;

          const factor = 1 - Math.exp(-lambda * Math.max(0.016, dt));
          _currSph.radius += (_destSph.radius - _currSph.radius) * factor;
          _currSph.phi += (_destSph.phi - _currSph.phi) * factor;
          _currSph.theta += dTheta * factor;

          _currOffset.setFromSpherical(_currSph);
          camera.position.copy(controls.target).add(_currOffset);

          const nextFov = dampValue(camera.fov, targetFov, lambda, dt);
          if (Math.abs(nextFov - camera.fov) > 0.02) {
            camera.fov = nextFov;
            camera.updateProjectionMatrix();
          }

          const distPos = camera.position.distanceTo(_desiredCamPos);
          const distTgt = controls.target.distanceTo(_desiredTarget);
          if (distPos < 0.025 && distTgt < 0.025 && Math.abs(camera.fov - targetFov) < 0.2) {
            camera.position.copy(_desiredCamPos);
            controls.target.copy(_desiredTarget);
            camera.fov = targetFov;
            camera.updateProjectionMatrix();
            camTransitionActive = false;
          } else {
            needsMoreFrames = true;
          }
        }

        // Soften ground contact shadow smoothly when car disassembles upward
        shadowPlaneMat.opacity = Math.max(0.18, 0.84 - stateRef.current.starkExplode * 0.56);

        if (customModel) {
          const autoEngineXray =
            (stateRef.current.engineExplode > 0.02 || stateRef.current.hoodOpen) &&
            stateRef.current.starkExplode < 0.2
              ? 0.92
              : 0;
          const effectiveXray = Math.max(stateRef.current.bodyXray, autoEngineXray);
          const showInternalsInside =
            customModel.isBundledCar &&
            (effectiveXray > 0.04 ||
              stateRef.current.engineExplode > 0.02 ||
              stateRef.current.hoodOpen ||
              stateRef.current.starkExplode > 0.15);

          const customMoving = customModel.update(
            stateRef.current.starkExplode,
            stateRef.current.hologramMode,
            effectiveXray,
            dt,
          );
          if (customMoving) needsMoreFrames = true;

          if (showInternalsInside) {
            const rig = ensureCarModel();
            rig.setEngineOnlyMode(true);
            rig.root.visible = true;
            const engMoving = rig.updateKinematics(
              stateRef.current,
              dt,
              elapsed,
              activeProfile.idleHoverBob,
            );
            if (engMoving) needsMoreFrames = true;
          } else if (carModel && carModel.root.visible) {
            carModel.root.visible = false;
          }
        } else {
          const rig = ensureCarModel();
          rig.setEngineOnlyMode(false);
          rig.root.visible = true;
          const kinematicsMoving = rig.updateKinematics(
            stateRef.current,
            dt,
            elapsed,
            activeProfile.idleHoverBob,
          );
          if (kinematicsMoving) {
            needsMoreFrames = true;
          }
        }

        const dampingChanged = controls.update();
        if (dampingChanged && activeProfile.enableDamping && !isSoftwareGl) {
          needsMoreFrames = true;
        }

        if (composer && shouldUseBloom()) {
          composer.render();
        } else {
          renderer.render(scene, camera);
        }
        updateCalloutPinsDom();

        // Adaptive FPS Watchdog on hardware GPUs
        const drawMs = performance.now() - frameStart;
        if (!isSoftwareGl && needsMoreFrames) {
          if (drawMs > 42) {
            slowFrameStreak += 1;
            if (slowFrameStreak >= 8) {
              slowFrameStreak = 0;
              if (activeProfile.tier !== 'fast') {
                applyResolvedProfile(
                  resolvePerformanceProfile('fast', hardwareProbe, 0.85),
                );
              } else if (emergencyScale > 0.72) {
                emergencyScale = 0.72;
                applyResolvedProfile(
                  resolvePerformanceProfile('fast', hardwareProbe, emergencyScale),
                );
              }
            }
          } else if (slowFrameStreak > 0) {
            slowFrameStreak -= 1;
          }
        }

        const done = () => {
          if (disposed) return;
          renderBusy = false;
          if (renderDirty || needsMoreFrames) {
            requestRender();
          }
        };

        if (isSoftwareGl) {
          afterDraw(done);
        } else if (
          activeProfile.minFrameIntervalMs > 0 &&
          needsMoreFrames &&
          !renderDirty
        ) {
          const waitMs = Math.max(4, activeProfile.minFrameIntervalMs - drawMs);
          paceTimerId = window.setTimeout(done, waitMs);
        } else {
          done();
        }
      });
    }

    requestRenderRef.current = requestRender;
    if (customModelSource) {
      loadCustomSourceRef.current(customModelSource);
    }
    requestRender();

    const handleResize = () => {
      if (!container || disposed) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) {
        composer.setSize(w, h);
        bloomPass?.resolution.set(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
      }
      requestRender();
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.clearTimeout(paceTimerId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      if (customModel) {
        customModel.dispose();
      }
      carModel?.dispose();
      textures.dispose();
      envTargetDark.dispose();
      envTargetDaylight.dispose();
      composer?.dispose();
      for (const item of studioDisposables) {
        item.dispose();
      }
      renderer.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, []);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!dragOver) setDragOver(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    if (e.currentTarget === e.target) {
      setDragOver(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && /\.(glb|gltf)$/i.test(file.name)) {
      onDropGlbFile?.(file);
    }
  };

  if (webglUnavailable) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#090c11] px-6 text-center">
        <div className="max-w-md rounded-xl border border-white/10 bg-[#111620] p-6">
          <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold text-white">
            3D WebGL Context Unavailable
          </h2>
          <p className="mt-2 text-sm text-slate-300">
            Your browser temporarily suspended or does not support WebGL rendering. Reload the page
            or use the Photo, Audio, and Specialist tools to explore the 2020 Hyundai Accent SE.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative h-full w-full"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div
        ref={mountRef}
        className="h-full w-full cursor-grab active:cursor-grabbing"
        aria-label="Interactive 3D model viewport. Drag to orbit, pinch or scroll to zoom, tap any component to inspect or drop a .GLB file to load a custom 3D car or engine."
      />

      {/* Subtle Zero-GPU-Cost Cinematic Edge Vignette focusing eye on vehicle */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[5]"
        style={{
          background:
            vehicleState.environmentId === 'daylight'
              ? 'radial-gradient(ellipse 78% 72% at 50% 48%, rgba(0,0,0,0) 64%, rgba(15,23,42,0.16) 100%)'
              : 'radial-gradient(ellipse 76% 70% at 50% 48%, rgba(0,0,0,0) 56%, rgba(3,5,9,0.58) 100%)',
        }}
      />

      {/* Zero-Re-Render 3D-Projected Architectural Callout Pins */}
      <div
        className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
        aria-hidden="false"
      >
        {Array.from({ length: MAX_CALLOUT_PINS }).map((_, idx) => (
          <button
            key={idx}
            ref={(el) => {
              pinContainerRefs.current[idx] = el;
            }}
            type="button"
            data-testid={`callout-pin-${idx}`}
            onClick={() => {
              const partId = pinPartIdsRef.current[idx];
              if (partId) onInteractPartRef.current(partId);
            }}
            style={{ opacity: 0, pointerEvents: 'none', left: 0, top: 0 }}
            className="group absolute flex flex-col items-center transition-opacity duration-150 focus-visible:outline-2 focus-visible:outline-white"
          >
            <div className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#0b0d11]/94 px-2.5 py-1 text-left shadow-xl transition-colors group-hover:border-white/35 group-hover:bg-[#12161f] group-data-[active=true]:border-white/50 group-data-[active=true]:bg-[#002C5F]">
              <span
                ref={(el) => {
                  pinLabelRefs.current[idx] = el;
                }}
                className="whitespace-nowrap text-[11px] font-medium text-neutral-100"
              />
              <span className="text-neutral-500" aria-hidden="true">
                ·
              </span>
              <span
                ref={(el) => {
                  pinCostRefs.current[idx] = el;
                }}
                className="whitespace-nowrap font-[family-name:var(--font-mono)] text-[10px] font-medium text-neutral-300 tabular-nums"
              />
            </div>
            <span className="h-2.5 w-px bg-white/40" aria-hidden="true" />
            <span className="h-1.5 w-1.5 rounded-full border border-white/80 bg-white" aria-hidden="true" />
          </button>
        ))}
      </div>

      {/* Drag-and-Drop .GLB Visual Target */}
      {dragOver && (
        <div className="pointer-events-none absolute inset-4 z-30 flex items-center justify-center rounded-2xl border-2 border-dashed border-white/40 bg-[#07080a]/88">
          <div className="text-center">
            <div className="font-[family-name:var(--font-display)] text-lg font-semibold text-white">
              Drop .GLB / .GLTF 3D Model
            </div>
            <p className="mt-1 text-xs text-neutral-400">
              Auto-scales to showroom floor &amp; splits every mesh for disassembly
            </p>
          </div>
        </div>
      )}

      {/* Desktop Hover Readout */}
      {hoveredPart && (
        <div
          role="tooltip"
          className="pointer-events-none fixed z-30 hidden max-w-[260px] rounded-lg border border-white/14 bg-[#0b0d11]/95 px-2.5 py-1.5 text-xs shadow-xl sm:block"
          style={{
            left: Math.min(hoveredPart.x + 14, window.innerWidth - 270),
            top: Math.max(64, hoveredPart.y - 44),
          }}
        >
          <div className="font-medium text-white">{hoveredPart.name}</div>
          <div className="mt-0.5 text-[11px] text-neutral-400">{hoveredPart.hint}</div>
        </div>
      )}
    </div>
  );
}

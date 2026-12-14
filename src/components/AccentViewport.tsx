import { DragEvent, MutableRefObject, useEffect, useRef, useState } from 'react';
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
import {
  AutoRigCalibration,
  AutoRigRole,
  DEFAULT_AUTO_RIG_CALIBRATION,
  YawOffsetDeg,
} from '../domain/autoRigLogic';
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
import { CadEngineHandle, loadCadEngineModel } from '../three/cadEngineLoader';
import { createCarTextureBundle } from '../three/carTextures';
import { CustomGlbHandle, CustomGlbSource, loadCustomGlbModel } from '../three/customGlbLoader';

interface AccentViewportProps {
  vehicleState: VehicleInteractiveState;
  activeCameraPreset: CameraPresetId;
  cameraTriggerNonce: number;
  engineOnlyMode?: boolean;
  customModelSource: CustomGlbSource | null;
  autoRigCalibration?: AutoRigCalibration;
  meshRoleChangeReq?: { meshKey: string; role: AutoRigRole; nonce: number } | null;
  exportRiggedGlbRef?: MutableRefObject<
    (() => Promise<{ fileName: string; byteLength: number }>) | null
  >;
  isolatedCustomMeshKey: string | null;
  hiddenCustomMeshKeys: Set<string>;
  focusCustomMeshReq: { meshKey: string; nonce: number } | null;
  selectedPartId: InteractivePartId | null;
  selectedCustomMeshKey: string | null;
  isolatedBuiltInPartId: InteractivePartId | null;
  focusBuiltInPartReq: { partId: InteractivePartId; nonce: number } | null;
  onInteractPart: (partId: InteractivePartId) => void;
  onSelectCustomPart: (part: CustomPartInfo) => void;
  onClearSelectedPart: () => void;
  onResolvedQualityChange?: (tier: ResolvedQualityTier) => void;
  onCustomModelLoaded?: (summary: CustomModelSummary) => void;
  onCustomModelSummaryUpdated?: (summary: CustomModelSummary) => void;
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
const _occDir = new THREE.Vector3();
const _occRaycaster = new THREE.Raycaster();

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
  engineOnlyMode = false,
  customModelSource,
  autoRigCalibration = DEFAULT_AUTO_RIG_CALIBRATION,
  meshRoleChangeReq = null,
  exportRiggedGlbRef,
  isolatedCustomMeshKey,
  hiddenCustomMeshKeys,
  focusCustomMeshReq,
  selectedPartId,
  selectedCustomMeshKey,
  isolatedBuiltInPartId,
  focusBuiltInPartReq,
  onInteractPart,
  onSelectCustomPart,
  onClearSelectedPart,
  onResolvedQualityChange,
  onCustomModelLoaded,
  onCustomModelSummaryUpdated,
  onCustomModelError,
  onDropGlbFile,
}: AccentViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const pinContainerRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const pinLabelRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const pinCostRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const pinLineRefs = useRef<Array<SVGLineElement | null>>([]);
  const pinDotRefs = useRef<Array<SVGCircleElement | null>>([]);
  const pinPartIdsRef = useRef<Array<InteractivePartId | null>>(Array(MAX_CALLOUT_PINS).fill(null));

  const stateRef = useRef<VehicleInteractiveState>(vehicleState);
  const engineOnlyModeRef = useRef<boolean>(engineOnlyMode);
  const calibrationRef = useRef<AutoRigCalibration>(autoRigCalibration);
  const prevYawRef = useRef<YawOffsetDeg>(autoRigCalibration.yawOffsetDeg);
  const selectedPartIdRef = useRef<InteractivePartId | null>(selectedPartId);
  const selectedCustomMeshKeyRef = useRef<string | null>(selectedCustomMeshKey);
  const isolatedBuiltInPartIdRef = useRef<InteractivePartId | null>(isolatedBuiltInPartId);
  const onInteractPartRef = useRef(onInteractPart);
  const onSelectCustomPartRef = useRef(onSelectCustomPart);
  const onClearSelectedPartRef = useRef(onClearSelectedPart);
  const onResolvedQualityChangeRef = useRef(onResolvedQualityChange);
  const onCustomModelLoadedRef = useRef(onCustomModelLoaded);
  const onCustomModelSummaryUpdatedRef = useRef(onCustomModelSummaryUpdated);
  const onCustomModelErrorRef = useRef(onCustomModelError);

  const requestRenderRef = useRef<() => void>(() => {});
  const applyEnvRef = useRef<(envId: string) => void>(() => {});
  const applyMaterialsRef = useRef<(state: VehicleInteractiveState) => void>(() => {});
  const applyQualityModeRef = useRef<(mode: QualityMode) => void>(() => {});
  const applyHologramRef = useRef<(enabled: boolean) => void>(() => {});
  const startCameraTransitionRef = useRef<(presetId: CameraPresetId) => void>(() => {});
  const loadCustomSourceRef = useRef<(source: CustomGlbSource | null) => void>(() => {});
  const syncYawOffsetRef = useRef<(deg: YawOffsetDeg) => void>(() => {});
  const syncMeshRoleRef = useRef<(meshKey: string, role: AutoRigRole) => void>(() => {});
  const syncCustomVisibilityRef = useRef<
    (isolatedKey: string | null, hiddenKeys: Set<string>) => void
  >(() => {});
  const syncBuiltInIsolationRef = useRef<(partId: InteractivePartId | null) => void>(() => {});
  const syncEngineOnlyModeRef = useRef<(engineOnly: boolean) => void>(() => {});
  const focusCustomMeshRef = useRef<(meshKey: string) => void>(() => {});
  const focusBuiltInPartRef = useRef<(partId: InteractivePartId) => void>(() => {});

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
    onCustomModelSummaryUpdatedRef.current = onCustomModelSummaryUpdated;
    onCustomModelErrorRef.current = onCustomModelError;
  }, [
    onInteractPart,
    onSelectCustomPart,
    onClearSelectedPart,
    onResolvedQualityChange,
    onCustomModelLoaded,
    onCustomModelSummaryUpdated,
    onCustomModelError,
  ]);

  useEffect(() => {
    selectedPartIdRef.current = selectedPartId;
    requestRenderRef.current();
  }, [selectedPartId]);

  useEffect(() => {
    selectedCustomMeshKeyRef.current = selectedCustomMeshKey;
    requestRenderRef.current();
  }, [selectedCustomMeshKey]);

  useEffect(() => {
    isolatedBuiltInPartIdRef.current = isolatedBuiltInPartId;
    syncBuiltInIsolationRef.current(isolatedBuiltInPartId);
  }, [isolatedBuiltInPartId]);

  useEffect(() => {
    if (focusBuiltInPartReq) {
      focusBuiltInPartRef.current(focusBuiltInPartReq.partId);
    }
  }, [focusBuiltInPartReq]);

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
    engineOnlyModeRef.current = engineOnlyMode;
    syncEngineOnlyModeRef.current(engineOnlyMode);
    requestRenderRef.current();
  }, [engineOnlyMode]);

  useEffect(() => {
    loadCustomSourceRef.current(customModelSource);
  }, [customModelSource]);

  useEffect(() => {
    calibrationRef.current = autoRigCalibration;
    if (prevYawRef.current !== autoRigCalibration.yawOffsetDeg) {
      prevYawRef.current = autoRigCalibration.yawOffsetDeg;
      syncYawOffsetRef.current(autoRigCalibration.yawOffsetDeg);
    } else {
      requestRenderRef.current();
    }
  }, [autoRigCalibration]);

  useEffect(() => {
    if (meshRoleChangeReq) {
      syncMeshRoleRef.current(meshRoleChangeReq.meshKey, meshRoleChangeReq.role);
    }
  }, [meshRoleChangeReq]);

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
    renderer.localClippingEnabled = true;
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

    // Camera & OrbitControls (portrait-responsive distance so full subject fits cleanly on mobile)
    const initialPreset =
      (engineOnlyModeRef.current
        ? CAMERA_PRESETS.find((p) => p.id === activeCameraPreset) ??
          CAMERA_PRESETS.find((p) => p.id === 'engine-bay')
        : CAMERA_PRESETS[0]) ?? CAMERA_PRESETS[0];
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const playIntroSweep = !engineOnlyModeRef.current && !isSoftwareGl && !prefersReducedMotion;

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
      playIntroSweep ? 38 : initialPreset.fov,
      initW / initH,
      0.05,
      80,
    );
    const initHeroPos = new THREE.Vector3();
    setResponsivePresetPos(initialPreset, initW, initH, initHeroPos);
    if (playIntroSweep) {
      const introScale = getPortraitScale(initW, initH);
      camera.position.set(5.45 * introScale, 1.02 + (introScale - 1) * 0.45, 5.25 * introScale);
    } else {
      camera.position.copy(initHeroPos);
    }

    const controls = new OrbitControls(camera, canvas);
    controls.target.set(
      playIntroSweep ? 0.18 : initialPreset.target[0],
      initialPreset.target[1],
      playIntroSweep ? 0.22 : initialPreset.target[2],
    );
    controls.enableDamping = activeProfile.enableDamping;
    controls.dampingFactor = 0.08;
    controls.enablePan = true;
    controls.panSpeed = 0.65;
    // Macro-capable minimum distance (0.28m) so pistons, coils, and spark plugs can be inspected close-up
    controls.minDistance = 0.28;
    controls.maxDistance = 13.5;
    controls.minPolarAngle = 0.1;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.update();

    // Live 3D Section-Cut Clipping Plane (zero-GC reused instance)
    const sectionPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 10);
    const activeClipPlanes: THREE.Plane[] = [];

    // Lazy on-demand procedural 2020 Hyundai Accent SE internal engine & cabin rig.
    // Deferred until X-Ray, hood/doors open, engine teardown, section cut, or built-in model switch
    // so cold-start boot & mobile RAM stay ultra-lean!
    let carModel: AccentModelHandle | null = null;
    let cadEngine: CadEngineHandle | null = null;
    let cadEngineLoading = false;

    const ensureCadEngine = (rig: AccentModelHandle) => {
      if (cadEngine || cadEngineLoading) return;
      cadEngineLoading = true;
      loadCadEngineModel(textures)
        .then((loaded) => {
          if (disposed) {
            loaded.dispose();
            return;
          }
          cadEngine = loaded;
          rig.cadEngineMount.add(loaded.root);
          rig.setProceduralEngineCoreVisible(false);
          loaded.setHologram(stateRef.current.hologramMode);
          if (isolatedBuiltInPartIdRef.current) {
            loaded.setIsolatedPart(isolatedBuiltInPartIdRef.current);
          }
          loaded.update(stateRef.current, 0.016, 0, false);
          requestRender();
        })
        .catch(() => {
          // Graceful fallback: keep procedural Smartstream engine core visible if GLB fetch fails
          cadEngineLoading = false;
        });
    };

    const ensureCarModel = (): AccentModelHandle => {
      if (!carModel) {
        carModel = buildAccent2020Model(
          textures,
          isSoftwareGl,
          activeProfile,
          getExteriorFinish(stateRef.current.paintId),
          getInteriorFinish(stateRef.current.interiorId),
          engineOnlyModeRef.current,
        );
        carModel.applyHologram(stateRef.current.hologramMode);
        if (isolatedBuiltInPartIdRef.current) {
          carModel.setIsolatedPart(isolatedBuiltInPartIdRef.current);
        }
        scene.add(carModel.root);
        canvas.setAttribute('data-triangles', String(carModel.triangleCount));
        ensureCadEngine(carModel);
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
    // ARCHITECTURAL SHOWROOM FLOOR + SEAMLESS CURVED CYCLORAMA COVE BACKDROP
    // =========================================================================
    const studioDisposables: Array<{ dispose: () => void }> = [];

    const isInitDay = initialEnv.id === 'daylight';
    const floorMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(isInitDay ? initialEnv.floorHex : '#05070b'),
      map: isInitDay ? textures.floorDiffuse : null,
      roughnessMap: isInitDay ? textures.floorRoughness : null,
      roughness: isInitDay ? 0.36 : 0.72,
      metalness: isInitDay ? 0.05 : 0.04,
      specularIntensity: isInitDay ? 1.0 : 0.16,
      clearcoat: isSoftwareGl ? 0 : isInitDay ? 0.32 : 0.12,
      clearcoatRoughness: 0.42,
      envMapIntensity: isInitDay ? 0.62 : 0.1,
    });
    const floorGeo = new THREE.CircleGeometry(15.2, 64);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.y = -0.022;
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);
    studioDisposables.push(floorMat, floorGeo);

    // Seamless infinite photography cyclorama cove curving smoothly from floor into backdrop
    const cycPoints: THREE.Vector2[] = [];
    const cycBaseR = 13.8;
    const cycCoveR = 5.4;
    cycPoints.push(new THREE.Vector2(cycBaseR, -0.024));
    for (let i = 1; i <= 14; i++) {
      const a = (i / 14) * (Math.PI / 2);
      cycPoints.push(
        new THREE.Vector2(cycBaseR + Math.sin(a) * cycCoveR, -0.024 + (1 - Math.cos(a)) * cycCoveR),
      );
    }
    cycPoints.push(new THREE.Vector2(cycBaseR + cycCoveR, 17.5));
    const cycloramaGeo = new THREE.LatheGeometry(cycPoints, 56);
    const cycloramaMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(initialEnv.bgHex).lerp(new THREE.Color(initialEnv.floorHex), 0.25),
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: isInitDay ? 0.22 : 0.08,
      side: THREE.BackSide,
    });
    const cycloramaMesh = new THREE.Mesh(cycloramaGeo, cycloramaMat);
    scene.add(cycloramaMesh);
    studioDisposables.push(cycloramaGeo, cycloramaMat);

    // Subtle recessed architectural turntable plinth with refined clearcoat showroom sheen
    const plinthGeo = new THREE.CylinderGeometry(3.15, 3.22, 0.022, 72);
    const plinthMat = new THREE.MeshPhysicalMaterial({
      color: isInitDay ? 0xd6dce4 : 0x090c12,
      roughness: isInitDay ? 0.3 : 0.62,
      metalness: isInitDay ? 0.08 : 0.08,
      specularIntensity: isInitDay ? 1.0 : 0.2,
      clearcoat: isSoftwareGl ? 0 : isInitDay ? 0.48 : 0.18,
      clearcoatRoughness: 0.36,
      envMapIntensity: isInitDay ? 0.68 : 0.14,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -0.011;
    plinth.receiveShadow = true;
    scene.add(plinth);
    studioDisposables.push(plinthGeo, plinthMat);

    // Flush hairline brushed-titanium architectural inlay
    const inlayGeo = new THREE.RingGeometry(3.148, 3.164, 96);
    inlayGeo.rotateX(-Math.PI / 2);
    const inlayMat = new THREE.MeshStandardMaterial({
      color: isInitDay ? 0x9aa4b2 : 0x38414e,
      metalness: 0.84,
      roughness: 0.3,
      envMapIntensity: isInitDay ? 0.62 : 0.48,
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

    // Architectural overhead studio canopy softbox rails aligned with HDR ceiling reflection strips
    const softboxBarGeo = new THREE.BoxGeometry(0.24, 0.032, 6.2);
    const softboxBarMat = new THREE.MeshBasicMaterial({ color: 0xf6f9ff });
    for (const sx of [-1.45, 0, 1.45]) {
      const bar = new THREE.Mesh(softboxBarGeo, softboxBarMat);
      bar.position.set(sx, 5.4, 0);
      scene.add(bar);
    }
    studioDisposables.push(softboxBarGeo, softboxBarMat);

    // =========================================================================
    // 3-POINT STUDIO LIGHTING RIG + 2048px TIGHT FRUSTUM SHADOWS + RECT AREA LIGHTS
    // =========================================================================
    const keyLight = new THREE.DirectionalLight(initialEnv.keyColor, initialEnv.keyIntensity);
    keyLight.position.set(5.5, 7.2, 4.8);
    keyLight.castShadow = activeProfile.shadows;
    const initShadowRes = activeProfile.tier === 'fast' ? 1024 : 2048;
    keyLight.shadow.mapSize.set(initShadowRes, initShadowRes);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 19;
    const d = 2.8;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.00035;
    keyLight.shadow.normalBias = 0.018;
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

    // Selective HDR Headlight/Taillight Bloom Composer (Daylight-calibrated so white paint never blooms)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    const ensureComposer = () => {
      if (composer || isSoftwareGl) return;
      const isDay = stateRef.current.environmentId === 'daylight';
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(activeProfile.pixelRatio);
      composer.setSize(Math.max(container.clientWidth, 1), Math.max(container.clientHeight, 1));
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(
          Math.max(1, Math.floor(container.clientWidth / 2)),
          Math.max(1, Math.floor(container.clientHeight / 2)),
        ),
        isDay ? 0.14 : 0.28,
        isDay ? 0.32 : 0.44,
        isDay ? 1.85 : 1.18,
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
      const nextShadowRes = nextProfile.tier === 'fast' ? 1024 : 2048;
      if (keyLight.shadow.mapSize.x !== nextShadowRes) {
        keyLight.shadow.map?.dispose();
        keyLight.shadow.map = null;
        keyLight.shadow.mapSize.set(nextShadowRes, nextShadowRes);
      }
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
        rig.setEngineOnlyMode(engineOnlyModeRef.current);
        rig.root.visible = true;
        contactShadowPlane.visible = !engineOnlyModeRef.current;
        canvas.setAttribute('data-triangles', String(rig.triangleCount));
        requestRender();
        return;
      }

      loadCustomGlbModel(source, textures, calibrationRef.current)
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
          loaded.applyLights(stateRef.current.headlightsOn, stateRef.current.hazardsOn, 0);
          if (carModel) {
            carModel.root.visible = false;
          }
          contactShadowPlane.visible = loaded.isVehicle;
          scene.add(loaded.root);
          loaded.update(stateRef.current, stateRef.current.bodyXray, 1);
          canvas.setAttribute('data-triangles', String(loaded.summary.totalTriangles));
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

    syncYawOffsetRef.current = (deg: YawOffsetDeg) => {
      if (!customModel) return;
      const updated = customModel.setYawOffsetDeg(deg);
      onCustomModelSummaryUpdatedRef.current?.(updated);
      requestRender();
    };

    syncMeshRoleRef.current = (meshKey: string, role: AutoRigRole) => {
      if (!customModel) return;
      const updated = customModel.setMeshRole(meshKey, role);
      onCustomModelSummaryUpdatedRef.current?.(updated);
      requestRender();
    };

    if (exportRiggedGlbRef) {
      exportRiggedGlbRef.current = async () => {
        const { exportRiggedSceneToGlb } = await import('../three/exportAccentGlb');
        const paint = getExteriorFinish(stateRef.current.paintId);
        const sources: THREE.Object3D[] = [];
        if (customModel) {
          sources.push(customModel.root);
          const baseName = customModel.summary.fileName
            .replace(/\.(glb|gltf)$/i, '')
            .replace(/[^a-z0-9-_]+/gi, '-')
            .replace(/^-+|-+$/g, '')
            .toLowerCase();
          if (customModel.isVehicle) {
            const rig = ensureCarModel();
            const wasVisible = rig.root.visible;
            const prevPos = rig.root.position.clone();
            const prevScale = rig.root.scale.clone();
            rig.setEngineOnlyMode(true);
            const off = calibrationRef.current.engineBayOffset;
            rig.root.position.set(off.x, off.y, off.z);
            rig.root.scale.setScalar(off.scale);
            rig.root.visible = true;
            sources.push(rig.root);
            try {
              return await exportRiggedSceneToGlb(
                sources,
                `${baseName || 'hyundai-accent-2020-gcc'}-rigged-${paint.id}.glb`,
              );
            } finally {
              rig.root.position.copy(prevPos);
              rig.root.scale.copy(prevScale);
              rig.root.visible = wasVisible;
            }
          }
          return await exportRiggedSceneToGlb(
            sources,
            `${baseName || 'hyundai-accent-2020-gcc'}-rigged-${paint.id}.glb`,
          );
        }
        const rig = ensureCarModel();
        rig.setEngineOnlyMode(false);
        rig.root.position.set(0, 0, 0);
        rig.root.scale.setScalar(1);
        rig.root.visible = true;
        sources.push(rig.root);
        return await exportRiggedSceneToGlb(sources, `hyundai-accent-2020-gcc-${paint.id}.glb`);
      };
    }

    syncCustomVisibilityRef.current = (isolatedKey: string | null, hiddenKeys: Set<string>) => {
      if (!customModel) return;
      for (const p of customModel.summary.parts) {
        customModel.setPartHidden(p.meshKey, hiddenKeys.has(p.meshKey));
      }
      customModel.setIsolatedPart(isolatedKey);
      requestRender();
    };

    syncBuiltInIsolationRef.current = (partId: InteractivePartId | null) => {
      if (carModel) {
        carModel.setIsolatedPart(partId);
        cadEngine?.setIsolatedPart(partId);
        requestRender();
      }
    };

    syncEngineOnlyModeRef.current = (engineOnly: boolean) => {
      if (customModel) return;
      if (carModel) {
        // If car was built in lean engine-only mode and user switches to full 3D car, rebuild at full 3M+ triangles
        if (!engineOnly && carModel.triangleCount < 1_000_000) {
          if (cadEngine) {
            carModel.cadEngineMount.remove(cadEngine.root);
          }
          scene.remove(carModel.root);
          carModel.dispose();
          carModel = null;
          const rebuilt = ensureCarModel();
          if (cadEngine) {
            rebuilt.cadEngineMount.add(cadEngine.root);
            rebuilt.setProceduralEngineCoreVisible(false);
          }
          rebuilt.setEngineOnlyMode(false);
          contactShadowPlane.visible = true;
          canvas.setAttribute('data-triangles', String(rebuilt.triangleCount));
          requestRender();
          return;
        }
        carModel.setEngineOnlyMode(engineOnly);
        contactShadowPlane.visible = !engineOnly;
        requestRender();
      }
    };

    focusCustomMeshRef.current = (meshKey: string) => {
      if (!customModel) return;
      const bounds = customModel.getPartWorldBounds(meshKey);
      if (!bounds) return;
      const dist = Math.max(0.85, bounds.radius * 3.0);
      _desiredTarget.copy(bounds.center);
      _desiredCamPos.set(
        bounds.center.x + dist * 0.78,
        Math.max(0.4, bounds.center.y + dist * 0.45),
        bounds.center.z + dist * 0.78,
      );
      targetFov = 35;
      camTransitionActive = true;
      requestRender();
    };

    focusBuiltInPartRef.current = (partId: InteractivePartId) => {
      const rig = ensureCarModel();
      const bounds = cadEngine?.getPartWorldBounds(partId) ?? rig.getPartWorldBounds(partId);
      if (!bounds) return;
      const dist = Math.max(0.48, Math.min(2.6, bounds.radius * 2.85));
      _desiredTarget.copy(bounds.center);
      _desiredCamPos.set(
        bounds.center.x + dist * 0.74,
        Math.max(0.38, bounds.center.y + dist * 0.56),
        bounds.center.z + dist * 0.76,
      );
      targetFov = 34;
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
      floorMat.color.set(isDay ? env.floorHex : '#05070b');
      floorMat.map = isDay ? textures.floorDiffuse : null;
      floorMat.roughnessMap = isDay ? textures.floorRoughness : null;
      floorMat.roughness = isDay ? 0.36 : 0.72;
      floorMat.metalness = isDay ? 0.05 : 0.04;
      floorMat.specularIntensity = isDay ? 1.0 : 0.16;
      floorMat.clearcoat = isSoftwareGl ? 0 : isDay ? 0.32 : 0.12;
      floorMat.envMapIntensity = isDay ? 0.62 : 0.1;
      floorMat.needsUpdate = true;
      cycloramaMat.color.set(env.bgHex).lerp(new THREE.Color(env.floorHex), 0.35);
      cycloramaMat.envMapIntensity = isDay ? 0.22 : 0.06;
      plinthMat.color.set(isDay ? '#d6dce4' : '#090c12');
      plinthMat.roughness = isDay ? 0.3 : 0.62;
      plinthMat.metalness = isDay ? 0.08 : 0.08;
      plinthMat.specularIntensity = isDay ? 1.0 : 0.2;
      plinthMat.envMapIntensity = isDay ? 0.68 : 0.14;
      inlayMat.color.set(isDay ? '#9aa4b2' : '#38414e');
      inlayMat.envMapIntensity = isDay ? 0.62 : 0.48;
      keyLight.color.set(env.keyColor);
      keyLight.intensity = env.keyIntensity;
      hemiLight.color.set(env.hemiSky);
      hemiLight.groundColor.set(env.hemiGround);
      hemiLight.intensity = env.hemiIntensity;
      rimLight.color.set(env.rimColor);
      rimLight.intensity = env.rimIntensity;
      renderer.toneMappingExposure = env.exposure;
      if (bloomPass) {
        bloomPass.threshold = isDay ? 1.85 : 1.18;
        bloomPass.strength = isDay ? 0.14 : 0.28;
        bloomPass.radius = isDay ? 0.32 : 0.44;
      }
    };

    applyMaterialsRef.current = (nextState: VehicleInteractiveState) => {
      const paint = getExteriorFinish(nextState.paintId);
      carModel?.applyPaint(paint);
      carModel?.applyInterior(getInteriorFinish(nextState.interiorId));
      if (customModel) {
        customModel.applyPaint(paint);
        customModel.applyLights(nextState.headlightsOn, nextState.hazardsOn, 0);
      }
    };

    applyHologramRef.current = (enabled: boolean) => {
      carModel?.applyHologram(enabled);
      cadEngine?.setHologram(enabled);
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
    let targetFov = initialPreset.fov;
    if (playIntroSweep) {
      setResponsivePresetPos(initialPreset, initW, initH, _desiredCamPos);
      _desiredTarget.set(...initialPreset.target);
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
      // Raised upper Y clamp to 2.65m so elevated exploded roof/hood/engine layers frame cleanly
      controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.15, 2.65);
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
      | { kind: 'accent'; partId: InteractivePartId; cadLabel?: string }
      | { kind: 'custom'; part: CustomPartInfo };

    const pickScenePart = (clientX: number, clientY: number): PickResult | null => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      if (customModel) {
        const engineOverlayActive =
          customModel.isVehicle &&
          carModel !== null &&
          carModel.root.visible &&
          (stateRef.current.bodyXray > 0.08 ||
            stateRef.current.engineExplode > 0.02 ||
            stateRef.current.hoodOpen ||
            stateRef.current.starkExplode > 0.15 ||
            stateRef.current.sectionCut > 0.04);
        const ghostEngineFocus =
          engineOverlayActive &&
          (stateRef.current.bodyXray > 0.25 ||
            stateRef.current.engineExplode > 0.02 ||
            stateRef.current.sectionCut > 0.08) &&
          stateRef.current.starkExplode < 0.2;

        // When X-ray cutaway, section cut, or engine teardown is active inside the bundled GLB,
        // taps pass straight to the real 211-piece CAD engine & Accent bay components
        if (engineOverlayActive && carModel) {
          const targets = cadEngine
            ? [...cadEngine.interactiveMeshes, ...carModel.engineInteractiveMeshes]
            : carModel.engineInteractiveMeshes;
          const engineHits = raycaster.intersectObjects(targets, false);
          for (const hit of engineHits) {
            if (!isObjectVisibleInTree(hit.object)) continue;
            const partId = hit.object.userData?.partId as InteractivePartId | undefined;
            if (partId && INTERACTIVE_PARTS_CATALOG[partId]) {
              const cadLabel = hit.object.userData?.cadPartLabel as string | undefined;
              if (ghostEngineFocus) {
                return { kind: 'accent', partId, cadLabel };
              }
              const bodyHits = raycaster.intersectObjects(customModel.interactiveMeshes, false);
              const firstBody = bodyHits.find((b) => isObjectVisibleInTree(b.object));
              if (!firstBody || hit.distance <= firstBody.distance) {
                return { kind: 'accent', partId, cadLabel };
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
      const targets = cadEngine
        ? [...cadEngine.interactiveMeshes, ...carModel.interactiveMeshes]
        : carModel.interactiveMeshes;
      const hits = raycaster.intersectObjects(targets, false);
      for (const hit of hits) {
        if (!isObjectVisibleInTree(hit.object)) continue;
        const partId = hit.object.userData?.partId as InteractivePartId | undefined;
        if (partId && INTERACTIVE_PARTS_CATALOG[partId]) {
          const cadLabel = hit.object.userData?.cadPartLabel as string | undefined;
          return { kind: 'accent', partId, cadLabel };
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
          lastHoveredKey = hit.cadLabel ?? hit.partId;
          setHoveredPart({
            name: hit.cadLabel ?? spec.name,
            hint: hit.cadLabel
              ? `${spec.name} · ${spec.estimatedCostOem}`
              : `${spec.estimatedCostOem} · ${spec.actionLabel(stateRef.current)}`,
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
    // ZERO-REACT-RERENDER 3D CALLOUT PINS WITH OCCLUSION & COLLISION RESOLUTION
    // =========================================================================
    const pinLayoutScratch: Array<{
      slotIdx: number;
      anchorX: number;
      anchorY: number;
      labelX: number;
      labelY: number;
      occluded: boolean;
      partId: InteractivePartId;
      label: string;
      costHint: string;
    }> = [];

    const updateCalloutPinsDom = () => {
      const vehicleEnginePins =
        Boolean(customModel?.isVehicle) &&
        (stateRef.current.bodyXray > 0.15 ||
          stateRef.current.engineExplode > 0.08 ||
          stateRef.current.hoodOpen ||
          stateRef.current.sectionCut > 0.08);
      const showPins =
        stateRef.current.showCalloutPins &&
        carModel !== null &&
        (!customModel || vehicleEnginePins);
      const anchors = showPins && carModel ? carModel.getCalloutAnchors(stateRef.current) : [];
      const w = container.clientWidth;
      const h = container.clientHeight;
      const activePartId = selectedPartIdRef.current;

      const marginTop = w < 640 ? 68 : 74;
      const marginBottom = w < 640 ? 195 : 185;
      const edgePad = w < 640 ? 84 : 104;
      const checkOcclusion =
        !isSoftwareGl &&
        stateRef.current.bodyXray < 0.18 &&
        stateRef.current.starkExplode < 0.08 &&
        stateRef.current.sectionCut < 0.05 &&
        (customModel !== null || carModel !== null);
      const occluderMeshes = customModel
        ? customModel.interactiveMeshes
        : carModel
          ? carModel.interactiveMeshes
          : [];

      pinLayoutScratch.length = 0;

      for (let i = 0; i < MAX_CALLOUT_PINS; i++) {
        const anchor = anchors[i];
        if (!anchor || w <= 0 || h <= 0) continue;

        _projVec.copy(anchor.worldPos).project(camera);
        if (_projVec.z > 1 || _projVec.z < -1) continue;

        const ax = (_projVec.x * 0.5 + 0.5) * w;
        const ay = (-_projVec.y * 0.5 + 0.5) * h;
        if (ax < 14 || ax > w - 14 || ay < marginTop - 8 || ay > h - marginBottom + 24) {
          continue;
        }

        let occluded = false;
        if (checkOcclusion && occluderMeshes.length > 0) {
          _occDir.copy(anchor.worldPos).sub(camera.position);
          const anchorDist = _occDir.length();
          if (anchorDist > 0.25) {
            _occDir.divideScalar(anchorDist);
            _occRaycaster.set(camera.position, _occDir);
            _occRaycaster.far = Math.max(0.1, anchorDist - 0.16);
            const occHits = _occRaycaster.intersectObjects(occluderMeshes, false);
            for (let hIdx = 0; hIdx < occHits.length; hIdx++) {
              const hitObj = occHits[hIdx].object;
              if (!isObjectVisibleInTree(hitObj)) continue;
              if (hitObj.userData?.partId === anchor.partId) continue;
              occluded = true;
              break;
            }
          }
        }

        pinLayoutScratch.push({
          slotIdx: i,
          anchorX: ax,
          anchorY: ay,
          labelX: Math.min(Math.max(ax, edgePad), Math.max(edgePad, w - edgePad)),
          labelY: Math.min(Math.max(ay - 30, marginTop + 14), h - marginBottom - 16),
          occluded,
          partId: anchor.partId,
          label: anchor.label,
          costHint: anchor.costHint,
        });
      }

      // Iterative 2D screen-space collision repulsion so callout badges NEVER overlap on mobile
      const boxW = w < 640 ? 128 : 154;
      const boxH = 34;
      for (let iter = 0; iter < 5; iter++) {
        for (let a = 0; a < pinLayoutScratch.length; a++) {
          const pa = pinLayoutScratch[a];
          for (let b = a + 1; b < pinLayoutScratch.length; b++) {
            const pb = pinLayoutScratch[b];
            const dx = pb.labelX - pa.labelX;
            const dy = pb.labelY - pa.labelY;
            const overlapX = boxW - Math.abs(dx);
            const overlapY = boxH - Math.abs(dy);
            if (overlapX > 0 && overlapY > 0) {
              const pushY = (overlapY * 0.55 + 2) * (dy >= 0 ? 1 : -1);
              pa.labelY -= pushY;
              pb.labelY += pushY;
              const pushX = Math.min(10, overlapX * 0.12) * (dx >= 0 ? 1 : -1);
              pa.labelX -= pushX;
              pb.labelX += pushX;
            }
          }
          pa.labelX = Math.min(Math.max(pa.labelX, edgePad), Math.max(edgePad, w - edgePad));
          pa.labelY = Math.min(Math.max(pa.labelY, marginTop + 14), h - marginBottom - 16);
        }
      }

      const usedSlots = new Set<number>();
      for (let p = 0; p < pinLayoutScratch.length; p++) {
        const item = pinLayoutScratch[p];
        const i = item.slotIdx;
        usedSlots.add(i);
        const el = pinContainerRefs.current[i];
        const line = pinLineRefs.current[i];
        const dot = pinDotRefs.current[i];
        if (!el) continue;

        const isActive = activePartId === item.partId;
        const opacityVal = item.occluded && !isActive ? '0.28' : '1';

        pinPartIdsRef.current[i] = item.partId;
        el.style.transform = `translate3d(${Math.round(item.labelX)}px, ${Math.round(item.labelY)}px, 0) translate(-50%, -50%)`;
        el.style.opacity = opacityVal;
        el.style.pointerEvents = 'auto';
        el.dataset.active = isActive ? 'true' : 'false';
        el.setAttribute('aria-label', `Inspect ${item.label} (${item.costHint})`);

        const lbl = pinLabelRefs.current[i];
        if (lbl && lbl.textContent !== item.label) lbl.textContent = item.label;
        const cost = pinCostRefs.current[i];
        if (cost && cost.textContent !== item.costHint) cost.textContent = item.costHint;

        if (line) {
          line.setAttribute('x1', String(Math.round(item.anchorX)));
          line.setAttribute('y1', String(Math.round(item.anchorY)));
          line.setAttribute('x2', String(Math.round(item.labelX)));
          line.setAttribute('y2', String(Math.round(item.labelY + 12)));
          line.style.opacity = item.occluded && !isActive ? '0.22' : '0.72';
        }
        if (dot) {
          dot.setAttribute('cx', String(Math.round(item.anchorX)));
          dot.setAttribute('cy', String(Math.round(item.anchorY)));
          dot.style.opacity = opacityVal;
        }
      }

      for (let i = 0; i < MAX_CALLOUT_PINS; i++) {
        if (usedSlots.has(i)) continue;
        const el = pinContainerRefs.current[i];
        const line = pinLineRefs.current[i];
        const dot = pinDotRefs.current[i];
        if (el) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
        }
        if (line) line.style.opacity = '0';
        if (dot) dot.style.opacity = '0';
        pinPartIdsRef.current[i] = null;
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

        // Live 3D Architectural Section-Cut Plane synchronization
        activeClipPlanes.length = 0;
        if (stateRef.current.sectionCut > 0.01) {
          if (stateRef.current.sectionAxis === 'z') {
            sectionPlane.normal.set(0, 0, -1);
            sectionPlane.constant = THREE.MathUtils.lerp(2.32, -2.2, stateRef.current.sectionCut);
          } else {
            sectionPlane.normal.set(0, -1, 0);
            sectionPlane.constant = THREE.MathUtils.lerp(1.52, 0.18, stateRef.current.sectionCut);
          }
          activeClipPlanes.push(sectionPlane);
        }

        if (customModel) {
          const hasArticulatedHood = customModel.summary.autoRigReport.hasArticulatedHood;
          const autoEngineXray =
            (stateRef.current.engineExplode > 0.02 ||
              (stateRef.current.hoodOpen && !hasArticulatedHood)) &&
            stateRef.current.starkExplode < 0.2
              ? 0.9
              : 0;
          const effectiveXray = Math.max(stateRef.current.bodyXray, autoEngineXray);
          const showInternalsInside =
            customModel.isVehicle &&
            (effectiveXray > 0.04 ||
              stateRef.current.engineExplode > 0.02 ||
              stateRef.current.hoodOpen ||
              stateRef.current.starkExplode > 0.15 ||
              stateRef.current.sectionCut > 0.04);

          customModel.setClippingPlanes(activeClipPlanes);
          customModel.applyLights(
            stateRef.current.headlightsOn,
            stateRef.current.hazardsOn,
            elapsed,
          );
          customModel.setSelectedPart(selectedCustomMeshKeyRef.current, elapsed);

          const customMoving = customModel.update(stateRef.current, effectiveXray, dt);
          if (customMoving) needsMoreFrames = true;

          if (showInternalsInside) {
            const rig = ensureCarModel();
            rig.setEngineOnlyMode(true);
            const off = calibrationRef.current.engineBayOffset;
            rig.root.position.set(off.x, off.y, off.z);
            rig.root.scale.setScalar(off.scale);
            rig.root.visible = true;
            // Let engine bay remain unsliced when slicing exterior Z so internals reveal dramatically!
            const engPlanes = stateRef.current.sectionAxis === 'y' ? activeClipPlanes : [];
            rig.setClippingPlanes(engPlanes);
            rig.setSelectedPart(selectedPartIdRef.current, elapsed);
            const engMoving = rig.updateKinematics(
              stateRef.current,
              dt,
              elapsed,
              activeProfile.idleHoverBob,
            );
            if (engMoving) needsMoreFrames = true;
            if (cadEngine) {
              cadEngine.setClippingPlanes(engPlanes);
              cadEngine.setSelectedPart(selectedPartIdRef.current, elapsed);
              if (cadEngine.update(stateRef.current, dt, elapsed, activeProfile.idleHoverBob)) {
                needsMoreFrames = true;
              }
            }
          } else if (carModel && carModel.root.visible) {
            carModel.root.visible = false;
          }
        } else {
          const rig = ensureCarModel();
          rig.setEngineOnlyMode(engineOnlyModeRef.current);
          contactShadowPlane.visible = !engineOnlyModeRef.current;
          rig.root.position.set(0, 0, 0);
          rig.root.scale.setScalar(1);
          rig.root.visible = true;
          rig.setClippingPlanes(activeClipPlanes);
          rig.setSelectedPart(selectedPartIdRef.current, elapsed);
          const kinematicsMoving = rig.updateKinematics(
            stateRef.current,
            dt,
            elapsed,
            activeProfile.idleHoverBob,
          );
          if (kinematicsMoving) {
            needsMoreFrames = true;
          }
          if (cadEngine) {
            const engPlanes = stateRef.current.sectionAxis === 'y' ? activeClipPlanes : [];
            cadEngine.setClippingPlanes(engPlanes);
            cadEngine.setSelectedPart(selectedPartIdRef.current, elapsed);
            if (cadEngine.update(stateRef.current, dt, elapsed, activeProfile.idleHoverBob)) {
              needsMoreFrames = true;
            }
          }
        }

        // Keep pulsing active selection highlight & blinking hazards smoothly on hardware GPUs
        if (
          !isSoftwareGl &&
          (stateRef.current.hazardsOn ||
            selectedPartIdRef.current !== null ||
            selectedCustomMeshKeyRef.current !== null)
        ) {
          needsMoreFrames = true;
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
      if (exportRiggedGlbRef) {
        exportRiggedGlbRef.current = null;
      }
      if (customModel) {
        customModel.dispose();
      }
      cadEngine?.dispose();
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

      {/* Zero-Re-Render 3D-Projected Architectural Callout Pins with SVG Leader Lines */}
      <div
        className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
        aria-hidden="false"
      >
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          aria-hidden="true"
        >
          {Array.from({ length: MAX_CALLOUT_PINS }).map((_, idx) => (
            <g key={idx}>
              <line
                ref={(el) => {
                  pinLineRefs.current[idx] = el;
                }}
                x1="0"
                y1="0"
                x2="0"
                y2="0"
                stroke="rgba(255,255,255,0.65)"
                strokeWidth="1"
                style={{ opacity: 0 }}
              />
              <circle
                ref={(el) => {
                  pinDotRefs.current[idx] = el;
                }}
                cx="0"
                cy="0"
                r="3"
                fill="#ffffff"
                stroke="#0b0d11"
                strokeWidth="1.2"
                style={{ opacity: 0 }}
              />
            </g>
          ))}
        </svg>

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
            className="group absolute flex items-center transition-opacity duration-150 focus-visible:outline-2 focus-visible:outline-white"
          >
            <div className="flex items-center gap-1.5 rounded-lg border border-white/16 bg-[#0b0d11]/95 px-2.5 py-1 text-left shadow-xl transition-colors group-hover:border-white/35 group-hover:bg-[#12161f] group-data-[active=true]:border-white/55 group-data-[active=true]:bg-[#002C5F]">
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

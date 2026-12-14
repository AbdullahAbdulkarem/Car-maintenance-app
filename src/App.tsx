import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { ComponentInspectorCard } from './components/ComponentInspectorCard';
import { ControlDock, type StudioViewMode } from './components/ControlDock';
import { Exterior360Viewer } from './components/Exterior360Viewer';
import { OfflineIndicator } from './components/OfflineIndicator';
import { useAppUpdater } from './hooks/useAppUpdater';
import {
  CameraPresetId,
  INITIAL_VEHICLE_STATE,
  VehicleInteractiveState,
} from './domain/accentSpecs';
import {
  AutoRigCalibration,
  AutoRigRole,
  clampEngineBayOffset,
  DEFAULT_AUTO_RIG_CALIBRATION,
  DEFAULT_ENGINE_BAY_OFFSET,
  EngineBayOffset,
  normalizeYawDeg,
} from './domain/autoRigLogic';
import {
  BUNDLED_HYUNDAI_GLB_URL,
  BUNDLED_HYUNDAI_MODEL_NAME,
  CustomModelSummary,
  CustomPartInfo,
} from './domain/customModelLogic';
import {
  computePartInteractionPatch,
  INTERACTIVE_PARTS_CATALOG,
  InteractivePartId,
} from './domain/interactiveComponents';
import { QualityMode, ResolvedQualityTier } from './domain/performanceProfile';
import { MaintenanceGuideStep } from './domain/maintenanceGuides';
import { getExteriorFinish, getInteriorFinish } from './domain/studioLogic';
import { CustomGlbSource } from './three/customGlbLoader';
import {
  clearCustomGlbVault,
  loadCustomGlbFromVault,
  saveCustomGlbToVault,
  updateVaultCalibration,
} from './three/modelStorage';
import { studioAudio } from './three/studioAudio';

// Lazy-load WebGL 3D Viewport & secondary drawers so mobile boot in 360° Exterior mode is instantaneous
const AccentViewport = lazy(() =>
  import('./components/AccentViewport').then((m) => ({ default: m.AccentViewport })),
);
const MaintenanceDrawer = lazy(() =>
  import('./components/MaintenanceDrawer').then((m) => ({ default: m.MaintenanceDrawer })),
);
const PhotoStudioDrawer = lazy(() =>
  import('./components/PhotoStudioDrawer').then((m) => ({ default: m.PhotoStudioDrawer })),
);
const AudioGuideDrawer = lazy(() =>
  import('./components/AudioGuideDrawer').then((m) => ({ default: m.AudioGuideDrawer })),
);
const SpecialistChatDrawer = lazy(() =>
  import('./components/SpecialistChatDrawer').then((m) => ({ default: m.SpecialistChatDrawer })),
);
const ModelImportDrawer = lazy(() =>
  import('./components/ModelImportDrawer').then((m) => ({ default: m.ModelImportDrawer })),
);
const AndroidAppModal = lazy(() =>
  import('./components/AndroidAppModal').then((m) => ({ default: m.AndroidAppModal })),
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal })),
);

type ActiveDrawer = 'none' | 'service' | 'import' | 'photo' | 'audio' | 'chat';

const DEFAULT_BUNDLED_SOURCE: CustomGlbSource = {
  url: BUNDLED_HYUNDAI_GLB_URL,
  fileName: BUNDLED_HYUNDAI_MODEL_NAME,
  isBundledCar: true,
};

const PANEL_TOGGLE_KEYS: Array<keyof VehicleInteractiveState> = [
  'doorsOpen',
  'hoodOpen',
  'trunkOpen',
  'frontBumperOpen',
  'rearBumperOpen',
];

const DETENT_CLICK_KEYS: Array<keyof VehicleInteractiveState> = [
  'paintId',
  'interiorId',
  'environmentId',
  'gearPosition',
  'headlightsOn',
  'hazardsOn',
  'hologramMode',
  'showCalloutPins',
];

export default function App() {
  const [viewMode, setViewMode] = useState<StudioViewMode>('studio-3d');
  const [vehicleState, setVehicleState] = useState<VehicleInteractiveState>(INITIAL_VEHICLE_STATE);
  const [resolvedQuality, setResolvedQuality] = useState<ResolvedQualityTier>('balanced');
  const [activeCamera, setActiveCamera] = useState<CameraPresetId>('hero-front');
  const [cameraTriggerNonce, setCameraTriggerNonce] = useState(0);
  const [selectedPartId, setSelectedPartId] = useState<InteractivePartId | null>(null);
  // Collapse bottom dock by default on mobile (< 768px) so the car owns ~88%+ of the screen on launch
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawer>('none');
  const [mountedDrawers, setMountedDrawers] = useState<Set<ActiveDrawer>>(() => new Set());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [androidModalOpen, setAndroidModalOpen] = useState(false);
  const [exportingGlb, setExportingGlb] = useState(false);
  const updater = useAppUpdater();

  // Launch into the photorealistic 360° 2020 Hyundai Accent GCC studio viewer by default
  // (or restore the user's own uploaded custom .GLB from IndexedDB if present).
  const [customModelSource, setCustomModelSource] = useState<CustomGlbSource | null>(null);
  const [customSummary, setCustomSummary] = useState<CustomModelSummary | null>(null);
  const [customLoading, setCustomLoading] = useState(false);
  const [customError, setCustomError] = useState<string | null>(null);
  const [savedVaultMeta, setSavedVaultMeta] = useState<{
    fileName: string;
    byteLength: number;
  } | null>(null);
  const [autoRigCalibration, setAutoRigCalibration] = useState<AutoRigCalibration>(
    DEFAULT_AUTO_RIG_CALIBRATION,
  );
  const [meshRoleChangeReq, setMeshRoleChangeReq] = useState<{
    meshKey: string;
    role: AutoRigRole;
    nonce: number;
  } | null>(null);
  const exportRiggedGlbRef = useRef<
    (() => Promise<{ fileName: string; byteLength: number }>) | null
  >(null);
  const [selectedCustomPart, setSelectedCustomPart] = useState<CustomPartInfo | null>(null);
  const [isolatedCustomMeshKey, setIsolatedCustomMeshKey] = useState<string | null>(null);
  const [isolatedBuiltInPartId, setIsolatedBuiltInPartId] = useState<InteractivePartId | null>(null);
  const [hiddenCustomMeshKeys, setHiddenCustomMeshKeys] = useState<Set<string>>(() => new Set());
  const [focusCustomMeshReq, setFocusCustomMeshReq] = useState<{
    meshKey: string;
    nonce: number;
  } | null>(null);
  const [focusBuiltInPartReq, setFocusBuiltInPartReq] = useState<{
    partId: InteractivePartId;
    nonce: number;
  } | null>(null);
  const [requestedGuideId, setRequestedGuideId] = useState<string | null>(null);

  const isBundledHyundaiActive =
    customModelSource !== null &&
    !(customModelSource instanceof File) &&
    'isBundledCar' in customModelSource &&
    Boolean(customModelSource.isBundledCar);
  const isSavedVaultActive =
    customModelSource !== null &&
    !(customModelSource instanceof File) &&
    'isSavedVault' in customModelSource &&
    Boolean(customModelSource.isSavedVault);
  const isNonVehicleCustomAsset =
    customSummary !== null && !customSummary.autoRigReport.isVehicle;

  // Restore the user's saved custom .GLB & Auto-Rig calibration from IndexedDB on boot
  useEffect(() => {
    let cancelled = false;
    loadCustomGlbFromVault()
      .then((saved) => {
        if (cancelled || !saved) return;
        setSavedVaultMeta({ fileName: saved.fileName, byteLength: saved.byteLength });
        setAutoRigCalibration(saved.calibration);
        setCustomLoading(true);
        setViewMode('custom-glb');
        setCustomModelSource({
          buffer: saved.glbBuffer,
          fileName: saved.fileName,
          isSavedVault: true,
        });
      })
      .catch(() => {
        // IndexedDB unavailable or empty — stay cleanly on photorealistic 360° studio viewer
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Sync procedural studio audio with mute & live 1.6L engine RPM
  useEffect(() => {
    studioAudio.setMuted(!vehicleState.soundEnabled);
  }, [vehicleState.soundEnabled]);

  useEffect(() => {
    studioAudio.updateEngine(vehicleState.engineRunning, vehicleState.engineRpmTarget);
  }, [vehicleState.engineRunning, vehicleState.engineRpmTarget, vehicleState.soundEnabled]);

  useEffect(() => {
    return () => {
      studioAudio.dispose();
    };
  }, []);

  const updateVehicleState = useCallback((patch: Partial<VehicleInteractiveState>) => {
    setVehicleState((prev) => {
      // Trigger tactile automotive sound effects for state transitions
      let playedPanel = false;
      for (const key of PANEL_TOGGLE_KEYS) {
        if (key in patch && patch[key] !== prev[key]) {
          studioAudio.playPanelThud(Boolean(patch[key]));
          playedPanel = true;
          break;
        }
      }
      if (!playedPanel) {
        for (const key of DETENT_CLICK_KEYS) {
          if (key in patch && patch[key] !== prev[key]) {
            studioAudio.playDetentClick();
            break;
          }
        }
      }
      return { ...prev, ...patch };
    });
  }, []);

  const handleSelectQuality = useCallback((mode: QualityMode) => {
    studioAudio.playDetentClick();
    setVehicleState((prev) => ({ ...prev, qualityMode: mode }));
  }, []);

  const handleSelectViewMode = useCallback((mode: 'studio-3d' | 'exterior-360' | 'engine-3d') => {
    studioAudio.playDetentClick();
    setCustomModelSource(null);
    setCustomSummary(null);
    setSelectedCustomPart(null);
    setIsolatedCustomMeshKey(null);
    setIsolatedBuiltInPartId(null);
    setViewMode(mode);
    if (mode === 'engine-3d') {
      setActiveCamera('engine-bay');
      setCameraTriggerNonce((n) => n + 1);
      setVehicleState((prev) => ({ ...prev, hoodOpen: true }));
    } else {
      setActiveCamera('hero-front');
      setCameraTriggerNonce((n) => n + 1);
      if (mode === 'studio-3d') {
        setVehicleState((prev) => ({ ...prev, hoodOpen: false }));
      }
    }
  }, []);

  const selectCamera = useCallback(
    (preset: CameraPresetId) => {
      studioAudio.playDetentClick();
      setActiveCamera(preset);
      setCameraTriggerNonce((n) => n + 1);
      if (preset === 'engine-bay') {
        if (viewMode === 'exterior-360') {
          setViewMode('engine-3d');
        }
        setVehicleState((prev) => (prev.hoodOpen ? prev : { ...prev, hoodOpen: true }));
      } else if (preset === 'cabin-interior') {
        if (viewMode === 'exterior-360' || viewMode === 'engine-3d') {
          setViewMode('studio-3d');
        }
        setVehicleState((prev) => (prev.doorsOpen ? prev : { ...prev, doorsOpen: true }));
      } else if (preset === 'engine-teardown') {
        if (viewMode === 'exterior-360') {
          setViewMode('engine-3d');
        }
        setVehicleState((prev) => ({
          ...prev,
          hoodOpen: true,
          engineCoverRemoved: true,
          ...(viewMode === 'custom-glb' ? { bodyXray: Math.max(prev.bodyXray, 0.85) } : {}),
          engineExplode: prev.engineExplode < 0.5 ? 1 : prev.engineExplode,
        }));
      } else if (preset === 'stark-overview') {
        if (viewMode === 'exterior-360' || viewMode === 'engine-3d') {
          setViewMode('studio-3d');
        }
        setVehicleState((prev) => ({
          ...prev,
          hoodOpen: true,
          starkExplode: prev.starkExplode < 0.5 ? 1 : prev.starkExplode,
        }));
      } else if (
        viewMode === 'engine-3d' &&
        (preset === 'hero-front' ||
          preset === 'front-grille' ||
          preset === 'side-profile' ||
          preset === 'rear-three-quarter')
      ) {
        setViewMode('studio-3d');
      }
    },
    [viewMode],
  );

  const handleInteractPart = useCallback(
    (partId: InteractivePartId) => {
      const spec = INTERACTIVE_PARTS_CATALOG[partId];
      const isEnginePart =
        spec?.category === 'engine' ||
        spec?.category === 'engine-internal' ||
        Boolean(spec?.requiresHoodOpen) ||
        Boolean(spec?.requiresEngineExplode);
      if (isEnginePart && viewMode === 'exterior-360') {
        setViewMode('engine-3d');
        if (spec?.focusCamera) {
          setActiveCamera(spec.focusCamera);
          setCameraTriggerNonce((n) => n + 1);
        }
      }
      setSelectedCustomPart(null);
      setSelectedPartId(partId);
      setVehicleState((prev) => {
        const patch = computePartInteractionPatch(partId, prev);
        const next = {
          ...prev,
          ...patch,
          ...(spec?.requiresHoodOpen ? { hoodOpen: true } : {}),
          ...(spec?.requiresDoorsOpen ? { doorsOpen: true } : {}),
        };
        if (
          next.doorsOpen !== prev.doorsOpen ||
          next.hoodOpen !== prev.hoodOpen ||
          next.trunkOpen !== prev.trunkOpen
        ) {
          studioAudio.playPanelThud(
            next.doorsOpen !== prev.doorsOpen
              ? next.doorsOpen
              : next.hoodOpen !== prev.hoodOpen
                ? next.hoodOpen
                : next.trunkOpen,
          );
        } else {
          studioAudio.playDetentClick();
        }
        return next;
      });
    },
    [viewMode],
  );

  const handleInspectPartFromDock = useCallback(
    (partId: InteractivePartId, actuate = false) => {
      const spec = INTERACTIVE_PARTS_CATALOG[partId];
      const isEnginePart =
        spec?.category === 'engine' ||
        spec?.category === 'engine-internal' ||
        Boolean(spec?.requiresHoodOpen) ||
        Boolean(spec?.requiresEngineExplode);

      if (isEnginePart && viewMode === 'exterior-360') {
        setViewMode('engine-3d');
      }

      setSelectedCustomPart(null);
      setSelectedPartId(partId);
      if (actuate) {
        studioAudio.playDetentClick();
        setVehicleState((prev) => {
          const patch = computePartInteractionPatch(partId, prev);
          return {
            ...prev,
            ...patch,
            ...(spec?.requiresHoodOpen ? { hoodOpen: true } : {}),
            ...(spec?.requiresDoorsOpen ? { doorsOpen: true } : {}),
          };
        });
      } else if (spec) {
        studioAudio.playDetentClick();
        setVehicleState((prev) => ({
          ...prev,
          ...(spec.requiresHoodOpen ? { hoodOpen: true } : {}),
          ...(spec.requiresDoorsOpen ? { doorsOpen: true } : {}),
          ...(spec.requiresEngineExplode
            ? {
                hoodOpen: true,
                engineCoverRemoved: true,
                ...(viewMode === 'custom-glb' ? { bodyXray: Math.max(prev.bodyXray, 0.85) } : {}),
                engineExplode: prev.engineExplode < 0.5 ? 1 : prev.engineExplode,
              }
            : {}),
          ...(partId === 'front-crash-bar' ? { frontBumperOpen: true } : {}),
          ...(partId === 'rear-bumper' ? { rearBumperOpen: true } : {}),
        }));
        if (activeCamera !== spec.focusCamera || (isEnginePart && viewMode === 'exterior-360')) {
          if (
            spec.focusCamera === 'hero-front' ||
            spec.focusCamera === 'front-grille' ||
            spec.focusCamera === 'side-profile' ||
            spec.focusCamera === 'rear-three-quarter' ||
            spec.focusCamera === 'engine-bay' ||
            spec.focusCamera === 'engine-teardown' ||
            viewMode === 'custom-glb'
          ) {
            selectCamera(spec.focusCamera);
          }
        }
      }
    },
    [activeCamera, selectCamera, viewMode],
  );

  const persistCalibrationIfVault = useCallback(
    (next: AutoRigCalibration) => {
      if (isSavedVaultActive) {
        updateVaultCalibration(next).catch(() => {
          // Ignore storage quota / private-browsing failures silently
        });
      }
    },
    [isSavedVaultActive],
  );

  const handleSelectCustomFile = useCallback((file: File) => {
    setViewMode('custom-glb');
    setCustomLoading(true);
    setCustomError(null);
    setSelectedPartId(null);
    setSelectedCustomPart(null);
    setIsolatedCustomMeshKey(null);
    setHiddenCustomMeshKeys(new Set());
    setAutoRigCalibration(DEFAULT_AUTO_RIG_CALIBRATION);

    file
      .arrayBuffer()
      .then((buffer) => {
        saveCustomGlbToVault(file.name, buffer, DEFAULT_AUTO_RIG_CALIBRATION)
          .then(() => {
            setSavedVaultMeta({ fileName: file.name, byteLength: buffer.byteLength });
          })
          .catch(() => {
            // Even if IndexedDB storage fails (e.g. incognito quota), still load the model live
          });
        setCustomModelSource({
          buffer,
          fileName: file.name,
          isSavedVault: true,
        });
      })
      .catch(() => {
        // Fallback to direct File object if arrayBuffer() fails
        setCustomModelSource(file);
      });
  }, []);

  const handleCustomModelLoaded = useCallback((summary: CustomModelSummary) => {
    setCustomLoading(false);
    setCustomError(null);
    setCustomSummary(summary);
    setVehicleState((prev) => ({ ...prev, starkExplode: 0, engineExplode: 0, bodyXray: 0 }));
  }, []);

  const handleCustomModelSummaryUpdated = useCallback((summary: CustomModelSummary) => {
    setCustomSummary(summary);
  }, []);

  const handleCustomModelError = useCallback((msg: string) => {
    setCustomLoading(false);
    setCustomError(msg);
  }, []);

  const handleClearSavedVault = useCallback(() => {
    studioAudio.playDetentClick();
    clearCustomGlbVault().catch(() => {});
    setSavedVaultMeta(null);
    setAutoRigCalibration(DEFAULT_AUTO_RIG_CALIBRATION);
    setCustomLoading(false);
    setCustomError(null);
    setCustomSummary(null);
    setSelectedPartId(null);
    setSelectedCustomPart(null);
    setIsolatedCustomMeshKey(null);
    setHiddenCustomMeshKeys(new Set());
    setCustomModelSource(null);
    setViewMode('studio-3d');
    setActiveCamera('hero-front');
    setCameraTriggerNonce((n) => n + 1);
  }, []);

  const handleFlipYaw180 = useCallback(() => {
    studioAudio.playDetentClick();
    setAutoRigCalibration((prev) => {
      const next: AutoRigCalibration = {
        ...prev,
        yawOffsetDeg: normalizeYawDeg(prev.yawOffsetDeg + 180),
      };
      persistCalibrationIfVault(next);
      return next;
    });
  }, [persistCalibrationIfVault]);

  const handleRotateYaw90 = useCallback(() => {
    studioAudio.playDetentClick();
    setAutoRigCalibration((prev) => {
      const next: AutoRigCalibration = {
        ...prev,
        yawOffsetDeg: normalizeYawDeg(prev.yawOffsetDeg + 90),
      };
      persistCalibrationIfVault(next);
      return next;
    });
  }, [persistCalibrationIfVault]);

  const handleUpdateEngineBayOffset = useCallback(
    (patch: Partial<EngineBayOffset>) => {
      setAutoRigCalibration((prev) => {
        const next: AutoRigCalibration = {
          ...prev,
          engineBayOffset: clampEngineBayOffset({ ...prev.engineBayOffset, ...patch }),
        };
        persistCalibrationIfVault(next);
        return next;
      });
    },
    [persistCalibrationIfVault],
  );

  const handleResetEngineBayOffset = useCallback(() => {
    studioAudio.playDetentClick();
    setAutoRigCalibration((prev) => {
      const next: AutoRigCalibration = {
        ...prev,
        engineBayOffset: { ...DEFAULT_ENGINE_BAY_OFFSET },
      };
      persistCalibrationIfVault(next);
      return next;
    });
  }, [persistCalibrationIfVault]);

  const handleChangeMeshRole = useCallback(
    (meshKey: string, role: AutoRigRole) => {
      studioAudio.playDetentClick();
      setAutoRigCalibration((prev) => {
        const next: AutoRigCalibration = {
          ...prev,
          roleOverrides: { ...prev.roleOverrides, [meshKey]: role },
        };
        persistCalibrationIfVault(next);
        return next;
      });
      setMeshRoleChangeReq((prev) => ({
        meshKey,
        role,
        nonce: (prev?.nonce ?? 0) + 1,
      }));
    },
    [persistCalibrationIfVault],
  );

  const handleUseBuiltInModel = useCallback(() => {
    studioAudio.playDetentClick();
    setCustomModelSource(null);
    setCustomSummary(null);
    setCustomLoading(false);
    setCustomError(null);
    setSelectedCustomPart(null);
    setIsolatedCustomMeshKey(null);
    setHiddenCustomMeshKeys(new Set());
    setViewMode('studio-3d');
    setActiveCamera('hero-front');
    setCameraTriggerNonce((n) => n + 1);
  }, []);

  const handleUseBundledHyundaiModel = useCallback(() => {
    studioAudio.playDetentClick();
    setViewMode('custom-glb');
    setCustomLoading(true);
    setCustomError(null);
    setSelectedPartId(null);
    setSelectedCustomPart(null);
    setIsolatedCustomMeshKey(null);
    setHiddenCustomMeshKeys(new Set());
    setAutoRigCalibration(DEFAULT_AUTO_RIG_CALIBRATION);
    setCustomModelSource(DEFAULT_BUNDLED_SOURCE);
    setActiveCamera('hero-front');
    setCameraTriggerNonce((n) => n + 1);
  }, []);

  const handleSelectCustomPart = useCallback((part: CustomPartInfo) => {
    studioAudio.playDetentClick();
    setSelectedPartId(null);
    setSelectedCustomPart(part);
    setFocusCustomMeshReq((prev) => ({
      meshKey: part.meshKey,
      nonce: (prev?.nonce ?? 0) + 1,
    }));
  }, []);

  const handleToggleHideCustomPart = useCallback((meshKey: string) => {
    setHiddenCustomMeshKeys((prev) => {
      const next = new Set(prev);
      if (next.has(meshKey)) next.delete(meshKey);
      else next.add(meshKey);
      return next;
    });
  }, []);

  const handleToggleIsolateCustomPart = useCallback((meshKey: string) => {
    setIsolatedCustomMeshKey((prev) => (prev === meshKey ? null : meshKey));
  }, []);

  const handleToggleIsolateBuiltInPart = useCallback((partId: InteractivePartId) => {
    studioAudio.playDetentClick();
    setIsolatedBuiltInPartId((prev) => (prev === partId ? null : partId));
  }, []);

  const handleFocusBuiltInPart = useCallback((partId: InteractivePartId) => {
    studioAudio.playDetentClick();
    setFocusBuiltInPartReq((prev) => ({ partId, nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);

  const handleResetAll = useCallback(() => {
    studioAudio.playDetentClick();
    setVehicleState(INITIAL_VEHICLE_STATE);
    setSelectedPartId(null);
    setSelectedCustomPart(null);
    setIsolatedCustomMeshKey(null);
    setIsolatedBuiltInPartId(null);
    setHiddenCustomMeshKeys(new Set());
    setCustomModelSource(null);
    setCustomSummary(null);
    setViewMode('studio-3d');
    setActiveCamera('hero-front');
    setCameraTriggerNonce((n) => n + 1);
  }, []);

  const handleFocusEngineBay = useCallback(() => {
    if (viewMode === 'exterior-360') {
      setViewMode('engine-3d');
    }
    setVehicleState((prev) => ({
      ...prev,
      hoodOpen: true,
      ...(viewMode === 'custom-glb' ? { bodyXray: Math.max(prev.bodyXray, 0.85) } : {}),
    }));
    selectCamera('engine-bay');
  }, [selectCamera, viewMode]);

  // Keyboard shortcuts: 'H' toggles Cinema Mode, 'Escape' closes active inspector/modals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSettingsOpen(false);
        setSelectedPartId(null);
        setSelectedCustomPart(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSelectDrawer = useCallback((next: ActiveDrawer) => {
    studioAudio.playDetentClick();
    if (next !== 'none') {
      setMountedDrawers((prev) => {
        if (prev.has(next)) return prev;
        const copy = new Set(prev);
        copy.add(next);
        return copy;
      });
    }
    setActiveDrawer(next);
    if (next !== 'none') {
      setDockCollapsed(true);
    }
  }, []);

  const handleApplyGuideStep = useCallback(
    (step: MaintenanceGuideStep) => {
      if (viewMode !== 'custom-glb' && viewMode !== 'studio-3d') {
        const isEngineStep =
          step.cameraPreset === 'engine-bay' ||
          step.cameraPreset === 'engine-teardown' ||
          Boolean(step.statePatch.hoodOpen);
        setViewMode(isEngineStep ? 'engine-3d' : 'studio-3d');
      }
      updateVehicleState(step.statePatch);
      selectCamera(step.cameraPreset);
      setSelectedCustomPart(null);
      setSelectedPartId(step.partId);
    },
    [selectCamera, updateVehicleState, viewMode],
  );

  const handleStartMaintenanceGuide = useCallback(
    (guideId: string) => {
      setRequestedGuideId(guideId);
      handleSelectDrawer('service');
    },
    [handleSelectDrawer],
  );

  const handleExportGlb = useCallback(async () => {
    if (exportingGlb) return;
    studioAudio.playDetentClick();
    setExportingGlb(true);
    try {
      if (exportRiggedGlbRef.current) {
        await exportRiggedGlbRef.current();
      } else {
        const { exportAccent2020GccGlb } = await import('./three/exportAccentGlb');
        await exportAccent2020GccGlb(
          getExteriorFinish(vehicleState.paintId),
          getInteriorFinish(vehicleState.interiorId),
        );
      }
    } finally {
      setExportingGlb(false);
    }
  }, [exportingGlb, vehicleState.interiorId, vehicleState.paintId]);

  const navItems: Array<{ id: ActiveDrawer; label: string; shortLabel: string }> = [
    { id: 'none', label: 'Studio', shortLabel: 'Studio' },
    { id: 'service', label: 'Service', shortLabel: 'Service' },
    { id: 'photo', label: 'Photo', shortLabel: 'Photo' },
    { id: 'audio', label: 'Audio', shortLabel: 'Audio' },
    { id: 'chat', label: 'Specialist', shortLabel: 'Ask' },
  ];

  const isExterior360 = viewMode === 'exterior-360';
  const isStudio3D = viewMode === 'studio-3d';
  const handleHeaderPrimaryCta = () => {
    if (isStudio3D) {
      handleSelectViewMode('exterior-360');
    } else {
      handleSelectViewMode('studio-3d');
    }
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#07080a] text-neutral-100">
      {/* Strict 3-Zone Top Bar Contract with Android Safe-Area Inset */}
      <header className="pt-safe fixed inset-x-0 top-0 z-30 border-b border-white/10 bg-[#07080a]/95">
        <div className="flex h-14 items-center justify-between gap-1.5 px-2.5 sm:gap-8 sm:px-6">
          <h1 className="shrink-0 whitespace-nowrap font-[family-name:var(--font-display)] text-xs font-semibold tracking-tight text-white sm:text-base">
            <span className="sm:hidden">Accent &apos;20</span>
            <span className="hidden sm:inline">2020 Hyundai Accent GCC</span>
          </h1>

          <nav
            aria-label="Studio Workspace Sections"
            className="flex items-center gap-2.5 sm:gap-7"
          >
            {navItems.map((item) => {
              const active = activeDrawer === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`nav-${item.id}`}
                  onClick={() => handleSelectDrawer(item.id)}
                  aria-current={active ? 'page' : undefined}
                  aria-label={item.label}
                  className={`relative shrink-0 whitespace-nowrap py-2 text-[11px] font-medium transition-colors sm:text-sm ${
                    active ? 'text-white' : 'text-neutral-400 hover:text-neutral-100'
                  }`}
                >
                  <span className="sm:hidden">{item.shortLabel}</span>
                  <span className="hidden sm:inline">{item.label}</span>
                  {active && (
                    <span
                      className="absolute inset-x-0 -bottom-[11px] h-[2px] bg-white"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center">
            <button
              type="button"
              data-testid="header-mode-cta"
              onClick={handleHeaderPrimaryCta}
              className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-lg px-2.5 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70 sm:min-h-[36px] sm:px-4 sm:text-xs ${
                isStudio3D
                  ? 'border border-white/25 bg-white/12 text-white hover:bg-white/18'
                  : 'bg-[#002C5F] text-white hover:bg-[#003b7e]'
              }`}
            >
              <span className="sm:hidden">{isStudio3D ? '360°' : '3D Car'}</span>
              <span className="hidden sm:inline">
                {isStudio3D ? '360° Photo' : '3D Accent Model'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Unobstructed Studio Viewport (Photorealistic 360° Exterior OR On-Demand 3D Engine Bay / Custom .GLB) */}
      <main
        className="h-full w-full pt-14"
        data-testid="accent-studio-main"
        data-view-mode={viewMode}
        data-paint={vehicleState.paintId}
        data-interior={vehicleState.interiorId}
        data-doors={vehicleState.doorsOpen ? 'open' : 'closed'}
        data-hood={vehicleState.hoodOpen ? 'open' : 'closed'}
        data-trunk={vehicleState.trunkOpen ? 'open' : 'closed'}
        data-lights={vehicleState.headlightsOn ? 'on' : 'off'}
        data-engine={vehicleState.engineRunning ? 'running' : 'off'}
        data-gear={vehicleState.gearPosition}
        data-screen={vehicleState.infotainmentMode}
        data-cover={vehicleState.engineCoverRemoved ? 'removed' : 'installed'}
        data-front-bumper={vehicleState.frontBumperOpen ? 'open' : 'closed'}
        data-rear-bumper={vehicleState.rearBumperOpen ? 'open' : 'closed'}
        data-stark-explode={String(Math.round(vehicleState.starkExplode * 100))}
        data-engine-explode={String(Math.round(vehicleState.engineExplode * 100))}
        data-body-xray={String(Math.round(vehicleState.bodyXray * 100))}
        data-hologram={vehicleState.hologramMode ? 'on' : 'off'}
        data-pins={vehicleState.showCalloutPins ? 'on' : 'off'}
        data-custom-model={customSummary ? customSummary.fileName : viewMode}
        data-quality-mode={vehicleState.qualityMode}
        data-quality-tier={resolvedQuality}
        data-selected-part={selectedCustomPart?.meshKey ?? selectedPartId ?? 'none'}
        data-camera={activeCamera}
        data-drawer={activeDrawer}
      >
        {isExterior360 ? (
          <Exterior360Viewer
            vehicleState={vehicleState}
            activeCameraPreset={activeCamera}
            cameraTriggerNonce={cameraTriggerNonce}
            dockCollapsed={dockCollapsed}
            rightDrawerOpen={activeDrawer !== 'none'}
            onOpenEngine3D={() => handleSelectViewMode('engine-3d')}
            onInspectPart={(partId) => handleInspectPartFromDock(partId, false)}
          />
        ) : (
          <Suspense
            fallback={
              <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[#07080a] text-center">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-white/20 border-t-white" />
                <span className="text-xs font-medium text-neutral-300">
                  {viewMode === 'engine-3d'
                    ? 'Preparing 3D 1.6L Smartstream Engine Bay…'
                    : 'Loading 3D Studio Viewport…'}
                </span>
              </div>
            }
          >
            <AccentViewport
              engineOnlyMode={viewMode === 'engine-3d'}
              vehicleState={vehicleState}
              activeCameraPreset={activeCamera}
              cameraTriggerNonce={cameraTriggerNonce}
              customModelSource={customModelSource}
              autoRigCalibration={autoRigCalibration}
              meshRoleChangeReq={meshRoleChangeReq}
              exportRiggedGlbRef={exportRiggedGlbRef}
              isolatedCustomMeshKey={isolatedCustomMeshKey}
              hiddenCustomMeshKeys={hiddenCustomMeshKeys}
              focusCustomMeshReq={focusCustomMeshReq}
              selectedPartId={selectedPartId}
              selectedCustomMeshKey={selectedCustomPart?.meshKey ?? null}
              isolatedBuiltInPartId={isolatedBuiltInPartId}
              focusBuiltInPartReq={focusBuiltInPartReq}
              onInteractPart={handleInteractPart}
              onSelectCustomPart={handleSelectCustomPart}
              onClearSelectedPart={() => {
                setSelectedPartId(null);
                setSelectedCustomPart(null);
              }}
              onResolvedQualityChange={setResolvedQuality}
              onCustomModelLoaded={handleCustomModelLoaded}
              onCustomModelSummaryUpdated={handleCustomModelSummaryUpdated}
              onCustomModelError={handleCustomModelError}
              onDropGlbFile={(file) => {
                handleSelectCustomFile(file);
                handleSelectDrawer('import');
              }}
            />
          </Suspense>
        )}
      </main>

      {/* Contextual Component Inspector Card (Bottom Sheet on mobile, Top-Left Card on desktop) */}
      {(selectedPartId || selectedCustomPart) && (activeDrawer === 'none' || activeDrawer === 'import') && (
        <ComponentInspectorCard
          partId={selectedPartId}
          customPart={selectedCustomPart}
          vehicleState={vehicleState}
          isCustomIsolated={
            selectedCustomPart !== null && isolatedCustomMeshKey === selectedCustomPart.meshKey
          }
          isCustomHidden={
            selectedCustomPart !== null && hiddenCustomMeshKeys.has(selectedCustomPart.meshKey)
          }
          isBuiltInIsolated={selectedPartId !== null && isolatedBuiltInPartId === selectedPartId}
          onActuate={handleInteractPart}
          onFocusCamera={selectCamera}
          onFocusBuiltInPart={handleFocusBuiltInPart}
          onToggleIsolateBuiltIn={handleToggleIsolateBuiltInPart}
          onStartMaintenanceGuide={handleStartMaintenanceGuide}
          onFocusCustomMesh={(meshKey) =>
            setFocusCustomMeshReq((prev) => ({ meshKey, nonce: (prev?.nonce ?? 0) + 1 }))
          }
          onToggleIsolateCustom={handleToggleIsolateCustomPart}
          onToggleHideCustom={handleToggleHideCustomPart}
          onClose={() => {
            setSelectedPartId(null);
            setSelectedCustomPart(null);
            setIsolatedBuiltInPartId(null);
          }}
        />
      )}

      {/* Sleek Touch-Swipeable OEM Bottom Sheet HUD */}
      <ControlDock
        viewMode={viewMode}
        state={vehicleState}
        resolvedQuality={resolvedQuality}
        customSummary={customSummary}
        isBundledHyundai={isBundledHyundaiActive}
        activeCamera={activeCamera}
        selectedPartId={selectedPartId}
        collapsed={dockCollapsed}
        rightDrawerOpen={activeDrawer !== 'none'}
        onSetCollapsed={setDockCollapsed}
        onSelectViewMode={handleSelectViewMode}
        onUpdateState={updateVehicleState}
        onSelectCamera={selectCamera}
        onInspectPart={handleInspectPartFromDock}
        onSwitchChassisMode={(mode) => {
          if (mode === 'glb') handleUseBundledHyundaiModel();
          else handleUseBuiltInModel();
        }}
        onOpenImportDrawer={() => handleSelectDrawer('import')}
        onOpenSettings={() => {
          studioAudio.playDetentClick();
          setSettingsOpen(true);
        }}
        hasAppUpdateReady={updater.status === 'ready-to-apply' && Boolean(updater.pendingBundleId)}
      />

      {/* Code-Split Contextual Slide-Over Drawers & Modals */}
      <Suspense fallback={null}>
        {mountedDrawers.has('service') && (
          <MaintenanceDrawer
            open={activeDrawer === 'service'}
            initialGuideId={requestedGuideId}
            onClose={() => handleSelectDrawer('none')}
            onApplyGuideStep={handleApplyGuideStep}
          />
        )}

        {mountedDrawers.has('import') && (
          <ModelImportDrawer
            open={activeDrawer === 'import'}
            onClose={() => handleSelectDrawer('none')}
            customSummary={customSummary}
            isBundledHyundai={isBundledHyundaiActive}
            savedVaultMeta={savedVaultMeta}
            autoRigCalibration={autoRigCalibration}
            loading={customLoading}
            error={customError}
            selectedCustomMeshKey={selectedCustomPart?.meshKey ?? null}
            isolatedCustomMeshKey={isolatedCustomMeshKey}
            hiddenMeshKeys={hiddenCustomMeshKeys}
            onSelectFile={handleSelectCustomFile}
            onClearSavedVault={handleClearSavedVault}
            onFlipYaw180={handleFlipYaw180}
            onRotateYaw90={handleRotateYaw90}
            onUpdateEngineBayOffset={handleUpdateEngineBayOffset}
            onResetEngineBayOffset={handleResetEngineBayOffset}
            onChangeMeshRole={handleChangeMeshRole}
            onUseBuiltInModel={handleUseBuiltInModel}
            onUseBundledHyundai={handleUseBundledHyundaiModel}
            onExportGlb={handleExportGlb}
            exportingGlb={exportingGlb}
            onSelectCustomPart={handleSelectCustomPart}
            onToggleHidePart={handleToggleHideCustomPart}
            onToggleIsolatePart={handleToggleIsolateCustomPart}
          />
        )}

        {mountedDrawers.has('photo') && (
          <PhotoStudioDrawer
            open={activeDrawer === 'photo'}
            onClose={() => handleSelectDrawer('none')}
            vehicleState={vehicleState}
          />
        )}

        {mountedDrawers.has('audio') && (
          <AudioGuideDrawer
            open={activeDrawer === 'audio'}
            onClose={() => handleSelectDrawer('none')}
            onSelectCamera={selectCamera}
            onFocusEngineBay={handleFocusEngineBay}
          />
        )}

        {mountedDrawers.has('chat') && (
          <SpecialistChatDrawer
            open={activeDrawer === 'chat'}
            onClose={() => handleSelectDrawer('none')}
            vehicleState={vehicleState}
          />
        )}

        {settingsOpen && (
          <SettingsModal
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            qualityMode={vehicleState.qualityMode}
            resolvedQuality={resolvedQuality}
            soundEnabled={vehicleState.soundEnabled}
            hasAppUpdateReady={
              updater.status === 'ready-to-apply' && Boolean(updater.pendingBundleId)
            }
            currentVersion={updater.currentVersion}
            onSelectQuality={handleSelectQuality}
            onToggleSound={() => updateVehicleState({ soundEnabled: !vehicleState.soundEnabled })}
            onOpenImportDrawer={() => handleSelectDrawer('import')}
            onExportGlb={handleExportGlb}
            exportingGlb={exportingGlb}
            onOpenAndroidApp={() => setAndroidModalOpen(true)}
            onResetAll={handleResetAll}
          />
        )}

        {androidModalOpen && (
          <AndroidAppModal
            open={androidModalOpen}
            onClose={() => setAndroidModalOpen(false)}
            currentVersion={updater.currentVersion}
            repoSlug={updater.repoSlug}
            onSaveRepoSlug={updater.setRepoSlug}
            updateStatus={updater.status}
            remoteRelease={updater.remoteRelease}
            pendingBundleId={updater.pendingBundleId}
            errorMessage={updater.errorMessage}
            releaseUrls={updater.releaseUrls}
            onCheckUpdate={updater.checkForUpdate}
            onApplyUpdate={updater.applyPendingUpdate}
          />
        )}
      </Suspense>

      {/* Subtle Non-Blocking Auto-Update Progress on Native Android APK */}
      {updater.isNativeApk && updater.status === 'downloading' && !androidModalOpen && (
        <div
          role="status"
          className="fixed top-16 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-white/15 bg-[#0b0d11]/95 px-3.5 py-2 text-xs text-neutral-200 shadow-2xl"
        >
          <span className="whitespace-nowrap">
            Updating to {updater.remoteRelease?.version || 'latest'}…
          </span>
        </div>
      )}

      {/* Native Android APK OTA Update Ready Banner (manual check fallback) */}
      {updater.pendingBundleId && updater.status === 'ready-to-apply' && !androidModalOpen && (
        <div
          role="status"
          className="fixed top-16 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-white/20 bg-[#0b0d11]/95 px-4 py-2 text-xs text-neutral-100 shadow-2xl"
        >
          <span className="whitespace-nowrap">
            Update ready · {updater.remoteRelease?.version}
          </span>
          <button
            type="button"
            onClick={() => updater.applyPendingUpdate()}
            className="rounded-md bg-[#002C5F] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#003b7e]"
          >
            Apply Now
          </button>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}

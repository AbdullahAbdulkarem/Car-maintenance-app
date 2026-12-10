import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AccentViewport } from './components/AccentViewport';
import { ComponentInspectorCard } from './components/ComponentInspectorCard';
import { ControlDock } from './components/ControlDock';
import { OfflineIndicator } from './components/OfflineIndicator';
import { useAppUpdater } from './hooks/useAppUpdater';
import {
  CameraPresetId,
  INITIAL_VEHICLE_STATE,
  VehicleInteractiveState,
} from './domain/accentSpecs';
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
import { studioAudio } from './three/studioAudio';

// Code-split secondary drawers & modals so initial mobile boot stays ultra-lean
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
  const [vehicleState, setVehicleState] = useState<VehicleInteractiveState>(INITIAL_VEHICLE_STATE);
  const [resolvedQuality, setResolvedQuality] = useState<ResolvedQualityTier>('balanced');
  const [activeCamera, setActiveCamera] = useState<CameraPresetId>('hero-front');
  const [cameraTriggerNonce, setCameraTriggerNonce] = useState(0);
  const [selectedPartId, setSelectedPartId] = useState<InteractivePartId | null>(null);
  // Collapse bottom dock by default on mobile (< 768px) so the car owns ~90% of the screen on launch
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false,
  );
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawer>('none');
  const [mountedDrawers, setMountedDrawers] = useState<Set<ActiveDrawer>>(() => new Set());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [androidModalOpen, setAndroidModalOpen] = useState(false);
  const [exportingGlb, setExportingGlb] = useState(false);
  const updater = useAppUpdater();

  // Default to the millimeter-accurate 2022 Hyundai Accent (Saudi Arabia / GCC) articulated 3D model;
  // custom or legacy .GLB models remain loadable on demand via Model Manager.
  const [customModelSource, setCustomModelSource] = useState<CustomGlbSource | null>(null);
  const [customSummary, setCustomSummary] = useState<CustomModelSummary | null>(null);
  const [customLoading, setCustomLoading] = useState(false);
  const [customError, setCustomError] = useState<string | null>(null);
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
    Boolean(customModelSource.isBundledCar);
  const isExternalCustomModel = customSummary !== null && !isBundledHyundaiActive;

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

  const selectCamera = useCallback((preset: CameraPresetId) => {
    studioAudio.playDetentClick();
    setActiveCamera(preset);
    setCameraTriggerNonce((n) => n + 1);
    if (preset === 'engine-bay') {
      setVehicleState((prev) => (prev.hoodOpen ? prev : { ...prev, hoodOpen: true }));
    } else if (preset === 'cabin-interior') {
      setVehicleState((prev) => (prev.doorsOpen ? prev : { ...prev, doorsOpen: true }));
    } else if (preset === 'engine-teardown') {
      setVehicleState((prev) => ({
        ...prev,
        hoodOpen: true,
        engineCoverRemoved: true,
        bodyXray: Math.max(prev.bodyXray, 0.85),
        engineExplode: prev.engineExplode < 0.5 ? 1 : prev.engineExplode,
      }));
    } else if (preset === 'stark-overview') {
      setVehicleState((prev) => ({
        ...prev,
        hoodOpen: true,
        starkExplode: prev.starkExplode < 0.5 ? 1 : prev.starkExplode,
      }));
    }
  }, []);

  const handleInteractPart = useCallback((partId: InteractivePartId) => {
    const spec = INTERACTIVE_PARTS_CATALOG[partId];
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
  }, []);

  const handleInspectPartFromDock = useCallback(
    (partId: InteractivePartId, actuate = false) => {
      const spec = INTERACTIVE_PARTS_CATALOG[partId];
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
                bodyXray: Math.max(prev.bodyXray, 0.85),
                engineExplode: prev.engineExplode < 0.5 ? 1 : prev.engineExplode,
              }
            : {}),
          ...(partId === 'front-crash-bar' ? { frontBumperOpen: true } : {}),
          ...(partId === 'rear-bumper' ? { rearBumperOpen: true } : {}),
        }));
        if (activeCamera !== spec.focusCamera) {
          selectCamera(spec.focusCamera);
        }
      }
    },
    [activeCamera, selectCamera],
  );

  const handleSelectCustomFile = useCallback((file: File) => {
    setCustomLoading(true);
    setCustomError(null);
    setSelectedPartId(null);
    setSelectedCustomPart(null);
    setIsolatedCustomMeshKey(null);
    setHiddenCustomMeshKeys(new Set());
    setCustomModelSource(file);
  }, []);

  const handleCustomModelLoaded = useCallback((summary: CustomModelSummary) => {
    setCustomLoading(false);
    setCustomError(null);
    setCustomSummary(summary);
    setVehicleState((prev) => ({ ...prev, starkExplode: 0, engineExplode: 0, bodyXray: 0 }));
  }, []);

  const handleCustomModelError = useCallback((msg: string) => {
    setCustomLoading(false);
    setCustomError(msg);
    setCustomModelSource(null);
  }, []);

  const handleUseBuiltInModel = useCallback(() => {
    studioAudio.playDetentClick();
    setCustomModelSource(null);
    setCustomSummary(null);
    setCustomLoading(false);
    setCustomError(null);
    setSelectedCustomPart(null);
    setIsolatedCustomMeshKey(null);
    setHiddenCustomMeshKeys(new Set());
    setActiveCamera('hero-front');
    setCameraTriggerNonce((n) => n + 1);
  }, []);

  const handleUseBundledHyundaiModel = useCallback(() => {
    studioAudio.playDetentClick();
    setCustomLoading(true);
    setCustomError(null);
    setSelectedPartId(null);
    setSelectedCustomPart(null);
    setIsolatedCustomMeshKey(null);
    setHiddenCustomMeshKeys(new Set());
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
    setActiveCamera('hero-front');
    setCameraTriggerNonce((n) => n + 1);
  }, []);

  const handleFocusEngineBay = useCallback(() => {
    setVehicleState((prev) => ({ ...prev, hoodOpen: true, bodyXray: Math.max(prev.bodyXray, 0.85) }));
    selectCamera('engine-bay');
  }, [selectCamera]);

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
      updateVehicleState(step.statePatch);
      selectCamera(step.cameraPreset);
      setSelectedCustomPart(null);
      setSelectedPartId(step.partId);
    },
    [selectCamera, updateVehicleState],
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
      const { exportAccent2022KsaGlb } = await import('./three/exportAccentGlb');
      await exportAccent2022KsaGlb(
        getExteriorFinish(vehicleState.paintId),
        getInteriorFinish(vehicleState.interiorId),
      );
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

  const isExploded = vehicleState.starkExplode > 0.5;
  const handleHeaderPrimaryCta = () => {
    if (isExploded) {
      updateVehicleState({
        starkExplode: 0,
        engineExplode: 0,
        bodyXray: 0,
        sectionCut: 0,
        frontBumperOpen: false,
        rearBumperOpen: false,
        hoodOpen: false,
        doorsOpen: false,
        trunkOpen: false,
      });
      selectCamera('hero-front');
    } else {
      const autoLiveMotion = resolvedQuality !== 'fast';
      updateVehicleState({
        starkExplode: 1,
        engineExplode: isExternalCustomModel ? 0 : 0.85,
        bodyXray: isExternalCustomModel ? 0 : 0.82,
        hoodOpen: true,
        engineCoverRemoved: true,
        frontBumperOpen: true,
        rearBumperOpen: true,
        engineRunning: isExternalCustomModel ? false : autoLiveMotion,
        engineRpmTarget: !isExternalCustomModel && autoLiveMotion ? 1400 : 0,
      });
      if (!isExternalCustomModel) selectCamera('stark-overview');
    }
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#07080a] text-neutral-100">
      {/* Strict 3-Zone Top Bar Contract with Android Safe-Area Inset */}
      <header className="pt-safe fixed inset-x-0 top-0 z-30 border-b border-white/10 bg-[#07080a]/95">
        <div className="flex h-14 items-center justify-between gap-2 px-3 sm:gap-8 sm:px-6">
          <h1 className="shrink-0 whitespace-nowrap font-[family-name:var(--font-display)] text-sm font-semibold tracking-tight text-white sm:text-base">
            <span className="sm:hidden">Accent 2022</span>
            <span className="hidden sm:inline">2022 Hyundai Accent GCC</span>
          </h1>

          <nav
            aria-label="Studio Workspace Sections"
            className="flex items-center gap-3.5 sm:gap-7"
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
                  className={`relative shrink-0 whitespace-nowrap py-2 text-xs font-medium transition-colors sm:text-sm ${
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
              data-testid="header-explode-cta"
              onClick={handleHeaderPrimaryCta}
              className={`min-h-[36px] shrink-0 whitespace-nowrap rounded-lg px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70 sm:px-4 ${
                isExploded
                  ? 'border border-white/25 bg-white/12 text-white hover:bg-white/18'
                  : 'bg-[#002C5F] text-white hover:bg-[#003b7e]'
              }`}
            >
              <span className="sm:hidden">{isExploded ? 'Assemble' : 'Explode'}</span>
              <span className="hidden sm:inline">{isExploded ? 'Reassemble' : 'Explode View'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Unobstructed 3D Studio Viewport */}
      <main
        className="h-full w-full pt-14"
        data-testid="accent-studio-main"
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
        data-custom-model={customSummary ? customSummary.fileName : 'built-in'}
        data-quality-mode={vehicleState.qualityMode}
        data-quality-tier={resolvedQuality}
        data-selected-part={selectedCustomPart?.meshKey ?? selectedPartId ?? 'none'}
        data-camera={activeCamera}
        data-drawer={activeDrawer}
      >
        <AccentViewport
          vehicleState={vehicleState}
          activeCameraPreset={activeCamera}
          cameraTriggerNonce={cameraTriggerNonce}
          customModelSource={customModelSource}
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
          onCustomModelError={handleCustomModelError}
          onDropGlbFile={(file) => {
            handleSelectCustomFile(file);
            handleSelectDrawer('import');
          }}
        />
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
        state={vehicleState}
        resolvedQuality={resolvedQuality}
        customSummary={isExternalCustomModel ? customSummary : null}
        isBundledHyundai={isBundledHyundaiActive}
        activeCamera={activeCamera}
        selectedPartId={selectedPartId}
        collapsed={dockCollapsed}
        rightDrawerOpen={activeDrawer !== 'none'}
        onSetCollapsed={setDockCollapsed}
        onUpdateState={updateVehicleState}
        onSelectCamera={selectCamera}
        onInspectPart={handleInspectPartFromDock}
        onSwitchChassisMode={(mode) => {
          if (mode === 'glb') handleUseBundledHyundaiModel();
          else handleUseBuiltInModel();
        }}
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
            loading={customLoading}
            error={customError}
            selectedCustomMeshKey={selectedCustomPart?.meshKey ?? null}
            isolatedCustomMeshKey={isolatedCustomMeshKey}
            hiddenMeshKeys={hiddenCustomMeshKeys}
            onSelectFile={handleSelectCustomFile}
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

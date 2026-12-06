import { useCallback, useEffect, useState } from 'react';
import { AccentViewport } from './components/AccentViewport';
import { AndroidAppModal } from './components/AndroidAppModal';
import { AudioGuideDrawer } from './components/AudioGuideDrawer';
import { ComponentInspectorCard } from './components/ComponentInspectorCard';
import { ControlDock } from './components/ControlDock';
import { ModelImportDrawer } from './components/ModelImportDrawer';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PhotoStudioDrawer } from './components/PhotoStudioDrawer';
import { SpecialistChatDrawer } from './components/SpecialistChatDrawer';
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
import { CustomGlbSource } from './three/customGlbLoader';

type ActiveDrawer = 'none' | 'import' | 'photo' | 'audio' | 'chat';

const DEFAULT_BUNDLED_SOURCE: CustomGlbSource = {
  url: BUNDLED_HYUNDAI_GLB_URL,
  fileName: BUNDLED_HYUNDAI_MODEL_NAME,
  isBundledCar: true,
};

export default function App() {
  const [vehicleState, setVehicleState] = useState<VehicleInteractiveState>(INITIAL_VEHICLE_STATE);
  const [resolvedQuality, setResolvedQuality] = useState<ResolvedQualityTier>('balanced');
  const [activeCamera, setActiveCamera] = useState<CameraPresetId>('hero-front');
  const [cameraTriggerNonce, setCameraTriggerNonce] = useState(0);
  const [selectedPartId, setSelectedPartId] = useState<InteractivePartId | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activeDrawer, setActiveDrawer] = useState<ActiveDrawer>('none');
  const [androidModalOpen, setAndroidModalOpen] = useState(false);
  const updater = useAppUpdater();

  // Bundled Real Hyundai .GLB (default) + Custom .GLB / .GLTF Model State
  const [customModelSource, setCustomModelSource] = useState<CustomGlbSource | null>(
    DEFAULT_BUNDLED_SOURCE,
  );
  const [customSummary, setCustomSummary] = useState<CustomModelSummary | null>(null);
  const [customLoading, setCustomLoading] = useState(true);
  const [customError, setCustomError] = useState<string | null>(null);
  const [selectedCustomPart, setSelectedCustomPart] = useState<CustomPartInfo | null>(null);
  const [isolatedCustomMeshKey, setIsolatedCustomMeshKey] = useState<string | null>(null);
  const [hiddenCustomMeshKeys, setHiddenCustomMeshKeys] = useState<Set<string>>(() => new Set());
  const [focusCustomMeshReq, setFocusCustomMeshReq] = useState<{
    meshKey: string;
    nonce: number;
  } | null>(null);

  const isBundledHyundaiActive =
    customModelSource !== null &&
    !(customModelSource instanceof File) &&
    Boolean(customModelSource.isBundledCar);
  const isExternalCustomModel = customSummary !== null && !isBundledHyundaiActive;

  const handleCycleQuality = useCallback(() => {
    setVehicleState((prev) => {
      const currentEffective = prev.qualityMode === 'auto' ? resolvedQuality : prev.qualityMode;
      const order: QualityMode[] = ['fast', 'balanced', 'ultra'];
      const idx = order.indexOf(currentEffective);
      const next = order[(idx + 1) % order.length];
      return { ...prev, qualityMode: next };
    });
  }, [resolvedQuality]);

  const updateVehicleState = useCallback((patch: Partial<VehicleInteractiveState>) => {
    setVehicleState((prev) => ({ ...prev, ...patch }));
  }, []);

  const selectCamera = useCallback((preset: CameraPresetId) => {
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
      return {
        ...prev,
        ...patch,
        ...(spec?.requiresHoodOpen ? { hoodOpen: true } : {}),
        ...(spec?.requiresDoorsOpen ? { doorsOpen: true } : {}),
      };
    });
  }, []);

  const handleInspectPartFromDock = useCallback(
    (partId: InteractivePartId, actuate = false) => {
      const spec = INTERACTIVE_PARTS_CATALOG[partId];
      setSelectedCustomPart(null);
      setSelectedPartId(partId);
      if (actuate) {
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
        setVehicleState((prev) => ({
          ...prev,
          ...(spec.requiresHoodOpen ? { hoodOpen: true } : {}),
          ...(spec.requiresDoorsOpen ? { doorsOpen: true } : {}),
          ...(spec.requiresEngineExplode
            ? {
                hoodOpen: true,
                engineCoverRemoved: true,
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
    setVehicleState((prev) => ({ ...prev, starkExplode: 0, engineExplode: 0 }));
  }, []);

  const handleCustomModelError = useCallback((msg: string) => {
    setCustomLoading(false);
    setCustomError(msg);
    setCustomModelSource(null);
  }, []);

  const handleUseBuiltInModel = useCallback(() => {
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

  const handleResetAll = useCallback(() => {
    setVehicleState(INITIAL_VEHICLE_STATE);
    setSelectedPartId(null);
    setSelectedCustomPart(null);
    setIsolatedCustomMeshKey(null);
    setHiddenCustomMeshKeys(new Set());
    setActiveCamera('hero-front');
    setCameraTriggerNonce((n) => n + 1);
  }, []);

  const handleFocusEngineBay = useCallback(() => {
    setVehicleState((prev) => ({ ...prev, hoodOpen: true }));
    selectCamera('engine-bay');
  }, [selectCamera]);

  // Keyboard shortcuts: 'H' toggles Cinema Mode, 'Escape' closes active inspector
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
        setSelectedPartId(null);
        setSelectedCustomPart(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSelectDrawer = useCallback((next: ActiveDrawer) => {
    setActiveDrawer(next);
    if (next !== 'none' && next !== 'import') {
      setDockCollapsed(true);
    } else {
      setDockCollapsed(false);
    }
  }, []);

  const navItems: Array<{ id: ActiveDrawer; label: string; shortLabel: string }> = [
    { id: 'none', label: '3D Studio', shortLabel: '3D' },
    { id: 'import', label: 'Import 3D', shortLabel: 'Import' },
    { id: 'photo', label: 'Photo', shortLabel: 'Photo' },
    { id: 'audio', label: 'Audio', shortLabel: 'Audio' },
    { id: 'chat', label: 'Specialist', shortLabel: 'Chat' },
  ];

  const isExploded = vehicleState.starkExplode > 0.5;
  const handleHeaderPrimaryCta = () => {
    if (isExploded) {
      updateVehicleState({
        starkExplode: 0,
        engineExplode: 0,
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
    <div className="relative h-screen w-screen overflow-hidden bg-[#080b10] text-slate-100">
      {/* Strict 3-Zone Top Bar Contract: Brand — Clean Text Nav — 1 Primary Action */}
      <header className="fixed inset-x-0 top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-white/10 bg-[#090c12]/95 px-2.5 sm:gap-8 sm:px-6">
        <h1 className="shrink-0 whitespace-nowrap font-[family-name:var(--font-display)] text-xs font-semibold tracking-tight text-white sm:text-base">
          <span className="sm:hidden">Accent SE</span>
          <span className="hidden sm:inline">2020 Hyundai Accent SE</span>
        </h1>

        <nav
          aria-label="Studio Workspace Sections"
          className="flex items-center gap-2.5 sm:gap-6"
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
                className={`relative shrink-0 whitespace-nowrap py-1 text-xs font-medium transition-colors sm:text-sm ${
                  active ? 'text-white' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <span className="sm:hidden">{item.shortLabel}</span>
                <span className="hidden sm:inline">{item.label}</span>
                {active && (
                  <span
                    className="absolute inset-x-0 -bottom-[15px] h-[2px] bg-sky-400"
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
            className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 sm:px-4 sm:text-xs ${
              isExploded
                ? 'border border-sky-400/60 bg-sky-500/20 text-sky-100 hover:bg-sky-500/30'
                : 'bg-[#002C5F] text-white hover:bg-[#003b7e]'
            }`}
          >
            <span className="sm:hidden">{isExploded ? 'Assemble' : 'Explode'}</span>
            <span className="hidden sm:inline">{isExploded ? 'Reassemble' : 'Explode View'}</span>
          </button>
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
            setActiveDrawer('import');
          }}
        />
      </main>

      {/* Contextual Floating Component Inspector Card (Built-In Accent OR Custom .GLB Mesh) */}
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
          onActuate={handleInteractPart}
          onFocusCamera={selectCamera}
          onFocusCustomMesh={(meshKey) =>
            setFocusCustomMeshReq((prev) => ({ meshKey, nonce: (prev?.nonce ?? 0) + 1 }))
          }
          onToggleIsolateCustom={handleToggleIsolateCustomPart}
          onToggleHideCustom={handleToggleHideCustomPart}
          onClose={() => {
            setSelectedPartId(null);
            setSelectedCustomPart(null);
          }}
        />
      )}

      {/* Sleek Floating Bottom Studio HUD */}
      <ControlDock
        state={vehicleState}
        resolvedQuality={resolvedQuality}
        customSummary={isExternalCustomModel ? customSummary : null}
        activeCamera={activeCamera}
        selectedPartId={selectedPartId}
        collapsed={dockCollapsed}
        rightDrawerOpen={activeDrawer === 'import'}
        onToggleCollapsed={() => setDockCollapsed((c) => !c)}
        onUpdateState={updateVehicleState}
        onCycleQuality={handleCycleQuality}
        onSelectCamera={selectCamera}
        onInspectPart={handleInspectPartFromDock}
        onResetAll={handleResetAll}
        onOpenAudioGuide={() => handleSelectDrawer('audio')}
        onOpenImportDrawer={() => handleSelectDrawer('import')}
        onOpenAndroidApp={() => setAndroidModalOpen(true)}
        hasAppUpdateReady={updater.status === 'ready-to-apply' && Boolean(updater.pendingBundleId)}
      />

      {/* Contextual Slide-Over Drawers */}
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
        onSelectCustomPart={handleSelectCustomPart}
        onToggleHidePart={handleToggleHideCustomPart}
        onToggleIsolatePart={handleToggleIsolateCustomPart}
      />

      <PhotoStudioDrawer
        open={activeDrawer === 'photo'}
        onClose={() => handleSelectDrawer('none')}
        vehicleState={vehicleState}
      />

      <AudioGuideDrawer
        open={activeDrawer === 'audio'}
        onClose={() => handleSelectDrawer('none')}
        onSelectCamera={selectCamera}
        onFocusEngineBay={handleFocusEngineBay}
      />

      <SpecialistChatDrawer
        open={activeDrawer === 'chat'}
        onClose={() => handleSelectDrawer('none')}
        vehicleState={vehicleState}
      />

      {/* Native Android APK OTA Update Ready Banner */}
      {updater.pendingBundleId && updater.status === 'ready-to-apply' && !androidModalOpen && (
        <div
          role="status"
          className="fixed top-16 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-emerald-400/40 bg-[#0b1218]/95 px-4 py-2 text-xs text-emerald-100 shadow-2xl"
        >
          <span className="whitespace-nowrap">
            New update ready ({updater.remoteRelease?.version})
          </span>
          <button
            type="button"
            onClick={() => updater.applyPendingUpdate()}
            className="rounded-md bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-slate-950 hover:bg-emerald-400"
          >
            Apply Now
          </button>
        </div>
      )}

      {/* Android App & Auto-Updating APK Modal */}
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

      <OfflineIndicator />
    </div>
  );
}

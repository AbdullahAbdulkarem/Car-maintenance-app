import { useRef, useState } from 'react';
import {
  Box,
  ChevronDown,
  ChevronUp,
  Grid2x2,
  Layers,
  MapPin,
  RotateCw,
  ScanEye,
  Settings,
  Upload,
  Wrench,
} from 'lucide-react';
import {
  ACCENT_2020_SE_SPECS,
  CAMERA_PRESETS,
  CameraPresetId,
  EXTERIOR_FINISHES,
  INTERIOR_FINISHES,
  STUDIO_ENVIRONMENTS,
  StudioEnvironmentId,
  VehicleInteractiveState,
} from '../domain/accentSpecs';
import { CustomModelSummary } from '../domain/customModelLogic';
import {
  getInteractivePartsByCategory,
  InteractivePartId,
} from '../domain/interactiveComponents';
import { ResolvedQualityTier } from '../domain/performanceProfile';

export type StudioViewMode = 'studio-3d' | 'exterior-360' | 'engine-3d' | 'custom-glb';
type DockTab = 'explore' | 'engine' | 'finish' | 'cabin';

interface ControlDockProps {
  viewMode: StudioViewMode;
  state: VehicleInteractiveState;
  resolvedQuality: ResolvedQualityTier;
  customSummary: CustomModelSummary | null;
  isBundledHyundai: boolean;
  activeCamera: CameraPresetId;
  selectedPartId: InteractivePartId | null;
  collapsed: boolean;
  rightDrawerOpen?: boolean;
  onSetCollapsed: (collapsed: boolean) => void;
  onSelectViewMode: (mode: 'studio-3d' | 'exterior-360' | 'engine-3d') => void;
  onUpdateState: (patch: Partial<VehicleInteractiveState>) => void;
  onSelectCamera: (preset: CameraPresetId) => void;
  onInspectPart: (partId: InteractivePartId, actuate?: boolean) => void;
  onSwitchChassisMode: (mode: 'glb' | 'articulated') => void;
  onOpenImportDrawer?: () => void;
  onOpenSettings: () => void;
  hasAppUpdateReady?: boolean;
}

const EXTERIOR_PARTS = getInteractivePartsByCategory('exterior');
const ENGINE_INTERNAL_PARTS = getInteractivePartsByCategory('engine-internal');
const ENGINE_PARTS = getInteractivePartsByCategory('engine');
const CABIN_PARTS = getInteractivePartsByCategory('cabin');

const TABS: Array<{ id: DockTab; label: string; exteriorLabel?: string }> = [
  { id: 'explore', label: 'Explore' },
  { id: 'engine', label: 'Engine' },
  { id: 'finish', label: 'Finish' },
  { id: 'cabin', label: 'Cabin', exteriorLabel: 'Specs' },
];

export function ControlDock({
  viewMode,
  state,
  resolvedQuality,
  customSummary,
  isBundledHyundai,
  activeCamera,
  selectedPartId,
  collapsed,
  rightDrawerOpen = false,
  onSetCollapsed,
  onSelectViewMode,
  onUpdateState,
  onSelectCamera,
  onInspectPart,
  onOpenImportDrawer,
  onOpenSettings,
  hasAppUpdateReady = false,
}: ControlDockProps) {
  const [activeTab, setActiveTab] = useState<DockTab>('explore');
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const dragStartYRef = useRef<number | null>(null);
  const dragMovedRef = useRef(false);

  const isStudio3D = viewMode === 'studio-3d';
  const isExterior360 = viewMode === 'exterior-360';
  const isEngine3D = viewMode === 'engine-3d';
  const isCustomGlbMode = viewMode === 'custom-glb';
  const isFullCar3D = isStudio3D || isCustomGlbMode;
  const isCarExploded = state.starkExplode > 0.5;
  const isEngineExploded = state.engineExplode > 0.5;
  const isXrayActive = state.bodyXray > 0.12;
  const isNonVehicleAsset = customSummary !== null && !customSummary.autoRigReport.isVehicle;
  const hasArticulatedHood =
    customSummary === null || customSummary.autoRigReport.hasArticulatedHood;
  const isCustomGlbActive = customSummary !== null && !isBundledHyundai;

  const handleTabSelect = (tabId: DockTab) => {
    setActiveTab(tabId);
    if (!isNonVehicleAsset) {
      if (tabId === 'engine') {
        if (isExterior360) {
          onSelectViewMode('engine-3d');
        }
        onUpdateState({
          hoodOpen: true,
          ...(isCustomGlbMode && !hasArticulatedHood && state.bodyXray < 0.75
            ? { bodyXray: 0.85 }
            : {}),
        });
        onSelectCamera('engine-bay');
      } else if (tabId === 'cabin' && isFullCar3D) {
        onUpdateState({
          doorsOpen: true,
          ...(customSummary !== null &&
          customSummary.autoRigReport.detectedDoorCount === 0 &&
          state.bodyXray < 0.65
            ? { bodyXray: 0.72 }
            : {}),
        });
        onSelectCamera('cabin-interior');
      }
    }
  };

  const handleToggleQuickXray = () => {
    if (isXrayActive) {
      onUpdateState({ bodyXray: 0 });
    } else {
      onUpdateState({ bodyXray: 0.88, hoodOpen: true });
    }
  };

  const handleToggleEngineTeardown = () => {
    if (isExterior360) {
      onSelectViewMode('engine-3d');
    }
    if (isEngineExploded && !isExterior360) {
      onUpdateState({ engineExplode: 0 });
      onSelectCamera('engine-bay');
    } else {
      const autoLiveMotion = resolvedQuality !== 'fast';
      onUpdateState({
        hoodOpen: true,
        engineCoverRemoved: true,
        ...(isCustomGlbMode ? { bodyXray: Math.max(state.bodyXray, 0.88) } : {}),
        engineExplode: 1,
        engineRunning: autoLiveMotion,
        engineRpmTarget: autoLiveMotion ? 1400 : 0,
      });
      onSelectCamera('engine-teardown');
    }
  };

  // Real pointer drag gesture for mobile swipe-to-expand / swipe-to-collapse bottom sheet
  const handleHandlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartYRef.current = e.clientY;
    dragMovedRef.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleHandlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const dy = e.clientY - dragStartYRef.current;
    if (Math.abs(dy) > 6) dragMovedRef.current = true;
    if (collapsed) {
      // Allow upward drag preview
      setDragOffsetY(Math.max(-56, Math.min(0, dy)));
    } else {
      // Allow downward drag preview
      setDragOffsetY(Math.max(0, Math.min(140, dy)));
    }
  };

  const handleHandlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const dy = e.clientY - dragStartYRef.current;
    dragStartYRef.current = null;
    setDragOffsetY(0);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (collapsed && dy < -28) {
      onSetCollapsed(false);
    } else if (!collapsed && dy > 42) {
      onSetCollapsed(true);
    }
  };

  // Collapsed Minimal Bottom Bar (~48px height, keeps >= 88% of mobile screen pure car)
  if (collapsed) {
    return (
      <div
        className={`pb-safe pointer-events-none fixed inset-x-0 bottom-2 z-20 flex justify-center px-3 transition-[padding] duration-200 sm:bottom-4 ${
          rightDrawerOpen ? 'lg:pr-[416px]' : ''
        }`}
        data-testid="studio-bottom-dock"
        data-collapsed="true"
      >
        <div
          onPointerDown={handleHandlePointerDown}
          onPointerMove={handleHandlePointerMove}
          onPointerUp={handleHandlePointerEnd}
          onPointerCancel={handleHandlePointerEnd}
          style={dragOffsetY !== 0 ? { transform: `translateY(${dragOffsetY}px)` } : undefined}
          className="pointer-events-auto flex touch-none items-center gap-1 rounded-2xl border border-white/12 bg-[#0b0d11]/95 p-1 shadow-[0_14px_40px_rgba(0,0,0,0.65)]"
        >
          <button
            type="button"
            data-testid="toggle-dock-btn"
            onClick={() => {
              if (!dragMovedRef.current) onSetCollapsed(false);
            }}
            aria-expanded="false"
            aria-label="Open studio controls"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium text-neutral-100 transition-colors hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-white/70"
          >
            <ChevronUp className="h-3.5 w-3.5 text-neutral-400" aria-hidden="true" />
            <span className="whitespace-nowrap">Controls</span>
          </button>

          {isExterior360 ? (
            <>
              <span className="h-4 w-px bg-white/10" aria-hidden="true" />
              <button
                type="button"
                data-testid="quick-studio-3d-btn"
                onClick={() => onSelectViewMode('studio-3d')}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#002C5F] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#003b7e] focus-visible:outline-2 focus-visible:outline-white/70"
              >
                <Box className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="whitespace-nowrap">3D Model</span>
              </button>
            </>
          ) : isEngine3D ? (
            <>
              <span className="h-4 w-px bg-white/10" aria-hidden="true" />
              <button
                type="button"
                data-testid="quick-studio-3d-btn"
                onClick={() => onSelectViewMode('studio-3d')}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium text-neutral-200 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-2 focus-visible:outline-white/70"
              >
                <Box className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="whitespace-nowrap">Full 3D Car</span>
              </button>
            </>
          ) : (
            !isNonVehicleAsset && (
              <>
                <span className="h-4 w-px bg-white/10" aria-hidden="true" />
                <button
                  type="button"
                  data-testid="quick-xray-btn"
                  onClick={handleToggleQuickXray}
                  aria-pressed={isXrayActive}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-white/70 ${
                    isXrayActive
                      ? 'bg-[#002C5F] text-white'
                      : 'text-neutral-300 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  <ScanEye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="whitespace-nowrap">X-Ray</span>
                </button>
              </>
            )
          )}

          {onOpenImportDrawer && (
            <>
              <span className="h-4 w-px bg-white/10" aria-hidden="true" />
              <button
                type="button"
                data-testid="quick-upload-glb-btn"
                onClick={onOpenImportDrawer}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-neutral-300 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-2 focus-visible:outline-white/70"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="whitespace-nowrap">.GLB</span>
              </button>
            </>
          )}

          <span className="h-4 w-px bg-white/10" aria-hidden="true" />
          <button
            type="button"
            data-testid="open-settings-btn"
            onClick={onOpenSettings}
            aria-label="Open studio settings"
            className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-white/70 ${
              hasAppUpdateReady
                ? 'bg-white/12 text-white'
                : 'text-neutral-300 hover:bg-white/[0.08] hover:text-white'
            }`}
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            {hasAppUpdateReady && <span className="whitespace-nowrap text-[11px]">Update</span>}
          </button>
        </div>
      </div>
    );
  }

  // Expanded Sleek OEM Bottom Sheet (Flush rounded-t-3xl on mobile, floating obsidian dock on desktop)
  return (
    <div
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center sm:bottom-4 sm:px-4 ${
        rightDrawerOpen ? 'lg:pr-[416px]' : ''
      }`}
      data-testid="studio-bottom-dock"
      data-collapsed="false"
    >
      <section
        aria-label="Vehicle 3D Studio Controls"
        style={dragOffsetY !== 0 ? { transform: `translateY(${dragOffsetY}px)` } : undefined}
        className="pb-safe pointer-events-auto flex max-h-[52vh] w-full max-w-[980px] flex-col overflow-hidden rounded-t-3xl border-t border-white/12 bg-[#0b0d11]/95 shadow-[0_-12px_40px_rgba(0,0,0,0.72)] transition-transform duration-150 sm:max-h-[340px] sm:rounded-2xl sm:border sm:shadow-[0_20px_56px_rgba(0,0,0,0.72)]"
      >
        {/* Mobile Swipe Drag Handle Zone */}
        <div
          onPointerDown={handleHandlePointerDown}
          onPointerMove={handleHandlePointerMove}
          onPointerUp={handleHandlePointerEnd}
          onPointerCancel={handleHandlePointerEnd}
          onClick={() => {
            if (!dragMovedRef.current) onSetCollapsed(true);
          }}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSetCollapsed(true);
            }
          }}
          aria-label="Swipe down or tap to hide studio controls"
          className="flex h-7 w-full shrink-0 cursor-grab touch-none items-center justify-center active:cursor-grabbing sm:hidden"
        >
          <span className="h-1 w-10 rounded-full bg-white/22" aria-hidden="true" />
        </div>

        {/* Sheet Header: 4 Focused Tabs + Settings + Collapse */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 pb-1.5 sm:px-4 sm:py-1.5">
          <div
            className="flex min-w-0 items-center gap-1 overflow-x-auto sm:gap-2"
            role="tablist"
            aria-label="Studio Control Categories"
          >
            {TABS.map((tab) => {
              const selected = activeTab === tab.id;
              const label = !isFullCar3D && tab.exteriorLabel ? tab.exteriorLabel : tab.label;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  data-testid={`dock-tab-${tab.id}`}
                  aria-selected={selected}
                  onClick={() => handleTabSelect(tab.id)}
                  className={`relative min-h-[38px] shrink-0 whitespace-nowrap px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-white/70 sm:px-3 ${
                    selected ? 'text-white' : 'text-neutral-400 hover:text-neutral-100'
                  }`}
                >
                  {label}
                  {selected && (
                    <span
                      className="absolute inset-x-2 -bottom-[6px] h-[2px] bg-white"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              data-testid="open-settings-btn"
              onClick={onOpenSettings}
              aria-label="Open studio settings"
              className={`inline-flex min-h-[38px] min-w-[38px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-white/70 ${
                hasAppUpdateReady
                  ? 'border border-white/25 bg-white/10 text-white'
                  : 'text-neutral-400 hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              <Settings className="h-4 w-4" aria-hidden="true" />
              <span className="hidden whitespace-nowrap sm:inline">
                {hasAppUpdateReady ? 'Update Ready' : 'Settings'}
              </span>
            </button>

            <button
              type="button"
              data-testid="toggle-dock-btn"
              onClick={() => onSetCollapsed(true)}
              aria-expanded="true"
              aria-label="Hide studio controls"
              className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-neutral-400 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-2 focus-visible:outline-white/70"
            >
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Sheet Content */}
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-4 sm:py-3">
          {/* TAB 1: EXPLORE (Mode-Aware: Photorealistic 360° Exterior, 3D Engine Bay, or Custom .GLB Rig) */}
          {activeTab === 'explore' && (
            <div className="flex flex-col gap-3">
              {/* Precision 3D Sliders Row (active in full 3D Model & Custom .GLB Rig modes) */}
              {isFullCar3D && (
                <div
                  className={
                    isNonVehicleAsset
                      ? 'grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-5'
                      : 'grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-4'
                  }
                >
                  {!isNonVehicleAsset && (
                    <div className="flex items-center gap-2.5">
                      <label
                        htmlFor="body-xray-slider"
                        className="w-[74px] shrink-0 text-xs font-medium text-neutral-300"
                      >
                        Body X-Ray
                      </label>
                      <input
                        id="body-xray-slider"
                        data-testid="body-xray-slider"
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={Math.round(state.bodyXray * 100)}
                        onChange={(e) => {
                          const v = Number(e.target.value) / 100;
                          onUpdateState({
                            bodyXray: v,
                            ...(v > 0.35 ? { hoodOpen: true } : {}),
                          });
                        }}
                        className="studio-slider min-w-0 flex-1"
                      />
                      <span className="w-8 text-right font-[family-name:var(--font-mono)] text-xs text-neutral-200 tabular-nums">
                        {Math.round(state.bodyXray * 100)}%
                      </span>
                    </div>
                  )}

                  <div className="flex items-center gap-2.5">
                    <label
                      htmlFor="car-explode-slider"
                      className="w-[74px] shrink-0 text-xs font-medium text-neutral-300"
                    >
                      Explode
                    </label>
                    <input
                      id="car-explode-slider"
                      data-testid="car-explode-slider"
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={Math.round(state.starkExplode * 100)}
                      onChange={(e) => {
                        const v = Number(e.target.value) / 100;
                        onUpdateState({
                          starkExplode: v,
                          ...(v > 0.1 && !isNonVehicleAsset ? { hoodOpen: true } : {}),
                        });
                      }}
                      className="studio-slider min-w-0 flex-1"
                    />
                    <span className="w-8 text-right font-[family-name:var(--font-mono)] text-xs text-neutral-200 tabular-nums">
                      {Math.round(state.starkExplode * 100)}%
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="section-cut-slider"
                      className="w-[74px] shrink-0 text-xs font-medium text-neutral-300"
                    >
                      Section Cut
                    </label>
                    <input
                      id="section-cut-slider"
                      data-testid="section-cut-slider"
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={Math.round(state.sectionCut * 100)}
                      onChange={(e) => {
                        const v = Number(e.target.value) / 100;
                        onUpdateState({ sectionCut: v });
                      }}
                      className="studio-slider min-w-0 flex-1"
                    />
                    <button
                      type="button"
                      data-testid="section-axis-toggle"
                      onClick={() =>
                        onUpdateState({
                          sectionAxis: state.sectionAxis === 'z' ? 'y' : 'z',
                          ...(state.sectionCut < 0.05 ? { sectionCut: 0.42 } : {}),
                        })
                      }
                      title="Switch section slice plane axis"
                      className="min-h-[28px] shrink-0 rounded border border-white/14 bg-white/[0.05] px-1.5 font-[family-name:var(--font-mono)] text-[10px] font-medium text-neutral-200 hover:border-white/30 hover:text-white"
                    >
                      {state.sectionAxis === 'z' ? 'F→R' : 'TOP'}
                    </button>
                  </div>
                </div>
              )}

              {isEngine3D && (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-5">
                  <div className="flex items-center gap-2.5">
                    <label
                      htmlFor="engine-explore-explode-slider"
                      className="w-[88px] shrink-0 text-xs font-medium text-neutral-300"
                    >
                      1.6L Explode
                    </label>
                    <input
                      id="engine-explore-explode-slider"
                      data-testid="car-explode-slider"
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={Math.round(state.engineExplode * 100)}
                      onChange={(e) => {
                        const v = Number(e.target.value) / 100;
                        onUpdateState({
                          engineExplode: v,
                          ...(v > 0.05 ? { hoodOpen: true, engineCoverRemoved: true } : {}),
                        });
                      }}
                      className="studio-slider min-w-0 flex-1"
                    />
                    <span className="w-8 text-right font-[family-name:var(--font-mono)] text-xs text-neutral-200 tabular-nums">
                      {Math.round(state.engineExplode * 100)}%
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="section-cut-slider"
                      className="w-[74px] shrink-0 text-xs font-medium text-neutral-300"
                    >
                      Section Cut
                    </label>
                    <input
                      id="section-cut-slider"
                      data-testid="section-cut-slider"
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={Math.round(state.sectionCut * 100)}
                      onChange={(e) => {
                        const v = Number(e.target.value) / 100;
                        onUpdateState({ sectionCut: v });
                      }}
                      className="studio-slider min-w-0 flex-1"
                    />
                    <button
                      type="button"
                      data-testid="section-axis-toggle"
                      onClick={() =>
                        onUpdateState({
                          sectionAxis: state.sectionAxis === 'z' ? 'y' : 'z',
                          ...(state.sectionCut < 0.05 ? { sectionCut: 0.42 } : {}),
                        })
                      }
                      title="Switch section slice plane axis"
                      className="min-h-[28px] shrink-0 rounded border border-white/14 bg-white/[0.05] px-1.5 font-[family-name:var(--font-mono)] text-[10px] font-medium text-neutral-200 hover:border-white/30 hover:text-white"
                    >
                      {state.sectionAxis === 'z' ? 'F→R' : 'TOP'}
                    </button>
                  </div>
                </div>
              )}

              {/* Action Switches Row */}
              <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
                {/* Primary Studio View Mode Switch */}
                <button
                  type="button"
                  data-testid="mode-studio-3d-btn"
                  onClick={() => onSelectViewMode('studio-3d')}
                  aria-pressed={isStudio3D}
                  className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                    isStudio3D
                      ? 'border-white/30 bg-[#002C5F] text-white'
                      : 'border-white/12 bg-white/[0.04] text-neutral-200 hover:border-white/25 hover:text-white'
                  }`}
                >
                  <Box className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>3D Model</span>
                </button>

                <button
                  type="button"
                  data-testid="mode-exterior-360-btn"
                  onClick={() => onSelectViewMode('exterior-360')}
                  aria-pressed={isExterior360}
                  className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                    isExterior360
                      ? 'border-white/30 bg-[#002C5F] text-white'
                      : 'border-white/12 bg-white/[0.04] text-neutral-200 hover:border-white/25 hover:text-white'
                  }`}
                >
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>360° Photo</span>
                </button>

                <button
                  type="button"
                  data-testid="mode-engine-3d-btn"
                  onClick={() => onSelectViewMode('engine-3d')}
                  aria-pressed={isEngine3D}
                  className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                    isEngine3D
                      ? 'border-white/30 bg-[#002C5F] text-white'
                      : 'border-white/12 bg-white/[0.04] text-neutral-200 hover:border-white/25 hover:text-white'
                  }`}
                >
                  <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>3D Engine</span>
                </button>

                {!isNonVehicleAsset && (
                  <button
                    type="button"
                    data-testid="explode-engine-btn"
                    onClick={handleToggleEngineTeardown}
                    aria-pressed={isEngineExploded && !isExterior360}
                    className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                      isEngineExploded && !isExterior360
                        ? 'border-white/30 bg-[#002C5F] text-white'
                        : 'border-white/12 bg-white/[0.04] text-neutral-200 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isEngineExploded && !isExterior360 ? 'Assemble 1.6L' : '1.6L Teardown'}</span>
                  </button>
                )}

                {/* 1-Tap Auto-Rig .GLB Upload / Studio Manager */}
                {onOpenImportDrawer && (
                  <button
                    type="button"
                    data-testid="dock-open-autorig-btn"
                    onClick={onOpenImportDrawer}
                    className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                      isCustomGlbActive
                        ? 'border-sky-400/40 bg-sky-500/15 text-sky-100 hover:bg-sky-500/25'
                        : 'border-white/14 bg-white/[0.04] text-neutral-200 hover:border-white/30 hover:text-white'
                    }`}
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isCustomGlbActive ? 'My .GLB Rig' : 'Upload .GLB'}</span>
                  </button>
                )}

                {!isExterior360 && (
                  <button
                    type="button"
                    data-testid="hologram-toggle-btn"
                    onClick={() => onUpdateState({ hologramMode: !state.hologramMode })}
                    aria-pressed={state.hologramMode}
                    className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                      state.hologramMode
                        ? 'border-white/30 bg-white/12 text-white'
                        : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <Grid2x2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Wireframe</span>
                  </button>
                )}

                {!isNonVehicleAsset && (
                  <button
                    type="button"
                    data-testid="callout-pins-toggle-btn"
                    onClick={() => onUpdateState({ showCalloutPins: !state.showCalloutPins })}
                    aria-pressed={state.showCalloutPins}
                    className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                      state.showCalloutPins
                        ? 'border-white/30 bg-white/12 text-white'
                        : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Part Pins</span>
                  </button>
                )}

                {(isExterior360 || (isFullCar3D && !isNonVehicleAsset)) && (
                  <button
                    type="button"
                    onClick={() => onUpdateState({ headlightsOn: !state.headlightsOn })}
                    aria-pressed={state.headlightsOn}
                    className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                      state.headlightsOn
                        ? 'border-amber-300/45 bg-amber-400/12 text-amber-100'
                        : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    Lights
                  </button>
                )}

                {isFullCar3D && !isNonVehicleAsset && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !state.hoodOpen;
                        onUpdateState({ hoodOpen: next });
                        if (next) onSelectCamera('engine-bay');
                      }}
                      aria-pressed={state.hoodOpen}
                      className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                        state.hoodOpen
                          ? 'border-white/30 bg-[#002C5F] text-white'
                          : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      Hood
                    </button>

                    <button
                      type="button"
                      onClick={() => onUpdateState({ doorsOpen: !state.doorsOpen })}
                      aria-pressed={state.doorsOpen}
                      className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                        state.doorsOpen
                          ? 'border-white/30 bg-[#002C5F] text-white'
                          : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      Doors
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const next = !state.trunkOpen;
                        onUpdateState({ trunkOpen: next });
                        if (next) onSelectCamera('rear-three-quarter');
                      }}
                      aria-pressed={state.trunkOpen}
                      className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                        state.trunkOpen
                          ? 'border-white/30 bg-[#002C5F] text-white'
                          : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      Trunk
                    </button>

                    <button
                      type="button"
                      onClick={() => onUpdateState({ hazardsOn: !state.hazardsOn })}
                      aria-pressed={state.hazardsOn}
                      className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                        state.hazardsOn
                          ? 'border-amber-300/45 bg-amber-400/12 text-amber-100'
                          : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      Hazards
                    </button>

                    <button
                      type="button"
                      data-testid="front-bumper-toggle-btn"
                      onClick={() => {
                        const next = !state.frontBumperOpen;
                        onUpdateState({ frontBumperOpen: next });
                        onInspectPart(next ? 'front-crash-bar' : 'front-bumper', false);
                        onSelectCamera('front-grille');
                      }}
                      aria-pressed={state.frontBumperOpen}
                      className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                        state.frontBumperOpen
                          ? 'border-white/30 bg-[#002C5F] text-white'
                          : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      F. Bumper
                    </button>

                    <button
                      type="button"
                      data-testid="rear-bumper-toggle-btn"
                      onClick={() => {
                        const next = !state.rearBumperOpen;
                        onUpdateState({ rearBumperOpen: next });
                        onInspectPart('rear-bumper', false);
                        onSelectCamera('rear-three-quarter');
                      }}
                      aria-pressed={state.rearBumperOpen}
                      className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                        state.rearBumperOpen
                          ? 'border-white/30 bg-[#002C5F] text-white'
                          : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      R. Bumper
                    </button>
                  </>
                )}

                {!isExterior360 && (isCarExploded || isEngineExploded || state.sectionCut > 0.05) && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateState({
                        starkExplode: 0,
                        engineExplode: 0,
                        bodyXray: 0,
                        sectionCut: 0,
                        frontBumperOpen: false,
                        rearBumperOpen: false,
                        hoodOpen: isEngine3D,
                        doorsOpen: false,
                        trunkOpen: false,
                      })
                    }
                    className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/20 bg-white/10 px-3 text-xs font-medium text-white transition-colors hover:bg-white/15"
                  >
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reassemble</span>
                  </button>
                )}
              </div>

              {/* OEM Part Cost Direct Inspect Strip */}
              {!isNonVehicleAsset && (
                <div className="flex items-center gap-1.5 overflow-x-auto border-t border-white/8 pt-2">
                  <span className="shrink-0 text-[11px] font-medium text-neutral-500">
                    OEM Parts:
                  </span>
                  {(isEngine3D ? ENGINE_INTERNAL_PARTS : [...EXTERIOR_PARTS, ...ENGINE_INTERNAL_PARTS]).map(
                    (part) => {
                      const active = selectedPartId === part.id;
                      const shortLabels: Partial<Record<InteractivePartId, string>> = {
                        'front-bumper': 'Front Bumper',
                        'front-crash-bar': 'Crash Bar',
                        'rear-bumper': 'Rear Bumper',
                        'wheel-brake-assembly': 'Wheel & Brake',
                        'valve-cover': 'Valve Cover',
                        'camshafts-timing': 'DOHC Cams',
                        'cylinder-head': '16V Head',
                        'pistons-rods': 'Pistons & Rods',
                        'crankshaft-assembly': 'Crankshaft',
                        'engine-block-core': 'Engine Block',
                        'oil-sump-pan': 'Oil Sump',
                      };
                      return (
                        <button
                          key={part.id}
                          type="button"
                          data-testid={`part-chip-${part.id}`}
                          onClick={() => onInspectPart(part.id, false)}
                          className={`min-h-[32px] shrink-0 whitespace-nowrap rounded-md px-2.5 text-[11px] transition-colors ${
                            active
                              ? 'bg-white/14 font-medium text-white'
                              : 'text-neutral-400 hover:bg-white/[0.06] hover:text-neutral-100'
                          }`}
                        >
                          {shortLabels[part.id] ?? part.name}
                        </button>
                      );
                    },
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: ENGINE (1.6L Smartstream Live RPM, Teardown & Service Points) */}
          {activeTab === 'engine' && (
            <div className="flex flex-col gap-3">
              {/* Primary Controls + Sliders */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-5">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    data-testid="engine-start-btn"
                    onClick={() => onInspectPart('serpentine-belt', true)}
                    aria-pressed={state.engineRunning}
                    className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg border px-3.5 text-xs font-medium transition-colors ${
                      state.engineRunning
                        ? 'border-white/30 bg-white/14 text-white'
                        : 'border-transparent bg-[#002C5F] text-white hover:bg-[#003b7e]'
                    }`}
                  >
                    {state.engineRunning ? 'Stop Engine' : 'Start 1.6L'}
                  </button>

                  <label
                    htmlFor="engine-rpm-slider"
                    className="sr-only"
                  >
                    Engine RPM
                  </label>
                  <input
                    id="engine-rpm-slider"
                    type="range"
                    min={780}
                    max={6300}
                    step={100}
                    value={state.engineRunning ? Math.max(780, state.engineRpmTarget || 780) : 780}
                    onChange={(e) => {
                      const rpm = Number(e.target.value);
                      onUpdateState({
                        engineRunning: true,
                        engineRpmTarget: rpm,
                        hoodOpen: true,
                      });
                    }}
                    className="studio-slider min-w-0 flex-1"
                  />
                  <span className="w-16 text-right font-[family-name:var(--font-mono)] text-xs text-neutral-200 tabular-nums">
                    {state.engineRunning
                      ? `${Math.max(780, state.engineRpmTarget || 780).toLocaleString()} rpm`
                      : 'OFF'}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <label
                    htmlFor="engine-explode-slider"
                    className="w-24 shrink-0 text-xs font-medium text-neutral-300"
                  >
                    Engine Explode
                  </label>
                  <input
                    id="engine-explode-slider"
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={Math.round(state.engineExplode * 100)}
                    onChange={(e) => {
                      const v = Number(e.target.value) / 100;
                      onUpdateState({
                        engineExplode: v,
                        ...(v > 0.05
                          ? {
                              hoodOpen: true,
                              engineCoverRemoved: true,
                              bodyXray: Math.max(state.bodyXray, 0.85),
                            }
                          : {}),
                      });
                    }}
                    className="studio-slider min-w-0 flex-1"
                  />
                  <span className="w-9 text-right font-[family-name:var(--font-mono)] text-xs text-neutral-200 tabular-nums">
                    {Math.round(state.engineExplode * 100)}%
                  </span>
                </div>
              </div>

              {/* Service Switches */}
              <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
                <button
                  type="button"
                  onClick={() => onInspectPart('engine-cover', true)}
                  aria-pressed={state.engineCoverRemoved}
                  className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                    state.engineCoverRemoved
                      ? 'border-white/30 bg-[#002C5F] text-white'
                      : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  {state.engineCoverRemoved ? 'Cover Removed' : 'Valve Cover'}
                </button>

                <button
                  type="button"
                  onClick={() => onInspectPart('oil-dipstick', true)}
                  aria-pressed={state.oilDipstickPulled}
                  className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                    state.oilDipstickPulled
                      ? 'border-amber-300/45 bg-amber-400/12 text-amber-100'
                      : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  Dipstick
                </button>

                <button
                  type="button"
                  onClick={() => onInspectPart('air-filter-box', true)}
                  aria-pressed={state.airboxOpen}
                  className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                    state.airboxOpen
                      ? 'border-white/30 bg-[#002C5F] text-white'
                      : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  Airbox
                </button>

                <button
                  type="button"
                  onClick={() => onInspectPart('battery-12v', true)}
                  aria-pressed={state.batteryCoverOpen}
                  className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                    state.batteryCoverOpen
                      ? 'border-red-400/50 bg-red-500/15 text-red-100'
                      : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  12V Battery
                </button>

                <button
                  type="button"
                  onClick={() => onInspectPart('fuse-relay-box', true)}
                  aria-pressed={state.fuseBoxOpen}
                  className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                    state.fuseBoxOpen
                      ? 'border-white/30 bg-[#002C5F] text-white'
                      : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  Fuse Box
                </button>

                <button
                  type="button"
                  onClick={() => onInspectPart('coolant-reservoir', true)}
                  aria-pressed={state.coolantCapOpen}
                  className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                    state.coolantCapOpen
                      ? 'border-white/30 bg-[#002C5F] text-white'
                      : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  Coolant Cap
                </button>
              </div>

              {/* Under-Hood Inspect Strip */}
              <div className="flex items-center gap-1.5 overflow-x-auto border-t border-white/8 pt-2">
                <span className="shrink-0 text-[11px] font-medium text-neutral-500">Inspect:</span>
                {ENGINE_PARTS.map((part) => {
                  const active = selectedPartId === part.id;
                  return (
                    <button
                      key={part.id}
                      type="button"
                      onClick={() => onInspectPart(part.id, false)}
                      className={`min-h-[32px] shrink-0 whitespace-nowrap rounded-md px-2.5 text-[11px] transition-colors ${
                        active
                          ? 'bg-white/14 font-medium text-white'
                          : 'text-neutral-400 hover:bg-white/[0.06] hover:text-neutral-100'
                      }`}
                    >
                      {part.name.replace('Smartstream ', '').replace('Engine Bay ', '')}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: FINISH (Factory Paint, Interior Cloth, Studio Lighting & Camera Presets) */}
          {activeTab === 'finish' && (
            <div className="flex flex-col gap-2.5">
              {/* Row 1: All 6 Factory Paints + Interior Cloth on one clean horizontal line */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
                  {EXTERIOR_FINISHES.map((paint) => {
                    const selected = paint.id === state.paintId;
                    return (
                      <button
                        key={paint.id}
                        type="button"
                        onClick={() => onUpdateState({ paintId: paint.id })}
                        aria-label={`Select exterior paint ${paint.name}`}
                        aria-pressed={selected}
                        className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                          selected
                            ? 'border-white/40 bg-white/12 text-white'
                            : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        <span
                          className="h-3 w-3 rounded-full border border-white/30"
                          style={{ backgroundColor: paint.hex }}
                          aria-hidden="true"
                        />
                        <span>{paint.name.replace(' Pearl', '')}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="hidden shrink-0 items-center gap-1.5 border-l border-white/8 pl-3 sm:flex">
                  <span className="text-[11px] font-medium text-neutral-500">Cloth:</span>
                  {INTERIOR_FINISHES.map((interior) => {
                    const selected = interior.id === state.interiorId;
                    return (
                      <button
                        key={interior.id}
                        type="button"
                        onClick={() => onUpdateState({ interiorId: interior.id })}
                        aria-pressed={selected}
                        className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                          selected
                            ? 'border-white/40 bg-white/12 text-white'
                            : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full border border-white/25"
                          style={{ backgroundColor: interior.seatHex }}
                          aria-hidden="true"
                        />
                        <span>{interior.name.replace(' Cloth', '')}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Row 2: Studio Lighting + Camera Angles (cleanly separated so nothing clips) */}
              <div className="flex flex-col gap-2 border-t border-white/8 pt-2">
                <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto">
                  <span className="w-11 shrink-0 text-[11px] font-medium text-neutral-500">
                    Studio
                  </span>
                  {STUDIO_ENVIRONMENTS.map((env) => {
                    const selected = env.id === state.environmentId;
                    return (
                      <button
                        key={env.id}
                        type="button"
                        data-testid={`studio-env-${env.id}`}
                        onClick={() =>
                          onUpdateState({ environmentId: env.id as StudioEnvironmentId })
                        }
                        aria-pressed={selected}
                        className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-lg border px-2.5 text-xs font-medium transition-colors ${
                          selected
                            ? 'border-white/40 bg-white/14 text-white'
                            : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        {env.label}
                      </button>
                    );
                  })}
                  <div className="ml-auto flex shrink-0 items-center gap-1.5 pl-2 sm:hidden">
                    {INTERIOR_FINISHES.map((interior) => {
                      const selected = interior.id === state.interiorId;
                      return (
                        <button
                          key={interior.id}
                          type="button"
                          onClick={() => onUpdateState({ interiorId: interior.id })}
                          aria-pressed={selected}
                          className={`inline-flex min-h-[34px] shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border px-2 text-xs font-medium transition-colors ${
                            selected
                              ? 'border-white/40 bg-white/12 text-white'
                              : 'border-white/10 bg-white/[0.03] text-neutral-300'
                          }`}
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-white/25"
                            style={{ backgroundColor: interior.seatHex }}
                            aria-hidden="true"
                          />
                          <span>{interior.name.replace(' Cloth', '')}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto">
                  <span className="w-11 shrink-0 text-[11px] font-medium text-neutral-500">
                    Angle
                  </span>
                  {CAMERA_PRESETS.filter(
                    (preset) =>
                      isFullCar3D ||
                      (preset.id !== 'cabin-interior' && preset.id !== 'stark-overview'),
                  ).map((preset) => {
                    const selected = preset.id === activeCamera;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onSelectCamera(preset.id)}
                        aria-pressed={selected}
                        className={`min-h-[32px] shrink-0 whitespace-nowrap rounded-md border px-2.5 text-xs font-medium transition-colors ${
                          selected
                            ? 'border-white/30 bg-[#002C5F] text-white'
                            : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: CABIN (Custom 3D Rig) & 2020 HYUNDAI ACCENT GCC SPECS */}
          {activeTab === 'cabin' && (
            <div className="flex flex-col gap-3">
              {/* Cockpit Controls (shown when full 3D car or custom .GLB rig is active) */}
              {isFullCar3D && (
                <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
                  <div className="inline-flex min-h-[38px] shrink-0 items-center rounded-lg border border-white/10 bg-white/[0.03] p-0.5">
                    <span className="px-2 text-[11px] font-medium text-neutral-400">Gear</span>
                    {(['P', 'R', 'N', 'D'] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => {
                          onUpdateState({
                            gearPosition: g,
                            infotainmentMode: g === 'R' ? 'camera' : state.infotainmentMode,
                          });
                          onInspectPart('gear-shifter', false);
                        }}
                        aria-pressed={state.gearPosition === g}
                        className={`min-h-[32px] min-w-[28px] rounded-md font-[family-name:var(--font-mono)] text-xs font-semibold transition-colors ${
                          state.gearPosition === g
                            ? 'bg-[#002C5F] text-white'
                            : 'text-neutral-400 hover:text-white'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => onInspectPart('infotainment-screen', true)}
                    className="min-h-[38px] shrink-0 whitespace-nowrap rounded-lg border border-white/10 bg-white/[0.03] px-3 text-xs font-medium text-neutral-200 transition-colors hover:border-white/25 hover:text-white"
                  >
                    5&quot; Screen: {state.infotainmentMode.toUpperCase()}
                  </button>

                  <button
                    type="button"
                    onClick={() => onInspectPart('glovebox', true)}
                    aria-pressed={state.gloveboxOpen}
                    className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                      state.gloveboxOpen
                        ? 'border-white/30 bg-[#002C5F] text-white'
                        : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    Glovebox
                  </button>

                  <button
                    type="button"
                    onClick={() => onInspectPart('sun-visors', true)}
                    aria-pressed={state.sunVisorsDown}
                    className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                      state.sunVisorsDown
                        ? 'border-white/30 bg-[#002C5F] text-white'
                        : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    Visors
                  </button>

                  <button
                    type="button"
                    onClick={() => onInspectPart('dome-light', true)}
                    aria-pressed={state.domeLightOn}
                    className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                      state.domeLightOn
                        ? 'border-amber-300/45 bg-amber-400/12 text-amber-100'
                        : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    Dome Light
                  </button>

                  <button
                    type="button"
                    onClick={() => onInspectPart('handbrake-lever', true)}
                    aria-pressed={state.handbrakeUp}
                    className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                      state.handbrakeUp
                        ? 'border-white/30 bg-white/12 text-white'
                        : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    Handbrake
                  </button>

                  <button
                    type="button"
                    onClick={() => onUpdateState({ wiperActive: !state.wiperActive })}
                    aria-pressed={state.wiperActive}
                    className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                      state.wiperActive
                        ? 'border-white/30 bg-[#002C5F] text-white'
                        : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    Wipers
                  </button>

                  <button
                    type="button"
                    onClick={() => onUpdateState({ wheelSpin: !state.wheelSpin })}
                    aria-pressed={state.wheelSpin}
                    className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors ${
                      state.wheelSpin
                        ? 'border-white/30 bg-[#002C5F] text-white'
                        : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    Roll Wheels
                  </button>

                  <div className="flex shrink-0 items-center gap-2 pl-1">
                    <label
                      htmlFor="cabin-steer-slider"
                      className="whitespace-nowrap text-xs font-medium text-neutral-400"
                    >
                      Steer
                    </label>
                    <input
                      id="cabin-steer-slider"
                      type="range"
                      min={-28}
                      max={28}
                      step={1}
                      value={state.steerAngleDeg}
                      onChange={(e) => onUpdateState({ steerAngleDeg: Number(e.target.value) })}
                      className="studio-slider w-20"
                    />
                    <span className="w-8 text-right font-[family-name:var(--font-mono)] text-xs text-neutral-200 tabular-nums">
                      {state.steerAngleDeg > 0 ? `+${state.steerAngleDeg}°` : `${state.steerAngleDeg}°`}
                    </span>
                  </div>
                </div>
              )}

              {/* Cabin Parts Reference Strip */}
              <div
                className={`flex items-center gap-1.5 overflow-x-auto ${
                  isFullCar3D ? 'border-t border-white/8 pt-2' : ''
                }`}
              >
                <span className="shrink-0 text-[11px] font-medium text-neutral-500">Cabin:</span>
                {CABIN_PARTS.map((part) => {
                  const active = selectedPartId === part.id;
                  return (
                    <button
                      key={part.id}
                      type="button"
                      onClick={() => onInspectPart(part.id, false)}
                      className={`min-h-[32px] shrink-0 whitespace-nowrap rounded-md px-2.5 text-[11px] transition-colors ${
                        active
                          ? 'bg-white/14 font-medium text-white'
                          : 'text-neutral-400 hover:bg-white/[0.06] hover:text-neutral-100'
                      }`}
                    >
                      {part.name}
                    </button>
                  );
                })}
              </div>

              {/* 2020 Hyundai Accent SE Clean Tabular Spec Grid */}
              <div className="grid grid-cols-1 gap-x-6 gap-y-1 border-t border-white/8 pt-2 sm:grid-cols-2 lg:grid-cols-3">
                {ACCENT_2020_SE_SPECS.map((spec) => (
                  <div
                    key={spec.label}
                    className="flex items-baseline justify-between gap-2 py-0.5 text-[11px]"
                  >
                    <span className="shrink-0 text-neutral-500">{spec.label}</span>
                    <span className="truncate text-right font-medium text-neutral-200 tabular-nums">
                      {spec.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

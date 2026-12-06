import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Grid2x2,
  Layers,
  MapPin,
  RotateCcw,
  Smartphone,
  Upload,
  Volume2,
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
import { QualityMode, ResolvedQualityTier } from '../domain/performanceProfile';

type DockTab = 'disassemble' | 'engine' | 'cabin' | 'interact' | 'finish' | 'camera' | 'specs';

const QUALITY_MODES: Array<{ id: QualityMode; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'fast', label: 'Fast' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'ultra', label: 'Ultra' },
];

interface ControlDockProps {
  state: VehicleInteractiveState;
  resolvedQuality: ResolvedQualityTier;
  customSummary: CustomModelSummary | null;
  activeCamera: CameraPresetId;
  selectedPartId: InteractivePartId | null;
  collapsed: boolean;
  rightDrawerOpen?: boolean;
  onToggleCollapsed: () => void;
  onUpdateState: (patch: Partial<VehicleInteractiveState>) => void;
  onCycleQuality: () => void;
  onSelectCamera: (preset: CameraPresetId) => void;
  onInspectPart: (partId: InteractivePartId, actuate?: boolean) => void;
  onResetAll: () => void;
  onOpenAudioGuide: () => void;
  onOpenImportDrawer: () => void;
  onOpenAndroidApp: () => void;
  hasAppUpdateReady?: boolean;
}

const EXTERIOR_PARTS = getInteractivePartsByCategory('exterior');
const ENGINE_INTERNAL_PARTS = getInteractivePartsByCategory('engine-internal');
const ENGINE_PARTS = getInteractivePartsByCategory('engine');
const CABIN_PARTS = getInteractivePartsByCategory('cabin');

export function ControlDock({
  state,
  resolvedQuality,
  customSummary,
  activeCamera,
  selectedPartId,
  collapsed,
  rightDrawerOpen = false,
  onToggleCollapsed,
  onUpdateState,
  onCycleQuality,
  onSelectCamera,
  onInspectPart,
  onResetAll,
  onOpenAudioGuide,
  onOpenImportDrawer,
  onOpenAndroidApp,
  hasAppUpdateReady = false,
}: ControlDockProps) {
  const [activeTab, setActiveTab] = useState<DockTab>('disassemble');

  const tabs: Array<{ id: DockTab; label: string }> = [
    { id: 'disassemble', label: 'Disassemble' },
    { id: 'engine', label: 'Engine' },
    { id: 'cabin', label: 'Cabin' },
    { id: 'interact', label: 'Exterior' },
    { id: 'finish', label: 'Finish' },
    { id: 'camera', label: 'Studio' },
    { id: 'specs', label: 'Specs' },
  ];

  const handleTabSelect = (tabId: DockTab) => {
    setActiveTab(tabId);
    if (!customSummary) {
      if (tabId === 'engine') {
        onUpdateState({ hoodOpen: true });
        onSelectCamera('engine-bay');
      } else if (tabId === 'cabin') {
        onUpdateState({ doorsOpen: true });
        onSelectCamera('cabin-interior');
      }
    }
  };

  const isCarExploded = state.starkExplode > 0.5;
  const isEngineExploded = state.engineExplode > 0.5;

  const handleToggleFullCarExplode = () => {
    if (isCarExploded) {
      onUpdateState({
        starkExplode: 0,
        engineExplode: 0,
        frontBumperOpen: false,
        rearBumperOpen: false,
        hoodOpen: false,
        doorsOpen: false,
        trunkOpen: false,
      });
      onSelectCamera('hero-front');
    } else {
      const autoLiveMotion = resolvedQuality !== 'fast';
      onUpdateState({
        starkExplode: 1,
        engineExplode: customSummary ? 0 : 0.85,
        hoodOpen: true,
        engineCoverRemoved: true,
        frontBumperOpen: true,
        rearBumperOpen: true,
        engineRunning: customSummary ? false : autoLiveMotion,
        engineRpmTarget: !customSummary && autoLiveMotion ? 1400 : 0,
      });
      if (!customSummary) onSelectCamera('stark-overview');
    }
  };

  const handleToggleEngineTeardown = () => {
    if (isEngineExploded) {
      onUpdateState({ engineExplode: 0 });
      onSelectCamera('engine-bay');
    } else {
      const autoLiveMotion = resolvedQuality !== 'fast';
      onUpdateState({
        hoodOpen: true,
        engineCoverRemoved: true,
        engineExplode: 1,
        engineRunning: autoLiveMotion,
        engineRpmTarget: autoLiveMotion ? 1400 : 0,
      });
      onSelectCamera('engine-teardown');
    }
  };

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 bottom-2 z-20 flex flex-col items-center px-2 transition-[padding] duration-200 sm:bottom-4 sm:px-4 ${
        rightDrawerOpen ? 'lg:pr-[416px]' : ''
      }`}
      data-testid="studio-bottom-dock"
      data-collapsed={collapsed ? 'true' : 'false'}
    >
      {/* Minimal Collapse / Expand Tab */}
      <button
        type="button"
        onClick={onToggleCollapsed}
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Show studio controls' : 'Hide studio controls'}
        className="pointer-events-auto mb-1 inline-flex items-center gap-1.5 rounded-md border border-white/12 bg-[#0a0d13]/94 px-3 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400"
      >
        {collapsed ? (
          <>
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="whitespace-nowrap">Show Controls</span>
          </>
        ) : (
          <>
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="whitespace-nowrap">Hide Controls</span>
          </>
        )}
      </button>

      {/* Sleek Obsidian Architectural Floating HUD */}
      <section
        aria-label="Vehicle 3D Studio Controls"
        className={`pointer-events-auto w-full max-w-[960px] overflow-hidden rounded-xl border border-white/12 bg-[#0a0d13]/95 shadow-2xl transition-all duration-200 ease-out ${
          collapsed
            ? 'pointer-events-none max-h-0 translate-y-4 border-transparent opacity-0'
            : 'max-h-[320px] translate-y-0 opacity-100'
        }`}
      >
        {/* Dock Header Bar: Clean Underlined Tabs + Fast 3D + Reset */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-2.5 py-1.5 sm:px-4">
          <div
            className="flex min-w-0 items-center gap-1 overflow-x-auto sm:shrink-0"
            role="tablist"
          >
            {tabs.map((tab) => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => handleTabSelect(tab.id)}
                  className={`relative shrink-0 whitespace-nowrap px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-sky-400 ${
                    selected ? 'text-white' : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                  {selected && (
                    <span
                      className="absolute inset-x-1.5 -bottom-[6px] h-[2px] bg-sky-400"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              data-testid="open-android-app-btn"
              onClick={onOpenAndroidApp}
              aria-label="Install Android App or APK"
              title="Install offline Android App or Auto-Updating APK"
              className="relative inline-flex shrink-0 items-center gap-1 rounded-md border border-sky-400/35 bg-sky-500/10 px-2 py-1 text-[11px] font-medium text-sky-200 transition-colors hover:border-sky-400/60 hover:bg-sky-500/20 hover:text-white"
            >
              <Smartphone className="h-3 w-3" aria-hidden="true" />
              <span className="whitespace-nowrap">APK</span>
              {hasAppUpdateReady && (
                <span
                  className="h-1.5 w-1.5 rounded-full bg-emerald-400"
                  aria-label="Update ready"
                />
              )}
            </button>

            <button
              type="button"
              data-testid="quality-mode-btn"
              onClick={onCycleQuality}
              title="Cycle 3D performance tier (Fast / Balanced / Ultra)"
              className={`rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                resolvedQuality === 'fast'
                  ? 'border-emerald-400/45 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/20'
                  : 'border-white/12 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
              }`}
            >
              {resolvedQuality === 'fast'
                ? 'Fast 3D'
                : resolvedQuality === 'balanced'
                  ? 'Balanced'
                  : 'Ultra 3D'}
            </button>

            <button
              type="button"
              onClick={onResetAll}
              aria-label="Reset vehicle and camera to defaults"
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/10 px-2 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span className="whitespace-nowrap">Reset</span>
            </button>
          </div>
        </div>

        {/* Dock Content Body */}
        <div className="px-2.5 py-2 sm:px-4 sm:py-2.5">
          {activeTab === 'disassemble' && (
            <div className="flex flex-col gap-2">
              {/* Row 1: Primary Stark Controls (single-row scroll on mobile, clean wrap on sm+) */}
              <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto sm:flex-wrap sm:overflow-visible">
                <button
                  type="button"
                  data-testid="explode-car-btn"
                  onClick={handleToggleFullCarExplode}
                  aria-pressed={isCarExploded}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    isCarExploded
                      ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                      : 'border-sky-400/45 bg-[#002C5F] text-white hover:bg-[#003b7e]'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {isCarExploded
                      ? 'Reassemble'
                      : customSummary
                        ? 'Explode Model'
                        : 'Explode Car'}
                  </span>
                </button>

                {!customSummary && (
                  <button
                    type="button"
                    data-testid="explode-engine-btn"
                    onClick={handleToggleEngineTeardown}
                    aria-pressed={isEngineExploded}
                    className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      isEngineExploded
                        ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                        : 'border-white/12 bg-white/[0.04] text-slate-100 hover:border-sky-400/50 hover:text-white'
                    }`}
                  >
                    <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isEngineExploded ? 'Assemble 1.6L' : 'Explode 1.6L Engine'}</span>
                  </button>
                )}

                <button
                  type="button"
                  data-testid="hologram-toggle-btn"
                  onClick={() => onUpdateState({ hologramMode: !state.hologramMode })}
                  aria-pressed={state.hologramMode}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    state.hologramMode
                      ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  <Grid2x2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Hologram</span>
                </button>

                {!customSummary && (
                  <button
                    type="button"
                    data-testid="callout-pins-toggle-btn"
                    onClick={() => onUpdateState({ showCalloutPins: !state.showCalloutPins })}
                    aria-pressed={state.showCalloutPins}
                    className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      state.showCalloutPins
                        ? 'border-sky-400/60 bg-sky-500/12 text-sky-100'
                        : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>3D Pins</span>
                  </button>
                )}

                {!customSummary && (
                  <>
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
                      className={`shrink-0 whitespace-nowrap rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors ${
                        state.frontBumperOpen
                          ? 'border-sky-400 bg-[#002C5F] text-white'
                          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      Front Bumper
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
                      className={`shrink-0 whitespace-nowrap rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors ${
                        state.rearBumperOpen
                          ? 'border-sky-400 bg-[#002C5F] text-white'
                          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      Rear Bumper
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onUpdateState({
                          engineRunning: !state.engineRunning,
                          engineRpmTarget: !state.engineRunning ? 1400 : 0,
                        })
                      }
                      aria-pressed={state.engineRunning}
                      className={`shrink-0 whitespace-nowrap rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors ${
                        state.engineRunning
                          ? 'border-emerald-400/60 bg-emerald-500/18 text-emerald-100'
                          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      Motion: {state.engineRunning ? 'Live' : 'Off'}
                    </button>
                  </>
                )}

                <button
                  type="button"
                  data-testid="dock-import-glb-btn"
                  onClick={onOpenImportDrawer}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-sky-200 transition-colors hover:border-sky-400/60 hover:text-white"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{customSummary ? 'Change .GLB' : 'Import .GLB'}</span>
                </button>
              </div>

              {/* Row 2: Precision Explode Sliders (2-col on mobile, inline on desktop) */}
              <div
                className={
                  customSummary
                    ? 'flex items-center gap-2'
                    : 'grid grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-4'
                }
              >
                <div className="flex flex-1 items-center gap-2 sm:flex-initial">
                  <label
                    htmlFor="car-explode-slider"
                    className="whitespace-nowrap text-[11px] font-medium text-slate-400"
                  >
                    {customSummary ? 'Explode Model' : 'Car Explode'}
                  </label>
                  <input
                    id="car-explode-slider"
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={Math.round(state.starkExplode * 100)}
                    onChange={(e) => {
                      const v = Number(e.target.value) / 100;
                      onUpdateState({
                        starkExplode: v,
                        ...(v > 0.1 && !customSummary ? { hoodOpen: true } : {}),
                      });
                    }}
                    className="studio-slider min-w-0 flex-1 sm:w-32"
                  />
                  <span className="w-8 text-right font-[family-name:var(--font-mono)] text-[11px] text-slate-200 tabular-nums">
                    {Math.round(state.starkExplode * 100)}%
                  </span>
                </div>

                {!customSummary && (
                  <div className="flex flex-1 items-center gap-2 sm:flex-initial">
                    <label
                      htmlFor="engine-explode-slider"
                      className="whitespace-nowrap text-[11px] font-medium text-slate-400"
                    >
                      1.6L Engine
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
                          ...(v > 0.05 ? { hoodOpen: true, engineCoverRemoved: true } : {}),
                        });
                      }}
                      className="studio-slider min-w-0 flex-1 sm:w-32"
                    />
                    <span className="w-8 text-right font-[family-name:var(--font-mono)] text-[11px] text-slate-200 tabular-nums">
                      {Math.round(state.engineExplode * 100)}%
                    </span>
                  </div>
                )}
              </div>

              {/* Row 3: Clean Direct Jump Strip for OEM Part Costs */}
              {!customSummary && (
                <div className="flex items-center gap-1.5 overflow-x-auto border-t border-white/8 pt-1.5">
                  <span className="shrink-0 text-[11px] font-medium text-slate-500">
                    OEM Cost:
                  </span>
                  {[...EXTERIOR_PARTS, ...ENGINE_INTERNAL_PARTS].map((part) => {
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
                        className={`shrink-0 whitespace-nowrap rounded-md px-2 py-1 text-[11px] transition-colors ${
                          active
                            ? 'bg-sky-500/20 font-medium text-sky-100'
                            : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-100'
                        }`}
                      >
                        {shortLabels[part.id] ?? part.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'finish' && (
            <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
              <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto sm:flex-wrap">
                {EXTERIOR_FINISHES.map((paint) => {
                  const selected = paint.id === state.paintId;
                  return (
                    <button
                      key={paint.id}
                      type="button"
                      onClick={() => onUpdateState({ paintId: paint.id })}
                      aria-label={`Select exterior paint ${paint.name}`}
                      aria-pressed={selected}
                      className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        selected
                          ? 'border-sky-400 bg-white/10 text-white'
                          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-white/30"
                        style={{ backgroundColor: paint.hex }}
                        aria-hidden="true"
                      />
                      <span>{paint.name}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5 border-t border-white/10 pt-2 md:border-l md:border-t-0 md:pl-4 md:pt-0">
                <span className="mr-1 text-[11px] text-slate-400 whitespace-nowrap">Cloth:</span>
                {INTERIOR_FINISHES.map((interior) => {
                  const selected = interior.id === state.interiorId;
                  return (
                    <button
                      key={interior.id}
                      type="button"
                      onClick={() => onUpdateState({ interiorId: interior.id })}
                      aria-pressed={selected}
                      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        selected
                          ? 'border-sky-400 bg-white/10 text-white'
                          : 'border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-white/25"
                        style={{ backgroundColor: interior.seatHex }}
                        aria-hidden="true"
                      />
                      <span>{interior.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'camera' && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto sm:flex-wrap">
                {CAMERA_PRESETS.map((preset) => {
                  const selected = preset.id === activeCamera;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSelectCamera(preset.id)}
                      aria-pressed={selected}
                      className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        selected
                          ? 'border-sky-400 bg-[#002C5F] text-white'
                          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2">
                <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto">
                  <span className="mr-0.5 whitespace-nowrap text-[11px] text-slate-400">
                    Lighting:
                  </span>
                  {STUDIO_ENVIRONMENTS.map((env) => {
                    const selected = env.id === state.environmentId;
                    return (
                      <button
                        key={env.id}
                        type="button"
                        onClick={() =>
                          onUpdateState({ environmentId: env.id as StudioEnvironmentId })
                        }
                        aria-pressed={selected}
                        className={`shrink-0 whitespace-nowrap rounded-md border px-2 py-1 text-xs font-medium transition-colors ${
                          selected
                            ? 'border-sky-400 bg-white/12 text-white'
                            : 'border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        {env.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto">
                  <span className="mr-0.5 whitespace-nowrap text-[11px] text-slate-400">
                    Graphics:
                  </span>
                  {QUALITY_MODES.map((mode) => {
                    const selected = state.qualityMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        data-testid={`quality-option-${mode.id}`}
                        onClick={() => onUpdateState({ qualityMode: mode.id })}
                        aria-pressed={selected}
                        className={`shrink-0 whitespace-nowrap rounded-md border px-2 py-1 text-xs font-medium transition-colors ${
                          selected
                            ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100'
                            : 'border-white/10 text-slate-300 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'interact' && (
            <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
              <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto sm:flex-wrap">
                <button
                  type="button"
                  onClick={() => onUpdateState({ doorsOpen: !state.doorsOpen })}
                  aria-pressed={state.doorsOpen}
                  className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    state.doorsOpen
                      ? 'border-sky-400 bg-[#002C5F] text-white'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  {state.doorsOpen ? 'Close Doors' : 'Open Doors'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next = !state.hoodOpen;
                    onUpdateState({ hoodOpen: next });
                    if (next) onSelectCamera('engine-bay');
                  }}
                  aria-pressed={state.hoodOpen}
                  className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    state.hoodOpen
                      ? 'border-sky-400 bg-[#002C5F] text-white'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  {state.hoodOpen ? 'Close Hood' : 'Open Hood'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next = !state.trunkOpen;
                    onUpdateState({ trunkOpen: next });
                    if (next) onSelectCamera('rear-three-quarter');
                  }}
                  aria-pressed={state.trunkOpen}
                  className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    state.trunkOpen
                      ? 'border-sky-400 bg-[#002C5F] text-white'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  {state.trunkOpen ? 'Close Trunk' : 'Open Trunk'}
                </button>

                <button
                  type="button"
                  onClick={() => onUpdateState({ headlightsOn: !state.headlightsOn })}
                  aria-pressed={state.headlightsOn}
                  className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    state.headlightsOn
                      ? 'border-amber-400/70 bg-amber-500/15 text-amber-100'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  Lights: {state.headlightsOn ? 'On' : 'Off'}
                </button>

                <button
                  type="button"
                  onClick={() => onUpdateState({ hazardsOn: !state.hazardsOn })}
                  aria-pressed={state.hazardsOn}
                  className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    state.hazardsOn
                      ? 'border-amber-400/70 bg-amber-500/15 text-amber-100'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  Hazards
                </button>

                <button
                  type="button"
                  onClick={() => onUpdateState({ wiperActive: !state.wiperActive })}
                  aria-pressed={state.wiperActive}
                  className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    state.wiperActive
                      ? 'border-sky-400 bg-[#002C5F] text-white'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  Wipers
                </button>

                <button
                  type="button"
                  onClick={() => onUpdateState({ wheelSpin: !state.wheelSpin })}
                  aria-pressed={state.wheelSpin}
                  className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    state.wheelSpin
                      ? 'border-sky-400 bg-[#002C5F] text-white'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  Wheels: {state.wheelSpin ? 'Rolling' : 'Static'}
                </button>
              </div>

              <div className="flex items-center gap-2 border-t border-white/10 pt-2 md:border-l md:border-t-0 md:pl-4 md:pt-0">
                <label
                  htmlFor="front-steer-slider"
                  className="whitespace-nowrap text-xs font-medium text-slate-400"
                >
                  Steer
                </label>
                <input
                  id="front-steer-slider"
                  type="range"
                  min={-28}
                  max={28}
                  step={1}
                  value={state.steerAngleDeg}
                  onChange={(e) => onUpdateState({ steerAngleDeg: Number(e.target.value) })}
                  className="studio-slider w-24"
                />
                <span className="w-9 text-right font-[family-name:var(--font-mono)] text-xs text-slate-200 tabular-nums">
                  {state.steerAngleDeg > 0 ? `+${state.steerAngleDeg}°` : `${state.steerAngleDeg}°`}
                </span>
              </div>
            </div>
          )}

          {activeTab === 'engine' && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto sm:flex-wrap">
                <button
                  type="button"
                  onClick={handleToggleEngineTeardown}
                  aria-pressed={isEngineExploded}
                  className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    isEngineExploded
                      ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                      : 'border-sky-400/50 bg-[#002C5F] text-white hover:bg-[#003b7e]'
                  }`}
                >
                  {isEngineExploded ? 'Assemble Engine' : 'Explode Internals'}
                </button>

                <button
                  type="button"
                  onClick={() => onInspectPart('serpentine-belt', true)}
                  aria-pressed={state.engineRunning}
                  className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    state.engineRunning
                      ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100'
                      : 'border-white/10 bg-white/[0.03] text-slate-200 hover:border-white/25 hover:text-white'
                  }`}
                >
                  {state.engineRunning ? 'Stop Engine' : 'Start Engine'}
                </button>

                <button
                  type="button"
                  onClick={() => onInspectPart('fuel-rail', true)}
                  aria-pressed={state.engineRunning && state.engineRpmTarget > 2000}
                  className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    state.engineRunning && state.engineRpmTarget > 2000
                      ? 'border-amber-400/70 bg-amber-500/20 text-amber-100'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  {state.engineRunning && state.engineRpmTarget > 2000 ? 'Idle (780)' : 'Rev 5,200'}
                </button>

                <button
                  type="button"
                  onClick={() => onInspectPart('engine-cover', true)}
                  aria-pressed={state.engineCoverRemoved}
                  className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    state.engineCoverRemoved
                      ? 'border-sky-400 bg-[#002C5F] text-white'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  {state.engineCoverRemoved ? 'Cover: Off' : 'Remove Cover'}
                </button>

                <button
                  type="button"
                  onClick={() => onInspectPart('oil-dipstick', true)}
                  aria-pressed={state.oilDipstickPulled}
                  className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    state.oilDipstickPulled
                      ? 'border-amber-400/70 bg-amber-500/15 text-amber-100'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  Dipstick
                </button>

                <button
                  type="button"
                  onClick={() => onInspectPart('fuse-relay-box', true)}
                  aria-pressed={state.fuseBoxOpen}
                  className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    state.fuseBoxOpen
                      ? 'border-sky-400 bg-[#002C5F] text-white'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  Fuse Box
                </button>

                <button
                  type="button"
                  onClick={() => onInspectPart('air-filter-box', true)}
                  aria-pressed={state.airboxOpen}
                  className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    state.airboxOpen
                      ? 'border-sky-400 bg-[#002C5F] text-white'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  Airbox
                </button>

                <button
                  type="button"
                  onClick={() => onInspectPart('battery-12v', true)}
                  aria-pressed={state.batteryCoverOpen}
                  className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    state.batteryCoverOpen
                      ? 'border-red-400/70 bg-red-500/15 text-red-100'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  12V Battery
                </button>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto border-t border-white/8 pt-1.5">
                <span className="shrink-0 text-[11px] font-medium text-slate-500">Inspect:</span>
                {ENGINE_PARTS.map((part) => {
                  const active = selectedPartId === part.id;
                  return (
                    <button
                      key={part.id}
                      type="button"
                      onClick={() => onInspectPart(part.id, false)}
                      className={`shrink-0 whitespace-nowrap rounded-md px-2 py-1 text-[11px] transition-colors ${
                        active
                          ? 'bg-sky-500/20 font-medium text-sky-100'
                          : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-100'
                      }`}
                    >
                      {part.name.replace('Smartstream ', '').replace('Engine Bay ', '')}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'cabin' && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto sm:flex-wrap">
                <button
                  type="button"
                  onClick={() => onInspectPart('ignition-start', true)}
                  aria-pressed={state.engineRunning}
                  className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    state.engineRunning
                      ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100'
                      : 'border-white/10 bg-white/[0.03] text-slate-200 hover:border-white/25 hover:text-white'
                  }`}
                >
                  Ignition: {state.engineRunning ? 'ON' : 'OFF'}
                </button>

                <div className="inline-flex shrink-0 items-center rounded-lg border border-white/10 bg-white/[0.03] p-0.5">
                  <span className="px-1.5 text-[11px] text-slate-400">Gear</span>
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
                      className={`rounded px-2 py-1 font-[family-name:var(--font-mono)] text-xs font-semibold transition-colors ${
                        state.gearPosition === g
                          ? 'bg-[#002C5F] text-white'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => onInspectPart('infotainment-screen', true)}
                  className="shrink-0 whitespace-nowrap rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/25 hover:text-white"
                >
                  5&quot; Screen: {state.infotainmentMode.toUpperCase()}
                </button>

                <button
                  type="button"
                  onClick={() => onInspectPart('glovebox', true)}
                  aria-pressed={state.gloveboxOpen}
                  className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    state.gloveboxOpen
                      ? 'border-sky-400 bg-[#002C5F] text-white'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  Glovebox
                </button>

                <button
                  type="button"
                  onClick={() => onInspectPart('sun-visors', true)}
                  aria-pressed={state.sunVisorsDown}
                  className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    state.sunVisorsDown
                      ? 'border-sky-400 bg-[#002C5F] text-white'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  Visors
                </button>

                <button
                  type="button"
                  onClick={() => onInspectPart('dome-light', true)}
                  aria-pressed={state.domeLightOn}
                  className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    state.domeLightOn
                      ? 'border-amber-400/70 bg-amber-500/15 text-amber-100'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  Dome Light
                </button>

                <button
                  type="button"
                  onClick={() => onInspectPart('handbrake-lever', true)}
                  aria-pressed={state.handbrakeUp}
                  className={`shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    state.handbrakeUp
                      ? 'border-sky-400 bg-[#002C5F] text-white'
                      : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  Handbrake
                </button>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto border-t border-white/8 pt-1.5">
                <span className="shrink-0 text-[11px] font-medium text-slate-500">Inspect:</span>
                {CABIN_PARTS.map((part) => {
                  const active = selectedPartId === part.id;
                  return (
                    <button
                      key={part.id}
                      type="button"
                      onClick={() => onInspectPart(part.id, false)}
                      className={`shrink-0 whitespace-nowrap rounded-md px-2 py-1 text-[11px] transition-colors ${
                        active
                          ? 'bg-sky-500/20 font-medium text-sky-100'
                          : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-100'
                      }`}
                    >
                      {part.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'specs' && (
            <div className="flex flex-col gap-2.5">
              <div className="studio-scroll grid max-h-[132px] grid-cols-1 gap-x-6 gap-y-1 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
                {ACCENT_2020_SE_SPECS.map((spec) => (
                  <div
                    key={spec.label}
                    className="flex items-baseline justify-between gap-3 border-b border-white/8 py-1 text-xs"
                  >
                    <span className="text-slate-400">{spec.label}</span>
                    <span className="text-right font-[family-name:var(--font-mono)] text-slate-100 tabular-nums">
                      {spec.value}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between border-t border-white/10 pt-2 text-xs text-slate-400">
                <span className="truncate">2020 Hyundai Accent SE · 5th-Gen HC Sedan</span>
                <button
                  type="button"
                  onClick={onOpenAudioGuide}
                  className="inline-flex shrink-0 items-center gap-1.5 font-medium text-sky-300 hover:text-sky-200"
                >
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Audio Tour</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

import { Download, RotateCcw, Smartphone, Upload, Volume2, VolumeX, X } from 'lucide-react';
import { QualityMode, ResolvedQualityTier } from '../domain/performanceProfile';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  qualityMode: QualityMode;
  resolvedQuality: ResolvedQualityTier;
  soundEnabled: boolean;
  hasAppUpdateReady: boolean;
  currentVersion: string;
  onSelectQuality: (mode: QualityMode) => void;
  onToggleSound: () => void;
  onOpenImportDrawer: () => void;
  onExportGlb: () => void;
  exportingGlb?: boolean;
  onOpenAndroidApp: () => void;
  onResetAll: () => void;
}

const QUALITY_OPTIONS: Array<{ id: QualityMode; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'fast', label: 'Fast' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'ultra', label: 'Ultra' },
];

export function SettingsModal({
  open,
  onClose,
  qualityMode,
  resolvedQuality,
  soundEnabled,
  hasAppUpdateReady,
  currentVersion,
  onSelectQuality,
  onToggleSound,
  onOpenImportDrawer,
  onExportGlb,
  exportingGlb = false,
  onOpenAndroidApp,
  onResetAll,
}: SettingsModalProps) {
  if (!open) return null;

  const activeTierLabel =
    resolvedQuality === 'fast'
      ? 'Fast'
      : resolvedQuality === 'ultra'
        ? 'Ultra'
        : 'Balanced';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="studio-settings-title"
      data-testid="studio-settings-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="pb-safe w-full max-w-md overflow-hidden rounded-t-3xl border border-white/12 bg-[#0b0d11] text-neutral-100 shadow-2xl sm:rounded-2xl">
        {/* Mobile grab handle */}
        <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-white/20" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <h2
              id="studio-settings-title"
              className="font-[family-name:var(--font-display)] text-base font-semibold tracking-tight text-white"
            >
              Studio Settings
            </h2>
            <p className="mt-0.5 text-xs text-neutral-400">
              Graphics · Sound · 3D Model · Android Updates
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-neutral-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        </div>

        <div className="divide-y divide-white/8 px-5 py-2">
          {/* 1. 3D Graphics Quality */}
          <div className="py-4">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-medium text-white">3D Rendering Quality</span>
              <span className="text-xs text-neutral-400">Active · {activeTierLabel}</span>
            </div>
            <p className="mt-0.5 text-xs text-neutral-500">
              Balanced &amp; Ultra enable HDR headlight bloom and soft shadows on capable GPUs.
            </p>
            <div
              className="mt-3 grid grid-cols-4 gap-1 rounded-lg bg-white/[0.05] p-1"
              role="radiogroup"
              aria-label="3D Rendering Quality"
            >
              {QUALITY_OPTIONS.map((opt) => {
                const selected = qualityMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => onSelectQuality(opt.id)}
                    className={`min-h-[36px] rounded-md px-2 text-xs font-medium transition-colors ${
                      selected
                        ? 'bg-[#002C5F] text-white'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Sound Design */}
          <div className="flex items-center justify-between gap-4 py-4">
            <div className="min-w-0">
              <div className="text-sm font-medium text-white">Studio Sound Effects</div>
              <p className="mt-0.5 text-xs text-neutral-400">
                Door latch thuds, switchgear clicks &amp; 1.6L engine idle audio
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={soundEnabled}
              onClick={onToggleSound}
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                soundEnabled
                  ? 'border-white/20 bg-white/10 text-white'
                  : 'border-white/10 bg-transparent text-neutral-400 hover:text-white'
              }`}
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>On</span>
                </>
              ) : (
                <>
                  <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Muted</span>
                </>
              )}
            </button>
          </div>

          {/* 3. Auto-Rig Studio & Custom .GLB */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenImportDrawer();
            }}
            className="flex min-h-[56px] w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:text-white"
          >
            <div className="flex items-center gap-3">
              <Upload className="h-4 w-4 text-neutral-400" aria-hidden="true" />
              <div>
                <div className="text-sm font-medium text-white">Auto-Rig Studio (.GLB)</div>
                <div className="text-xs text-neutral-400">
                  Upload your 2020 Accent GCC .GLB, calibrate panels &amp; align 16V engine bay
                </div>
              </div>
            </div>
            <span className="text-xs font-medium text-neutral-400">Open</span>
          </button>

          {/* 3b. Export Rigged 2020 Accent GCC .GLB */}
          <button
            type="button"
            disabled={exportingGlb}
            onClick={onExportGlb}
            className="flex min-h-[56px] w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:text-white disabled:opacity-60"
          >
            <div className="flex items-center gap-3">
              <Download className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <div>
                <div className="text-sm font-medium text-white">
                  {exportingGlb
                    ? 'Exporting Rigged .GLB…'
                    : 'Export Rigged 2020 Accent (.GLB)'}
                </div>
                <div className="text-xs text-neutral-400">
                  Download standalone binary .GLB with active paint, rig &amp; 16V engine bay
                </div>
              </div>
            </div>
            <span className="text-xs font-medium text-sky-400">
              {exportingGlb ? '…' : 'Save'}
            </span>
          </button>

          {/* 4. Android App & Live Auto-Updates */}
          <button
            type="button"
            data-testid="settings-open-android-btn"
            onClick={() => {
              onClose();
              onOpenAndroidApp();
            }}
            className="flex min-h-[56px] w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:text-white"
          >
            <div className="flex items-center gap-3">
              <Smartphone className="h-4 w-4 text-neutral-400" aria-hidden="true" />
              <div>
                <div className="text-sm font-medium text-white">Android App &amp; Updates</div>
                <div className="text-xs text-neutral-400">
                  {hasAppUpdateReady
                    ? 'New update ready to apply'
                    : `Download APK or connect auto-updates · ${currentVersion}`}
                </div>
              </div>
            </div>
            <span className="text-xs font-medium text-neutral-400">Manage</span>
          </button>

          {/* 5. Reset Studio */}
          <div className="py-4">
            <button
              type="button"
              onClick={() => {
                onResetAll();
                onClose();
              }}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/[0.04] px-4 text-xs font-medium text-neutral-200 transition-colors hover:border-white/25 hover:bg-white/[0.08] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Vehicle &amp; Camera to Showroom Stance</span>
            </button>
            <p className="mt-3 text-center text-[11px] text-neutral-500">
              4-cylinder CAD engine geometry © SampleSize_1 (CC BY 4.0)
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

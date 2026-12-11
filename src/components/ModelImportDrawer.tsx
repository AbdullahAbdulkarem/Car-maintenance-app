import { useRef, useState } from 'react';
import {
  Box,
  Download,
  Eye,
  EyeOff,
  Focus,
  Layers,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AutoRigCalibration,
  AutoRigRole,
  DEFAULT_ENGINE_BAY_OFFSET,
  EngineBayOffset,
  RIG_ROLE_OPTIONS,
} from '../domain/autoRigLogic';
import { CustomModelSummary, CustomPartInfo } from '../domain/customModelLogic';
import { INTERACTIVE_PARTS_CATALOG } from '../domain/interactiveComponents';

interface SavedVaultMeta {
  fileName: string;
  byteLength: number;
}

interface ModelImportDrawerProps {
  open: boolean;
  onClose: () => void;
  customSummary: CustomModelSummary | null;
  isBundledHyundai?: boolean;
  savedVaultMeta?: SavedVaultMeta | null;
  autoRigCalibration: AutoRigCalibration;
  loading: boolean;
  error: string | null;
  selectedCustomMeshKey: string | null;
  isolatedCustomMeshKey: string | null;
  hiddenMeshKeys: Set<string>;
  onSelectFile: (file: File) => void;
  onClearSavedVault?: () => void;
  onFlipYaw180: () => void;
  onRotateYaw90: () => void;
  onUpdateEngineBayOffset: (patch: Partial<EngineBayOffset>) => void;
  onResetEngineBayOffset: () => void;
  onChangeMeshRole: (meshKey: string, role: AutoRigRole) => void;
  onUseBuiltInModel: () => void;
  onUseBundledHyundai?: () => void;
  onExportGlb?: () => void;
  exportingGlb?: boolean;
  onSelectCustomPart: (part: CustomPartInfo) => void;
  onToggleHidePart: (meshKey: string) => void;
  onToggleIsolatePart: (meshKey: string) => void;
}

function formatMb(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ModelImportDrawer({
  open,
  onClose,
  customSummary,
  isBundledHyundai = false,
  savedVaultMeta = null,
  autoRigCalibration,
  loading,
  error,
  selectedCustomMeshKey,
  isolatedCustomMeshKey,
  hiddenMeshKeys,
  onSelectFile,
  onClearSavedVault,
  onFlipYaw180,
  onRotateYaw90,
  onUpdateEngineBayOffset,
  onResetEngineBayOffset,
  onChangeMeshRole,
  onUseBuiltInModel,
  onUseBundledHyundai,
  onExportGlb,
  exportingGlb = false,
  onSelectCustomPart,
  onToggleHidePart,
  onToggleIsolatePart,
}: ModelImportDrawerProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [search, setSearch] = useState('');
  const [showEngineFit, setShowEngineFit] = useState(false);

  if (!open) return null;

  const query = search.trim().toLowerCase();
  const filteredParts = customSummary
    ? customSummary.parts.filter(
        (p) =>
          !query ||
          p.displayName.toLowerCase().includes(query) ||
          p.rawName.toLowerCase().includes(query) ||
          p.rigRole.toLowerCase().includes(query),
      )
    : [];

  const report = customSummary?.autoRigReport ?? null;
  const rigTokens: string[] = [];
  if (report) {
    if (report.hasArticulatedHood) rigTokens.push('Hood');
    if (report.detectedDoorCount > 0) {
      rigTokens.push(
        report.detectedDoorCount === 1
          ? '1 Door'
          : `${report.detectedDoorCount} Doors`,
      );
    }
    if (report.detectedTrunkCount > 0) rigTokens.push('Trunk');
    if (report.detectedWheelCount > 0) {
      rigTokens.push(
        report.detectedWheelCount === 1
          ? '1 Wheel'
          : `${report.detectedWheelCount} Wheels`,
      );
    }
    if (report.detectedPaintCount > 0) rigTokens.push('Clearcoat Paint');
    if (report.detectedLightCount > 0) rigTokens.push('Lights');
    if (report.isVehicle) {
      rigTokens.push(
        report.hasArticulatedHood
          ? '16V Engine Bay Mounted'
          : '16V Engine Bay (X-Ray Hood)',
      );
    }
  }

  const off = autoRigCalibration.engineBayOffset;
  const isOffsetModified =
    Math.abs(off.x - DEFAULT_ENGINE_BAY_OFFSET.x) > 0.005 ||
    Math.abs(off.y - DEFAULT_ENGINE_BAY_OFFSET.y) > 0.005 ||
    Math.abs(off.z - DEFAULT_ENGINE_BAY_OFFSET.z) > 0.005 ||
    Math.abs(off.scale - DEFAULT_ENGINE_BAY_OFFSET.scale) > 0.005;

  return (
    <aside
      aria-label="Auto-Rig Studio 3D GLB Manager"
      data-testid="model-import-drawer"
      className="studio-scroll fixed inset-y-0 right-0 top-14 z-30 flex w-full max-w-[410px] flex-col border-l border-white/10 bg-[#0b0e14]/96 text-slate-100 shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-base font-semibold text-white">
            Auto-Rig Studio (.GLB)
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Upload your 2020 Accent GCC .GLB — auto-rigged &amp; saved offline
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Auto-Rig Studio"
          className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Body */}
      <div className="studio-scroll flex-1 space-y-5 overflow-y-auto px-5 py-4">
        {/* File Upload Dropzone */}
        <div>
          <input
            ref={inputRef}
            type="file"
            accept=".glb,.gltf"
            data-testid="glb-file-input"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onSelectFile(file);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            data-testid="glb-upload-trigger"
            disabled={loading}
            onClick={() => inputRef.current?.click()}
            className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-sky-400/40 bg-sky-500/[0.05] px-4 py-5 text-center transition-colors hover:border-sky-400/80 hover:bg-sky-500/[0.10] disabled:opacity-60"
          >
            <Upload className="h-5 w-5 text-sky-300" aria-hidden="true" />
            <div className="text-sm font-medium text-white">
              {loading ? 'Auto-Rigging 3D Geometry…' : 'Upload .GLB or .GLTF Model'}
            </div>
            <p className="text-xs text-slate-400">
              Supports Draco compression · Auto-rigs hood, doors, wheels, paint &amp; 16V engine bay
            </p>
          </button>

          {savedVaultMeta && onClearSavedVault && (
            <div className="mt-2.5 flex items-center justify-between gap-2 text-xs text-slate-400">
              <span className="truncate font-[family-name:var(--font-mono)] text-[11px] tabular-nums">
                Saved offline · {formatMb(savedVaultMeta.byteLength)}
              </span>
              <button
                type="button"
                data-testid="clear-saved-glb-btn"
                onClick={onClearSavedVault}
                className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-slate-300 transition-colors hover:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear Saved</span>
              </button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mt-2.5 rounded-lg border border-red-400/35 bg-red-500/10 px-3 py-2 text-xs text-red-200"
            >
              {error}
            </div>
          )}
        </div>

        {/* Active Custom / Bundled Model Auto-Rig Inspector */}
        {customSummary ? (
          <div className="space-y-4">
            {/* Active Model Summary & Rig Detection Readout (Zero-Pill Inline Typography) */}
            <div className="space-y-2.5 border-t border-white/10 pt-4">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-white">
                  {customSummary.fileName}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-[family-name:var(--font-mono)] text-[11px] text-slate-400 tabular-nums">
                  <span>{customSummary.partCount} meshes</span>
                  <span aria-hidden="true">·</span>
                  <span>{customSummary.totalTriangles.toLocaleString()} tris</span>
                  {customSummary.matchedPartsCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-300">
                        {customSummary.matchedPartsCount} OEM matched
                      </span>
                    </>
                  )}
                </div>
              </div>

              {rigTokens.length > 0 && (
                <p
                  data-testid="autorig-summary-line"
                  className="text-xs leading-relaxed text-sky-200/90"
                >
                  {rigTokens.join(' · ')}
                </p>
              )}

              {/* Quick Export + Switchers */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {onExportGlb && (
                  <button
                    type="button"
                    data-testid="export-rigged-glb-btn"
                    disabled={exportingGlb}
                    onClick={onExportGlb}
                    className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#002C5F] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#003b7e] disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{exportingGlb ? 'Exporting…' : 'Export Rigged .GLB'}</span>
                  </button>
                )}

                {!isBundledHyundai && onUseBundledHyundai && (
                  <button
                    type="button"
                    onClick={onUseBundledHyundai}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs font-medium text-slate-200 transition-colors hover:border-white/30 hover:text-white"
                  >
                    <Box className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Studio Accent</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onUseBuiltInModel}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/12 px-2.5 text-xs font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>CAD Cutaway</span>
                </button>
              </div>

              {isBundledHyundai && (
                <p className="text-[10.5px] text-slate-500">
                  Bundled 2020 Accent Studio Shell (1.15 MB) · Exterior mesh CC-BY-4.0 by{' '}
                  <a
                    href="https://sketchfab.com/shreyanshchaurasia13"
                    target="_blank"
                    rel="noreferrer"
                    className="text-sky-300 underline-offset-2 hover:underline"
                  >
                    @ShreyanshChaurasia_13
                  </a>
                </p>
              )}
            </div>

            {/* Calibration: Orientation + 16V Engine Bay Fit */}
            {report?.isVehicle && (
              <div className="space-y-3 border-t border-white/10 pt-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-white">Orientation &amp; Engine Fit</div>
                    <div className="font-[family-name:var(--font-mono)] text-[11px] text-slate-400 tabular-nums">
                      Heading offset · {autoRigCalibration.yawOffsetDeg}°
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="autorig-flip-180"
                      onClick={onFlipYaw180}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/30 hover:text-white"
                    >
                      <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Flip 180°</span>
                    </button>
                    <button
                      type="button"
                      data-testid="autorig-rotate-90"
                      onClick={onRotateYaw90}
                      className="inline-flex min-h-[36px] items-center rounded-lg border border-white/15 bg-white/[0.04] px-2.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/30 hover:text-white"
                    >
                      +90°
                    </button>
                  </div>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setShowEngineFit((v) => !v)}
                    aria-expanded={showEngineFit}
                    className="flex min-h-[36px] w-full items-center justify-between text-xs font-medium text-slate-300 transition-colors hover:text-white"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <SlidersHorizontal className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                      <span>Align 16V Engine Bay Inside Hood</span>
                    </span>
                    <span className="font-[family-name:var(--font-mono)] text-[11px] text-slate-400">
                      {showEngineFit ? 'Hide' : 'Adjust'}
                    </span>
                  </button>

                  {showEngineFit && (
                    <div className="mt-2.5 space-y-2.5 rounded-lg border border-white/10 bg-white/[0.03] p-3">
                      <div className="flex items-center gap-2.5">
                        <label
                          htmlFor="eng-fit-z"
                          className="w-16 shrink-0 text-[11px] text-slate-300"
                        >
                          Fore / Aft
                        </label>
                        <input
                          id="eng-fit-z"
                          type="range"
                          min={-0.6}
                          max={0.6}
                          step={0.01}
                          value={off.z}
                          onChange={(e) => onUpdateEngineBayOffset({ z: Number(e.target.value) })}
                          className="studio-slider min-w-0 flex-1"
                        />
                        <span className="w-11 text-right font-[family-name:var(--font-mono)] text-[11px] text-slate-200 tabular-nums">
                          {off.z >= 0 ? `+${off.z.toFixed(2)}` : off.z.toFixed(2)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <label
                          htmlFor="eng-fit-y"
                          className="w-16 shrink-0 text-[11px] text-slate-300"
                        >
                          Height
                        </label>
                        <input
                          id="eng-fit-y"
                          type="range"
                          min={-0.35}
                          max={0.35}
                          step={0.01}
                          value={off.y}
                          onChange={(e) => onUpdateEngineBayOffset({ y: Number(e.target.value) })}
                          className="studio-slider min-w-0 flex-1"
                        />
                        <span className="w-11 text-right font-[family-name:var(--font-mono)] text-[11px] text-slate-200 tabular-nums">
                          {off.y >= 0 ? `+${off.y.toFixed(2)}` : off.y.toFixed(2)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <label
                          htmlFor="eng-fit-scale"
                          className="w-16 shrink-0 text-[11px] text-slate-300"
                        >
                          Bay Scale
                        </label>
                        <input
                          id="eng-fit-scale"
                          type="range"
                          min={0.75}
                          max={1.3}
                          step={0.01}
                          value={off.scale}
                          onChange={(e) =>
                            onUpdateEngineBayOffset({ scale: Number(e.target.value) })
                          }
                          className="studio-slider min-w-0 flex-1"
                        />
                        <span className="w-11 text-right font-[family-name:var(--font-mono)] text-[11px] text-slate-200 tabular-nums">
                          {Math.round(off.scale * 100)}%
                        </span>
                      </div>

                      {isOffsetModified && (
                        <div className="flex justify-end pt-0.5">
                          <button
                            type="button"
                            onClick={onResetEngineBayOffset}
                            className="text-[11px] font-medium text-sky-300 hover:text-sky-200"
                          >
                            Reset Fit
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Split Model Components + 1-Tap Mesh Role Reassignment */}
            <div className="space-y-2 border-t border-white/10 pt-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white">
                  Mesh Rigging &amp; Parts ({filteredParts.length})
                </span>
                {isolatedCustomMeshKey && (
                  <button
                    type="button"
                    onClick={() => onToggleIsolatePart(isolatedCustomMeshKey)}
                    className="text-xs font-medium text-sky-300 hover:text-sky-200"
                  >
                    Show All Parts
                  </button>
                )}
              </div>

              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter meshes or roles (e.g. hood, wheel, door)…"
                className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-sky-400"
              />

              <div className="divide-y divide-white/8 border-y border-white/10">
                {filteredParts.slice(0, 90).map((part) => {
                  const isSelected = selectedCustomMeshKey === part.meshKey;
                  const isIsolated = isolatedCustomMeshKey === part.meshKey;
                  const isHidden = hiddenMeshKeys.has(part.meshKey);
                  const oemMatch = part.matchedAccentPartId
                    ? INTERACTIVE_PARTS_CATALOG[part.matchedAccentPartId]
                    : null;

                  return (
                    <div
                      key={part.meshKey}
                      className={`flex items-center justify-between gap-2 py-2 text-xs ${
                        isSelected ? 'text-white' : 'text-slate-300'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectCustomPart(part)}
                        className="min-w-0 flex-1 text-left transition-colors hover:text-white"
                      >
                        <div className="truncate font-medium">{part.displayName}</div>
                        <div className="mt-0.5 flex items-center gap-1.5 font-[family-name:var(--font-mono)] text-[10.5px] text-slate-400 tabular-nums">
                          <span>{part.triangleCount.toLocaleString()} tris</span>
                          {oemMatch && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-300">{oemMatch.estimatedCostOem}</span>
                            </>
                          )}
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-1">
                        <select
                          aria-label={`Assign rig role for ${part.displayName}`}
                          value={part.rigRole}
                          onChange={(e) =>
                            onChangeMeshRole(part.meshKey, e.target.value as AutoRigRole)
                          }
                          className="min-h-[30px] max-w-[104px] rounded-md border border-white/12 bg-[#12161f] px-1.5 text-[11px] text-slate-200 outline-none focus:border-sky-400"
                        >
                          {RIG_ROLE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => onToggleIsolatePart(part.meshKey)}
                          title={isIsolated ? 'Show all parts' : 'Isolate part'}
                          aria-label={isIsolated ? 'Show all parts' : `Isolate ${part.displayName}`}
                          className={`flex min-h-[30px] min-w-[30px] items-center justify-center rounded-md transition-colors ${
                            isIsolated
                              ? 'bg-sky-500/20 text-sky-300'
                              : 'text-slate-400 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          <Focus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleHidePart(part.meshKey)}
                          title={isHidden ? 'Show part' : 'Hide part'}
                          aria-label={isHidden ? `Show ${part.displayName}` : `Hide ${part.displayName}`}
                          className={`flex min-h-[30px] min-w-[30px] items-center justify-center rounded-md transition-colors ${
                            isHidden
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'text-slate-400 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          {isHidden ? (
                            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* Procedural Cutaway Mode Active: Quick Return to Studio .GLB or Export */
          <div className="space-y-4 border-t border-white/10 pt-4 text-xs leading-relaxed text-slate-300">
            {onUseBundledHyundai && (
              <button
                type="button"
                onClick={onUseBundledHyundai}
                className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg bg-[#002C5F] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#003b7e]"
              >
                <Box className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Load Studio 2020 Accent GCC (.GLB)</span>
              </button>
            )}
            {onExportGlb && (
              <button
                type="button"
                disabled={exportingGlb}
                onClick={onExportGlb}
                className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-3 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {exportingGlb ? 'Exporting 2020 Accent .GLB…' : 'Export 2020 Accent GCC (.GLB)'}
                </span>
              </button>
            )}

            <div className="flex items-start gap-2.5">
              <Box className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
              <div>
                <div className="font-medium text-white">Bring Your Own 2020 Accent .GLB</div>
                <p className="mt-1 text-slate-400">
                  Upload any Sketchfab, Blender, or CGTrader <strong className="text-slate-200">.GLB</strong>{' '}
                  file. The studio auto-detects orientation, upgrades paint to clearcoat, rigs
                  articulated panels and spinning wheels, and mounts the 16V engine bay underneath.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Layers className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
              <div>
                <div className="font-medium text-white">Saved Offline Automatically</div>
                <p className="mt-1 text-slate-400">
                  Your uploaded model and rigging overrides stay stored locally in your browser so
                  the app opens straight to your car next time.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

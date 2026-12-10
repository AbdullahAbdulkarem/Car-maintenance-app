import { useRef, useState } from 'react';
import { Box, Download, Eye, EyeOff, Focus, Layers, RotateCcw, Upload, X } from 'lucide-react';
import { CustomModelSummary, CustomPartInfo } from '../domain/customModelLogic';
import { INTERACTIVE_PARTS_CATALOG } from '../domain/interactiveComponents';

interface ModelImportDrawerProps {
  open: boolean;
  onClose: () => void;
  customSummary: CustomModelSummary | null;
  isBundledHyundai?: boolean;
  loading: boolean;
  error: string | null;
  selectedCustomMeshKey: string | null;
  isolatedCustomMeshKey: string | null;
  hiddenMeshKeys: Set<string>;
  onSelectFile: (file: File) => void;
  onUseBuiltInModel: () => void;
  onUseBundledHyundai?: () => void;
  onExportGlb?: () => void;
  exportingGlb?: boolean;
  onSelectCustomPart: (part: CustomPartInfo) => void;
  onToggleHidePart: (meshKey: string) => void;
  onToggleIsolatePart: (meshKey: string) => void;
}

export function ModelImportDrawer({
  open,
  onClose,
  customSummary,
  isBundledHyundai = false,
  loading,
  error,
  selectedCustomMeshKey,
  isolatedCustomMeshKey,
  hiddenMeshKeys,
  onSelectFile,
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

  if (!open) return null;

  const filteredParts = customSummary
    ? customSummary.parts.filter(
        (p) =>
          p.displayName.toLowerCase().includes(search.toLowerCase()) ||
          p.rawName.toLowerCase().includes(search.toLowerCase()),
      )
    : [];

  return (
    <aside
      aria-label="Import 3D GLB Model"
      data-testid="model-import-drawer"
      className="studio-scroll fixed inset-y-0 right-0 top-14 z-30 flex w-full max-w-[400px] flex-col border-l border-white/10 bg-[#0b0e14]/96 text-slate-100 shadow-2xl"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-base font-semibold text-white">
            3D Model Importer
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">
            Load any real .GLB car or engine to auto-explode &amp; inspect
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close 3D model importer"
          className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white"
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
            className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-sky-400/40 bg-sky-500/[0.05] px-4 py-6 text-center transition-colors hover:border-sky-400/80 hover:bg-sky-500/[0.10] disabled:opacity-60"
          >
            <Upload className="h-6 w-6 text-sky-300" aria-hidden="true" />
            <div className="text-sm font-medium text-white">
              {loading ? 'Parsing 3D Geometry...' : 'Choose .GLB or .GLTF File'}
            </div>
            <p className="text-xs text-slate-400">
              Auto-scales to studio plinth, splits every mesh &amp; links Accent OEM costs
            </p>
          </button>

          {error && (
            <div
              role="alert"
              className="mt-2.5 rounded-lg border border-red-400/35 bg-red-500/10 px-3 py-2 text-xs text-red-200"
            >
              {error}
            </div>
          )}
        </div>

        {/* Active Custom Model Summary + Part Explorer */}
        {customSummary ? (
          <div className="space-y-4">
            <div className="border-t border-white/10 pt-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-white">
                    {customSummary.fileName}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 font-[family-name:var(--font-mono)] text-[11px] text-slate-400 tabular-nums">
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

                <button
                  type="button"
                  onClick={onUseBuiltInModel}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/30 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Articulated Car</span>
                </button>
              </div>
              {isBundledHyundai && (
                <p className="mt-2 text-[10.5px] text-slate-400">
                  Optimized for low-RAM Android (1.15 MB) · Exterior mesh CC-BY-4.0 by{' '}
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

            {/* Search Parts inside GLB */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">
                  Split Model Components ({filteredParts.length})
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
                placeholder="Filter parts (e.g. bumper, piston, wheel)..."
                className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-sky-400"
              />

              <div className="divide-y divide-white/8 border-y border-white/10">
                {filteredParts.slice(0, 80).map((part) => {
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
                        <div className="truncate font-medium">
                          {part.displayName}
                        </div>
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
                        <button
                          type="button"
                          onClick={() => onToggleIsolatePart(part.meshKey)}
                          title={isIsolated ? 'Show all parts' : 'Isolate part'}
                          aria-label={isIsolated ? `Show all parts` : `Isolate ${part.displayName}`}
                          className={`rounded-md p-1.5 transition-colors ${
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
                          className={`rounded-md p-1.5 transition-colors ${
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
          /* Helpful Guide + Quick Switch Back to Bundled Real Hyundai .GLB */
          <div className="space-y-4 border-t border-white/10 pt-4 text-xs leading-relaxed text-slate-300">
            {onExportGlb && (
              <button
                type="button"
                disabled={exportingGlb}
                onClick={onExportGlb}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#002C5F] px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#003b7e] disabled:opacity-60"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                {exportingGlb ? 'Exporting 2022 Accent .GLB...' : 'Export 2022 Accent GCC (.GLB)'}
              </button>
            )}
            {onUseBundledHyundai && (
              <button
                type="button"
                onClick={onUseBundledHyundai}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10"
              >
                <Box className="h-3.5 w-3.5" aria-hidden="true" />
                Switch to Legacy Bundled (.GLB)
              </button>
            )}
            <div className="flex items-start gap-2.5">
              <Box className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
              <div>
                <div className="font-medium text-white">Where to get a real 2020 Accent .GLB</div>
                <p className="mt-1 text-slate-400">
                  Search &ldquo;Hyundai Accent&rdquo; or &ldquo;Inline-4 Engine&rdquo; on Sketchfab,
                  CGTrader, or TurboSquid and download in <strong className="text-slate-200">.GLB</strong>{' '}
                  format (works directly on Android and desktop).
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Layers className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" aria-hidden="true" />
              <div>
                <div className="font-medium text-white">Automatic Stark Disassembly</div>
                <p className="mt-1 text-slate-400">
                  Once loaded, use the <strong className="text-slate-200">Explode</strong> slider to
                  float every individual mesh outward with holographic tethers, tap any piece to
                  isolate it, or drag a new <strong className="text-slate-200">.glb</strong> onto
                  the viewport anytime.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

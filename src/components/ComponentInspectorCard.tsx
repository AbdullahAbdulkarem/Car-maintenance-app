import { Crosshair, Eye, EyeOff, Focus, Play, X } from 'lucide-react';
import { CameraPresetId, VehicleInteractiveState } from '../domain/accentSpecs';
import { CustomPartInfo } from '../domain/customModelLogic';
import {
  INTERACTIVE_PARTS_CATALOG,
  InteractivePartId,
} from '../domain/interactiveComponents';

interface ComponentInspectorCardProps {
  partId: InteractivePartId | null;
  customPart: CustomPartInfo | null;
  vehicleState: VehicleInteractiveState;
  isCustomIsolated?: boolean;
  isCustomHidden?: boolean;
  onActuate: (partId: InteractivePartId) => void;
  onFocusCamera: (preset: CameraPresetId) => void;
  onFocusCustomMesh?: (meshKey: string) => void;
  onToggleIsolateCustom?: (meshKey: string) => void;
  onToggleHideCustom?: (meshKey: string) => void;
  onClose: () => void;
}

export function ComponentInspectorCard({
  partId,
  customPart,
  vehicleState,
  isCustomIsolated = false,
  isCustomHidden = false,
  onActuate,
  onFocusCamera,
  onFocusCustomMesh,
  onToggleIsolateCustom,
  onToggleHideCustom,
  onClose,
}: ComponentInspectorCardProps) {
  const effectiveAccentPartId = customPart ? customPart.matchedAccentPartId : partId;
  const accentPart = effectiveAccentPartId
    ? INTERACTIVE_PARTS_CATALOG[effectiveAccentPartId]
    : null;

  if (!accentPart && !customPart) return null;

  const categoryLabel = customPart
    ? accentPart
      ? 'Imported .GLB · OEM Match'
      : 'Imported .GLB Mesh'
    : accentPart?.category === 'engine-internal'
      ? '1.6L Engine Internal'
      : accentPart?.category === 'engine'
        ? '1.6L Engine Bay'
        : accentPart?.category === 'cabin'
          ? 'Cabin Interior'
          : 'Exterior';

  const title = customPart ? customPart.displayName : accentPart!.name;
  const subtitle = customPart ? customPart.materialName : accentPart!.subsystem;

  return (
    <aside
      aria-label={`Component Inspector: ${title}`}
      data-testid="component-inspector-card"
      data-part-id={customPart ? customPart.meshKey : accentPart?.id ?? 'none'}
      className="studio-scroll fixed inset-x-2.5 top-[60px] z-20 max-h-[32vh] w-auto overflow-y-auto rounded-xl border border-white/12 bg-[#0a0d13]/95 p-3 text-slate-100 shadow-2xl sm:inset-x-auto sm:left-5 sm:top-[72px] sm:max-h-[calc(100vh-19rem)] sm:w-[344px] sm:p-4"
    >
      {/* Header: Clean Unboxed Metadata Kicker + Title */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-sky-300">
            <span className="shrink-0">{categoryLabel}</span>
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="truncate text-slate-400">{subtitle}</span>
          </div>
          <h2 className="mt-0.5 font-[family-name:var(--font-display)] text-sm font-semibold leading-snug text-white sm:text-[15px]">
            {title}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close component inspector"
          className="rounded-md p-1 text-slate-400 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Custom GLB Geometry Metadata (clean hairline rows, zero nested boxes) */}
      {customPart && (
        <div className="mt-2.5 divide-y divide-white/8 border-y border-white/10 text-[11px]">
          <div className="flex items-baseline justify-between gap-3 py-1.5">
            <span className="text-slate-400">Triangles</span>
            <span className="font-[family-name:var(--font-mono)] text-slate-100 tabular-nums">
              {customPart.triangleCount.toLocaleString()}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-3 py-1.5">
            <span className="text-slate-400">Dimensions</span>
            <span className="font-[family-name:var(--font-mono)] text-slate-200 tabular-nums">
              {customPart.dimensionsMm.x} × {customPart.dimensionsMm.y} × {customPart.dimensionsMm.z} mm
            </span>
          </div>
        </div>
      )}

      {/* 2020 Hyundai Accent SE OEM Cost & Status Breakdown (flat hairline table) */}
      {accentPart && (
        <div
          className="mt-2 divide-y divide-white/8 border-y border-white/10 text-[11px] sm:mt-3"
          data-testid="inspector-cost-breakdown"
        >
          <div className="flex items-baseline justify-between gap-3 py-1.5">
            <span className="text-slate-400">OEM #</span>
            <span className="font-[family-name:var(--font-mono)] text-sky-200 tabular-nums">
              {accentPart.oemPartNumber}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-3 py-1.5">
            <span className="text-slate-400">OEM Dealer</span>
            <span className="text-right font-[family-name:var(--font-mono)] font-medium text-emerald-300 tabular-nums">
              {accentPart.estimatedCostOem}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-3 py-1.5">
            <span className="text-slate-400">Aftermarket</span>
            <span className="text-right font-[family-name:var(--font-mono)] text-slate-100 tabular-nums">
              {accentPart.estimatedCostAftermarket}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-3 py-1.5">
            <span className="text-slate-400">Labor / DIY</span>
            <span className="text-right font-[family-name:var(--font-mono)] text-slate-200 tabular-nums">
              {accentPart.laborEstimate}
            </span>
          </div>
        </div>
      )}

      {/* Primary Action Row (immediately reachable above fold on mobile & desktop) */}
      <div className="mt-2.5 flex items-center gap-2 sm:mt-3">
        {customPart ? (
          <>
            <button
              type="button"
              onClick={() => onToggleIsolateCustom?.(customPart.meshKey)}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors sm:py-2 ${
                isCustomIsolated
                  ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                  : 'border-sky-400/50 bg-[#002C5F] text-white hover:bg-[#003b7e]'
              }`}
            >
              <Focus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isCustomIsolated ? 'Show All Parts' : 'Isolate Part'}</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleHideCustom?.(customPart.meshKey)}
              aria-label={isCustomHidden ? 'Show part' : 'Hide part'}
              className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/25 hover:text-white sm:py-2"
            >
              {isCustomHidden ? (
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{isCustomHidden ? 'Show' : 'Hide'}</span>
            </button>
            <button
              type="button"
              onClick={() => onFocusCustomMesh?.(customPart.meshKey)}
              aria-label="Focus camera on custom part"
              className="inline-flex shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/[0.04] p-2 text-slate-200 transition-colors hover:border-white/25 hover:text-white"
            >
              <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </>
        ) : (
          accentPart && (
            <>
              <button
                type="button"
                onClick={() => onActuate(accentPart.id)}
                data-testid="inspector-actuate-btn"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#002C5F] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#003b7e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 sm:py-2"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="truncate">{accentPart.actionLabel(vehicleState)}</span>
              </button>

              <button
                type="button"
                onClick={() => onFocusCamera(accentPart.focusCamera)}
                aria-label="Focus camera on component"
                title="Focus Camera"
                className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/25 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400 sm:py-2"
              >
                <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Focus</span>
              </button>
            </>
          )
        )}
      </div>

      {/* Component Purpose & Ownership Notes */}
      {accentPart && (
        <>
          <div className="mt-2.5">
            <div className="text-[11px] font-medium text-slate-400">Purpose</div>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-200">
              {accentPart.description}
            </p>
          </div>

          <div className="mt-2.5 space-y-1 border-t border-white/10 pt-2 text-[11px] leading-relaxed">
            <div>
              <span className="font-medium text-slate-400">Common symptoms: </span>
              <span className="text-slate-300">{accentPart.commonSymptoms}</span>
            </div>
            <div>
              <span className="font-medium text-slate-400">Service interval: </span>
              <span className="text-slate-300">{accentPart.maintenanceInterval}</span>
            </div>
            <div className="font-[family-name:var(--font-mono)] text-[10.5px] text-slate-400 tabular-nums">
              {accentPart.specLabel}
            </div>
          </div>
        </>
      )}
    </aside>
  );
}

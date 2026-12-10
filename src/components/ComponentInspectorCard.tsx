import { Crosshair, Eye, EyeOff, Focus, Play, Wrench, X } from 'lucide-react';
import { CameraPresetId, VehicleInteractiveState } from '../domain/accentSpecs';
import { CustomPartInfo } from '../domain/customModelLogic';
import {
  INTERACTIVE_PARTS_CATALOG,
  InteractivePartId,
} from '../domain/interactiveComponents';
import { findGuideForPart } from '../domain/maintenanceGuides';

interface ComponentInspectorCardProps {
  partId: InteractivePartId | null;
  customPart: CustomPartInfo | null;
  vehicleState: VehicleInteractiveState;
  isCustomIsolated?: boolean;
  isCustomHidden?: boolean;
  isBuiltInIsolated?: boolean;
  onActuate: (partId: InteractivePartId) => void;
  onFocusCamera: (preset: CameraPresetId) => void;
  onFocusBuiltInPart?: (partId: InteractivePartId) => void;
  onToggleIsolateBuiltIn?: (partId: InteractivePartId) => void;
  onStartMaintenanceGuide?: (guideId: string) => void;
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
  isBuiltInIsolated = false,
  onActuate,
  onFocusCamera,
  onFocusBuiltInPart,
  onToggleIsolateBuiltIn,
  onStartMaintenanceGuide,
  onFocusCustomMesh,
  onToggleIsolateCustom,
  onToggleHideCustom,
  onClose,
}: ComponentInspectorCardProps) {
  const effectiveAccentPartId = customPart ? customPart.matchedAccentPartId : partId;
  const accentPart = effectiveAccentPartId
    ? INTERACTIVE_PARTS_CATALOG[effectiveAccentPartId]
    : null;
  const matchingGuide = effectiveAccentPartId ? findGuideForPart(effectiveAccentPartId) : null;

  if (!accentPart && !customPart) return null;

  const categoryLabel = customPart
    ? accentPart
      ? 'Matched OEM Part'
      : '3D Mesh'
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
      className="studio-scroll pb-safe fixed inset-x-0 bottom-0 z-30 max-h-[44vh] w-full overflow-y-auto rounded-t-3xl border-t border-white/14 bg-[#0b0d11]/98 px-4 pt-2 pb-5 text-neutral-100 shadow-2xl sm:inset-x-auto sm:bottom-auto sm:left-5 sm:top-[72px] sm:max-h-[calc(100vh-15.5rem)] sm:w-[344px] sm:rounded-2xl sm:border sm:p-4 sm:pb-5"
    >
      {/* Mobile drag indicator */}
      <div className="mb-2 flex justify-center sm:hidden" aria-hidden="true">
        <span className="h-1 w-9 rounded-full bg-white/20" />
      </div>

      {/* Header: Clean Unboxed Metadata Kicker + Title */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-neutral-400">
            <span className="shrink-0 text-neutral-300">{categoryLabel}</span>
            <span className="text-neutral-600" aria-hidden="true">
              ·
            </span>
            <span className="truncate">{subtitle}</span>
          </div>
          <h2 className="mt-0.5 font-[family-name:var(--font-display)] text-base font-semibold leading-snug text-white">
            {title}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close component inspector"
          className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-neutral-400 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Primary Action Row (immediately reachable in thumb zone on mobile) */}
      <div className="mt-3 flex items-center gap-2">
        {customPart ? (
          <>
            <button
              type="button"
              onClick={() => onToggleIsolateCustom?.(customPart.meshKey)}
              className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium transition-colors ${
                isCustomIsolated
                  ? 'border border-white/30 bg-white/15 text-white'
                  : 'bg-[#002C5F] text-white hover:bg-[#003b7e]'
              }`}
            >
              <Focus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isCustomIsolated ? 'Show All Parts' : 'Isolate Part'}</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleHideCustom?.(customPart.meshKey)}
              aria-label={isCustomHidden ? 'Show part' : 'Hide part'}
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1 rounded-xl border border-white/12 bg-white/[0.04] px-3 text-xs font-medium text-neutral-200 transition-colors hover:border-white/25 hover:text-white"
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
              className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-xl border border-white/12 bg-white/[0.04] text-neutral-200 transition-colors hover:border-white/25 hover:text-white"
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
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#002C5F] px-3 text-xs font-medium text-white transition-colors hover:bg-[#003b7e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="truncate">{accentPart.actionLabel(vehicleState)}</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleIsolateBuiltIn?.(accentPart.id)}
                data-testid="inspector-isolate-btn"
                aria-pressed={isBuiltInIsolated}
                title={isBuiltInIsolated ? 'Restore all parts' : 'Isolate part and ghost rest'}
                className={`inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-white ${
                  isBuiltInIsolated
                    ? 'border-white/35 bg-white/15 text-white'
                    : 'border-white/12 bg-white/[0.04] text-neutral-200 hover:border-white/25 hover:text-white'
                }`}
              >
                <Focus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isBuiltInIsolated ? 'Show All' : 'Isolate'}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onFocusBuiltInPart
                    ? onFocusBuiltInPart(accentPart.id)
                    : onFocusCamera(accentPart.focusCamera)
                }
                aria-label="Focus camera on component"
                title="Focus Camera"
                className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-xl border border-white/12 bg-white/[0.04] text-neutral-200 transition-colors hover:border-white/25 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
              >
                <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </>
          )
        )}
      </div>

      {/* Direct Guided 3D Maintenance Procedure Launcher */}
      {matchingGuide && onStartMaintenanceGuide && (
        <button
          type="button"
          data-testid="inspector-start-guide-btn"
          onClick={() => onStartMaintenanceGuide(matchingGuide.id)}
          className="mt-2 flex min-h-[38px] w-full items-center justify-between gap-2 rounded-xl border border-white/14 bg-white/[0.04] px-3 text-left text-xs font-medium text-neutral-100 transition-colors hover:border-white/30 hover:bg-white/[0.08]"
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <Wrench className="h-3.5 w-3.5 shrink-0 text-neutral-300" aria-hidden="true" />
            <span className="truncate">3D Guide: {matchingGuide.title}</span>
          </span>
          <span className="shrink-0 font-[family-name:var(--font-mono)] text-[10px] text-neutral-400">
            {matchingGuide.steps.length} steps
          </span>
        </button>
      )}

      {/* Custom GLB Geometry Metadata (clean hairline rows, zero nested boxes) */}
      {customPart && (
        <div className="mt-3 divide-y divide-white/8 border-y border-white/10 text-xs">
          <div className="flex items-baseline justify-between gap-3 py-2">
            <span className="text-neutral-400">Triangles</span>
            <span className="font-[family-name:var(--font-mono)] text-neutral-100 tabular-nums">
              {customPart.triangleCount.toLocaleString()}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-3 py-2">
            <span className="text-neutral-400">Dimensions</span>
            <span className="font-[family-name:var(--font-mono)] text-neutral-200 tabular-nums">
              {customPart.dimensionsMm.x} × {customPart.dimensionsMm.y} × {customPart.dimensionsMm.z} mm
            </span>
          </div>
        </div>
      )}

      {/* 2020 Hyundai Accent SE OEM Cost & Status Breakdown */}
      {accentPart && (
        <div
          className="mt-3 divide-y divide-white/8 border-y border-white/10 text-xs"
          data-testid="inspector-cost-breakdown"
        >
          <div className="flex items-baseline justify-between gap-3 py-2">
            <span className="text-neutral-400">OEM #</span>
            <span className="font-[family-name:var(--font-mono)] text-neutral-100 tabular-nums">
              {accentPart.oemPartNumber}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-3 py-2">
            <span className="text-neutral-400">OEM Dealer</span>
            <span className="text-right font-[family-name:var(--font-mono)] font-medium text-emerald-300 tabular-nums">
              {accentPart.estimatedCostOem}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-3 py-2">
            <span className="text-neutral-400">Aftermarket</span>
            <span className="text-right font-[family-name:var(--font-mono)] text-neutral-100 tabular-nums">
              {accentPart.estimatedCostAftermarket}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-3 py-2">
            <span className="text-neutral-400">Labor / DIY</span>
            <span className="text-right font-[family-name:var(--font-mono)] text-neutral-300 tabular-nums">
              {accentPart.laborEstimate}
            </span>
          </div>
        </div>
      )}

      {/* Component Purpose & Ownership Notes */}
      {accentPart && (
        <>
          <div className="mt-3">
            <div className="text-[11px] font-medium text-neutral-400">Purpose</div>
            <p className="mt-0.5 text-xs leading-relaxed text-neutral-200">
              {accentPart.description}
            </p>
          </div>

          <div className="mt-3 space-y-1 border-t border-white/10 pt-2.5 text-[11px] leading-relaxed">
            <div>
              <span className="font-medium text-neutral-400">Common symptoms: </span>
              <span className="text-neutral-300">{accentPart.commonSymptoms}</span>
            </div>
            <div>
              <span className="font-medium text-neutral-400">Service interval: </span>
              <span className="text-neutral-300">{accentPart.maintenanceInterval}</span>
            </div>
            <div className="font-[family-name:var(--font-mono)] text-[10.5px] text-neutral-400 tabular-nums">
              {accentPart.specLabel}
            </div>
          </div>
        </>
      )}
    </aside>
  );
}

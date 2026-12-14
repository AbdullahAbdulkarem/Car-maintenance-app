import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import {
  Box,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { CameraPresetId, VehicleInteractiveState } from '../domain/accentSpecs';
import type { InteractivePartId } from '../domain/interactiveComponents';
import {
  computeStudioImageFilter,
  EXTERIOR_360_FRAMES,
  QUICK_ANGLE_STOPS,
  type Exterior360Hotspot,
} from '../domain/exterior360Data';
import { getExteriorFinish } from '../domain/studioLogic';

interface Exterior360ViewerProps {
  vehicleState: VehicleInteractiveState;
  activeCameraPreset: CameraPresetId;
  cameraTriggerNonce: number;
  dockCollapsed: boolean;
  rightDrawerOpen: boolean;
  onOpenEngine3D: () => void;
  onInspectPart: (partId: InteractivePartId) => void;
}

const FRAME_COUNT = EXTERIOR_360_FRAMES.length;
const STEP_DEG = 360 / FRAME_COUNT;
const MIN_ZOOM = 1;
const MAX_ZOOM = 2.2;

function wrapAngle(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

function shortestAngleDelta(fromDeg: number, toDeg: number): number {
  let diff = ((toDeg - fromDeg + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
}

function presetToAngleDeg(preset: CameraPresetId): number | null {
  switch (preset) {
    case 'front-grille':
      return 0;
    case 'hero-front':
      return 45;
    case 'side-profile':
      return 90;
    case 'rear-three-quarter':
      return 135;
    default:
      return null;
  }
}

export function Exterior360Viewer({
  vehicleState,
  activeCameraPreset,
  cameraTriggerNonce,
  dockCollapsed,
  rightDrawerOpen,
  onOpenEngine3D,
  onInspectPart,
}: Exterior360ViewerProps) {
  // Start on signature Front-Left 3/4 angle (45°)
  const [angleDeg, setAngleDeg] = useState<number>(45);
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [autoSpin, setAutoSpin] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [loadedSrcs, setLoadedSrcs] = useState<Set<string>>(() => new Set());
  const [failedSrcs, setFailedSrcs] = useState<Set<string>>(() => new Set());

  const angleRef = useRef<number>(45);
  const velocityRef = useRef<number>(0);
  const targetAngleRef = useRef<number | null>(null);
  const draggingRef = useRef<boolean>(false);
  const dragModeRef = useRef<'spin' | 'pan'>('spin');
  const lastPointerRef = useRef<{ x: number; y: number; time: number }>({
    x: 0,
    y: 0,
    time: 0,
  });
  const lastTapRef = useRef<number>(0);
  const reducedMotionRef = useRef<boolean>(false);

  useEffect(() => {
    reducedMotionRef.current =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  // Preload all unique studio frames in background for zero-stutter 60fps spin on phone & desktop
  useEffect(() => {
    const uniqueSrcs = Array.from(new Set(EXTERIOR_360_FRAMES.map((f) => f.src)));
    let cancelled = false;
    for (const src of uniqueSrcs) {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.onload = () => {
        if (cancelled) return;
        setLoadedSrcs((prev) => {
          if (prev.has(src)) return prev;
          const next = new Set(prev);
          next.add(src);
          return next;
        });
      };
      img.onerror = () => {
        if (cancelled) return;
        setFailedSrcs((prev) => {
          const next = new Set(prev);
          next.add(src);
          return next;
        });
      };
      img.src = src;
    }
    return () => {
      cancelled = true;
    };
  }, []);

  // Sync camera preset triggers from Finish dock or drawers to corresponding 360° angle
  useEffect(() => {
    if (cameraTriggerNonce === 0) return;
    const mapped = presetToAngleDeg(activeCameraPreset);
    if (mapped !== null) {
      setAutoSpin(false);
      velocityRef.current = 0;
      if (reducedMotionRef.current) {
        angleRef.current = mapped;
        setAngleDeg(mapped);
        targetAngleRef.current = null;
      } else {
        targetAngleRef.current = mapped;
      }
    }
  }, [activeCameraPreset, cameraTriggerNonce]);

  const animateToAngle = useCallback((nextAngle: number) => {
    setAutoSpin(false);
    velocityRef.current = 0;
    const wrapped = wrapAngle(nextAngle);
    if (reducedMotionRef.current) {
      angleRef.current = wrapped;
      setAngleDeg(wrapped);
      targetAngleRef.current = null;
    } else {
      targetAngleRef.current = wrapped;
    }
  }, []);

  const stepByFrames = useCallback(
    (deltaFrames: number) => {
      const nearestIndex = Math.round(angleRef.current / STEP_DEG) % FRAME_COUNT;
      animateToAngle((nearestIndex + deltaFrames) * STEP_DEG);
    },
    [animateToAngle],
  );

  // Smooth inertial glide, target angle tween, and auto-spin loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      let changed = false;
      if (!draggingRef.current) {
        if (autoSpin && !reducedMotionRef.current) {
          angleRef.current = wrapAngle(angleRef.current + dt * 24);
          changed = true;
        } else if (targetAngleRef.current !== null) {
          const diff = shortestAngleDelta(angleRef.current, targetAngleRef.current);
          if (Math.abs(diff) < 0.35) {
            angleRef.current = wrapAngle(targetAngleRef.current);
            targetAngleRef.current = null;
          } else {
            angleRef.current = wrapAngle(angleRef.current + diff * Math.min(1, dt * 11));
          }
          changed = true;
        } else if (Math.abs(velocityRef.current) > 1.2) {
          angleRef.current = wrapAngle(angleRef.current + velocityRef.current * dt);
          velocityRef.current *= Math.exp(-dt * 5.8);
          changed = true;
        } else {
          // Gently settle onto nearest sharp 45° studio frame once momentum ends
          const snapped = (Math.round(angleRef.current / STEP_DEG) % FRAME_COUNT) * STEP_DEG;
          const diff = shortestAngleDelta(angleRef.current, snapped);
          if (Math.abs(diff) > 0.15) {
            angleRef.current = wrapAngle(angleRef.current + diff * Math.min(1, dt * 10));
            changed = true;
          }
        }
      }

      if (changed) {
        setAngleDeg(angleRef.current);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [autoSpin]);

  // Keyboard navigation on desktop (Left/Right spin, +/- zoom, 0 reset)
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
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepByFrames(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepByFrames(1);
      } else if (e.key === '=' || e.key === '+') {
        setZoom((z) => Math.min(MAX_ZOOM, +(z + 0.35).toFixed(2)));
      } else if (e.key === '-') {
        setZoom((z) => {
          const next = Math.max(MIN_ZOOM, +(z - 0.35).toFixed(2));
          if (next <= 1.02) setPan({ x: 0, y: 0 });
          return next;
        });
      } else if (e.key === '0') {
        setZoom(1);
        setPan({ x: 0, y: 0 });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stepByFrames]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const now = performance.now();
    // Double-tap / double-click toggles crisp inspection zoom
    if (now - lastTapRef.current < 280) {
      lastTapRef.current = 0;
      setZoom((prev) => {
        const next = prev > 1.15 ? 1 : 1.75;
        if (next === 1) setPan({ x: 0, y: 0 });
        return next;
      });
      return;
    }
    lastTapRef.current = now;

    draggingRef.current = true;
    dragModeRef.current = zoom > 1.08 ? 'pan' : 'spin';
    setIsDragging(true);
    setAutoSpin(false);
    targetAngleRef.current = null;
    velocityRef.current = 0;
    lastPointerRef.current = { x: e.clientX, y: e.clientY, time: now };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const now = performance.now();
    const dx = e.clientX - lastPointerRef.current.x;
    const dy = e.clientY - lastPointerRef.current.y;
    const dt = Math.max(0.008, (now - lastPointerRef.current.time) / 1000);
    lastPointerRef.current = { x: e.clientX, y: e.clientY, time: now };

    if (dragModeRef.current === 'pan') {
      const maxOffset = (zoom - 1) * 260;
      setPan((prev) => ({
        x: Math.max(-maxOffset, Math.min(maxOffset, prev.x + dx)),
        y: Math.max(-maxOffset * 0.6, Math.min(maxOffset * 0.6, prev.y + dy)),
      }));
    } else {
      // Responsive spin sensitivity tuned for both 390px phone screens and 1440px monitors
      const degPerPx = window.innerWidth < 640 ? 0.55 : 0.36;
      const deltaDeg = -dx * degPerPx;
      angleRef.current = wrapAngle(angleRef.current + deltaDeg);
      velocityRef.current = Math.max(-240, Math.min(240, deltaDeg / dt));
      setAngleDeg(angleRef.current);
    }
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaY) < 4) return;
    const delta = e.deltaY < 0 ? 0.16 : -0.16;
    setZoom((prev) => {
      const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, +(prev + delta).toFixed(2)));
      if (next <= 1.02) setPan({ x: 0, y: 0 });
      return next;
    });
  };

  // Compute primary & secondary frame indices and smooth crossfade alpha
  const normalizedPos = wrapAngle(angleDeg) / STEP_DEG;
  const idxA = Math.floor(normalizedPos) % FRAME_COUNT;
  const idxB = (idxA + 1) % FRAME_COUNT;
  const rawFrac = normalizedPos - Math.floor(normalizedPos);
  // Subtle S-curve crossfade so transitions feel silkier while snapping sharply near each angle
  const blendB = rawFrac * rawFrac * (3 - 2 * rawFrac);
  const nearestIdx = Math.round(normalizedPos) % FRAME_COUNT;
  const activeFrame = EXTERIOR_360_FRAMES[nearestIdx];

  const paint = getExteriorFinish(vehicleState.paintId);
  const { filter: studioFilter, tintOverlay } = useMemo(
    () =>
      computeStudioImageFilter(
        vehicleState.paintId,
        vehicleState.environmentId,
        vehicleState.headlightsOn,
      ),
    [vehicleState.paintId, vehicleState.environmentId, vehicleState.headlightsOn],
  );

  const handleHotspotClick = (spot: Exterior360Hotspot) => {
    if (spot.action === 'open-engine-3d') {
      onOpenEngine3D();
    } else if (spot.partId) {
      onInspectPart(spot.partId);
    }
  };

  const showPins =
    vehicleState.showCalloutPins &&
    !isDragging &&
    !autoSpin &&
    zoom <= 1.08 &&
    (blendB < 0.18 || blendB > 0.82);
  const anyFrameFailed = failedSrcs.has(EXTERIOR_360_FRAMES[idxA].src);
  const readyCount = loadedSrcs.size;
  const uniqueTotal = 5;
  const isWarming = readyCount === 0 && !anyFrameFailed;

  const bottomOffsetClass = dockCollapsed
    ? 'bottom-[70px] sm:bottom-[78px]'
    : 'bottom-[53vh] sm:bottom-[186px]';

  const stageLiftClass = dockCollapsed
    ? 'pb-[96px] sm:pb-[108px]'
    : 'pb-[56vh] sm:pb-[224px]';

  return (
    <div
      data-testid="exterior-360-viewport"
      data-angle={Math.round(wrapAngle(angleDeg))}
      data-frame={activeFrame.id}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
      role="region"
      aria-label="Interactive 360-degree photorealistic 2020 Hyundai Accent GCC studio viewer. Drag horizontally to rotate, double-tap or scroll to zoom."
      className={`relative flex h-full w-full select-none items-center justify-center overflow-hidden bg-[#07080a] touch-none transition-[padding] duration-200 ${stageLiftClass} ${
        isDragging ? 'cursor-grabbing' : zoom > 1.08 ? 'cursor-move' : 'cursor-grab'
      }`}
    >
      {/* Subtle Radial Obsidian Studio Atmosphere */}
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_42%,rgba(255,255,255,0.06)_0%,rgba(7,8,10,0.92)_72%,#07080a_100%)]"
        aria-hidden="true"
      />

      {/* Centered 16:9 Studio Frame Stage (scales cleanly from 375px phone to 1440px+ monitor) */}
      <div
        className="relative flex aspect-video max-h-full w-full max-w-[1260px] items-center justify-center transition-transform duration-150 ease-out will-change-transform"
        style={{
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
        }}
      >
        {anyFrameFailed ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 rounded-2xl border border-white/10 bg-[#0d1016] px-6 text-center">
            <span className="font-[family-name:var(--font-display)] text-lg font-semibold text-white">
              2020 Hyundai Accent GCC
            </span>
            <p className="max-w-sm text-xs text-neutral-400">
              Studio exterior angle could not load. You can inspect the interactive 3D 1.6L engine
              bay directly.
            </p>
            <button
              type="button"
              onClick={onOpenEngine3D}
              className="mt-1 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#002C5F] px-4 text-xs font-medium text-white hover:bg-[#003b7e]"
            >
              <Box className="h-4 w-4" aria-hidden="true" />
              <span>Open 3D Engine Bay</span>
            </button>
          </div>
        ) : (
          <>
            {/* Frame A (Base Layer) */}
            <img
              src={EXTERIOR_360_FRAMES[idxA].src}
              alt={`2020 Hyundai Accent GCC — ${EXTERIOR_360_FRAMES[idxA].label} in ${paint.name}`}
              referrerPolicy="no-referrer"
              draggable={false}
              className="pointer-events-none absolute inset-0 h-full w-full object-contain"
              style={{
                filter: studioFilter,
                transform: EXTERIOR_360_FRAMES[idxA].mirrorX ? 'scaleX(-1)' : undefined,
              }}
            />

            {/* Frame B (Crossfade Layer during drag/orbit) */}
            {blendB > 0.005 && (
              <img
                src={EXTERIOR_360_FRAMES[idxB].src}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                draggable={false}
                className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                style={{
                  opacity: blendB,
                  filter: studioFilter,
                  transform: EXTERIOR_360_FRAMES[idxB].mirrorX ? 'scaleX(-1)' : undefined,
                }}
              />
            )}

            {/* Subtle Paint Color-Grade Lighting Veil */}
            {tintOverlay && (
              <div
                className="pointer-events-none absolute inset-0 mix-blend-color"
                style={{ backgroundImage: tintOverlay }}
                aria-hidden="true"
              />
            )}

            {/* Soft Edge Vignette Scrims so Studio Frame Melts Seamlessly into Obsidian Canvas */}
            <div
              className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-[#07080a] via-[#07080a]/45 to-transparent sm:h-20"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#07080a] via-[#07080a]/55 to-transparent sm:h-24"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute inset-y-0 left-0 hidden w-16 bg-gradient-to-r from-[#07080a] to-transparent sm:block"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute inset-y-0 right-0 hidden w-16 bg-gradient-to-l from-[#07080a] to-transparent sm:block"
              aria-hidden="true"
            />

            {/* Per-Angle Interactive Studio Hotspots */}
            {showPins &&
              activeFrame.hotspots.map((spot) => (
                <button
                  key={spot.id}
                  type="button"
                  data-testid={`hotspot-${spot.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleHotspotClick(spot);
                  }}
                  style={{ left: `${spot.xPct}%`, top: `${spot.yPct}%` }}
                  className="group absolute z-10 -translate-x-1/2 -translate-y-1/2 focus-visible:outline-2 focus-visible:outline-white"
                >
                  <span className="flex min-h-[40px] items-center gap-2 rounded-lg border border-white/18 bg-[#0b0d11]/88 px-2.5 py-1.5 text-left shadow-[0_8px_24px_rgba(0,0,0,0.6)] backdrop-blur-md transition-transform duration-150 group-hover:scale-105 group-hover:border-white/40">
                    <span
                      className={`flex h-2 w-2 shrink-0 rounded-full ${
                        spot.action === 'open-engine-3d' ? 'bg-sky-400' : 'bg-white/90'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="flex flex-col leading-tight">
                      <span className="whitespace-nowrap text-[11px] font-medium text-white">
                        {spot.label}
                      </span>
                      <span className="whitespace-nowrap text-[10px] text-neutral-400">
                        {spot.sublabel}
                      </span>
                    </span>
                  </span>
                </button>
              ))}
          </>
        )}
      </div>

      {/* Subtle Initial Loading Indicator */}
      {isWarming && (
        <div
          role="status"
          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[#07080a]/70"
        >
          <span className="text-xs font-medium text-neutral-300">
            Loading 360° studio frames…
          </span>
        </div>
      )}

      {/* Quiet Top-Left Context Metadata (Unboxed typography · zero pill clutter) */}
      <div className="pointer-events-none fixed top-16 left-4 z-10 hidden items-center gap-2 text-xs text-neutral-400 sm:flex">
        <span className="font-medium text-neutral-200">{activeFrame.label}</span>
        <span aria-hidden="true">·</span>
        <span>{paint.name}</span>
        <span aria-hidden="true">·</span>
        <span className="font-[family-name:var(--font-mono)] tabular-nums text-neutral-300">
          {Math.round(wrapAngle(angleDeg))}°
        </span>
        {readyCount < uniqueTotal && (
          <>
            <span aria-hidden="true">·</span>
            <span className="font-[family-name:var(--font-mono)] tabular-nums text-neutral-500">
              {readyCount}/{uniqueTotal}
            </span>
          </>
        )}
      </div>

      {/* Compact Studio Angle Scrubber & Quick Actions Bar (respects mobile thumb zone & 15% sticky cap) */}
      <div
        className={`pointer-events-none fixed inset-x-0 z-10 flex justify-center px-2.5 transition-[bottom,padding] duration-200 ${bottomOffsetClass} ${
          rightDrawerOpen ? 'lg:pr-[416px]' : ''
        }`}
      >
        <div className="pointer-events-auto flex max-w-full items-center gap-0.5 rounded-xl border border-white/12 bg-[#0b0d11]/90 p-1 shadow-[0_12px_32px_rgba(0,0,0,0.6)] backdrop-blur-md sm:gap-1">
          <button
            type="button"
            aria-label="Rotate left 45 degrees"
            onClick={() => stepByFrames(-1)}
            className="hidden min-h-[38px] min-w-[38px] shrink-0 items-center justify-center rounded-lg text-neutral-300 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-2 focus-visible:outline-white/70 sm:inline-flex"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="flex items-center gap-0.5">
            {QUICK_ANGLE_STOPS.map((stop) => {
              const isSelected = nearestIdx === stop.frameIndex;
              return (
                <button
                  key={stop.frameIndex}
                  type="button"
                  data-testid={`angle-stop-${stop.frameIndex}`}
                  onClick={() => animateToAngle(stop.frameIndex * STEP_DEG)}
                  aria-pressed={isSelected}
                  className={`min-h-[38px] shrink-0 whitespace-nowrap rounded-lg px-2 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-white/70 sm:px-2.5 sm:text-xs ${
                    isSelected
                      ? 'bg-white/15 text-white'
                      : 'text-neutral-400 hover:bg-white/[0.06] hover:text-neutral-100'
                  }`}
                >
                  {stop.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            aria-label="Rotate right 45 degrees"
            onClick={() => stepByFrames(1)}
            className="hidden min-h-[38px] min-w-[38px] shrink-0 items-center justify-center rounded-lg text-neutral-300 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-2 focus-visible:outline-white/70 sm:inline-flex"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <span className="mx-0.5 h-5 w-px shrink-0 bg-white/10" aria-hidden="true" />

          <button
            type="button"
            data-testid="toggle-autospin-btn"
            aria-label={autoSpin ? 'Pause 360 rotation' : 'Auto-spin 360 exterior'}
            aria-pressed={autoSpin}
            onClick={() => setAutoSpin((s) => !s)}
            className={`inline-flex min-h-[38px] min-w-[36px] shrink-0 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-white/70 sm:min-w-[38px] ${
              autoSpin
                ? 'bg-white/15 text-white'
                : 'text-neutral-300 hover:bg-white/[0.08] hover:text-white'
            }`}
          >
            {autoSpin ? (
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            data-testid="toggle-zoom-btn"
            aria-label={zoom > 1.15 ? 'Reset zoom' : 'Zoom in'}
            onClick={() => {
              if (zoom > 1.15) {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              } else {
                setZoom(1.75);
              }
            }}
            className="inline-flex min-h-[38px] min-w-[36px] shrink-0 items-center justify-center rounded-lg text-neutral-300 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-2 focus-visible:outline-white/70 sm:min-w-[38px]"
          >
            {zoom > 1.15 ? (
              <ZoomOut className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ZoomIn className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {zoom > 1.05 && (
            <button
              type="button"
              aria-label="Reset pan and zoom"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              className="hidden min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg text-neutral-400 transition-colors hover:bg-white/[0.08] hover:text-white sm:inline-flex"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

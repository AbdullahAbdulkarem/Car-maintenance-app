import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Plus,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  computeServiceIntervalStatus,
  MAINTENANCE_GUIDES,
  MaintenanceGuide,
  MaintenanceGuideStep,
  ServiceLogEntry,
} from '../domain/maintenanceGuides';

interface MaintenanceDrawerProps {
  open: boolean;
  initialGuideId: string | null;
  onClose: () => void;
  onApplyGuideStep: (step: MaintenanceGuideStep) => void;
}

const LOG_STORAGE_KEY = 'accent-service-log-v1';
const ODOMETER_STORAGE_KEY = 'accent-odometer-v1';

function loadStoredLogs(): ServiceLogEntry[] {
  try {
    const raw = localStorage.getItem(LOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadStoredOdometer(): number {
  try {
    const raw = localStorage.getItem(ODOMETER_STORAGE_KEY);
    const num = Number(raw);
    return Number.isFinite(num) && num >= 0 ? Math.round(num) : 48500;
  } catch {
    return 48500;
  }
}

export function MaintenanceDrawer({
  open,
  initialGuideId,
  onClose,
  onApplyGuideStep,
}: MaintenanceDrawerProps) {
  const [tab, setTab] = useState<'guides' | 'log'>('guides');
  const [activeGuideId, setActiveGuideId] = useState<string | null>(initialGuideId);
  const [stepIdx, setStepIdx] = useState(0);

  const [odometer, setOdometer] = useState<number>(loadStoredOdometer);
  const [logs, setLogs] = useState<ServiceLogEntry[]>(loadStoredLogs);
  const [newGuideId, setNewGuideId] = useState<string>(MAINTENANCE_GUIDES[0].id);
  const [newMileage, setNewMileage] = useState<string>(String(loadStoredOdometer()));
  const [newCost, setNewCost] = useState<string>('');
  const [newNotes, setNewNotes] = useState<string>('');
  const [justLoggedBanner, setJustLoggedBanner] = useState<string | null>(null);

  useEffect(() => {
    if (initialGuideId) {
      setTab('guides');
      setActiveGuideId(initialGuideId);
      setStepIdx(0);
    }
  }, [initialGuideId]);

  useEffect(() => {
    try {
      localStorage.setItem(ODOMETER_STORAGE_KEY, String(odometer));
    } catch {
      // Ignore storage quota errors in restricted webviews
    }
  }, [odometer]);

  useEffect(() => {
    try {
      localStorage.setItem(LOG_STORAGE_KEY, JSON.stringify(logs));
    } catch {
      // Ignore storage quota errors in restricted webviews
    }
  }, [logs]);

  const activeGuide: MaintenanceGuide | null = activeGuideId
    ? MAINTENANCE_GUIDES.find((g) => g.id === activeGuideId) ?? null
    : null;
  const activeStep: MaintenanceGuideStep | null = activeGuide
    ? activeGuide.steps[Math.min(stepIdx, activeGuide.steps.length - 1)] ?? null
    : null;

  // Trigger 3D scene actuation & camera framing whenever active guide step changes while drawer is open
  useEffect(() => {
    if (open && tab === 'guides' && activeStep) {
      onApplyGuideStep(activeStep);
    }
  }, [open, tab, activeStep, onApplyGuideStep]);

  if (!open) return null;

  const handleSelectGuide = (guide: MaintenanceGuide) => {
    setActiveGuideId(guide.id);
    setStepIdx(0);
    setJustLoggedBanner(null);
  };

  const handleLogService = (guideId: string, mileageVal: number, costVal?: string, notesVal?: string) => {
    const guide = MAINTENANCE_GUIDES.find((g) => g.id === guideId);
    if (!guide) return;
    const entry: ServiceLogEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      guideId: guide.id,
      serviceName: guide.title,
      dateIso: new Date().toISOString().slice(0, 10),
      mileage: Math.max(0, Math.round(mileageVal)),
      notes: (notesVal ?? '').trim(),
      costUsd: costVal && Number(costVal) > 0 ? Number(costVal) : undefined,
    };
    setLogs((prev) => [entry, ...prev]);
    if (entry.mileage > odometer) {
      setOdometer(entry.mileage);
    }
    setJustLoggedBanner(`Logged ${guide.title} at ${entry.mileage.toLocaleString()} mi`);
  };

  const handleDeleteLog = (id: string) => {
    setLogs((prev) => prev.filter((item) => item.id !== id));
  };

  const statusToneClass = (status: 'ok' | 'due-soon' | 'overdue' | 'unlogged') => {
    if (status === 'overdue') return 'text-red-300';
    if (status === 'due-soon') return 'text-amber-300';
    if (status === 'ok') return 'text-emerald-300';
    return 'text-neutral-400';
  };

  return (
    <aside
      aria-label="2020 Hyundai Accent SE Guided 3D Maintenance and Service Log"
      data-testid="maintenance-drawer"
      className="studio-scroll fixed inset-y-0 right-0 top-14 z-30 flex w-full max-w-[400px] flex-col border-l border-white/12 bg-[#0b0d11]/98 text-neutral-100 shadow-2xl"
    >
      {/* Header */}
      <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-3">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-sm font-semibold text-white">
            Guided 3D Service &amp; Log
          </h2>
          <p className="text-[11px] text-neutral-400">
            2020 Hyundai Accent SE · 1.6L Smartstream
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close service drawer"
          className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg text-neutral-400 transition-colors hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Mode Switch Tabs */}
      <div className="flex shrink-0 border-b border-white/10 px-4" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'guides'}
          onClick={() => setTab('guides')}
          className={`relative flex min-h-[42px] flex-1 items-center justify-center gap-1.5 text-xs font-medium transition-colors ${
            tab === 'guides' ? 'text-white' : 'text-neutral-400 hover:text-neutral-200'
          }`}
        >
          <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
          <span>3D Walkthroughs</span>
          {tab === 'guides' && (
            <span className="absolute inset-x-4 bottom-0 h-[2px] bg-white" aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'log'}
          onClick={() => setTab('log')}
          className={`relative flex min-h-[42px] flex-1 items-center justify-center gap-1.5 text-xs font-medium transition-colors ${
            tab === 'log' ? 'text-white' : 'text-neutral-400 hover:text-neutral-200'
          }`}
        >
          <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Service Log ({logs.length})</span>
          {tab === 'log' && (
            <span className="absolute inset-x-4 bottom-0 h-[2px] bg-white" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {justLoggedBanner && (
          <div
            role="status"
            className="mb-3 flex items-center justify-between rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200"
          >
            <span className="flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {justLoggedBanner}
            </span>
            <button
              type="button"
              onClick={() => setJustLoggedBanner(null)}
              className="text-[11px] text-emerald-300 underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {tab === 'guides' && !activeGuide && (
          <div className="space-y-2.5">
            <p className="text-xs leading-relaxed text-neutral-400">
              Select a maintenance procedure to automatically open panels, highlight the exact 3D
              component, and frame the camera step-by-step.
            </p>
            <div className="divide-y divide-white/10 border-y border-white/10">
              {MAINTENANCE_GUIDES.map((guide) => {
                const status = computeServiceIntervalStatus(guide, odometer, logs);
                return (
                  <button
                    key={guide.id}
                    type="button"
                    data-testid={`guide-item-${guide.id}`}
                    onClick={() => handleSelectGuide(guide)}
                    className="flex w-full items-start justify-between gap-3 py-3 text-left transition-colors hover:bg-white/[0.04]"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white">{guide.title}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-400 tabular-nums">
                        <span>{guide.difficulty}</span>
                        <span aria-hidden="true">·</span>
                        <span>{guide.estimatedMinutes} min</span>
                        <span aria-hidden="true">·</span>
                        <span>Every {guide.intervalMiles.toLocaleString()} mi</span>
                      </div>
                      <div className={`mt-1 text-[11px] font-medium tabular-nums ${statusToneClass(status.status)}`}>
                        {status.statusText}
                      </div>
                    </div>
                    <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'guides' && activeGuide && activeStep && (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setActiveGuideId(null)}
              className="inline-flex min-h-[34px] items-center gap-1 text-xs font-medium text-neutral-400 transition-colors hover:text-white"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>All Procedures</span>
            </button>

            <div>
              <div className="text-[11px] font-medium text-neutral-400 tabular-nums">
                Step {stepIdx + 1} of {activeGuide.steps.length} · {activeGuide.difficulty} ·{' '}
                {activeGuide.estimatedMinutes} min
              </div>
              <h3 className="mt-0.5 font-[family-name:var(--font-display)] text-base font-semibold text-white">
                {activeGuide.title}
              </h3>
            </div>

            {/* Step Progress Rail */}
            <div className="flex gap-1.5" role="list" aria-label="Procedure steps">
              {activeGuide.steps.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStepIdx(idx)}
                  aria-label={`Go to step ${idx + 1}: ${s.title}`}
                  className={`h-2 flex-1 rounded-sm transition-colors ${
                    idx === stepIdx
                      ? 'bg-white'
                      : idx < stepIdx
                        ? 'bg-[#2a72c8]'
                        : 'bg-white/15 hover:bg-white/30'
                  }`}
                />
              ))}
            </div>

            {/* Active Step Card */}
            <div className="border-y border-white/12 py-3.5">
              <div className="text-sm font-semibold text-white">
                {stepIdx + 1}. {activeStep.title}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-neutral-200">
                {activeStep.instruction}
              </p>

              <div className="mt-3 divide-y divide-white/8 border-t border-white/8 text-xs">
                {activeStep.torqueSpec && (
                  <div className="flex items-baseline justify-between gap-3 py-2">
                    <span className="text-neutral-400">Torque Spec</span>
                    <span className="text-right font-[family-name:var(--font-mono)] font-medium text-emerald-300 tabular-nums">
                      {activeStep.torqueSpec}
                    </span>
                  </div>
                )}
                {activeStep.oemPart && (
                  <div className="flex items-baseline justify-between gap-3 py-2">
                    <span className="text-neutral-400">OEM Part</span>
                    <span className="text-right font-[family-name:var(--font-mono)] text-neutral-100">
                      {activeStep.oemPart}
                    </span>
                  </div>
                )}
                <div className="flex items-baseline justify-between gap-3 py-2">
                  <span className="text-neutral-400">Tools</span>
                  <span className="text-right text-neutral-200">
                    {activeStep.tools.join(', ')}
                  </span>
                </div>
              </div>

              {activeStep.safetyNote && (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-400/25 bg-amber-500/10 p-2.5 text-[11px] leading-relaxed text-amber-100">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                  <span>{activeStep.safetyNote}</span>
                </div>
              )}
            </div>

            {/* Prev / Next Navigation */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={stepIdx === 0}
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1 rounded-xl border border-white/12 bg-white/[0.04] px-3 text-xs font-medium text-neutral-200 transition-colors hover:border-white/25 hover:text-white disabled:opacity-35"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Previous</span>
              </button>

              {stepIdx < activeGuide.steps.length - 1 ? (
                <button
                  type="button"
                  data-testid="guide-next-step-btn"
                  onClick={() => setStepIdx((i) => Math.min(activeGuide.steps.length - 1, i + 1))}
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1 rounded-xl bg-[#002C5F] px-3 text-xs font-medium text-white transition-colors hover:bg-[#003b7e]"
                >
                  <span>Next Step</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="guide-complete-log-btn"
                  onClick={() => {
                    handleLogService(activeGuide.id, odometer);
                    setTab('log');
                  }}
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 text-xs font-medium text-white transition-colors hover:bg-emerald-600"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Log Completed</span>
                </button>
              )}
            </div>
          </div>
        )}

        {tab === 'log' && (
          <div className="space-y-5">
            {/* Current Odometer Input */}
            <div className="border-b border-white/10 pb-3.5">
              <label
                htmlFor="accent-odometer-input"
                className="block text-[11px] font-medium text-neutral-400"
              >
                Current Odometer (miles)
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <input
                  id="accent-odometer-input"
                  data-testid="odometer-input"
                  type="number"
                  min={0}
                  max={500000}
                  step={100}
                  value={odometer}
                  onChange={(e) => {
                    const v = Math.max(0, Number(e.target.value) || 0);
                    setOdometer(v);
                    setNewMileage(String(v));
                  }}
                  className="min-h-[40px] w-full rounded-lg border border-white/15 bg-white/[0.04] px-3 font-[family-name:var(--font-mono)] text-sm text-white tabular-nums focus:border-white/40 focus:outline-none"
                />
                <span className="shrink-0 font-[family-name:var(--font-mono)] text-xs text-neutral-400">
                  mi
                </span>
              </div>
            </div>

            {/* Factory Service Schedule Status */}
            <div>
              <div className="text-xs font-semibold text-white">Factory Interval Tracker</div>
              <div className="mt-2 divide-y divide-white/8 border-y border-white/10">
                {MAINTENANCE_GUIDES.map((guide) => {
                  const evalResult = computeServiceIntervalStatus(guide, odometer, logs);
                  return (
                    <div
                      key={guide.id}
                      className="flex items-center justify-between gap-2 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-neutral-100">{guide.title}</div>
                        <div className="text-[11px] text-neutral-400 tabular-nums">
                          {evalResult.lastMileage !== null
                            ? `Last: ${evalResult.lastMileage.toLocaleString()} mi · Next: ${evalResult.nextDueMileage?.toLocaleString()} mi`
                            : `Every ${guide.intervalMiles.toLocaleString()} mi`}
                        </div>
                      </div>
                      <span
                        className={`shrink-0 font-[family-name:var(--font-mono)] text-[11px] font-semibold ${statusToneClass(evalResult.status)}`}
                      >
                        {evalResult.statusText}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Add Service Record Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleLogService(newGuideId, Number(newMileage) || odometer, newCost, newNotes);
                setNewCost('');
                setNewNotes('');
              }}
              className="space-y-2.5 border-b border-white/10 pb-4"
            >
              <div className="text-xs font-semibold text-white">Record Maintenance</div>
              <select
                value={newGuideId}
                onChange={(e) => setNewGuideId(e.target.value)}
                aria-label="Select maintenance service"
                className="min-h-[40px] w-full rounded-lg border border-white/15 bg-[#12151c] px-3 text-xs text-white focus:border-white/40 focus:outline-none"
              >
                {MAINTENANCE_GUIDES.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={0}
                  placeholder="Mileage"
                  value={newMileage}
                  onChange={(e) => setNewMileage(e.target.value)}
                  aria-label="Service mileage"
                  className="min-h-[40px] rounded-lg border border-white/15 bg-white/[0.04] px-3 font-[family-name:var(--font-mono)] text-xs text-white tabular-nums focus:border-white/40 focus:outline-none"
                />
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="Cost USD (opt)"
                  value={newCost}
                  onChange={(e) => setNewCost(e.target.value)}
                  aria-label="Service cost USD"
                  className="min-h-[40px] rounded-lg border border-white/15 bg-white/[0.04] px-3 font-[family-name:var(--font-mono)] text-xs text-white tabular-nums focus:border-white/40 focus:outline-none"
                />
              </div>

              <input
                type="text"
                placeholder="Notes (e.g. Mobil 1 0W-20 + OEM filter)"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                aria-label="Service notes"
                className="min-h-[40px] w-full rounded-lg border border-white/15 bg-white/[0.04] px-3 text-xs text-white focus:border-white/40 focus:outline-none"
              />

              <button
                type="submit"
                data-testid="add-service-log-btn"
                className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-[#002C5F] px-3 text-xs font-medium text-white transition-colors hover:bg-[#003b7e]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save Service Record</span>
              </button>
            </form>

            {/* Logged History */}
            <div>
              <div className="text-xs font-semibold text-white">Saved History</div>
              {logs.length === 0 ? (
                <p className="mt-2 text-xs text-neutral-400">
                  No service entries logged yet. Saved locally for offline access.
                </p>
              ) : (
                <div className="mt-2 divide-y divide-white/8 border-y border-white/10">
                  {logs.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-start justify-between gap-2 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-white">{entry.serviceName}</div>
                        <div className="mt-0.5 font-[family-name:var(--font-mono)] text-[11px] text-neutral-400 tabular-nums">
                          {entry.dateIso} · {entry.mileage.toLocaleString()} mi
                          {entry.costUsd ? ` · $${entry.costUsd.toFixed(2)}` : ''}
                        </div>
                        {entry.notes && (
                          <p className="mt-0.5 text-[11px] text-neutral-300">{entry.notes}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteLog(entry.id)}
                        aria-label={`Delete ${entry.serviceName} entry`}
                        className="flex min-h-[32px] min-w-[32px] shrink-0 items-center justify-center rounded-md text-neutral-500 transition-colors hover:bg-white/10 hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

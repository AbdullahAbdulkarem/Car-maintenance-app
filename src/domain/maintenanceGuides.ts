import type { CameraPresetId, VehicleInteractiveState } from './accentSpecs.ts';
import type { InteractivePartId } from './interactiveComponents.ts';

export interface MaintenanceGuideStep {
  id: string;
  title: string;
  instruction: string;
  partId: InteractivePartId;
  cameraPreset: CameraPresetId;
  statePatch: Partial<VehicleInteractiveState>;
  tools: string[];
  torqueSpec?: string;
  oemPart?: string;
  safetyNote?: string;
}

export interface MaintenanceGuide {
  id: string;
  title: string;
  subtitle: string;
  difficulty: 'Easy DIY' | 'Moderate DIY' | 'Inspection';
  estimatedMinutes: number;
  intervalMiles: number;
  intervalMonths: number;
  partsSummary: string;
  relatedPartIds: InteractivePartId[];
  steps: MaintenanceGuideStep[];
}

export interface ServiceLogEntry {
  id: string;
  guideId: string;
  serviceName: string;
  dateIso: string;
  mileage: number;
  costUsd?: number;
  notes: string;
}

export type ServiceStatusCode = 'ok' | 'due-soon' | 'overdue' | 'unlogged';

export interface ServiceIntervalEvaluation {
  status: ServiceStatusCode;
  statusText: string;
  lastMileage: number | null;
  lastDateIso: string | null;
  nextDueMileage: number | null;
  milesRemaining: number | null;
}

export const MAINTENANCE_GUIDES: readonly MaintenanceGuide[] = [
  {
    id: 'oil-filter-change',
    title: 'Engine Oil & Filter Change',
    subtitle: '3.8 qt SAE 0W-20 Full Synthetic · OEM 26300-35505',
    difficulty: 'Easy DIY',
    estimatedMinutes: 35,
    intervalMiles: 7500,
    intervalMonths: 6,
    partsSummary: '3.8 qt SAE 0W-20 (API SN Plus / SP) · Oil Filter 26300-35505 · 14mm Crush Washer 21513-23001',
    relatedPartIds: ['oil-dipstick', 'oil-filler-cap', 'oil-sump-pan'],
    steps: [
      {
        id: 'oil-step-1',
        title: 'Pop Hood & Vent Oil Filler Cap',
        instruction:
          'Park on level ground with parking brake engaged. Open the hood and loosen the SAE 0W-20 oil filler cap a quarter-turn so the crankcase drains smoothly without vacuum glugging.',
        partId: 'oil-filler-cap',
        cameraPreset: 'engine-bay',
        statePatch: {
          hoodOpen: true,
          engineRunning: false,
          engineRpmTarget: 0,
          engineExplode: 0,
          engineCoverRemoved: false,
          oilDipstickPulled: false,
        },
        tools: ['Nitrile gloves', 'Shop towels'],
        oemPart: 'Cap 26510-26620 · 0W-20 Spec',
        safetyNote: 'Allow engine to cool 15–20 minutes so oil is warm, not scalding.',
      },
      {
        id: 'oil-step-2',
        title: 'Drain Oil Sump & Replace Filter',
        instruction:
          'Raise front on jack stands, remove the 17mm lower oil pan drain bolt into a drain pan, then spin off the cartridge filter. Install a fresh crush washer and lightly oil the new filter gasket before hand-tightening.',
        partId: 'oil-sump-pan',
        cameraPreset: 'engine-teardown',
        statePatch: {
          hoodOpen: true,
          engineCoverRemoved: true,
          engineExplode: 0.72,
          oilDipstickPulled: false,
        },
        tools: ['17mm socket + ratchet', '65mm oil filter wrench', 'Torque wrench', 'Drain pan'],
        torqueSpec: 'Drain plug: 35–44 Nm (25–32 lb-ft) · Filter: Hand-tight + 3/4 turn',
        oemPart: 'Filter 26300-35505 · Washer 21513-23001',
        safetyNote: 'Never work beneath a vehicle supported only by a floor jack—always lock jack stands.',
      },
      {
        id: 'oil-step-3',
        title: 'Refill 3.8 qt 0W-20 & Verify Dipstick',
        instruction:
          'Lower the Accent onto level ground. Pour 3.8 quarts of SAE 0W-20 full-synthetic oil into the filler neck, idle the engine 30 seconds to fill the filter, shut off, wait 2 minutes, and verify oil sits cleanly at the F mark on the yellow dipstick.',
        partId: 'oil-dipstick',
        cameraPreset: 'engine-bay',
        statePatch: {
          hoodOpen: true,
          engineExplode: 0,
          engineCoverRemoved: false,
          oilDipstickPulled: true,
        },
        tools: ['Clean funnel', '3.8 qt SAE 0W-20 synthetic'],
        torqueSpec: 'Capacity: 3.8 qt (3.6 L) with filter',
        oemPart: 'Dipstick 26611-2B600',
      },
    ],
  },
  {
    id: 'engine-air-filter',
    title: 'Engine Air Filter Replacement',
    subtitle: 'Tool-Free 5-Minute Induction Service · OEM 28113-H9100',
    difficulty: 'Easy DIY',
    estimatedMinutes: 8,
    intervalMiles: 20000,
    intervalMonths: 18,
    partsSummary: 'Dry Pleated Cellulose Engine Air Filter 28113-H9100',
    relatedPartIds: ['air-filter-box'],
    steps: [
      {
        id: 'air-step-1',
        title: 'Unlatch Airbox Retaining Clips',
        instruction:
          'Open the hood and locate the black composite air filter housing on the driver side behind the headlamp. Flip open the two front spring-steel retaining clips and tilt the upper lid clear of the rear hinge tabs.',
        partId: 'air-filter-box',
        cameraPreset: 'engine-bay',
        statePatch: {
          hoodOpen: true,
          engineRunning: false,
          engineRpmTarget: 0,
          engineExplode: 0,
          airboxOpen: true,
        },
        tools: ['No tools required (tool-free spring clips)'],
        oemPart: 'Air Filter 28113-H9100',
      },
      {
        id: 'air-step-2',
        title: 'Swap Pleated Element & Inspect Intake Boot',
        instruction:
          'Lift out the old filter, vacuum loose leaves from the lower tray, and seat the new pleated element with its perimeter rubber gasket flush in the channel. Inspect the accordion intake hose for hairline cracks before snapping both clips shut.',
        partId: 'air-filter-box',
        cameraPreset: 'engine-bay',
        statePatch: {
          hoodOpen: true,
          airboxOpen: true,
          engineExplode: 0,
        },
        tools: ['Microfiber towel', 'Handheld vacuum (optional)'],
        oemPart: 'OEM 28113-H9100 · Aftermarket $12–$18',
        safetyNote: 'Ensure both rear locating tabs engage fully before clamping the front clips so unfiltered air cannot bypass.',
      },
    ],
  },
  {
    id: 'spark-plugs-coils',
    title: 'Spark Plugs & Ignition Coils',
    subtitle: '4× Iridium Plugs & Pencil Coils · 1-3-4-2 Firing Order',
    difficulty: 'Moderate DIY',
    estimatedMinutes: 45,
    intervalMiles: 97500,
    intervalMonths: 84,
    partsSummary: '4× Iridium Spark Plugs 18846-10060 · Inspect Coils 27301-2B120',
    relatedPartIds: ['engine-cover', 'ignition-coils', 'valve-cover'],
    steps: [
      {
        id: 'plug-step-1',
        title: 'Pull Off Smartstream Acoustic Cover',
        instruction:
          'With the engine completely cool, grip the front and rear edges of the Smartstream G1.6 composite acoustic shroud and pull straight upward off its 4 rubber ball-stud grommets.',
        partId: 'engine-cover',
        cameraPreset: 'engine-bay',
        statePatch: {
          hoodOpen: true,
          engineRunning: false,
          engineRpmTarget: 0,
          engineExplode: 0,
          engineCoverRemoved: true,
        },
        tools: ['No tools required'],
        oemPart: 'Cover 29240-2B930',
        safetyNote: 'Always replace spark plugs on a cold aluminum cylinder head to avoid galling threads.',
      },
      {
        id: 'plug-step-2',
        title: 'Unbolt & Extract 4× Ignition Coils',
        instruction:
          'Slide back the grey locking tab on each 2-pin coil connector, remove the single 10mm hold-down bolt per coil, and pull each pencil coil straight up out of the valve cover tubes.',
        partId: 'ignition-coils',
        cameraPreset: 'engine-bay',
        statePatch: {
          hoodOpen: true,
          engineCoverRemoved: true,
          engineExplode: 0,
        },
        tools: ['10mm socket + 6" extension', '16mm (5/8") magnetic spark plug socket', 'Torque wrench'],
        torqueSpec: 'Spark plugs: 18–25 Nm (13–18 lb-ft) · Coil bolts: 9.8–11.8 Nm',
        oemPart: 'Plugs 18846-10060 (Gap 1.0–1.1 mm) · Coils 27301-2B120',
      },
      {
        id: 'plug-step-3',
        title: 'Start Engine & Verify Smooth 1-3-4-2 Idle',
        instruction:
          'Thread new pre-gapped iridium plugs by hand first, torque to spec, reinstall coils and connectors until they click, then start the 1.6L Smartstream and verify a steady 780 RPM idle with zero misfire.',
        partId: 'ignition-coils',
        cameraPreset: 'engine-bay',
        statePatch: {
          hoodOpen: true,
          engineCoverRemoved: true,
          engineRunning: true,
          engineRpmTarget: 780,
        },
        tools: ['OBD-II scanner (optional check)'],
        torqueSpec: 'Idle speed: 750–800 RPM · Firing order: 1-3-4-2',
      },
    ],
  },
  {
    id: 'battery-service',
    title: '12V Battery Service & Terminals',
    subtitle: 'Group 47 / H5 · 60Ah 550 CCA · Safe Disconnect Order',
    difficulty: 'Easy DIY',
    estimatedMinutes: 20,
    intervalMiles: 45000,
    intervalMonths: 48,
    partsSummary: '12V Group 47 / H5 Battery 37110-H9100 · Terminal Anti-Corrosion Washers',
    relatedPartIds: ['battery-12v', 'fuse-relay-box'],
    steps: [
      {
        id: 'bat-step-1',
        title: 'Flip Open Positive Terminal Shroud',
        instruction:
          'Switch ignition completely OFF and remove the key. Open the hood and flip back the hinged red positive terminal boot to inspect the main fusible-link busbar and post clamps for white sulfate corrosion.',
        partId: 'battery-12v',
        cameraPreset: 'engine-bay',
        statePatch: {
          hoodOpen: true,
          engineRunning: false,
          engineRpmTarget: 0,
          engineExplode: 0,
          batteryCoverOpen: true,
        },
        tools: ['10mm wrench (terminals)', '12mm socket + long extension (hold-down)', 'Wire post brush'],
        oemPart: 'Battery 37110-H9100 (Group H5 / 47)',
        safetyNote: 'ALWAYS disconnect the BLACK NEGATIVE (−) clamp FIRST and reconnect it LAST to prevent shorting your wrench to the chassis.',
      },
      {
        id: 'bat-step-2',
        title: 'Inspect Engine Bay Fuse & Relay Box',
        instruction:
          'While servicing starting/charging power, unclip the adjacent power distribution lid to verify the main 10A–30A mini blade fuses and ECU/fuel relays are seated cleanly and free of moisture.',
        partId: 'fuse-relay-box',
        cameraPreset: 'engine-bay',
        statePatch: {
          hoodOpen: true,
          batteryCoverOpen: true,
          fuseBoxOpen: true,
          engineExplode: 0,
        },
        tools: ['Digital multimeter (12.6V static / 14.2V running)'],
        torqueSpec: 'Terminal nuts: 7.8–9.8 Nm · Hold-down bolt: 9.8–11.8 Nm',
        oemPart: 'Junction Box 91950-H9010',
      },
    ],
  },
  {
    id: 'coolant-brake-check',
    title: 'Coolant, Brake Fluid & Belt Inspection',
    subtitle: 'Asian Green Coolant · DOT 4 Fluid · 6-Rib EPDM Belt',
    difficulty: 'Inspection',
    estimatedMinutes: 15,
    intervalMiles: 15000,
    intervalMonths: 12,
    partsSummary: 'Hyundai Asian Green Phosphate Coolant · DOT 4 Brake Fluid · Belt 25212-2B720',
    relatedPartIds: ['coolant-reservoir', 'brake-booster', 'serpentine-belt', 'radiator-assembly'],
    steps: [
      {
        id: 'fluid-step-1',
        title: 'Verify Cold Coolant Level (MIN / MAX)',
        instruction:
          'Check the translucent blow-molded expansion tank on the passenger side when the engine is COLD. Asian green coolant should sit between the molded MIN and MAX lines; inspect upper and lower radiator hose spring clamps for seepage.',
        partId: 'coolant-reservoir',
        cameraPreset: 'engine-bay',
        statePatch: {
          hoodOpen: true,
          engineRunning: false,
          engineRpmTarget: 0,
          engineExplode: 0,
          coolantCapOpen: true,
        },
        tools: ['Flashlight', '50/50 Asian Phosphate Green Coolant'],
        oemPart: 'Reservoir 25431-H9000 · 1.1 Bar Cap',
        safetyNote: 'NEVER open the radiator or coolant cap on a hot pressurized engine.',
      },
      {
        id: 'fluid-step-2',
        title: 'Inspect DOT 4 Brake Reservoir & ABS Lines',
        instruction:
          'Check the firewall-mounted master cylinder reservoir behind the airbox. Clean DOT 4 fluid should appear pale amber near MAX; dark brown fluid indicates moisture absorption and calls for a 2–3 year brake flush.',
        partId: 'brake-booster',
        cameraPreset: 'engine-bay',
        statePatch: {
          hoodOpen: true,
          coolantCapOpen: false,
          engineExplode: 0,
        },
        tools: ['Flashlight', 'Brake fluid moisture test strips'],
        oemPart: 'DOT 3 / DOT 4 · Master Cyl 59110-H9000',
      },
      {
        id: 'fluid-step-3',
        title: 'Inspect 6-Rib Serpentine Belt & Tensioner',
        instruction:
          'Examine the flat ribbed EPDM serpentine belt wrapping the crankshaft balancer, 110A alternator, water pump, A/C compressor, and spring tensioner for rib glazing, fraying, or cross-cracks.',
        partId: 'serpentine-belt',
        cameraPreset: 'engine-bay',
        statePatch: {
          hoodOpen: true,
          engineRunning: true,
          engineRpmTarget: 780,
          engineExplode: 0,
        },
        tools: ['Inspection mirror', '14mm wrench (for spring tensioner release)'],
        oemPart: '6-Rib Belt 25212-2B720',
      },
    ],
  },
];

export function findGuideForPart(partId: InteractivePartId): MaintenanceGuide | null {
  return (
    MAINTENANCE_GUIDES.find((g) => g.relatedPartIds.includes(partId)) ?? null
  );
}

/**
 * Pure deterministic service interval evaluator for the offline Maintenance Log.
 * Returns explicit text status alongside semantic code (never color-only).
 */
export function computeServiceIntervalStatus(
  guide: MaintenanceGuide,
  currentMileage: number,
  logEntries: readonly ServiceLogEntry[],
): ServiceIntervalEvaluation {
  const safeCurrent = Math.max(0, Math.round(Number.isFinite(currentMileage) ? currentMileage : 0));
  const matching = logEntries
    .filter((entry) => entry.guideId === guide.id)
    .sort((a, b) => b.mileage - a.mileage || b.dateIso.localeCompare(a.dateIso));

  const latest = matching[0];
  if (!latest) {
    return {
      status: 'unlogged',
      statusText: 'Not Logged',
      lastMileage: null,
      lastDateIso: null,
      nextDueMileage: safeCurrent + guide.intervalMiles,
      milesRemaining: null,
    };
  }

  const nextDueMileage = latest.mileage + guide.intervalMiles;
  const milesRemaining = nextDueMileage - safeCurrent;

  if (milesRemaining <= 0) {
    return {
      status: 'overdue',
      statusText: `Overdue by ${Math.abs(milesRemaining).toLocaleString()} mi`,
      lastMileage: latest.mileage,
      lastDateIso: latest.dateIso,
      nextDueMileage,
      milesRemaining,
    };
  }

  const dueSoonThreshold = Math.min(1000, Math.round(guide.intervalMiles * 0.15));
  if (milesRemaining <= dueSoonThreshold) {
    return {
      status: 'due-soon',
      statusText: `Due in ${milesRemaining.toLocaleString()} mi`,
      lastMileage: latest.mileage,
      lastDateIso: latest.dateIso,
      nextDueMileage,
      milesRemaining,
    };
  }

  return {
    status: 'ok',
    statusText: `OK · ${milesRemaining.toLocaleString()} mi left`,
    lastMileage: latest.mileage,
    lastDateIso: latest.dateIso,
    nextDueMileage,
    milesRemaining,
  };
}

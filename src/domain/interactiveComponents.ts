import { CameraPresetId, VehicleInteractiveState } from './accentSpecs';

export type InteractivePartCategory = 'engine' | 'engine-internal' | 'cabin' | 'exterior';

export type InteractivePartId =
  // Exterior & Bumper Disassembly (4)
  | 'front-bumper'
  | 'front-crash-bar'
  | 'rear-bumper'
  | 'wheel-brake-assembly'
  // 1.6L Smartstream Engine Bay Subsystems (14)
  | 'engine-cover'
  | 'ignition-coils'
  | 'fuel-rail'
  | 'oil-dipstick'
  | 'oil-filler-cap'
  | 'serpentine-belt'
  | 'battery-12v'
  | 'fuse-relay-box'
  | 'air-filter-box'
  | 'radiator-assembly'
  | 'coolant-reservoir'
  | 'brake-booster'
  | 'ecu-module'
  | 'washer-reservoir'
  // Deep Internal 1.6L Smartstream Engine Components (7)
  | 'valve-cover'
  | 'camshafts-timing'
  | 'cylinder-head'
  | 'pistons-rods'
  | 'crankshaft-assembly'
  | 'engine-block-core'
  | 'oil-sump-pan'
  // Cabin Interior Subsystems (11)
  | 'ignition-start'
  | 'steering-wheel'
  | 'gauge-cluster'
  | 'infotainment-screen'
  | 'climate-controls'
  | 'gear-shifter'
  | 'handbrake-lever'
  | 'glovebox'
  | 'sun-visors'
  | 'dome-light'
  | 'pedal-cluster';

export interface InteractivePartSpec {
  id: InteractivePartId;
  name: string;
  category: InteractivePartCategory;
  subsystem: string;
  oemPartNumber: string;
  estimatedCostOem: string;
  estimatedCostAftermarket: string;
  laborEstimate: string;
  maintenanceInterval: string;
  commonSymptoms: string;
  description: string;
  specLabel: string;
  actionLabel: (state: VehicleInteractiveState) => string;
  statusLabel: (state: VehicleInteractiveState) => string;
  focusCamera: CameraPresetId;
  requiresHoodOpen?: boolean;
  requiresDoorsOpen?: boolean;
  requiresEngineExplode?: boolean;
}

export const INTERACTIVE_PARTS_CATALOG: Record<InteractivePartId, InteractivePartSpec> = {
  // =========================================================================
  // EXTERIOR & BUMPER DISASSEMBLY
  // =========================================================================
  'front-bumper': {
    id: 'front-bumper',
    name: 'Front Bumper Cover & Cascading Grille',
    category: 'exterior',
    subsystem: 'Front Fascia & Aerodynamics',
    oemPartNumber: '86511-H9000',
    estimatedCostOem: '$310 – $420 (unpainted)',
    estimatedCostAftermarket: '$115 – $185',
    laborEstimate: '1.2 hrs · DIY Friendly',
    maintenanceInterval: 'Inspect clips & lower chin shield at every oil change',
    commonSymptoms: 'Sagging fender-to-bumper corner tabs, cracked lower lip from parking curbs, loose grille slats',
    description:
      'Injection-molded polypropylene front fascia housing the cascading hexagonal grille, chrome Hyundai emblem, air-curtain ducts, and lower radiator intake dam. Detaches forward to expose the steel crash bar and horns.',
    specLabel: 'PP-EPDM Fascia · 14 Clips + 6 Bolts',
    actionLabel: (s) => (s.frontBumperOpen ? 'Reattach Front Bumper' : 'Open Front Bumper'),
    statusLabel: (s) => (s.frontBumperOpen || s.starkExplode > 0.15 ? 'Detached (Crash Bar Exposed)' : 'Mounted'),
    focusCamera: 'front-grille',
  },
  'front-crash-bar': {
    id: 'front-crash-bar',
    name: 'Front Crash Beam, Foam Absorber & Horns',
    category: 'exterior',
    subsystem: 'Front Impact Structure',
    oemPartNumber: '86530-H9000',
    estimatedCostOem: '$195 – $265',
    estimatedCostAftermarket: '$75 – $125',
    laborEstimate: '1.5 hrs · Moderate DIY',
    maintenanceInterval: 'Replace immediately after any front collision > 5 mph',
    commonSymptoms: 'Bent mounting flanges after low-speed impact, single-tone weak horn, inaccurate outside temp reading',
    description:
      'High-strength boron-steel bumper reinforcement beam bolted to the front frame rails, wrapped with an EPP impact-absorbing foam block, dual electric horns, ambient air temp sensor, and A/C condenser shield.',
    specLabel: 'AHSS Crash Beam · Dual Horns · A/C Condenser',
    actionLabel: (s) => (s.frontBumperOpen ? 'Close Front Bumper' : 'Pull Bumper Forward'),
    statusLabel: (s) => (s.frontBumperOpen || s.starkExplode > 0.15 ? 'Exposed Behind Fascia' : 'Covered'),
    focusCamera: 'front-grille',
  },
  'rear-bumper': {
    id: 'rear-bumper',
    name: 'Rear Bumper Cover & Lower Diffuser',
    category: 'exterior',
    subsystem: 'Rear Fascia & Impact Absorber',
    oemPartNumber: '86611-H9000',
    estimatedCostOem: '$320 – $440 (unpainted)',
    estimatedCostAftermarket: '$120 – $190',
    laborEstimate: '1.1 hrs · DIY Friendly',
    maintenanceInterval: 'Inspect license plate lamp & rear reflectors annually',
    commonSymptoms: 'Scuffed paint corners, detached side bracket clips, cracked matte lower valance',
    description:
      'Wrap-around rear bumper cover integrating the matte diffuser valance, dual lower red reflectors, and license plate pocket. Pulls rearward to expose the stamped-steel rear crash reinforcement beam.',
    specLabel: 'PP-EPDM Fascia · Steel Rear Beam',
    actionLabel: (s) => (s.rearBumperOpen ? 'Reattach Rear Bumper' : 'Open Rear Bumper'),
    statusLabel: (s) => (s.rearBumperOpen || s.starkExplode > 0.15 ? 'Detached (Rear Beam Exposed)' : 'Mounted'),
    focusCamera: 'rear-three-quarter',
  },
  'wheel-brake-assembly': {
    id: 'wheel-brake-assembly',
    name: '15" Steel Wheel, Tire & Disc Brake Assembly',
    category: 'exterior',
    subsystem: 'Wheels, Hub & Braking',
    oemPartNumber: '52910-H9100 / 51712-H9000',
    estimatedCostOem: '$145 wheel · $85 rotor',
    estimatedCostAftermarket: '$65 wheel · $38 rotor',
    laborEstimate: '0.8 hrs · DIY Friendly',
    maintenanceInterval: 'Rotate tires every 7,500 mi · Inspect pads every 15,000 mi',
    commonSymptoms: 'Steering wheel shake under braking (warped rotors), squealing wear tabs, TPMS low-pressure light',
    description:
      'Factory 2020 SE 15×5.5J steel rim (4×100mm bolt pattern) with 5-twin-spoke silver cover, 185/65R15 all-season radial tire, vented cast-iron brake rotor, and floating single-piston caliper.',
    specLabel: '185/65R15 · 4×100 Hub · 10.1" Rotor',
    actionLabel: (s) => (s.starkExplode > 0.5 ? 'Reassemble Car' : 'Stark Explode All Parts'),
    statusLabel: (s) => (s.starkExplode > 0.15 ? 'Exploded Outward' : s.wheelSpin ? 'Rolling' : 'Mounted'),
    focusCamera: 'stark-overview',
  },

  // =========================================================================
  // DEEP INTERNAL 1.6L SMARTSTREAM G1.6 ENGINE COMPONENTS (STARK TEARDOWN)
  // =========================================================================
  'valve-cover': {
    id: 'valve-cover',
    name: 'Aluminum Valve Cover & Perimeter Gasket',
    category: 'engine-internal',
    subsystem: 'Upper Valvetrain Seal',
    oemPartNumber: '22410-2B600',
    estimatedCostOem: '$210 – $275 (gasket $28)',
    estimatedCostAftermarket: '$95 – $145 (gasket $14)',
    laborEstimate: '1.0 hr · DIY Friendly',
    maintenanceInterval: 'Replace rubber gasket around 80,000–100,000 mi if seeping',
    commonSymptoms: 'Burning oil smell on hot engine, oil pooling inside spark plug tubes, damp grime around top seam',
    description:
      'Die-cast aluminum rocker cover sealing the pressurized oil mist around the dual camshafts and housing the 4 spark plug well tubes and PCV breather baffle.',
    specLabel: '10× M6 Bolts · Molded Viton Gasket',
    actionLabel: (s) => (s.engineExplode > 0.5 ? 'Reassemble Engine' : 'Explode 1.6L Engine'),
    statusLabel: (s) => (s.engineExplode > 0.2 ? 'Separated (Camshafts Exposed)' : 'Bolted to Head'),
    focusCamera: 'engine-teardown',
    requiresHoodOpen: true,
    requiresEngineExplode: true,
  },
  'camshafts-timing': {
    id: 'camshafts-timing',
    name: 'DOHC Camshafts, CVVT Phasers & Timing Chain',
    category: 'engine-internal',
    subsystem: 'Valve Timing & CVVT',
    oemPartNumber: '24100-2B660 / 24321-2B620',
    estimatedCostOem: '$340 cam · $260 chain kit',
    estimatedCostAftermarket: '$165 cam · $125 chain kit',
    laborEstimate: '4.5 hrs · Advanced / Shop',
    maintenanceInterval: 'Lifetime metal timing chain · Requires clean 0W-20 oil changes',
    commonSymptoms: 'Cold-start metallic rattle (chain tensioner), Check Engine P0011/P0014 CVVT timing codes, rough idle',
    description:
      'Twin intake and exhaust overhead camshafts with 16 precision lobes driven by a silent steel timing chain and oil-actuated Dual CVVT phaser sprockets to optimize torque and 36 MPG combined efficiency.',
    specLabel: 'DOHC 16V · Dual CVVT · Steel Chain',
    actionLabel: (s) => (s.engineRunning ? 'Stop Engine Rotation' : 'Run Engine & Spin Cams'),
    statusLabel: (s) => (s.engineRunning ? `Spinning · ${Math.round(s.engineRpmTarget / 2)} Cam RPM` : 'Exposed in Teardown'),
    focusCamera: 'engine-teardown',
    requiresHoodOpen: true,
    requiresEngineExplode: true,
  },
  'cylinder-head': {
    id: 'cylinder-head',
    name: '16-Valve Aluminum Cylinder Head',
    category: 'engine-internal',
    subsystem: 'Combustion Chamber & Valvetrain',
    oemPartNumber: '22100-2B600',
    estimatedCostOem: '$1,150 – $1,480 (gasket $75)',
    estimatedCostAftermarket: '$650 – $920 (reman)',
    laborEstimate: '7.5 hrs · Professional Shop',
    maintenanceInterval: 'Lifetime unless overheated (keep coolant system serviced)',
    commonSymptoms: 'White exhaust smoke, milky oil under filler cap, engine overheating, low compression misfire',
    description:
      'Precision-cast aluminum cylinder head containing 4 pent-roof combustion chambers, 8 intake + 8 exhaust valves with coiled valve springs, coolant jackets, and integrated dual-port intake runners.',
    specLabel: '16 Valves · 11.2:1 Compression',
    actionLabel: (s) => (s.engineExplode > 0.5 ? 'Reassemble Engine' : 'Explode 1.6L Engine'),
    statusLabel: (s) => (s.engineExplode > 0.2 ? 'Separated Above Block' : 'Torqued to Block'),
    focusCamera: 'engine-teardown',
    requiresHoodOpen: true,
    requiresEngineExplode: true,
  },
  'pistons-rods': {
    id: 'pistons-rods',
    name: '4× Pistons, Rings & Connecting Rods',
    category: 'engine-internal',
    subsystem: 'Reciprocating Rotating Assembly',
    oemPartNumber: '23410-2B600 / 23510-2B010',
    estimatedCostOem: '$420 set of 4 · $360 rods',
    estimatedCostAftermarket: '$195 set of 4 · $170 rods',
    laborEstimate: '10+ hrs · Engine Rebuild',
    maintenanceInterval: 'Lifetime with 5,000–7,500 mi full-synthetic oil intervals',
    commonSymptoms: 'Excessive oil consumption (>1 qt per 1,000 mi), blue exhaust smoke on acceleration, piston slap knock',
    description:
      'Four low-friction skirt-coated aluminum pistons (75.6mm bore) with dual compression rings and an oil-control scraper ring, transferring combustion force through forged steel connecting rods to the crankshaft.',
    specLabel: '75.6mm Bore × 89.0mm Stroke · 1,598 cc',
    actionLabel: (s) => (s.engineRunning ? 'Stop Pistons' : 'Run Engine & Reciprocate'),
    statusLabel: (s) => (s.engineRunning ? `Reciprocating · ${Math.round(s.engineRpmTarget)} RPM` : 'Exposed (1-3-4-2 Pair)'),
    focusCamera: 'engine-teardown',
    requiresHoodOpen: true,
    requiresEngineExplode: true,
  },
  'crankshaft-assembly': {
    id: 'crankshaft-assembly',
    name: 'Forged Crankshaft, Counterweights & Flywheel',
    category: 'engine-internal',
    subsystem: 'Lower Rotating Assembly',
    oemPartNumber: '23110-2B710',
    estimatedCostOem: '$680 – $890',
    estimatedCostAftermarket: '$340 – $480',
    laborEstimate: '11+ hrs · Engine Rebuild',
    maintenanceInterval: 'Lifetime (protected by pressurized 0W-20 hydrodynamic bearings)',
    commonSymptoms: 'Deep rhythmic bottom-end knocking under load, low oil pressure warning, crank sensor stall (P0335)',
    description:
      'Offset-journal forged steel crankshaft converting linear piston strokes into smooth rotational torque (113 lb-ft @ 4,500 RPM), balanced by 8 counterweights and bolted to the toothed starter ring flywheel.',
    specLabel: '120 hp @ 6,300 · 113 lb-ft @ 4,500',
    actionLabel: (s) => (s.engineRunning ? 'Stop Crankshaft' : 'Spin Crankshaft'),
    statusLabel: (s) => (s.engineRunning ? `Rotating · ${Math.round(s.engineRpmTarget)} RPM` : 'Stationary'),
    focusCamera: 'engine-teardown',
    requiresHoodOpen: true,
    requiresEngineExplode: true,
  },
  'engine-block-core': {
    id: 'engine-block-core',
    name: 'Cast-Aluminum Engine Block & 4 Cylinder Liners',
    category: 'engine-internal',
    subsystem: 'Smartstream G1.6 Core Casting',
    oemPartNumber: '21100-2B600',
    estimatedCostOem: '$1,850 – $2,400 (short block)',
    estimatedCostAftermarket: '$1,100 – $1,650 (used/reman)',
    laborEstimate: '12+ hrs · Full Swap',
    maintenanceInterval: 'Lifetime core structure',
    commonSymptoms: 'External coolant freeze-plug leak, severe knock sensor codes, scored cylinder walls if run dry of oil',
    description:
      'High-pressure die-cast aluminum open-deck cylinder block with 4 cast-in honed steel cylinder sleeves, internal coolant galleries, and mounts for the IVT transaxle and accessory brackets.',
    specLabel: 'Inline-4 Aluminum · 1.6L (1,598 cc)',
    actionLabel: (s) => (s.engineExplode > 0.5 ? 'Reassemble 1.6L Engine' : 'Explode Engine Internals'),
    statusLabel: (s) => (s.engineExplode > 0.2 ? 'Core Split Open' : 'Assembled'),
    focusCamera: 'engine-teardown',
    requiresHoodOpen: true,
  },
  'oil-sump-pan': {
    id: 'oil-sump-pan',
    name: 'Oil Sump Pan, Pickup Strainer & Drain Plug',
    category: 'engine-internal',
    subsystem: 'Lower Lubrication Reservoir',
    oemPartNumber: '21510-2B020',
    estimatedCostOem: '$115 – $165 (RTV seal $18)',
    estimatedCostAftermarket: '$48 – $78',
    laborEstimate: '1.6 hrs · Moderate DIY',
    maintenanceInterval: 'Drain & replace crush washer + 3.8 qt 0W-20 every 5k–7.5k mi',
    commonSymptoms: 'Oil spots under front-right of car, stripped 17mm drain plug threads, dented pan from road debris',
    description:
      'Stamped steel lower oil reservoir holding 3.8 quarts of SAE 0W-20 synthetic motor oil, housing the screened oil pickup tube feeding the crankshaft-driven oil pump and the 17mm drain plug.',
    specLabel: '3.8 Qt Capacity · 17mm Drain Bolt',
    actionLabel: (s) => (s.engineExplode > 0.5 ? 'Reassemble Engine' : 'Drop Sump Pan'),
    statusLabel: (s) => (s.engineExplode > 0.2 ? 'Dropped (Pickup Visible)' : 'Sealed to Block'),
    focusCamera: 'engine-teardown',
    requiresHoodOpen: true,
    requiresEngineExplode: true,
  },

  // =========================================================================
  // ENGINE BAY SUBSYSTEMS
  // =========================================================================
  'engine-cover': {
    id: 'engine-cover',
    name: 'Smartstream G1.6 Engine Cover',
    category: 'engine',
    subsystem: 'Acoustic NVH Shroud',
    oemPartNumber: '29240-2B930',
    estimatedCostOem: '$125 – $165',
    estimatedCostAftermarket: '$55 – $85 (used OEM)',
    laborEstimate: '0.1 hrs · Tool-Free Pull-Off',
    maintenanceInterval: 'Inspect rubber mounting grommets during tune-ups',
    commonSymptoms: 'Buzzing plastic rattle at idle when rubber grommets harden or tear',
    description:
      'Molded composite acoustic cover damping dual-port injector tick. Pulls straight up off 4 ball-stud grommets to expose the valve cover, 4 coil packs, and fuel rail.',
    specLabel: '1.6L Gamma II DPI · 4 Ball Grommets',
    actionLabel: (s) => (s.engineCoverRemoved ? 'Reinstall Engine Cover' : 'Remove Engine Cover'),
    statusLabel: (s) => (s.engineCoverRemoved || s.engineExplode > 0.1 ? 'Removed (Valvetrain Exposed)' : 'Installed'),
    focusCamera: 'engine-bay',
    requiresHoodOpen: true,
  },
  'ignition-coils': {
    id: 'ignition-coils',
    name: '4× Ignition Coils & Wiring Loom',
    category: 'engine',
    subsystem: 'Electronic Ignition System',
    oemPartNumber: '27301-2B120',
    estimatedCostOem: '$75 – $95 each ($320 set)',
    estimatedCostAftermarket: '$28 – $45 each ($115 set)',
    laborEstimate: '0.4 hrs · Easy DIY (10mm bolt)',
    maintenanceInterval: 'Spark plugs every 97,500 mi · Coils replace as needed',
    commonSymptoms: 'Flashing Check Engine light, P0301–P0304 cylinder misfire, rough shaking at stoplights, sluggish acceleration',
    description:
      'Four individual pencil-type coil-on-plug packs (firing order 1-3-4-2) stepping 12V up to 35,000V per spark plug, connected by sealed 2-pin waterproof connectors and a corrugated harness loom.',
    specLabel: 'Firing Order 1-3-4-2 · 35kV Coils',
    actionLabel: (s) => (s.engineRunning ? 'Stop Engine' : 'Start Engine & Fire Coils'),
    statusLabel: (s) => (s.engineRunning ? `Firing · ${Math.round(s.engineRpmTarget)} RPM` : 'Standby'),
    focusCamera: 'engine-bay',
    requiresHoodOpen: true,
  },
  'fuel-rail': {
    id: 'fuel-rail',
    name: 'Dual-Port Injection Fuel Rail & 8 Injectors',
    category: 'engine',
    subsystem: 'Smartstream DPI Fuel System',
    oemPartNumber: '35301-2B100 / 35310-2B160',
    estimatedCostOem: '$240 rail · $115/injector',
    estimatedCostAftermarket: '$95 rail · $42/injector',
    laborEstimate: '1.5 hrs · Moderate DIY',
    maintenanceInterval: 'Use Top-Tier fuel · Fuel system cleaner every 15,000 mi',
    commonSymptoms: 'Hard starting, lean fuel trim codes (P0171), fuel odor near engine, uneven acceleration',
    description:
      'Brushed stainless fuel rail feeding dual injectors per intake port (8 injectors total) via a braided steel supply line and green quick-disconnect clip — keeping intake valves cleaner than direct-injection engines.',
    specLabel: '8 Injectors · 58 psi Rail Pressure',
    actionLabel: (s) => (s.engineRunning ? 'Rev Throttle (5,200 RPM)' : 'Start Engine'),
    statusLabel: (s) => (s.engineRunning ? 'Pressurized · Active DPI' : 'Primed'),
    focusCamera: 'engine-bay',
    requiresHoodOpen: true,
  },
  'oil-dipstick': {
    id: 'oil-dipstick',
    name: 'Engine Oil Level Dipstick',
    category: 'engine',
    subsystem: 'Lubrication Inspection',
    oemPartNumber: '26611-2B600',
    estimatedCostOem: '$22 – $34',
    estimatedCostAftermarket: '$11 – $18',
    laborEstimate: '0.05 hrs · Tool-Free DIY',
    maintenanceInterval: 'Check monthly or before road trips on level ground',
    commonSymptoms: 'Cracked yellow pull ring from heat aging, dry O-ring letting crankcase vapor seep',
    description:
      'High-visibility yellow pull-ring steel dipstick routed directly into the lower sump pan to verify SAE 0W-20 full-synthetic oil level between the L and F notches.',
    specLabel: '3.8 Qt · SAE 0W-20 Full Synthetic',
    actionLabel: (s) => (s.oilDipstickPulled ? 'Seat Dipstick' : 'Pull Dipstick to Check'),
    statusLabel: (s) => (s.oilDipstickPulled ? 'Pulled · Level Full (Clean)' : 'Seated'),
    focusCamera: 'engine-bay',
    requiresHoodOpen: true,
  },
  'oil-filler-cap': {
    id: 'oil-filler-cap',
    name: 'SAE 0W-20 Oil Filler Cap',
    category: 'engine',
    subsystem: 'Cylinder Head Lubrication',
    oemPartNumber: '26510-26620',
    estimatedCostOem: '$16 – $24',
    estimatedCostAftermarket: '$8 – $14',
    laborEstimate: '0.05 hrs · Tool-Free DIY',
    maintenanceInterval: 'Inspect rubber gasket at every oil change',
    commonSymptoms: 'Oil mist sweating around filler neck, hiss or vacuum leak if left loose',
    description:
      'Quarter-turn Viton-sealed filler cap threaded into the cast-aluminum valve cover directly above the intake camshaft drive.',
    specLabel: 'API SN Plus / ILSAC GF-5 0W-20',
    actionLabel: (s) => (s.engineCoverRemoved ? 'Reinstall Engine Cover' : 'Remove Engine Cover'),
    statusLabel: () => 'Sealed · 0W-20 Spec',
    focusCamera: 'engine-bay',
    requiresHoodOpen: true,
  },
  'serpentine-belt': {
    id: 'serpentine-belt',
    name: 'Serpentine Belt, 110A Alternator & Pulleys',
    category: 'engine',
    subsystem: 'Front Accessory Drive (FEAD)',
    oemPartNumber: '25212-2B720 / 37300-2B970',
    estimatedCostOem: '$48 belt · $420 alternator',
    estimatedCostAftermarket: '$22 belt · $175 alternator',
    laborEstimate: '0.6 hrs belt · 1.5 hrs alt',
    maintenanceInterval: 'Inspect belt every 15,000 mi · Replace around 60k–90k mi',
    commonSymptoms: 'High-pitched belt squeal on wet/cold starts, battery dashboard light, dimming headlights, A/C blowing warm',
    description:
      '6-rib EPDM serpentine belt linking the crankshaft harmonic balancer, finned 110A alternator (visible copper stator), water pump, and A/C compressor clutch.',
    specLabel: '6-Rib EPDM · 110A Alternator',
    actionLabel: (s) => (s.engineRunning ? 'Shut Off Engine' : 'Start Engine & Spin Belt'),
    statusLabel: (s) => (s.engineRunning ? `Running · ${Math.round(s.engineRpmTarget)} RPM` : 'Stationary'),
    focusCamera: 'engine-bay',
    requiresHoodOpen: true,
  },
  'battery-12v': {
    id: 'battery-12v',
    name: '12V Battery & Terminal Cables',
    category: 'engine',
    subsystem: 'Starting & Charging System',
    oemPartNumber: '37110-H9100 (Group 47 / H5)',
    estimatedCostOem: '$210 – $260',
    estimatedCostAftermarket: '$145 – $215',
    laborEstimate: '0.3 hrs · Easy DIY (10mm/12mm)',
    maintenanceInterval: 'Test annually after year 3 · Typical lifespan 4–5 years',
    commonSymptoms: 'Slow cranking on cold mornings, clicking starter relay, flickering interior dome light or clock reset',
    description:
      '12V 60Ah battery with hinged red positive terminal shroud, fusible link busbar, heavy-gauge starter feed cable, and chassis ground strap.',
    specLabel: '12V 60Ah · 550 CCA · Group H5',
    actionLabel: (s) => (s.batteryCoverOpen ? 'Close Red Terminal Boot' : 'Flip Open Terminal Boot'),
    statusLabel: (s) => (s.batteryCoverOpen ? 'Terminal Exposed · 12.7V' : 'Covered · 12.7V'),
    focusCamera: 'engine-bay',
    requiresHoodOpen: true,
  },
  'fuse-relay-box': {
    id: 'fuse-relay-box',
    name: 'Engine Bay Fuse & Relay Box',
    category: 'engine',
    subsystem: 'Power Distribution Module',
    oemPartNumber: '91950-H9010',
    estimatedCostOem: '$245 box · $3/fuse · $18/relay',
    estimatedCostAftermarket: '$110 used · $1/fuse · $9/relay',
    laborEstimate: '0.1 hrs fuse · 1.2 hrs block',
    maintenanceInterval: 'Check whenever any electrical circuit loses power',
    commonSymptoms: 'Dead headlights, non-working horn, radiator fan stuck off, crank-no-start (fuel pump relay)',
    description:
      'Weather-sealed junction block housing 12 color-coded mini blade fuses (10A–30A), 5 main ECU/fan/fuel relays, underside schematic diagram, and main wiring harness trunk.',
    specLabel: '12 Mini Fuses · 5 Power Relays',
    actionLabel: (s) => (s.fuseBoxOpen ? 'Close Fuse Box Lid' : 'Open Fuse Box Lid'),
    statusLabel: (s) => (s.fuseBoxOpen ? 'Open (Fuses & Relays Visible)' : 'Latched'),
    focusCamera: 'engine-bay',
    requiresHoodOpen: true,
  },
  'air-filter-box': {
    id: 'air-filter-box',
    name: 'Air Filter Box & Pleated Element',
    category: 'engine',
    subsystem: 'Air Induction System',
    oemPartNumber: '28113-H9100 (filter)',
    estimatedCostOem: '$24 filter · $165 housing',
    estimatedCostAftermarket: '$12 – $18 filter',
    laborEstimate: '0.1 hrs · Tool-Free DIY',
    maintenanceInterval: 'Replace engine air filter every 15,000–30,000 mi',
    commonSymptoms: 'Drop in MPG, sluggish highway merging, dark dirt-clogged pleats, whistling intake boot crack',
    description:
      'Front cold-air snorkel feeding a dual-clip housing with a dry pleated cellulose filter element, ribbed accordion intake hose, clamps, and intake air temp sensor.',
    specLabel: 'Dry Pleated Filter · 52mm ETC',
    actionLabel: (s) => (s.airboxOpen ? 'Latch Airbox Closed' : 'Unlatch & Inspect Filter'),
    statusLabel: (s) => (s.airboxOpen ? 'Open (Pleated Filter Visible)' : 'Sealed'),
    focusCamera: 'engine-bay',
    requiresHoodOpen: true,
  },
  'radiator-assembly': {
    id: 'radiator-assembly',
    name: 'Radiator, Hoses & 7-Blade Cooling Fan',
    category: 'engine',
    subsystem: 'Thermal Management',
    oemPartNumber: '25310-H9050 / 25380-H9050',
    estimatedCostOem: '$340 radiator · $295 fan',
    estimatedCostAftermarket: '$115 radiator · $105 fan',
    laborEstimate: '2.2 hrs · Moderate DIY',
    maintenanceInterval: 'Flush coolant at 120,000 mi (then every 30k mi)',
    commonSymptoms: 'Temp gauge climbing in stop-and-go traffic, sweet coolant smell, weeping plastic end-tank seam',
    description:
      'Aluminum cross-flow radiator core with upper/lower EPDM coolant hoses, spring band clamps, and shroud-mounted 7-blade electric fan.',
    specLabel: '192°F Thermostat · Electric Fan',
    actionLabel: (s) => (s.engineRunning ? 'Stop Cooling Fan' : 'Start Engine & Fan'),
    statusLabel: (s) => (s.engineRunning ? 'Fan Active · 194°F' : 'Cool · 72°F'),
    focusCamera: 'engine-bay',
    requiresHoodOpen: true,
  },
  'coolant-reservoir': {
    id: 'coolant-reservoir',
    name: 'Coolant Expansion Reservoir',
    category: 'engine',
    subsystem: 'Closed-Loop Cooling',
    oemPartNumber: '25431-H9000',
    estimatedCostOem: '$65 – $90 (cap $18)',
    estimatedCostAftermarket: '$32 – $48',
    laborEstimate: '0.4 hrs · Easy DIY',
    maintenanceInterval: 'Check coolant level cold every oil change (Asian Green)',
    commonSymptoms: 'Low coolant below MIN line, hairline cracks on yellowed tank, boiling overflow if pressure cap fails',
    description:
      'Translucent recovery tank filled with phosphate-based Asian ethylene glycol coolant and connected via an overflow hose.',
    specLabel: '1.1 Bar Cap · 5.8 Qt System',
    actionLabel: (s) => (s.coolantCapOpen ? 'Tighten Pressure Cap' : 'Unscrew Reservoir Cap'),
    statusLabel: (s) => (s.coolantCapOpen ? 'Cap Removed · Level MAX' : 'Pressurized · Level MAX'),
    focusCamera: 'engine-bay',
    requiresHoodOpen: true,
  },
  'brake-booster': {
    id: 'brake-booster',
    name: 'Brake Booster, Master Cyl & 6-Line ABS',
    category: 'engine',
    subsystem: 'Hydraulic ABS Braking',
    oemPartNumber: '59110-H9000 / 58920-H9000',
    estimatedCostOem: '$340 booster · $980 ABS unit',
    estimatedCostAftermarket: '$165 booster · $320 reman ABS',
    laborEstimate: '2.5 hrs · Shop Recommended',
    maintenanceInterval: 'Flush DOT 3 / DOT 4 brake fluid every 2–3 years',
    commonSymptoms: 'Hard stiff brake pedal (vacuum leak), spongy sinking pedal, ABS + traction dashboard warning lights',
    description:
      'Firewall-mounted vacuum brake booster, dual-circuit master cylinder with DOT 4 reservoir, vacuum check-valve line, and 4-channel ABS modulator with 6 bent steel hardlines.',
    specLabel: '4-Channel ABS · DOT 4 · 6 Lines',
    actionLabel: (s) => (s.headlightsOn ? 'Toggle Exterior Lights' : 'Test Brake/Light Circuit'),
    statusLabel: () => 'DOT 4 Full · 6 Hardlines',
    focusCamera: 'engine-bay',
    requiresHoodOpen: true,
  },
  'ecu-module': {
    id: 'ecu-module',
    name: 'Smartstream ECU & Main Wiring Loom',
    category: 'engine',
    subsystem: 'Engine Management Computer',
    oemPartNumber: '39110-2BCH0',
    estimatedCostOem: '$920 – $1,250 (+ programming)',
    estimatedCostAftermarket: '$280 – $450 (cloned/reman)',
    laborEstimate: '1.0 hr + dealer immobilizer sync',
    maintenanceInterval: 'Lifetime · Check for Hyundai TSB software updates',
    commonSymptoms: 'No communication via OBD-II scanner, random stalling, multiple unrelated sensor codes at once',
    description:
      'Finned aluminum powertrain control computer with dual 64-pin locking harnesses managing fuel injection, CVVT timing, electronic throttle, and IVT torque coordination.',
    specLabel: 'Dual 64-Pin CAN-Bus ECM',
    actionLabel: (s) => (s.engineRunning ? 'Rev Engine Diagnostics' : 'Power On Engine ECU'),
    statusLabel: (s) => (s.engineRunning ? 'Closed-Loop Active' : 'Sleep Mode'),
    focusCamera: 'engine-bay',
    requiresHoodOpen: true,
  },
  'washer-reservoir': {
    id: 'washer-reservoir',
    name: 'Windshield Washer Reservoir & Pump',
    category: 'engine',
    subsystem: 'Visibility & Wipers',
    oemPartNumber: '98610-H9000 (pump 98510-2V100)',
    estimatedCostOem: '$85 tank · $42 pump',
    estimatedCostAftermarket: '$38 tank · $16 pump',
    laborEstimate: '0.6 hrs · Easy DIY',
    maintenanceInterval: 'Top up with -20°F winter fluid before freezing weather',
    commonSymptoms: 'Blue puddle behind front right wheel, wipers sweep dry with no pump hum, clogged cowl spray nozzles',
    description:
      'Lower fender-mounted 3.2L fluid tank with blue snap-cap filler neck, electric washer pump, and supply line to the twin cowl nozzles.',
    specLabel: '3.2L Tank · 12V Washer Pump',
    actionLabel: (s) => (s.wiperActive ? 'Turn Off Wipers' : 'Test Windshield Wipers'),
    statusLabel: (s) => (s.wiperActive ? 'Wipers Sweeping' : 'Tank Full'),
    focusCamera: 'engine-bay',
    requiresHoodOpen: true,
  },

  // =========================================================================
  // CABIN INTERIOR SUBSYSTEMS
  // =========================================================================
  'ignition-start': {
    id: 'ignition-start',
    name: 'Ignition Key Cylinder & Switch',
    category: 'cabin',
    subsystem: 'Steering Column Ignition',
    oemPartNumber: '81905-H9000',
    estimatedCostOem: '$175 – $240 (+ key cut)',
    estimatedCostAftermarket: '$65 – $110',
    laborEstimate: '1.2 hrs · Moderate DIY',
    maintenanceInterval: 'Keep heavy keychains off key to prevent tumbler wear',
    commonSymptoms: 'Key sticks in ACC, intermittent no-crank when turning to START, steering lock binding',
    description:
      'Right-column mechanical ignition cylinder with folding Hyundai SE flip-key fob turning through LOCK / ACC / ON / START to crank the 1.6L Smartstream engine.',
    specLabel: '4-Position Key · SE Flip Fob',
    actionLabel: (s) => (s.engineRunning ? 'Turn Key Off' : 'Turn Key & Start Engine'),
    statusLabel: (s) => (s.engineRunning ? `Running · ${Math.round(s.engineRpmTarget)} RPM` : 'OFF'),
    focusCamera: 'cabin-interior',
    requiresDoorsOpen: true,
  },
  'steering-wheel': {
    id: 'steering-wheel',
    name: 'Multifunction Steering Wheel & MDPS',
    category: 'cabin',
    subsystem: 'Driver Cockpit Controls',
    oemPartNumber: '56110-H9000 / 93490-F2225 (clockspring)',
    estimatedCostOem: '$360 wheel · $195 clockspring',
    estimatedCostAftermarket: '$145 wheel · $55 clockspring',
    laborEstimate: '1.0 hr · Airbag Caution',
    maintenanceInterval: 'Check alignment & tie rods every 15,000 mi',
    commonSymptoms: 'Audio/cruise buttons stop working (clockspring), airbag light on, slight steering clunk (MDPS coupler)',
    description:
      '3-spoke tilt steering wheel with left Bluetooth/audio controls, right cruise controls, center horn pad, headlight stalk, wiper stalk, and electric power steering assist.',
    specLabel: 'MDPS Electric Power Steering',
    actionLabel: (s) => (s.wiperActive ? 'Stop Wiper Stalk' : 'Activate Wiper Stalk'),
    statusLabel: (s) => `Angle ${s.steerAngleDeg > 0 ? `+${s.steerAngleDeg}°` : `${s.steerAngleDeg}°`}`,
    focusCamera: 'cabin-interior',
    requiresDoorsOpen: true,
  },
  'gauge-cluster': {
    id: 'gauge-cluster',
    name: 'Analog Instrument Cluster & 3.5" LCD',
    category: 'cabin',
    subsystem: 'Driver Information Display',
    oemPartNumber: '94003-H9000',
    estimatedCostOem: '$640 – $820',
    estimatedCostAftermarket: '$160 – $260 (used OEM)',
    laborEstimate: '0.6 hrs · Easy Trim Pull',
    maintenanceInterval: 'Lifetime solid-state LED backlighting',
    commonSymptoms: 'Dim center LCD pixels, flickering backlight, TPMS or Check Engine warnings',
    description:
      'Twin backlit analog gauges (8,000 RPM tachometer & 140 MPH speedometer) with live physical needles and a central 3.5-inch monochrome LCD trip & MPG readout.',
    specLabel: 'Live Tach/Speedo + 3.5" LCD',
    actionLabel: (s) => (s.engineRunning ? 'Blip Throttle (5,200 RPM)' : 'Start Engine & Sweep Needles'),
    statusLabel: (s) => (s.engineRunning ? `${Math.round(s.engineRpmTarget)} RPM · Gear ${s.gearPosition}` : 'Ignition Off'),
    focusCamera: 'cabin-interior',
    requiresDoorsOpen: true,
  },
  'infotainment-screen': {
    id: 'infotainment-screen',
    name: '5-Inch Color Touchscreen Head Unit',
    category: 'cabin',
    subsystem: 'Standard SE Audio & Backup Camera',
    oemPartNumber: '96160-H9100',
    estimatedCostOem: '$780 – $1,050',
    estimatedCostAftermarket: '$190 – $380 (CarPlay upgrade)',
    laborEstimate: '0.8 hrs · DIY Friendly',
    maintenanceInterval: 'Clean with dry microfiber cloth only',
    commonSymptoms: 'Bluetooth drops call audio, blank backup camera feed (trunk camera harness), unresponsive touch digitizer',
    description:
      'Flush center-stack 5-inch LCD display with tactile volume/tune knobs, Bluetooth hands-free streaming, AM/FM radio, and dynamic rearview camera parking lines.',
    specLabel: '5" Display · 4-Speaker Audio',
    actionLabel: () => 'Cycle Touchscreen Mode',
    statusLabel: (s) => `Mode: ${s.infotainmentMode.toUpperCase()}`,
    focusCamera: 'cabin-interior',
    requiresDoorsOpen: true,
  },
  'climate-controls': {
    id: 'climate-controls',
    name: 'Tri-Dial HVAC Climate Control Panel',
    category: 'cabin',
    subsystem: 'Cabin Air Conditioning & Heating',
    oemPartNumber: '97250-H9000',
    estimatedCostOem: '$285 – $360',
    estimatedCostAftermarket: '$95 – $155 (used OEM)',
    laborEstimate: '0.7 hrs · Easy DIY',
    maintenanceInterval: 'Replace behind-glovebox cabin air filter every 15,000 mi',
    commonSymptoms: 'Fan only works on speed 4 (blower resistor $25), A/C button light blinks, stuck hot/cold blend door',
    description:
      'Three knurled rotary dials controlling temperature blend, 4-speed blower motor, and vent distribution, with illuminated A/C, recirculation, and rear defrost switches.',
    specLabel: 'Manual A/C · 4-Speed Blower',
    actionLabel: () => 'Switch Display to Climate View',
    statusLabel: () => 'A/C Ready · 70°F',
    focusCamera: 'cabin-interior',
    requiresDoorsOpen: true,
  },
  'gear-shifter': {
    id: 'gear-shifter',
    name: 'Smartstream IVT Gear Shifter Assembly',
    category: 'cabin',
    subsystem: 'Transmission Range Selector',
    oemPartNumber: '46700-H9100',
    estimatedCostOem: '$265 – $345',
    estimatedCostAftermarket: '$110 – $175',
    laborEstimate: '1.2 hrs · Moderate DIY',
    maintenanceInterval: 'Change Hyundai SP-CVT1 IVT fluid every 60,000 mi',
    commonSymptoms: 'Stuck in Park (brake switch $18), gear indicator doesn’t match selected gear (neutral safety switch)',
    description:
      'Stitched leatherette-booted console selector with chrome lockout button and illuminated P-R-N-D gate indicator controlling the chain-driven Smartstream IVT.',
    specLabel: 'Smartstream IVT · P / R / N / D',
    actionLabel: (s) => `Shift Gear (Current: ${s.gearPosition})`,
    statusLabel: (s) => `Selected Gear: ${s.gearPosition}`,
    focusCamera: 'cabin-interior',
    requiresDoorsOpen: true,
  },
  'handbrake-lever': {
    id: 'handbrake-lever',
    name: 'Mechanical Parking Brake & Cable',
    category: 'cabin',
    subsystem: 'Rear Drum Emergency Brake',
    oemPartNumber: '59710-H9000',
    estimatedCostOem: '$125 lever · $65 cable',
    estimatedCostAftermarket: '$55 lever · $28 cable',
    laborEstimate: '1.0 hr · DIY Friendly',
    maintenanceInterval: 'Adjust cable tension if lever pulls higher than 7–8 clicks',
    commonSymptoms: 'Car rolls slightly on hills, lever pulls all the way up, rear brake dragging after freezing rain',
    description:
      'Ratcheting center-console handbrake lever with brushed chrome release button linked by dual steel cables to the rear drum brakes.',
    specLabel: 'Dual-Cable Mechanical Lock',
    actionLabel: (s) => (s.handbrakeUp ? 'Release Parking Brake' : 'Engage Parking Brake'),
    statusLabel: (s) => (s.handbrakeUp ? 'Engaged (Up)' : 'Released (Down)'),
    focusCamera: 'cabin-interior',
    requiresDoorsOpen: true,
  },
  glovebox: {
    id: 'glovebox',
    name: 'Passenger Glovebox & Cabin Filter Bay',
    category: 'cabin',
    subsystem: 'Interior Storage & HVAC Access',
    oemPartNumber: '84510-H9000 (filter 97133-F2000)',
    estimatedCostOem: '$185 box · $22 cabin filter',
    estimatedCostAftermarket: '$10 – $15 cabin filter',
    laborEstimate: '0.1 hrs filter · Tool-Free DIY',
    maintenanceInterval: 'Swap cabin air filter behind glovebox every 12k–15k mi',
    commonSymptoms: 'Musty odor from vents, weak airflow, glovebox door drops hard if side damper clip unhooks',
    description:
      'Damped passenger-side storage bin holding the 2020 Hyundai Accent Owner’s Manual and providing tool-free twist-knob access to the cabin air filter.',
    specLabel: 'Damped Hinge · Cabin Filter Behind',
    actionLabel: (s) => (s.gloveboxOpen ? 'Close Glovebox' : 'Open Glovebox'),
    statusLabel: (s) => (s.gloveboxOpen ? 'Open (Manual Visible)' : 'Latched'),
    focusCamera: 'cabin-interior',
    requiresDoorsOpen: true,
  },
  'sun-visors': {
    id: 'sun-visors',
    name: 'Dual Folding Sun Visors',
    category: 'cabin',
    subsystem: 'Headliner & Glare Shield',
    oemPartNumber: '85210-H9000',
    estimatedCostOem: '$95 – $135 each',
    estimatedCostAftermarket: '$38 – $62 each',
    laborEstimate: '0.2 hrs · Easy DIY (2 screws)',
    maintenanceInterval: 'Replace only if hinge loses tension and droops',
    commonSymptoms: 'Visor droops down over bumps, cracked vanity mirror cover, broken plastic retaining clip ($6)',
    description:
      'Cloth-wrapped driver and passenger sun visors with swivel mount rods, ticket clips, and vanity mirror.',
    specLabel: 'Swivel Visors + Vanity Mirror',
    actionLabel: (s) => (s.sunVisorsDown ? 'Fold Visors Up' : 'Fold Visors Down'),
    statusLabel: (s) => (s.sunVisorsDown ? 'Folded Down' : 'Stowed'),
    focusCamera: 'cabin-interior',
    requiresDoorsOpen: true,
  },
  'dome-light': {
    id: 'dome-light',
    name: 'Overhead Map & Dome Light Console',
    category: 'cabin',
    subsystem: 'Interior Cabin Illumination',
    oemPartNumber: '92800-H9000',
    estimatedCostOem: '$115 console · $4 bulb',
    estimatedCostAftermarket: '$12 LED upgrade kit',
    laborEstimate: '0.1 hrs · Easy DIY',
    maintenanceInterval: 'Upgrade stock festoon/194 bulbs to bright white LEDs anytime',
    commonSymptoms: 'Map lens won’t click on/off, flickering bulb when door opens, dim yellow interior lighting',
    description:
      'Roof-mounted map light console with dual press lenses and overhead sunglass holder illuminating the front cockpit.',
    specLabel: 'Dual Map Lamps · Door Sync',
    actionLabel: (s) => (s.domeLightOn ? 'Turn Cabin Light Off' : 'Turn Cabin Light On'),
    statusLabel: (s) => (s.domeLightOn ? 'Illuminated' : 'Off'),
    focusCamera: 'cabin-interior',
    requiresDoorsOpen: true,
  },
  'pedal-cluster': {
    id: 'pedal-cluster',
    name: 'Drive-by-Wire Accelerator & Brake Pedals',
    category: 'cabin',
    subsystem: 'Throttle Position & Brake Switch',
    oemPartNumber: '32700-H9000 (pedal) / 93810-3S700',
    estimatedCostOem: '$145 pedal · $24 brake switch',
    estimatedCostAftermarket: '$68 pedal · $12 brake switch',
    laborEstimate: '0.5 hrs · Easy DIY',
    maintenanceInterval: 'Verify floor mat clips secure so mat never bunches under pedals',
    commonSymptoms: 'Delayed gas response (APP sensor P2122), brake lights stuck on or won’t shift out of Park (brake switch)',
    description:
      'Suspended drive-by-wire accelerator pedal with dual Hall-effect position sensors, wide rubber-tread brake pedal with stop-lamp switch, dead pedal, and OBD-II port overhead.',
    specLabel: 'Electronic Throttle · OBD-II Port',
    actionLabel: (s) =>
      s.engineRunning
        ? s.engineRpmTarget > 2000
          ? 'Return to Idle (780 RPM)'
          : 'Press Accelerator (5,200 RPM)'
        : 'Start Engine & Rev Throttle',
    statusLabel: (s) =>
      s.engineRunning ? `${Math.round(s.engineRpmTarget)} RPM` : 'Engine Off',
    focusCamera: 'cabin-interior',
    requiresDoorsOpen: true,
  },
};

const GEAR_ORDER: ReadonlyArray<VehicleInteractiveState['gearPosition']> = ['P', 'R', 'N', 'D'];
const SCREEN_ORDER: ReadonlyArray<VehicleInteractiveState['infotainmentMode']> = [
  'home',
  'radio',
  'camera',
  'climate',
];

/**
 * Pure deterministic reducer returning the VehicleInteractiveState patch triggered when
 * clicking or actuating any 3D component (bumpers, Stark teardown, engine internals, or cabin).
 */
export function computePartInteractionPatch(
  partId: InteractivePartId,
  state: VehicleInteractiveState,
): Partial<VehicleInteractiveState> {
  switch (partId) {
    case 'front-bumper':
    case 'front-crash-bar':
      return { frontBumperOpen: !state.frontBumperOpen };
    case 'rear-bumper':
      return { rearBumperOpen: !state.rearBumperOpen };
    case 'wheel-brake-assembly': {
      const exploding = state.starkExplode < 0.5;
      return {
        starkExplode: exploding ? 1 : 0,
        frontBumperOpen: exploding,
        rearBumperOpen: exploding,
        hoodOpen: exploding,
        doorsOpen: exploding,
        trunkOpen: exploding,
      };
    }
    case 'valve-cover':
    case 'cylinder-head':
    case 'engine-block-core':
    case 'oil-sump-pan': {
      const exploding = state.engineExplode < 0.5;
      return {
        hoodOpen: true,
        engineCoverRemoved: exploding,
        engineExplode: exploding ? 1 : 0,
      };
    }
    case 'camshafts-timing':
    case 'pistons-rods':
    case 'crankshaft-assembly': {
      const nextRunning = !state.engineRunning;
      return {
        hoodOpen: true,
        engineCoverRemoved: true,
        engineExplode: Math.max(state.engineExplode, 1),
        engineRunning: nextRunning,
        engineRpmTarget: nextRunning ? 1400 : 0,
      };
    }
    case 'engine-cover':
    case 'oil-filler-cap':
      return { engineCoverRemoved: !state.engineCoverRemoved };
    case 'oil-dipstick':
      return { oilDipstickPulled: !state.oilDipstickPulled };
    case 'fuse-relay-box':
      return { fuseBoxOpen: !state.fuseBoxOpen };
    case 'air-filter-box':
      return { airboxOpen: !state.airboxOpen };
    case 'battery-12v':
      return { batteryCoverOpen: !state.batteryCoverOpen };
    case 'coolant-reservoir':
      return { coolantCapOpen: !state.coolantCapOpen };
    case 'serpentine-belt':
    case 'ignition-coils':
    case 'radiator-assembly':
    case 'ignition-start': {
      const nextRunning = !state.engineRunning;
      return {
        engineRunning: nextRunning,
        engineRpmTarget: nextRunning ? 780 : 0,
      };
    }
    case 'fuel-rail':
    case 'ecu-module':
    case 'gauge-cluster':
    case 'pedal-cluster': {
      if (!state.engineRunning) {
        return { engineRunning: true, engineRpmTarget: 3400 };
      }
      const nextRpm = state.engineRpmTarget > 2000 ? 780 : 5200;
      return { engineRpmTarget: nextRpm };
    }
    case 'brake-booster':
      return { headlightsOn: !state.headlightsOn };
    case 'washer-reservoir':
    case 'steering-wheel':
      return { wiperActive: !state.wiperActive };
    case 'infotainment-screen': {
      const idx = SCREEN_ORDER.indexOf(state.infotainmentMode);
      const nextMode = SCREEN_ORDER[(idx + 1) % SCREEN_ORDER.length];
      return { infotainmentMode: nextMode };
    }
    case 'climate-controls':
      return { infotainmentMode: 'climate' };
    case 'gear-shifter': {
      const idx = GEAR_ORDER.indexOf(state.gearPosition);
      const nextGear = GEAR_ORDER[(idx + 1) % GEAR_ORDER.length];
      return {
        gearPosition: nextGear,
        infotainmentMode: nextGear === 'R' ? 'camera' : state.infotainmentMode,
      };
    }
    case 'handbrake-lever':
      return { handbrakeUp: !state.handbrakeUp };
    case 'glovebox':
      return { gloveboxOpen: !state.gloveboxOpen };
    case 'sun-visors':
      return { sunVisorsDown: !state.sunVisorsDown };
    case 'dome-light':
      return { domeLightOn: !state.domeLightOn };
    default:
      return {};
  }
}

export function getInteractivePartsByCategory(
  category: InteractivePartCategory,
): InteractivePartSpec[] {
  return Object.values(INTERACTIVE_PARTS_CATALOG).filter((p) => p.category === category);
}

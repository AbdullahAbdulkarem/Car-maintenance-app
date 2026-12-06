# 2020 Hyundai Accent SE — Interactive 3D Studio

An interactive, procedural Three.js + React 3D automotive studio modeling the **2020 Hyundai Accent Standard Edition (SE)** inside and out — including a sculpted Class-A exterior body, a hyper-detailed **1.6L Smartstream G1.6 engine bay**, and a fully interactive **SE cabin cockpit**.

## Highlights

- **Class-A Parametric Exterior**: Seamless body flanks, cascading grille with 3D Hyundai emblem, swept multi-reflector headlamps, wrap-around taillamps with working reverse lamps, 15-inch 5-twin-spoke wheel covers (`185/65R15`), and factory 2020 SE exterior paint finishes.
- **Interactive 1.6L Smartstream G1.6 Engine Bay (14 Clickable Subsystems)**:
  - Removable acoustic engine cover revealing the cast-aluminum valve cover, 4 coil-on-plug ignition packs (with 1-3-4-2 firing pulse), and brushed stainless Dual-Port Injection (DPI) fuel rail with braided supply hose.
  - Animated serpentine belt, crankshaft/alternator/water-pump/A/C pulleys, and 7-blade electric radiator fan with live RPM revving.
  - Pullable yellow oil dipstick, hinged fuse & relay box (12 color-coded fuses & 5 relays), unlatchable air filter box with pleated filter element, 12V AGM battery with hinged red positive terminal boot, twist-off coolant reservoir cap, vacuum brake booster & 6-line steel ABS modulator, and dual-connector Bosch ECU wiring looms.
- **Interactive Cabin Interior (11 Clickable Subsystems)**:
  - Live backlit analog instrument cluster with physical 3D tachometer & speedometer needles driven by engine RPM and wheel speed.
  - Interactive 5-inch center touchscreen cycling `Home`, `Radio`, `Rearview Camera` (auto-activates in `R` with parking guidelines), and `Climate`.
  - Turning flip-key ignition cylinder, tilting `P / R / N / D` shifter, mechanical handbrake, tri-dial HVAC controls, recessed USB charging cable & smartphone tray, hinged glovebox with Owner's Manual, drive-by-wire accelerator pedal, folding sun visors with vanity mirror, overhead dome light, and outward-opening front doors.
- **Direct 3D Inspection**: Hover tooltips and click-to-actuate raycasting on all 25 engine & cabin components, paired with a floating Component Inspector Card and close-up orbit/zoom/pan controls.
- **Studio Drawers**: Studio Photo generator, guided Audio Tour, and Accent SE Product Specialist chat (via server-side API routes).

## Local Development

### Prerequisites
- Node.js 20+
- npm

### Setup
```bash
npm install
cp .env.example .env
# Add your GEMINI_API_KEY in .env for the Studio Photo, Audio Guide, and Specialist features
```

### Scripts
- `npm run dev` — Start the Express + Vite development server on `http://localhost:3000`
- `npm run build` — Production frontend build (`dist/`)
- `npm run lint` — TypeScript type check (`tsc --noEmit`)
- `npx tsx --test src/domain/studioLogic.test.ts` — Run unit tests for vehicle geometry, interactive part catalog, state reducers, and API validators

## Tech Stack
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Three.js, Lucide Icons
- **Backend**: Express (`server.ts`), `@google/genai`

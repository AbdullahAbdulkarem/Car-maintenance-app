import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_VEHICLE_STATE } from './accentSpecs';
import {
  computeNormalizedModelScale,
  computeStarkExplodeVector,
  formatCustomMeshName,
  matchCustomMeshToAccentPart,
} from './customModelLogic';
import {
  computePartInteractionPatch,
  getInteractivePartsByCategory,
  INTERACTIVE_PARTS_CATALOG,
} from './interactiveComponents';
import {
  HardwareProbeInput,
  isWeakOrMobileHardware,
  resolvePerformanceProfile,
} from './performanceProfile';
import {
  ACCENT_BODY_STATIONS,
  ACCENT_DIMENSIONS,
  buildStudioPhotoPrompt,
  clampSteerAngle,
  dampValue,
  evaluateWheelArchOffset,
  formatVehicleSummary,
  getExteriorFinish,
  validateChatRequest,
  validateImageRequest,
  validateTtsRequest,
} from './studioLogic';

test('body stations span full 2020 Hyundai Accent length monotonically', () => {
  assert.ok(ACCENT_BODY_STATIONS.length >= 12);
  for (let i = 1; i < ACCENT_BODY_STATIONS.length; i++) {
    assert.ok(
      ACCENT_BODY_STATIONS[i].z > ACCENT_BODY_STATIONS[i - 1].z,
      `Station ${i} Z must strictly increase`,
    );
  }
  const span =
    ACCENT_BODY_STATIONS[ACCENT_BODY_STATIONS.length - 1].z - ACCENT_BODY_STATIONS[0].z;
  assert.ok(Math.abs(span - ACCENT_DIMENSIONS.length) < 0.05);
});

test('wheel arch offset peaks at axle centers and drops to zero away from arches', () => {
  const atFrontAxle = evaluateWheelArchOffset(ACCENT_DIMENSIONS.frontAxleZ);
  const atRearAxle = evaluateWheelArchOffset(ACCENT_DIMENSIONS.rearAxleZ);
  const midDoor = evaluateWheelArchOffset(0);

  assert.ok(atFrontAxle > 0.4);
  assert.ok(atRearAxle > 0.4);
  assert.equal(midDoor, 0);
});

test('steering clamp and exponential damping respect physical bounds', () => {
  assert.equal(clampSteerAngle(45), 28);
  assert.equal(clampSteerAngle(-60), -28);
  assert.equal(clampSteerAngle(Number.NaN), 0);

  const mid = dampValue(0, 1, 10, 0.05);
  assert.ok(mid > 0.3 && mid < 0.5);
  assert.equal(dampValue(1, 1, 10, 0.016), 1);
});

test('studio photo prompt embeds active paint code and lighting state', () => {
  const prompt = buildStudioPhotoPrompt('Seoul showroom at dawn', {
    ...INITIAL_VEHICLE_STATE,
    paintId: 'admiral-blue',
    headlightsOn: true,
  });
  assert.match(prompt, /Admiral Blue \(YT3\)/);
  assert.match(prompt, /2020 Hyundai Accent Standard Edition/);
  assert.match(prompt, /Seoul showroom at dawn/);
  assert.match(prompt, /illuminated warm halogen headlamps/);
});

test('vehicle summary reflects open panels and finish', () => {
  const summary = formatVehicleSummary({
    ...INITIAL_VEHICLE_STATE,
    paintId: 'pomegranate-red',
    hoodOpen: true,
    doorsOpen: true,
  });
  assert.match(summary, /Pomegranate Red \(PR2\)/);
  assert.match(summary, /front doors open, hood open/);
  assert.equal(getExteriorFinish('unknown-color').id, 'frost-white-pearl');
});

test('API validators enforce required fields and allowed model/size enums', () => {
  assert.equal(validateChatRequest({ message: '   ' }).ok, false);
  const chatOk = validateChatRequest({
    message: 'What MPG does the 2020 Accent SE get?',
    model: 'gemini-3.1-flash-lite',
    history: [{ role: 'user', text: 'Hi' }],
  });
  assert.equal(chatOk.ok, true);
  if (chatOk.ok) {
    assert.equal(chatOk.value.model, 'gemini-3.1-flash-lite');
    assert.equal(chatOk.value.history.length, 1);
  }

  assert.equal(validateTtsRequest({ text: '' }).ok, false);
  const ttsOk = validateTtsRequest({ text: 'Welcome to the Accent SE.', voiceName: 'Puck' });
  assert.equal(ttsOk.ok, true);

  assert.equal(validateImageRequest({ prompt: 'Test', imageSize: '8K' }).ok, false);
  assert.equal(validateImageRequest({ prompt: '', imageSize: '2K' }).ok, false);
  const imgOk = validateImageRequest({
    prompt: 'Studio render',
    imageSize: '4K',
    aspectRatio: '16:9',
  });
  assert.equal(imgOk.ok, true);
  if (imgOk.ok) {
    assert.equal(imgOk.value.imageSize, '4K');
  }
});

test('interactive catalog exposes all 36 exterior, engine, internal, and cabin components with OEM cost metadata and valid reducers', () => {
  const exteriorParts = getInteractivePartsByCategory('exterior');
  const engineParts = getInteractivePartsByCategory('engine');
  const engineInternalParts = getInteractivePartsByCategory('engine-internal');
  const cabinParts = getInteractivePartsByCategory('cabin');

  assert.equal(exteriorParts.length, 4);
  assert.equal(engineParts.length, 14);
  assert.equal(engineInternalParts.length, 7);
  assert.equal(cabinParts.length, 11);
  assert.equal(Object.keys(INTERACTIVE_PARTS_CATALOG).length, 36);

  for (const part of Object.values(INTERACTIVE_PARTS_CATALOG)) {
    assert.ok(part.name.length > 3, `Missing name on ${part.id}`);
    assert.ok(part.oemPartNumber.length >= 5, `Missing OEM part number on ${part.id}`);
    assert.match(part.estimatedCostOem, /\$/, `Missing OEM cost on ${part.id}`);
    assert.match(part.estimatedCostAftermarket, /\$/, `Missing aftermarket cost on ${part.id}`);
    assert.ok(part.laborEstimate.length > 3, `Missing labor estimate on ${part.id}`);
    assert.ok(part.commonSymptoms.length > 8, `Missing common symptoms on ${part.id}`);
    assert.ok(part.actionLabel(INITIAL_VEHICLE_STATE).length > 3);
    assert.ok(part.statusLabel(INITIAL_VEHICLE_STATE).length > 1);
  }

  // Bumper detach & Stark full-car explode
  assert.equal(computePartInteractionPatch('front-bumper', INITIAL_VEHICLE_STATE).frontBumperOpen, true);
  assert.equal(computePartInteractionPatch('front-crash-bar', INITIAL_VEHICLE_STATE).frontBumperOpen, true);
  assert.equal(computePartInteractionPatch('rear-bumper', INITIAL_VEHICLE_STATE).rearBumperOpen, true);
  assert.equal(computePartInteractionPatch('wheel-brake-assembly', INITIAL_VEHICLE_STATE).starkExplode, 1);

  // Engine internal teardown & live reciprocating motion
  const explodedEngine = computePartInteractionPatch('engine-block-core', INITIAL_VEHICLE_STATE);
  assert.equal(explodedEngine.engineExplode, 1);
  assert.equal(explodedEngine.hoodOpen, true);
  assert.equal(explodedEngine.engineCoverRemoved, true);

  const runningPistons = computePartInteractionPatch('pistons-rods', INITIAL_VEHICLE_STATE);
  assert.equal(runningPistons.engineExplode, 1);
  assert.equal(runningPistons.engineRunning, true);

  const runningCams = computePartInteractionPatch('camshafts-timing', INITIAL_VEHICLE_STATE);
  assert.equal(runningCams.engineExplode, 1);
  assert.equal(runningCams.engineRunning, true);

  // Engine cover, dipstick, fuse box, airbox, battery cover, coolant cap
  assert.equal(computePartInteractionPatch('engine-cover', INITIAL_VEHICLE_STATE).engineCoverRemoved, true);
  assert.equal(computePartInteractionPatch('oil-dipstick', INITIAL_VEHICLE_STATE).oilDipstickPulled, true);
  assert.equal(computePartInteractionPatch('fuse-relay-box', INITIAL_VEHICLE_STATE).fuseBoxOpen, true);
  assert.equal(computePartInteractionPatch('air-filter-box', INITIAL_VEHICLE_STATE).airboxOpen, true);
  assert.equal(computePartInteractionPatch('battery-12v', INITIAL_VEHICLE_STATE).batteryCoverOpen, true);
  assert.equal(computePartInteractionPatch('coolant-reservoir', INITIAL_VEHICLE_STATE).coolantCapOpen, true);

  // Starting & revving engine
  const started = {
    ...INITIAL_VEHICLE_STATE,
    ...computePartInteractionPatch('ignition-start', INITIAL_VEHICLE_STATE),
  };
  assert.equal(started.engineRunning, true);
  assert.equal(started.engineRpmTarget, 780);

  const revved = {
    ...started,
    ...computePartInteractionPatch('pedal-cluster', started),
  };
  assert.equal(revved.engineRpmTarget, 5200);

  // Shifting from P -> R auto-activates rearview camera on 5-inch touchscreen
  const inReverse = computePartInteractionPatch('gear-shifter', INITIAL_VEHICLE_STATE);
  assert.equal(inReverse.gearPosition, 'R');
  assert.equal(inReverse.infotainmentMode, 'camera');

  // Cabin storage, visors, dome light & handbrake
  assert.equal(computePartInteractionPatch('glovebox', INITIAL_VEHICLE_STATE).gloveboxOpen, true);
  assert.equal(computePartInteractionPatch('sun-visors', INITIAL_VEHICLE_STATE).sunVisorsDown, true);
  assert.equal(
    computePartInteractionPatch('dome-light', INITIAL_VEHICLE_STATE).domeLightOn,
    !INITIAL_VEHICLE_STATE.domeLightOn,
  );
  assert.equal(computePartInteractionPatch('handbrake-lever', INITIAL_VEHICLE_STATE).handbrakeUp, false);
});

test('performance profile auto-detects weak Android hardware and enforces low-GPU Fast tier budgets', () => {
  const weakAndroid: HardwareProbeInput = {
    isSoftwareGl: false,
    gpuRenderer: 'Mali-G52 MC2',
    userAgent: 'Mozilla/5.0 (Linux; Android 12; SM-A135U) AppleWebKit/537.36 Mobile Safari/537.36',
    coarsePointer: true,
    hardwareConcurrency: 4,
    deviceMemoryGb: 3,
    devicePixelRatio: 2.75,
    viewportWidth: 390,
  };

  const budgetAdreno: HardwareProbeInput = {
    ...weakAndroid,
    gpuRenderer: 'Adreno (TM) 610',
    hardwareConcurrency: 8,
    deviceMemoryGb: 4,
  };

  const desktopGpu: HardwareProbeInput = {
    isSoftwareGl: false,
    gpuRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4080 Direct3D11)',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0.0.0',
    coarsePointer: false,
    hardwareConcurrency: 16,
    deviceMemoryGb: 16,
    devicePixelRatio: 2,
    viewportWidth: 1440,
  };

  const softwareGl: HardwareProbeInput = {
    ...desktopGpu,
    isSoftwareGl: true,
    gpuRenderer: 'Google SwiftShader',
  };

  assert.equal(isWeakOrMobileHardware(weakAndroid), true);
  assert.equal(isWeakOrMobileHardware(budgetAdreno), true);
  assert.equal(isWeakOrMobileHardware(desktopGpu), false);

  // Weak Android in 'auto' resolves to 'fast' with strict mobile GPU budget
  const androidAuto = resolvePerformanceProfile('auto', weakAndroid);
  assert.equal(androidAuto.tier, 'fast');
  assert.ok(androidAuto.pixelRatio <= 1.0);
  assert.equal(androidAuto.antialias, false);
  assert.equal(androidAuto.shadows, false);
  assert.equal(androidAuto.transmission, false);
  assert.equal(androidAuto.rectAreaLights, false);
  assert.equal(androidAuto.cabinPointLights, false);
  assert.equal(androidAuto.idleHoverBob, false);
  assert.equal(androidAuto.textureScale, 0.5);
  assert.equal(androidAuto.minFrameIntervalMs, 32);

  // Emergency watchdog scale down drops pixel ratio cleanly without crashing below 0.65
  const androidEmergency = resolvePerformanceProfile('fast', weakAndroid, 0.72);
  assert.equal(androidEmergency.pixelRatio, 0.72);
  const androidClamped = resolvePerformanceProfile('fast', weakAndroid, 0.3);
  assert.equal(androidClamped.pixelRatio, 0.65);

  // Desktop in 'auto' resolves to 'balanced', and explicit 'ultra' enables all visual effects
  const desktopAuto = resolvePerformanceProfile('auto', desktopGpu);
  assert.equal(desktopAuto.tier, 'balanced');
  assert.equal(desktopAuto.shadows, true);
  assert.equal(desktopAuto.transmission, false);
  assert.equal(desktopAuto.rectAreaLights, true);

  const desktopUltra = resolvePerformanceProfile('ultra', desktopGpu);
  assert.equal(desktopUltra.tier, 'ultra');
  assert.equal(desktopUltra.transmission, true);
  assert.equal(desktopUltra.softShadows, true);
  assert.equal(desktopUltra.idleHoverBob, true);

  // Software WebGL always enforces safe non-shadow, non-transmission budget even if Ultra requested
  const swProfile = resolvePerformanceProfile('ultra', softwareGl);
  assert.equal(swProfile.tier, 'fast');
  assert.equal(swProfile.shadows, false);
  assert.equal(swProfile.transmission, false);
});

test('custom GLB model logic formats mesh names, matches OEM parts, normalizes scale, and computes radial explode vectors', () => {
  assert.equal(formatCustomMeshName('front_bumper_001.002', 0), 'Front Bumper 001');
  assert.equal(formatCustomMeshName('PistonHead_Cyl1', 2), 'Piston Head Cyl1');
  assert.equal(formatCustomMeshName('Mesh_01', 4), 'Component 5');

  assert.equal(matchCustomMeshToAccentPart('Front_Bumper_Fascia'), 'front-bumper');
  assert.equal(matchCustomMeshToAccentPart('Forged_Piston_Set'), 'pistons-rods');
  assert.equal(matchCustomMeshToAccentPart('DOHC_Camshaft_Intake'), 'camshafts-timing');
  assert.equal(matchCustomMeshToAccentPart('Wheel_FL_Alloy'), 'wheel-brake-assembly');
  assert.equal(matchCustomMeshToAccentPart('Custom_Roof_Spoiler'), null);

  // Full sedan dimensions (4385mm x 1450mm x 1729mm in mm) normalize to ~4.385m studio length
  const sedanScale = computeNormalizedModelScale({ x: 1729, y: 1450, z: 4385 });
  assert.ok(Math.abs(sedanScale - 0.001) < 0.0001);

  // Compact standalone engine assembly normalizes to ~1.95m studio showcase size
  const engineScale = computeNormalizedModelScale({ x: 0.7, y: 0.65, z: 0.8 });
  assert.ok(engineScale > 2.3 && engineScale < 2.6);

  // Explode vectors move outward from centroid and never push below floor (positive yLift)
  const frontVec = computeStarkExplodeVector(
    { x: 0, y: 0.5, z: 2.0 },
    { x: 0, y: 0.6, z: 0 },
    2.2,
    0,
    12,
  );
  assert.ok(frontVec.z > 0.8);
  assert.ok(frontVec.y >= 0.18);

  const centerVec = computeStarkExplodeVector(
    { x: 0, y: 0.6, z: 0 },
    { x: 0, y: 0.6, z: 0 },
    2.2,
    3,
    12,
  );
  assert.ok(Math.hypot(centerVec.x, centerVec.y, centerVec.z) > 0.5);
});



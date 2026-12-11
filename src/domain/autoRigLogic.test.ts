import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampEngineBayOffset,
  classifyVehicleMeshRole,
  detectVehicleOrientation,
  normalizeYawDeg,
} from './autoRigLogic';

test('detectVehicleOrientation recognizes cars along Z and auto-rotates X-aligned cars by 90 deg', () => {
  const zCar = detectVehicleOrientation({ x: 1.73, y: 1.45, z: 4.385 });
  assert.equal(zCar.isVehicle, true);
  assert.equal(zCar.autoYawDeg, 0);

  const xCar = detectVehicleOrientation({ x: 4.385, y: 1.45, z: 1.73 });
  assert.equal(xCar.isVehicle, true);
  assert.equal(xCar.autoYawDeg, 90);

  const standaloneEngine = detectVehicleOrientation({ x: 0.72, y: 0.68, z: 0.85 });
  assert.equal(standaloneEngine.isVehicle, false);
  assert.equal(standaloneEngine.autoYawDeg, 0);
});

test('classifyVehicleMeshRole auto-detects named and unnamed corner wheels, hood, doors, trunk, bumpers, paint, and lights', () => {
  assert.equal(
    classifyVehicleMeshRole({
      rawName: 'Bonnet_Panel_01',
      materialName: 'CarPaint_Silver',
      normCenter: { x: 0, y: 0.62, z: 0.65 },
      normSize: { x: 0.74, y: 0.14, z: 0.30 },
    }),
    'hood',
  );

  assert.equal(
    classifyVehicleMeshRole({
      rawName: 'Door_FL',
      materialName: 'CarPaint_Silver',
      normCenter: { x: 0.85, y: 0.5, z: 0.12 },
      normSize: { x: 0.12, y: 0.52, z: 0.25 },
    }),
    'door-fl',
  );

  assert.equal(
    classifyVehicleMeshRole({
      rawName: 'Trunk_Lid',
      materialName: 'CarPaint_Silver',
      normCenter: { x: 0, y: 0.65, z: -0.82 },
      normSize: { x: 0.68, y: 0.22, z: 0.18 },
    }),
    'trunk',
  );

  // Generic Sketchfab unnamed corner wheel detected purely by 3D bounding-box quadrant heuristics
  assert.equal(
    classifyVehicleMeshRole({
      rawName: 'Object_27',
      materialName: 'Material_004',
      normCenter: { x: -0.78, y: 0.21, z: 0.62 },
      normSize: { x: 0.15, y: 0.42, z: 0.16 },
    }),
    'wheel-fr',
  );

  assert.equal(
    classifyVehicleMeshRole({
      rawName: 'Front_Bumper_Assembly',
      materialName: 'CarPaint',
      normCenter: { x: 0, y: 0.32, z: 0.92 },
      normSize: { x: 0.92, y: 0.34, z: 0.16 },
    }),
    'front-bumper',
  );

  assert.equal(
    classifyVehicleMeshRole({
      rawName: 'Headlight_Reflector_L',
      materialName: 'Lamp_Glow',
      normCenter: { x: 0.65, y: 0.52, z: 0.85 },
      normSize: { x: 0.18, y: 0.10, z: 0.12 },
    }),
    'headlight',
  );

  assert.equal(
    classifyVehicleMeshRole({
      rawName: 'BodyShell_Main',
      materialName: 'CarPaint_MainBody',
      normCenter: { x: 0, y: 0.5, z: 0 },
      normSize: { x: 0.98, y: 0.82, z: 0.96 },
    }),
    'paint-body',
  );
});

test('normalizeYawDeg and clampEngineBayOffset keep user calibration safe and bounded', () => {
  assert.equal(normalizeYawDeg(-90), 270);
  assert.equal(normalizeYawDeg(450), 90);
  assert.equal(normalizeYawDeg(180), 180);

  const clamped = clampEngineBayOffset({ x: 2.5, y: -9, z: 0.12345, scale: 3.2 });
  assert.deepEqual(clamped, { x: 0.35, y: -0.35, z: 0.123, scale: 1.35 });
});

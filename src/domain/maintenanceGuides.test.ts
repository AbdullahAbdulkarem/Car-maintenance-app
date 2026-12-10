import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeServiceIntervalStatus,
  findGuideForPart,
  MAINTENANCE_GUIDES,
} from './maintenanceGuides.ts';
import type { ServiceLogEntry } from './maintenanceGuides.ts';

test('MAINTENANCE_GUIDES defines 5 valid 2020 Hyundai Accent SE walkthroughs', () => {
  assert.equal(MAINTENANCE_GUIDES.length, 5);
  for (const guide of MAINTENANCE_GUIDES) {
    assert.ok(guide.id.length > 0);
    assert.ok(guide.title.length > 0);
    assert.ok(guide.intervalMiles >= 5000);
    assert.ok(guide.steps.length >= 2, `${guide.id} should have at least 2 steps`);
    for (const step of guide.steps) {
      assert.ok(step.title.length > 0);
      assert.ok(step.instruction.length > 10);
      assert.ok(step.tools.length > 0);
    }
  }
});

test('findGuideForPart maps oil, air filter, spark plug, battery, and coolant parts to guides', () => {
  assert.equal(findGuideForPart('oil-dipstick')?.id, 'oil-filter-change');
  assert.equal(findGuideForPart('air-filter-box')?.id, 'engine-air-filter');
  assert.equal(findGuideForPart('valve-cover')?.id, 'spark-plugs-coils');
  assert.equal(findGuideForPart('battery-12v')?.id, 'battery-service');
  assert.equal(findGuideForPart('coolant-reservoir')?.id, 'coolant-brake-check');
});

test('computeServiceIntervalStatus reports unlogged, ok, due-soon, and overdue accurately', () => {
  const oilGuide = MAINTENANCE_GUIDES.find((g) => g.id === 'oil-filter-change')!;

  const unlogged = computeServiceIntervalStatus(oilGuide, 48500, []);
  assert.equal(unlogged.status, 'unlogged');
  assert.equal(unlogged.statusText, 'Not Logged');

  const logOk: ServiceLogEntry[] = [
    {
      id: '1',
      guideId: oilGuide.id,
      serviceName: oilGuide.title,
      dateIso: '2026-10-01',
      mileage: 47000,
      notes: '0W-20 synthetic',
    },
  ];
  const ok = computeServiceIntervalStatus(oilGuide, 48500, logOk);
  assert.equal(ok.status, 'ok');
  assert.ok(ok.statusText.startsWith('OK'));
  assert.equal(ok.milesRemaining, 6000);

  const dueSoon = computeServiceIntervalStatus(oilGuide, 54000, logOk);
  assert.equal(dueSoon.status, 'due-soon');
  assert.ok(dueSoon.statusText.includes('Due in'));
  assert.equal(dueSoon.milesRemaining, 500);

  const overdue = computeServiceIntervalStatus(oilGuide, 55200, logOk);
  assert.equal(overdue.status, 'overdue');
  assert.ok(overdue.statusText.includes('Overdue'));
  assert.equal(overdue.milesRemaining, -700);
});

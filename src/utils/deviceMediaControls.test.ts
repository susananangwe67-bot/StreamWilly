import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  computeBrightnessOverlayOpacity,
  normalizePercentToUnit,
  normalizeUnitToPercent,
} from './deviceMediaControls';

test('volume/brightness unit and percent conversions clamp cleanly', () => {
  assert.equal(normalizePercentToUnit(0), 0);
  assert.equal(normalizePercentToUnit(70), 0.7);
  assert.equal(normalizePercentToUnit(150), 1);
  assert.equal(normalizeUnitToPercent(0.8), 80);
  assert.equal(normalizeUnitToPercent(65), 65);
  assert.equal(normalizeUnitToPercent(-5), 0);
});

test('computeBrightnessOverlayOpacity dims genuinely from 100% down to 0%', () => {
  assert.equal(computeBrightnessOverlayOpacity(100), 0);
  assert.ok(computeBrightnessOverlayOpacity(50) > 0.4);
  assert.ok(computeBrightnessOverlayOpacity(10) > 0.75);
  assert.equal(computeBrightnessOverlayOpacity(0), 0.9);
});

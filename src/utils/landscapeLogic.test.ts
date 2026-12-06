import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialLandscapeState,
  isLandscapeActive,
  isMobileLandscapeViewport,
  needsCssRotationTransform,
  reduceExitFullscreen,
  reduceLockToggle,
  reduceOrientationChange,
  reduceRotateClick,
} from './landscapeLogic';

test('detects mobile landscape vs desktop and portrait viewports', () => {
  assert.equal(isMobileLandscapeViewport(390, 844), false);
  assert.equal(isMobileLandscapeViewport(844, 390), true);
  assert.equal(isMobileLandscapeViewport(1440, 900), false);
});

test('Rotate button forces landscape in portrait and applies CSS rotation transform', () => {
  let state = createInitialLandscapeState(390, 844);
  assert.equal(isLandscapeActive(state), false);

  state = reduceRotateClick(state);
  assert.equal(isLandscapeActive(state), true);
  assert.equal(needsCssRotationTransform(state, 390, 844), true);
  assert.equal(needsCssRotationTransform(state, 844, 390), false);
});

test('Auto-enters fullscreen landscape when rotating to landscape and returns to portrait when unlocked', () => {
  let state = createInitialLandscapeState(390, 844);
  state = reduceOrientationChange(state, 844, 390);
  assert.equal(isLandscapeActive(state), true);

  state = reduceOrientationChange(state, 390, 844);
  assert.equal(isLandscapeActive(state), false);
});

test('Lock button keeps video in landscape even if phone moves back to portrait', () => {
  let state = createInitialLandscapeState(390, 844);
  state = reduceOrientationChange(state, 844, 390);
  state = reduceLockToggle(state);
  assert.equal(state.rotationLocked, true);

  // Rotate phone back to portrait -> stays in landscape
  state = reduceOrientationChange(state, 390, 844);
  assert.equal(isLandscapeActive(state), true);
  assert.equal(needsCssRotationTransform(state, 390, 844), true);

  // Exit fullscreen clears lock and returns to portrait small player
  state = reduceExitFullscreen(state);
  assert.equal(isLandscapeActive(state), false);
  assert.equal(state.rotationLocked, false);
});

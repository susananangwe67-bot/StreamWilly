import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_HIDE_CONTROLS_MS,
  applyVerticalSwipeGesture,
  computeVerticalSwipeUpDelta,
  evaluateDoubleTapSeek,
  mapPointerToStageCoords,
} from './playerGestures';

test('auto-hide delay is strictly 3000ms (3 seconds)', () => {
  assert.equal(AUTO_HIDE_CONTROLS_MS, 3000);
});

test('double-tap left seeks -10s and double-tap right seeks +10s', () => {
  assert.equal(evaluateDoubleTapSeek('left'), -10);
  assert.equal(evaluateDoubleTapSeek('right'), 10);
});

test('normal landscape pointer mapping detects left vs right halves', () => {
  const rect = { left: 0, top: 0, width: 844, height: 390 };
  const leftPt = mapPointerToStageCoords({
    clientX: 150,
    clientY: 200,
    rect,
    cssRotated: false,
  });
  const rightPt = mapPointerToStageCoords({
    clientX: 700,
    clientY: 200,
    rect,
    cssRotated: false,
  });
  assert.equal(leftPt.side, 'left');
  assert.equal(rightPt.side, 'right');
});

test('CSS-rotated landscape maps top screen to left video half and bottom screen to right video half', () => {
  const rect = { left: 0, top: 0, width: 390, height: 844 };
  const leftPt = mapPointerToStageCoords({
    clientX: 200,
    clientY: 160,
    rect,
    cssRotated: true,
  });
  const rightPt = mapPointerToStageCoords({
    clientX: 200,
    clientY: 700,
    rect,
    cssRotated: true,
  });
  assert.equal(leftPt.side, 'left');
  assert.equal(rightPt.side, 'right');
});

test('swiping UP/DOWN on right adjusts Volume; swiping UP/DOWN on left adjusts Brightness', () => {
  const upDelta = computeVerticalSwipeUpDelta({
    deltaClientX: 0,
    deltaClientY: -120,
    cssRotated: false,
  });
  assert.equal(upDelta, 120);

  const volUp = applyVerticalSwipeGesture({
    side: 'right',
    swipeUpPixels: upDelta,
    startBrightness: 100,
    startVolume: 50,
    stageHeight: 390,
  });
  assert.equal(volUp.target, 'volume');
  assert.ok(volUp.nextVolume > 50);
  assert.equal(volUp.nextBrightness, 100);

  const brightDown = applyVerticalSwipeGesture({
    side: 'left',
    swipeUpPixels: -120,
    startBrightness: 100,
    startVolume: 50,
    stageHeight: 390,
  });
  assert.equal(brightDown.target, 'brightness');
  assert.ok(brightDown.nextBrightness < 100);
  assert.equal(brightDown.nextVolume, 50);
});

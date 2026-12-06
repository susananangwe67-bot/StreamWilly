import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkContentSafety,
  formatReelClock,
  shouldAutoHideReel,
  validateReelDuration,
} from './safetyFilter';

test('checkContentSafety allows clean movie and reel captions', () => {
  assert.deepEqual(
    checkContentSafety([
      'Night drive across Nairobi!',
      '#cinema #nollywood #classics',
      'Behind the scenes stunt training',
    ]),
    { safe: true }
  );
});

test('checkContentSafety blocks sexual, nudity, hate, and insult terms in caption/hashtags/title', () => {
  const bad1 = checkContentSafety(['Check out this nude clip', '#cinema']);
  assert.equal(bad1.safe, false);

  const bad2 = checkContentSafety(['Great dance', '#porn #hot', 'clean title']);
  assert.equal(bad2.safe, false);

  const bad3 = checkContentSafety(['Clean caption', 'you are an asshole']);
  assert.equal(bad3.safe, false);

  const bad4 = checkContentSafety(['Clean', 's3x scenes']);
  assert.equal(bad4.safe, false);
});

test('validateReelDuration enforces 5-minute (300s) limit and flags Long Reels > 1m', () => {
  const shortReel = validateReelDuration(45);
  assert.equal(shortReel.valid, true);
  assert.equal(shortReel.isLongReel, false);

  const longReel = validateReelDuration(272);
  assert.equal(longReel.valid, true);
  assert.equal(longReel.isLongReel, true);

  const exactLimit = validateReelDuration(300);
  assert.equal(exactLimit.valid, true);

  const tooLong = validateReelDuration(301);
  assert.equal(tooLong.valid, false);
  assert.equal(tooLong.error, 'Reel too long. Max is 5 minutes. Please trim your video.');
});

test('shouldAutoHideReel hides reel once 3 reports are reached', () => {
  assert.equal(shouldAutoHideReel(0), false);
  assert.equal(shouldAutoHideReel(2), false);
  assert.equal(shouldAutoHideReel(3), true);
  assert.equal(shouldAutoHideReel(4), true);
});

test('formatReelClock renders m:ss timestamps cleanly', () => {
  assert.equal(formatReelClock(0), '0:00');
  assert.equal(formatReelClock(272), '4:32');
  assert.equal(formatReelClock(300), '5:00');
});

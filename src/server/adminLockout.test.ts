import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_LOCKOUT_DURATION_MS,
  AdminLockoutTracker,
  MAX_ADMIN_FAILED_ATTEMPTS,
} from './adminLockout';

test('AdminLockoutTracker locks for 5 minutes after 3 wrong password attempts', () => {
  const tracker = new AdminLockoutTracker();
  const key = '127.0.0.1';
  const t0 = 1_700_000_000_000;

  assert.equal(MAX_ADMIN_FAILED_ATTEMPTS, 3);
  assert.equal(ADMIN_LOCKOUT_DURATION_MS, 5 * 60 * 1000);

  const a1 = tracker.recordFailure(key, t0);
  assert.equal(a1.locked, false);
  assert.equal(a1.failedAttempts, 1);
  assert.equal(a1.remainingAttempts, 2);

  const a2 = tracker.recordFailure(key, t0 + 1000);
  assert.equal(a2.locked, false);
  assert.equal(a2.failedAttempts, 2);
  assert.equal(a2.remainingAttempts, 1);

  const a3 = tracker.recordFailure(key, t0 + 2000);
  assert.equal(a3.locked, true);
  assert.equal(a3.remainingAttempts, 0);
  assert.equal(a3.remainingSeconds, 300);

  // Remains locked during 5-minute window
  const mid = tracker.getStatus(key, t0 + 2000 + 60_000);
  assert.equal(mid.locked, true);
  assert.equal(mid.remainingSeconds, 240);

  // Unlocks automatically after 5 minutes
  const after = tracker.getStatus(key, t0 + 2000 + ADMIN_LOCKOUT_DURATION_MS);
  assert.equal(after.locked, false);
  assert.equal(after.failedAttempts, 0);
  assert.equal(after.remainingAttempts, 3);
});

test('AdminLockoutTracker clears failed attempts after successful sign-in', () => {
  const tracker = new AdminLockoutTracker();
  const key = '10.0.0.5';
  const t0 = 1_700_000_000_000;

  tracker.recordFailure(key, t0);
  tracker.recordFailure(key, t0 + 500);
  assert.equal(tracker.getStatus(key, t0 + 600).failedAttempts, 2);

  tracker.clear(key);
  const reset = tracker.getStatus(key, t0 + 700);
  assert.equal(reset.failedAttempts, 0);
  assert.equal(reset.locked, false);
});

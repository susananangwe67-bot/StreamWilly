import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SECRET_ADMIN_TAP_COUNT,
  recordSecretAdminTap,
  verifyAdminPassword,
} from './secretAdminTrigger';

test('recordSecretAdminTap triggers only on 5th quick tap within window', () => {
  let taps: number[] = [];
  const t0 = 1_000_000;

  for (let i = 0; i < SECRET_ADMIN_TAP_COUNT - 1; i++) {
    const res = recordSecretAdminTap(taps, t0 + i * 250);
    assert.equal(res.triggered, false);
    taps = res.nextTimestamps;
  }

  const fifth = recordSecretAdminTap(taps, t0 + 1000);
  assert.equal(fifth.triggered, true);
  assert.deepEqual(fifth.nextTimestamps, []);
});

test('recordSecretAdminTap expires old taps outside the 3s window', () => {
  let taps: number[] = [];
  const t0 = 1_000_000;

  taps = recordSecretAdminTap(taps, t0).nextTimestamps;
  taps = recordSecretAdminTap(taps, t0 + 200).nextTimestamps;
  taps = recordSecretAdminTap(taps, t0 + 400).nextTimestamps;
  taps = recordSecretAdminTap(taps, t0 + 600).nextTimestamps;

  // Wait longer than 3000ms before next tap -> prior 4 expire
  const late = recordSecretAdminTap(taps, t0 + 4500);
  assert.equal(late.triggered, false);
  assert.equal(late.nextTimestamps.length, 1);
});

test('verifyAdminPassword unlocks strictly on 1234', () => {
  assert.equal(verifyAdminPassword('1234'), true);
  assert.equal(verifyAdminPassword('0000'), false);
  assert.equal(verifyAdminPassword(''), false);
  assert.equal(verifyAdminPassword('12345'), false);
});

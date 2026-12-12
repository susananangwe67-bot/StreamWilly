import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_LOCKOUT_DURATION_MS,
  MAX_ADMIN_LOGIN_ATTEMPTS,
  getAdminLockoutState,
  hasStoredAdminPassword,
  recordFailedAdminLogin,
  resetAdminLockout,
  setStoredAdminPassword,
  verifyStoredAdminPassword,
} from './secretAdminTrigger';

function setupMemoryStorage() {
  const store = new Map<string, string>();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (k: string) => store.get(k) ?? null,
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    removeItem: (k: string) => {
      store.delete(k);
    },
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };
}

test('Admin password creation, verification, and 3-attempt 60s lockout work accurately', () => {
  setupMemoryStorage();

  assert.equal(hasStoredAdminPassword(), false);
  setStoredAdminPassword('MySecretPass99');
  assert.equal(hasStoredAdminPassword(), true);
  assert.equal(verifyStoredAdminPassword('wrong'), false);
  assert.equal(verifyStoredAdminPassword('MySecretPass99'), true);

  const now = 1_000_000;
  let state = recordFailedAdminLogin(now);
  assert.equal(state.failedAttempts, 1);
  assert.equal(state.isLocked, false);

  state = recordFailedAdminLogin(now + 100);
  assert.equal(state.failedAttempts, 2);
  assert.equal(state.isLocked, false);

  state = recordFailedAdminLogin(now + 200);
  assert.equal(state.failedAttempts, MAX_ADMIN_LOGIN_ATTEMPTS);
  assert.equal(state.isLocked, true);
  assert.equal(state.remainingSeconds, 60);

  const after30s = getAdminLockoutState(now + 200 + 30_000);
  assert.equal(after30s.isLocked, true);
  assert.equal(after30s.remainingSeconds, 30);

  const after61s = getAdminLockoutState(now + 200 + ADMIN_LOCKOUT_DURATION_MS + 1000);
  assert.equal(after61s.isLocked, false);

  resetAdminLockout();
  assert.equal(getAdminLockoutState(now).failedAttempts, 0);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ADMIN_SESSION_TTL_MS,
  canSetupInitialPassword,
  hashAdminPassword,
  issueAdminToken,
  verifyAdminPasswordInput,
  verifyAdminToken,
} from './adminAuth';

test('canSetupInitialPassword is true only before a custom hash is configured', () => {
  assert.equal(canSetupInitialPassword(undefined), true);
  assert.equal(canSetupInitialPassword(''), true);
  assert.equal(canSetupInitialPassword(hashAdminPassword('Secret123')), false);
});

test('password-only auth honors env override when present and fallback when unset', () => {
  assert.equal(
    verifyAdminPasswordInput({
      input: 'CustomPass99',
      envPassword: 'CustomPass99',
    }),
    true
  );
  assert.equal(
    verifyAdminPasswordInput({
      input: 'WrongPass',
      envPassword: 'CustomPass99',
    }),
    false
  );
  assert.equal(
    verifyAdminPasswordInput({
      input: 'WillyStream#2026!',
      envPassword: '',
    }),
    true
  );
});

test('scrypt storedHash overrides env password cleanly when admin updates password', () => {
  const hash = hashAdminPassword('Nairobi2026!');
  assert.equal(
    verifyAdminPasswordInput({
      input: 'Nairobi2026!',
      storedHash: hash,
      envPassword: 'OldEnvPassword',
    }),
    true
  );
  assert.equal(
    verifyAdminPasswordInput({
      input: 'OldEnvPassword',
      storedHash: hash,
      envPassword: 'OldEnvPassword',
    }),
    false
  );
});

test('admin session token remains valid across restarts using persisted sessionSecret for 1 year', () => {
  const persistedSecret = 'a'.repeat(64);
  const issuedAt = 1_700_000_000_000;
  const token = issueAdminToken(persistedSecret, issuedAt);

  // Same secret after server restart validates 30 days later
  assert.equal(
    verifyAdminToken(token, persistedSecret, issuedAt + 30 * 24 * 60 * 60 * 1000),
    true
  );
  // Rejects once past TTL
  assert.equal(
    verifyAdminToken(token, persistedSecret, issuedAt + ADMIN_SESSION_TTL_MS + 1000),
    false
  );
  // Rejects tampered token or mismatched secret
  assert.equal(verifyAdminToken(`${token}x`, persistedSecret, issuedAt + 1000), false);
  assert.equal(verifyAdminToken(token, 'b'.repeat(64), issuedAt + 1000), false);
});

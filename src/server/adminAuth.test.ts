import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ADMIN_SESSION_TTL_MS,
  isAdminPasswordConfigured,
  issueAdminToken,
  verifyAdminPasswordInput,
  verifyAdminToken,
} from './adminAuth';

test('isAdminPasswordConfigured returns true only when ADMIN_PASSWORD env var is non-empty', () => {
  assert.equal(isAdminPasswordConfigured(undefined), false);
  assert.equal(isAdminPasswordConfigured(''), false);
  assert.equal(isAdminPasswordConfigured('   '), false);
  assert.equal(isAdminPasswordConfigured('ConfiguredSecret99'), true);
});

test('admin login strictly verifies against envPassword and rejects when ADMIN_PASSWORD is missing', () => {
  assert.equal(
    verifyAdminPasswordInput({
      input: 'CustomEnvPass99',
      envPassword: 'CustomEnvPass99',
    }),
    true
  );
  assert.equal(
    verifyAdminPasswordInput({
      input: 'customenvpass99',
      envPassword: 'CustomEnvPass99',
    }),
    false
  );
  assert.equal(
    verifyAdminPasswordInput({
      input: 'WrongPass',
      envPassword: 'CustomEnvPass99',
    }),
    false
  );
  assert.equal(
    verifyAdminPasswordInput({
      input: 'Anything',
      envPassword: '',
    }),
    false
  );
  assert.equal(
    verifyAdminPasswordInput({
      input: '',
      envPassword: 'CustomEnvPass99',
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

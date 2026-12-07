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

test('canSetupInitialPassword is true only when neither envPassword nor storedHash is set', () => {
  assert.equal(canSetupInitialPassword(undefined, ''), true);
  assert.equal(canSetupInitialPassword('', ''), true);
  assert.equal(canSetupInitialPassword(undefined, 'EnvSecret'), false);
  assert.equal(canSetupInitialPassword(hashAdminPassword('Secret123'), ''), false);
});

test('password-only auth honors env override when present and rejects when unset', () => {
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
      input: 'Anything',
      envPassword: '',
    }),
    false
  );
});

test('envPassword takes precedence when set, otherwise falls back to scrypt storedHash', () => {
  const hash = hashAdminPassword('Nairobi2026!');
  assert.equal(
    verifyAdminPasswordInput({
      input: 'EnvOverride2026!',
      storedHash: hash,
      envPassword: 'EnvOverride2026!',
    }),
    true
  );
  assert.equal(
    verifyAdminPasswordInput({
      input: 'Nairobi2026!',
      storedHash: hash,
      envPassword: '',
    }),
    true
  );
  assert.equal(
    verifyAdminPasswordInput({
      input: 'WrongPass',
      storedHash: hash,
      envPassword: '',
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

test('strictly accepts exact case-sensitive Wilson hash and rejects wilson and WILSON', () => {
  const configuredHash =
    'scrypt:594c4c6c265b7410db50e4f75ae2744c:55f7a5cd925ef9da2c1922226457ec2ce33338e807f1af05407b68f8ddc9afe8';

  assert.equal(canSetupInitialPassword(configuredHash, ''), false);
  assert.equal(
    verifyAdminPasswordInput({ input: 'Wilson', storedHash: configuredHash, envPassword: '' }),
    true
  );
  assert.equal(
    verifyAdminPasswordInput({ input: 'wilson', storedHash: configuredHash, envPassword: '' }),
    false
  );
  assert.equal(
    verifyAdminPasswordInput({ input: 'WILSON', storedHash: configuredHash, envPassword: '' }),
    false
  );
  assert.equal(
    verifyAdminPasswordInput({ input: '', storedHash: configuredHash, envPassword: '' }),
    false
  );
});


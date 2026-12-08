import assert from 'node:assert/strict';
import test from 'node:test';
import {
  generateSixDigitCode,
  hashUserPassword,
  isCodeValid,
  isValidEmail,
  issueUserToken,
  OTP_EXPIRY_MS,
  verifyUserPassword,
  verifyUserToken,
} from './userAuth';

test('userAuth hashes and verifies user passwords via bcrypt', () => {
  const hash = hashUserPassword('SecretPass123!');
  assert.ok(hash.startsWith('$2'));
  assert.notEqual(hash, 'SecretPass123!');
  assert.equal(verifyUserPassword('SecretPass123!', hash), true);
  assert.equal(verifyUserPassword('WrongPass', hash), false);
});

test('generateSixDigitCode returns 6 digits and validates before 10-minute expiry', () => {
  const code = generateSixDigitCode();
  assert.match(code, /^\d{6}$/);
  const now = 1_700_000_000_000;
  const expiry = now + OTP_EXPIRY_MS;
  assert.equal(isCodeValid(code, expiry, code, now + 5 * 60_000), true);
  assert.equal(isCodeValid(code, expiry, '000000', now + 5 * 60_000), code === '000000');
  assert.equal(isCodeValid(code, expiry, code, expiry + 1), false);
});

test('issueUserToken and verifyUserToken authenticate valid user sessions only', () => {
  const secret = 'test-session-secret-0123456789abcdef';
  const token = issueUserToken('usr-123', secret);
  assert.equal(verifyUserToken(token, secret), 'usr-123');
  assert.equal(verifyUserToken(token, 'wrong-secret'), null);
  assert.equal(verifyUserToken('tampered.token.1.2', secret), null);
});

test('isValidEmail enforces standard email syntax', () => {
  assert.equal(isValidEmail('viewer@streamwilly.com'), true);
  assert.equal(isValidEmail('not-an-email'), false);
});

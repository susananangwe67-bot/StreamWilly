import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatSignupErrorMessage,
  isSupabaseFallbackBypassableError,
  validateSignupInput,
} from './authFlow';

test('validateSignupInput validates name, email, and password clearly', () => {
  assert.equal(
    validateSignupInput({
      name: 'R',
      email: 'susananangwe67@gmail.com',
      password: 'password123',
    }).ok,
    false
  );
  assert.equal(
    validateSignupInput({
      name: 'Rep Willy',
      email: 'bad-email',
      password: 'password123',
    }).ok,
    false
  );
  assert.equal(
    validateSignupInput({
      name: 'Rep Willy',
      email: 'susananangwe67@gmail.com',
      password: '123',
    }).ok,
    false
  );

  const okRes = validateSignupInput({
    name: '  Rep Willy ',
    email: ' SUSANANANGWE67@GMAIL.COM ',
    password: 'secretpassword',
  });
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.name, 'Rep Willy');
    assert.equal(okRes.email, 'susananangwe67@gmail.com');
  }
});

test('formatSignupErrorMessage returns clear messages without generic masking', () => {
  assert.match(
    formatSignupErrorMessage('User already registered'),
    /already exists/i
  );
  assert.match(
    formatSignupErrorMessage('Email rate limit exceeded'),
    /Too many signup emails/i
  );
  assert.equal(
    formatSignupErrorMessage('Custom server validation error'),
    'Custom server validation error'
  );
});

test('isSupabaseFallbackBypassableError identifies Supabase auth email/confirm blocks', () => {
  assert.equal(
    isSupabaseFallbackBypassableError('Email rate limit exceeded', 'over_email_send_rate_limit'),
    true
  );
  assert.equal(
    isSupabaseFallbackBypassableError('User already registered', 'user_already_exists'),
    false
  );
});

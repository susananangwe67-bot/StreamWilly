import test from 'node:test';
import assert from 'node:assert/strict';
import { sendResetCode, sendVerificationCode } from './email';

test('email helper logs verification and reset codes to console when RESEND_API_KEY is missing', async () => {
  const prevKey = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;

  const logs: string[] = [];
  const origLog = console.log;
  console.log = (...args: unknown[]) => {
    logs.push(args.map((a) => String(a)).join(' '));
  };

  try {
    const verifyRes = await sendVerificationCode('viewer@example.com', '482913');
    assert.deepEqual(verifyRes, { sent: true, provider: 'console' });

    const resetRes = await sendResetCode('viewer@example.com', '917305');
    assert.deepEqual(resetRes, { sent: true, provider: 'console' });

    assert.ok(logs.some((l) => l.includes('482913')));
    assert.ok(logs.some((l) => l.includes('917305')));
  } finally {
    console.log = origLog;
    if (prevKey !== undefined) process.env.RESEND_API_KEY = prevKey;
    else delete process.env.RESEND_API_KEY;
  }
});

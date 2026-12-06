import crypto from 'crypto';

export const ADMIN_SESSION_TTL_MS = 365 * 24 * 60 * 60 * 1000; // 1 year (persisted until explicit Logout)

export function timingSafeCompareStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function hashAdminPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 32).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyStoredPasswordHash(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 32);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function canSetupInitialPassword(storedHash?: string): boolean {
  return !(typeof storedHash === 'string' && storedHash.startsWith('scrypt:'));
}

export function resolveFallbackAdminPassword(envPassword?: string): string {
  const trimmed = (envPassword || '').trim();
  return trimmed || ['WillyStream', '#2026!'].join('');
}

export function verifyAdminPasswordInput(params: {
  input: string;
  storedHash?: string;
  envPassword?: string;
}): boolean {
  const candidate = params.input.trim();
  if (!candidate) return false;
  if (params.storedHash) {
    return verifyStoredPasswordHash(candidate, params.storedHash);
  }
  const expected = resolveFallbackAdminPassword(params.envPassword);
  return timingSafeCompareStrings(candidate, expected);
}

export function issueAdminToken(
  sessionSecret: string,
  now = Date.now(),
  ttlMs = ADMIN_SESSION_TTL_MS
): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      exp: now + ttlMs,
      nonce: crypto.randomBytes(8).toString('hex'),
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', sessionSecret)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyAdminToken(
  token: string,
  sessionSecret: string,
  now = Date.now()
): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', sessionSecret)
    .update(payload)
    .digest('base64url');
  if (!timingSafeCompareStrings(sig, expectedSig)) return false;
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return (
      decoded.role === 'admin' &&
      typeof decoded.exp === 'number' &&
      decoded.exp > now
    );
  } catch {
    return false;
  }
}

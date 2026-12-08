import crypto from 'crypto';

export const ADMIN_SESSION_TTL_MS = 365 * 24 * 60 * 60 * 1000; // 1 year (persisted via HttpOnly cookie until explicit Logout)

export function timingSafeCompareStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function isAdminPasswordConfigured(envPassword?: string): boolean {
  return Boolean((envPassword || '').trim());
}

export function verifyAdminPasswordInput(params: {
  input: string;
  envPassword?: string;
}): boolean {
  const candidate = params.input.trim();
  const envPass = (params.envPassword || '').trim();
  if (!candidate || !envPass) return false;
  return timingSafeCompareStrings(candidate, envPass);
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

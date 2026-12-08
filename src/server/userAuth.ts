import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import type { UserAccountPublic } from '../types/streamwilly';

export const USER_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
export const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
export const USER_COOKIE_NAME = 'sw_user_session';

export interface StoredUserAccount {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  isVerified: boolean;
  verificationCode?: string;
  verificationCodeExpiry?: number;
  resetCode?: string;
  resetCodeExpiry?: number;
  createdAt: string;
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  const clean = normalizeEmail(email);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean) && clean.length <= 160;
}

export function generateSixDigitCode(): string {
  const n = crypto.randomInt(0, 1_000_000);
  return String(n).padStart(6, '0');
}

export function isCodeValid(
  expectedCode: string | undefined,
  expiryMs: number | undefined,
  submittedCode: string,
  nowMs = Date.now()
): boolean {
  if (!expectedCode || !expiryMs) return false;
  if (nowMs > expiryMs) return false;
  const cleanSubmitted = submittedCode.trim();
  if (cleanSubmitted.length !== 6) return false;
  const expectedBuf = Buffer.from(expectedCode, 'utf8');
  const actualBuf = Buffer.from(cleanSubmitted, 'utf8');
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function hashUserPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

export function verifyUserPassword(password: string, passwordHash: string): boolean {
  if (!password || !passwordHash) return false;
  try {
    return bcrypt.compareSync(password, passwordHash);
  } catch {
    return false;
  }
}

export function toPublicUser(user: StoredUserAccount): UserAccountPublic {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    isVerified: user.isVerified,
    createdAt: user.createdAt,
  };
}

export function issueUserToken(userId: string, sessionSecret: string): string {
  const exp = Date.now() + USER_SESSION_TTL_MS;
  const nonce = crypto.randomBytes(8).toString('hex');
  const payload = `${userId}.${exp}.${nonce}`;
  const sig = crypto
    .createHmac('sha256', sessionSecret)
    .update(`user:${payload}`)
    .digest('hex');
  return `${payload}.${sig}`;
}

export function verifyUserToken(token: string, sessionSecret: string): string | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 4) return null;
  const [userId, expStr, nonce, sig] = parts;
  const exp = Number(expStr);
  if (!userId || !Number.isFinite(exp) || Date.now() > exp || !nonce || !sig) {
    return null;
  }
  const expectedSig = crypto
    .createHmac('sha256', sessionSecret)
    .update(`user:${userId}.${expStr}.${nonce}`)
    .digest('hex');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  return userId;
}

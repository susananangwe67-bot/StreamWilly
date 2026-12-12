import { loadAdminVault, saveAdminVault } from './adminVault';

export const ADMIN_PASSWORD_STORAGE_KEY = 'streamwilly_admin_password_v1';
export const ADMIN_LOCKOUT_STORAGE_KEY = 'streamwilly_admin_lockout_v1';
export const ADMIN_SESSION_AUTH_KEY = 'streamwilly_admin_authenticated_v1';
export const MAX_ADMIN_LOGIN_ATTEMPTS = 3;
export const ADMIN_LOCKOUT_DURATION_MS = 60_000;

export interface AdminLockoutState {
  failedAttempts: number;
  lockedUntil: number;
  remainingSeconds: number;
  isLocked: boolean;
}

export function getStoredAdminPassword(): string {
  const vaultPassword = loadAdminVault().adminPassword;
  if (vaultPassword) return vaultPassword;
  try {
    if (typeof localStorage !== 'undefined') {
      return String(localStorage.getItem(ADMIN_PASSWORD_STORAGE_KEY) || '');
    }
  } catch {
    // ignore
  }
  return '';
}

export function hasStoredAdminPassword(): boolean {
  return getStoredAdminPassword().trim().length > 0;
}

export function setStoredAdminPassword(nextPassword: string): string {
  const clean = String(nextPassword || '').trim();
  if (!clean) return '';
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ADMIN_PASSWORD_STORAGE_KEY, clean);
    }
  } catch {
    // ignore
  }
  saveAdminVault({ adminPassword: clean });
  return clean;
}

export function verifyStoredAdminPassword(input: string): boolean {
  const stored = getStoredAdminPassword();
  if (!stored) return false;
  return String(input ?? '') === stored;
}

export function getAdminLockoutState(now = Date.now()): AdminLockoutState {
  try {
    if (typeof localStorage === 'undefined') {
      return { failedAttempts: 0, lockedUntil: 0, remainingSeconds: 0, isLocked: false };
    }
    const raw = localStorage.getItem(ADMIN_LOCKOUT_STORAGE_KEY);
    if (!raw) {
      return { failedAttempts: 0, lockedUntil: 0, remainingSeconds: 0, isLocked: false };
    }
    const parsed = JSON.parse(raw) as { failedAttempts?: number; lockedUntil?: number };
    const lockedUntil = Number(parsed?.lockedUntil || 0);
    if (lockedUntil > now) {
      const remainingSeconds = Math.max(1, Math.ceil((lockedUntil - now) / 1000));
      return {
        failedAttempts: Number(parsed?.failedAttempts || MAX_ADMIN_LOGIN_ATTEMPTS),
        lockedUntil,
        remainingSeconds,
        isLocked: true,
      };
    }
    const failedAttempts = lockedUntil > 0 ? 0 : Number(parsed?.failedAttempts || 0);
    return {
      failedAttempts,
      lockedUntil: 0,
      remainingSeconds: 0,
      isLocked: false,
    };
  } catch {
    return { failedAttempts: 0, lockedUntil: 0, remainingSeconds: 0, isLocked: false };
  }
}

export function recordFailedAdminLogin(now = Date.now()): AdminLockoutState {
  const current = getAdminLockoutState(now);
  if (current.isLocked) return current;
  const failedAttempts = current.failedAttempts + 1;
  const shouldLock = failedAttempts >= MAX_ADMIN_LOGIN_ATTEMPTS;
  const lockedUntil = shouldLock ? now + ADMIN_LOCKOUT_DURATION_MS : 0;
  const next: AdminLockoutState = {
    failedAttempts,
    lockedUntil,
    remainingSeconds: shouldLock ? 60 : 0,
    isLocked: shouldLock,
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(
        ADMIN_LOCKOUT_STORAGE_KEY,
        JSON.stringify({ failedAttempts: next.failedAttempts, lockedUntil: next.lockedUntil })
      );
    }
  } catch {
    // ignore
  }
  return next;
}

export function resetAdminLockout(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(ADMIN_LOCKOUT_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

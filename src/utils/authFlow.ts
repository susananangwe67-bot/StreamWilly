import type { StreamWillySettings, UserAccountPublic } from '../types/streamwilly';

export const USER_SESSION_STORAGE_KEY = 'streamwilly_user_session_v1';
const LOCAL_ACCOUNTS_STORAGE_KEY = 'streamwilly_local_accounts_v1';

interface LocalAccountRecord {
  id: string;
  name: string;
  email: string;
  passwordDigest: string;
  createdAt: string;
}

export interface PersistedUserSession {
  user: UserAccountPublic;
  token: string;
  settings?: StreamWillySettings | null;
}

export function validateSignupInput(params: {
  name: string;
  email: string;
  password: string;
}):
  | { ok: true; name: string; email: string; password: string }
  | { ok: false; error: string } {
  const cleanName = String(params.name || '').trim().slice(0, 80);
  const cleanEmail = String(params.email || '').trim().toLowerCase();
  const password = typeof params.password === 'string' ? params.password : '';

  if (cleanName.length < 2) {
    return {
      ok: false,
      error: 'Please enter your full name (at least 2 characters).',
    };
  }
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail) ||
    cleanEmail.length > 160
  ) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  if (password.length < 6 || password.length > 100) {
    return {
      ok: false,
      error: 'Password must be between 6 and 100 characters.',
    };
  }

  return { ok: true, name: cleanName, email: cleanEmail, password };
}

export function formatSignupErrorMessage(rawError?: string): string {
  const msg = String(rawError || '').trim();
  if (!msg) return 'Could not create account. Please try again.';
  if (/already registered|already exists|user_already_exists/i.test(msg)) {
    return 'An account with this email already exists. Please log in.';
  }
  if (/rate limit|over_email_send_rate_limit/i.test(msg)) {
    return 'Too many signup emails right now. Please wait a moment and try again.';
  }
  if (/password/i.test(msg) && /6|short|weak/i.test(msg)) {
    return 'Password must be at least 6 characters.';
  }
  if (/email/i.test(msg) && /invalid|validate/i.test(msg)) {
    return 'Please enter a valid email address.';
  }
  return msg;
}

export function isSupabaseFallbackBypassableError(
  rawError?: string,
  errorCode?: string
): boolean {
  const combined = `${rawError || ''} ${errorCode || ''}`;
  return /rate limit|over_email_send_rate_limit|email_provider_disabled|signup_disabled|email not confirmed|confirm|smtp|database error/i.test(
    combined
  );
}

function digestLocalSecret(email: string, password: string): string {
  const input = `${email.trim().toLowerCase()}::${password}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ ch, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16)}-${h2.toString(16)}`;
}

export function savePersistedUserSession(session: PersistedUserSession): void {
  try {
    localStorage.setItem(USER_SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // ignore storage quota failures
  }
}

export function loadPersistedUserSession(): PersistedUserSession | null {
  try {
    const raw = localStorage.getItem(USER_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedUserSession>;
    if (!parsed?.user?.id || !parsed?.user?.email || !parsed?.token) {
      return null;
    }
    return {
      user: parsed.user,
      token: parsed.token,
      settings: parsed.settings ?? null,
    };
  } catch {
    return null;
  }
}

export function clearPersistedUserSession(): void {
  try {
    localStorage.removeItem(USER_SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function loadLocalAccounts(): LocalAccountRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_ACCOUNTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalAccounts(accounts: LocalAccountRecord[]): void {
  try {
    localStorage.setItem(LOCAL_ACCOUNTS_STORAGE_KEY, JSON.stringify(accounts));
  } catch {
    // ignore
  }
}

export function registerLocalFallbackAccount(params: {
  id?: string;
  name: string;
  email: string;
  password: string;
}):
  | { ok: true; user: UserAccountPublic; token: string }
  | { ok: false; error: string } {
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanName = params.name.trim();
  const digest = digestLocalSecret(cleanEmail, params.password);
  const accounts = loadLocalAccounts();
  const existing = accounts.find((a) => a.email === cleanEmail);

  if (existing) {
    if (existing.passwordDigest !== digest) {
      return {
        ok: false,
        error: 'An account with this email already exists. Please log in.',
      };
    }
    const user: UserAccountPublic = {
      id: existing.id,
      name: existing.name,
      email: existing.email,
      isVerified: true,
      createdAt: existing.createdAt,
    };
    return { ok: true, user, token: `local-session-${user.id}` };
  }

  const createdId =
    params.id ||
    (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `usr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const createdAt = new Date().toISOString();
  const record: LocalAccountRecord = {
    id: createdId,
    name: cleanName,
    email: cleanEmail,
    passwordDigest: digest,
    createdAt,
  };
  saveLocalAccounts([record, ...accounts]);

  const user: UserAccountPublic = {
    id: createdId,
    name: cleanName,
    email: cleanEmail,
    isVerified: true,
    createdAt,
  };
  return { ok: true, user, token: `local-session-${createdId}` };
}

export function loginLocalFallbackAccount(params: {
  email: string;
  password: string;
}): { ok: true; user: UserAccountPublic; token: string } | { ok: false } {
  const cleanEmail = params.email.trim().toLowerCase();
  const digest = digestLocalSecret(cleanEmail, params.password);
  const accounts = loadLocalAccounts();
  const found = accounts.find(
    (a) => a.email === cleanEmail && a.passwordDigest === digest
  );
  if (!found) return { ok: false };
  return {
    ok: true,
    user: {
      id: found.id,
      name: found.name,
      email: found.email,
      isVerified: true,
      createdAt: found.createdAt,
    },
    token: `local-session-${found.id}`,
  };
}

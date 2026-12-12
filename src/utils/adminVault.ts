import type { AdminVaultConfig } from '../types/streamwilly';

export const ADMIN_VAULT_STORAGE_KEY = 'streamwilly_admin_vault_v1';

export const EMPTY_ADMIN_VAULT: AdminVaultConfig = {
  youtubeApiKey: '',
  tmdbApiKey: '',
  supabaseUrl: '',
  supabaseAnonKey: '',
  cloudinaryCloudName: '',
  cloudinaryApiKey: '',
  cloudinaryApiSecret: '',
  cloudinaryUploadPreset: '',
  appUrl: '',
  adminPassword: '',
};

export function normalizeAdminVault(
  raw?: Partial<AdminVaultConfig> | null
): AdminVaultConfig {
  return {
    youtubeApiKey: String(raw?.youtubeApiKey ?? '').trim(),
    tmdbApiKey: String(raw?.tmdbApiKey ?? '').trim(),
    supabaseUrl: String(raw?.supabaseUrl ?? '').trim(),
    supabaseAnonKey: String(raw?.supabaseAnonKey ?? '').trim(),
    cloudinaryCloudName: String(raw?.cloudinaryCloudName ?? '').trim(),
    cloudinaryApiKey: String(raw?.cloudinaryApiKey ?? '').trim(),
    cloudinaryApiSecret: String(raw?.cloudinaryApiSecret ?? '').trim(),
    cloudinaryUploadPreset: String(raw?.cloudinaryUploadPreset ?? '').trim(),
    appUrl: String(raw?.appUrl ?? '').trim(),
    adminPassword: String(raw?.adminPassword ?? ''),
  };
}

export function loadAdminVault(): AdminVaultConfig {
  try {
    if (typeof localStorage === 'undefined') return { ...EMPTY_ADMIN_VAULT };
    const raw = localStorage.getItem(ADMIN_VAULT_STORAGE_KEY);
    if (!raw) return { ...EMPTY_ADMIN_VAULT };
    return normalizeAdminVault(JSON.parse(raw) as Partial<AdminVaultConfig>);
  } catch {
    return { ...EMPTY_ADMIN_VAULT };
  }
}

export function saveAdminVault(
  partial: Partial<AdminVaultConfig>
): AdminVaultConfig {
  const current = loadAdminVault();
  const next = normalizeAdminVault({ ...current, ...partial });
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ADMIN_VAULT_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore quota errors
  }
  return next;
}

export function deleteVaultKey(
  keyName: keyof AdminVaultConfig
): AdminVaultConfig {
  const current = loadAdminVault();
  const next = { ...current, [keyName]: '' };
  return saveAdminVault(next);
}

export function maskTmdbKey(key?: string | null): string {
  const clean = String(key || '').trim();
  if (!clean) return 'None';
  if (clean.length <= 8) return `${clean.slice(0, 2)}...${clean.slice(-2)}`;
  return `${clean.slice(0, 4)}...${clean.slice(-4)}`;
}

export function resolveTmdbKeyWithSource(vaultOverride?: string | null): {
  key: string;
  source: 'Vault' | 'Env' | 'Missing';
} {
  const fromOverride = String(vaultOverride ?? '').trim();
  if (fromOverride) return { key: fromOverride, source: 'Vault' };
  const fromVault = loadAdminVault().tmdbApiKey;
  if (fromVault) return { key: fromVault, source: 'Vault' };
  const env =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env as Record<string, string | undefined>)
      : {};
  const fromEnv = String(env.VITE_TMDB_API_KEY || '').trim();
  if (fromEnv) return { key: fromEnv, source: 'Env' };
  return { key: '', source: 'Missing' };
}

export function getVaultTmdbApiKey(): string {
  return resolveTmdbKeyWithSource().key;
}


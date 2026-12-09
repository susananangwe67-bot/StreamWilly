import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AdminTrailer,
  AgeRating,
  CategoryKey,
  MovieItem,
} from '../types/streamwilly';
import {
  FUNZONE_ONLY_CATEGORY_SET,
  mapFunZoneCategoryToAppCategory,
} from './funZoneCatalog100';
import { resolvePosterUrl } from './posterFallback';
import { buildYouTubeWatchUrl, extractYouTubeVideoId } from './youtubeFilter';

export const DEFAULT_SUPABASE_URL = 'https://mdwzffzmgxvgnwkewbqh.supabase.co';
export const DEFAULT_SUPABASE_PUBLISHABLE_KEY =
  'sb_publishable_Mbv6SnEbxd-LmqlGUAx6Sg_PcKjqIlw';

export interface SupabaseRuntimeConfig {
  url: string;
  publishableKey: string;
}

export function getSupabaseConfig(): SupabaseRuntimeConfig {
  const viteEnv =
    typeof import.meta !== 'undefined' && import.meta.env
      ? (import.meta.env as Record<string, string | undefined>)
      : {};
  const nodeEnv =
    typeof process !== 'undefined' && process.env ? process.env : {};

  const url = (
    viteEnv.VITE_SUPABASE_URL ||
    nodeEnv.SUPABASE_URL ||
    nodeEnv.VITE_SUPABASE_URL ||
    DEFAULT_SUPABASE_URL
  )
    .trim()
    .replace(/\/+$/, '');

  const publishableKey = (
    viteEnv.VITE_SUPABASE_PUBLISHABLE_KEY ||
    viteEnv.VITE_SUPABASE_ANON_KEY ||
    nodeEnv.SUPABASE_PUBLISHABLE_KEY ||
    nodeEnv.SUPABASE_ANON_KEY ||
    nodeEnv.VITE_SUPABASE_PUBLISHABLE_KEY ||
    DEFAULT_SUPABASE_PUBLISHABLE_KEY
  ).trim();

  return { url, publishableKey };
}

export function isPublishableKeyFormat(key: string): boolean {
  return String(key || '').trim().startsWith('sb_publishable_');
}

export function buildSupabaseHeaders(
  key: string,
  extra: Record<string, string> = {}
): Record<string, string> {
  const cleanKey = String(key || '').trim();
  const headers: Record<string, string> = {
    apikey: cleanKey,
    'Content-Type': 'application/json',
    ...extra,
  };
  // New Supabase Publishable Keys (sb_publishable_...) are NOT JWTs and must NOT be sent as Bearer tokens
  if (cleanKey && !isPublishableKeyFormat(cleanKey)) {
    headers.Authorization = `Bearer ${cleanKey}`;
  }
  return headers;
}

let cachedSupabaseClient: SupabaseClient | null = null;
let cachedKeySignature = '';

export function getSupabaseClient(
  overrideConfig?: Partial<SupabaseRuntimeConfig>
): SupabaseClient {
  const cfg = { ...getSupabaseConfig(), ...overrideConfig };
  const sig = `${cfg.url}|${cfg.publishableKey}`;
  if (cachedSupabaseClient && cachedKeySignature === sig) {
    return cachedSupabaseClient;
  }
  cachedSupabaseClient = createClient(cfg.url, cfg.publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  cachedKeySignature = sig;
  return cachedSupabaseClient;
}

export interface SupabaseMovieRow {
  id?: string | number;
  created_at?: string;
  title?: string | null;
  category?: string | null;
  type?: string | null;
  youtube_url?: string | null;
  genres?: string[] | string | null;
  age_rating?: string | null;
  description?: string | null;
  poster_url?: string | null;
  video_url?: string | null;
  rating?: number | string | null;
  year?: number | string | null;
  tmdb_id?: number | string | null;
}

const VALID_CATEGORIES: ReadonlyArray<Exclude<CategoryKey, 'All'>> = [
  'Hollywood Action',
  'Nollywood',
  'Bollywood',
  'Kenyan Movies',
];

function normalizeCategory(raw: unknown): Exclude<CategoryKey, 'All'> {
  if (
    typeof raw === 'string' &&
    VALID_CATEGORIES.includes(raw as Exclude<CategoryKey, 'All'>)
  ) {
    return raw as Exclude<CategoryKey, 'All'>;
  }
  return 'Hollywood Action';
}

function normalizeAgeRating(raw: unknown): AgeRating {
  if (raw === 'All Ages' || raw === 'PG' || raw === '13+' || raw === '18+') {
    return raw;
  }
  return '13+';
}

function normalizeGenresField(
  raw: unknown,
  fallbackCategory: Exclude<CategoryKey, 'All'>
): string[] {
  if (Array.isArray(raw)) {
    const clean = raw
      .map((item) => String(item || '').trim())
      .filter(Boolean)
      .slice(0, 6);
    if (clean.length > 0) return clean;
  }
  if (typeof raw === 'string' && raw.trim()) {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          const clean = parsed
            .map((item) => String(item || '').trim())
            .filter(Boolean)
            .slice(0, 6);
          if (clean.length > 0) return clean;
        }
      } catch {
        // fall through to comma split
      }
    }
    const clean = trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 6);
    if (clean.length > 0) return clean;
  }
  return [fallbackCategory.split(' ')[0]];
}

export function isSupabaseFunZoneRow(row: SupabaseMovieRow): boolean {
  const genres = normalizeGenresField(row.genres, 'Hollywood Action').map((g) =>
    g.toLowerCase()
  );
  if (genres.includes('funzone')) return true;
  const rawCategory = String(row.category || '').trim();
  if (FUNZONE_ONLY_CATEGORY_SET.has(rawCategory)) return true;
  return false;
}

export function mapSupabaseRowToFunZoneTrailer(row: SupabaseMovieRow): AdminTrailer {
  const rawCategory = String(row.category || '').trim() || 'Hollywood';
  const appCategory = mapFunZoneCategoryToAppCategory(rawCategory);
  const title = String(row.title || 'Untitled Trailer').trim();
  const youtubeUrl = String(row.youtube_url || '').trim();
  const youtubeId = extractYouTubeVideoId(youtubeUrl) || '';
  const videoUrl = String(row.video_url || '').trim();
  const parsedTmdb = Number(row.tmdb_id);
  const tmdbId =
    Number.isFinite(parsedTmdb) && parsedTmdb > 0 ? Math.round(parsedTmdb) : undefined;
  const genres = normalizeGenresField(row.genres, appCategory);
  const inferredSeries =
    String(row.type || '').toLowerCase() === 'series' ||
    genres.some((g) => g.toLowerCase() === 'series') ||
    rawCategory === 'K-Drama' ||
    rawCategory === 'Series';
  const mediaType: 'movie' | 'tv' = inferredSeries ? 'tv' : 'movie';
  const parsedYear = Number(row.year);
  const year =
    Number.isFinite(parsedYear) && parsedYear >= 1915 && parsedYear <= 2035
      ? Math.round(parsedYear)
      : 2024;
  const parsedRating = Number(row.rating);
  const rating =
    Number.isFinite(parsedRating) && parsedRating > 0
      ? Number(parsedRating.toFixed(1))
      : null;

  return {
    id: tmdbId
      ? `fz-curated-${mediaType}-${tmdbId}`
      : `sb-fz-${String(row.id || title).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}`,
    tmdbId,
    mediaType,
    typeLabel: inferredSeries ? 'Series' : 'Movie',
    isUpcoming: true,
    isCuratedFunZone: true,
    funZoneCategory: rawCategory,
    title,
    youtubeId,
    youtubeUrl: youtubeUrl || (youtubeId ? buildYouTubeWatchUrl(youtubeId) : undefined),
    videoType: videoUrl && !youtubeId ? 'upload' : 'youtube',
    videoUrl: videoUrl || undefined,
    category: rawCategory,
    year,
    rating,
    description:
      String(row.description || '').trim() ||
      `${rawCategory} trailer spotlight on StreamWilly FunZone.`,
    posterUrl: resolvePosterUrl(row.poster_url, appCategory),
    createdAt: row.created_at || new Date().toISOString(),
  };
}

export function mapSupabaseMovieRow(row: SupabaseMovieRow): MovieItem {
  const category = normalizeCategory(row.category);
  const title = String(row.title || 'Untitled Movie').trim();
  const youtubeUrl = String(row.youtube_url || '').trim();
  const youtubeId = extractYouTubeVideoId(youtubeUrl) || '';
  const videoUrl = String(row.video_url || '').trim();
  const hasUploadedVideo = Boolean(videoUrl && !youtubeId);
  const posterUrl = resolvePosterUrl(row.poster_url, category);
  const parsedRating = Number(row.rating);
  const rating =
    Number.isFinite(parsedRating) && parsedRating > 0
      ? Number(parsedRating.toFixed(1))
      : 7.8;
  const parsedYear = Number(row.year);
  const year =
    Number.isFinite(parsedYear) && parsedYear >= 1950 && parsedYear <= 2035
      ? Math.round(parsedYear)
      : 2025;
  const parsedTmdb = Number(row.tmdb_id);
  const tmdbId =
    Number.isFinite(parsedTmdb) && parsedTmdb > 0 ? Math.round(parsedTmdb) : undefined;

  const rawId = row.id !== undefined && row.id !== null ? String(row.id).trim() : '';
  const id = rawId ? (rawId.startsWith('sb-') || rawId.startsWith('mov-') ? rawId : `sb-${rawId}`) : `sb-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}`;

  return {
    id,
    youtubeId,
    youtubeUrl: youtubeUrl || (youtubeId ? buildYouTubeWatchUrl(youtubeId) : undefined),
    videoType: hasUploadedVideo ? 'upload' : 'youtube',
    videoUrl: videoUrl || undefined,
    tmdbId,
    title,
    youtubeTitle: /full\s+movie/i.test(title) ? title : `${title} - Full Movie`,
    year,
    durationSeconds: 5700,
    durationLabel: '1h 35m',
    rating,
    ageRating: normalizeAgeRating(row.age_rating),
    genres: normalizeGenresField(row.genres, category),
    category,
    description:
      String(row.description || '').trim() || 'Full-length feature presentation.',
    posterUrl,
    backdropUrl: posterUrl,
    channelTitle: 'StreamWilly',
    approved: true,
    frontPage: true,
    trending: true,
    views: 0,
    uploadedAt: 'StreamWilly',
    cast: [],
  };
}

interface PostgrestErrorPayload {
  code?: string;
  message?: string;
  hint?: string;
  details?: string;
}

function formatSupabaseErrorMessage(
  table: string,
  status: number,
  err: PostgrestErrorPayload | null
): string {
  const code = err?.code || '';
  const msg = err?.message || `Supabase HTTP ${status}`;
  if (code === '42501') {
    return `Supabase permission denied on table "${table}". In Supabase SQL Editor run: GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."${table}" TO anon, authenticated;`;
  }
  if (code === 'PGRST205') {
    return `Supabase table "${table}" was not found (${msg}).`;
  }
  return err?.hint ? `${msg} (${err.hint})` : msg;
}

export type FetchLike = typeof fetch;

const TABLE_CANDIDATES = ['movies', 'Movies'] as const;

export async function fetchMoviesFromSupabase(options?: {
  config?: Partial<SupabaseRuntimeConfig>;
  fetchImpl?: FetchLike;
}): Promise<{
  ok: boolean;
  table?: string;
  movies: MovieItem[];
  funZoneTrailers?: AdminTrailer[];
  error?: string;
}> {
  const cfg = { ...getSupabaseConfig(), ...options?.config };
  const fetchFn = options?.fetchImpl || fetch;
  if (!cfg.url || !cfg.publishableKey) {
    return {
      ok: false,
      movies: [],
      funZoneTrailers: [],
      error: 'Supabase configuration is missing.',
    };
  }

  let lastError = 'Could not load movies from Supabase.';

  for (const table of TABLE_CANDIDATES) {
    const queryUrls = [
      `${cfg.url}/rest/v1/${encodeURIComponent(table)}?select=*&order=created_at.desc`,
      `${cfg.url}/rest/v1/${encodeURIComponent(table)}?select=*`,
    ];

    let missingTable = false;
    for (const reqUrl of queryUrls) {
      try {
        const resp = await fetchFn(reqUrl, {
          method: 'GET',
          headers: buildSupabaseHeaders(cfg.publishableKey),
        });
        if (resp.ok) {
          const rows = (await resp.json()) as SupabaseMovieRow[];
          const allRows = Array.isArray(rows) ? rows : [];
          const fullMovies = allRows
            .filter((r) => !isSupabaseFunZoneRow(r))
            .map(mapSupabaseMovieRow);
          const funZoneTrailers = allRows
            .filter((r) => isSupabaseFunZoneRow(r))
            .map(mapSupabaseRowToFunZoneTrailer);
          return { ok: true, table, movies: fullMovies, funZoneTrailers };
        }
        const errBody = (await resp.json().catch(() => null)) as PostgrestErrorPayload | null;
        if (errBody?.code === 'PGRST205') {
          missingTable = true;
          lastError = formatSupabaseErrorMessage(table, resp.status, errBody);
          break;
        }
        // If created_at does not exist (42703), fall back to second URL without order
        if (errBody?.code === '42703' || errBody?.code === 'PGRST204') {
          lastError = formatSupabaseErrorMessage(table, resp.status, errBody);
          continue;
        }
        lastError = formatSupabaseErrorMessage(table, resp.status, errBody);
        return { ok: false, movies: [], funZoneTrailers: [], error: lastError };
      } catch (err) {
        lastError =
          err instanceof Error ? err.message : 'Network error connecting to Supabase.';
        return { ok: false, movies: [], funZoneTrailers: [], error: lastError };
      }
    }

    if (!missingTable) break;
  }

  return { ok: false, movies: [], funZoneTrailers: [], error: lastError };
}

export interface SupabaseMovieInsertInput {
  title: string;
  category: Exclude<CategoryKey, 'All'> | string;
  youtube_url: string;
  genres: string[];
  age_rating: AgeRating | string;
  description: string;
  poster_url: string;
  video_url?: string;
  tmdb_id?: number;
  type?: 'Movie' | 'Series';
  year?: number;
}

export interface SupabaseInsertResult {
  ok: boolean;
  table?: string;
  row?: SupabaseMovieRow;
  movie?: MovieItem;
  code?: string;
  error?: string;
}

export async function insertMovieToSupabase(
  input: SupabaseMovieInsertInput,
  options?: {
    config?: Partial<SupabaseRuntimeConfig>;
    fetchImpl?: FetchLike;
  }
): Promise<SupabaseInsertResult> {
  const cfg = { ...getSupabaseConfig(), ...options?.config };
  const fetchFn = options?.fetchImpl || fetch;

  if (!cfg.url || !cfg.publishableKey) {
    return { ok: false, error: 'Supabase Project URL or Publishable Key is missing.' };
  }

  const basePayload: Record<string, unknown> = {
    title: input.title.trim(),
    category: input.category,
    youtube_url: input.youtube_url.trim(),
    genres: input.genres,
    age_rating: input.age_rating,
    description: input.description.trim(),
    poster_url: resolvePosterUrl(input.poster_url, input.category),
  };
  if (input.video_url && input.video_url.trim()) {
    basePayload.video_url = input.video_url.trim();
  }
  if (typeof input.tmdb_id === 'number' && input.tmdb_id > 0) {
    basePayload.tmdb_id = input.tmdb_id;
  }
  if (input.type) {
    basePayload.type = input.type;
  }
  if (typeof input.year === 'number' && input.year >= 1915) {
    basePayload.year = input.year;
  }

  const attemptInsert = async (
    table: string,
    payload: Record<string, unknown>,
    preferHeader: 'return=representation' | 'return=minimal' = 'return=representation'
  ): Promise<{
    ok: boolean;
    status: number;
    row?: SupabaseMovieRow;
    errBody?: PostgrestErrorPayload | null;
    networkError?: string;
  }> => {
    try {
      const resp = await fetchFn(
        `${cfg.url}/rest/v1/${encodeURIComponent(table)}`,
        {
          method: 'POST',
          headers: buildSupabaseHeaders(cfg.publishableKey, {
            Prefer: preferHeader,
          }),
          body: JSON.stringify(payload),
        }
      );

      if (resp.ok) {
        const parsed = (await resp.json().catch(() => [])) as
          | SupabaseMovieRow[]
          | SupabaseMovieRow;
        const row = Array.isArray(parsed) ? parsed[0] : parsed;
        return {
          ok: true,
          status: resp.status,
          row: row && typeof row === 'object' ? row : (basePayload as SupabaseMovieRow),
        };
      }

      const errBody = (await resp.json().catch(() => null)) as PostgrestErrorPayload | null;
      return { ok: false, status: resp.status, errBody };
    } catch (err) {
      return {
        ok: false,
        status: 0,
        networkError:
          err instanceof Error ? err.message : 'Unable to reach Supabase.',
      };
    }
  };

  let lastError = 'Failed to insert movie into Supabase.';
  let lastCode: string | undefined;

  for (const table of TABLE_CANDIDATES) {
    let payload: Record<string, unknown> = { ...basePayload };
    let preferMode: 'return=representation' | 'return=minimal' = 'return=representation';
    let attempt = await attemptInsert(table, payload, preferMode);
    let retries = 0;

    while (!attempt.ok && !attempt.networkError && retries < 10) {
      retries += 1;
      const errCode = attempt.errBody?.code || '';
      const errMsg = attempt.errBody?.message || '';

      // 1) Column not found in Supabase table schema cache (PGRST204) -> strip that optional column and retry
      if (errCode === 'PGRST204') {
        const colMatch = errMsg.match(/Could not find the '([^']+)' column/i);
        const missingCol = colMatch?.[1];
        if (missingCol && missingCol in payload && missingCol !== 'title') {
          const { [missingCol]: _removed, ...remaining } = payload;
          payload = remaining;
          attempt = await attemptInsert(table, payload, preferMode);
          continue;
        }
      }

      // 2) Array vs comma-separated text column mismatch on genres
      if (
        (errCode === '22P02' || errCode === '42804' || /array|malformed/i.test(errMsg)) &&
        Array.isArray(payload.genres)
      ) {
        payload = {
          ...payload,
          genres: Array.isArray(input.genres)
            ? input.genres.join(', ')
            : String(input.genres || ''),
        };
        attempt = await attemptInsert(table, payload, preferMode);
        continue;
      }

      // 3) If RETURNING * (Prefer: return=representation) hits 42501 because INSERT is granted without SELECT, retry with return=minimal
      if (
        (attempt.status === 401 || errCode === '42501') &&
        preferMode === 'return=representation'
      ) {
        preferMode = 'return=minimal';
        attempt = await attemptInsert(table, payload, preferMode);
        continue;
      }

      break;
    }

    if (attempt.ok && attempt.row) {
      return {
        ok: true,
        table,
        row: attempt.row,
        movie: mapSupabaseMovieRow({
          ...basePayload,
          ...attempt.row,
        } as SupabaseMovieRow),
      };
    }

    if (attempt.networkError) {
      return { ok: false, error: attempt.networkError };
    }

    lastCode = attempt.errBody?.code;
    lastError = formatSupabaseErrorMessage(table, attempt.status, attempt.errBody || null);

    // Only try next candidate table name ('Movies') if 'movies' was not found (PGRST205)
    if (attempt.errBody?.code !== 'PGRST205') {
      break;
    }
  }

  return {
    ok: false,
    code: lastCode,
    error: lastError,
  };
}

export async function deleteMovieFromSupabase(
  movie: { id?: string; title?: string },
  options?: {
    config?: Partial<SupabaseRuntimeConfig>;
    fetchImpl?: FetchLike;
  }
): Promise<{ ok: boolean; error?: string }> {
  const cfg = { ...getSupabaseConfig(), ...options?.config };
  const fetchFn = options?.fetchImpl || fetch;
  if (!cfg.url || !cfg.publishableKey) {
    return { ok: false, error: 'Supabase configuration is missing.' };
  }

  const cleanId = String(movie.id || '').replace(/^sb-/, '').trim();
  const cleanTitle = String(movie.title || '').trim();
  if (!cleanId && !cleanTitle) return { ok: true };

  for (const table of TABLE_CANDIDATES) {
    const filter =
      cleanId && !cleanId.startsWith('mov-')
        ? `id=eq.${encodeURIComponent(cleanId)}`
        : `title=eq.${encodeURIComponent(cleanTitle)}`;
    try {
      const resp = await fetchFn(
        `${cfg.url}/rest/v1/${encodeURIComponent(table)}?${filter}`,
        {
          method: 'DELETE',
          headers: buildSupabaseHeaders(cfg.publishableKey),
        }
      );
      if (resp.ok) return { ok: true };
      const errBody = (await resp.json().catch(() => null)) as PostgrestErrorPayload | null;
      if (errBody?.code === 'PGRST205') continue;
      return {
        ok: false,
        error: formatSupabaseErrorMessage(table, resp.status, errBody),
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Supabase delete failed.',
      };
    }
  }
  return { ok: true };
}

export async function syncCuratedFunZoneToSupabase(
  trailers: AdminTrailer[],
  options?: {
    config?: Partial<SupabaseRuntimeConfig>;
    fetchImpl?: FetchLike;
  }
): Promise<{ synced: number; skipped: number }> {
  const cfg = { ...getSupabaseConfig(), ...options?.config };
  const fetchFn = options?.fetchImpl || fetch;
  if (!cfg.url || !cfg.publishableKey || trailers.length === 0) {
    return { synced: 0, skipped: trailers.length };
  }

  const existing = await fetchMoviesFromSupabase({ config: cfg, fetchImpl: fetchFn });
  if (!existing.ok) {
    return { synced: 0, skipped: trailers.length };
  }

  const existingKeys = new Set<string>();
  for (const row of existing.funZoneTrailers || []) {
    if (row.tmdbId) existingKeys.add(`${row.mediaType || 'movie'}:${row.tmdbId}`);
    if (row.title) existingKeys.add(row.title.trim().toLowerCase());
  }

  let synced = 0;
  let skipped = 0;
  for (const trl of trailers) {
    const tmdbKey = trl.tmdbId ? `${trl.mediaType || 'movie'}:${trl.tmdbId}` : '';
    const titleKey = trl.title.trim().toLowerCase();
    if ((tmdbKey && existingKeys.has(tmdbKey)) || existingKeys.has(titleKey)) {
      skipped += 1;
      continue;
    }

    const typeLabel: 'Movie' | 'Series' =
      trl.typeLabel || (trl.mediaType === 'tv' ? 'Series' : 'Movie');
    const ytUrl =
      trl.youtubeUrl || (trl.youtubeId ? buildYouTubeWatchUrl(trl.youtubeId) : '');
    const res = await insertMovieToSupabase(
      {
        title: trl.title,
        tmdb_id: trl.tmdbId,
        category: trl.funZoneCategory || trl.category,
        type: typeLabel,
        youtube_url: ytUrl,
        genres: ['FunZone', typeLabel],
        age_rating: '13+',
        description: trl.description,
        poster_url: trl.posterUrl,
        year: trl.year,
      },
      { config: cfg, fetchImpl: fetchFn }
    );
    if (res.ok) {
      synced += 1;
      if (tmdbKey) existingKeys.add(tmdbKey);
      existingKeys.add(titleKey);
    } else {
      break;
    }
  }

  return { synced, skipped };
}


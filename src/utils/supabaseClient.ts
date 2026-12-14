import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AdminTrailer,
  AgeRating,
  CategoryKey,
  MovieItem,
  MovieSubtitleTrack,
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
  vote_count?: number | string | null;
  popularity?: number | string | null;
  duration?: string | null;
  duration_seconds?: number | string | null;
  runtime?: number | string | null;
  backdrop_url?: string | null;
  trailer_url?: string | null;
  number_of_seasons?: number | string | null;
  number_of_episodes?: number | string | null;
  seasons?: unknown;
  status?: string | null;
  casts?: unknown;
  cast?: unknown;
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
      : 0;
  const parsedVoteCount = Number((row as unknown as Record<string, unknown>).vote_count ?? (row as unknown as Record<string, unknown>).voteCount ?? 0);
  const voteCount = Number.isFinite(parsedVoteCount) && parsedVoteCount > 0 ? Math.round(parsedVoteCount) : 0;
  const parsedPopularity = Number((row as unknown as Record<string, unknown>).popularity ?? 0);
  const popularity = Number.isFinite(parsedPopularity) && parsedPopularity > 0 ? Number(parsedPopularity.toFixed(2)) : 0;
  const parsedYear = Number(row.year);
  const year =
    Number.isFinite(parsedYear) && parsedYear >= 1915 && parsedYear <= 2035
      ? Math.round(parsedYear)
      : 0;
  const parsedTmdb = Number(row.tmdb_id);
  const tmdbId =
    Number.isFinite(parsedTmdb) && parsedTmdb > 0 ? Math.round(parsedTmdb) : undefined;

  const rawAny = row as unknown as Record<string, unknown>;
  const rawDurSec = Number(rawAny.duration_seconds || rawAny.durationSeconds || 0);
  const rawDurLabel = String(rawAny.duration_label || rawAny.durationLabel || rawAny.duration || '').trim();
  const durationSeconds = Number.isFinite(rawDurSec) && rawDurSec > 0 ? Math.round(rawDurSec) : 0;
  const durationLabel =
    rawDurLabel ||
    (durationSeconds > 0
      ? (() => {
          const mins = Math.round(durationSeconds / 60);
          const h = Math.floor(mins / 60);
          const m = mins % 60;
          return h > 0 ? `${h}h ${m}m` : `${m}m`;
        })()
      : '');

  const rawCastField = rawAny.casts ?? rawAny.cast;
  let parsedCast: MovieItem['cast'] = [];
  if (Array.isArray(rawCastField)) {
    parsedCast = rawCastField
      .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object' && c.name))
      .slice(0, 10)
      .map((c) => {
        const cleanName = String(c.name || '').trim();
        const character = String(c.character || c.role || '').trim();
        const rawPath = String(c.profile_path || c.profileUrl || '').trim();
        const profileUrl = rawPath
          ? rawPath.startsWith('http')
            ? rawPath
            : `https://image.tmdb.org/t/p/w185${rawPath.startsWith('/') ? rawPath : `/${rawPath}`}`
          : null;
        const parts = cleanName.split(/\s+/).filter(Boolean);
        const initials =
          parts.length >= 2
            ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
            : cleanName.slice(0, 2).toUpperCase() || 'SW';
        return {
          tmdbPersonId: Number(c.tmdb_id || c.tmdbPersonId || c.id) || undefined,
          name: cleanName,
          role: character || 'Cast',
          character: character || undefined,
          initials,
          profileUrl,
        };
      });
  }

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
    durationSeconds,
    durationLabel,
    rating,
    voteCount,
    popularity,
    type: String(rawAny.type || '').toLowerCase() === 'series' ? 'series' : 'movie',
    runtime: Number(rawAny.runtime || 0) > 0 ? Math.round(Number(rawAny.runtime)) : undefined,
    numberOfSeasons:
      Number(rawAny.number_of_seasons || rawAny.numberOfSeasons || 0) > 0
        ? Math.round(Number(rawAny.number_of_seasons || rawAny.numberOfSeasons))
        : undefined,
    numberOfEpisodes:
      Number(rawAny.number_of_episodes || rawAny.numberOfEpisodes || 0) > 0
        ? Math.round(Number(rawAny.number_of_episodes || rawAny.numberOfEpisodes))
        : undefined,
    seasons: Array.isArray(rawAny.seasons) ? (rawAny.seasons as MovieItem['seasons']) : undefined,
    status: typeof rawAny.status === 'string' && rawAny.status.trim() ? rawAny.status.trim() : undefined,
    trailerUrl: typeof rawAny.trailer_url === 'string' && rawAny.trailer_url.trim() ? rawAny.trailer_url.trim() : undefined,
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
    createdAt: row.created_at || undefined,
    views: 0,
    uploadedAt: row.created_at || 'StreamWilly',
    cast: parsedCast,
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
  type?: 'Movie' | 'Series' | 'movie' | 'series';
  year?: number;
  rating?: number;
  vote_count?: number;
  popularity?: number;
  duration?: string;
  duration_seconds?: number;
  runtime?: number;
  backdrop_url?: string;
  trailer_url?: string;
  number_of_seasons?: number;
  number_of_episodes?: number;
  seasons?: unknown[];
  status?: string;
  casts?: unknown[];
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
  if (typeof input.rating === 'number' && Number.isFinite(input.rating) && input.rating > 0) {
    basePayload.rating = Number(input.rating.toFixed(1));
  }
  if (typeof input.vote_count === 'number' && Number.isFinite(input.vote_count) && input.vote_count > 0) {
    basePayload.vote_count = Math.round(input.vote_count);
  }
  if (typeof input.popularity === 'number' && Number.isFinite(input.popularity) && input.popularity > 0) {
    basePayload.popularity = Number(input.popularity.toFixed(2));
  }
  if (typeof input.duration === 'string' && input.duration.trim()) {
    basePayload.duration = input.duration.trim();
  }
  if (typeof input.duration_seconds === 'number' && Number.isFinite(input.duration_seconds) && input.duration_seconds > 0) {
    basePayload.duration_seconds = Math.round(input.duration_seconds);
  }
  if (Array.isArray(input.casts) && input.casts.length > 0) {
    basePayload.casts = input.casts.slice(0, 10);
  }
  if (typeof input.runtime === 'number' && Number.isFinite(input.runtime) && input.runtime > 0) {
    basePayload.runtime = Math.round(input.runtime);
  }
  if (typeof input.backdrop_url === 'string' && input.backdrop_url.trim()) {
    basePayload.backdrop_url = input.backdrop_url.trim();
  }
  if (typeof input.trailer_url === 'string' && input.trailer_url.trim()) {
    basePayload.trailer_url = input.trailer_url.trim();
  }
  if (typeof input.number_of_seasons === 'number' && Number.isFinite(input.number_of_seasons) && input.number_of_seasons > 0) {
    basePayload.number_of_seasons = Math.round(input.number_of_seasons);
  }
  if (typeof input.number_of_episodes === 'number' && Number.isFinite(input.number_of_episodes) && input.number_of_episodes > 0) {
    basePayload.number_of_episodes = Math.round(input.number_of_episodes);
  }
  if (Array.isArray(input.seasons) && input.seasons.length > 0) {
    basePayload.seasons = input.seasons;
  }
  if (typeof input.status === 'string' && input.status.trim()) {
    basePayload.status = input.status.trim();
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

export interface SupabaseProfileRecord {
  id: string;
  email: string;
  name: string;
  created_at: string;
}

export interface SupabaseViewRow {
  id?: string | number;
  movie_id: string;
  user_id?: string | null;
  created_at: string;
}

/**
 * Supabase Auth SignUp helper without requiring SMTP/email confirmation.
 *
 * SETUP NOTE FOR SUPABASE DASHBOARD:
 * Go to Supabase Dashboard > Authentication > Providers > Email > Turn OFF "Confirm email"
 * so users receive an active session immediately upon signup without needing SMTP delivery.
 */
export async function signUpWithSupabaseAuth(params: {
  name: string;
  email: string;
  password: string;
  emailRedirectTo?: string;
}): Promise<{
  ok: boolean;
  userId?: string;
  email?: string;
  name?: string;
  createdAt?: string;
  hasSession: boolean;
  alreadyExists?: boolean;
  errorCode?: string;
  error?: string;
}> {
  const client = getSupabaseClient();
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanName = params.name.trim();
  const homeRedirect =
    params.emailRedirectTo ||
    (typeof window !== 'undefined' ? `${window.location.origin}/` : '/');

  try {
    const { data, error } = await client.auth.signUp({
      email: cleanEmail,
      password: params.password,
      options: {
        emailRedirectTo: homeRedirect,
        data: {
          name: cleanName,
          full_name: cleanName,
        },
      },
    });

    if (error) {
      const code = String((error as { code?: string }).code || '');
      const alreadyExists =
        /already registered|already exists|user_already_exists/i.test(
          `${error.message} ${code}`
        );
      return {
        ok: false,
        hasSession: false,
        alreadyExists,
        errorCode: code || undefined,
        error: error.message,
      };
    }

    // Supabase returns identities: [] when "Confirm email" is ON for an already-registered email
    const identitiesEmpty =
      Boolean(data.user) &&
      Array.isArray(data.user?.identities) &&
      data.user.identities.length === 0;

    let activeSession = data.session;
    if (!activeSession) {
      const signInRes = await client.auth
        .signInWithPassword({
          email: cleanEmail,
          password: params.password,
        })
        .catch(() => null);
      if (signInRes?.data?.session) {
        activeSession = signInRes.data.session;
      }
    }

    if (identitiesEmpty && !activeSession) {
      return {
        ok: false,
        hasSession: false,
        alreadyExists: true,
        errorCode: 'user_already_exists',
        error: 'An account with this email already exists. Please log in.',
      };
    }

    return {
      ok: Boolean(data.user),
      userId: data.user?.id,
      email: data.user?.email || cleanEmail,
      name: cleanName,
      createdAt: data.user?.created_at || new Date().toISOString(),
      hasSession: Boolean(activeSession),
    };
  } catch (err) {
    return {
      ok: false,
      hasSession: false,
      error: err instanceof Error ? err.message : 'Signup failed',
    };
  }
}

export async function signInWithSupabaseAuth(params: {
  email: string;
  password: string;
}): Promise<{
  ok: boolean;
  userId?: string;
  email?: string;
  name?: string;
  createdAt?: string;
  error?: string;
}> {
  const client = getSupabaseClient();
  const cleanEmail = params.email.trim().toLowerCase();
  try {
    const { data, error } = await client.auth.signInWithPassword({
      email: cleanEmail,
      password: params.password,
    });
    if (error || !data.user) {
      return {
        ok: false,
        error: error?.message || 'Invalid email or password.',
      };
    }
    const meta = (data.user.user_metadata || {}) as Record<string, unknown>;
    const resolvedName =
      String(meta.name || meta.full_name || cleanEmail.split('@')[0] || 'Viewer').trim();
    return {
      ok: true,
      userId: data.user.id,
      email: data.user.email || cleanEmail,
      name: resolvedName,
      createdAt: data.user.created_at || new Date().toISOString(),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Login failed.',
    };
  }
}

export async function upsertProfileToSupabase(
  profile: SupabaseProfileRecord,
  options?: {
    config?: Partial<SupabaseRuntimeConfig>;
    fetchImpl?: FetchLike;
  }
): Promise<{ ok: boolean; tableMissing?: boolean; error?: string }> {
  const cfg = { ...getSupabaseConfig(), ...options?.config };
  const fetchFn = options?.fetchImpl || fetch;
  if (!cfg.url || !cfg.publishableKey) {
    return { ok: false, error: 'Supabase configuration is missing.' };
  }

  try {
    const resp = await fetchFn(`${cfg.url}/rest/v1/profiles`, {
      method: 'POST',
      headers: buildSupabaseHeaders(cfg.publishableKey, {
        Prefer: 'resolution=merge-duplicates,return=minimal',
      }),
      body: JSON.stringify({
        id: profile.id,
        email: profile.email.trim().toLowerCase(),
        name: profile.name.trim(),
        created_at: profile.created_at || new Date().toISOString(),
      }),
    });
    if (resp.ok) {
      return { ok: true };
    }
    const errBody = (await resp.json().catch(() => null)) as PostgrestErrorPayload | null;
    if (errBody?.code === 'PGRST205') {
      return { ok: false, tableMissing: true, error: errBody.message };
    }
    // Retry plain insert without merge-duplicates if email constraint differs
    const retryResp = await fetchFn(`${cfg.url}/rest/v1/profiles`, {
      method: 'POST',
      headers: buildSupabaseHeaders(cfg.publishableKey, {
        Prefer: 'return=minimal',
      }),
      body: JSON.stringify({
        id: profile.id,
        email: profile.email.trim().toLowerCase(),
        name: profile.name.trim(),
        created_at: profile.created_at || new Date().toISOString(),
      }),
    });
    if (retryResp.ok || retryResp.status === 409) {
      return { ok: true };
    }
    return { ok: false, error: errBody?.message || `HTTP ${resp.status}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function recordViewToSupabase(
  params: {
    movie_id: string;
    user_id?: string | null;
    created_at?: string;
  },
  options?: {
    config?: Partial<SupabaseRuntimeConfig>;
    fetchImpl?: FetchLike;
  }
): Promise<{ ok: boolean; tableMissing?: boolean }> {
  const cfg = { ...getSupabaseConfig(), ...options?.config };
  const fetchFn = options?.fetchImpl || fetch;
  if (!cfg.url || !cfg.publishableKey || !params.movie_id) {
    return { ok: false };
  }

  try {
    const resp = await fetchFn(`${cfg.url}/rest/v1/views`, {
      method: 'POST',
      headers: buildSupabaseHeaders(cfg.publishableKey, {
        Prefer: 'return=minimal',
      }),
      body: JSON.stringify({
        movie_id: String(params.movie_id).trim(),
        user_id: params.user_id ? String(params.user_id).trim() : null,
        created_at: params.created_at || new Date().toISOString(),
      }),
    });

    const numericId = String(params.movie_id).replace(/^sb-/, '').trim();
    if (/^\d+$/.test(numericId)) {
      // Best-effort increment of view_count on Supabase Movies/movies table if column exists
      for (const tbl of TABLE_CANDIDATES) {
        const getResp = await fetchFn(
          `${cfg.url}/rest/v1/${encodeURIComponent(tbl)}?id=eq.${encodeURIComponent(numericId)}&select=id,view_count&limit=1`,
          { method: 'GET', headers: buildSupabaseHeaders(cfg.publishableKey) }
        ).catch(() => null);
        if (getResp && getResp.ok) {
          const rows = (await getResp.json().catch(() => [])) as Array<{
            id: number;
            view_count?: number | null;
          }>;
          const current = Number(rows?.[0]?.view_count || 0);
          await fetchFn(
            `${cfg.url}/rest/v1/${encodeURIComponent(tbl)}?id=eq.${encodeURIComponent(numericId)}`,
            {
              method: 'PATCH',
              headers: buildSupabaseHeaders(cfg.publishableKey, {
                Prefer: 'return=minimal',
              }),
              body: JSON.stringify({ view_count: current + 1 }),
            }
          ).catch(() => {});
          break;
        }
      }
    }

    if (resp.ok) return { ok: true };
    const errBody = (await resp.json().catch(() => null)) as PostgrestErrorPayload | null;
    if (errBody?.code === 'PGRST205') {
      return { ok: false, tableMissing: true };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

export async function fetchAdminAnalyticsFromSupabase(options?: {
  config?: Partial<SupabaseRuntimeConfig>;
  fetchImpl?: FetchLike;
}): Promise<{
  profiles: SupabaseProfileRecord[];
  profilesCount: number | null;
  views: SupabaseViewRow[];
  viewsCount: number | null;
  profilesTableMissing: boolean;
  viewsTableMissing: boolean;
}> {
  const cfg = { ...getSupabaseConfig(), ...options?.config };
  const fetchFn = options?.fetchImpl || fetch;
  if (!cfg.url || !cfg.publishableKey) {
    return {
      profiles: [],
      profilesCount: null,
      views: [],
      viewsCount: null,
      profilesTableMissing: true,
      viewsTableMissing: true,
    };
  }

  let profiles: SupabaseProfileRecord[] = [];
  let profilesCount: number | null = null;
  let profilesTableMissing = false;

  try {
    const profResp = await fetchFn(
      `${cfg.url}/rest/v1/profiles?select=id,email,name,created_at&order=created_at.desc&limit=500`,
      {
        method: 'GET',
        headers: buildSupabaseHeaders(cfg.publishableKey, {
          Prefer: 'count=exact',
        }),
      }
    );
    if (profResp.ok) {
      const contentRange = profResp.headers.get('content-range');
      if (contentRange && contentRange.includes('/')) {
        const totalStr = contentRange.split('/')[1];
        const parsed = Number(totalStr);
        if (Number.isFinite(parsed)) profilesCount = parsed;
      }
      const rows = (await profResp.json().catch(() => [])) as SupabaseProfileRecord[];
      profiles = Array.isArray(rows) ? rows : [];
      if (profilesCount === null) profilesCount = profiles.length;
    } else {
      const errBody = (await profResp.json().catch(() => null)) as PostgrestErrorPayload | null;
      if (errBody?.code === 'PGRST205') profilesTableMissing = true;
    }
  } catch {
    // ignore
  }

  let views: SupabaseViewRow[] = [];
  let viewsCount: number | null = null;
  let viewsTableMissing = false;

  try {
    const viewResp = await fetchFn(
      `${cfg.url}/rest/v1/views?select=id,movie_id,user_id,created_at&order=created_at.desc&limit=2000`,
      {
        method: 'GET',
        headers: buildSupabaseHeaders(cfg.publishableKey, {
          Prefer: 'count=exact',
        }),
      }
    );
    if (viewResp.ok) {
      const contentRange = viewResp.headers.get('content-range');
      if (contentRange && contentRange.includes('/')) {
        const totalStr = contentRange.split('/')[1];
        const parsed = Number(totalStr);
        if (Number.isFinite(parsed)) viewsCount = parsed;
      }
      const rows = (await viewResp.json().catch(() => [])) as SupabaseViewRow[];
      views = Array.isArray(rows) ? rows : [];
      if (viewsCount === null) viewsCount = views.length;
    } else {
      const errBody = (await viewResp.json().catch(() => null)) as PostgrestErrorPayload | null;
      if (errBody?.code === 'PGRST205') viewsTableMissing = true;
    }
  } catch {
    // ignore
  }

  return {
    profiles,
    profilesCount,
    views,
    viewsCount,
    profilesTableMissing,
    viewsTableMissing,
  };
}

export async function fetchVaultKeyFromSupabase(
  keyName: string,
  options?: {
    config?: Partial<SupabaseRuntimeConfig>;
    fetchImpl?: FetchLike;
  }
): Promise<{
  ok: boolean;
  value: string;
  tableMissing?: boolean;
  error?: string;
}> {
  const cfg = { ...getSupabaseConfig(), ...options?.config };
  const fetchFn = options?.fetchImpl || fetch;
  const cleanKey = String(keyName || '').trim();
  if (!cfg.url || !cfg.publishableKey || !cleanKey) {
    return { ok: false, value: '', error: 'Missing Supabase config or key name.' };
  }

  try {
    const resp = await fetchFn(
      `${cfg.url}/rest/v1/vault_settings?key=eq.${encodeURIComponent(cleanKey)}&select=key,value&limit=1`,
      {
        method: 'GET',
        headers: buildSupabaseHeaders(cfg.publishableKey),
      }
    );
    if (resp.ok) {
      const rows = (await resp.json().catch(() => [])) as Array<{
        key?: string;
        value?: string | null;
      }>;
      const val = String(rows?.[0]?.value || '').trim();
      return { ok: true, value: val };
    }
    const errBody = (await resp.json().catch(() => null)) as PostgrestErrorPayload | null;
    if (errBody?.code === 'PGRST205') {
      return { ok: false, value: '', tableMissing: true, error: errBody.message };
    }
    return {
      ok: false,
      value: '',
      error: formatSupabaseErrorMessage('vault_settings', resp.status, errBody),
    };
  } catch (err) {
    return {
      ok: false,
      value: '',
      error: err instanceof Error ? err.message : 'Network error reading vault_settings.',
    };
  }
}

export async function upsertVaultKeyToSupabase(
  keyName: string,
  value: string,
  options?: {
    config?: Partial<SupabaseRuntimeConfig>;
    fetchImpl?: FetchLike;
  }
): Promise<{
  ok: boolean;
  tableMissing?: boolean;
  error?: string;
}> {
  const cfg = { ...getSupabaseConfig(), ...options?.config };
  const fetchFn = options?.fetchImpl || fetch;
  const cleanKey = String(keyName || '').trim();
  if (!cfg.url || !cfg.publishableKey || !cleanKey) {
    return { ok: false, error: 'Missing Supabase config or key name.' };
  }

  const payload = {
    key: cleanKey,
    value: String(value || '').trim(),
    updated_at: new Date().toISOString(),
  };

  try {
    const resp = await fetchFn(
      `${cfg.url}/rest/v1/vault_settings?on_conflict=key`,
      {
        method: 'POST',
        headers: buildSupabaseHeaders(cfg.publishableKey, {
          Prefer: 'resolution=merge-duplicates,return=minimal',
        }),
        body: JSON.stringify(payload),
      }
    );
    if (resp.ok) {
      return { ok: true };
    }
    const errBody = (await resp.json().catch(() => null)) as PostgrestErrorPayload | null;
    if (errBody?.code === 'PGRST205') {
      return { ok: false, tableMissing: true, error: errBody.message };
    }
    return {
      ok: false,
      error: formatSupabaseErrorMessage('vault_settings', resp.status, errBody),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error saving vault_settings.',
    };
  }
}

// ============================================================================
// MOVIE SUBTITLES (StreamWilly Own .srt / .vtt — movie_subtitles table)
// ============================================================================

export async function fetchSubtitlesFromSupabase(
  movieId?: string,
  options?: {
    config?: Partial<SupabaseRuntimeConfig>;
    fetchImpl?: FetchLike;
  }
): Promise<{
  ok: boolean;
  subtitles: MovieSubtitleTrack[];
  tableMissing?: boolean;
  error?: string;
}> {
  const cfg = { ...getSupabaseConfig(), ...options?.config };
  const fetchFn = options?.fetchImpl || fetch;
  if (!cfg.url || !cfg.publishableKey) {
    return { ok: false, subtitles: [], error: 'Missing Supabase config.' };
  }

  const filter = movieId ? `&movie_id=eq.${encodeURIComponent(movieId)}` : '';
  try {
    const resp = await fetchFn(
      `${cfg.url}/rest/v1/movie_subtitles?select=id,movie_id,language,file_name,file_url,srt_content,created_at&order=created_at.desc${filter}`,
      {
        method: 'GET',
        headers: buildSupabaseHeaders(cfg.publishableKey),
      }
    );
    if (resp.ok) {
      const rows = (await resp.json().catch(() => [])) as Array<{
        id?: string;
        movie_id?: string;
        language?: string;
        file_name?: string;
        file_url?: string;
        srt_content?: string;
        created_at?: string;
      }>;
      const subtitles: MovieSubtitleTrack[] = Array.isArray(rows)
        ? rows
            .filter((r) => r && r.movie_id && r.language)
            .map((r) => ({
              id: String(r.id || `sub-${r.movie_id}-${r.language}`),
              movieId: String(r.movie_id),
              language: String(r.language),
              fileName: String(r.file_name || `${r.language}.srt`),
              fileUrl: r.file_url ? String(r.file_url) : undefined,
              srtContent: String(r.srt_content || ''),
              createdAt: String(r.created_at || new Date().toISOString()),
            }))
        : [];
      return { ok: true, subtitles };
    }
    const errBody = (await resp.json().catch(() => null)) as PostgrestErrorPayload | null;
    if (errBody?.code === 'PGRST205') {
      return { ok: false, subtitles: [], tableMissing: true, error: errBody.message };
    }
    return {
      ok: false,
      subtitles: [],
      error: formatSupabaseErrorMessage('movie_subtitles', resp.status, errBody),
    };
  } catch (err) {
    return {
      ok: false,
      subtitles: [],
      error: err instanceof Error ? err.message : 'Network error reading movie_subtitles.',
    };
  }
}

export async function upsertSubtitleToSupabase(
  track: MovieSubtitleTrack,
  options?: {
    config?: Partial<SupabaseRuntimeConfig>;
    fetchImpl?: FetchLike;
  }
): Promise<{
  ok: boolean;
  tableMissing?: boolean;
  error?: string;
}> {
  const cfg = { ...getSupabaseConfig(), ...options?.config };
  const fetchFn = options?.fetchImpl || fetch;
  if (!cfg.url || !cfg.publishableKey) {
    return { ok: false, error: 'Missing Supabase config.' };
  }
  try {
    const resp = await fetchFn(`${cfg.url}/rest/v1/movie_subtitles`, {
      method: 'POST',
      headers: buildSupabaseHeaders(cfg.publishableKey, {
        Prefer: 'resolution=merge-duplicates,return=minimal',
      }),
      body: JSON.stringify({
        id: track.id,
        movie_id: track.movieId,
        language: track.language,
        file_name: track.fileName,
        file_url: track.fileUrl || null,
        srt_content: track.srtContent,
        created_at: track.createdAt,
      }),
    });
    if (resp.ok) return { ok: true };
    const errBody = (await resp.json().catch(() => null)) as PostgrestErrorPayload | null;
    if (errBody?.code === 'PGRST205') {
      return { ok: false, tableMissing: true, error: errBody.message };
    }
    return {
      ok: false,
      error: formatSupabaseErrorMessage('movie_subtitles', resp.status, errBody),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error saving movie_subtitles.',
    };
  }
}

export async function deleteSubtitleFromSupabase(
  id: string,
  options?: {
    config?: Partial<SupabaseRuntimeConfig>;
    fetchImpl?: FetchLike;
  }
): Promise<{ ok: boolean; tableMissing?: boolean; error?: string }> {
  const cfg = { ...getSupabaseConfig(), ...options?.config };
  const fetchFn = options?.fetchImpl || fetch;
  if (!cfg.url || !cfg.publishableKey || !id) {
    return { ok: false, error: 'Missing Supabase config or subtitle id.' };
  }
  try {
    const resp = await fetchFn(
      `${cfg.url}/rest/v1/movie_subtitles?id=eq.${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        headers: buildSupabaseHeaders(cfg.publishableKey),
      }
    );
    if (resp.ok) return { ok: true };
    const errBody = (await resp.json().catch(() => null)) as PostgrestErrorPayload | null;
    if (errBody?.code === 'PGRST205') {
      return { ok: false, tableMissing: true, error: errBody.message };
    }
    return {
      ok: false,
      error: formatSupabaseErrorMessage('movie_subtitles', resp.status, errBody),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error deleting movie_subtitles.',
    };
  }
}


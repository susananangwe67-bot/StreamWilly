import type { CastMember, MovieItem } from '../types/streamwilly';
import {
  fetchTmdbDirectById,
  formatRuntimeMinutesLabel,
  searchTmdbDirectByName,
} from './tmdbLookup';

export interface LiveTmdbEnrichment {
  tmdbId: number | null;
  rating: number;
  voteCount: number;
  runtimeMinutes: number;
  durationLabel: string;
  year: number;
  overview: string;
  genres: string[];
  cast: CastMember[];
  fetchedAt: number;
}

const CACHE_PREFIX = 'streamwilly_tmdb_cache_v1_';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export function formatRuntime(minutes?: number | null): string {
  return formatRuntimeMinutesLabel(minutes);
}

/**
 * Strip broken placeholder durations like "0:", "0:00", "0h 0m", "0m", "N/A".
 */
export function sanitizeDurationLabel(raw?: string | null): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^(0+:0*|0+h\s*0*m?|0+m|0+|n\/a|—|-)$/i.test(s)) return '';
  if (s.endsWith(':') && /^0+:/.test(s)) return '';
  return s;
}

function getCacheKey(movie: Pick<MovieItem, 'id' | 'tmdbId' | 'title'>): string {
  if (movie.tmdbId && Number(movie.tmdbId) > 0) return `${CACHE_PREFIX}id_${movie.tmdbId}`;
  const slug = String(movie.title || movie.id || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  return `${CACHE_PREFIX}title_${slug || movie.id}`;
}

export function getCachedTmdbEnrichment(
  movie: Pick<MovieItem, 'id' | 'tmdbId' | 'title'>
): LiveTmdbEnrichment | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(getCacheKey(movie));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LiveTmdbEnrichment;
    if (!parsed || typeof parsed.fetchedAt !== 'number') return null;
    if (Date.now() - parsed.fetchedAt > CACHE_TTL_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveCachedTmdbEnrichment(
  movie: Pick<MovieItem, 'id' | 'tmdbId' | 'title'>,
  data: LiveTmdbEnrichment
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(getCacheKey(movie), JSON.stringify(data));
    if (data.tmdbId && Number(data.tmdbId) > 0) {
      window.localStorage.setItem(`${CACHE_PREFIX}id_${data.tmdbId}`, JSON.stringify(data));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function readClientTmdbApiKey(): string {
  const envKey = String(
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env
      ?.VITE_TMDB_API_KEY || ''
  ).trim();
  if (envKey) return envKey;
  if (typeof window === 'undefined' || !window.localStorage) return '';
  try {
    const vaultRaw = window.localStorage.getItem('streamwilly_admin_vault_v1');
    if (vaultRaw) {
      const parsed = JSON.parse(vaultRaw) as { tmdbApiKey?: string };
      if (parsed?.tmdbApiKey?.trim()) return parsed.tmdbApiKey.trim();
    }
    const direct = window.localStorage.getItem('streamwilly_tmdb_api_key');
    if (direct?.trim()) return direct.trim();
  } catch {
    // ignore
  }
  return '';
}

const inFlight = new Map<string, Promise<LiveTmdbEnrichment | null>>();

function cleanSearchTitle(rawTitle: string): string {
  return String(rawTitle || '')
    .replace(/\s*[-|–]\s*full\s+movie.*/i, '')
    .replace(/\(\d{4}\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function fetchLiveTmdbEnrichment(
  movie: Pick<MovieItem, 'id' | 'tmdbId' | 'title' | 'type'>
): Promise<LiveTmdbEnrichment | null> {
  const cached = getCachedTmdbEnrichment(movie);
  if (cached) return cached;

  const key = getCacheKey(movie);
  const existing = inFlight.get(key);
  if (existing) return existing;

  const task = (async (): Promise<LiveTmdbEnrichment | null> => {
    const tmdbKey = readClientTmdbApiKey();
    const preferredKind: 'movie' | 'tv' = movie.type === 'series' ? 'tv' : 'movie';
    const cleanTitle = cleanSearchTitle(movie.title);

    let resolvedId = movie.tmdbId && Number(movie.tmdbId) > 0 ? Number(movie.tmdbId) : 0;

    // 1. Direct browser TMDB fetch when a client key is available
    if (tmdbKey) {
      if (!resolvedId && cleanTitle) {
        const searchRes = await searchTmdbDirectByName(cleanTitle, tmdbKey, 1, preferredKind);
        if (searchRes.ok && searchRes.results.length > 0) {
          resolvedId = searchRes.results[0].tmdbId;
        }
      }
      if (resolvedId > 0) {
        const detailRes = await fetchTmdbDirectById(resolvedId, tmdbKey, preferredKind);
        if (detailRes.ok && detailRes.data) {
          const d = detailRes.data;
          const payload: LiveTmdbEnrichment = {
            tmdbId: d.tmdbId,
            rating: typeof d.rating === 'number' && d.rating > 0 ? Number(d.rating.toFixed(1)) : 0,
            voteCount: typeof d.voteCount === 'number' && d.voteCount > 0 ? Math.round(d.voteCount) : 0,
            runtimeMinutes: typeof d.runtimeMinutes === 'number' && d.runtimeMinutes > 0 ? Math.round(d.runtimeMinutes) : 0,
            durationLabel: formatRuntime(d.runtimeMinutes),
            year: typeof d.year === 'number' && d.year > 1900 ? d.year : 0,
            overview: d.overview || '',
            genres: Array.isArray(d.genres) ? d.genres : [],
            cast: Array.isArray(d.cast) ? d.cast.slice(0, 10) : [],
            fetchedAt: Date.now(),
          };
          saveCachedTmdbEnrichment(movie, payload);
          return payload;
        }
      }
    }

    // 2. Fallback to server-side /api/tmdb proxy (uses server vault/env TMDB_API_KEY)
    try {
      const params = new URLSearchParams();
      if (resolvedId > 0) {
        params.set('tmdbId', String(resolvedId));
        params.set('kind', preferredKind);
      } else if (cleanTitle) {
        params.set('title', cleanTitle);
        params.set('kind', preferredKind);
      } else {
        return null;
      }
      const headers: HeadersInit = tmdbKey ? { 'x-tmdb-key': tmdbKey } : {};
      const resp = await fetch(`/api/tmdb?${params.toString()}`, { headers });
      if (!resp.ok) return null;
      const json = (await resp.json().catch(() => null)) as Record<string, any> | null;
      if (!json || !json.found) return null;

      const runtimeMinutes =
        typeof json.runtimeMinutes === 'number' && json.runtimeMinutes > 0
          ? Math.round(json.runtimeMinutes)
          : 0;
      const cast: CastMember[] = Array.isArray(json.cast)
        ? json.cast.slice(0, 10).map((c: Record<string, any>) => {
            const name = String(c.name || '').trim();
            const character = String(c.character || c.role || '').trim();
            const rawPath = String(c.profile_path || c.profileUrl || '').trim();
            const profileUrl = rawPath
              ? rawPath.startsWith('http')
                ? rawPath
                : `https://image.tmdb.org/t/p/w185${rawPath.startsWith('/') ? rawPath : `/${rawPath}`}`
              : null;
            const initials =
              name
                .split(/\s+/)
                .slice(0, 2)
                .map((p) => p[0]?.toUpperCase() || '')
                .join('') || 'SW';
            return {
              tmdbPersonId: Number(c.tmdbPersonId || c.id) || undefined,
              name,
              role: character || 'Cast',
              character: character || undefined,
              initials,
              profileUrl,
            };
          })
        : [];

      const payload: LiveTmdbEnrichment = {
        tmdbId: Number(json.tmdbId) > 0 ? Number(json.tmdbId) : resolvedId || null,
        rating:
          typeof json.rating === 'number' && json.rating > 0
            ? Number(json.rating.toFixed(1))
            : 0,
        voteCount:
          typeof json.voteCount === 'number' && json.voteCount > 0
            ? Math.round(json.voteCount)
            : 0,
        runtimeMinutes,
        durationLabel: formatRuntime(runtimeMinutes),
        year: typeof json.year === 'number' && json.year > 1900 ? Math.round(json.year) : 0,
        overview: typeof json.overview === 'string' ? json.overview.trim() : '',
        genres: Array.isArray(json.genres) ? json.genres : [],
        cast,
        fetchedAt: Date.now(),
      };
      saveCachedTmdbEnrichment(movie, payload);
      return payload;
    } catch {
      return null;
    }
  })();

  inFlight.set(key, task);
  try {
    return await task;
  } finally {
    inFlight.delete(key);
  }
}

export function mergeMovieWithEnrichment(
  movie: MovieItem,
  enrichment?: LiveTmdbEnrichment | null
): MovieItem {
  if (!enrichment) {
    return {
      ...movie,
      durationLabel: sanitizeDurationLabel(movie.durationLabel),
    };
  }
  const cleanDur = sanitizeDurationLabel(movie.durationLabel) || enrichment.durationLabel;
  return {
    ...movie,
    tmdbId: movie.tmdbId || enrichment.tmdbId || undefined,
    rating: movie.rating > 0 ? movie.rating : enrichment.rating,
    voteCount: (movie.voteCount || 0) > 0 ? movie.voteCount : enrichment.voteCount,
    year: movie.year > 0 ? movie.year : enrichment.year,
    durationLabel: cleanDur,
    durationSeconds:
      movie.durationSeconds > 0
        ? movie.durationSeconds
        : enrichment.runtimeMinutes > 0
          ? enrichment.runtimeMinutes * 60
          : 0,
    description:
      movie.description && movie.description !== 'Full-length feature presentation.'
        ? movie.description
        : enrichment.overview || movie.description,
    cast:
      Array.isArray(movie.cast) && movie.cast.length > 0
        ? movie.cast
        : enrichment.cast,
    genres:
      Array.isArray(movie.genres) && movie.genres.length > 0
        ? movie.genres
        : enrichment.genres,
  };
}

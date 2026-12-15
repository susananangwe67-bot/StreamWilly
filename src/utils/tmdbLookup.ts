import type { CastMember, CategoryKey } from '../types/streamwilly';
import { extractTopCastFromCredits, type RawTmdbCredit } from './tmdbParser';

export const CURATED_TMDB_MOVIE_IDS = {
  journeyToCenter: 10994,
  tearsOfSteel: 141991,
  highSpeedHeist: 104059,
  dutchKills: 341089,
  theShooter: 1082,
  stoneOfDestiny: 12097,
  loveOnTheSide: 42527,
} as const;

export const TMDB_MISSING_KEY_MESSAGE =
  'TMDB API Key Missing - Add in Settings';
export const TMDB_INVALID_KEY_401_MESSAGE =
  'TMDB Key Wrong - 401 - Check Key in Vault - Did you paste v4 Token (eyJ) instead of v3 Key (32 chars)?';
export const TMDB_INVALID_KEY_MESSAGE = TMDB_INVALID_KEY_401_MESSAGE;
export const TMDB_NOT_FOUND_404_MESSAGE =
  'TMDB ID Not Found - Try Search by Name';
export const TMDB_NETWORK_ERROR_MESSAGE = 'No Internet / TMDB Down';

export type TmdbKeySource = 'Vault' | 'Env' | 'Missing';

export interface TmdbSearchResultItem {
  tmdbId: number;
  kind: 'movie' | 'tv';
  title: string;
  year: number | null;
  rating: number | null;
  voteCount?: number | null;
  popularity?: number | null;
  overview: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  genres: string[];
}

export function formatRuntimeMinutesLabel(minutes?: number | null): string {
  const mins = typeof minutes === 'number' && Number.isFinite(minutes) ? Math.round(minutes) : 0;
  if (mins <= 0) return '';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

export const SUPABASE_VAULT_SETTINGS_SQL = `CREATE TABLE IF NOT EXISTS public.vault_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.vault_settings TO anon, authenticated;`;

/**
 * Extracts a clean 11-character YouTube video ID and returns a stripped clean URL
 * (removing ?si=... and all tracking parameters).
 */
export function stripYouTubeTrackingParams(input: string): {
  videoId: string;
  cleanUrl: string;
} {
  const trimmed = String(input || '').trim();
  if (!trimmed) return { videoId: '', cleanUrl: '' };

  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return {
      videoId: trimmed,
      cleanUrl: `https://youtu.be/${trimmed}`,
    };
  }

  let videoId = '';
  try {
    const withProto = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const parsed = new URL(withProto);
    const host = parsed.hostname.toLowerCase();

    if (host === 'youtu.be' || host.endsWith('.youtu.be')) {
      const seg = parsed.pathname.split('/').filter(Boolean)[0] || '';
      if (/^[a-zA-Z0-9_-]{11}$/.test(seg)) videoId = seg;
    } else if (host.includes('youtube.com') || host.includes('youtube-nocookie.com')) {
      const vParam = parsed.searchParams.get('v') || '';
      if (/^[a-zA-Z0-9_-]{11}$/.test(vParam)) {
        videoId = vParam;
      } else {
        const parts = parsed.pathname.split('/').filter(Boolean);
        const markerIdx = parts.findIndex((p) =>
          ['embed', 'shorts', 'live', 'v'].includes(p.toLowerCase())
        );
        const candidate = markerIdx >= 0 ? parts[markerIdx + 1] || '' : '';
        if (/^[a-zA-Z0-9_-]{11}$/.test(candidate)) {
          videoId = candidate;
        }
      }
    }
  } catch {
    // fallback regex extraction
  }

  if (!videoId) {
    const match = trimmed.match(/(?:v=|\/embed\/|youtu\.be\/|\/shorts\/)([a-zA-Z0-9_-]{11})/);
    if (match?.[1]) videoId = match[1];
  }

  if (!videoId) return { videoId: '', cleanUrl: trimmed };
  return {
    videoId,
    cleanUrl: `https://youtu.be/${videoId}`,
  };
}

/**
 * Automatically maps TMDB genre/origin metadata to a StreamWilly category.
 * Never forces 'Kenyan Movies' unless explicitly matching Kenyan origin.
 */
export function mapTmdbGenresToCategory(
  genres: Array<{ id?: number; name?: string } | string>,
  originCountries: string[] = []
): Exclude<CategoryKey, 'All'> {
  const countries = originCountries.map((c) => c.trim().toUpperCase());
  if (countries.includes('KE')) return 'Kenyan Movies';
  if (countries.includes('NG')) return 'Nollywood';
  if (countries.includes('IN')) return 'Bollywood';

  const names = genres.map((g) =>
    (typeof g === 'string' ? g : String(g?.name || '')).toLowerCase()
  );
  if (names.some((n) => n.includes('nollywood'))) return 'Nollywood';
  if (names.some((n) => n.includes('bollywood'))) return 'Bollywood';
  return 'Hollywood Action';
}

export function buildTmdbPosterUrl(
  posterPath?: string | null,
  size: 'w500' | 'w780' | 'original' = 'w500'
): string {
  const clean = String(posterPath || '').trim();
  if (!clean) return '';
  if (/^https?:\/\//i.test(clean)) return clean;
  return `https://image.tmdb.org/t/p/${size}${clean.startsWith('/') ? clean : `/${clean}`}`;
}

export const TMDB_API_BASE_URL = 'https://api.themoviedb.org/3';

const CLIENT_TMDB_GENRE_MAP: Record<number, string> = {
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10402: 'Music',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Sci-Fi',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
  10759: 'Action & Adventure',
  10765: 'Sci-Fi & Fantasy',
};

export function extractTmdbIdClient(rawInput: string): number | null {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return null;
  if (/^\d{2,10}$/.test(trimmed)) return Number(trimmed);
  const match = trimmed.match(/themoviedb\.org\/(?:movie|tv)\/(\d{2,10})/i);
  return match?.[1] ? Number(match[1]) : null;
}

export function redactTmdbUrl(rawUrl: string): string {
  return String(rawUrl || '').replace(/([?&]api_key=)[^&]+/gi, '$1***');
}

export function formatTmdbDiagnosticError(
  status: number | string,
  message: string,
  url: string,
  keyLength: number
): string {
  return `TMDB Error: ${status} ${message} - URL: ${redactTmdbUrl(url)} - Key length: ${keyLength}`;
}

function buildDirectTmdbRequest(
  path: string,
  params: Record<string, string>,
  rawKey: string
): { url: string; headers: Record<string, string>; isV4: boolean } {
  const cleanKey = String(rawKey || '').trim();
  const isV4 = cleanKey.startsWith('eyJ') || cleanKey.length > 48;
  const u = new URL(`${TMDB_API_BASE_URL}${path}`);
  for (const [k, v] of Object.entries(params)) {
    u.searchParams.set(k, v);
  }
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (isV4) {
    headers.Authorization = `Bearer ${cleanKey}`;
  } else {
    u.searchParams.set('api_key', cleanKey);
  }
  return { url: u.toString(), headers, isV4 };
}

function pickDirectTrailerYoutubeKey(
  results?: Array<{ key?: string; site?: string; type?: string; official?: boolean }>
): string | null {
  const vids = (results || []).filter(
    (v) => v.site === 'YouTube' && typeof v.key === 'string' && v.key.trim().length > 3
  );
  if (vids.length === 0) return null;
  const officialTrailer = vids.find((v) => v.official && v.type === 'Trailer');
  if (officialTrailer?.key) return officialTrailer.key;
  const anyTrailer = vids.find((v) => v.type === 'Trailer');
  if (anyTrailer?.key) return anyTrailer.key;
  const teaser = vids.find((v) => v.type === 'Teaser');
  return (teaser || vids[0])?.key || null;
}

export interface DirectTmdbDetailsPayload {
  tmdbId: number;
  kind: 'movie' | 'tv';
  title: string | null;
  overview: string | null;
  year: number | null;
  rating: number | null;
  voteCount: number | null;
  popularity: number | null;
  runtimeMinutes: number | null;
  posterUrl: string | null;
  backdropUrl: string | null;
  genres: string[];
  originCountries: string[];
  suggestedCategory: Exclude<CategoryKey, 'All'>;
  trailerYoutubeId: string | null;
  numberOfSeasons?: number | null;
  numberOfEpisodes?: number | null;
  status?: string | null;
  seasons?: Array<{
    seasonNumber: number;
    name: string;
    episodeCount?: number;
    posterUrl?: string | null;
  }>;
  cast?: CastMember[];
}

export async function fetchTmdbDirectById(
  tmdbId: number,
  rawKey: string,
  preferredKind: 'movie' | 'tv' = 'movie'
): Promise<{
  ok: boolean;
  statusCode: number;
  networkOrCorsError?: boolean;
  data?: DirectTmdbDetailsPayload;
  error?: string;
  diagnostic?: string;
}> {
  const cleanKey = String(rawKey || '').trim();
  const keyLen = cleanKey.length;
  if (!cleanKey) {
    const msg =
      'Key is undefined in fetch, but Vault shows Ready - Vault state not passed to Movies page';
    console.error(msg, { keyLength: 0 });
    return { ok: false, statusCode: 0, error: msg, diagnostic: msg };
  }

  const kinds: Array<'movie' | 'tv'> =
    preferredKind === 'tv' ? ['tv', 'movie'] : ['movie', 'tv'];

  let lastUrl = `${TMDB_API_BASE_URL}/${preferredKind}/${tmdbId}?append_to_response=videos,credits`;

  for (const kind of kinds) {
    const req = buildDirectTmdbRequest(
      `/${kind}/${tmdbId}`,
      { append_to_response: 'videos,credits' },
      cleanKey
    );
    lastUrl = req.url;

    try {
      const resp = await fetch(req.url, {
        method: 'GET',
        mode: 'cors',
        headers: req.headers,
      });

      if (resp.status === 401 || resp.status === 403) {
        const diag = formatTmdbDiagnosticError(
          resp.status,
          'Wrong Key',
          req.url,
          keyLen
        );
        console.error(diag);
        return {
          ok: false,
          statusCode: 401,
          error: TMDB_INVALID_KEY_401_MESSAGE,
          diagnostic: diag,
        };
      }

      if (resp.status === 404) {
        continue;
      }

      if (!resp.ok) {
        const diag = formatTmdbDiagnosticError(
          resp.status,
          resp.statusText || 'Request Failed',
          req.url,
          keyLen
        );
        console.error(diag);
        return {
          ok: false,
          statusCode: resp.status,
          error: diag,
          diagnostic: diag,
        };
      }

      const raw = (await resp.json()) as {
        id?: number;
        title?: string;
        name?: string;
        overview?: string;
        poster_path?: string | null;
        backdrop_path?: string | null;
        release_date?: string;
        first_air_date?: string;
        vote_average?: number;
        vote_count?: number;
        popularity?: number;
        runtime?: number;
        episode_run_time?: number[];
        number_of_seasons?: number;
        number_of_episodes?: number;
        status?: string;
        seasons?: Array<{
          season_number?: number;
          name?: string;
          episode_count?: number;
          poster_path?: string | null;
        }>;
        origin_country?: string[];
        production_countries?: Array<{ iso_3166_1?: string }>;
        genres?: Array<{ id?: number; name?: string }>;
        credits?: { cast?: RawTmdbCredit[] };
        videos?: {
          results?: Array<{ key?: string; site?: string; type?: string; official?: boolean }>;
        };
      };

      const rawDate = raw.release_date || raw.first_air_date || '';
      const parsedYear = Number(rawDate.slice(0, 4));
      const genres = (raw.genres || [])
        .map((g) => String(g.name || '').trim())
        .filter(Boolean)
        .slice(0, 3);
      const originCountries = Array.from(
        new Set([
          ...(raw.origin_country || []),
          ...((raw.production_countries || [])
            .map((c) => c.iso_3166_1 || '')
            .filter(Boolean)),
        ])
      );
      const runtimeMinutes =
        typeof raw.runtime === 'number' && raw.runtime > 0
          ? raw.runtime
          : Array.isArray(raw.episode_run_time) && raw.episode_run_time[0] > 0
            ? raw.episode_run_time[0]
            : null;

      return {
        ok: true,
        statusCode: 200,
        data: {
          tmdbId: raw.id || tmdbId,
          kind,
          title: (raw.title || raw.name || '').trim() || null,
          overview: raw.overview?.trim() || null,
          year: parsedYear >= 1915 && parsedYear <= 2035 ? parsedYear : null,
          rating:
            typeof raw.vote_average === 'number' && raw.vote_average > 0
              ? Number(raw.vote_average.toFixed(1))
              : null,
          voteCount:
            typeof raw.vote_count === 'number' && Number.isFinite(raw.vote_count) && raw.vote_count >= 0
              ? Math.round(raw.vote_count)
              : null,
          popularity:
            typeof raw.popularity === 'number' && Number.isFinite(raw.popularity) && raw.popularity >= 0
              ? Number(raw.popularity.toFixed(2))
              : null,
          runtimeMinutes,
          posterUrl: raw.poster_path ? buildTmdbPosterUrl(raw.poster_path, 'w500') : null,
          backdropUrl: raw.backdrop_path
            ? buildTmdbPosterUrl(raw.backdrop_path, 'w780')
            : null,
          genres,
          originCountries,
          suggestedCategory: mapTmdbGenresToCategory(genres, originCountries),
          trailerYoutubeId: pickDirectTrailerYoutubeKey(raw.videos?.results),
          numberOfSeasons:
            typeof raw.number_of_seasons === 'number' && raw.number_of_seasons > 0
              ? Math.round(raw.number_of_seasons)
              : null,
          numberOfEpisodes:
            typeof raw.number_of_episodes === 'number' && raw.number_of_episodes > 0
              ? Math.round(raw.number_of_episodes)
              : null,
          status: typeof raw.status === 'string' && raw.status.trim() ? raw.status.trim() : null,
          seasons: Array.isArray(raw.seasons)
            ? raw.seasons
                .filter((s) => (s.season_number ?? 0) > 0)
                .map((s) => ({
                  seasonNumber: Math.round(s.season_number || 1),
                  name: String(s.name || `Season ${s.season_number || 1}`).trim(),
                  episodeCount: typeof s.episode_count === 'number' ? Math.round(s.episode_count) : 0,
                  posterUrl: s.poster_path ? buildTmdbPosterUrl(s.poster_path, 'w500') : null,
                }))
            : undefined,
          cast: extractTopCastFromCredits(raw.credits?.cast, 10),
        },
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network / CORS Error';
      const diag = formatTmdbDiagnosticError('NETWORK/CORS', msg, req.url, keyLen);
      console.error(diag);
      return {
        ok: false,
        statusCode: 0,
        networkOrCorsError: true,
        error: diag,
        diagnostic: diag,
      };
    }
  }

  const diag404 = formatTmdbDiagnosticError(404, 'Movie Not Found', lastUrl, keyLen);
  console.error(diag404);
  return {
    ok: false,
    statusCode: 404,
    error: 'Movie Not Found - 404',
    diagnostic: diag404,
  };
}

export async function searchTmdbDirectByName(
  query: string,
  rawKey: string,
  limit = 5,
  mediaType: 'multi' | 'movie' | 'tv' = 'multi'
): Promise<{
  ok: boolean;
  statusCode: number;
  networkOrCorsError?: boolean;
  results: TmdbSearchResultItem[];
  error?: string;
  diagnostic?: string;
}> {
  const cleanKey = String(rawKey || '').trim();
  const keyLen = cleanKey.length;
  const cleanQuery = String(query || '').trim();
  if (!cleanKey) {
    const msg =
      'Key is undefined in fetch, but Vault shows Ready - Vault state not passed to Movies page';
    console.error(msg, { keyLength: 0 });
    return { ok: false, statusCode: 0, results: [], error: msg, diagnostic: msg };
  }

  const movReq = buildDirectTmdbRequest(
    '/search/movie',
    { query: cleanQuery, include_adult: 'false', page: '1' },
    cleanKey
  );
  const tvReq = buildDirectTmdbRequest(
    '/search/tv',
    { query: cleanQuery, include_adult: 'false', page: '1' },
    cleanKey
  );

  try {
    const [movResp, tvResp] = await Promise.all([
      mediaType === 'tv'
        ? Promise.resolve(new Response(JSON.stringify({ results: [] }), { status: 200 }))
        : fetch(movReq.url, { method: 'GET', mode: 'cors', headers: movReq.headers }),
      mediaType === 'movie'
        ? Promise.resolve(new Response(JSON.stringify({ results: [] }), { status: 200 }))
        : fetch(tvReq.url, { method: 'GET', mode: 'cors', headers: tvReq.headers }),
    ]);

    if (
      movResp.status === 401 ||
      movResp.status === 403 ||
      tvResp.status === 401 ||
      tvResp.status === 403
    ) {
      const diag = formatTmdbDiagnosticError(401, 'Wrong Key', movReq.url, keyLen);
      console.error(diag);
      return {
        ok: false,
        statusCode: 401,
        results: [],
        error: TMDB_INVALID_KEY_401_MESSAGE,
        diagnostic: diag,
      };
    }

    type Row = {
      id: number;
      title?: string;
      name?: string;
      overview?: string;
      poster_path?: string | null;
      backdrop_path?: string | null;
      release_date?: string;
      first_air_date?: string;
      vote_average?: number;
      popularity?: number;
      genre_ids?: number[];
    };
    const movJson = movResp.ok ? ((await movResp.json()) as { results?: Row[] }) : { results: [] };
    const tvJson = tvResp.ok ? ((await tvResp.json()) as { results?: Row[] }) : { results: [] };

    const combined: Array<TmdbSearchResultItem & { popularity: number }> = [];
    for (const r of movJson.results || []) {
      if (!r.id || !r.title) continue;
      const y = Number((r.release_date || '').slice(0, 4));
      combined.push({
        tmdbId: r.id,
        kind: 'movie',
        title: r.title.trim(),
        year: y >= 1915 && y <= 2035 ? y : null,
        rating:
          typeof r.vote_average === 'number' && r.vote_average > 0
            ? Number(r.vote_average.toFixed(1))
            : null,
        overview: (r.overview || '').trim(),
        posterUrl: r.poster_path ? buildTmdbPosterUrl(r.poster_path, 'w500') : null,
        backdropUrl: r.backdrop_path ? buildTmdbPosterUrl(r.backdrop_path, 'w780') : null,
        genres: (r.genre_ids || [])
          .map((id) => CLIENT_TMDB_GENRE_MAP[id])
          .filter((g): g is string => Boolean(g))
          .slice(0, 3),
        popularity: Number(r.popularity || 0),
      });
    }
    for (const r of tvJson.results || []) {
      if (!r.id || !r.name) continue;
      const y = Number((r.first_air_date || '').slice(0, 4));
      combined.push({
        tmdbId: r.id,
        kind: 'tv',
        title: r.name.trim(),
        year: y >= 1915 && y <= 2035 ? y : null,
        rating:
          typeof r.vote_average === 'number' && r.vote_average > 0
            ? Number(r.vote_average.toFixed(1))
            : null,
        overview: (r.overview || '').trim(),
        posterUrl: r.poster_path ? buildTmdbPosterUrl(r.poster_path, 'w500') : null,
        backdropUrl: r.backdrop_path ? buildTmdbPosterUrl(r.backdrop_path, 'w780') : null,
        genres: (r.genre_ids || [])
          .map((id) => CLIENT_TMDB_GENRE_MAP[id])
          .filter((g): g is string => Boolean(g))
          .slice(0, 3),
        popularity: Number(r.popularity || 0),
      });
    }

    const needle = cleanQuery.toLowerCase();
    combined.sort((a, b) => {
      const ae = a.title.toLowerCase() === needle ? 2 : a.title.toLowerCase().startsWith(needle) ? 1 : 0;
      const be = b.title.toLowerCase() === needle ? 2 : b.title.toLowerCase().startsWith(needle) ? 1 : 0;
      if (be !== ae) return be - ae;
      const ap = a.posterUrl ? 1 : 0;
      const bp = b.posterUrl ? 1 : 0;
      if (bp !== ap) return bp - ap;
      return b.popularity - a.popularity;
    });

    const trimmed = combined.slice(0, Math.max(1, limit)).map(({ popularity: _p, ...rest }) => rest);
    return {
      ok: true,
      statusCode: 200,
      results: trimmed,
      error: trimmed.length === 0 ? 'Movie Not Found - 404' : undefined,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network / CORS Error';
    const diag = formatTmdbDiagnosticError('NETWORK/CORS', msg, movReq.url, keyLen);
    console.error(diag);
    return {
      ok: false,
      statusCode: 0,
      networkOrCorsError: true,
      results: [],
      error: diag,
      diagnostic: diag,
    };
  }
}

export async function testTmdbDirectConnection(rawKey: string): Promise<{
  ok: boolean;
  statusCode: number;
  message: string;
  networkOrCorsError?: boolean;
  testMovie?: {
    tmdbId: number;
    title: string;
    year: number | null;
    posterUrl: string | null;
  };
}> {
  const cleanKey = String(rawKey || '').trim();
  const keyLen = cleanKey.length;
  const redacted = 'https://api.themoviedb.org/3/movie/10994?api_key=***';
  if (!cleanKey) {
    return {
      ok: false,
      statusCode: 0,
      message: `Testing ${redacted}... Result: Missing Key (Key length: 0)`,
    };
  }

  const req = buildDirectTmdbRequest('/movie/10994', {}, cleanKey);
  try {
    const resp = await fetch(req.url, {
      method: 'GET',
      mode: 'cors',
      headers: req.headers,
    });
    if (resp.status === 401 || resp.status === 403) {
      return {
        ok: false,
        statusCode: 401,
        message: `Testing ${redacted}... Result: 401 Wrong Key (Key length: ${keyLen})`,
      };
    }
    if (!resp.ok) {
      return {
        ok: false,
        statusCode: resp.status,
        message: `Testing ${redacted}... Result: ${resp.status} ${resp.statusText || 'Error'} (Key length: ${keyLen})`,
      };
    }
    const raw = (await resp.json()) as {
      id?: number;
      title?: string;
      release_date?: string;
      poster_path?: string | null;
    };
    const yearNum = Number((raw.release_date || '').slice(0, 4));
    return {
      ok: true,
      statusCode: 200,
      message: `Testing ${redacted}... Result: 200 OK`,
      testMovie: raw.title
        ? {
            tmdbId: Number(raw.id || 10994),
            title: raw.title,
            year: yearNum >= 1915 && yearNum <= 2035 ? yearNum : null,
            posterUrl: raw.poster_path ? buildTmdbPosterUrl(raw.poster_path, 'w500') : null,
          }
        : undefined,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    const isCors = /cors|failed to fetch/i.test(msg);
    return {
      ok: false,
      statusCode: 0,
      networkOrCorsError: true,
      message: `Testing ${redacted}... Result: ${isCors ? 'CORS Blocked' : 'Network Error'} (Key length: ${keyLen})`,
    };
  }
}

export interface TmdbSeasonEpisodeItem {
  episodeNumber: number;
  name: string;
  overview: string;
  runtime: number | null;
  stillUrl: string | null;
}

export async function fetchTmdbSeasonEpisodes(
  tvId: number,
  seasonNumber: number,
  rawKey: string
): Promise<TmdbSeasonEpisodeItem[]> {
  const cleanKey = String(rawKey || '').trim();
  if (!cleanKey || !Number.isFinite(tvId) || tvId <= 0) return [];
  const req = buildDirectTmdbRequest(
    `/tv/${Math.round(tvId)}/season/${Math.max(1, Math.round(seasonNumber))}`,
    {},
    cleanKey
  );
  try {
    const resp = await fetch(req.url, {
      method: 'GET',
      mode: 'cors',
      headers: req.headers,
    });
    if (!resp.ok) return [];
    const json = (await resp.json()) as {
      episodes?: Array<{
        episode_number?: number;
        name?: string;
        overview?: string;
        runtime?: number | null;
        still_path?: string | null;
      }>;
    };
    if (!Array.isArray(json.episodes)) return [];
    return json.episodes.map((ep, idx) => ({
      episodeNumber: Math.round(ep.episode_number || idx + 1),
      name: String(ep.name || `Episode ${idx + 1}`).trim(),
      overview: String(ep.overview || '').trim(),
      runtime: typeof ep.runtime === 'number' && ep.runtime > 0 ? Math.round(ep.runtime) : null,
      stillUrl: ep.still_path ? buildTmdbPosterUrl(ep.still_path, 'w500') : null,
    }));
  } catch {
    return [];
  }
}


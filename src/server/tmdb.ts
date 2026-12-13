import type {
  AdminTrailer,
  CastMember,
  CategoryKey,
  MovieItem,
  SeriesItem,
} from '../types/streamwilly';
import {
  isTitleInAppCatalog,
  type CatalogTitleCandidate,
} from '../utils/trailerPartition';
import {
  doesTmdbTitleMatchEntry,
  FUNZONE_CURATED_100,
  mapFunZoneCategoryToAppCategory,
  toTmdbKind,
  type CuratedFunZoneEntry,
} from '../utils/funZoneCatalog100';
import {
  isLegalFunZoneCandidate,
  type LegalFunZoneSource,
} from '../utils/legalFunZone';
import { getFallbackPosterForCategory } from '../utils/posterFallback';
import { extractTopCastFromCredits, type RawTmdbCredit } from '../utils/tmdbParser';

import {
  CURATED_TMDB_MOVIE_IDS,
  TMDB_INVALID_KEY_401_MESSAGE,
  TMDB_INVALID_KEY_MESSAGE,
  TMDB_MISSING_KEY_MESSAGE,
  TMDB_NETWORK_ERROR_MESSAGE,
  TMDB_NOT_FOUND_404_MESSAGE,
  mapTmdbGenresToCategory,
  type TmdbSearchResultItem,
} from '../utils/tmdbLookup';
import { formatDuration } from '../utils/youtubeFilter';

export interface TmdbLookupResult {
  tmdbId: number | null;
  title: string | null;
  cast: CastMember[];
  posterUrl: string | null;
  backdropUrl: string | null;
  overview: string | null;
  year: number | null;
  rating: number | null;
  runtimeMinutes?: number | null;
  originCountries?: string[];
  suggestedCategory?: Exclude<CategoryKey, 'All'>;
  trailerYoutubeId: string | null;
  genres: string[];
}

const EMPTY_RESULT: TmdbLookupResult = {
  tmdbId: null,
  title: null,
  cast: [],
  posterUrl: null,
  backdropUrl: null,
  overview: null,
  year: null,
  rating: null,
  runtimeMinutes: null,
  originCountries: [],
  suggestedCategory: 'Hollywood Action',
  trailerYoutubeId: null,
  genres: [],
};

const TMDB_GENRE_MAP: Record<number, string> = {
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

function buildTmdbFetchConfig(
  endpointPath: string,
  params: Record<string, string>,
  rawKey: string
): { url: string; headers: Record<string, string> } {
  const url = new URL(`https://api.themoviedb.org/3${endpointPath}`);
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }
  const trimmed = rawKey.trim();
  const isV4Token = trimmed.startsWith('eyJ') || trimmed.length > 48;
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (isV4Token) {
    headers.Authorization = `Bearer ${trimmed}`;
  } else {
    url.searchParams.set('api_key', trimmed);
  }
  return { url: url.toString(), headers };
}

export function extractTmdbIdFromInput(rawInput: string): number | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  if (/^\d{2,10}$/.test(trimmed)) {
    return Number(trimmed);
  }
  const match = trimmed.match(/themoviedb\.org\/(?:movie|tv)\/(\d{2,10})/i);
  if (match) {
    return Number(match[1]);
  }
  return null;
}

function pickBestYoutubeTrailerKey(
  results:
    | Array<{
        key?: string;
        site?: string;
        type?: string;
        official?: boolean;
      }>
    | undefined,
  strictTrailerOnly = false
): string | null {
  const vids = (results || []).filter(
    (v) => v.site === 'YouTube' && typeof v.key === 'string' && v.key.trim().length > 3
  );
  if (vids.length === 0) return null;

  const officialTrailer = vids.find((v) => v.official && v.type === 'Trailer');
  if (officialTrailer?.key) return officialTrailer.key;

  const anyTrailer = vids.find((v) => v.type === 'Trailer');
  if (anyTrailer?.key) return anyTrailer.key;

  if (strictTrailerOnly) return null;

  const teaser = vids.find((v) => v.type === 'Teaser');
  return (teaser || vids[0])?.key || null;
}

async function fetchTmdbVideosYoutubeKey(
  tmdbId: number,
  kind: 'movie' | 'tv',
  apiKey: string,
  strictTrailerOnly = false
): Promise<string | null> {
  try {
    const req = buildTmdbFetchConfig(
      `/${kind}/${tmdbId}/videos`,
      { include_video_language: 'en,hi,ko,zh,ja,ta,te,fr,es,de,pt,null' },
      apiKey
    );
    const resp = await fetch(req.url, {
      headers: req.headers,
      signal: AbortSignal.timeout(4500),
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as {
      results?: Array<{
        key?: string;
        site?: string;
        type?: string;
        official?: boolean;
      }>;
    };
    return pickBestYoutubeTrailerKey(json.results, strictTrailerOnly);
  } catch {
    return null;
  }
}

export async function fetchTmdbById(
  tmdbId: number,
  kind: 'movie' | 'tv',
  apiKeyOverride?: string
): Promise<TmdbLookupResult> {
  const apiKey = (apiKeyOverride || process.env.TMDB_API_KEY || '').trim();
  if (!apiKey || !tmdbId) return EMPTY_RESULT;

  try {
    const req = buildTmdbFetchConfig(
      `/${kind}/${tmdbId}`,
      {
        append_to_response: 'credits,videos',
        include_video_language: 'en,hi,ko,zh,ja,ta,te,fr,es,de,pt,null',
      },
      apiKey
    );
    const resp = await fetch(req.url, {
      headers: req.headers,
      signal: AbortSignal.timeout(6000),
    });
    if (!resp.ok) {
      if (resp.status !== 404) {
        console.error(`[TMDB] fetchTmdbById(${kind}/${tmdbId}) failed: HTTP ${resp.status}`);
      }
      return EMPTY_RESULT;
    }
    const data = (await resp.json()) as {
      id?: number;
      title?: string;
      name?: string;
      overview?: string;
      poster_path?: string | null;
      backdrop_path?: string | null;
      release_date?: string;
      first_air_date?: string;
      vote_average?: number;
      runtime?: number;
      episode_run_time?: number[];
      origin_country?: string[];
      production_countries?: Array<{ iso_3166_1?: string }>;
      genres?: Array<{ id: number; name: string }>;
      credits?: { cast?: RawTmdbCredit[] };
      videos?: {
        results?: Array<{
          key?: string;
          site?: string;
          type?: string;
          official?: boolean;
        }>;
      };
    };

    const cast = extractTopCastFromCredits(data.credits?.cast, 10);
    const trailerYoutubeId = pickBestYoutubeTrailerKey(data.videos?.results, false);

    const rawDate = data.release_date || data.first_air_date || '';
    const parsedYear = Number(rawDate.slice(0, 4));
    const genres = (data.genres || []).map((g) => g.name).slice(0, 3);
    const runtimeMinutes =
      typeof data.runtime === 'number' && data.runtime > 0
        ? data.runtime
        : Array.isArray(data.episode_run_time) && data.episode_run_time[0] > 0
          ? data.episode_run_time[0]
          : null;
    const originCountries = Array.from(
      new Set([
        ...(data.origin_country || []),
        ...((data.production_countries || [])
          .map((c) => c.iso_3166_1 || '')
          .filter(Boolean)),
      ])
    );

    return {
      tmdbId: data.id || tmdbId,
      title: (data.title || data.name || '').trim() || null,
      cast,
      posterUrl: data.poster_path
        ? `https://image.tmdb.org/t/p/w500${data.poster_path}`
        : null,
      backdropUrl: data.backdrop_path
        ? `https://image.tmdb.org/t/p/w780${data.backdrop_path}`
        : null,
      overview: data.overview?.trim() || null,
      year: parsedYear >= 1915 && parsedYear <= 2035 ? parsedYear : null,
      rating:
        typeof data.vote_average === 'number' && data.vote_average > 0
          ? Number(data.vote_average.toFixed(1))
          : null,
      runtimeMinutes,
      originCountries,
      suggestedCategory: mapTmdbGenresToCategory(genres, originCountries),
      trailerYoutubeId,
      genres,
    };
  } catch (err) {
    console.error(`[TMDB] fetchTmdbById(${kind}/${tmdbId}) exception:`, err);
    return EMPTY_RESULT;
  }
}

/**
 * Fetches top 5 cast members with photos (plus artwork/overview/trailer) from TMDB.
 * Always fails safely to empty result so UI never crashes.
 */
export async function fetchTmdbCastAndDetails(
  rawTitle: string,
  kind: 'movie' | 'tv',
  apiKeyOverride?: string
): Promise<TmdbLookupResult> {
  const apiKey = (apiKeyOverride || process.env.TMDB_API_KEY || '').trim();
  const cleanTitle = rawTitle
    .replace(/\s*[-|]\s*full\s+(movie|episode|series).*/i, '')
    .trim();

  if (!apiKey || !cleanTitle) {
    return EMPTY_RESULT;
  }

  try {
    const searchPath = kind === 'movie' ? '/search/movie' : '/search/tv';
    const searchReq = buildTmdbFetchConfig(
      searchPath,
      { query: cleanTitle, include_adult: 'false', page: '1' },
      apiKey
    );

    const searchResp = await fetch(searchReq.url, {
      headers: searchReq.headers,
      signal: AbortSignal.timeout(6000),
    });
    if (!searchResp.ok) {
      console.error(`[TMDB] search(${cleanTitle}) failed: HTTP ${searchResp.status}`);
      return EMPTY_RESULT;
    }

    const searchJson = (await searchResp.json()) as {
      results?: Array<{
        id: number;
        title?: string;
        name?: string;
        overview?: string;
        poster_path?: string | null;
        backdrop_path?: string | null;
        release_date?: string;
        first_air_date?: string;
        vote_average?: number;
        genre_ids?: number[];
      }>;
    };

    const results = searchJson.results || [];
    const normalizedNeedle = cleanTitle.toLowerCase();
    const topMatch =
      results.find(
        (r) =>
          Boolean(r.poster_path) &&
          (r.title || r.name || '').trim().toLowerCase() === normalizedNeedle
      ) ||
      results.find((r) => Boolean(r.poster_path)) ||
      results[0];
    if (!topMatch?.id) {
      return EMPTY_RESULT;
    }

    // Fetch full details (for runtime + countries + credits + videos)
    const fullDetails = await fetchTmdbById(topMatch.id, kind, apiKey);
    if (fullDetails.tmdbId) {
      return fullDetails;
    }

    const rawDate = topMatch.release_date || topMatch.first_air_date || '';
    const parsedYear = Number(rawDate.slice(0, 4));
    const genres = (topMatch.genre_ids || [])
      .map((id) => TMDB_GENRE_MAP[id])
      .filter((g): g is string => Boolean(g))
      .slice(0, 3);

    return {
      tmdbId: topMatch.id,
      title: (topMatch.title || topMatch.name || '').trim() || null,
      cast: [],
      posterUrl: topMatch.poster_path
        ? `https://image.tmdb.org/t/p/w500${topMatch.poster_path}`
        : null,
      backdropUrl: topMatch.backdrop_path
        ? `https://image.tmdb.org/t/p/w780${topMatch.backdrop_path}`
        : null,
      overview: topMatch.overview?.trim() || null,
      year: parsedYear >= 1915 && parsedYear <= 2035 ? parsedYear : null,
      rating:
        typeof topMatch.vote_average === 'number' && topMatch.vote_average > 0
          ? Number(topMatch.vote_average.toFixed(1))
          : null,
      runtimeMinutes: null,
      originCountries: [],
      suggestedCategory: mapTmdbGenresToCategory(genres, []),
      trailerYoutubeId: null,
      genres,
    };
  } catch (err) {
    console.error(`[TMDB] fetchTmdbCastAndDetails(${cleanTitle}) exception:`, err);
    return EMPTY_RESULT;
  }
}

export async function searchTmdbTitles(
  rawQuery: string,
  apiKeyOverride?: string,
  limit = 5
): Promise<{
  ok: boolean;
  statusCode: number;
  results: TmdbSearchResultItem[];
  error?: string;
}> {
  const apiKey = (apiKeyOverride || process.env.TMDB_API_KEY || '').trim();
  const query = String(rawQuery || '').trim();
  if (!apiKey) {
    return {
      ok: false,
      statusCode: 400,
      results: [],
      error: TMDB_MISSING_KEY_MESSAGE,
    };
  }
  if (!query) {
    return { ok: true, statusCode: 200, results: [] };
  }

  try {
    const movReq = buildTmdbFetchConfig(
      '/search/movie',
      { query, include_adult: 'false', page: '1' },
      apiKey
    );
    const tvReq = buildTmdbFetchConfig(
      '/search/tv',
      { query, include_adult: 'false', page: '1' },
      apiKey
    );

    const [movResp, tvResp] = await Promise.all([
      fetch(movReq.url, { headers: movReq.headers, signal: AbortSignal.timeout(6000) }),
      fetch(tvReq.url, { headers: tvReq.headers, signal: AbortSignal.timeout(6000) }),
    ]);

    if (
      movResp.status === 401 ||
      movResp.status === 403 ||
      tvResp.status === 401 ||
      tvResp.status === 403
    ) {
      return {
        ok: false,
        statusCode: 401,
        results: [],
        error: TMDB_INVALID_KEY_401_MESSAGE,
      };
    }

    type SearchRow = {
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

    const movJson = movResp.ok
      ? ((await movResp.json()) as { results?: SearchRow[] })
      : { results: [] };
    const tvJson = tvResp.ok
      ? ((await tvResp.json()) as { results?: SearchRow[] })
      : { results: [] };

    const combined: Array<TmdbSearchResultItem & { popularity: number }> = [];
    for (const row of movJson.results || []) {
      if (!row.id || !row.title) continue;
      const rawYear = Number((row.release_date || '').slice(0, 4));
      combined.push({
        tmdbId: row.id,
        kind: 'movie',
        title: row.title.trim(),
        year: rawYear >= 1915 && rawYear <= 2035 ? rawYear : null,
        rating:
          typeof row.vote_average === 'number' && row.vote_average > 0
            ? Number(row.vote_average.toFixed(1))
            : null,
        overview: (row.overview || '').trim(),
        posterUrl: row.poster_path
          ? `https://image.tmdb.org/t/p/w500${row.poster_path}`
          : null,
        backdropUrl: row.backdrop_path
          ? `https://image.tmdb.org/t/p/w780${row.backdrop_path}`
          : null,
        genres: (row.genre_ids || [])
          .map((id) => TMDB_GENRE_MAP[id])
          .filter((g): g is string => Boolean(g))
          .slice(0, 3),
        popularity: Number(row.popularity || 0),
      });
    }

    for (const row of tvJson.results || []) {
      if (!row.id || !row.name) continue;
      const rawYear = Number((row.first_air_date || '').slice(0, 4));
      combined.push({
        tmdbId: row.id,
        kind: 'tv',
        title: row.name.trim(),
        year: rawYear >= 1915 && rawYear <= 2035 ? rawYear : null,
        rating:
          typeof row.vote_average === 'number' && row.vote_average > 0
            ? Number(row.vote_average.toFixed(1))
            : null,
        overview: (row.overview || '').trim(),
        posterUrl: row.poster_path
          ? `https://image.tmdb.org/t/p/w500${row.poster_path}`
          : null,
        backdropUrl: row.backdrop_path
          ? `https://image.tmdb.org/t/p/w780${row.backdrop_path}`
          : null,
        genres: (row.genre_ids || [])
          .map((id) => TMDB_GENRE_MAP[id])
          .filter((g): g is string => Boolean(g))
          .slice(0, 3),
        popularity: Number(row.popularity || 0),
      });
    }

    // Prioritize exact/prefix title matches, items with posters, then popularity
    const needle = query.toLowerCase();
    combined.sort((a, b) => {
      const aExact = a.title.toLowerCase() === needle ? 2 : a.title.toLowerCase().startsWith(needle) ? 1 : 0;
      const bExact = b.title.toLowerCase() === needle ? 2 : b.title.toLowerCase().startsWith(needle) ? 1 : 0;
      if (bExact !== aExact) return bExact - aExact;
      const aPoster = a.posterUrl ? 1 : 0;
      const bPoster = b.posterUrl ? 1 : 0;
      if (bPoster !== aPoster) return bPoster - aPoster;
      return b.popularity - a.popularity;
    });

    const trimmed = combined.slice(0, Math.max(1, limit)).map(({ popularity: _p, ...rest }) => rest);
    return {
      ok: true,
      statusCode: 200,
      results: trimmed,
      error: trimmed.length === 0 ? TMDB_NOT_FOUND_404_MESSAGE : undefined,
    };
  } catch (err) {
    console.error('[TMDB] searchTmdbTitles error:', err);
    return {
      ok: false,
      statusCode: 502,
      results: [],
      error: TMDB_NETWORK_ERROR_MESSAGE,
    };
  }
}

export async function testTmdbConnection(apiKeyOverride?: string): Promise<{
  ok: boolean;
  statusCode: number;
  message: string;
  testMovie?: {
    tmdbId: number;
    title: string;
    year: number | null;
    posterUrl: string | null;
  };
}> {
  const apiKey = (apiKeyOverride || process.env.TMDB_API_KEY || '').trim();
  if (!apiKey) {
    return {
      ok: false,
      statusCode: 400,
      message: TMDB_MISSING_KEY_MESSAGE,
    };
  }

  try {
    const req = buildTmdbFetchConfig('/trending/movie/week', { page: '1' }, apiKey);
    const resp = await fetch(req.url, {
      headers: req.headers,
      signal: AbortSignal.timeout(6000),
    });

    if (resp.status === 401 || resp.status === 403) {
      return {
        ok: false,
        statusCode: 401,
        message: TMDB_INVALID_KEY_401_MESSAGE,
      };
    }

    if (resp.status === 404) {
      return {
        ok: false,
        statusCode: 404,
        message: TMDB_NOT_FOUND_404_MESSAGE,
      };
    }

    if (!resp.ok) {
      return {
        ok: false,
        statusCode: resp.status,
        message: `TMDB Error: HTTP ${resp.status}`,
      };
    }

    const json = (await resp.json()) as {
      results?: Array<{
        id?: number;
        title?: string;
        release_date?: string;
        poster_path?: string | null;
      }>;
    };
    const first = (json.results || []).find((m) => m.title && m.poster_path) || json.results?.[0];
    if (!first?.title) {
      return {
        ok: true,
        statusCode: 200,
        message: 'TMDB Connected ✅',
      };
    }
    const yearNum = Number((first.release_date || '').slice(0, 4));
    const posterUrl = first.poster_path
      ? `https://image.tmdb.org/t/p/w500${first.poster_path}`
      : null;
    return {
      ok: true,
      statusCode: 200,
      message: `TMDB Connected ✅ - Test Movie: ${first.title}`,
      testMovie: {
        tmdbId: Number(first.id || 0),
        title: first.title,
        year: yearNum >= 1915 && yearNum <= 2035 ? yearNum : null,
        posterUrl,
      },
    };
  } catch {
    return {
      ok: false,
      statusCode: 0,
      message: TMDB_NETWORK_ERROR_MESSAGE,
    };
  }
}

export async function lookupTmdbWithDiagnostics(params: {
  tmdbId?: number | null;
  title?: string;
  kind?: 'movie' | 'tv';
  apiKeyOverride?: string;
}): Promise<{
  found: boolean;
  missingKey: boolean;
  invalidKey: boolean;
  statusCode: number;
  resolvedKind?: 'movie' | 'tv';
  error?: string;
  result: TmdbLookupResult;
}> {
  const apiKey = (params.apiKeyOverride || process.env.TMDB_API_KEY || '').trim();
  const primaryKind: 'movie' | 'tv' = params.kind === 'tv' ? 'tv' : 'movie';
  const fallbackKind: 'movie' | 'tv' = primaryKind === 'movie' ? 'tv' : 'movie';

  if (!apiKey) {
    return {
      found: false,
      missingKey: true,
      invalidKey: false,
      statusCode: 400,
      error: TMDB_MISSING_KEY_MESSAGE,
      result: EMPTY_RESULT,
    };
  }

  try {
    // Direct probe first so 401/403 invalid key errors are reported accurately
    const probePath = params.tmdbId
      ? `/${primaryKind}/${params.tmdbId}`
      : `/search/${primaryKind}`;
    const probeParams: Record<string, string> = params.tmdbId
      ? {}
      : { query: String(params.title || '').trim(), page: '1' };
    const probeReq = buildTmdbFetchConfig(probePath, probeParams, apiKey);
    const probeResp = await fetch(probeReq.url, {
      headers: probeReq.headers,
      signal: AbortSignal.timeout(6000),
    });

    if (probeResp.status === 401 || probeResp.status === 403) {
      console.error(`[TMDB] Invalid API key HTTP ${probeResp.status}`);
      return {
        found: false,
        missingKey: false,
        invalidKey: true,
        statusCode: 401,
        error: TMDB_INVALID_KEY_MESSAGE,
        result: EMPTY_RESULT,
      };
    }

    let resolvedKind: 'movie' | 'tv' = primaryKind;
    let result = params.tmdbId
      ? await fetchTmdbById(params.tmdbId, primaryKind, apiKey)
      : await fetchTmdbCastAndDetails(String(params.title || ''), primaryKind, apiKey);

    let found = Boolean(result.tmdbId || result.title || result.posterUrl);

    // If ID or title not found on primary kind, automatically try the other kind (/tv/{id} or /movie/{id})
    if (!found && params.tmdbId) {
      const alt = await fetchTmdbById(params.tmdbId, fallbackKind, apiKey);
      if (alt.tmdbId || alt.title || alt.posterUrl) {
        result = alt;
        found = true;
        resolvedKind = fallbackKind;
      }
    } else if (!found && params.title) {
      const alt = await fetchTmdbCastAndDetails(String(params.title || ''), fallbackKind, apiKey);
      if (alt.tmdbId || alt.title || alt.posterUrl) {
        result = alt;
        found = true;
        resolvedKind = fallbackKind;
      }
    }

    return {
      found,
      missingKey: false,
      invalidKey: false,
      statusCode: found ? 200 : 404,
      resolvedKind,
      error: found ? undefined : TMDB_NOT_FOUND_404_MESSAGE,
      result,
    };
  } catch (err) {
    console.error('[TMDB] lookupTmdbWithDiagnostics error:', err);
    return {
      found: false,
      missingKey: false,
      invalidKey: false,
      statusCode: 502,
      error: TMDB_NETWORK_ERROR_MESSAGE,
      result: EMPTY_RESULT,
    };
  }
}

const curatedMovieMetaCache = new Map<number, TmdbLookupResult>();

function resolveKnownTmdbId(movie: MovieItem): number | null {
  if (typeof movie.tmdbId === 'number' && movie.tmdbId > 0) {
    return movie.tmdbId;
  }
  const t = movie.title.toLowerCase().trim();
  if (t.includes('journey') && (t.includes('centre') || t.includes('center'))) {
    return CURATED_TMDB_MOVIE_IDS.journeyToCenter;
  }
  if (t.includes('tears of steel') || t.includes('tears of steal')) {
    return CURATED_TMDB_MOVIE_IDS.tearsOfSteel;
  }
  if (t.includes('high speed heist') || t.includes('death train')) {
    return CURATED_TMDB_MOVIE_IDS.highSpeedHeist;
  }
  if (t.includes('dutch kills')) {
    return CURATED_TMDB_MOVIE_IDS.dutchKills;
  }
  if (t.includes('shooter')) {
    return CURATED_TMDB_MOVIE_IDS.theShooter;
  }
  if (t.includes('stone of destiny')) {
    return CURATED_TMDB_MOVIE_IDS.stoneOfDestiny;
  }
  if (t.includes('love on the side')) {
    return CURATED_TMDB_MOVIE_IDS.loveOnTheSide;
  }
  return null;
}

function isGenericFallbackPoster(posterUrl: string | undefined): boolean {
  const p = String(posterUrl || '').trim();
  if (!p) return true;
  return (
    p.startsWith('/posters/') ||
    p.startsWith('/src/assets/images/')
  );
}

/**
 * Enriches movies with unique real TMDB posters, backdrops, ratings, runtime,
 * and overviews using their exact TMDB IDs (and in-memory cache).
 */
export async function enrichMoviesWithUniqueTmdbPosters(
  movies: MovieItem[],
  apiKeyOverride?: string
): Promise<MovieItem[]> {
  const apiKey = (apiKeyOverride || process.env.TMDB_API_KEY || '').trim();
  if (movies.length === 0) return movies;

  const updated = await Promise.all(
    movies.map(async (movie) => {
      const knownId = resolveKnownTmdbId(movie);
      if (!knownId) return movie;

      const needsPoster = isGenericFallbackPoster(movie.posterUrl);
      if (!needsPoster && movie.tmdbId === knownId && movie.cast.length > 0) {
        return movie;
      }

      let meta = curatedMovieMetaCache.get(knownId);
      if (!meta && apiKey) {
        const fetched = await fetchTmdbById(knownId, 'movie', apiKey);
        if (fetched.posterUrl || fetched.title) {
          curatedMovieMetaCache.set(knownId, fetched);
          meta = fetched;
        }
      }

      if (!meta) {
        return { ...movie, tmdbId: knownId };
      }

      const runtimeSecs =
        meta.runtimeMinutes && meta.runtimeMinutes > 0
          ? meta.runtimeMinutes * 60
          : movie.durationSeconds;

      return {
        ...movie,
        tmdbId: knownId,
        posterUrl: needsPoster && meta.posterUrl ? meta.posterUrl : movie.posterUrl,
        backdropUrl:
          (isGenericFallbackPoster(movie.backdropUrl) || needsPoster) &&
          (meta.backdropUrl || meta.posterUrl)
            ? meta.backdropUrl || meta.posterUrl || movie.backdropUrl
            : movie.backdropUrl,
        rating: meta.rating || movie.rating,
        durationSeconds: runtimeSecs,
        durationLabel: runtimeSecs ? formatDuration(runtimeSecs) : movie.durationLabel,
        description:
          meta.overview &&
          (!movie.description ||
            movie.description === 'Full-length feature presentation.')
            ? meta.overview
            : movie.description,
        year: meta.year || movie.year,
        genres:
          meta.genres.length > 0 && movie.genres.length <= 1
            ? meta.genres
            : movie.genres,
        cast: movie.cast.length > 0 ? movie.cast : meta.cast,
      };
    })
  );

  return updated;
}

interface TmdbTrendingCache {
  fetchedAt: number;
  apiKeyHash: string;
  movies: MovieItem[];
  series: SeriesItem[];
  popular: MovieItem[];
  topRated: MovieItem[];
  action: MovieItem[];
  comedy: MovieItem[];
  error?: string;
  statusCode?: number;
}

let trendingCache: TmdbTrendingCache | null = null;
const TRENDING_CACHE_TTL_MS = 15 * 60 * 1000;

export function clearTmdbCaches(): void {
  trendingCache = null;
  curatedMovieMetaCache.clear();
  funZonePoolCache = null;
  curatedFunZoneCache = null;
}

function mapLanguageToCategory(lang?: string): Exclude<CategoryKey, 'All'> {
  if (lang === 'hi' || lang === 'ta' || lang === 'te') return 'Bollywood';
  if (lang === 'sw') return 'Kenyan Movies';
  return 'Hollywood Action';
}

type RawTmdbListMovie = {
  id: number;
  title?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  vote_average?: number;
  popularity?: number;
  original_language?: string;
  genre_ids?: number[];
};

function mapRawTmdbMovieToItem(
  item: RawTmdbListMovie,
  useOriginalBackdrop = false,
  idPrefix = 'tmdb-mov'
): MovieItem | null {
  if (!item.id || !item.title || !item.poster_path) return null;
  const year = Number((item.release_date || '').slice(0, 4)) || 2025;
  const genres = (item.genre_ids || [])
    .map((id) => TMDB_GENRE_MAP[id])
    .filter((g): g is string => Boolean(g))
    .slice(0, 3);
  const category = mapLanguageToCategory(item.original_language);
  const poster = `https://image.tmdb.org/t/p/w500${item.poster_path}`;
  const backdrop = item.backdrop_path
    ? `https://image.tmdb.org/t/p/${useOriginalBackdrop ? 'original' : 'w780'}${item.backdrop_path}`
    : poster;

  return {
    id: `${idPrefix}-${item.id}`,
    tmdbId: item.id,
    isTmdbTrending: true,
    youtubeId: '',
    videoType: 'youtube',
    title: item.title.toUpperCase(),
    youtubeTitle: item.title,
    year,
    durationSeconds: 6600,
    durationLabel: '1h 50m',
    rating: Number((item.vote_average || 7.6).toFixed(1)),
    genres: genres.length > 0 ? genres : ['Action', 'Drama'],
    category,
    description: item.overview || 'Trending worldwide release.',
    posterUrl: poster,
    backdropUrl: backdrop,
    channelTitle: 'StreamWilly',
    approved: true,
    frontPage: true,
    trending: true,
    views: Math.round((item.popularity || 100) * 1200),
    uploadedAt: 'Trending from TMDB',
    cast: [],
  };
}

export async function fetchTmdbTrendingCatalog(apiKeyOverride?: string): Promise<{
  movies: MovieItem[];
  series: SeriesItem[];
  popular?: MovieItem[];
  topRated?: MovieItem[];
  action?: MovieItem[];
  comedy?: MovieItem[];
  error?: string;
  statusCode?: number;
}> {
  const apiKey = (apiKeyOverride || process.env.TMDB_API_KEY || '').trim();
  if (!apiKey) {
    return {
      movies: [],
      series: [],
      popular: [],
      topRated: [],
      action: [],
      comedy: [],
      error: TMDB_MISSING_KEY_MESSAGE,
      statusCode: 400,
    };
  }

  const keySig = apiKey.slice(0, 6) + ':' + apiKey.slice(-4);
  if (
    trendingCache &&
    trendingCache.apiKeyHash === keySig &&
    Date.now() - trendingCache.fetchedAt < TRENDING_CACHE_TTL_MS
  ) {
    return {
      movies: trendingCache.movies,
      series: trendingCache.series,
      popular: trendingCache.popular,
      topRated: trendingCache.topRated,
      action: trendingCache.action,
      comedy: trendingCache.comedy,
      error: trendingCache.error,
      statusCode: trendingCache.statusCode,
    };
  }

  try {
    const movReq = buildTmdbFetchConfig('/trending/movie/week', { page: '1' }, apiKey);
    const tvReq = buildTmdbFetchConfig('/trending/tv/week', { page: '1' }, apiKey);
    const popReq = buildTmdbFetchConfig('/movie/popular', { page: '1' }, apiKey);
    const topReq = buildTmdbFetchConfig('/movie/top_rated', { page: '1' }, apiKey);

    const [movResp, tvResp, popResp, topResp] = await Promise.all([
      fetch(movReq.url, { headers: movReq.headers, signal: AbortSignal.timeout(6000) }),
      fetch(tvReq.url, { headers: tvReq.headers, signal: AbortSignal.timeout(6000) }),
      fetch(popReq.url, { headers: popReq.headers, signal: AbortSignal.timeout(6000) }),
      fetch(topReq.url, { headers: topReq.headers, signal: AbortSignal.timeout(6000) }),
    ]);

    if (movResp.status === 401 || movResp.status === 403) {
      return {
        movies: [],
        series: [],
        popular: [],
        topRated: [],
        action: [],
        comedy: [],
        error: TMDB_INVALID_KEY_401_MESSAGE,
        statusCode: 401,
      };
    }

    const mappedMovies: MovieItem[] = [];
    const mappedSeries: SeriesItem[] = [];
    const mappedPopular: MovieItem[] = [];
    const mappedTopRated: MovieItem[] = [];

    if (movResp.ok) {
      const movJson = (await movResp.json()) as { results?: RawTmdbListMovie[] };
      (movJson.results || []).slice(0, 14).forEach((item, idx) => {
        const mapped = mapRawTmdbMovieToItem(item, idx === 0, 'tmdb-mov');
        if (mapped) mappedMovies.push(mapped);
      });
    }

    if (popResp.ok) {
      const popJson = (await popResp.json()) as { results?: RawTmdbListMovie[] };
      for (const item of (popJson.results || []).slice(0, 14)) {
        const mapped = mapRawTmdbMovieToItem(item, false, 'tmdb-pop');
        if (mapped) mappedPopular.push(mapped);
      }
    }

    if (topResp.ok) {
      const topJson = (await topResp.json()) as { results?: RawTmdbListMovie[] };
      for (const item of (topJson.results || []).slice(0, 14)) {
        const mapped = mapRawTmdbMovieToItem(item, false, 'tmdb-top');
        if (mapped) mappedTopRated.push(mapped);
      }
    }

    if (tvResp.ok) {
      const tvJson = (await tvResp.json()) as {
        results?: Array<{
          id: number;
          name?: string;
          overview?: string;
          poster_path?: string | null;
          backdrop_path?: string | null;
          first_air_date?: string;
          vote_average?: number;
          popularity?: number;
          original_language?: string;
          genre_ids?: number[];
        }>;
      };

      for (const item of (tvJson.results || []).slice(0, 10)) {
        if (!item.id || !item.name || !item.poster_path) continue;
        const year = Number((item.first_air_date || '').slice(0, 4)) || 2025;
        const genres = (item.genre_ids || [])
          .map((id) => TMDB_GENRE_MAP[id])
          .filter((g): g is string => Boolean(g))
          .slice(0, 3);
        const category = mapLanguageToCategory(item.original_language);
        const poster = `https://image.tmdb.org/t/p/w500${item.poster_path}`;
        const backdrop = item.backdrop_path
          ? `https://image.tmdb.org/t/p/w780${item.backdrop_path}`
          : poster;

        mappedSeries.push({
          id: `tmdb-tv-${item.id}`,
          tmdbId: item.id,
          isTmdbTrending: true,
          title: item.name.toUpperCase(),
          year,
          rating: Number((item.vote_average || 7.9).toFixed(1)),
          maturityRating: '16+',
          genres: genres.length > 0 ? genres : ['Drama', 'Thriller'],
          category,
          description: item.overview || 'Trending series worldwide.',
          posterUrl: poster,
          backdropUrl: backdrop,
          approved: true,
          frontPage: true,
          views: Math.round((item.popularity || 90) * 1100),
          cast: [],
          seasons: [
            {
              seasonNumber: 1,
              episodes: [
                {
                  id: `tmdb-ep-${item.id}-1`,
                  episodeNumber: 1,
                  title: 'Official Trailer & Pilot Preview',
                  youtubeId: '',
                  durationSeconds: 2700,
                  durationLabel: '45m',
                  description: item.overview || 'Trending from TMDB.',
                  thumbnailUrl: backdrop,
                },
              ],
            },
          ],
        });
      }
    }

    // Deduplicate pool to build Action and Comedy genre rows without extra latency
    const seenIds = new Set<number>();
    const combinedPool: MovieItem[] = [];
    for (const m of [...mappedMovies, ...mappedPopular, ...mappedTopRated]) {
      const tid = m.tmdbId || 0;
      if (tid && seenIds.has(tid)) continue;
      if (tid) seenIds.add(tid);
      combinedPool.push(m);
    }

    const mappedAction = combinedPool
      .filter((m) =>
        m.genres.some((g) => /action|adventure|thriller/i.test(g))
      )
      .slice(0, 12);
    const mappedComedy = combinedPool
      .filter((m) => m.genres.some((g) => /comedy|family|animation/i.test(g)))
      .slice(0, 12);

    trendingCache = {
      fetchedAt: Date.now(),
      apiKeyHash: keySig,
      movies: mappedMovies,
      series: mappedSeries,
      popular: mappedPopular,
      topRated: mappedTopRated,
      action: mappedAction,
      comedy: mappedComedy,
    };

    return {
      movies: mappedMovies,
      series: mappedSeries,
      popular: mappedPopular,
      topRated: mappedTopRated,
      action: mappedAction,
      comedy: mappedComedy,
    };
  } catch (err) {
    console.error('[TMDB] fetchTmdbTrendingCatalog error:', err);
    return {
      movies: [],
      series: [],
      popular: [],
      topRated: [],
      action: [],
      comedy: [],
      error: TMDB_NETWORK_ERROR_MESSAGE,
      statusCode: 0,
    };
  }
}

interface TmdbFunZoneCache {
  fetchedAt: number;
  trailers: AdminTrailer[];
}

let funZonePoolCache: TmdbFunZoneCache | null = null;
const FUNZONE_CACHE_TTL_MS = 15 * 60 * 1000;

interface RawTmdbDiscoveryItem {
  id: number;
  title?: string;
  name?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  first_air_date?: string;
  original_language?: string;
  origin_country?: string[];
  genre_ids?: number[];
  popularity?: number;
}

function mapLegalSourceToCategory(
  legalSource: LegalFunZoneSource
): Exclude<CategoryKey, 'All'> {
  if (legalSource === 'Nollywood Official') return 'Nollywood';
  if (legalSource === 'Bollywood Official') return 'Bollywood';
  if (legalSource === 'Kenya / Indie') return 'Kenyan Movies';
  if (legalSource === 'China Official / Youku / Tencent') return 'Bollywood';
  return 'Kenyan Movies';
}

/**
 * Fetches legal-only trailers from TMDB targeted exclusively to movies/series
 * eligible for legal full-length upload (Bollywood, Nollywood, China Official,
 * Kenya / Indie, Archive.org Public Domain pre-1964, Cartoons Public Domain),
 * strictly excluding Hollywood studio releases.
 */
export async function fetchTmdbFunZoneTrailers(
  inAppMovies: CatalogTitleCandidate[],
  inAppSeries: CatalogTitleCandidate[]
): Promise<AdminTrailer[]> {
  const apiKey = (process.env.TMDB_API_KEY || '').trim();
  if (!apiKey) {
    return [];
  }

  if (
    funZonePoolCache &&
    Date.now() - funZonePoolCache.fetchedAt < FUNZONE_CACHE_TTL_MS
  ) {
    return funZonePoolCache.trailers.filter(
      (trl) =>
        isLegalFunZoneCandidate({
          id: trl.id,
          title: trl.title,
          description: trl.description,
          category: trl.category,
          legalSource: trl.legalSource,
          year: trl.year,
        }) && !isTitleInAppCatalog(trl, inAppMovies, inAppSeries)
    );
  }

  try {
    const endpoints: Array<{
      path: string;
      kind: 'movie' | 'tv';
      legalSource: LegalFunZoneSource;
      params: Record<string, string>;
    }> = [
      {
        path: '/discover/movie',
        kind: 'movie',
        legalSource: 'Nollywood Official',
        params: { with_origin_country: 'NG', sort_by: 'popularity.desc', page: '1' },
      },
      {
        path: '/discover/movie',
        kind: 'movie',
        legalSource: 'Bollywood Official',
        params: { with_original_language: 'hi', sort_by: 'popularity.desc', page: '1' },
      },
      {
        path: '/discover/movie',
        kind: 'movie',
        legalSource: 'China Official / Youku / Tencent',
        params: {
          with_original_language: 'zh',
          with_origin_country: 'CN',
          sort_by: 'popularity.desc',
          page: '1',
        },
      },
      {
        path: '/discover/tv',
        kind: 'tv',
        legalSource: 'China Official / Youku / Tencent',
        params: {
          with_original_language: 'zh',
          with_origin_country: 'CN',
          sort_by: 'popularity.desc',
          page: '1',
        },
      },
      {
        path: '/discover/movie',
        kind: 'movie',
        legalSource: 'Kenya / Indie',
        params: { with_origin_country: 'KE', sort_by: 'popularity.desc', page: '1' },
      },
      {
        path: '/discover/movie',
        kind: 'movie',
        legalSource: 'Archive.org / Public Domain',
        params: {
          'primary_release_date.lte': '1963-12-31',
          sort_by: 'popularity.desc',
          page: '1',
        },
      },
      {
        path: '/discover/movie',
        kind: 'movie',
        legalSource: 'Cartoons Public Domain',
        params: {
          'primary_release_date.lte': '1963-12-31',
          with_genres: '16',
          sort_by: 'popularity.desc',
          page: '1',
        },
      },
    ];

    const responses = await Promise.all(
      endpoints.map(async (ep) => {
        try {
          const req = buildTmdbFetchConfig(ep.path, ep.params, apiKey);
          const resp = await fetch(req.url, {
            headers: req.headers,
            signal: AbortSignal.timeout(5000),
          });
          if (!resp.ok) {
            return {
              kind: ep.kind,
              legalSource: ep.legalSource,
              items: [] as RawTmdbDiscoveryItem[],
            };
          }
          const json = (await resp.json()) as { results?: RawTmdbDiscoveryItem[] };
          return {
            kind: ep.kind,
            legalSource: ep.legalSource,
            items: (json.results || []).slice(0, 6),
          };
        } catch {
          return {
            kind: ep.kind,
            legalSource: ep.legalSource,
            items: [] as RawTmdbDiscoveryItem[],
          };
        }
      })
    );

    const seenKeys = new Set<string>();
    type FunZoneCandidate = {
      tmdbId: number;
      kind: 'movie' | 'tv';
      title: string;
      year: number;
      description: string;
      posterUrl: string;
      category: Exclude<CategoryKey, 'All'>;
      legalSource: LegalFunZoneSource;
    };
    const buckets: FunZoneCandidate[][] = [];

    for (const group of responses) {
      const bucket: FunZoneCandidate[] = [];
      for (const item of group.items) {
        const rawTitle = (item.title || item.name || '').trim();
        if (!item.id || !rawTitle || !item.poster_path) continue;
        const dedupKey = `${group.kind}:${item.id}`;
        if (seenKeys.has(dedupKey)) continue;
        seenKeys.add(dedupKey);

        const rawDate = item.release_date || item.first_air_date || '';
        const parsedYear = Number(rawDate.slice(0, 4));
        const year =
          parsedYear >= 1915 && parsedYear <= 2035
            ? parsedYear
            : group.legalSource.includes('Public Domain')
            ? 1955
            : 2025;

        if (
          !isLegalFunZoneCandidate({
            title: rawTitle,
            description: item.overview || '',
            year,
            legalSource: group.legalSource,
            originalLanguage: item.original_language,
            originCountries: item.origin_country,
            genreIds: item.genre_ids,
          })
        ) {
          continue;
        }

        if (
          isTitleInAppCatalog(
            { tmdbId: item.id, title: rawTitle },
            inAppMovies,
            inAppSeries
          )
        ) {
          continue;
        }

        const posterUrl = `https://image.tmdb.org/t/p/w500${item.poster_path}`;

        bucket.push({
          tmdbId: item.id,
          kind: group.kind,
          title: rawTitle,
          year,
          description:
            item.overview?.trim() ||
            `Legal ${group.legalSource} spotlight — tap Request to notify Admin.`,
          posterUrl,
          category: mapLegalSourceToCategory(group.legalSource),
          legalSource: group.legalSource,
        });
      }
      if (bucket.length > 0) buckets.push(bucket);
    }

    const candidates: FunZoneCandidate[] = [];
    const maxBucketLen = buckets.reduce((m, b) => Math.max(m, b.length), 0);
    for (let i = 0; i < maxBucketLen; i += 1) {
      for (const b of buckets) {
        if (b[i]) candidates.push(b[i]);
      }
    }

    const poolTarget = candidates.slice(0, 24);
    const resolvedTrailers: AdminTrailer[] = [];

    const batchSize = 8;
    for (let i = 0; i < poolTarget.length && resolvedTrailers.length < 14; i += batchSize) {
      const slice = poolTarget.slice(i, i + batchSize);
      const videoKeys = await Promise.all(
        slice.map((cand) =>
          fetchTmdbVideosYoutubeKey(cand.tmdbId, cand.kind, apiKey, true)
        )
      );

      for (let idx = 0; idx < slice.length; idx += 1) {
        const key = videoKeys[idx];
        const cand = slice[idx];
        if (!key) continue;
        resolvedTrailers.push({
          id: `fz-tmdb-${cand.kind}-${cand.tmdbId}`,
          tmdbId: cand.tmdbId,
          mediaType: cand.kind,
          isUpcoming: true,
          legalSource: cand.legalSource,
          title: cand.title,
          youtubeId: key,
          videoType: 'youtube',
          category: cand.category,
          year: cand.year,
          description: cand.description,
          posterUrl: cand.posterUrl,
          createdAt: new Date().toISOString(),
        });
      }
    }

    if (resolvedTrailers.length > 0) {
      funZonePoolCache = {
        fetchedAt: Date.now(),
        trailers: resolvedTrailers,
      };
    }

    return resolvedTrailers.filter(
      (trl) =>
        isLegalFunZoneCandidate({
          id: trl.id,
          title: trl.title,
          description: trl.description,
          category: trl.category,
          legalSource: trl.legalSource,
          year: trl.year,
        }) && !isTitleInAppCatalog(trl, inAppMovies, inAppSeries)
    );
  } catch {
    return [];
  }
}

let curatedFunZoneCache: TmdbFunZoneCache | null = null;
const CURATED_FUNZONE_CACHE_TTL_MS = 60 * 60 * 1000;
let curatedFunZoneInFlight: Promise<AdminTrailer[]> | null = null;

function isYearCompatible(expectedYear: number | undefined, actualYear: number | null): boolean {
  if (!expectedYear || !actualYear) return true;
  return Math.abs(expectedYear - actualYear) <= 1;
}

async function hydrateSingleCuratedFunZoneEntry(
  entry: CuratedFunZoneEntry,
  apiKey: string
): Promise<AdminTrailer> {
  const kind = toTmdbKind(entry.type);
  let resolved = await fetchTmdbById(entry.tmdbId, kind);

  const primaryOk =
    Boolean(resolved.tmdbId) &&
    doesTmdbTitleMatchEntry(entry, resolved.title) &&
    isYearCompatible(entry.expectedYear, resolved.year) &&
    Boolean(resolved.posterUrl || resolved.backdropUrl);

  if (!primaryOk || !resolved.trailerYoutubeId) {
    if (entry.fallbackTmdbId && entry.fallbackTmdbId !== entry.tmdbId) {
      const alt = await fetchTmdbById(entry.fallbackTmdbId, kind);
      if (
        alt.tmdbId &&
        doesTmdbTitleMatchEntry(entry, alt.title) &&
        isYearCompatible(entry.expectedYear, alt.year)
      ) {
        resolved = alt;
      }
    }
  }

  const stillInvalid =
    !resolved.tmdbId ||
    !doesTmdbTitleMatchEntry(entry, resolved.title) ||
    !isYearCompatible(entry.expectedYear, resolved.year) ||
    (!resolved.posterUrl && !resolved.backdropUrl);

  if (stillInvalid || !resolved.trailerYoutubeId) {
    const searched = await fetchTmdbCastAndDetails(
      entry.searchQuery || entry.title,
      kind
    );
    if (
      searched.tmdbId &&
      doesTmdbTitleMatchEntry(entry, searched.title) &&
      isYearCompatible(entry.expectedYear, searched.year) &&
      (searched.posterUrl || searched.backdropUrl)
    ) {
      if (stillInvalid || searched.trailerYoutubeId) {
        resolved = searched;
      }
    }
  }

  if (resolved.tmdbId && !resolved.trailerYoutubeId && apiKey) {
    const looseKey = await fetchTmdbVideosYoutubeKey(resolved.tmdbId, kind, apiKey, false);
    if (looseKey) {
      resolved = { ...resolved, trailerYoutubeId: looseKey };
    }
  }

  const finalTmdbId = resolved.tmdbId || entry.fallbackTmdbId || entry.tmdbId;
  const youtubeId = resolved.trailerYoutubeId || '';
  const appCategory = mapFunZoneCategoryToAppCategory(entry.category);
  const posterUrl =
    resolved.posterUrl ||
    resolved.backdropUrl ||
    getFallbackPosterForCategory(appCategory);

  return {
    id: `fz-curated-${kind}-${finalTmdbId}`,
    tmdbId: finalTmdbId,
    mediaType: kind,
    typeLabel: entry.type,
    isUpcoming: true,
    isCuratedFunZone: true,
    funZoneCategory: entry.category,
    title: entry.title,
    youtubeId,
    youtubeUrl: youtubeId ? `https://www.youtube.com/watch?v=${youtubeId}` : undefined,
    videoType: 'youtube',
    category: entry.category,
    year: resolved.year || entry.expectedYear || 2024,
    rating: resolved.rating ?? null,
    description:
      resolved.overview ||
      `${entry.category} ${entry.type} trailer spotlight on StreamWilly FunZone.`,
    posterUrl,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Fetches all 100 curated FunZone trailers from TMDB API (poster, overview,
 * rating, year, YouTube trailer key) using batched concurrency and an in-memory TTL cache.
 */
export async function fetchTmdbCuratedFunZoneTrailers(): Promise<AdminTrailer[]> {
  const apiKey = (process.env.TMDB_API_KEY || '').trim();

  if (
    curatedFunZoneCache &&
    Date.now() - curatedFunZoneCache.fetchedAt < CURATED_FUNZONE_CACHE_TTL_MS
  ) {
    return curatedFunZoneCache.trailers;
  }

  if (curatedFunZoneInFlight) {
    return curatedFunZoneInFlight;
  }

  curatedFunZoneInFlight = (async () => {
    try {
      const results: AdminTrailer[] = [];
      const batchSize = 20;
      for (let i = 0; i < FUNZONE_CURATED_100.length; i += batchSize) {
        const slice = FUNZONE_CURATED_100.slice(i, i + batchSize);
        const batch = await Promise.all(
          slice.map((entry) => hydrateSingleCuratedFunZoneEntry(entry, apiKey))
        );
        results.push(...batch);
      }

      if (apiKey && results.length === FUNZONE_CURATED_100.length) {
        curatedFunZoneCache = {
          fetchedAt: Date.now(),
          trailers: results,
        };
      }
      return results;
    } catch {
      return [];
    } finally {
      curatedFunZoneInFlight = null;
    }
  })();

  return curatedFunZoneInFlight;
}



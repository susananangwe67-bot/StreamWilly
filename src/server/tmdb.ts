import type { CastMember } from '../types/streamwilly';
import { extractTopCastFromCredits, type RawTmdbCredit } from '../utils/tmdbParser';

export interface TmdbLookupResult {
  cast: CastMember[];
  posterUrl: string | null;
  backdropUrl: string | null;
  overview: string | null;
  year: number | null;
}

const EMPTY_RESULT: TmdbLookupResult = {
  cast: [],
  posterUrl: null,
  backdropUrl: null,
  overview: null,
  year: null,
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

/**
 * Fetches top 5 cast members with photos (plus optional artwork/overview) from TMDB.
 * Always fails safely to an empty cast array so UI renders "Cast: Not Available".
 */
export async function fetchTmdbCastAndDetails(
  rawTitle: string,
  kind: 'movie' | 'tv'
): Promise<TmdbLookupResult> {
  const apiKey = (process.env.TMDB_API_KEY || '').trim();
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
      signal: AbortSignal.timeout(5000),
    });
    if (!searchResp.ok) {
      return EMPTY_RESULT;
    }

    const searchJson = (await searchResp.json()) as {
      results?: Array<{
        id: number;
        overview?: string;
        poster_path?: string | null;
        backdrop_path?: string | null;
        release_date?: string;
        first_air_date?: string;
      }>;
    };

    const topMatch = searchJson.results?.[0];
    if (!topMatch?.id) {
      return EMPTY_RESULT;
    }

    const creditsPath =
      kind === 'movie' ? `/movie/${topMatch.id}/credits` : `/tv/${topMatch.id}/credits`;
    const creditsReq = buildTmdbFetchConfig(creditsPath, {}, apiKey);
    const creditsResp = await fetch(creditsReq.url, {
      headers: creditsReq.headers,
      signal: AbortSignal.timeout(5000),
    });

    let cast: CastMember[] = [];
    if (creditsResp.ok) {
      const creditsJson = (await creditsResp.json()) as { cast?: RawTmdbCredit[] };
      cast = extractTopCastFromCredits(creditsJson.cast, 5);
    }

    const rawDate = topMatch.release_date || topMatch.first_air_date || '';
    const parsedYear = Number(rawDate.slice(0, 4));

    return {
      cast,
      posterUrl: topMatch.poster_path
        ? `https://image.tmdb.org/t/p/w500${topMatch.poster_path}`
        : null,
      backdropUrl: topMatch.backdrop_path
        ? `https://image.tmdb.org/t/p/w780${topMatch.backdrop_path}`
        : null,
      overview: topMatch.overview?.trim() || null,
      year: parsedYear >= 1950 && parsedYear <= 2035 ? parsedYear : null,
    };
  } catch {
    return EMPTY_RESULT;
  }
}

import type {
  CastMember,
  CategoryKey,
  MovieItem,
  SeriesItem,
} from '../types/streamwilly';
import { extractTopCastFromCredits, type RawTmdbCredit } from '../utils/tmdbParser';

export interface TmdbLookupResult {
  tmdbId: number | null;
  title: string | null;
  cast: CastMember[];
  posterUrl: string | null;
  backdropUrl: string | null;
  overview: string | null;
  year: number | null;
  rating: number | null;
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

async function fetchTmdbVideosYoutubeKey(
  tmdbId: number,
  kind: 'movie' | 'tv',
  apiKey: string
): Promise<string | null> {
  try {
    const req = buildTmdbFetchConfig(`/${kind}/${tmdbId}/videos`, {}, apiKey);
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
    const vids = (json.results || []).filter(
      (v) => v.site === 'YouTube' && typeof v.key === 'string' && v.key.length > 3
    );
    const officialTrailer = vids.find(
      (v) => v.official && (v.type === 'Trailer' || v.type === 'Teaser')
    );
    const anyTrailer = vids.find(
      (v) => v.type === 'Trailer' || v.type === 'Teaser'
    );
    return (officialTrailer || anyTrailer || vids[0])?.key || null;
  } catch {
    return null;
  }
}

export async function fetchTmdbById(
  tmdbId: number,
  kind: 'movie' | 'tv'
): Promise<TmdbLookupResult> {
  const apiKey = (process.env.TMDB_API_KEY || '').trim();
  if (!apiKey || !tmdbId) return EMPTY_RESULT;

  try {
    const req = buildTmdbFetchConfig(
      `/${kind}/${tmdbId}`,
      { append_to_response: 'credits,videos' },
      apiKey
    );
    const resp = await fetch(req.url, {
      headers: req.headers,
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) return EMPTY_RESULT;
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

    const cast = extractTopCastFromCredits(data.credits?.cast, 5);
    const vids = (data.videos?.results || []).filter(
      (v) => v.site === 'YouTube' && typeof v.key === 'string'
    );
    const preferredVid =
      vids.find((v) => v.official && v.type === 'Trailer') ||
      vids.find((v) => v.type === 'Trailer') ||
      vids[0];

    const rawDate = data.release_date || data.first_air_date || '';
    const parsedYear = Number(rawDate.slice(0, 4));
    const genres = (data.genres || []).map((g) => g.name).slice(0, 3);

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
      year: parsedYear >= 1950 && parsedYear <= 2035 ? parsedYear : null,
      rating:
        typeof data.vote_average === 'number' && data.vote_average > 0
          ? Number(data.vote_average.toFixed(1))
          : null,
      trailerYoutubeId: preferredVid?.key || null,
      genres,
    };
  } catch {
    return EMPTY_RESULT;
  }
}

/**
 * Fetches top 5 cast members with photos (plus artwork/overview/trailer) from TMDB.
 * Always fails safely to empty result so UI never crashes.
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

    const topMatch = searchJson.results?.[0];
    if (!topMatch?.id) {
      return EMPTY_RESULT;
    }

    const creditsPath =
      kind === 'movie' ? `/movie/${topMatch.id}/credits` : `/tv/${topMatch.id}/credits`;
    const creditsReq = buildTmdbFetchConfig(creditsPath, {}, apiKey);
    const [creditsResp, trailerYoutubeId] = await Promise.all([
      fetch(creditsReq.url, {
        headers: creditsReq.headers,
        signal: AbortSignal.timeout(5000),
      }),
      fetchTmdbVideosYoutubeKey(topMatch.id, kind, apiKey),
    ]);

    let cast: CastMember[] = [];
    if (creditsResp.ok) {
      const creditsJson = (await creditsResp.json()) as { cast?: RawTmdbCredit[] };
      cast = extractTopCastFromCredits(creditsJson.cast, 5);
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
      cast,
      posterUrl: topMatch.poster_path
        ? `https://image.tmdb.org/t/p/w500${topMatch.poster_path}`
        : null,
      backdropUrl: topMatch.backdrop_path
        ? `https://image.tmdb.org/t/p/w780${topMatch.backdrop_path}`
        : null,
      overview: topMatch.overview?.trim() || null,
      year: parsedYear >= 1950 && parsedYear <= 2035 ? parsedYear : null,
      rating:
        typeof topMatch.vote_average === 'number' && topMatch.vote_average > 0
          ? Number(topMatch.vote_average.toFixed(1))
          : null,
      trailerYoutubeId,
      genres,
    };
  } catch {
    return EMPTY_RESULT;
  }
}

interface TmdbTrendingCache {
  fetchedAt: number;
  movies: MovieItem[];
  series: SeriesItem[];
}

let trendingCache: TmdbTrendingCache | null = null;
const TRENDING_CACHE_TTL_MS = 15 * 60 * 1000;

function mapLanguageToCategory(lang?: string): Exclude<CategoryKey, 'All'> {
  if (lang === 'hi' || lang === 'ta' || lang === 'te') return 'Bollywood';
  if (lang === 'sw') return 'Kenyan Movies';
  return 'Hollywood Action';
}

export async function fetchTmdbTrendingCatalog(): Promise<{
  movies: MovieItem[];
  series: SeriesItem[];
}> {
  const apiKey = (process.env.TMDB_API_KEY || '').trim();
  if (!apiKey) {
    return { movies: [], series: [] };
  }

  if (trendingCache && Date.now() - trendingCache.fetchedAt < TRENDING_CACHE_TTL_MS) {
    return { movies: trendingCache.movies, series: trendingCache.series };
  }

  try {
    const movReq = buildTmdbFetchConfig('/trending/movie/week', { page: '1' }, apiKey);
    const tvReq = buildTmdbFetchConfig('/trending/tv/week', { page: '1' }, apiKey);

    const [movResp, tvResp] = await Promise.all([
      fetch(movReq.url, { headers: movReq.headers, signal: AbortSignal.timeout(5000) }),
      fetch(tvReq.url, { headers: tvReq.headers, signal: AbortSignal.timeout(5000) }),
    ]);

    const mappedMovies: MovieItem[] = [];
    const mappedSeries: SeriesItem[] = [];

    if (movResp.ok) {
      const movJson = (await movResp.json()) as {
        results?: Array<{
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
        }>;
      };

      for (const item of (movJson.results || []).slice(0, 12)) {
        if (!item.id || !item.title || !item.poster_path) continue;
        const year = Number((item.release_date || '').slice(0, 4)) || 2025;
        const genres = (item.genre_ids || [])
          .map((id) => TMDB_GENRE_MAP[id])
          .filter((g): g is string => Boolean(g))
          .slice(0, 3);
        const category = mapLanguageToCategory(item.original_language);
        const poster = `https://image.tmdb.org/t/p/w500${item.poster_path}`;
        const backdrop = item.backdrop_path
          ? `https://image.tmdb.org/t/p/w780${item.backdrop_path}`
          : poster;

        mappedMovies.push({
          id: `tmdb-mov-${item.id}`,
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
        });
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

    trendingCache = {
      fetchedAt: Date.now(),
      movies: mappedMovies,
      series: mappedSeries,
    };

    return { movies: mappedMovies, series: mappedSeries };
  } catch {
    return { movies: [], series: [] };
  }
}

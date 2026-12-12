import type { IncomingMessage, ServerResponse } from 'http';
import {
  enrichMoviesWithUniqueTmdbPosters,
  fetchTmdbCuratedFunZoneTrailers,
  fetchTmdbFunZoneTrailers,
  fetchTmdbTrendingCatalog,
} from '../src/server/tmdb';
import { DEFAULT_AD_CONFIG } from '../src/utils/adsEngine';
import { DEFAULT_HERO_BANNER_CONFIG } from '../src/utils/frontPageSelection';
import { fetchMoviesFromSupabase } from '../src/utils/supabaseClient';
import { partitionFunZoneTrailers } from '../src/utils/trailerPartition';

export default async function handler(
  _req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  try {
    const [sbRes, tmdbTrending] = await Promise.all([
      fetchMoviesFromSupabase().catch(() => ({
        ok: false,
        movies: [],
        funZoneTrailers: [],
      })),
      fetchTmdbTrendingCatalog().catch(() => ({ movies: [], series: [] })),
    ]);

    const approvedMovies = await enrichMoviesWithUniqueTmdbPosters(
      sbRes.ok ? sbRes.movies : []
    );
    const inAppMovies = [...approvedMovies, ...tmdbTrending.movies];
    const inAppSeries = [...tmdbTrending.series];

    const [tmdbFunZonePool, curatedFunZonePool] = await Promise.all([
      fetchTmdbFunZoneTrailers(inAppMovies, inAppSeries),
      fetchTmdbCuratedFunZoneTrailers(),
    ]);

    const mergedCurated =
      curatedFunZonePool.length > 0
        ? curatedFunZonePool
        : sbRes.funZoneTrailers || [];

    const trailers = partitionFunZoneTrailers({
      tmdbFunZoneTrailers: tmdbFunZonePool,
      curatedFunZoneTrailers: mergedCurated,
      adminTrailers: sbRes.funZoneTrailers || [],
      inAppMovies,
      inAppSeries,
    });

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    res.end(
      JSON.stringify({
        movies: approvedMovies,
        series: [],
        trailers,
        tmdbTrending,
        trailerEngagement: {},
        localAds: [],
        adConfig: DEFAULT_AD_CONFIG,
        heroBanner: { ...DEFAULT_HERO_BANNER_CONFIG },
        frontPageBannerText: '',
        frontPagePinnedIds: [],
        frontPageIds: [],
        frontPageOverrides: {},
        youtubeApiConfigured: Boolean(process.env.YOUTUBE_API_KEY),
        tmdbApiConfigured: Boolean(process.env.TMDB_API_KEY),
        subscribersCount: 1240,
        subscribedByMe: false,
      })
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load catalog';
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: message }));
  }
}

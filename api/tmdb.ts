import type { IncomingMessage, ServerResponse } from 'http';
import {
  extractTmdbIdFromInput,
  lookupTmdbWithDiagnostics,
  searchTmdbTitles,
} from '../src/server/tmdb';
import { fetchVaultKeyFromSupabase } from '../src/utils/supabaseClient';
import {
  TMDB_MISSING_KEY_MESSAGE,
  mapTmdbGenresToCategory,
} from '../src/utils/tmdbLookup';
import { formatDuration } from '../src/utils/youtubeFilter';

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  try {
    const reqUrl = new URL(req.url || '/api/tmdb', 'https://streamwilly-app.vercel.app');
    const mode = String(reqUrl.searchParams.get('mode') || '').trim().toLowerCase();
    const kind = reqUrl.searchParams.get('kind') === 'tv' ? 'tv' : 'movie';
    const rawTmdb = reqUrl.searchParams.get('tmdbId') || reqUrl.searchParams.get('id') || '';
    const title = (reqUrl.searchParams.get('title') || reqUrl.searchParams.get('q') || '').trim();
    const headerKey = String(req.headers['x-tmdb-key'] || '').trim();
    const queryKey = String(reqUrl.searchParams.get('key') || '').trim();
    let apiKey = (headerKey || queryKey).trim();
    if (!apiKey) {
      const sbVault = await fetchVaultKeyFromSupabase('tmdb_api_key').catch(() => null);
      if (sbVault?.ok && sbVault.value) {
        apiKey = sbVault.value;
      } else {
        apiKey = (
          process.env.TMDB_API_KEY ||
          process.env.VITE_TMDB_API_KEY ||
          ''
        ).trim();
      }
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');

    if (!apiKey) {
      res.statusCode = 400;
      res.end(
        JSON.stringify({
          configured: false,
          found: false,
          error: TMDB_MISSING_KEY_MESSAGE,
        })
      );
      return;
    }

    if (mode === 'search') {
      const searchRes = await searchTmdbTitles(title, apiKey, 5);
      res.statusCode = searchRes.ok ? 200 : searchRes.statusCode || 400;
      res.end(
        JSON.stringify({
          configured: true,
          ok: searchRes.ok,
          results: searchRes.results,
          error: searchRes.error,
        })
      );
      return;
    }

    const parsedTmdbId = extractTmdbIdFromInput(rawTmdb);
    if (!parsedTmdbId && !title) {
      res.statusCode = 400;
      res.end(
        JSON.stringify({
          configured: true,
          found: false,
          error: 'Enter a Movie Title or TMDB ID to look up.',
        })
      );
      return;
    }

    const lookup = await lookupTmdbWithDiagnostics({
      tmdbId: parsedTmdbId,
      title,
      kind,
      apiKeyOverride: apiKey,
    });

    if (lookup.error && !lookup.found) {
      res.statusCode = lookup.statusCode || 400;
      res.end(
        JSON.stringify({
          configured: !lookup.missingKey,
          found: false,
          error: lookup.error,
        })
      );
      return;
    }

    const details = lookup.result;
    const runtimeMinutes = details.runtimeMinutes || null;
    const durationSeconds = runtimeMinutes ? runtimeMinutes * 60 : 5700;

    res.statusCode = 200;
    res.end(
      JSON.stringify({
        configured: true,
        found: lookup.found,
        tmdbId: details.tmdbId,
        title: details.title,
        posterUrl: details.posterUrl,
        backdropUrl: details.backdropUrl,
        overview: details.overview,
        year: details.year,
        rating: details.rating,
        runtimeMinutes,
        durationSeconds,
        durationLabel: formatDuration(durationSeconds),
        genres: details.genres,
        suggestedCategory: mapTmdbGenresToCategory(
          details.genres,
          details.originCountries
        ),
        trailerYoutubeId: details.trailerYoutubeId,
        cast: details.cast,
      })
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'TMDB lookup failed.';
    console.error('[api/tmdb] Error:', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ configured: true, found: false, error: message }));
  }
}

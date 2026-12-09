import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSupabaseHeaders,
  fetchMoviesFromSupabase,
  insertMovieToSupabase,
  isPublishableKeyFormat,
  mapSupabaseMovieRow,
} from './supabaseClient';

test('isPublishableKeyFormat detects sb_publishable_ keys and omits Bearer auth header', () => {
  const pubKey = 'sb_publishable_Mbv6SnEbxd-LmqlGUAx6Sg_PcKjqIlw';
  assert.equal(isPublishableKeyFormat(pubKey), true);
  const pubHeaders = buildSupabaseHeaders(pubKey);
  assert.equal(pubHeaders.apikey, pubKey);
  assert.equal('Authorization' in pubHeaders, false);

  const legacyJwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.legacy';
  assert.equal(isPublishableKeyFormat(legacyJwt), false);
  const legacyHeaders = buildSupabaseHeaders(legacyJwt);
  assert.equal(legacyHeaders.apikey, legacyJwt);
  assert.equal(legacyHeaders.Authorization, `Bearer ${legacyJwt}`);
});

test('mapSupabaseMovieRow parses youtube_url, array/string genres, and fallback posters', () => {
  const mapped = mapSupabaseMovieRow({
    id: 42,
    title: 'Deadpool & Wolverine',
    category: 'Hollywood Action',
    youtube_url: 'https://youtu.be/73_1biulkYk',
    genres: ['Action', 'Comedy'],
    age_rating: '18+',
    description: 'Action adventure.',
    poster_url: '',
  });
  assert.equal(mapped.id, 'sb-42');
  assert.equal(mapped.youtubeId, '73_1biulkYk');
  assert.equal(mapped.youtubeUrl, 'https://youtu.be/73_1biulkYk');
  assert.deepEqual(mapped.genres, ['Action', 'Comedy']);
  assert.equal(mapped.ageRating, '18+');
  assert.equal(mapped.posterUrl, '/posters/hollywood-action.jpg');

  const mappedTextGenres = mapSupabaseMovieRow({
    id: 'abc',
    title: 'Nairobi Drift',
    category: 'Kenyan Movies',
    youtube_url: 'https://www.youtube.com/shorts/dQw4w9WgXcQ',
    genres: 'Action, Thriller',
    poster_url: 'https://image.tmdb.org/t/p/w500/poster.jpg',
  });
  assert.equal(mappedTextGenres.youtubeId, 'dQw4w9WgXcQ');
  assert.deepEqual(mappedTextGenres.genres, ['Action', 'Thriller']);
  assert.equal(mappedTextGenres.posterUrl, 'https://image.tmdb.org/t/p/w500/poster.jpg');
});

test('insertMovieToSupabase sends sb_publishable_ apikey, falls back from movies to Movies on PGRST205, and retries text genres', async () => {
  const calls: Array<{ url: string; headers: Record<string, string>; body: Record<string, unknown> }> = [];
  const fakeFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    const headers = (init?.headers || {}) as Record<string, string>;
    const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
    calls.push({ url, headers, body });

    if (url.endsWith('/rest/v1/movies')) {
      return new Response(
        JSON.stringify({
          code: 'PGRST205',
          message: "Could not find the table 'public.movies' in the schema cache",
        }),
        { status: 404, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (Array.isArray(body.genres)) {
      return new Response(
        JSON.stringify({
          code: '22P02',
          message: 'malformed array literal',
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify([{ id: 99, ...body }]),
      { status: 201, headers: { 'Content-Type': 'application/json' } }
    );
  };

  const res = await insertMovieToSupabase(
    {
      title: 'Extraction',
      category: 'Hollywood Action',
      youtube_url: 'https://www.youtube.com/watch?v=L6P3nI6VnlY',
      genres: ['Action', 'Thriller'],
      age_rating: '18+',
      description: 'Mercenary rescue mission.',
      poster_url: 'https://image.tmdb.org/t/p/w500/wlfDxbGEsW58vGhFljKkcR5IxDj.jpg',
    },
    {
      config: {
        url: 'https://example.supabase.co',
        publishableKey: 'sb_publishable_test_key_123',
      },
      fetchImpl: fakeFetch,
    }
  );

  assert.equal(res.ok, true);
  assert.equal(res.table, 'Movies');
  assert.equal(res.movie?.youtubeId, 'L6P3nI6VnlY');
  assert.equal(calls.length, 3);
  assert.equal(calls[0].headers.apikey, 'sb_publishable_test_key_123');
  assert.equal('Authorization' in calls[0].headers, false);
  assert.equal(calls[2].body.genres, 'Action, Thriller');
});

test('insertMovieToSupabase surfaces clear permission grant guidance on 42501', async () => {
  const fakeFetch: typeof fetch = async () =>
    new Response(
      JSON.stringify({
        code: '42501',
        message: 'permission denied for table Movies',
      }),
      { status: 401, headers: { 'Content-Type': 'application/json' } }
    );

  const res = await insertMovieToSupabase(
    {
      title: 'Test Movie',
      category: 'Nollywood',
      youtube_url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
      genres: ['Drama'],
      age_rating: '13+',
      description: 'Desc',
      poster_url: '',
    },
    {
      config: {
        url: 'https://example.supabase.co',
        publishableKey: 'sb_publishable_test_key_123',
      },
      fetchImpl: fakeFetch,
    }
  );

  assert.equal(res.ok, false);
  assert.equal(res.code, '42501');
  assert.match(res.error || '', /GRANT SELECT, INSERT, UPDATE, DELETE/);
});

test('fetchMoviesFromSupabase maps returned rows cleanly', async () => {
  const fakeFetch: typeof fetch = async () =>
    new Response(
      JSON.stringify([
        {
          id: 7,
          title: 'Black Panther',
          category: 'Hollywood Action',
          youtube_url: 'https://www.youtube.com/watch?v=xjDjIWPwcPU',
          genres: ['Action', 'Adventure'],
          age_rating: '13+',
          description: 'Wakanda forever.',
          poster_url: 'https://image.tmdb.org/t/p/w500/uxzzxijgPIY7slzFvMotPv8wjKA.jpg',
        },
      ]),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );

  const res = await fetchMoviesFromSupabase({
    config: {
      url: 'https://example.supabase.co',
      publishableKey: 'sb_publishable_test_key_123',
    },
    fetchImpl: fakeFetch,
  });

  assert.equal(res.ok, true);
  assert.equal(res.movies.length, 1);
  assert.equal(res.movies[0].youtubeId, 'xjDjIWPwcPU');
});

test('insertMovieToSupabase strips arbitrary PGRST204 missing columns and retries return=minimal on 42501', async () => {
  const seenPrefer: string[] = [];
  const fakeFetch: typeof fetch = async (_input, init) => {
    const headers = (init?.headers || {}) as Record<string, string>;
    const body = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
    seenPrefer.push(headers.Prefer || '');

    if ('description' in body) {
      return new Response(
        JSON.stringify({
          code: 'PGRST204',
          message: "Could not find the 'description' column of 'Movies' in the schema cache",
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (headers.Prefer === 'return=representation') {
      return new Response(
        JSON.stringify({
          code: '42501',
          message: 'permission denied for table Movies',
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response('', { status: 201 });
  };

  const res = await insertMovieToSupabase(
    {
      title: 'Inception',
      category: 'Hollywood Action',
      youtube_url: 'https://www.youtube.com/watch?v=YoHD9XEInc0',
      genres: ['Action', 'Sci-Fi'],
      age_rating: '13+',
      description: 'Mind heist thriller.',
      poster_url: 'https://image.tmdb.org/t/p/w500/poster.jpg',
    },
    {
      config: {
        url: 'https://example.supabase.co',
        publishableKey: 'sb_publishable_test_key_123',
      },
      fetchImpl: fakeFetch,
    }
  );

  assert.equal(res.ok, true);
  assert.equal(res.movie?.title, 'Inception');
  assert.equal(res.movie?.youtubeId, 'YoHD9XEInc0');
  assert.equal(seenPrefer.includes('return=minimal'), true);
});


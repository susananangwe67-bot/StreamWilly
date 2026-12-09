import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  FUNZONE_CURATED_100,
  doesTmdbTitleMatchEntry,
  toTmdbKind,
} from './funZoneCatalog100';
import {
  isSupabaseFunZoneRow,
  mapSupabaseRowToFunZoneTrailer,
} from './supabaseClient';
import { partitionFunZoneTrailers } from './trailerPartition';

describe('funZoneCatalog100 — curated 100-trailer specification', () => {
  it('contains all 100 entries with exact category counts and Movie/Series types', () => {
    assert.equal(FUNZONE_CURATED_100.length, 100);

    const counts: Record<string, number> = {};
    for (const item of FUNZONE_CURATED_100) {
      counts[item.category] = (counts[item.category] || 0) + 1;
      assert.ok(item.tmdbId > 0, `Missing TMDB ID for ${item.title}`);
      assert.ok(
        item.type === 'Movie' || item.type === 'Series',
        `Invalid type for ${item.title}`
      );
    }

    assert.deepEqual(counts, {
      Bollywood: 10,
      Chinese: 10,
      'K-Drama': 10,
      Cartoons: 10,
      Hollywood: 20,
      Nollywood: 10,
      Japanese: 10,
      Series: 20,
    });

    const squid = FUNZONE_CURATED_100.find((i) => i.title === 'Squid Game');
    assert.equal(squid?.type, 'Series');
    assert.equal(toTmdbKind(squid!.type), 'tv');

    const inception = FUNZONE_CURATED_100.find((i) => i.title === 'Inception');
    assert.equal(inception?.type, 'Movie');
    assert.equal(toTmdbKind(inception!.type), 'movie');
  });

  it('verifies TMDB titles accurately and catches mismatched IDs', () => {
    const goblin = FUNZONE_CURATED_100.find((i) => i.title === 'Goblin')!;
    assert.equal(
      doesTmdbTitleMatchEntry(goblin, 'Guardian: The Lonely and Great God'),
      true
    );

    const moneyHeist = FUNZONE_CURATED_100.find((i) => i.title === 'Money Heist')!;
    assert.equal(doesTmdbTitleMatchEntry(moneyHeist, 'La Casa de Papel'), true);

    const judah = FUNZONE_CURATED_100.find((i) => i.title === 'A Tribe Called Judah')!;
    assert.equal(doesTmdbTitleMatchEntry(judah, 'Unrelated Wrong Movie'), false);
    assert.equal(doesTmdbTitleMatchEntry(judah, 'A Tribe Called Judah'), true);
  });

  it('keeps FunZone Supabase rows separate from Home full movies and preserves Ramayana + Jagun Jagun 2', () => {
    assert.equal(
      isSupabaseFunZoneRow({
        title: 'A high speed heist',
        category: 'Kenyan Movies',
        genres: '["Action"]',
      }),
      false
    );
    assert.equal(
      isSupabaseFunZoneRow({
        title: 'Squid Game',
        category: 'K-Drama',
        type: 'Series',
        tmdb_id: 93405,
        genres: ['FunZone', 'Series'],
        youtube_url: 'https://www.youtube.com/watch?v=oqxAJKy0ii4',
      }),
      true
    );

    const mapped = mapSupabaseRowToFunZoneTrailer({
      title: 'Squid Game',
      category: 'K-Drama',
      type: 'Series',
      tmdb_id: 93405,
      youtube_url: 'https://www.youtube.com/watch?v=oqxAJKy0ii4',
    });
    assert.equal(mapped.mediaType, 'tv');
    assert.equal(mapped.typeLabel, 'Series');
    assert.equal(mapped.funZoneCategory, 'K-Drama');
    assert.equal(mapped.youtubeId, 'oqxAJKy0ii4');

    const partition = partitionFunZoneTrailers({
      tmdbFunZoneTrailers: [
        {
          id: 'fz-tmdb-movie-1860352',
          tmdbId: 1860352,
          mediaType: 'movie',
          legalSource: 'Nollywood Official',
          title: 'Jagun Jagun 2 (War of Warriors)',
          youtubeId: 'jj2key',
          category: 'Nollywood',
          year: 2026,
          description: 'Sequel',
          posterUrl: '/p.jpg',
          createdAt: '2026-12-09T00:00:00Z',
        },
        {
          id: 'fz-tmdb-movie-656908',
          tmdbId: 656908,
          mediaType: 'movie',
          legalSource: 'Bollywood Official',
          title: 'Ramayana: Rise of a Legend',
          youtubeId: 'ramkey',
          category: 'Bollywood',
          year: 2026,
          description: 'Epic',
          posterUrl: '/p2.jpg',
          createdAt: '2026-12-09T00:00:00Z',
        },
      ],
      curatedFunZoneTrailers: FUNZONE_CURATED_100.map((entry) => ({
        id: `fz-curated-${toTmdbKind(entry.type)}-${entry.tmdbId}`,
        tmdbId: entry.tmdbId,
        mediaType: toTmdbKind(entry.type),
        typeLabel: entry.type,
        isCuratedFunZone: true,
        funZoneCategory: entry.category,
        title: entry.title,
        youtubeId: `yt-${entry.tmdbId}`,
        category: entry.category,
        year: 2024,
        description: entry.title,
        posterUrl: '/posters/bollywood.jpg',
        createdAt: '2026-12-09T00:00:00Z',
      })),
      adminTrailers: [],
      inAppMovies: [{ tmdbId: 27205, title: 'INCEPTION' }],
      inAppSeries: [{ tmdbId: 1396, title: 'BREAKING BAD' }],
    });

    assert.equal(partition.some((t) => t.title.includes('Jagun Jagun 2')), true);
    assert.equal(partition.some((t) => t.title.includes('Ramayana')), true);
    assert.equal(partition.filter((t) => t.isCuratedFunZone).length, 100);
  });
});

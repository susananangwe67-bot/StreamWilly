import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { AdminTrailer } from '../types/streamwilly';
import {
  isTitleInAppCatalog,
  normalizeCatalogTitle,
  partitionFunZoneTrailers,
} from './trailerPartition';

function makeTrailer(overrides: Partial<AdminTrailer>): AdminTrailer {
  return {
    id: overrides.id || 'trl-test',
    title: overrides.title || 'Sample Title',
    youtubeId: overrides.youtubeId || 'abc123xyz00',
    category: overrides.category || 'Kenyan Movies',
    year: overrides.year || 2026,
    description: overrides.description || 'Legal release.',
    posterUrl: overrides.posterUrl || '/poster.jpg',
    createdAt: overrides.createdAt || '2026-12-07T00:00:00.000Z',
    ...overrides,
  };
}

describe('trailerPartition — legal-only FunZone feed & deduplication', () => {
  it('normalizes trailer suffixes and years consistently', () => {
    assert.equal(
      normalizeCatalogTitle('Nairobi Dawn — Official Trailer (2025)'),
      'nairobi dawn'
    );
    assert.equal(
      normalizeCatalogTitle('His Girl Friday - Public Domain Trailer (1940)'),
      'his girl friday'
    );
    assert.equal(
      normalizeCatalogTitle('Lagos Syndicate - Full Movie'),
      'lagos syndicate'
    );
  });

  it('detects overlap by TMDB ID or normalized title across movies and series', () => {
    const movies = [{ tmdbId: 550, title: 'MUMBAI EXPRESS' }];
    const series = [{ tmdbId: 900, title: 'NAIROBI SPECIAL UNIT' }];

    assert.equal(
      isTitleInAppCatalog({ tmdbId: 550, title: 'Different Name' }, movies, series),
      true
    );
    assert.equal(
      isTitleInAppCatalog(
        { title: 'Mumbai Express — Official Trailer' },
        movies,
        series
      ),
      true
    );
    assert.equal(
      isTitleInAppCatalog({ title: 'Nairobi Special Unit' }, movies, series),
      true
    );
    assert.equal(
      isTitleInAppCatalog(
        { tmdbId: 99999, title: 'His Girl Friday (1940)' },
        movies,
        series
      ),
      false
    );
  });

  it('blocks Hollywood trailers like Dune/Avengers, preserves legal admin trailers, and deduplicates TMDB discovery pool', () => {
    const inAppMovies = [
      { id: 'mov-savanna', tmdbId: 101, title: 'SAVANNA JUSTICE' },
      { id: 'mov-mumbai', tmdbId: 102, title: 'MUMBAI EXPRESS' },
    ];
    const inAppSeries = [{ id: 'ser-1', tmdbId: 201, title: 'NAIROBI UNIT' }];

    const tmdbFunZoneTrailers: AdminTrailer[] = [
      makeTrailer({
        id: 'fz-hollywood-blocked',
        tmdbId: 888,
        title: 'Avengers: Secret Wars',
        category: 'Hollywood Action',
        youtubeId: 'yt-avengers',
      }),
      makeTrailer({
        id: 'fz-already-in-app',
        tmdbId: 102,
        title: 'Mumbai Express',
        category: 'Bollywood',
        legalSource: 'Bollywood Official',
        youtubeId: 'yt-mumbai-dup',
      }),
      makeTrailer({
        id: 'fz-legal-china',
        tmdbId: 777,
        title: 'Legend of Jade Valley',
        category: 'Bollywood',
        legalSource: 'China Official / Youku / Tencent',
        youtubeId: 'yt-jade-valley',
      }),
      makeTrailer({
        id: 'fz-legal-dup',
        tmdbId: 777,
        title: 'Legend of Jade Valley — Official Trailer',
        legalSource: 'China Official / Youku / Tencent',
        youtubeId: 'yt-jade-2',
      }),
    ];

    const adminTrailers: AdminTrailer[] = [
      makeTrailer({
        id: 'trl-auto-savanna',
        linkedMovieId: 'mov-savanna',
        title: 'Savanna Justice — Official Trailer',
        category: 'Kenyan Movies',
        legalSource: 'Kenya / Indie',
        youtubeId: 'yt-savanna',
      }),
      makeTrailer({
        id: 'trl-dune-two',
        title: 'Dune: Part Two — Official Trailer',
        category: 'Hollywood Action',
        youtubeId: 'Way9Dexny3w',
      }),
      makeTrailer({
        id: 'trl-lagos-syndicate',
        title: 'Lagos Syndicate — Official Trailer',
        category: 'Nollywood',
        legalSource: 'Nollywood Official',
        youtubeId: 'YE7VzlLtp-4',
      }),
    ];

    const result = partitionFunZoneTrailers({
      tmdbFunZoneTrailers,
      adminTrailers,
      inAppMovies,
      inAppSeries,
    });

    assert.deepEqual(
      result.map((t) => t.id),
      ['trl-auto-savanna', 'fz-legal-china', 'trl-lagos-syndicate']
    );
    assert.equal(result[0]?.isUpcoming, false);
    assert.equal(result[1]?.isUpcoming, true);
    assert.equal(result[2]?.legalSource, 'Nollywood Official');
  });

  it('retains curated FunZone items even if marked Hollywood or matching in-app TMDB trending titles', () => {
    const result = partitionFunZoneTrailers({
      tmdbFunZoneTrailers: [],
      curatedFunZoneTrailers: [
        makeTrailer({
          id: 'fz-curated-movie-27205',
          tmdbId: 27205,
          mediaType: 'movie',
          typeLabel: 'Movie',
          isCuratedFunZone: true,
          funZoneCategory: 'Hollywood',
          title: 'Inception',
          category: 'Hollywood',
          youtubeId: 'YoHD9XEInc0',
        }),
      ],
      adminTrailers: [],
      inAppMovies: [{ id: 'tmdb-mov-27205', tmdbId: 27205, title: 'INCEPTION' }],
      inAppSeries: [],
    });

    assert.equal(result.length, 1);
    assert.equal(result[0]?.title, 'Inception');
    assert.equal(result[0]?.funZoneCategory, 'Hollywood');
  });
});

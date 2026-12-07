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
    category: overrides.category || 'Hollywood Action',
    year: overrides.year || 2026,
    description: overrides.description || 'Upcoming release.',
    posterUrl: overrides.posterUrl || '/poster.jpg',
    createdAt: overrides.createdAt || '2026-12-07T00:00:00.000Z',
    ...overrides,
  };
}

describe('trailerPartition — strict FunZone vs In-App separation', () => {
  it('normalizes trailer suffixes and years consistently', () => {
    assert.equal(
      normalizeCatalogTitle('Dune: Part Two — Official Trailer (2024)'),
      'dune part two'
    );
    assert.equal(
      normalizeCatalogTitle('AVENGERS: DOOMSDAY - Official Teaser Trailer'),
      'avengers doomsday'
    );
    assert.equal(
      normalizeCatalogTitle('Nightbound - Full Movie'),
      'nightbound'
    );
  });

  it('detects overlap by TMDB ID or normalized title across movies and series', () => {
    const movies = [{ tmdbId: 550, title: 'FIGHT CLUB' }];
    const series = [{ tmdbId: 900, title: 'NIGHTBOUND' }];

    assert.equal(
      isTitleInAppCatalog({ tmdbId: 550, title: 'Different Name' }, movies, series),
      true
    );
    assert.equal(
      isTitleInAppCatalog(
        { title: 'Fight Club — Official Trailer' },
        movies,
        series
      ),
      true
    );
    assert.equal(
      isTitleInAppCatalog({ title: 'Nightbound' }, movies, series),
      true
    );
    assert.equal(
      isTitleInAppCatalog(
        { tmdbId: 99999, title: 'Unreleased Project Hail Mary' },
        movies,
        series
      ),
      false
    );
  });

  it('excludes ALL in-app movies and series from FunZone and deduplicates trailers', () => {
    const inAppMovies = [
      { tmdbId: 101, title: 'AVENGERS: DOOMSDAY' },
      { tmdbId: 102, title: 'MISSION IMPOSSIBLE' },
    ];
    const inAppSeries = [{ tmdbId: 201, title: 'NIGHTBOUND' }];

    const tmdbFunZoneTrailers: AdminTrailer[] = [
      makeTrailer({
        id: 'fz-1',
        tmdbId: 101,
        title: 'Avengers: Doomsday',
        youtubeId: 'yt-avengers',
      }),
      makeTrailer({
        id: 'fz-2',
        tmdbId: 777,
        title: 'The Odyssey',
        youtubeId: 'yt-odyssey',
        mediaType: 'movie',
      }),
      makeTrailer({
        id: 'fz-3',
        tmdbId: 888,
        title: 'Blade Runner 2099',
        youtubeId: 'yt-br2099',
        mediaType: 'tv',
      }),
      makeTrailer({
        id: 'fz-dup',
        tmdbId: 777,
        title: 'The Odyssey — Official Trailer',
        youtubeId: 'yt-odyssey-2',
      }),
    ];

    const adminTrailers: AdminTrailer[] = [
      makeTrailer({
        id: 'trl-custom-1',
        title: 'Nairobi Drift',
        youtubeId: 'yt-nairobi-drift',
      }),
      makeTrailer({
        id: 'trl-dune-two',
        title: 'Dune: Part Two — Official Trailer',
        youtubeId: 'Way9Dexny3w',
      }),
      makeTrailer({
        id: 'trl-nightbound-dup',
        title: 'Nightbound — Official Trailer',
        youtubeId: 'aqz-KE-bpKQ',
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
      ['trl-custom-1', 'fz-2', 'fz-3', 'trl-dune-two']
    );
    assert.ok(result.every((t) => t.isUpcoming === true));
  });
});

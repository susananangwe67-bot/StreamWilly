import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { AdminTrailer, MovieItem, SeriesItem } from '../types/streamwilly';
import {
  findMatchingUploadedTitle,
  inferLegalSourceFromMetadata,
  isBlockedHollywoodTitle,
  isLegalFunZoneCandidate,
} from './legalFunZone';

function makeMovie(overrides: Partial<MovieItem>): MovieItem {
  return {
    id: overrides.id || 'mov-1',
    youtubeId: overrides.youtubeId || 'aqz-KE-bpKQ',
    title: overrides.title || 'Sample Movie',
    youtubeTitle: overrides.youtubeTitle || 'Sample Movie - Full Movie',
    year: overrides.year || 2025,
    durationSeconds: 5400,
    durationLabel: '1h 30m',
    rating: 8.1,
    genres: ['Drama'],
    category: overrides.category || 'Kenyan Movies',
    description: 'Legal full movie',
    posterUrl: '/poster.jpg',
    backdropUrl: '/backdrop.jpg',
    channelTitle: 'StreamWilly',
    approved: overrides.approved ?? true,
    frontPage: true,
    trending: true,
    views: 0,
    uploadedAt: 'Just now',
    cast: [],
    ...overrides,
  };
}

function makeSeries(overrides: Partial<SeriesItem>): SeriesItem {
  return {
    id: overrides.id || 'ser-1',
    title: overrides.title || 'Sample Series',
    year: 2025,
    rating: 8.4,
    maturityRating: '13+',
    genres: ['Drama'],
    category: overrides.category || 'Nollywood',
    description: 'Legal series',
    posterUrl: '/poster.jpg',
    backdropUrl: '/backdrop.jpg',
    approved: overrides.approved ?? true,
    frontPage: true,
    views: 0,
    cast: [],
    seasons: [],
    ...overrides,
  };
}

describe('legalFunZone — strict legal-only FunZone rules', () => {
  it('blocks Dune, Avengers, and Hollywood studio trailers', () => {
    assert.equal(isBlockedHollywoodTitle('Dune: Part Two — Official Trailer'), true);
    assert.equal(isBlockedHollywoodTitle('Avengers: Doomsday'), true);
    assert.equal(isBlockedHollywoodTitle('Spider-Man: Brand New Day'), true);
    assert.equal(
      isLegalFunZoneCandidate({
        id: 'trl-dune-two',
        title: 'Dune: Part Two — Official Trailer',
        category: 'Hollywood Action',
        year: 2024,
      }),
      false
    );
    assert.equal(
      isLegalFunZoneCandidate({
        title: 'Generic Hollywood Action Release',
        category: 'Hollywood Action',
        year: 2026,
      }),
      false
    );
  });

  it('accepts all 6 legal categories and infers legal sources accurately', () => {
    assert.equal(
      inferLegalSourceFromMetadata({
        title: 'His Girl Friday',
        year: 1940,
        category: 'Hollywood Action',
      }),
      'Archive.org / Public Domain'
    );
    assert.equal(
      inferLegalSourceFromMetadata({
        title: 'Popeye the Sailor Meets Sindbad',
        year: 1936,
        genres: ['Animation'],
      }),
      'Cartoons Public Domain'
    );
    assert.equal(
      inferLegalSourceFromMetadata({
        title: 'Lagos Syndicate',
        category: 'Nollywood',
        originCountries: ['NG'],
      }),
      'Nollywood Official'
    );
    assert.equal(
      inferLegalSourceFromMetadata({
        title: 'Mumbai Express',
        category: 'Bollywood',
        originalLanguage: 'hi',
      }),
      'Bollywood Official'
    );
    assert.equal(
      inferLegalSourceFromMetadata({
        title: 'Legend of Jade Valley',
        originalLanguage: 'zh',
        originCountries: ['CN'],
      }),
      'China Official / Youku / Tencent'
    );
    assert.equal(
      inferLegalSourceFromMetadata({
        title: 'Nairobi Dawn',
        category: 'Kenyan Movies',
        originCountries: ['KE'],
      }),
      'Kenya / Indie'
    );
  });

  it('matches uploaded full movies/series and ignores unplayable TMDB trending stubs', () => {
    const uploadedMovies: MovieItem[] = [
      makeMovie({
        id: 'mov-nairobi',
        title: 'Nairobi Dawn',
        category: 'Kenyan Movies',
      }),
      makeMovie({
        id: 'tmdb-mov-999',
        isTmdbTrending: true,
        tmdbId: 999,
        title: 'Trending Stub Only',
      }),
    ];
    const uploadedSeries: SeriesItem[] = [
      makeSeries({
        id: 'ser-lagos',
        title: 'LAGOS ROYALE',
        category: 'Nollywood',
      }),
    ];

    const linkedTrailer: AdminTrailer = {
      id: 'trl-1',
      linkedMovieId: 'mov-nairobi',
      title: 'Nairobi Dawn — Official Trailer',
      youtubeId: 'aqz-KE-bpKQ',
      category: 'Kenyan Movies',
      legalSource: 'Kenya / Indie',
      year: 2025,
      description: 'desc',
      posterUrl: '/p.jpg',
      createdAt: '2026-12-08T00:00:00Z',
    };
    const matchedMovie = findMatchingUploadedTitle(
      linkedTrailer,
      uploadedMovies,
      uploadedSeries
    );
    assert.equal(matchedMovie?.kind, 'movie');
    assert.equal(matchedMovie?.item.id, 'mov-nairobi');

    const seriesMatch = findMatchingUploadedTitle(
      { title: 'Lagos Royale — Official Trailer' },
      uploadedMovies,
      uploadedSeries
    );
    assert.equal(seriesMatch?.kind, 'series');
    assert.equal(seriesMatch?.item.id, 'ser-lagos');

    const stubMatch = findMatchingUploadedTitle(
      { title: 'Trending Stub Only', tmdbId: 999 },
      uploadedMovies,
      uploadedSeries
    );
    assert.equal(stubMatch, null);

    const missingMatch = findMatchingUploadedTitle(
      { title: 'Night of the Living Dead (1968) — Public Domain Trailer' },
      uploadedMovies,
      uploadedSeries
    );
    assert.equal(missingMatch, null);
  });
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isKidsMovie,
  isNonKidsMovie,
  isNonKidsSeries,
  isNonKidsTrailer,
} from './kidsFilter.ts';

test('Kids movie (Genre = Kids, Age Rating = All Ages) goes ONLY to Kids and is hidden everywhere else', () => {
  const cartoon = {
    id: 'k1',
    genres: ['Kids'],
    category: 'Hollywood Action' as const,
    ageRating: 'All Ages' as const,
  };

  assert.equal(isKidsMovie(cartoon), true);
  assert.equal(isNonKidsMovie(cartoon), false);
});

test('Non-Kids genre movies never show in Kids even when All Ages is selected', () => {
  const familyAction = {
    id: 'm1',
    genres: ['Action', 'Comedy'],
    category: 'Hollywood Action' as const,
    ageRating: 'All Ages' as const,
  };

  assert.equal(isKidsMovie(familyAction), false);
  assert.equal(isNonKidsMovie(familyAction), true);
});

test('Adult 18+ rated titles never show in Kids even if tagged Kids', () => {
  const adultTitle = {
    id: 'a1',
    genres: ['Kids'],
    category: 'Hollywood Action' as const,
    ageRating: '18+' as const,
  };

  assert.equal(isKidsMovie(adultTitle), false);
});

test('Kids trailers and series are excluded from FunZone and Series', () => {
  const kidsMovie = {
    id: 'k1',
    tmdbId: 999,
    title: 'Cartoon Fun',
    youtubeId: 'abc123',
    youtubeUrl: 'https://www.youtube.com/watch?v=abc123',
    youtubeTitle: 'Cartoon Fun',
    videoType: 'youtube' as const,
    year: 2024,
    durationSeconds: 3600,
    durationLabel: '1h 0m',
    rating: 0,
    ageRating: 'All Ages' as const,
    genres: ['Kids'],
    category: 'Hollywood Action' as const,
    description: 'Cartoon',
    posterUrl: '',
    backdropUrl: '',
    channelTitle: 'StreamWilly',
    approved: true,
    frontPage: false,
    trending: false,
    createdAt: new Date().toISOString(),
    views: 0,
    uploadedAt: 'Just now',
    cast: [],
  };

  assert.equal(
    isNonKidsSeries({ genres: ['Kids'], category: 'Hollywood Action' }),
    false
  );
  assert.equal(
    isNonKidsTrailer(
      {
        id: 't1',
        title: 'Cartoon Trailer',
        youtubeId: 'abc123',
        category: 'Hollywood Action',
        year: 2024,
        description: '',
        posterUrl: '',
        createdAt: '',
        linkedMovieId: 'k1',
      },
      [kidsMovie]
    ),
    false
  );
});

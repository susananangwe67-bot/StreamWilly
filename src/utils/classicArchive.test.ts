import assert from 'node:assert/strict';
import test from 'node:test';
import type {
  MovieItem,
  OfflineDownloadItem,
  SeriesItem,
} from '../types/streamwilly';
import {
  SIX_MONTHS_MS,
  filterOfflineClassicCatalog,
  formatClassicViews,
  getDownloadedEpisodesForSeries,
  groupClassicByYear,
  isClassicItem,
  isMovieDownloadedInApp,
  partitionHomeAndClassic,
} from './classicArchive';

const NOW = Date.UTC(2026, 11, 10, 0, 0, 0); // 2026-12-10

function makeMovie(overrides: Partial<MovieItem>): MovieItem {
  return {
    id: 'mov-1',
    youtubeId: 'aqz-KE-bpKQ',
    title: 'Sample Movie',
    youtubeTitle: 'Sample Movie - Full Movie',
    year: 2026,
    durationSeconds: 5400,
    durationLabel: '1h 30m',
    rating: 8.0,
    genres: ['Action'],
    category: 'Hollywood Action',
    description: 'Description',
    posterUrl: '/posters/hollywood-action.jpg',
    backdropUrl: '/posters/hollywood-action.jpg',
    channelTitle: 'StreamWilly',
    approved: true,
    frontPage: true,
    trending: false,
    views: 1200,
    uploadedAt: 'Just now',
    cast: [],
    ...overrides,
  };
}

function makeSeries(overrides: Partial<SeriesItem>): SeriesItem {
  return {
    id: 'ser-1',
    title: 'Sample Series',
    year: 2026,
    rating: 8.4,
    maturityRating: '16+',
    genres: ['Thriller'],
    category: 'Kenyan Movies',
    description: 'Series desc',
    posterUrl: '/posters/kenyan-movies.jpg',
    backdropUrl: '/posters/kenyan-movies.jpg',
    approved: true,
    frontPage: true,
    views: 9000,
    cast: [],
    seasons: [
      {
        seasonNumber: 1,
        episodes: [
          {
            id: 'ep-1',
            episodeNumber: 1,
            title: 'Pilot',
            youtubeId: 'aqz-KE-bpKQ',
            durationSeconds: 2700,
            durationLabel: '45m',
            description: 'Ep 1',
            thumbnailUrl: '/posters/kenyan-movies.jpg',
          },
        ],
      },
    ],
    ...overrides,
  };
}

test('isClassicItem honors Admin override, 6-month age, and release year <= currentYear - 2', () => {
  const recentIso = new Date(NOW - 10 * 86_400_000).toISOString();
  const oldIso = new Date(NOW - SIX_MONTHS_MS - 86_400_000).toISOString();

  assert.equal(isClassicItem({ year: 2026, createdAt: recentIso }, NOW), false);
  assert.equal(isClassicItem({ year: 2026, createdAt: oldIso }, NOW), true);
  assert.equal(isClassicItem({ year: 2024 }, NOW), true);
  assert.equal(isClassicItem({ year: 2025 }, NOW), false);

  // Admin overrides take top precedence
  assert.equal(
    isClassicItem({ isClassic: true, year: 2026, createdAt: recentIso }, NOW),
    true
  );
  assert.equal(
    isClassicItem({ isClassic: false, year: 2021, createdAt: oldIso }, NOW),
    false
  );

  // Trending TMDB feed stays on Home unless moved by Admin
  assert.equal(isClassicItem({ isTmdbTrending: true, year: 2024 }, NOW), false);
  assert.equal(
    isClassicItem({ isTmdbTrending: true, isClassic: true, year: 2024 }, NOW),
    true
  );
});

test('partitionHomeAndClassic separates movies and series cleanly without losing items', () => {
  const mNew = makeMovie({ id: 'm-new', title: 'New Drop', year: 2026 });
  const mMoved = makeMovie({ id: 'm-moved', title: 'Moved Hit', year: 2026, isClassic: true });
  const mOld = makeMovie({ id: 'm-old', title: 'Old Gem', year: 2023 });
  const sNew = makeSeries({ id: 's-new', title: 'Fresh Series', year: 2025 });
  const sOld = makeSeries({ id: 's-old', title: 'Nightbound', year: 2024 });

  const out = partitionHomeAndClassic([mNew, mMoved, mOld], [sNew, sOld], NOW);
  assert.deepEqual(
    out.homeMovies.map((m) => m.id),
    ['m-new']
  );
  assert.deepEqual(
    out.classicMovies.map((m) => m.id),
    ['m-moved', 'm-old']
  );
  assert.deepEqual(
    out.homeSeries.map((s) => s.id),
    ['s-new']
  );
  assert.deepEqual(
    out.classicSeries.map((s) => s.id),
    ['s-old']
  );
});

test('groupClassicByYear groups descending by year and sorts within year by views', () => {
  const items = [
    makeMovie({ id: 'a', title: 'Older 2022', year: 2022, views: 500 }),
    makeMovie({ id: 'b', title: 'Popular 2024', year: 2024, views: 9000 }),
    makeMovie({ id: 'c', title: 'Less Viewed 2024', year: 2024, views: 100 }),
    makeMovie({ id: 'd', title: 'Vintage 2021', year: 2021, views: 300 }),
  ];
  const groups = groupClassicByYear(items);
  assert.deepEqual(
    groups.map((g) => g.year),
    [2024, 2022, 2021]
  );
  assert.deepEqual(
    groups[0].items.map((i) => i.id),
    ['b', 'c']
  );
});

test('filterOfflineClassicCatalog and download matchers isolate downloaded titles only', () => {
  const m1 = makeMovie({ id: 'mov-1', title: 'Downloaded Classic', year: 2022 });
  const m2 = makeMovie({ id: 'mov-2', title: 'Online Only Classic', year: 2023 });
  const s1 = makeSeries({ id: 'ser-1', title: 'Downloaded Series', year: 2022 });
  const s2 = makeSeries({
    id: 'ser-2',
    title: 'Online Series',
    year: 2021,
    seasons: [
      {
        seasonNumber: 1,
        episodes: [
          {
            id: 'ep-2',
            episodeNumber: 1,
            title: 'Ep 1',
            youtubeId: 'YE7VzlLtp-4',
            durationSeconds: 2400,
            durationLabel: '40m',
            description: '',
            thumbnailUrl: '',
          },
        ],
      },
    ],
  });

  const downloads: OfflineDownloadItem[] = [
    {
      id: 'mov:mov-1',
      contentId: 'mov-1',
      contentType: 'movie',
      title: 'Downloaded Classic',
      posterUrl: '/posters/hollywood-action.jpg',
      videoUrl: '/uploads/movies/test.mp4',
      filename: 'Downloaded Classic',
      sizeBytes: 1024000,
      progress: 100,
      status: 'downloaded',
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: 'ep:ep-1',
      contentId: 'ep-1',
      contentType: 'episode',
      seriesId: 'ser-1',
      seasonNumber: 1,
      episodeNumber: 1,
      title: 'Downloaded Series - S1E1',
      posterUrl: '/posters/kenyan-movies.jpg',
      videoUrl: '/uploads/movies/ep1.mp4',
      filename: 'ep1.mp4',
      sizeBytes: 512000,
      progress: 100,
      status: 'downloaded',
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: 'mov:mov-2',
      contentId: 'mov-2',
      contentType: 'movie',
      title: 'Online Only Classic',
      posterUrl: '/posters/hollywood-action.jpg',
      videoUrl: '/uploads/movies/fail.mp4',
      filename: 'fail',
      sizeBytes: 0,
      progress: 20,
      status: 'downloading',
      createdAt: NOW,
      updatedAt: NOW,
    },
  ];

  assert.ok(isMovieDownloadedInApp('mov-1', downloads));
  assert.equal(isMovieDownloadedInApp('mov-2', downloads), undefined);
  assert.equal(getDownloadedEpisodesForSeries(s1, downloads).length, 1);
  assert.equal(getDownloadedEpisodesForSeries(s2, downloads).length, 0);

  const offlineCatalog = filterOfflineClassicCatalog({
    classicMovies: [m1, m2],
    classicSeries: [s1, s2],
    downloads,
  });
  assert.deepEqual(
    offlineCatalog.movies.map((m) => m.id),
    ['mov-1']
  );
  assert.deepEqual(
    offlineCatalog.series.map((s) => s.id),
    ['ser-1']
  );
});

test('formatClassicViews formats counts cleanly', () => {
  assert.equal(formatClassicViews(1), '1 view');
  assert.equal(formatClassicViews(420), '420 views');
  assert.equal(formatClassicViews(12500), '12.5K views');
  assert.equal(formatClassicViews(2400000), '2.4M views');
});

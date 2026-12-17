import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdminAnalyticsPayload,
  buildCatalogMetaIndex,
  computeMostWatched,
  computeViewsLast7Days,
  countNewUsersToday,
  formatJoinedDate,
  formatTimeAgo,
  selectNewestProfiles,
  type AnalyticsProfileRow,
} from './adminAnalytics';
import type { MovieItem, ViewRecord } from '../types/streamwilly';

const NOW = Date.parse('2026-12-09T18:00:00.000Z');

test('formatTimeAgo formats seconds, minutes, hours, days cleanly', () => {
  assert.equal(formatTimeAgo(NOW - 25_000, NOW), 'Just now');
  assert.equal(formatTimeAgo(NOW - 5 * 60_000, NOW), '5 mins ago');
  assert.equal(formatTimeAgo(NOW - 2 * 3600_000, NOW), '2 hours ago');
  assert.equal(formatTimeAgo(NOW - 1 * 3600_000, NOW), '1 hour ago');
  assert.equal(formatTimeAgo(NOW - 3 * 86400_000, NOW), '3 days ago');
});

test('formatJoinedDate formats UTC date cleanly', () => {
  assert.equal(formatJoinedDate('2026-12-09T12:00:00.000Z'), 'Dec 9, 2026');
});

test('countNewUsersToday and selectNewestProfiles enforce descending order and limit 10', () => {
  const profiles: AnalyticsProfileRow[] = Array.from({ length: 12 }, (_, idx) => ({
    id: `u-${idx}`,
    name: `User ${idx}`,
    email: `user${idx}@example.com`,
    created_at:
      idx < 3
        ? new Date(NOW - idx * 3600_000).toISOString()
        : new Date(NOW - (idx + 1) * 86400_000).toISOString(),
  }));

  assert.equal(countNewUsersToday(profiles, NOW), 3);
  const top10 = selectNewestProfiles(profiles, 10, NOW);
  assert.equal(top10.length, 10);
  assert.equal(top10[0].name, 'User 0');
  assert.equal(top10[1].timeAgo, '1 hour ago');
});

test('computeMostWatched filters by This Week / This Month / All Time and joins movie metadata', () => {
  const movies: MovieItem[] = [
    {
      id: 'sb-2',
      youtubeId: 'abc123def45',
      title: 'Nairobi Heist',
      youtubeTitle: 'Nairobi Heist - Full Movie',
      year: 2025,
      durationSeconds: 5400,
      durationLabel: '1h 30m',
      rating: 8.4,
      genres: ['Action'],
      category: 'Kenyan Movies',
      description: 'Heist thriller.',
      posterUrl: 'https://example.com/heist.jpg',
      backdropUrl: 'https://example.com/heist.jpg',
      channelTitle: 'StreamWilly',
      approved: true,
      frontPage: true,
      trending: true,
      views: 10,
      uploadedAt: 'StreamWilly',
      cast: [],
    },
  ];

  const views: ViewRecord[] = [
    { id: 'v1', movie_id: '2', created_at: new Date(NOW - 2 * 86400_000).toISOString() },
    { id: 'v2', movie_id: 'sb-2', created_at: new Date(NOW - 1 * 86400_000).toISOString() },
    {
      id: 'v3',
      movie_id: 'mov-old',
      title: 'Monthly Hit',
      category: 'Nollywood',
      created_at: new Date(NOW - 15 * 86400_000).toISOString(),
    },
    {
      id: 'v4',
      movie_id: 'mov-old',
      title: 'Monthly Hit',
      category: 'Nollywood',
      created_at: new Date(NOW - 16 * 86400_000).toISOString(),
    },
    {
      id: 'v5',
      movie_id: 'mov-old',
      title: 'Monthly Hit',
      category: 'Nollywood',
      created_at: new Date(NOW - 40 * 86400_000).toISOString(),
    },
  ];

  const metaIndex = buildCatalogMetaIndex({ movies, series: [], trailers: [] });
  const week = computeMostWatched({ views, metaIndex, period: 'week', nowMs: NOW });
  assert.equal(week.length, 1);
  assert.equal(week[0].title, 'Nairobi Heist');
  assert.equal(week[0].viewsCount, 2);

  const month = computeMostWatched({ views, metaIndex, period: 'month', nowMs: NOW });
  assert.equal(month.length, 2);
  assert.equal(month[0].viewsCount, 2);

  const all = computeMostWatched({ views, metaIndex, period: 'all', nowMs: NOW });
  assert.equal(all[0].title, 'Monthly Hit');
  assert.equal(all[0].viewsCount, 3);

  const fullPayload = buildAdminAnalyticsPayload({
    profiles: [
      { id: 'u1', email: 'a@test.com', name: 'Alice', created_at: new Date(NOW - 1000).toISOString() },
    ],
    views,
    movies,
    series: [],
    trailers: [],
    nowMs: NOW,
  });
  assert.equal(fullPayload.totalUsers, 1);
  assert.equal(fullPayload.totalViews, 5);
  assert.equal(fullPayload.mostWatched.week[0].title, 'Nairobi Heist');
  assert.equal(fullPayload.viewsLast7Days?.length, 7);
  const last7 = computeViewsLast7Days(views, NOW);
  assert.equal(last7.reduce((sum, d) => sum + d.count, 0), 2);
});

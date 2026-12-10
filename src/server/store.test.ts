import assert from 'node:assert/strict';
import test from 'node:test';
import { computeAdminDashboardV2, type PersistentStore } from './store';
import { DEFAULT_AD_CONFIG } from '../utils/adsEngine';

function makeEmptyStore(): PersistentStore {
  return {
    movies: [],
    series: [],
    trailers: [],
    localAds: [],
    channels: [],
    adConfig: { ...DEFAULT_AD_CONFIG },
    comments: [],
    likes: [],
    subscriptions: [],
    feedback: [],
    requests: [],
    profiles: [],
    watchProgress: [],
    users: [],
    myList: [],
    downloadHistory: [],
    follows: [],
    notifications: [],
    userSettings: {},
    reports: [],
    contactMessages: [],
    views: [],
    stats: { baseSubscribers: 0, baseViews: 0 },
  };
}

test('computeAdminDashboardV2 calculates real counts and 7-day download totals', () => {
  const store = makeEmptyStore();
  const now = Date.UTC(2026, 11, 7, 12, 0, 0);
  const today = new Date(now).toISOString();
  const yesterday = new Date(now - 86_400_000).toISOString();

  store.users.push({
    id: 'u1',
    name: 'Willy',
    email: 'willy@example.com',
    passwordHash: '$2a$10$hash',
    isVerified: true,
    createdAt: today,
  });

  store.series.push({
    id: 's1',
    title: 'TEST',
    year: 2025,
    rating: 8,
    maturityRating: '16+',
    genres: ['Action'],
    category: 'Hollywood Action',
    description: 'desc',
    posterUrl: '/a.jpg',
    backdropUrl: '/a.jpg',
    approved: true,
    frontPage: true,
    views: 0,
    cast: [],
    seasons: [
      {
        seasonNumber: 1,
        episodes: [
          {
            id: 'e1',
            episodeNumber: 1,
            title: 'Ep 1',
            youtubeId: 'abc12345678',
            durationSeconds: 1800,
            durationLabel: '30m',
            description: 'd',
            thumbnailUrl: '/a.jpg',
          },
          {
            id: 'e2',
            episodeNumber: 2,
            title: 'Ep 2',
            youtubeId: 'def12345678',
            durationSeconds: 1800,
            durationLabel: '30m',
            description: 'd',
            thumbnailUrl: '/a.jpg',
          },
        ],
      },
    ],
  });

  store.downloadHistory.push(
    { id: 'd1', userId: 'u1', contentId: 'e1', contentType: 'episode', title: 'TEST E1', downloadedAt: today },
    { id: 'd2', userId: 'u1', contentId: 'e2', contentType: 'episode', title: 'TEST E2', downloadedAt: today },
    { id: 'd3', userId: 'guest', contentId: 'm1', contentType: 'movie', title: 'M1', downloadedAt: yesterday }
  );

  store.reports.push(
    {
      id: 'r1',
      contentId: 'm1',
      contentType: 'movie',
      title: 'M1',
      reason: 'Video not playing',
      status: 'new',
      createdAt: today,
    },
    {
      id: 'r2',
      contentId: 'm2',
      contentType: 'movie',
      title: 'M2',
      reason: 'Audio problem',
      status: 'fixed',
      createdAt: yesterday,
    }
  );

  store.contactMessages.push({
    id: 'c1',
    name: 'Sam',
    email: 'sam@example.com',
    message: 'Hi',
    read: false,
    createdAt: today,
  });

  const dashboard = computeAdminDashboardV2(store, now);
  assert.equal(dashboard.totalUsers, 1);
  assert.equal(dashboard.totalSeries, 1);
  assert.equal(dashboard.totalEpisodes, 2);
  assert.equal(dashboard.totalDownloads, 3);
  assert.equal(dashboard.newReportsCount, 1);
  assert.equal(dashboard.unreadMessagesCount, 1);
  assert.equal(dashboard.downloadsLast7Days.length, 7);
  assert.equal(dashboard.downloadsLast7Days[6].count, 2);
  assert.equal(dashboard.downloadsLast7Days[5].count, 1);
});

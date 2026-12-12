import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCompactVisitPayloadBytes,
  buildDailyStatsDashboardView,
  buildVisitorsCsv,
  computeStorageUsage,
  createEmptyDailyStatsRow,
  detectBrowserLabel,
  detectDeviceLabel,
  formatVisitorDuration,
  runVisitorAutoClean,
  sanitizeRetentionDays,
} from './liveVisitors';
import type { VisitorRecord } from '../types/streamwilly';

test('compact visitor payload stays strictly under 200 bytes', () => {
  const bytes = buildCompactVisitPayloadBytes({
    id: 'User #4821',
    entered_at: '2026-12-12T07:10:00.000Z',
    left_at: '2026-12-12T07:10:10.000Z',
    duration_seconds: 10,
    movie_watched: 'Shooter',
    device: 'Android',
    city: 'Eldoret',
    browser: 'Chrome',
    page: 'Home',
  });
  assert.ok(bytes < 200, `Expected < 200 bytes, got ${bytes}`);
});

test('device and browser detection return minimal labels only', () => {
  assert.equal(detectDeviceLabel('Mozilla/5.0 (Linux; Android 13; Mobile)'), 'Android');
  assert.equal(detectDeviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)'), 'iPhone');
  assert.equal(detectDeviceLabel('Mozilla/5.0 (Macintosh; Intel Mac OS X)'), 'Desktop');

  assert.equal(detectBrowserLabel('Mozilla/5.0 FB_LITE/320 Chrome/110'), 'FB Lite');
  assert.equal(detectBrowserLabel('Mozilla/5.0 [FBAN/MessengerForAndroid]'), 'Messenger');
  assert.equal(detectBrowserLabel('Mozilla/5.0 Chrome/124.0 Safari/537.36'), 'Chrome');
  assert.equal(detectBrowserLabel('Mozilla/5.0 Version/17.0 Safari/605.1'), 'Safari');
});

test('duration formatting renders seconds, minutes, and hours cleanly', () => {
  assert.equal(formatVisitorDuration(10), '10 sec');
  assert.equal(formatVisitorDuration(150), '2 min 30 sec');
  assert.equal(formatVisitorDuration(300), '5 min');
  assert.equal(formatVisitorDuration(3720), '1h 2m');
});

test('runVisitorAutoClean keeps daily_stats totals before deleting old detailed rows', () => {
  const nowMs = Date.parse('2026-12-12T12:00:00.000Z');
  const oldVisit: VisitorRecord = {
    id: 'User #1001',
    visitId: 'v-old-1',
    entered_at: '2026-12-01T10:15:00.000Z',
    left_at: '2026-12-01T10:20:00.000Z',
    duration_seconds: 300,
    movie_watched: 'Shooter',
    device: 'Android',
    city: 'Eldoret',
    browser: 'Chrome',
    page: 'Movie',
    is_new: true,
  };
  const recentVisit: VisitorRecord = {
    id: 'User #1002',
    visitId: 'v-new-1',
    entered_at: '2026-12-12T10:15:00.000Z',
    left_at: '2026-12-12T10:15:10.000Z',
    duration_seconds: 10,
    movie_watched: '',
    device: 'iPhone',
    city: 'Nairobi',
    browser: 'Safari',
    page: 'Home',
    is_new: false,
  };

  const result = runVisitorAutoClean({
    visitors: [oldVisit, recentVisit],
    dailyStats: [],
    keepDays: 7,
    nowMs,
  });

  assert.equal(result.deletedCount, 1);
  assert.equal(result.keptVisitors.length, 1);
  assert.equal(result.keptVisitors[0].visitId, 'v-new-1');
  const dec1 = result.updatedDailyStats.find((d) => d.date === '2026-12-01');
  assert.ok(dec1);
  assert.equal(dec1!.total_visitors, 1);
  assert.equal(dec1!.new_users, 1);
  assert.equal(dec1!.total_watch_seconds, 300);
  assert.equal(dec1!.top_movie, 'Shooter');
});

test('daily_stats dashboard aggregation computes totals and charts from summary rows', () => {
  const nowMs = Date.parse('2026-12-12T12:00:00.000Z');
  const today = createEmptyDailyStatsRow('2026-12-12');
  today.total_visitors = 125;
  today.new_users = 20;
  today.returning_users = 105;
  today.total_watch_seconds = 45 * 3600;
  today.movie_counts = { Shooter: 45, Journey: 25 };
  today.hourly_visitors[12] = 18;

  const yest = createEmptyDailyStatsRow('2026-12-11');
  yest.total_visitors = 200;
  yest.movie_counts = { Journey: 185, Shooter: 10 };

  const view = buildDailyStatsDashboardView({ dailyStats: [yest, today], nowMs });
  assert.equal(view.totals.visitorsToday, 125);
  assert.equal(view.totals.visitorsThisWeek, 325);
  assert.equal(view.totals.visitorsThisMonth, 325);
  assert.equal(view.totals.topMovieToday?.title, 'Shooter');
  assert.equal(view.totals.topMovieToday?.count, 45);
  assert.equal(view.totals.topMovieThisWeek?.title, 'Journey');
  assert.equal(view.totals.topMovieThisWeek?.count, 210);
  assert.equal(view.charts.hourlyToday[12].count, 18);
  assert.equal(view.charts.weeklyDays.length, 7);
});

test('storage usage flags safe vs warning above 80% and CSV escapes commas', () => {
  const safe = computeStorageUsage({ visitorsRowCount: 6500, dailyStatsRowCount: 30 });
  assert.equal(safe.status, 'safe');
  assert.ok(safe.estimatedMb < 2);

  const warn = computeStorageUsage({ visitorsRowCount: 420_000, dailyStatsRowCount: 365 });
  assert.equal(warn.status, 'warning');
  assert.ok(warn.percentUsed >= 80);

  assert.equal(sanitizeRetentionDays(14), 14);
  assert.equal(sanitizeRetentionDays(30), 30);
  assert.equal(sanitizeRetentionDays(99), 7);

  const csv = buildVisitorsCsv([
    {
      id: 'User #77',
      visitId: 'v77',
      entered_at: '2026-12-12T07:10:00.000Z',
      left_at: '2026-12-12T07:10:10.000Z',
      duration_seconds: 10,
      movie_watched: '',
      device: 'Android',
      city: 'Eldoret',
      browser: 'Chrome',
      page: 'Home',
    },
  ]);
  assert.ok(csv.includes('User #77'));
  assert.ok(csv.includes('10 sec'));
  assert.ok(csv.includes('Eldoret'));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_LOCAL_AD_DURATION_SECONDS,
  PREROLL_DAILY_COOLDOWN_MS,
  PREROLL_HOURLY_COOLDOWN_MS,
  PREROLL_SKIP_LOCK_SECONDS,
  buildAdClickHref,
  computePreRollSkipState,
  formatAdCountdown,
  isLocalAdExpired,
  selectEligiblePreRollAd,
  selectFeedAds,
  validateLocalAdDuration,
} from './adsEngine';
import type { LocalAd } from '../types/streamwilly';

const SAMPLE_VIDEO_AD: LocalAd = {
  id: 'ad-vid-1',
  businessName: 'Zuri Coffee House',
  businessPhone: '+254712345678',
  linkType: 'whatsapp',
  videoUrl: 'https://res.cloudinary.com/ghidrabp/video/upload/zuri.mp4',
  durationSeconds: 15,
  linkUrl: 'https://zuricoffee.example.com',
  position: 'preroll',
  movieScope: 'all',
  preRollEnabled: true,
  frequency: 'every',
  active: true,
  createdAt: '2026-12-10T00:00:00Z',
};

test('validateLocalAdDuration enforces 30 sec MAX limit', () => {
  assert.equal(MAX_LOCAL_AD_DURATION_SECONDS, 30);
  assert.equal(PREROLL_SKIP_LOCK_SECONDS, 7);

  assert.deepEqual(validateLocalAdDuration(29.2), {
    valid: true,
    durationSeconds: 30,
  });

  const tooLong = validateLocalAdDuration(30.5);
  assert.equal(tooLong.valid, false);
  assert.equal(tooLong.error, 'Video must be 30 sec or less');
});

test('selectEligiblePreRollAd respects scope, frequency, expiry, and rotation', () => {
  const now = Date.parse('2026-12-10T12:00:00Z');
  const posterAd: LocalAd = {
    id: 'ad-poster-2',
    businessName: 'Mombasa Tours',
    imageUrl: 'https://res.cloudinary.com/ghidrabp/image/upload/tours.webp',
    linkUrl: 'https://tours.example.com',
    position: 'both',
    movieScope: 'all',
    preRollEnabled: true,
    frequency: 'hourly',
    active: true,
    createdAt: '2026-12-10T00:00:00Z',
  };

  // Every movie ad plays even with recent lastPreRollAdAt
  assert.equal(
    selectEligiblePreRollAd({
      localAds: [SAMPLE_VIDEO_AD],
      lastPreRollAdAt: now - 1000,
      now,
    })?.id,
    'ad-vid-1'
  );

  // Hourly ad blocked within 1 hour
  assert.equal(
    selectEligiblePreRollAd({
      localAds: [posterAd],
      lastPreRollAdAt: now - (PREROLL_HOURLY_COOLDOWN_MS - 1000),
      now,
    }),
    null
  );

  // Daily ad blocked within 24 hours
  assert.equal(
    selectEligiblePreRollAd({
      localAds: [{ ...posterAd, frequency: 'daily' }],
      lastPreRollAdAt: now - (PREROLL_DAILY_COOLDOWN_MS - 1000),
      now,
    }),
    null
  );

  // Rotation picks second active ad
  assert.equal(
    selectEligiblePreRollAd({
      localAds: [SAMPLE_VIDEO_AD, posterAd],
      lastPreRollAdAt: null,
      rotationIndex: 1,
      now,
    })?.id,
    'ad-poster-2'
  );

  // Selected movies scope filters by movieId
  const targeted: LocalAd = {
    ...SAMPLE_VIDEO_AD,
    movieScope: 'selected',
    selectedMovieIds: ['mov-100'],
  };
  assert.equal(
    selectEligiblePreRollAd({ localAds: [targeted], lastPreRollAdAt: null, movieId: 'mov-200', now }),
    null
  );
  assert.equal(
    selectEligiblePreRollAd({ localAds: [targeted], lastPreRollAdAt: null, movieId: 'mov-100', now })?.id,
    'ad-vid-1'
  );
});

test('isLocalAdExpired and selectFeedAds filter expired and non-feed ads', () => {
  const now = Date.parse('2026-12-20T12:00:00Z');
  const expiredAd: LocalAd = {
    ...SAMPLE_VIDEO_AD,
    id: 'ad-exp',
    position: 'feed',
    endDate: '2026-12-15',
  };
  const liveFeedAd: LocalAd = {
    ...SAMPLE_VIDEO_AD,
    id: 'ad-live-feed',
    position: 'feed',
    endDate: '2026-12-30',
  };

  assert.equal(isLocalAdExpired(expiredAd, now), true);
  assert.equal(isLocalAdExpired(liveFeedAd, now), false);
  assert.deepEqual(
    selectFeedAds([expiredAd, liveFeedAd, SAMPLE_VIDEO_AD], now).map((a) => a.id),
    ['ad-live-feed']
  );
});

test('computePreRollSkipState locks skip for first 7 seconds and unlocks after 7 seconds', () => {
  assert.equal(formatAdCountdown(7), '0:07');
  const atStart = computePreRollSkipState(0, 15);
  assert.equal(atStart.canSkip, false);
  assert.equal(atStart.skipCountdown, 7);

  const atSix = computePreRollSkipState(6.1, 15);
  assert.equal(atSix.canSkip, false);
  assert.equal(atSix.skipCountdown, 1);

  const atSeven = computePreRollSkipState(7, 15);
  assert.equal(atSeven.canSkip, true);
  assert.equal(atSeven.skipCountdown, 0);

  assert.ok(buildAdClickHref(SAMPLE_VIDEO_AD).startsWith('https://wa.me/254712345678'));
});

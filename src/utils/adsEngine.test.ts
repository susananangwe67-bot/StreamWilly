import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOCAL_PREROLL_COOLDOWN_MS,
  MAX_LOCAL_AD_DURATION_SECONDS,
  computePreRollSkipState,
  formatAdCountdown,
  resolveInFeedAdSlot,
  resolveTopHomeAdSlot,
  selectEligiblePreRollAd,
  shouldShowInterstitial,
  validateLocalAdDuration,
} from './adsEngine';
import type { LocalAd } from '../types/streamwilly';

const SAMPLE_VIDEO_AD: LocalAd = {
  id: 'ad-vid-1',
  businessName: 'Zuri Coffee House',
  tagline: 'Fresh Espresso Every Morning',
  videoUrl: '/uploads/ads/zuri-15s.mp4',
  durationSeconds: 15,
  linkUrl: 'https://zuricoffee.example.com',
  position: 'preroll',
  active: true,
  createdAt: '2026-12-10T00:00:00Z',
};

test('Home banners and AdMob interstitials stay disabled', () => {
  assert.equal(
    shouldShowInterstitial({
      adsEnabled: true,
      trigger: 'home_to_player',
      moviesWatchedCount: 3,
      lastInterstitialAt: null,
      now: 1000000,
    }),
    false
  );
  assert.deepEqual(resolveTopHomeAdSlot(true, [SAMPLE_VIDEO_AD]), { type: 'none' });
  assert.deepEqual(resolveInFeedAdSlot(true, [SAMPLE_VIDEO_AD]), { type: 'none' });
});

test('validateLocalAdDuration strictly enforces 15 sec MAX limit', () => {
  assert.equal(MAX_LOCAL_AD_DURATION_SECONDS, 15);
  assert.deepEqual(validateLocalAdDuration(12.2), {
    valid: true,
    durationSeconds: 13,
  });
  assert.deepEqual(validateLocalAdDuration(15), {
    valid: true,
    durationSeconds: 15,
  });

  const tooLong = validateLocalAdDuration(15.1);
  assert.equal(tooLong.valid, false);
  assert.equal(tooLong.error, 'Video must be 15 sec or less');

  const invalidZero = validateLocalAdDuration(0);
  assert.equal(invalidZero.valid, false);
});

test('selectEligiblePreRollAd enforces max 1 ad per 30 minutes and ignores ads without videoUrl', () => {
  const now = 10_000_000;
  const legacyBannerAd: LocalAd = {
    id: 'ad-banner-only',
    businessName: 'Old Banner',
    imageUrl: '/uploads/banner.jpg',
    linkUrl: 'https://example.com',
    position: 'top_home',
    active: true,
    createdAt: '2026-12-01T00:00:00Z',
  };

  assert.equal(
    selectEligiblePreRollAd({
      localAds: [legacyBannerAd],
      lastPreRollAdAt: null,
      now,
    }),
    null
  );

  assert.equal(
    selectEligiblePreRollAd({
      localAds: [{ ...SAMPLE_VIDEO_AD, active: false }],
      lastPreRollAdAt: null,
      now,
    }),
    null
  );

  // Within 30 minutes cooldown -> blocked
  assert.equal(
    selectEligiblePreRollAd({
      localAds: [SAMPLE_VIDEO_AD],
      lastPreRollAdAt: now - (LOCAL_PREROLL_COOLDOWN_MS - 1000),
      now,
    }),
    null
  );

  // At or after 30 minutes -> eligible
  assert.equal(
    selectEligiblePreRollAd({
      localAds: [legacyBannerAd, SAMPLE_VIDEO_AD],
      lastPreRollAdAt: now - LOCAL_PREROLL_COOLDOWN_MS,
      now,
    })?.id,
    SAMPLE_VIDEO_AD.id
  );
});

test('computePreRollSkipState locks skip for first 10 seconds and unlocks Skip Ad >> after 10 seconds', () => {
  assert.equal(formatAdCountdown(15), '0:15');
  assert.equal(formatAdCountdown(9), '0:09');
  assert.equal(formatAdCountdown(0), '0:00');

  const atStart = computePreRollSkipState(0, 15);
  assert.equal(atStart.canSkip, false);
  assert.equal(atStart.skipCountdown, 10);
  assert.equal(atStart.formattedCountdown, '0:15');

  const atNineSeconds = computePreRollSkipState(9.2, 15);
  assert.equal(atNineSeconds.canSkip, false);
  assert.equal(atNineSeconds.skipCountdown, 1);
  assert.equal(atNineSeconds.formattedCountdown, '0:06');

  const atTenSeconds = computePreRollSkipState(10, 15);
  assert.equal(atTenSeconds.canSkip, true);
  assert.equal(atTenSeconds.skipCountdown, 0);
  assert.equal(atTenSeconds.formattedCountdown, '0:05');

  // Even if metadata reports >15s, duration is capped at 15s max
  const capped = computePreRollSkipState(15, 25);
  assert.equal(capped.effectiveDuration, 15);
  assert.equal(capped.remainingSeconds, 0);
  assert.equal(capped.progressPct, 100);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_AD_CONFIG,
  INTERSTITIAL_COOLDOWN_MS,
  resolveInFeedAdSlot,
  resolveTopHomeAdSlot,
  shouldShowInterstitial,
} from './adsEngine';
import type { LocalAd } from '../types/streamwilly';

test('default test AdMob IDs match Google test unit specification', () => {
  assert.equal(DEFAULT_AD_CONFIG.bannerUnitId, 'ca-app-pub-3940256099942544/6300978111');
  assert.equal(DEFAULT_AD_CONFIG.interstitialUnitId, 'ca-app-pub-3940256099942544/1033173712');
});

test('shouldShowInterstitial blocks ads when adsEnabled is false', () => {
  assert.equal(
    shouldShowInterstitial({
      adsEnabled: false,
      trigger: 'home_to_player',
      moviesWatchedCount: 3,
      lastInterstitialAt: null,
      now: 1000000,
    }),
    false
  );
});

test('shouldShowInterstitial enforces max 1 interstitial per 3 minutes', () => {
  const now = 500_000;
  assert.equal(
    shouldShowInterstitial({
      adsEnabled: true,
      trigger: 'home_to_player',
      moviesWatchedCount: 0,
      lastInterstitialAt: now - (INTERSTITIAL_COOLDOWN_MS - 1000),
      now,
    }),
    false
  );

  assert.equal(
    shouldShowInterstitial({
      adsEnabled: true,
      trigger: 'home_to_player',
      moviesWatchedCount: 0,
      lastInterstitialAt: now - INTERSTITIAL_COOLDOWN_MS,
      now,
    }),
    true
  );
});

test('shouldShowInterstitial triggers after 2 movies when off cooldown', () => {
  assert.equal(
    shouldShowInterstitial({
      adsEnabled: true,
      trigger: 'after_movie',
      moviesWatchedCount: 1,
      lastInterstitialAt: null,
      now: 1000,
    }),
    false
  );
  assert.equal(
    shouldShowInterstitial({
      adsEnabled: true,
      trigger: 'after_movie',
      moviesWatchedCount: 2,
      lastInterstitialAt: null,
      now: 1000,
    }),
    true
  );
});

test('resolveTopHomeAdSlot prioritizes active local ad and falls back to AdMob Native', () => {
  const sampleLocalAd: LocalAd = {
    id: 'ad-1',
    businessName: 'Nairobi Coffee Roasters',
    tagline: 'Fresh Highland Beans Delivered Daily',
    imageUrl: '/src/assets/images/poster_kenyan_thriller_1796499198424.jpg',
    linkUrl: 'https://example.com',
    position: 'top_home',
    active: true,
    createdAt: '2026-12-05T00:00:00Z',
  };

  assert.deepEqual(resolveTopHomeAdSlot(true, [sampleLocalAd]), {
    type: 'local',
    ad: sampleLocalAd,
  });

  assert.deepEqual(resolveTopHomeAdSlot(true, []), {
    type: 'admob_native',
  });

  assert.deepEqual(resolveTopHomeAdSlot(false, []), {
    type: 'none',
  });

  assert.deepEqual(resolveInFeedAdSlot(true, [sampleLocalAd]), {
    type: 'admob_native',
  });
});

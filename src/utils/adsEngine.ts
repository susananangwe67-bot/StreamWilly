import type { AdConfig, LocalAd } from '../types/streamwilly';

export const DEFAULT_AD_CONFIG: AdConfig = {
  adsEnabled: true,
  bannerUnitId: 'ca-app-pub-3940256099942544/6300978111',
  interstitialUnitId: 'ca-app-pub-3940256099942544/1033173712',
  nativeUnitId: 'ca-app-pub-3940256099942544/2247696110',
};

export const INTERSTITIAL_COOLDOWN_MS = 3 * 60 * 1000; // Max 1 interstitial per 3 minutes

export type InterstitialTrigger = 'home_to_player' | 'after_movie';

export interface InterstitialCheckInput {
  adsEnabled: boolean;
  trigger: InterstitialTrigger;
  moviesWatchedCount: number;
  lastInterstitialAt: number | null;
  now: number;
}

/**
 * Determines whether an AdMob Interstitial Ad should fire:
 * - Respects Admin Ads ON/OFF switch
 * - Enforces max 1 interstitial per 3 minutes
 * - Fires when navigating from Home to Movie Player, or after watching 2 movies
 */
export function shouldShowInterstitial(input: InterstitialCheckInput): boolean {
  if (!input.adsEnabled) {
    return false;
  }

  if (
    input.lastInterstitialAt !== null &&
    input.now - input.lastInterstitialAt < INTERSTITIAL_COOLDOWN_MS
  ) {
    return false;
  }

  if (input.trigger === 'home_to_player') {
    return true;
  }

  if (input.trigger === 'after_movie' && input.moviesWatchedCount >= 2) {
    return true;
  }

  return false;
}

export type TopHomeAdResolution =
  | { type: 'local'; ad: LocalAd }
  | { type: 'admob_native' }
  | { type: 'none' };

/**
 * Resolves the top-of-Home ad slot:
 * - Shows active local business banner if uploaded from Admin Panel
 * - Otherwise falls back to AdMob Native ad (when adsEnabled is true)
 */
export function resolveTopHomeAdSlot(
  adsEnabled: boolean,
  localAds: LocalAd[]
): TopHomeAdResolution {
  const activeTopLocalAd = localAds.find(
    (ad) => ad.active && ad.position === 'top_home'
  );
  if (activeTopLocalAd) {
    return { type: 'local', ad: activeTopLocalAd };
  }
  if (adsEnabled) {
    return { type: 'admob_native' };
  }
  return { type: 'none' };
}

/**
 * Resolves in-feed ad slot between Home rows.
 */
export function resolveInFeedAdSlot(
  adsEnabled: boolean,
  localAds: LocalAd[]
): TopHomeAdResolution {
  const activeFeedLocalAd = localAds.find(
    (ad) => ad.active && ad.position === 'in_feed'
  );
  if (activeFeedLocalAd) {
    return { type: 'local', ad: activeFeedLocalAd };
  }
  if (adsEnabled) {
    return { type: 'admob_native' };
  }
  return { type: 'none' };
}

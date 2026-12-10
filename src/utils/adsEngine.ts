import type { AdConfig, LocalAd } from '../types/streamwilly';

export const DEFAULT_AD_CONFIG: AdConfig = {
  adsEnabled: true,
  bannerUnitId: 'ca-app-pub-3940256099942544/6300978111',
  interstitialUnitId: 'ca-app-pub-3940256099942544/1033173712',
  nativeUnitId: 'ca-app-pub-3940256099942544/2247696110',
};

export const INTERSTITIAL_COOLDOWN_MS = 3 * 60 * 1000;

export const LOCAL_PREROLL_COOLDOWN_MS = 30 * 60 * 1000; // Max 1 Pre-Roll Ad per 30 minutes per user
export const MAX_LOCAL_AD_DURATION_SECONDS = 15;
export const PREROLL_SKIP_LOCK_SECONDS = 10;
export const LOCAL_PREROLL_STORAGE_KEY = 'streamwilly_last_preroll_ad_at_v1';

export type InterstitialTrigger = 'home_to_player' | 'after_movie';

export interface InterstitialCheckInput {
  adsEnabled: boolean;
  trigger: InterstitialTrigger;
  moviesWatchedCount: number;
  lastInterstitialAt: number | null;
  now: number;
}

export function shouldShowInterstitial(_input: InterstitialCheckInput): boolean {
  // AdMob interstitials are disabled; StreamWilly uses local video pre-roll ads only.
  return false;
}

export type TopHomeAdResolution =
  | { type: 'local'; ad: LocalAd }
  | { type: 'admob_native' }
  | { type: 'none' };

export function resolveTopHomeAdSlot(
  _adsEnabled: boolean,
  _localAds: LocalAd[]
): TopHomeAdResolution {
  return { type: 'none' };
}

export function resolveInFeedAdSlot(
  _adsEnabled: boolean,
  _localAds: LocalAd[]
): TopHomeAdResolution {
  return { type: 'none' };
}

export interface LocalAdDurationValidation {
  valid: boolean;
  durationSeconds: number;
  error?: string;
}

/**
 * Validates that an uploaded Local Business Ad video is strictly 15 seconds or less.
 */
export function validateLocalAdDuration(
  rawDurationSeconds: number | null | undefined
): LocalAdDurationValidation {
  if (
    typeof rawDurationSeconds !== 'number' ||
    !Number.isFinite(rawDurationSeconds) ||
    rawDurationSeconds <= 0
  ) {
    return {
      valid: false,
      durationSeconds: 0,
      error: 'Please upload a valid video file (15 sec or less).',
    };
  }

  if (rawDurationSeconds > MAX_LOCAL_AD_DURATION_SECONDS) {
    return {
      valid: false,
      durationSeconds: rawDurationSeconds,
      error: 'Video must be 15 sec or less',
    };
  }

  return {
    valid: true,
    durationSeconds: Math.min(
      MAX_LOCAL_AD_DURATION_SECONDS,
      Math.max(1, Math.ceil(rawDurationSeconds))
    ),
  };
}

export interface PreRollSelectionInput {
  localAds: LocalAd[];
  lastPreRollAdAt: number | null;
  now?: number;
}

/**
 * Picks an eligible active local video ad if:
 * - There is at least one active LocalAd with a valid videoUrl (<= 15s)
 * - At least 30 minutes have elapsed since the user's last Pre-Roll ad
 * Returns null if no video ad exists or cooldown is still active (Movie plays immediately).
 */
export function selectEligiblePreRollAd(
  input: PreRollSelectionInput
): LocalAd | null {
  const now = input.now ?? Date.now();
  if (
    input.lastPreRollAdAt !== null &&
    Number.isFinite(input.lastPreRollAdAt) &&
    input.lastPreRollAdAt > 0 &&
    now - input.lastPreRollAdAt < LOCAL_PREROLL_COOLDOWN_MS
  ) {
    return null;
  }

  const eligible = input.localAds.filter((ad) => {
    if (!ad.active) return false;
    const videoUrl = String(ad.videoUrl || '').trim();
    if (!videoUrl) return false;
    if (
      typeof ad.durationSeconds === 'number' &&
      ad.durationSeconds > MAX_LOCAL_AD_DURATION_SECONDS
    ) {
      return false;
    }
    return true;
  });

  if (eligible.length === 0) {
    return null;
  }

  return eligible[0];
}

export function formatAdCountdown(seconds: number): string {
  const clamped = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export interface PreRollSkipState {
  effectiveDuration: number;
  elapsedSeconds: number;
  remainingSeconds: number;
  formattedCountdown: string;
  canSkip: boolean;
  skipCountdown: number;
  progressPct: number;
}

/**
 * Computes YouTube-style Pre-Roll progress & skip lock state:
 * - Sec 0..10: Skip button disabled with countdown "Skip in 10..." down to 1
 * - >= 10s: Skip button enabled ("Skip Ad >>")
 * - Max duration capped at 15s
 */
export function computePreRollSkipState(
  rawElapsedSeconds: number,
  rawDurationSeconds?: number | null
): PreRollSkipState {
  const effectiveDuration =
    typeof rawDurationSeconds === 'number' &&
    Number.isFinite(rawDurationSeconds) &&
    rawDurationSeconds > 0
      ? Math.min(MAX_LOCAL_AD_DURATION_SECONDS, Math.max(1, Math.ceil(rawDurationSeconds)))
      : MAX_LOCAL_AD_DURATION_SECONDS;

  const elapsedSeconds = Math.max(
    0,
    Math.min(
      effectiveDuration,
      Number.isFinite(rawElapsedSeconds) ? rawElapsedSeconds : 0
    )
  );

  const canSkip = elapsedSeconds >= PREROLL_SKIP_LOCK_SECONDS;
  const skipCountdown = canSkip
    ? 0
    : Math.max(1, Math.ceil(PREROLL_SKIP_LOCK_SECONDS - elapsedSeconds));
  const remainingSeconds = Math.max(0, Math.ceil(effectiveDuration - elapsedSeconds));
  const progressPct = Math.min(
    100,
    Math.max(0, (elapsedSeconds / effectiveDuration) * 100)
  );

  return {
    effectiveDuration,
    elapsedSeconds,
    remainingSeconds,
    formattedCountdown: formatAdCountdown(remainingSeconds),
    canSkip,
    skipCountdown,
    progressPct,
  };
}

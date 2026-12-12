import type { AdConfig, LocalAd } from '../types/streamwilly';

export const DEFAULT_AD_CONFIG: AdConfig = {
  adsEnabled: true,
  bannerUnitId: 'ca-app-pub-3940256099942544/6300978111',
  interstitialUnitId: 'ca-app-pub-3940256099942544/1033173712',
  nativeUnitId: 'ca-app-pub-3940256099942544/2247696110',
};

export const INTERSTITIAL_COOLDOWN_MS = 3 * 60 * 1000;

export const LOCAL_PREROLL_COOLDOWN_MS = 30 * 60 * 1000;
export const PREROLL_HOURLY_COOLDOWN_MS = 60 * 60 * 1000;
export const PREROLL_DAILY_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const MAX_LOCAL_AD_DURATION_SECONDS = 30;
export const PREROLL_SKIP_LOCK_SECONDS = 7;
export const LOCAL_PREROLL_STORAGE_KEY = 'streamwilly_last_preroll_ad_at_v1';
export const LOCAL_PREROLL_ROTATION_KEY = 'streamwilly_preroll_rotation_idx_v1';

export type InterstitialTrigger = 'home_to_player' | 'after_movie';

export interface InterstitialCheckInput {
  adsEnabled: boolean;
  trigger: InterstitialTrigger;
  moviesWatchedCount: number;
  lastInterstitialAt: number | null;
  now: number;
}

export function shouldShowInterstitial(_input: InterstitialCheckInput): boolean {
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
 * Validates that an uploaded Local Business Ad video is strictly 30 seconds or less.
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
      error: 'Please upload a valid video file (30 sec or less).',
    };
  }

  if (rawDurationSeconds > MAX_LOCAL_AD_DURATION_SECONDS) {
    return {
      valid: false,
      durationSeconds: rawDurationSeconds,
      error: 'Video must be 30 sec or less',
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

export function isLocalAdExpired(ad: LocalAd, now = Date.now()): boolean {
  if (ad.endDate) {
    const endTs = Date.parse(ad.endDate);
    if (Number.isFinite(endTs)) {
      const endOfDay = endTs + (ad.endDate.length <= 10 ? 86_400_000 - 1 : 0);
      if (now > endOfDay) return true;
    }
  }
  if (ad.startDate) {
    const startTs = Date.parse(ad.startDate);
    if (Number.isFinite(startTs) && now < startTs) {
      return true;
    }
  }
  if (typeof ad.durationDays === 'number' && ad.durationDays > 0 && ad.createdAt) {
    const createdTs = Date.parse(ad.createdAt);
    if (Number.isFinite(createdTs)) {
      const expiresAt = createdTs + ad.durationDays * 86_400_000;
      if (now > expiresAt) return true;
    }
  }
  return false;
}

export function buildAdClickHref(ad: LocalAd): string {
  const phoneDigits = String(ad.businessPhone || ad.linkUrl || '').replace(/[^\d+]/g, '');
  if (ad.linkType === 'whatsapp' && phoneDigits) {
    const cleanNum = phoneDigits.replace(/^\+/, '');
    const text = encodeURIComponent(`Hello ${ad.businessName}, I saw your ad on StreamWilly`);
    return `https://wa.me/${cleanNum}?text=${text}`;
  }
  if (ad.linkType === 'phone' && phoneDigits) {
    return `tel:${phoneDigits}`;
  }
  const url = String(ad.linkUrl || '').trim();
  if (!url) return '#';
  return /^https?:\/\/|^tel:/i.test(url) ? url : `https://${url}`;
}

export interface PreRollSelectionInput {
  localAds: LocalAd[];
  lastPreRollAdAt: number | null;
  movieId?: string;
  rotationIndex?: number;
  now?: number;
}

/**
 * Picks an eligible active local Pre-Roll ad (video OR poster):
 * - Active, not expired, preRollEnabled !== false, movieScope !== 'off'
 * - Position is 'preroll' or 'both'
 * - If movieScope === 'selected', matches movieId
 * - Respects frequency cooldown ('every' | 'hourly' | 'daily')
 * - Rotates cleanly if multiple ads are active
 */
export function selectEligiblePreRollAd(
  input: PreRollSelectionInput
): LocalAd | null {
  const now = input.now ?? Date.now();

  const eligible = input.localAds.filter((ad) => {
    if (!ad.active) return false;
    if (ad.preRollEnabled === false) return false;
    if (ad.movieScope === 'off') return false;
    if (isLocalAdExpired(ad, now)) return false;

    const pos = ad.position || 'preroll';
    if (pos !== 'preroll' && pos !== 'both') return false;

    const hasMedia =
      Boolean(String(ad.videoUrl || '').trim()) ||
      Boolean(String(ad.imageUrl || '').trim());
    if (!hasMedia) return false;

    if (
      typeof ad.durationSeconds === 'number' &&
      ad.durationSeconds > MAX_LOCAL_AD_DURATION_SECONDS
    ) {
      return false;
    }

    if (ad.movieScope === 'selected' && input.movieId) {
      const selected = ad.selectedMovieIds || [];
      if (!selected.includes(input.movieId)) return false;
    }

    const freq = ad.frequency || 'every';
    if (
      input.lastPreRollAdAt !== null &&
      Number.isFinite(input.lastPreRollAdAt) &&
      input.lastPreRollAdAt > 0
    ) {
      const elapsed = now - input.lastPreRollAdAt;
      if (freq === 'hourly' && elapsed < PREROLL_HOURLY_COOLDOWN_MS) return false;
      if (freq === 'daily' && elapsed < PREROLL_DAILY_COOLDOWN_MS) return false;
    }

    return true;
  });

  if (eligible.length === 0) {
    return null;
  }

  const idx = Math.abs(Math.floor(input.rotationIndex || 0)) % eligible.length;
  return eligible[idx];
}

export function selectFeedAds(
  localAds: LocalAd[],
  now = Date.now()
): LocalAd[] {
  return localAds.filter((ad) => {
    if (!ad.active) return false;
    if (ad.showOnFrontPage === false) return false;
    if (isLocalAdExpired(ad, now)) return false;
    const pos = ad.position;
    if (pos !== 'feed' && pos !== 'both' && pos !== 'in_feed' && pos !== 'top_home') {
      return false;
    }
    return Boolean(
      String(ad.videoUrl || '').trim() || String(ad.imageUrl || '').trim()
    );
  });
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
 * Computes Pre-Roll progress & skip lock state:
 * - Sec 0..7: Skip button disabled with countdown "Skip Ad in 7..." down to 1
 * - >= 7s: Big Skip button enabled ("Skip Ad >>") + Close button
 * - Max duration capped at 30s
 */
export function computePreRollSkipState(
  rawElapsedSeconds: number,
  rawDurationSeconds?: number | null
): PreRollSkipState {
  const effectiveDuration =
    typeof rawDurationSeconds === 'number' &&
    Number.isFinite(rawDurationSeconds) &&
    rawDurationSeconds > 0
      ? Math.min(MAX_LOCAL_AD_DURATION_SECONDS, Math.max(7, Math.ceil(rawDurationSeconds)))
      : 15;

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

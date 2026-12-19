import type {
  LiveGiftKey,
  LiveGiftMeta,
  LiveGuestSlot,
} from '../types/streamwilly';

export const MIN_GO_LIVE_FOLLOWERS = 20;
export const MIN_GO_LIVE_LEVEL = 2;
export const MAX_LIVE_GUESTS = 8;

export const LIVE_GIFT_CATALOG: readonly LiveGiftMeta[] = [
  { key: 'rose', label: 'Rose', emoji: '🌹', coins: 1 },
  { key: 'lion', label: 'Lion', emoji: '🦁', coins: 50 },
  { key: 'crown', label: 'Crown', emoji: '👑', coins: 100 },
] as const;

export function getLiveGiftMeta(key: LiveGiftKey): LiveGiftMeta {
  return (
    LIVE_GIFT_CATALOG.find((g) => g.key === key) || LIVE_GIFT_CATALOG[0]
  );
}

export interface GoLiveEligibilityResult {
  eligible: boolean;
  followersCount: number;
  level: number;
  missingFollowers: number;
  missingLevel: number;
  lockedMessage: string;
}

export function canUserGoLive(params: {
  followersCount: number;
  level: number;
}): GoLiveEligibilityResult {
  const followersCount = Math.max(0, Math.floor(Number(params.followersCount) || 0));
  const level = Math.max(1, Math.floor(Number(params.level) || 1));
  // TODO: Rudisha limit ya 20 Followers na Level 2 baadae
  // const missingFollowers = Math.max(0, MIN_GO_LIVE_FOLLOWERS - followersCount);
  // const missingLevel = Math.max(0, MIN_GO_LIVE_LEVEL - level);
  // const eligible =
  //   followersCount >= MIN_GO_LIVE_FOLLOWERS && level >= MIN_GO_LIVE_LEVEL;
  const missingFollowers = 0;
  const missingLevel = 0;
  const eligible = true;

  return {
    eligible,
    followersCount,
    level,
    missingFollowers,
    missingLevel,
    // TODO: Rudisha limit ya 20 Followers na Level 2 baadae
    lockedMessage: `Unahitaji Followers ${MIN_GO_LIVE_FOLLOWERS} na Level ${MIN_GO_LIVE_LEVEL} kwenda Live. Una Followers ${followersCount} sasa.`,
  };
}

export function sanitizeLiveUsername(raw: string): string {
  const clean = String(raw || '')
    .trim()
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '')
    .slice(0, 24);
  return clean || 'creator';
}

export function createJitsiRoomName(
  username: string,
  fourDigitOverride?: number
): string {
  const cleanUser = sanitizeLiveUsername(username);
  const code =
    typeof fourDigitOverride === 'number' &&
    Number.isInteger(fourDigitOverride) &&
    fourDigitOverride >= 1000 &&
    fourDigitOverride <= 9999
      ? fourDigitOverride
      : Math.floor(1000 + Math.random() * 9000);
  return `StreamWilly-${cleanUser}-${code}`;
}

export const JITSI_FALLBACK_DOMAINS = [
  'meet.jit.si',
  '8x8.vc',
  'jitsi.riot.im',
] as const;

export type JitsiDomain = (typeof JITSI_FALLBACK_DOMAINS)[number];

export function resolveJitsiDomain(domain?: string): string {
  const normalized = String(domain || '').trim().toLowerCase();
  if ((JITSI_FALLBACK_DOMAINS as readonly string[]).includes(normalized)) {
    return normalized;
  }
  return JITSI_FALLBACK_DOMAINS[0];
}

export function getNextJitsiDomain(currentDomain: string): string | null {
  const idx = (JITSI_FALLBACK_DOMAINS as readonly string[]).indexOf(
    resolveJitsiDomain(currentDomain)
  );
  if (idx < 0 || idx + 1 >= JITSI_FALLBACK_DOMAINS.length) {
    return null;
  }
  return JITSI_FALLBACK_DOMAINS[idx + 1];
}

export function isAllowedJitsiOrigin(origin: string): boolean {
  const value = String(origin || '').trim().toLowerCase();
  if (!value) return false;
  return JITSI_FALLBACK_DOMAINS.some((domain) => value.includes(domain));
}

export function buildJitsiEmbedUrl(params: {
  roomName: string;
  displayName?: string;
  startWithAudioMuted: boolean;
  startWithVideoMuted: boolean;
  domain?: string;
  resolution?: 480 | 720;
  lowBandwidth?: boolean;
}): string {
  const safeDomain = resolveJitsiDomain(params.domain);
  const targetRes: 480 | 720 = params.resolution === 720 ? 720 : 480;
  const lowBw = params.lowBandwidth !== false;
  const safeRoom = encodeURIComponent(
    String(params.roomName || '').trim() || 'StreamWilly-live-1000'
  );
  const safeName = encodeURIComponent(
    String(params.displayName || 'StreamWilly').trim().slice(0, 40)
  );

  // Hash configuration hides Jitsi branding, prejoin, toolbars, and Jitsi chat
  // and tunes quality to 480p low-bandwidth mode for fast mobile streaming.
  const hashParams = [
    'config.prejoinConfig.enabled=false',
    'config.prejoinPageEnabled=false',
    `config.startWithAudioMuted=${params.startWithAudioMuted ? 'true' : 'false'}`,
    `config.startWithVideoMuted=${params.startWithVideoMuted ? 'true' : 'false'}`,
    `config.resolution=${targetRes}`,
    `config.constraints.video.height.ideal=${targetRes}`,
    `config.constraints.video.height.max=${targetRes}`,
    `config.disableSimulcast=false`,
    `config.enableLayerSuspension=${lowBw ? 'true' : 'false'}`,
    `config.p2p.enabled=true`,
    'config.disableDeepLinking=true',
    'config.hideConferenceSubject=true',
    'config.hideConferenceTimer=true',
    'config.disableInviteFunctions=true',
    'config.disableProfile=true',
    'config.enableWelcomePage=false',
    'config.enableLobbyChat=false',
    'config.hideLobbyButton=true',
    'config.requireDisplayName=false',
    'config.toolbarButtons=[]',
    'config.notifications=[]',
    'interfaceConfig.SHOW_JITSI_WATERMARK=false',
    'interfaceConfig.SHOW_WATERMARK_FOR_GUESTS=false',
    'interfaceConfig.SHOW_BRAND_WATERMARK=false',
    'interfaceConfig.SHOW_POWERED_BY=false',
    'interfaceConfig.SHOW_CHROME_EXTENSION_BANNER=false',
    'interfaceConfig.MOBILE_APP_PROMO=false',
    'interfaceConfig.TOOLBAR_BUTTONS=[]',
    'interfaceConfig.SETTINGS_SECTIONS=[]',
    'interfaceConfig.HIDE_INVITE_MORE_HEADER=true',
    'interfaceConfig.DISABLE_JOIN_LEAVE_NOTIFICATIONS=true',
    `userInfo.displayName="${safeName}"`,
  ];

  return `https://${safeDomain}/${safeRoom}#${hashParams.join('&')}`;
}

export function formatViewerCount(count: number): string {
  const safe = Math.max(0, Math.floor(Number(count) || 0));
  if (safe >= 1_000_000) {
    const val = (safe / 1_000_000).toFixed(1);
    return `${val.endsWith('.0') ? val.slice(0, -2) : val}M`;
  }
  if (safe >= 1_000) {
    const val = (safe / 1_000).toFixed(1);
    return `${val.endsWith('.0') ? val.slice(0, -2) : val}K`;
  }
  return String(safe);
}

export function clampLiveGuests(guests: LiveGuestSlot[]): LiveGuestSlot[] {
  return guests.slice(0, MAX_LIVE_GUESTS);
}

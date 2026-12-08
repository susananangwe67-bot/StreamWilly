import type {
  DownloadMethodMode,
  DownloadQualityMode,
  DownloadSpeedMode,
  PlaybackSpeedRate,
  SkipJumpSeconds,
  StreamWillySettings,
} from '../types/streamwilly';

export const SETTINGS_STORAGE_KEY = 'streamwilly_settings';
export const WELCOME_STORAGE_KEY = 'streamwilly_has_seen_welcome';
export const APP_VERSION = '1.0.0';

export const DEFAULT_STREAMWILLY_SETTINGS: StreamWillySettings = {
  wifiOnly: false,
  downloadsAtOnce: 2,
  deleteAfterWatching: false,
  downloadSpeed: 'fast',
  tellMeWhenFinishes: true,
  automaticDownloadPages: true,
  downloadMethod: 'standard',
  bestQuality: '720p',
  offerCopiedYouTubeLinks: true,
  saveToDeviceFiles: false,
  playNextEpisodeAuto: true,
  subtitlesOnAuto: true,
  skipJumpsSeconds: 10,
  startingSpeed: 1,
  blockAds: false,
};

const VALID_CONCURRENCY = new Set([1, 2, 3, 4]);
const VALID_SPEEDS = new Set<DownloadSpeedMode>(['normal', 'fast', 'max']);
const VALID_METHODS = new Set<DownloadMethodMode>(['standard', 'keep_searching']);
const VALID_QUALITIES = new Set<DownloadQualityMode>(['360p', '480p', '720p', '1080p']);
const VALID_SKIPS = new Set<SkipJumpSeconds>([5, 10, 15, 30]);
const VALID_RATES = new Set<PlaybackSpeedRate>([0.5, 0.75, 1, 1.25, 1.5, 2]);

export function sanitizeStreamWillySettings(raw: unknown): StreamWillySettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_STREAMWILLY_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  const downloadsAtOnce = VALID_CONCURRENCY.has(Number(obj.downloadsAtOnce))
    ? (Number(obj.downloadsAtOnce) as 1 | 2 | 3 | 4)
    : DEFAULT_STREAMWILLY_SETTINGS.downloadsAtOnce;

  const downloadSpeed = VALID_SPEEDS.has(obj.downloadSpeed as DownloadSpeedMode)
    ? (obj.downloadSpeed as DownloadSpeedMode)
    : DEFAULT_STREAMWILLY_SETTINGS.downloadSpeed;

  const downloadMethod = VALID_METHODS.has(obj.downloadMethod as DownloadMethodMode)
    ? (obj.downloadMethod as DownloadMethodMode)
    : DEFAULT_STREAMWILLY_SETTINGS.downloadMethod;

  const bestQuality = VALID_QUALITIES.has(obj.bestQuality as DownloadQualityMode)
    ? (obj.bestQuality as DownloadQualityMode)
    : DEFAULT_STREAMWILLY_SETTINGS.bestQuality;

  const skipJumpsSeconds = VALID_SKIPS.has(Number(obj.skipJumpsSeconds) as SkipJumpSeconds)
    ? (Number(obj.skipJumpsSeconds) as SkipJumpSeconds)
    : DEFAULT_STREAMWILLY_SETTINGS.skipJumpsSeconds;

  const startingSpeed = VALID_RATES.has(Number(obj.startingSpeed) as PlaybackSpeedRate)
    ? (Number(obj.startingSpeed) as PlaybackSpeedRate)
    : DEFAULT_STREAMWILLY_SETTINGS.startingSpeed;

  return {
    wifiOnly:
      typeof obj.wifiOnly === 'boolean'
        ? obj.wifiOnly
        : DEFAULT_STREAMWILLY_SETTINGS.wifiOnly,
    downloadsAtOnce,
    deleteAfterWatching:
      typeof obj.deleteAfterWatching === 'boolean'
        ? obj.deleteAfterWatching
        : DEFAULT_STREAMWILLY_SETTINGS.deleteAfterWatching,
    downloadSpeed,
    tellMeWhenFinishes:
      typeof obj.tellMeWhenFinishes === 'boolean'
        ? obj.tellMeWhenFinishes
        : DEFAULT_STREAMWILLY_SETTINGS.tellMeWhenFinishes,
    automaticDownloadPages:
      typeof obj.automaticDownloadPages === 'boolean'
        ? obj.automaticDownloadPages
        : DEFAULT_STREAMWILLY_SETTINGS.automaticDownloadPages,
    downloadMethod,
    bestQuality,
    offerCopiedYouTubeLinks:
      typeof obj.offerCopiedYouTubeLinks === 'boolean'
        ? obj.offerCopiedYouTubeLinks
        : DEFAULT_STREAMWILLY_SETTINGS.offerCopiedYouTubeLinks,
    saveToDeviceFiles:
      typeof obj.saveToDeviceFiles === 'boolean'
        ? obj.saveToDeviceFiles
        : DEFAULT_STREAMWILLY_SETTINGS.saveToDeviceFiles,
    playNextEpisodeAuto:
      typeof obj.playNextEpisodeAuto === 'boolean'
        ? obj.playNextEpisodeAuto
        : DEFAULT_STREAMWILLY_SETTINGS.playNextEpisodeAuto,
    subtitlesOnAuto:
      typeof obj.subtitlesOnAuto === 'boolean'
        ? obj.subtitlesOnAuto
        : DEFAULT_STREAMWILLY_SETTINGS.subtitlesOnAuto,
    skipJumpsSeconds,
    startingSpeed,
    blockAds:
      typeof obj.blockAds === 'boolean'
        ? obj.blockAds
        : DEFAULT_STREAMWILLY_SETTINGS.blockAds,
  };
}

export function loadLocalSettings(): StreamWillySettings {
  try {
    if (typeof localStorage === 'undefined') {
      return { ...DEFAULT_STREAMWILLY_SETTINGS };
    }
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STREAMWILLY_SETTINGS };
    return sanitizeStreamWillySettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_STREAMWILLY_SETTINGS };
  }
}

export function saveLocalSettings(settings: StreamWillySettings): StreamWillySettings {
  const clean = sanitizeStreamWillySettings(settings);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(clean));
    }
  } catch {
    // ignore storage failures
  }
  return clean;
}

export function resetLocalSettings(): StreamWillySettings {
  return saveLocalSettings({ ...DEFAULT_STREAMWILLY_SETTINGS });
}

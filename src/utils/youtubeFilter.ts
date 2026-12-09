export interface RawYouTubeCandidate {
  title: string;
  description?: string;
  durationSeconds: number;
}

export interface FilterResult {
  valid: boolean;
  kind?: 'movie' | 'episode';
  reason?: string;
}

const EXCLUDED_KEYWORDS = [
  'trailer',
  'teaser',
  'clip',
  'shorts',
  '#shorts',
];

const REQUIRED_MOVIE_MARKER = /\bfull\s+movie\b/i;
const REQUIRED_SERIES_MARKER = /\bfull\s+(episode|series)\b/i;

export const MIN_MOVIE_DURATION_SECONDS = 40 * 60; // > 40 minutes
export const MIN_EPISODE_DURATION_SECONDS = 20 * 60; // > 20 minutes

/**
 * Parses an ISO 8601 duration string returned by YouTube Data API v3 (e.g. PT1H45M12S)
 * into total seconds.
 */
export function parseIso8601Duration(iso: string): number {
  if (!iso || typeof iso !== 'string') return 0;
  const match = iso.trim().match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!match) return 0;
  const hours = Number(match[1] || 0);
  const minutes = Number(match[2] || 0);
  const seconds = Number(match[3] || 0);
  return hours * 3600 + minutes * 60 + seconds;
}

/**
 * Formats seconds into compact display duration like "1h 45m" or "48m".
 */
export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  if (hrs > 0) {
    return `${hrs}h ${mins}m`;
  }
  return `${Math.max(1, mins)}m`;
}

/**
 * Formats seconds into playback timecode like "00:42" or "1:45:00".
 */
export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

/**
 * Extracts a YouTube 11-character video ID from standard watch, share, embed, or raw ID strings.
 */
export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;

  const candidateUrl = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : trimmed.includes('youtu')
      ? `https://${trimmed}`
      : '';
  if (!candidateUrl) return null;

  try {
    const parsed = new URL(candidateUrl);
    const host = parsed.hostname.replace(/^(?:www\.|m\.)/, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1).split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      const vParam = parsed.searchParams.get('v');
      if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) return vParam;
      const segments = parsed.pathname.split('/').filter(Boolean);
      if (
        (segments[0] === 'embed' ||
          segments[0] === 'live' ||
          segments[0] === 'shorts' ||
          segments[0] === 'v') &&
        segments[1]
      ) {
        return /^[a-zA-Z0-9_-]{11}$/.test(segments[1]) ? segments[1] : null;
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function buildYouTubeWatchUrl(input: string): string {
  const trimmed = (input || '').trim();
  if (!trimmed) return '';
  const id = extractYouTubeVideoId(trimmed);
  if (id) return `https://www.youtube.com/watch?v=${id}`;
  return trimmed;
}

/**
 * Extracts a YouTube channel ID (UC...) or @handle from user input.
 */
export function extractYouTubeChannelIdentifier(input: string): { type: 'id' | 'handle'; value: string } | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;

  if (/^UC[a-zA-Z0-9_-]{10,}$/.test(trimmed)) {
    return { type: 'id', value: trimmed };
  }
  if (/^@[a-zA-Z0-9_.-]{2,}$/.test(trimmed)) {
    return { type: 'handle', value: trimmed };
  }

  try {
    const url = new URL(trimmed);
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts[0] === 'channel' && parts[1] && /^UC[a-zA-Z0-9_-]{10,}$/.test(parts[1])) {
      return { type: 'id', value: parts[1] };
    }
    if (parts[0] && parts[0].startsWith('@')) {
      return { type: 'handle', value: parts[0] };
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Enforces StreamWilly content rules:
 * - Exclude Trailer, Teaser, Clip, Shorts
 * - Title must contain "Full Movie", "Full Episode", or "Full Series"
 * - Movies must be > 40 minutes (> 2400s)
 * - Series episodes must be > 20 minutes (> 1200s)
 */
export function classifyAndFilterYouTubeVideo(candidate: RawYouTubeCandidate): FilterResult {
  const title = (candidate.title || '').trim();
  const description = (candidate.description || '').trim();

  if (!title) {
    return { valid: false, reason: 'Missing video title' };
  }

  const combinedText = `${title} ${description}`;
  for (const term of EXCLUDED_KEYWORDS) {
    const pattern = term.startsWith('#')
      ? new RegExp(term.replace('#', '#'), 'i')
      : new RegExp(`\\b${term}\\b`, 'i');
    if (pattern.test(combinedText)) {
      return { valid: false, reason: `Excluded keyword detected: ${term}` };
    }
  }

  const isSeriesMarker = REQUIRED_SERIES_MARKER.test(title);
  const isMovieMarker = REQUIRED_MOVIE_MARKER.test(title);

  if (!isSeriesMarker && !isMovieMarker) {
    return {
      valid: false,
      reason: 'Title must contain "Full Movie", "Full Episode", or "Full Series"',
    };
  }

  if (isSeriesMarker) {
    if (candidate.durationSeconds <= MIN_EPISODE_DURATION_SECONDS) {
      return {
        valid: false,
        reason: 'Series episode duration must exceed 20 minutes',
      };
    }
    return { valid: true, kind: 'episode' };
  }

  if (candidate.durationSeconds <= MIN_MOVIE_DURATION_SECONDS) {
    return {
      valid: false,
      reason: 'Movie duration must exceed 40 minutes',
    };
  }

  return { valid: true, kind: 'movie' };
}

import type { CategoryKey } from '../types/streamwilly';

export const CURATED_TMDB_MOVIE_IDS = {
  journeyToCenter: 10994,
  tearsOfSteel: 141991,
  highSpeedHeist: 104059,
  dutchKills: 341089,
  theShooter: 1082,
  stoneOfDestiny: 12097,
  loveOnTheSide: 42527,
} as const;

export const TMDB_MISSING_KEY_MESSAGE =
  'Add TMDB API Key First - Get Free at themoviedb.org/settings/api';
export const TMDB_INVALID_KEY_MESSAGE =
  'Invalid API Key - Check Key and Save Again';

/**
 * Extracts a clean 11-character YouTube video ID and returns a stripped clean URL
 * (removing ?si=... and all tracking parameters).
 */
export function stripYouTubeTrackingParams(input: string): {
  videoId: string;
  cleanUrl: string;
} {
  const trimmed = String(input || '').trim();
  if (!trimmed) return { videoId: '', cleanUrl: '' };

  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return {
      videoId: trimmed,
      cleanUrl: `https://youtu.be/${trimmed}`,
    };
  }

  let videoId = '';
  try {
    const withProto = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const parsed = new URL(withProto);
    const host = parsed.hostname.toLowerCase();

    if (host === 'youtu.be' || host.endsWith('.youtu.be')) {
      const seg = parsed.pathname.split('/').filter(Boolean)[0] || '';
      if (/^[a-zA-Z0-9_-]{11}$/.test(seg)) videoId = seg;
    } else if (host.includes('youtube.com') || host.includes('youtube-nocookie.com')) {
      const vParam = parsed.searchParams.get('v') || '';
      if (/^[a-zA-Z0-9_-]{11}$/.test(vParam)) {
        videoId = vParam;
      } else {
        const parts = parsed.pathname.split('/').filter(Boolean);
        const markerIdx = parts.findIndex((p) =>
          ['embed', 'shorts', 'live', 'v'].includes(p.toLowerCase())
        );
        const candidate = markerIdx >= 0 ? parts[markerIdx + 1] || '' : '';
        if (/^[a-zA-Z0-9_-]{11}$/.test(candidate)) {
          videoId = candidate;
        }
      }
    }
  } catch {
    // fallback regex extraction
  }

  if (!videoId) {
    const match = trimmed.match(/(?:v=|\/embed\/|youtu\.be\/|\/shorts\/)([a-zA-Z0-9_-]{11})/);
    if (match?.[1]) videoId = match[1];
  }

  if (!videoId) return { videoId: '', cleanUrl: trimmed };
  return {
    videoId,
    cleanUrl: `https://youtu.be/${videoId}`,
  };
}

/**
 * Automatically maps TMDB genre/origin metadata to a StreamWilly category.
 * Never forces 'Kenyan Movies' unless explicitly matching Kenyan origin.
 */
export function mapTmdbGenresToCategory(
  genres: Array<{ id?: number; name?: string } | string>,
  originCountries: string[] = []
): Exclude<CategoryKey, 'All'> {
  const countries = originCountries.map((c) => c.trim().toUpperCase());
  if (countries.includes('KE')) return 'Kenyan Movies';
  if (countries.includes('NG')) return 'Nollywood';
  if (countries.includes('IN')) return 'Bollywood';

  const names = genres.map((g) =>
    (typeof g === 'string' ? g : String(g?.name || '')).toLowerCase()
  );
  if (names.some((n) => n.includes('nollywood'))) return 'Nollywood';
  if (names.some((n) => n.includes('bollywood'))) return 'Bollywood';
  return 'Hollywood Action';
}

export function buildTmdbPosterUrl(
  posterPath?: string | null,
  size: 'w500' | 'w780' | 'original' = 'w500'
): string {
  const clean = String(posterPath || '').trim();
  if (!clean) return '';
  if (/^https?:\/\//i.test(clean)) return clean;
  return `https://image.tmdb.org/t/p/${size}${clean.startsWith('/') ? clean : `/${clean}`}`;
}

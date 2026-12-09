import type { CategoryKey } from '../types/streamwilly';

const POSTER_FALLBACK_MAP: Record<Exclude<CategoryKey, 'All'>, string> = {
  'Hollywood Action': '/posters/hollywood-action.jpg',
  Nollywood: '/posters/nollywood.jpg',
  Bollywood: '/posters/bollywood.jpg',
  'Kenyan Movies': '/posters/kenyan-movies.jpg',
};

const LEGACY_POSTER_PATH_MAP: Record<string, string> = {
  '/src/assets/images/poster_hollywood_action_1796499196891.jpg':
    '/posters/hollywood-action.jpg',
  '/src/assets/images/poster_nollywood_drama_1796499197675.jpg':
    '/posters/nollywood.jpg',
  '/src/assets/images/poster_bollywood_action_1796499197998.jpg':
    '/posters/bollywood.jpg',
  '/src/assets/images/poster_kenyan_thriller_1796499198424.jpg':
    '/posters/kenyan-movies.jpg',
};

export function getFallbackPosterForCategory(
  category?: CategoryKey | string
): string {
  if (category && category in POSTER_FALLBACK_MAP) {
    return POSTER_FALLBACK_MAP[category as Exclude<CategoryKey, 'All'>];
  }
  return '/posters/hollywood-action.jpg';
}

export function resolvePosterUrl(
  rawPosterUrl: string | null | undefined,
  category?: CategoryKey | string
): string {
  const trimmed = String(rawPosterUrl || '').trim();
  if (!trimmed) {
    return getFallbackPosterForCategory(category);
  }
  if (trimmed in LEGACY_POSTER_PATH_MAP) {
    return LEGACY_POSTER_PATH_MAP[trimmed];
  }
  return trimmed;
}

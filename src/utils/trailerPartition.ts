import type { AdminTrailer } from '../types/streamwilly';

export interface CatalogTitleCandidate {
  id?: string;
  tmdbId?: number;
  title: string;
}

const DEFAULT_SEED_TRAILER_IDS = new Set([
  'trl-dune-two',
  'trl-nairobi-dawn',
  'trl-lagos-syndicate',
]);

/**
 * Normalizes movie/series/trailer titles for overlap checks:
 * strips trailing "Official Trailer", "Teaser", "Full Movie", release years, and punctuation.
 */
export function normalizeCatalogTitle(rawTitle: string): string {
  return String(rawTitle || '')
    .toLowerCase()
    .replace(/\s*[—–\-|:]+\s*(official\s+)?(teaser\s+)?trailer.*$/i, '')
    .replace(/\s*\b(official\s+trailer|full\s+movie|full\s+episode)\b.*$/i, '')
    .replace(/\(\s*(19|20)\d{2}\s*\)/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Returns true if the given title or TMDB ID already exists inside the app's
 * Movies or Series catalog (either admin-added or in-app trending catalog).
 */
export function isTitleInAppCatalog(
  candidate: CatalogTitleCandidate,
  inAppMovies: CatalogTitleCandidate[],
  inAppSeries: CatalogTitleCandidate[]
): boolean {
  const combined = [...inAppMovies, ...inAppSeries];
  const candidateTmdbId =
    typeof candidate.tmdbId === 'number' && candidate.tmdbId > 0
      ? candidate.tmdbId
      : null;

  if (candidateTmdbId) {
    if (combined.some((item) => item.tmdbId === candidateTmdbId)) {
      return true;
    }
  }

  const normalizedCandidate = normalizeCatalogTitle(candidate.title);
  if (!normalizedCandidate) return false;

  return combined.some((item) => {
    const normalizedItem = normalizeCatalogTitle(item.title);
    return Boolean(normalizedItem) && normalizedItem === normalizedCandidate;
  });
}

export interface PartitionFunZoneParams {
  tmdbFunZoneTrailers: AdminTrailer[];
  adminTrailers: AdminTrailer[];
  inAppMovies: CatalogTitleCandidate[];
  inAppSeries: CatalogTitleCandidate[];
}

/**
 * Enforces the exclusive split rule:
 * - If a Movie/Series is inside the app, its trailer ONLY appears on its Movie/Series page (NEVER in FunZone).
 * - FunZone ONLY receives trailers for titles NOT present in the app catalog, ordered with
 *   custom admin uploads first, followed by live TMDB Upcoming/Popular unreleased trailers, then remaining non-overlapping fallbacks.
 */
export function partitionFunZoneTrailers({
  tmdbFunZoneTrailers,
  adminTrailers,
  inAppMovies,
  inAppSeries,
}: PartitionFunZoneParams): AdminTrailer[] {
  const customAdminTrailers = adminTrailers.filter(
    (t) => !DEFAULT_SEED_TRAILER_IDS.has(t.id)
  );
  const seedAdminTrailers = adminTrailers.filter((t) =>
    DEFAULT_SEED_TRAILER_IDS.has(t.id)
  );

  const orderedPool = [
    ...customAdminTrailers,
    ...tmdbFunZoneTrailers,
    ...seedAdminTrailers,
  ];

  const seenTmdbIds = new Set<number>();
  const seenYoutubeIds = new Set<string>();
  const seenTitles = new Set<string>();
  const result: AdminTrailer[] = [];

  for (const trailer of orderedPool) {
    if (!trailer.youtubeId && !trailer.videoUrl) continue;

    if (isTitleInAppCatalog(trailer, inAppMovies, inAppSeries)) {
      continue;
    }

    if (typeof trailer.tmdbId === 'number' && trailer.tmdbId > 0) {
      if (seenTmdbIds.has(trailer.tmdbId)) continue;
      seenTmdbIds.add(trailer.tmdbId);
    }

    const ytKey = trailer.youtubeId?.trim();
    if (ytKey) {
      if (seenYoutubeIds.has(ytKey)) continue;
      seenYoutubeIds.add(ytKey);
    }

    const normTitle = normalizeCatalogTitle(trailer.title);
    if (normTitle) {
      if (seenTitles.has(normTitle)) continue;
      seenTitles.add(normTitle);
    }

    result.push({
      ...trailer,
      isUpcoming: trailer.isUpcoming ?? true,
    });
  }

  return result;
}

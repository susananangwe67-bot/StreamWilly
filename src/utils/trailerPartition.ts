import type { AdminTrailer } from '../types/streamwilly';
import {
  inferLegalSourceFromMetadata,
  isLegalFunZoneCandidate,
  normalizeLegalMatchTitle,
} from './legalFunZone';

export interface CatalogTitleCandidate {
  id?: string;
  tmdbId?: number;
  title: string;
}

const DEFAULT_SEED_TRAILER_IDS = new Set([
  'trl-nairobi-dawn',
  'trl-lagos-syndicate',
  'trl-mumbai-express-official',
  'trl-dragon-jade-youku',
  'trl-his-girl-friday-pd',
  'trl-big-buck-bunny-pd',
]);

/**
 * Normalizes movie/series/trailer titles for overlap checks:
 * strips trailing "Official Trailer", "Teaser", "Full Movie", release years, and punctuation.
 */
export function normalizeCatalogTitle(rawTitle: string): string {
  return normalizeLegalMatchTitle(rawTitle);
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
 * Enforces the Legal-Only FunZone feed rule:
 * - ONLY trailers from legal categories (Archive.org / Public Domain, Nollywood Official,
 *   Bollywood Official, China Official / Youku / Tencent, Kenya / Indie, Cartoons Public Domain)
 *   are allowed. Hollywood / pirated titles (e.g. Dune, Avengers, etc.) are strictly excluded.
 * - Admin legal trailers (including trailers auto-created when Admin uploads a legal full movie)
 *   are preserved in FunZone so users can tap "Request" -> "Watch Full Movie Now".
 * - External TMDB discovery trailers are included only if legal AND not already in the app catalog.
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
  const filteredTmdbPool = tmdbFunZoneTrailers.filter(
    (t) => !isTitleInAppCatalog(t, inAppMovies, inAppSeries)
  );

  const orderedPool = [
    ...customAdminTrailers,
    ...filteredTmdbPool,
    ...seedAdminTrailers,
  ];

  const seenTmdbIds = new Set<number>();
  const seenYoutubeIds = new Set<string>();
  const seenTitles = new Set<string>();
  const result: AdminTrailer[] = [];

  for (const trailer of orderedPool) {
    if (!trailer.youtubeId && !trailer.videoUrl) continue;

    if (
      !isLegalFunZoneCandidate({
        id: trailer.id,
        title: trailer.title,
        description: trailer.description,
        category: trailer.category,
        legalSource: trailer.legalSource,
        year: trailer.year,
      })
    ) {
      continue;
    }

    const resolvedLegalSource =
      inferLegalSourceFromMetadata({
        id: trailer.id,
        title: trailer.title,
        description: trailer.description,
        category: trailer.category,
        legalSource: trailer.legalSource,
        year: trailer.year,
      }) || trailer.legalSource;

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
      legalSource: resolvedLegalSource || undefined,
      isUpcoming:
        trailer.linkedMovieId || trailer.linkedSeriesId
          ? false
          : trailer.isUpcoming ?? true,
    });
  }

  return result;
}

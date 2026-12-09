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
  curatedFunZoneTrailers?: AdminTrailer[];
  adminTrailers: AdminTrailer[];
  inAppMovies: CatalogTitleCandidate[];
  inAppSeries: CatalogTitleCandidate[];
}

/**
 * Builds the FunZone vertical trailer feed:
 * - Preserves custom admin trailers & existing discovery trailers (e.g. Ramayana, Jagun Jagun 2).
 * - Merges all 100 curated FunZone trailers (Bollywood, Chinese, K-Drama, Cartoons, Hollywood,
 *   Nollywood, Japanese, Series) without deleting existing posts.
 * - Deduplicates by (mediaType + tmdbId) and normalized title while keeping curated items intact.
 */
export function partitionFunZoneTrailers({
  tmdbFunZoneTrailers,
  curatedFunZoneTrailers = [],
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
    ...curatedFunZoneTrailers,
    ...seedAdminTrailers,
  ];

  const seenMediaTmdbIds = new Set<string>();
  const seenYoutubeIds = new Set<string>();
  const seenTitles = new Set<string>();
  const result: AdminTrailer[] = [];

  for (const trailer of orderedPool) {
    const isCurated = Boolean(
      trailer.isCuratedFunZone || trailer.id.startsWith('fz-curated-')
    );

    if (!isCurated && !trailer.youtubeId && !trailer.videoUrl) continue;

    if (
      !isCurated &&
      !isLegalFunZoneCandidate({
        id: trailer.id,
        isCuratedFunZone: trailer.isCuratedFunZone,
        title: trailer.title,
        description: trailer.description,
        category: trailer.category,
        legalSource: trailer.legalSource,
        year: trailer.year,
      })
    ) {
      continue;
    }

    const resolvedLegalSource = isCurated
      ? trailer.legalSource
      : inferLegalSourceFromMetadata({
          id: trailer.id,
          title: trailer.title,
          description: trailer.description,
          category: trailer.category,
          legalSource: trailer.legalSource,
          year: trailer.year,
        }) || trailer.legalSource;

    if (typeof trailer.tmdbId === 'number' && trailer.tmdbId > 0) {
      const kindKey = `${trailer.mediaType || 'movie'}:${trailer.tmdbId}`;
      if (seenMediaTmdbIds.has(kindKey)) continue;
      seenMediaTmdbIds.add(kindKey);
    }

    const ytKey = trailer.youtubeId?.trim();
    if (ytKey && !isCurated) {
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

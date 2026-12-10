import type {
  MovieItem,
  OfflineDownloadItem,
  SeriesItem,
} from '../types/streamwilly';

export const SIX_MONTHS_MS = 180 * 24 * 60 * 60 * 1000;

export interface ClassicEligibilityInput {
  isClassic?: boolean;
  isTmdbTrending?: boolean;
  year?: number;
  createdAt?: string;
  uploadedAt?: string;
}

function parseIsoTimestamp(raw: string | undefined): number | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || !/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return null;
  const ms = Date.parse(trimmed);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Determines whether a movie or series belongs in Classic:
 * 1. Explicit Admin override (`isClassic === true` -> Classic; `isClassic === false` -> Home).
 * 2. Trending TMDB live titles stay on Home unless explicitly moved to Classic.
 * 3. Titles older than 6 months by `createdAt`/`uploadedAt` timestamp, OR release year <= currentYear - 2 (e.g. 2024, 2023, 2022, 2021...).
 */
export function isClassicItem(
  item: ClassicEligibilityInput,
  nowMs = Date.now()
): boolean {
  if (item.isClassic === true) return true;
  if (item.isClassic === false) return false;
  if (item.isTmdbTrending) return false;

  const ts = parseIsoTimestamp(item.createdAt) ?? parseIsoTimestamp(item.uploadedAt);
  if (ts !== null) {
    return nowMs - ts >= SIX_MONTHS_MS;
  }

  const currentYear = new Date(nowMs).getUTCFullYear();
  if (
    typeof item.year === 'number' &&
    Number.isFinite(item.year) &&
    item.year > 1900 &&
    item.year <= currentYear - 2
  ) {
    return true;
  }

  return false;
}

export function partitionHomeAndClassic(
  movies: MovieItem[],
  series: SeriesItem[],
  nowMs = Date.now()
): {
  homeMovies: MovieItem[];
  classicMovies: MovieItem[];
  homeSeries: SeriesItem[];
  classicSeries: SeriesItem[];
} {
  const homeMovies: MovieItem[] = [];
  const classicMovies: MovieItem[] = [];
  for (const movie of movies) {
    if (isClassicItem(movie, nowMs)) {
      classicMovies.push(movie);
    } else {
      homeMovies.push(movie);
    }
  }

  const homeSeries: SeriesItem[] = [];
  const classicSeries: SeriesItem[] = [];
  for (const ser of series) {
    if (isClassicItem(ser, nowMs)) {
      classicSeries.push(ser);
    } else {
      homeSeries.push(ser);
    }
  }

  return { homeMovies, classicMovies, homeSeries, classicSeries };
}

export interface ClassicYearGroup<T> {
  year: number;
  items: T[];
}

export function groupClassicByYear<
  T extends { year: number; views?: number; title: string },
>(items: T[]): ClassicYearGroup<T>[] {
  const buckets = new Map<number, T[]>();
  const fallbackYear = new Date().getUTCFullYear();

  for (const item of items) {
    const year =
      typeof item.year === 'number' && Number.isFinite(item.year) && item.year > 1900
        ? Math.round(item.year)
        : fallbackYear;
    const list = buckets.get(year) || [];
    list.push(item);
    buckets.set(year, list);
  }

  return Array.from(buckets.entries())
    .sort((a, b) => b[0] - a[0])
    .map(([year, groupItems]) => ({
      year,
      items: [...groupItems].sort(
        (a, b) =>
          (b.views || 0) - (a.views || 0) ||
          a.title.localeCompare(b.title)
      ),
    }));
}

export function isMovieDownloadedInApp(
  movieId: string,
  downloads: OfflineDownloadItem[]
): OfflineDownloadItem | undefined {
  return downloads.find(
    (d) =>
      d.status === 'downloaded' &&
      d.contentType === 'movie' &&
      (d.contentId === movieId || d.id === `mov:${movieId}`)
  );
}

export function getDownloadedEpisodesForSeries(
  series: SeriesItem,
  downloads: OfflineDownloadItem[]
): OfflineDownloadItem[] {
  const epIds = new Set<string>();
  for (const season of series.seasons) {
    for (const ep of season.episodes) {
      epIds.add(ep.id);
    }
  }
  return downloads.filter(
    (d) =>
      d.status === 'downloaded' &&
      d.contentType === 'episode' &&
      (d.seriesId === series.id || epIds.has(d.contentId))
  );
}

export function filterOfflineClassicCatalog(params: {
  classicMovies: MovieItem[];
  classicSeries: SeriesItem[];
  downloads: OfflineDownloadItem[];
}): {
  movies: MovieItem[];
  series: SeriesItem[];
} {
  const completed = params.downloads.filter((d) => d.status === 'downloaded');
  const downloadedMovieIds = new Set(
    completed.filter((d) => d.contentType === 'movie').map((d) => d.contentId)
  );
  const downloadedSeriesIds = new Set(
    completed
      .filter((d) => d.contentType === 'episode' && Boolean(d.seriesId))
      .map((d) => d.seriesId as string)
  );
  const downloadedEpisodeIds = new Set(
    completed.filter((d) => d.contentType === 'episode').map((d) => d.contentId)
  );

  const movies = params.classicMovies.filter((m) => downloadedMovieIds.has(m.id));
  const series = params.classicSeries.filter(
    (s) =>
      downloadedSeriesIds.has(s.id) ||
      s.seasons.some((sn) => sn.episodes.some((ep) => downloadedEpisodeIds.has(ep.id)))
  );

  return { movies, series };
}

export function formatClassicViews(views: number | undefined): string {
  const count = typeof views === 'number' && Number.isFinite(views) ? Math.max(0, views) : 0;
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M views`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K views`;
  return `${count} ${count === 1 ? 'view' : 'views'}`;
}

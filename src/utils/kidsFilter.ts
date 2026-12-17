import type { AdminTrailer, MovieItem, SeriesItem } from '../types/streamwilly';

const ADULT_AGE_RATINGS = new Set(['18+', 'r', 'nc-17', 'adult']);

/**
 * Returns true when a movie belongs exclusively in the Kids section.
 * Requires Genre = Kids (or category = Kids) and excludes any adult age ratings.
 */
export function isKidsMovie(
  movie: Pick<MovieItem, 'genres' | 'category' | 'ageRating'> | null | undefined
): boolean {
  if (!movie) return false;
  const age = String(movie.ageRating || '').trim().toLowerCase();
  if (ADULT_AGE_RATINGS.has(age)) {
    return false;
  }
  const genres = Array.isArray(movie.genres)
    ? movie.genres.map((g) => String(g || '').trim().toLowerCase())
    : [];
  const hasKidsGenre = genres.includes('kids');
  const categoryIsKids = String(movie.category || '').trim().toLowerCase() === 'kids';
  return hasKidsGenre || categoryIsKids;
}

/**
 * Returns true when a movie belongs in the main Home / Movies / FunZone catalog
 * (strictly excludes any movie with Genre = Kids).
 */
export function isNonKidsMovie(
  movie: Pick<MovieItem, 'genres' | 'category' | 'ageRating'> | null | undefined
): boolean {
  if (!movie) return false;
  const genres = Array.isArray(movie.genres)
    ? movie.genres.map((g) => String(g || '').trim().toLowerCase())
    : [];
  const hasKidsGenre = genres.includes('kids');
  const categoryIsKids = String(movie.category || '').trim().toLowerCase() === 'kids';
  return !hasKidsGenre && !categoryIsKids;
}

/**
 * Returns true when a series belongs in the main Home / Series / FunZone catalog
 * (strictly excludes any series with Genre = Kids).
 */
export function isNonKidsSeries(
  ser: Pick<SeriesItem, 'genres' | 'category'> | null | undefined
): boolean {
  if (!ser) return false;
  const genres = Array.isArray(ser.genres)
    ? ser.genres.map((g) => String(g || '').trim().toLowerCase())
    : [];
  const hasKidsGenre = genres.includes('kids');
  const categoryIsKids = String(ser.category || '').trim().toLowerCase() === 'kids';
  return !hasKidsGenre && !categoryIsKids;
}

function normalizeKidsMatchTitle(title: unknown): string {
  return String(title || '')
    .toLowerCase()
    .replace(/\s*[—\-–:]\s*(official\s*)?trailer.*$/i, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Filters out any FunZone trailer that belongs to a Kids cartoon.
 */
export function isNonKidsTrailer(
  trailer: AdminTrailer | null | undefined,
  kidsMovies: MovieItem[]
): boolean {
  if (!trailer) return false;
  const cat = String(trailer.category || '').trim().toLowerCase();
  const fzCat = String(trailer.funZoneCategory || '').trim().toLowerCase();
  if (cat === 'kids' || fzCat === 'kids') return false;

  const linkedId = String(trailer.linkedMovieId || '').trim();
  const tmdbId = trailer.tmdbId ? Number(trailer.tmdbId) : 0;
  const trailerTitleNorm = normalizeKidsMatchTitle(trailer.title);

  for (const km of kidsMovies) {
    if (linkedId && km.id === linkedId) return false;
    if (tmdbId && km.tmdbId && Number(km.tmdbId) === tmdbId) return false;
    const kmTitleNorm = normalizeKidsMatchTitle(km.title);
    if (kmTitleNorm && trailerTitleNorm && kmTitleNorm === trailerTitleNorm) {
      return false;
    }
  }
  return true;
}

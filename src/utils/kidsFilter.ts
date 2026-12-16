import type { MovieItem } from '../types/streamwilly';

/**
 * Returns true when a movie belongs exclusively in the Kids section.
 * Requires Genre = Kids (or category = Kids) and excludes any adult age ratings.
 */
export function isKidsMovie(movie: MovieItem | null | undefined): boolean {
  if (!movie) return false;
  const age = String(movie.ageRating || '').trim().toLowerCase();
  if (age === '18+' || age === 'r' || age === 'nc-17' || age === 'adult') {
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
 * Returns true when a movie belongs in the main Home / Movies catalog.
 */
export function isNonKidsMovie(movie: MovieItem | null | undefined): boolean {
  return !isKidsMovie(movie);
}

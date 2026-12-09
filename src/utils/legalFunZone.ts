import {
  LEGAL_FUNZONE_SOURCES,
  type AdminTrailer,
  type LegalFunZoneSource,
  type MovieItem,
  type SeriesItem,
} from '../types/streamwilly';

export { LEGAL_FUNZONE_SOURCES, type LegalFunZoneSource };

/**
 * Normalizes a title by removing trailer/full movie suffixes, release years, and punctuation.
 */
export function normalizeLegalMatchTitle(rawTitle: string): string {
  return String(rawTitle || '')
    .toLowerCase()
    .replace(/\s*[—–\-|:]+\s*(official\s+)?(teaser\s+)?(public\s+domain\s+)?trailer.*$/i, '')
    .replace(/\s*\b(official\s+trailer|public\s+domain\s+trailer|full\s+movie|full\s+episode)\b.*$/i, '')
    .replace(/\(\s*(19|20)\d{2}\s*\)/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const BLOCKED_HOLLYWOOD_PATTERNS: readonly RegExp[] = [
  /\bdune\b/i,
  /\bavengers\b/i,
  /\bspider[\s-]?man\b/i,
  /\biron[\s-]?man\b/i,
  /\bcaptain\s+america\b/i,
  /\bcaptain\s+marvel\b/i,
  /\bblack\s+panther\b/i,
  /\bblack\s+widow\b/i,
  /\bthor\b/i,
  /\bguardians\s+of\s+the\s+galaxy\b/i,
  /\bdoctor\s+strange\b/i,
  /\bant[\s-]?man\b/i,
  /\bdeadpool\b/i,
  /\bwolverine\b/i,
  /\bx[\s-]?men\b/i,
  /\bbatman\b/i,
  /\bjoker\b/i,
  /\baquaman\b/i,
  /\bwonder\s+woman\b/i,
  /\bjustice\s+league\b/i,
  /\bthe\s+flash\b/i,
  /\bsupergirl\b/i,
  /\bclayface\b/i,
  /\bstar\s+wars\b/i,
  /\bmandalorian\b/i,
  /\bavatar\b/i,
  /\boppenheimer\b/i,
  /\bbarbie\b/i,
  /\bmission[\s:]+impossible\b/i,
  /\bfast\s+(&|and)\s+furious\b/i,
  /\bfast\s+x\b/i,
  /\bjohn\s+wick\b/i,
  /\bjurassic\b/i,
  /\btransformers\b/i,
  /\bgladiator\s+(ii|2)\b/i,
  /\bhunger\s+games\b/i,
  /\bblade\s+runner\b/i,
  /\blord\s+of\s+the\s+rings\b/i,
  /\brings\s+of\s+power\b/i,
  /\bhouse\s+of\s+the\s+dragon\b/i,
  /\bthe\s+odyssey\b/i,
  /\bproject\s+hail\s+mary\b/i,
  /\bfantastic\s+four\b/i,
  /\bmufasa\b/i,
  /\bmoana\b/i,
  /\binside\s+out\b/i,
  /\bvenom\b/i,
  /\bsonic\s+the\s+hedgehog\b/i,
  /\bwicked\b/i,
  /\bnosferatu\b/i,
  /\btop\s+gun\b/i,
  /\bharry\s+potter\b/i,
  /\bmad\s+max\b/i,
  /\bfuriosa\b/i,
  /\bbeetlejuice\b/i,
  /\bkingdom\s+of\s+the\s+planet\s+of\s+the\s+apes\b/i,
  /\bmarvel\s+studios\b/i,
  /\bdc\s+studios\b/i,
  /\bwarner\s+bros\b/i,
  /\buniversal\s+pictures\b/i,
  /\bparamount\s+pictures\b/i,
  /\bsony\s+pictures\b/i,
  /\b20th\s+century\s+studios\b/i,
];

const PUBLIC_DOMAIN_HINT_PATTERN =
  /\b(public\s+domain|archive\.org|creative\s+commons|cc-by|blender\s+open\s+movie|big\s+buck\s+bunny|sintel|tears\s+of\s+steel|elephants\s+dream|night\s+of\s+the\s+living\s+dead|his\s+girl\s+friday|charade|nosferatu\s*\(1922\))\b/i;

export function isValidLegalFunZoneSource(val: unknown): val is LegalFunZoneSource {
  return (
    typeof val === 'string' &&
    (LEGAL_FUNZONE_SOURCES as readonly string[]).includes(val)
  );
}

export function isBlockedHollywoodTitle(title: string, description = ''): boolean {
  const combined = `${title || ''} ${description || ''}`;
  if (!combined.trim()) return false;
  // Classic 1941 Superman Fleischer / 1922 silent films in explicit Public Domain stay allowed if marked
  if (
    /\bsuperman\b/i.test(title) &&
    (/\b(1941|1942|1943|fleischer|public\s+domain)\b/i.test(combined))
  ) {
    return false;
  }
  return BLOCKED_HOLLYWOOD_PATTERNS.some((pattern) => pattern.test(combined));
}

export interface LegalCandidateInput {
  id?: string;
  isCuratedFunZone?: boolean;
  title: string;
  description?: string;
  category?: string;
  legalSource?: string;
  year?: number;
  genres?: string[];
  genreIds?: number[];
  originalLanguage?: string;
  originCountries?: string[];
}

/**
 * Infers one of the 6 allowed legal full-movie FunZone sources, or returns null
 * if the title belongs to Hollywood/studio or unverified releases.
 */
export function inferLegalSourceFromMetadata(
  input: LegalCandidateInput
): LegalFunZoneSource | null {
  const title = String(input.title || '').trim();
  const description = String(input.description || '').trim();
  if (!title) return null;

  if (isBlockedHollywoodTitle(title, description)) {
    return null;
  }

  if (isValidLegalFunZoneSource(input.legalSource)) {
    return input.legalSource;
  }

  const combined = `${title} ${description}`;
  const lang = String(input.originalLanguage || '').toLowerCase();
  const countries = (input.originCountries || []).map((c) => c.toUpperCase());
  const genresLower = (input.genres || []).map((g) => g.toLowerCase());
  const isAnimation =
    genresLower.includes('animation') ||
    genresLower.includes('kids') ||
    genresLower.includes('cartoon') ||
    (input.genreIds || []).includes(16) ||
    /\b(cartoon|popeye|betty\s+boop|big\s+buck\s+bunny|caminandes|elephants\s+dream)\b/i.test(
      combined
    );
  const year = typeof input.year === 'number' && input.year > 0 ? input.year : 2025;

  if (year <= 1963) {
    return isAnimation ? 'Cartoons Public Domain' : 'Archive.org / Public Domain';
  }

  if (PUBLIC_DOMAIN_HINT_PATTERN.test(combined)) {
    return isAnimation ? 'Cartoons Public Domain' : 'Archive.org / Public Domain';
  }

  if (
    countries.includes('NG') ||
    input.category === 'Nollywood' ||
    genresLower.includes('nollywood') ||
    /\bnollywood\b/i.test(combined)
  ) {
    return 'Nollywood Official';
  }

  if (
    lang === 'hi' ||
    lang === 'ta' ||
    lang === 'te' ||
    lang === 'ml' ||
    lang === 'bn' ||
    countries.includes('IN') ||
    input.category === 'Bollywood' ||
    /\bbollywood\b/i.test(combined)
  ) {
    return 'Bollywood Official';
  }

  if (
    lang === 'zh' ||
    lang === 'cn' ||
    countries.includes('CN') ||
    countries.includes('HK') ||
    countries.includes('TW') ||
    /\b(youku|tencent\s+video|iqiyi|c-drama|cdrama)\b/i.test(combined)
  ) {
    return 'China Official / Youku / Tencent';
  }

  if (
    countries.includes('KE') ||
    lang === 'sw' ||
    input.category === 'Kenyan Movies' ||
    /\b(kenya|kenyan|nairobi|indie\s+permission)\b/i.test(combined)
  ) {
    return 'Kenya / Indie';
  }

  // Hollywood Action or general modern English releases without explicit legal permission are rejected
  return null;
}

export function isLegalFunZoneCandidate(input: LegalCandidateInput): boolean {
  if (input.isCuratedFunZone || input.id?.startsWith('fz-curated-')) {
    return true;
  }
  if (input.id === 'trl-dune-two') return false;
  return inferLegalSourceFromMetadata(input) !== null;
}

export type MatchedUploadedTitle =
  | { kind: 'movie'; item: MovieItem }
  | { kind: 'series'; item: SeriesItem };

/**
 * Checks whether a FunZone trailer corresponds to a full movie or series already
 * uploaded and approved in the app catalog (excluding unplayable TMDB trending stubs).
 */
export function findMatchingUploadedTitle(
  trailer: Pick<AdminTrailer, 'title' | 'tmdbId' | 'linkedMovieId' | 'linkedSeriesId'>,
  uploadedMovies: MovieItem[],
  uploadedSeries: SeriesItem[]
): MatchedUploadedTitle | null {
  const realMovies = uploadedMovies.filter((m) => m.approved && !m.isTmdbTrending);
  const realSeries = uploadedSeries.filter((s) => s.approved && !s.isTmdbTrending);

  if (trailer.linkedMovieId) {
    const byLink = realMovies.find((m) => m.id === trailer.linkedMovieId);
    if (byLink) return { kind: 'movie', item: byLink };
  }

  if (trailer.linkedSeriesId) {
    const bySeriesLink = realSeries.find((s) => s.id === trailer.linkedSeriesId);
    if (bySeriesLink) return { kind: 'series', item: bySeriesLink };
  }

  if (typeof trailer.tmdbId === 'number' && trailer.tmdbId > 0) {
    const movByTmdb = realMovies.find((m) => m.tmdbId === trailer.tmdbId);
    if (movByTmdb) return { kind: 'movie', item: movByTmdb };
    const serByTmdb = realSeries.find((s) => s.tmdbId === trailer.tmdbId);
    if (serByTmdb) return { kind: 'series', item: serByTmdb };
  }

  const normTrailer = normalizeLegalMatchTitle(trailer.title);
  if (!normTrailer) return null;

  const movByTitle = realMovies.find(
    (m) => normalizeLegalMatchTitle(m.title) === normTrailer
  );
  if (movByTitle) return { kind: 'movie', item: movByTitle };

  const serByTitle = realSeries.find(
    (s) => normalizeLegalMatchTitle(s.title) === normTrailer
  );
  if (serByTitle) return { kind: 'series', item: serByTitle };

  return null;
}

import type { CategoryKey } from '../types/streamwilly';

export type FunZoneCatalogType = 'Movie' | 'Series';

export type FunZoneCatalogCategory =
  | 'Bollywood'
  | 'Chinese'
  | 'K-Drama'
  | 'Cartoons'
  | 'Hollywood'
  | 'Nollywood'
  | 'Japanese'
  | 'Series';

export interface CuratedFunZoneEntry {
  title: string;
  tmdbId: number;
  type: FunZoneCatalogType;
  category: FunZoneCatalogCategory;
  searchQuery?: string;
  titleAliases?: readonly string[];
  expectedYear?: number;
  fallbackTmdbId?: number;
}

export const FUNZONE_CURATED_CATEGORY_SET: ReadonlySet<string> = new Set([
  'Bollywood',
  'Chinese',
  'K-Drama',
  'Cartoons',
  'Hollywood',
  'Nollywood',
  'Japanese',
  'Series',
]);

export const FUNZONE_ONLY_CATEGORY_SET: ReadonlySet<string> = new Set([
  'Chinese',
  'K-Drama',
  'Cartoons',
  'Hollywood',
  'Japanese',
  'Series',
]);

export const FUNZONE_CURATED_100: readonly CuratedFunZoneEntry[] = [
  // BOLLYWOOD (10)
  { title: '3 Idiots', tmdbId: 20453, type: 'Movie', category: 'Bollywood' },
  { title: 'Dangal', tmdbId: 374720, type: 'Movie', category: 'Bollywood', fallbackTmdbId: 360814 },
  { title: 'Dilwale Dulhania Le Jayenge', tmdbId: 19404, type: 'Movie', category: 'Bollywood' },
  { title: 'Kabhi Khushi Kabhie Gham', tmdbId: 10845, type: 'Movie', category: 'Bollywood', fallbackTmdbId: 10757 },
  { title: 'PK', tmdbId: 198663, type: 'Movie', category: 'Bollywood', fallbackTmdbId: 297222 },
  { title: 'Bajrangi Bhaijaan', tmdbId: 294333, type: 'Movie', category: 'Bollywood', fallbackTmdbId: 348892 },
  { title: 'Jawan', tmdbId: 888089, type: 'Movie', category: 'Bollywood', fallbackTmdbId: 872906 },
  { title: 'Pathaan', tmdbId: 864692, type: 'Movie', category: 'Bollywood' },
  { title: 'War', tmdbId: 607348, type: 'Movie', category: 'Bollywood', fallbackTmdbId: 585268, expectedYear: 2019 },
  { title: 'Kuch Kuch Hota Hai', tmdbId: 12105, type: 'Movie', category: 'Bollywood', fallbackTmdbId: 11854 },

  // CHINESE (10)
  { title: 'Ip Man', tmdbId: 13384, type: 'Movie', category: 'Chinese', fallbackTmdbId: 14756 },
  { title: 'Ip Man 2', tmdbId: 14784, type: 'Movie', category: 'Chinese', fallbackTmdbId: 37472 },
  { title: 'Kung Fu Hustle', tmdbId: 949, type: 'Movie', category: 'Chinese', fallbackTmdbId: 9470 },
  { title: 'Shaolin Soccer', tmdbId: 1038, type: 'Movie', category: 'Chinese', fallbackTmdbId: 11770 },
  { title: 'Crouching Tiger Hidden Dragon', tmdbId: 119, type: 'Movie', category: 'Chinese', fallbackTmdbId: 146 },
  { title: 'Hero', tmdbId: 109, type: 'Movie', category: 'Chinese', fallbackTmdbId: 79 },
  { title: 'House of Flying Daggers', tmdbId: 118, type: 'Movie', category: 'Chinese', fallbackTmdbId: 9550 },
  { title: 'Fearless', tmdbId: 1039, type: 'Movie', category: 'Chinese', fallbackTmdbId: 7549 },
  { title: 'Wolf Warrior 2', tmdbId: 444247, type: 'Movie', category: 'Chinese', fallbackTmdbId: 452557 },
  { title: 'The Wandering Earth', tmdbId: 449815, type: 'Movie', category: 'Chinese', fallbackTmdbId: 535167 },

  // K-DRAMA (10)
  { title: 'Crash Landing on You', tmdbId: 94796, type: 'Series', category: 'K-Drama' },
  {
    title: 'Goblin',
    tmdbId: 67915,
    type: 'Series',
    category: 'K-Drama',
    titleAliases: ['Guardian: The Lonely and Great God'],
  },
  { title: 'Descendants of the Sun', tmdbId: 68426, type: 'Series', category: 'K-Drama', fallbackTmdbId: 65143 },
  { title: 'Vincenzo', tmdbId: 117376, type: 'Series', category: 'K-Drama' },
  { title: 'Squid Game', tmdbId: 93405, type: 'Series', category: 'K-Drama' },
  { title: 'Queen of Tears', tmdbId: 214199, type: 'Series', category: 'K-Drama', fallbackTmdbId: 215720 },
  {
    title: 'Its Okay to Not Be Okay',
    tmdbId: 96209,
    type: 'Series',
    category: 'K-Drama',
    searchQuery: "It's Okay to Not Be Okay",
    fallbackTmdbId: 96462,
    expectedYear: 2020,
  },
  { title: 'Kingdom', tmdbId: 70556, type: 'Series', category: 'K-Drama', fallbackTmdbId: 70593, expectedYear: 2019 },
  { title: 'Reply 1988', tmdbId: 61540, type: 'Series', category: 'K-Drama', fallbackTmdbId: 64010 },
  { title: 'All of Us Are Dead', tmdbId: 99966, type: 'Series', category: 'K-Drama' },

  // CARTOONS (10)
  { title: 'Big Buck Bunny', tmdbId: 10378, type: 'Movie', category: 'Cartoons' },
  { title: 'Sintel', tmdbId: 45745, type: 'Movie', category: 'Cartoons' },
  { title: 'Tears of Steel', tmdbId: 133701, type: 'Movie', category: 'Cartoons' },
  { title: 'Spring', tmdbId: 622232, type: 'Movie', category: 'Cartoons', fallbackTmdbId: 241855 },
  {
    title: 'Spider-Man Into the Spider-Verse',
    tmdbId: 324857,
    type: 'Movie',
    category: 'Cartoons',
    titleAliases: ['Spider-Man: Into the Spider-Verse'],
  },
  { title: 'Coco', tmdbId: 354912, type: 'Movie', category: 'Cartoons' },
  { title: 'Toy Story 4', tmdbId: 301528, type: 'Movie', category: 'Cartoons' },
  { title: 'Naruto', tmdbId: 31910, type: 'Series', category: 'Cartoons', titleAliases: ['Naruto Shippuden'] },
  { title: 'One Piece', tmdbId: 37854, type: 'Series', category: 'Cartoons' },
  { title: 'Tom and Jerry', tmdbId: 170, type: 'Series', category: 'Cartoons', fallbackTmdbId: 217288 },

  // HOLLYWOOD (20)
  { title: 'Avengers Endgame', tmdbId: 299534, type: 'Movie', category: 'Hollywood', titleAliases: ['Avengers: Endgame'] },
  { title: 'Inception', tmdbId: 27205, type: 'Movie', category: 'Hollywood' },
  { title: 'Interstellar', tmdbId: 157336, type: 'Movie', category: 'Hollywood' },
  { title: 'The Dark Knight', tmdbId: 155, type: 'Movie', category: 'Hollywood' },
  { title: 'John Wick 4', tmdbId: 603692, type: 'Movie', category: 'Hollywood', titleAliases: ['John Wick: Chapter 4'] },
  { title: 'Avatar The Way of Water', tmdbId: 76600, type: 'Movie', category: 'Hollywood', titleAliases: ['Avatar: The Way of Water'] },
  { title: 'Titanic', tmdbId: 597, type: 'Movie', category: 'Hollywood' },
  { title: 'Joker', tmdbId: 475557, type: 'Movie', category: 'Hollywood' },
  { title: 'Spider-Man No Way Home', tmdbId: 634649, type: 'Movie', category: 'Hollywood', titleAliases: ['Spider-Man: No Way Home'] },
  { title: 'Top Gun Maverick', tmdbId: 361743, type: 'Movie', category: 'Hollywood', titleAliases: ['Top Gun: Maverick'] },
  { title: 'Fast X', tmdbId: 385687, type: 'Movie', category: 'Hollywood' },
  { title: 'Guardians of the Galaxy Vol 3', tmdbId: 447365, type: 'Movie', category: 'Hollywood', titleAliases: ['Guardians of the Galaxy Vol. 3'] },
  { title: 'Oppenheimer', tmdbId: 872585, type: 'Movie', category: 'Hollywood' },
  { title: 'Barbie', tmdbId: 346698, type: 'Movie', category: 'Hollywood' },
  { title: 'Dune Part Two', tmdbId: 693134, type: 'Movie', category: 'Hollywood', titleAliases: ['Dune: Part Two'] },
  { title: 'The Batman', tmdbId: 414906, type: 'Movie', category: 'Hollywood' },
  { title: 'Black Panther Wakanda Forever', tmdbId: 505642, type: 'Movie', category: 'Hollywood', titleAliases: ['Black Panther: Wakanda Forever'] },
  {
    title: 'Mission Impossible Dead Reckoning',
    tmdbId: 575264,
    type: 'Movie',
    category: 'Hollywood',
    titleAliases: ['Mission: Impossible - Dead Reckoning Part One', 'Mission: Impossible – Dead Reckoning Part One'],
  },
  { title: 'The Super Mario Bros Movie', tmdbId: 502356, type: 'Movie', category: 'Hollywood', titleAliases: ['The Super Mario Bros. Movie'] },
  { title: 'Avatar', tmdbId: 19995, type: 'Movie', category: 'Hollywood' },

  // NOLLYWOOD (10)
  { title: 'Anikulapo', tmdbId: 1001414, type: 'Movie', category: 'Nollywood', fallbackTmdbId: 1023994, titleAliases: ['Aníkúlápó'] },
  { title: 'The Wedding Party', tmdbId: 418078, type: 'Movie', category: 'Nollywood', fallbackTmdbId: 74137 },
  { title: 'King of Boys', tmdbId: 610411, type: 'Movie', category: 'Nollywood', fallbackTmdbId: 570465 },
  {
    title: 'Living in Bondage',
    tmdbId: 594645,
    type: 'Movie',
    category: 'Nollywood',
    searchQuery: 'Living in Bondage: Breaking Free',
    fallbackTmdbId: 648041,
  },
  { title: 'Oloture', tmdbId: 646593, type: 'Movie', category: 'Nollywood', fallbackTmdbId: 642803, titleAliases: ['Òlòtūré'] },
  { title: 'Blood Sisters', tmdbId: 194088, type: 'Series', category: 'Nollywood', fallbackTmdbId: 197428 },
  { title: 'Shanty Town', tmdbId: 202879, type: 'Series', category: 'Nollywood', fallbackTmdbId: 217460 },
  { title: 'Gangs of Lagos', tmdbId: 1112328, type: 'Movie', category: 'Nollywood', fallbackTmdbId: 1104040 },
  { title: 'Brotherhood', tmdbId: 1033311, type: 'Movie', category: 'Nollywood', fallbackTmdbId: 402334 },
  { title: 'A Tribe Called Judah', tmdbId: 1170607, type: 'Movie', category: 'Nollywood', fallbackTmdbId: 1206988 },

  // JAPANESE (10)
  { title: 'Your Name', tmdbId: 372058, type: 'Movie', category: 'Japanese', titleAliases: ['Your Name.'] },
  { title: 'Spirited Away', tmdbId: 129, type: 'Movie', category: 'Japanese' },
  {
    title: 'Demon Slayer Mugen Train',
    tmdbId: 635302,
    type: 'Movie',
    category: 'Japanese',
    titleAliases: ['Demon Slayer -Kimetsu no Yaiba- The Movie: Mugen Train'],
  },
  { title: 'Attack on Titan', tmdbId: 1429, type: 'Series', category: 'Japanese' },
  { title: 'Jujutsu Kaisen', tmdbId: 117777, type: 'Series', category: 'Japanese', fallbackTmdbId: 95479 },
  { title: 'One Piece Film Red', tmdbId: 900985, type: 'Movie', category: 'Japanese', fallbackTmdbId: 900667 },
  { title: 'Rurouni Kenshin', tmdbId: 12481, type: 'Movie', category: 'Japanese', fallbackTmdbId: 602063 },
  { title: 'Alice in Borderland', tmdbId: 110316, type: 'Series', category: 'Japanese' },
  { title: 'Weathering With You', tmdbId: 568160, type: 'Movie', category: 'Japanese' },
  { title: 'Suzume', tmdbId: 916224, type: 'Movie', category: 'Japanese' },

  // SERIES MOTOMOTO (20)
  { title: 'Breaking Bad', tmdbId: 1396, type: 'Series', category: 'Series' },
  { title: 'Money Heist', tmdbId: 71446, type: 'Series', category: 'Series', titleAliases: ['La Casa de Papel'] },
  { title: 'Stranger Things', tmdbId: 66732, type: 'Series', category: 'Series' },
  { title: 'Game of Thrones', tmdbId: 1399, type: 'Series', category: 'Series' },
  { title: 'Peaky Blinders', tmdbId: 60574, type: 'Series', category: 'Series' },
  { title: 'The Witcher', tmdbId: 71912, type: 'Series', category: 'Series' },
  { title: 'Wednesday', tmdbId: 119051, type: 'Series', category: 'Series' },
  { title: 'Lupin', tmdbId: 112913, type: 'Series', category: 'Series', fallbackTmdbId: 96677 },
  { title: 'Prison Break', tmdbId: 2288, type: 'Series', category: 'Series' },
  { title: 'Narcos', tmdbId: 63333, type: 'Series', category: 'Series', fallbackTmdbId: 63351 },
  { title: 'The Last of Us', tmdbId: 100088, type: 'Series', category: 'Series' },
  { title: 'House of the Dragon', tmdbId: 94997, type: 'Series', category: 'Series' },
  { title: 'The Boys', tmdbId: 76479, type: 'Series', category: 'Series' },
  { title: 'Dark', tmdbId: 70593, type: 'Series', category: 'Series', fallbackTmdbId: 70523 },
  { title: 'Ozark', tmdbId: 69740, type: 'Series', category: 'Series' },
  { title: 'Better Call Saul', tmdbId: 60059, type: 'Series', category: 'Series' },
  { title: 'The Queens Gambit', tmdbId: 87739, type: 'Series', category: 'Series', titleAliases: ["The Queen's Gambit"] },
  { title: 'Bridgerton', tmdbId: 91239, type: 'Series', category: 'Series' },
  { title: 'You', tmdbId: 78191, type: 'Series', category: 'Series' },
  { title: 'Vikings', tmdbId: 44217, type: 'Series', category: 'Series' },
] as const;

export function toTmdbKind(type: FunZoneCatalogType): 'movie' | 'tv' {
  return type === 'Series' ? 'tv' : 'movie';
}

export function normalizeCuratedMatchText(raw: string): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function doesTmdbTitleMatchEntry(
  entry: CuratedFunZoneEntry,
  fetchedTitle: string | null | undefined
): boolean {
  const actual = normalizeCuratedMatchText(fetchedTitle || '');
  if (!actual) return false;

  const candidates = [entry.title, ...(entry.titleAliases || [])]
    .map(normalizeCuratedMatchText)
    .filter(Boolean);

  for (const cand of candidates) {
    if (actual === cand) return true;
    const compactA = actual.replace(/\s+/g, '');
    const compactC = cand.replace(/\s+/g, '');
    if (compactA === compactC) return true;
    if (
      compactC.length >= 5 &&
      (compactA.startsWith(compactC) || compactC.startsWith(compactA))
    ) {
      return true;
    }
  }
  return false;
}

export function mapFunZoneCategoryToAppCategory(
  category: FunZoneCatalogCategory | string
): Exclude<CategoryKey, 'All'> {
  if (category === 'Bollywood') return 'Bollywood';
  if (category === 'Nollywood') return 'Nollywood';
  return 'Hollywood Action';
}

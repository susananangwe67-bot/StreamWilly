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
  { title: 'Dangal', tmdbId: 360814, type: 'Movie', category: 'Bollywood' },
  { title: 'Dilwale Dulhania Le Jayenge', tmdbId: 19404, type: 'Movie', category: 'Bollywood' },
  { title: 'Kabhi Khushi Kabhie Gham', tmdbId: 10757, type: 'Movie', category: 'Bollywood' },
  { title: 'PK', tmdbId: 297222, type: 'Movie', category: 'Bollywood' },
  { title: 'Bajrangi Bhaijaan', tmdbId: 348892, type: 'Movie', category: 'Bollywood' },
  { title: 'Jawan', tmdbId: 872906, type: 'Movie', category: 'Bollywood' },
  { title: 'Pathaan', tmdbId: 864692, type: 'Movie', category: 'Bollywood' },
  { title: 'War', tmdbId: 585268, type: 'Movie', category: 'Bollywood', expectedYear: 2019 },
  { title: 'Kuch Kuch Hota Hai', tmdbId: 11854, type: 'Movie', category: 'Bollywood' },

  // CHINESE (10)
  { title: 'Ip Man', tmdbId: 14756, type: 'Movie', category: 'Chinese' },
  { title: 'Ip Man 2', tmdbId: 37472, type: 'Movie', category: 'Chinese' },
  { title: 'Kung Fu Hustle', tmdbId: 9470, type: 'Movie', category: 'Chinese' },
  { title: 'Shaolin Soccer', tmdbId: 11770, type: 'Movie', category: 'Chinese' },
  { title: 'Crouching Tiger Hidden Dragon', tmdbId: 146, type: 'Movie', category: 'Chinese' },
  { title: 'Hero', tmdbId: 79, type: 'Movie', category: 'Chinese' },
  { title: 'House of Flying Daggers', tmdbId: 9550, type: 'Movie', category: 'Chinese' },
  { title: 'Fearless', tmdbId: 7549, type: 'Movie', category: 'Chinese' },
  { title: 'Wolf Warrior 2', tmdbId: 452557, type: 'Movie', category: 'Chinese' },
  { title: 'The Wandering Earth', tmdbId: 535167, type: 'Movie', category: 'Chinese' },

  // K-DRAMA (10)
  { title: 'Crash Landing on You', tmdbId: 94796, type: 'Series', category: 'K-Drama' },
  {
    title: 'Goblin',
    tmdbId: 67915,
    type: 'Series',
    category: 'K-Drama',
    titleAliases: ['Guardian: The Lonely and Great God'],
  },
  { title: 'Descendants of the Sun', tmdbId: 65143, type: 'Series', category: 'K-Drama' },
  { title: 'Vincenzo', tmdbId: 117376, type: 'Series', category: 'K-Drama' },
  { title: 'Squid Game', tmdbId: 93405, type: 'Series', category: 'K-Drama' },
  { title: 'Queen of Tears', tmdbId: 215720, type: 'Series', category: 'K-Drama' },
  {
    title: 'Its Okay to Not Be Okay',
    tmdbId: 96462,
    type: 'Series',
    category: 'K-Drama',
    searchQuery: "It's Okay to Not Be Okay",
    expectedYear: 2020,
  },
  { title: 'Kingdom', tmdbId: 70593, type: 'Series', category: 'K-Drama', expectedYear: 2019 },
  { title: 'Reply 1988', tmdbId: 64010, type: 'Series', category: 'K-Drama' },
  { title: 'All of Us Are Dead', tmdbId: 99966, type: 'Series', category: 'K-Drama' },

  // CARTOONS (10)
  { title: 'Big Buck Bunny', tmdbId: 10378, type: 'Movie', category: 'Cartoons' },
  { title: 'Sintel', tmdbId: 45745, type: 'Movie', category: 'Cartoons' },
  { title: 'Tears of Steel', tmdbId: 133701, type: 'Movie', category: 'Cartoons' },
  { title: 'Spring', tmdbId: 241855, type: 'Movie', category: 'Cartoons' },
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
  { title: 'Tom and Jerry', tmdbId: 217288, type: 'Series', category: 'Cartoons' },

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
  { title: 'Anikulapo', tmdbId: 1023994, type: 'Movie', category: 'Nollywood', titleAliases: ['Aníkúlápó'] },
  { title: 'The Wedding Party', tmdbId: 74137, type: 'Movie', category: 'Nollywood' },
  { title: 'King of Boys', tmdbId: 570465, type: 'Movie', category: 'Nollywood' },
  {
    title: 'Living in Bondage',
    tmdbId: 648041,
    type: 'Movie',
    category: 'Nollywood',
    searchQuery: 'Living in Bondage: Breaking Free',
  },
  { title: 'Oloture', tmdbId: 642803, type: 'Movie', category: 'Nollywood', titleAliases: ['Òlòtūré'] },
  { title: 'Blood Sisters', tmdbId: 197428, type: 'Series', category: 'Nollywood' },
  { title: 'Shanty Town', tmdbId: 217460, type: 'Series', category: 'Nollywood' },
  { title: 'Gangs of Lagos', tmdbId: 1104040, type: 'Movie', category: 'Nollywood' },
  { title: 'Brotherhood', tmdbId: 402334, type: 'Movie', category: 'Nollywood' },
  { title: 'A Tribe Called Judah', tmdbId: 1206988, type: 'Movie', category: 'Nollywood' },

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
  { title: 'Jujutsu Kaisen', tmdbId: 95479, type: 'Series', category: 'Japanese' },
  { title: 'One Piece Film Red', tmdbId: 900667, type: 'Movie', category: 'Japanese' },
  { title: 'Rurouni Kenshin', tmdbId: 602063, type: 'Movie', category: 'Japanese' },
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
  { title: 'Lupin', tmdbId: 96677, type: 'Series', category: 'Series' },
  { title: 'Prison Break', tmdbId: 2288, type: 'Series', category: 'Series' },
  { title: 'Narcos', tmdbId: 63351, type: 'Series', category: 'Series' },
  { title: 'The Last of Us', tmdbId: 100088, type: 'Series', category: 'Series' },
  { title: 'House of the Dragon', tmdbId: 94997, type: 'Series', category: 'Series' },
  { title: 'The Boys', tmdbId: 76479, type: 'Series', category: 'Series' },
  { title: 'Dark', tmdbId: 70523, type: 'Series', category: 'Series' },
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

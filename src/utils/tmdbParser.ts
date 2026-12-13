import type { CastMember } from '../types/streamwilly';

export interface RawTmdbCredit {
  id?: number;
  name?: string;
  character?: string;
  profile_path?: string | null;
  order?: number;
  popularity?: number;
}

export function buildInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SW';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function extractTopCastFromCredits(
  rawCast: RawTmdbCredit[] | undefined | null,
  maxCast = 10
): CastMember[] {
  if (!Array.isArray(rawCast) || rawCast.length === 0) return [];

  const sorted = [...rawCast]
    .filter((person) => typeof person?.name === 'string' && person.name.trim().length > 0)
    .sort((a, b) => {
      const orderA = typeof a.order === 'number' ? a.order : 999;
      const orderB = typeof b.order === 'number' ? b.order : 999;
      if (orderA !== orderB) return orderA - orderB;
      return (b.popularity || 0) - (a.popularity || 0);
    })
    .slice(0, maxCast);

  return sorted.map((person) => {
    const cleanName = String(person.name).trim();
    const characterName =
      typeof person.character === 'string' && person.character.trim()
        ? person.character.trim()
        : '';
    const profilePath =
      typeof person.profile_path === 'string' && person.profile_path.startsWith('/')
        ? `https://image.tmdb.org/t/p/w185${person.profile_path}`
        : null;
    return {
      tmdbPersonId: typeof person.id === 'number' && person.id > 0 ? person.id : undefined,
      name: cleanName,
      role: characterName || 'Cast',
      character: characterName || undefined,
      initials: buildInitials(cleanName),
      profileUrl: profilePath,
    };
  });
}

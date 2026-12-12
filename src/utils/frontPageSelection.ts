import type {
  HeroBannerConfig,
  HeroBannerItemConfig,
  HeroSlideBadge,
  LocalAd,
  MovieItem,
  SeriesItem,
} from '../types/streamwilly';
import { buildAdClickHref, isLocalAdExpired } from './adsEngine';

export interface ResolvedHeroSlide {
  id: string;
  itemType: 'movie' | 'series' | 'ad';
  badge: HeroSlideBadge;
  title: string;
  backdropUrl: string;
  posterUrl: string;
  videoUrl?: string;
  rating: number;
  year: number;
  genres: string[];
  durationOrSeasons: string;
  description: string;
  isTmdbTrending?: boolean;
  // Ad specific fields
  businessPhone?: string;
  linkUrl?: string;
  whatsappHref?: string;
  callHref?: string;
  ad?: LocalAd;
}

export const DEFAULT_HERO_BANNER_CONFIG: HeroBannerConfig = {
  items: [],
  pinnedId: '',
  maxSlides: 5,
  intervalSeconds: 7,
  bannerText: '',
};

export function sanitizeHeroBannerConfig(
  raw?: Partial<HeroBannerConfig> | null
): HeroBannerConfig {
  const rawMax = Number(raw?.maxSlides);
  const maxSlides =
    Number.isFinite(rawMax) && rawMax >= 1 ? Math.min(5, Math.round(rawMax)) : 5;
  const rawInt = Number(raw?.intervalSeconds);
  const intervalSeconds: 5 | 7 | 10 =
    rawInt === 5 ? 5 : rawInt === 10 ? 10 : 7;

  const seen = new Set<string>();
  const items: HeroBannerItemConfig[] = [];
  if (Array.isArray(raw?.items)) {
    for (const entry of raw.items) {
      const id = String(entry?.id || '').trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const itemType: 'movie' | 'series' | 'ad' =
        entry?.itemType === 'ad'
          ? 'ad'
          : entry?.itemType === 'series'
            ? 'series'
            : 'movie';
      const rawBadge = entry?.badge;
      const badge: HeroSlideBadge =
        rawBadge === 'NEW' ||
        rawBadge === 'SPONSORED' ||
        rawBadge === 'AD' ||
        rawBadge === 'TRENDING'
          ? rawBadge
          : itemType === 'ad'
            ? 'SPONSORED'
            : 'TRENDING';
      items.push({
        id,
        itemType,
        badge,
        enabled: entry?.enabled !== false,
      });
    }
  }

  return {
    items,
    pinnedId: String(raw?.pinnedId || '').trim(),
    maxSlides,
    intervalSeconds,
    bannerText: String(raw?.bannerText || '').trim(),
  };
}

export function applyFrontPageOverridesToMovies(
  movies: MovieItem[],
  frontPageOverrides: Record<string, boolean> = {},
  frontPageIds: string[] = []
): MovieItem[] {
  const pinnedSet = new Set(frontPageIds);
  const hasPinnedSelection = frontPageIds.length > 0;
  return movies.map((m) => {
    const hasOverride = typeof frontPageOverrides[m.id] === 'boolean';
    const frontPage = hasPinnedSelection
      ? pinnedSet.has(m.id)
      : hasOverride
        ? Boolean(frontPageOverrides[m.id])
        : m.frontPage;
    return { ...m, frontPage };
  });
}

export function applyFrontPageOverridesToSeries(
  series: SeriesItem[],
  frontPageOverrides: Record<string, boolean> = {},
  frontPageIds: string[] = []
): SeriesItem[] {
  const pinnedSet = new Set(frontPageIds);
  const hasPinnedSelection = frontPageIds.length > 0;
  return series.map((s) => {
    const hasOverride = typeof frontPageOverrides[s.id] === 'boolean';
    const frontPage = hasPinnedSelection
      ? pinnedSet.has(s.id)
      : hasOverride
        ? Boolean(frontPageOverrides[s.id])
        : s.frontPage;
    return { ...s, frontPage };
  });
}

function toMovieHeroSlide(
  m: MovieItem,
  badge: HeroSlideBadge = 'TRENDING'
): ResolvedHeroSlide {
  return {
    id: m.id,
    itemType: 'movie',
    badge,
    title: m.title,
    backdropUrl: m.backdropUrl || m.posterUrl,
    posterUrl: m.posterUrl,
    rating: m.rating,
    year: m.year,
    genres: m.genres,
    durationOrSeasons: m.durationLabel,
    description: m.description,
    isTmdbTrending: m.isTmdbTrending,
  };
}

function toSeriesHeroSlide(
  s: SeriesItem,
  badge: HeroSlideBadge = 'TRENDING'
): ResolvedHeroSlide {
  return {
    id: s.id,
    itemType: 'series',
    badge,
    title: s.title,
    backdropUrl: s.backdropUrl || s.posterUrl,
    posterUrl: s.posterUrl,
    rating: s.rating,
    year: s.year,
    genres: s.genres,
    durationOrSeasons: `${s.seasons.length} Seasons`,
    description: s.description,
    isTmdbTrending: s.isTmdbTrending,
  };
}

function toAdHeroSlide(
  ad: LocalAd,
  badge: HeroSlideBadge = 'SPONSORED'
): ResolvedHeroSlide {
  const phoneDigits = String(ad.businessPhone || '').replace(/[^\d+]/g, '');
  const visitHref = buildAdClickHref(ad);
  const callHref = phoneDigits ? `tel:${phoneDigits}` : undefined;
  const visualUrl = String(ad.imageUrl || '').trim();
  const safeBadge: HeroSlideBadge = badge === 'AD' ? 'AD' : 'SPONSORED';

  return {
    id: ad.id,
    itemType: 'ad',
    badge: safeBadge,
    title: ad.businessName,
    backdropUrl: visualUrl,
    posterUrl: visualUrl,
    videoUrl: String(ad.videoUrl || '').trim() || undefined,
    rating: 0,
    year: new Date().getFullYear(),
    genres: ['Sponsored Partner'],
    durationOrSeasons: 'Ad',
    description:
      String(ad.tagline || '').trim() ||
      'Local partner offer — tap below to connect on WhatsApp or visit.',
    businessPhone: ad.businessPhone,
    linkUrl: ad.linkUrl,
    whatsappHref: visitHref,
    callHref,
    ad,
  };
}

export function resolveFrontPageHeroSlides(params: {
  allMovies: MovieItem[];
  allSeries: SeriesItem[];
  filteredMovies: MovieItem[];
  filteredSeries: SeriesItem[];
  localAds?: LocalAd[];
  heroBanner?: HeroBannerConfig;
  frontPageIds?: string[];
  frontPagePinnedIds?: string[];
  frontPageOverrides?: Record<string, boolean>;
  selectedFilter?: string;
  now?: number;
}): ResolvedHeroSlide[] {
  const {
    allMovies,
    allSeries,
    filteredMovies,
    filteredSeries,
    localAds = [],
    heroBanner,
    frontPageIds = [],
    frontPagePinnedIds = [],
    frontPageOverrides = {},
    selectedFilter = 'All',
    now = Date.now(),
  } = params;

  const movieMap = new Map(allMovies.map((m) => [m.id, m]));
  const seriesMap = new Map(allSeries.map((s) => [s.id, s]));
  const activeAdMap = new Map(
    localAds
      .filter(
        (ad) =>
          ad.active &&
          !isLocalAdExpired(ad, now) &&
          Boolean(String(ad.videoUrl || '').trim() || String(ad.imageUrl || '').trim())
      )
      .map((ad) => [ad.id, ad])
  );

  const cfg = heroBanner ? sanitizeHeroBannerConfig(heroBanner) : null;
  const maxSlides = cfg?.maxSlides ?? 5;

  // 1. Primary path: Admin Hero Banner Control ("HERO BANNER - FRONT PAGE TOP")
  if (cfg && cfg.items.length > 0) {
    const enabledEntries = cfg.items.filter((i) => i.enabled);
    // Move pinnedId strictly to Slide 1 if present and enabled
    const orderedEntries = [...enabledEntries];
    if (cfg.pinnedId) {
      const pinIdx = orderedEntries.findIndex((e) => e.id === cfg.pinnedId);
      if (pinIdx > 0) {
        const [pinned] = orderedEntries.splice(pinIdx, 1);
        orderedEntries.unshift(pinned);
      }
    }

    const filteredMovieIds = new Set(filteredMovies.map((m) => m.id));
    const filteredSeriesIds = new Set(filteredSeries.map((s) => s.id));
    const slides: ResolvedHeroSlide[] = [];

    for (const entry of orderedEntries) {
      if (slides.length >= maxSlides) break;
      if (entry.itemType === 'ad') {
        const ad = activeAdMap.get(entry.id);
        if (ad && (selectedFilter === 'All' || selectedFilter === 'Movies')) {
          slides.push(toAdHeroSlide(ad, entry.badge || 'SPONSORED'));
        }
        continue;
      }
      if (entry.itemType === 'movie') {
        const mov = movieMap.get(entry.id);
        if (mov && (selectedFilter === 'All' || filteredMovieIds.has(mov.id))) {
          slides.push(toMovieHeroSlide(mov, entry.badge || 'TRENDING'));
        }
        continue;
      }
      if (entry.itemType === 'series') {
        const ser = seriesMap.get(entry.id);
        if (ser && (selectedFilter === 'All' || filteredSeriesIds.has(ser.id))) {
          slides.push(toSeriesHeroSlide(ser, entry.badge || 'TRENDING'));
        }
      }
    }

    if (slides.length > 0) {
      return slides.slice(0, maxSlides);
    }
  }

  // 2. Legacy explicit frontPageIds path (backward compatibility when heroBanner.items is empty)
  const cleanPinnedIds = Array.from(
    new Set(
      [...frontPagePinnedIds, ...frontPageIds]
        .map((id) => id.trim())
        .filter(Boolean)
    )
  );

  if (cleanPinnedIds.length > 0 && (!cfg || cfg.items.length === 0)) {
    const filteredMovieIds = new Set(filteredMovies.map((m) => m.id));
    const filteredSeriesIds = new Set(filteredSeries.map((s) => s.id));
    const pinnedSlides: ResolvedHeroSlide[] = [];
    for (const id of cleanPinnedIds) {
      const ad = activeAdMap.get(id);
      if (ad && selectedFilter === 'All') {
        pinnedSlides.push(toAdHeroSlide(ad));
        continue;
      }
      const mov = movieMap.get(id);
      if (mov) {
        if (selectedFilter === 'All' || filteredMovieIds.has(mov.id)) {
          pinnedSlides.push(toMovieHeroSlide(mov));
        }
        continue;
      }
      const ser = seriesMap.get(id);
      if (ser) {
        if (selectedFilter === 'All' || filteredSeriesIds.has(ser.id)) {
          pinnedSlides.push(toSeriesHeroSlide(ser));
        }
      }
    }
    if (pinnedSlides.length > 0) {
      return pinnedSlides.slice(0, maxSlides);
    }
  }

  // 3. Fallback when NO Hero items are selected (or all turned OFF):
  // Latest 3 movies added (or filtered items/series) — NEVER empty black banner!
  const latestMovies = [...(filteredMovies.length > 0 ? filteredMovies : allMovies)]
    .sort((a, b) => {
      const ta = Date.parse(a.createdAt || a.uploadedAt || '') || 0;
      const tb = Date.parse(b.createdAt || b.uploadedAt || '') || 0;
      return tb - ta;
    })
    .filter((m) =>
      typeof frontPageOverrides[m.id] === 'boolean' &&
      (!cfg || cfg.items.length === 0)
        ? frontPageOverrides[m.id]
        : true
    )
    .slice(0, Math.min(3, maxSlides));

  if (latestMovies.length > 0) {
    return latestMovies.map((m) => toMovieHeroSlide(m, 'TRENDING'));
  }

  const fallbackSeries = (filteredSeries.length > 0 ? filteredSeries : allSeries).slice(
    0,
    Math.min(3, maxSlides)
  );
  return fallbackSeries.map((s) => toSeriesHeroSlide(s, 'TRENDING'));
}

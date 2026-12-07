import React from 'react';
import { Bell, ChevronRight, Search, User } from 'lucide-react';
import type {
  AdConfig,
  CategoryKey,
  LocalAd,
  MovieItem,
  SeriesItem,
  WatchProgressItem,
} from '../types/streamwilly';
import { resolveInFeedAdSlot, resolveTopHomeAdSlot } from '../utils/adsEngine';
import { AdMobBannerSlot, NativeOrLocalAdSlot } from './AdMobWidgets';
import {
  ContinueWatchingRow,
  HeroBannerCarousel,
  LegendaryEmptyState,
  Top10Row,
  type HeroSlideItem,
} from './NetflixUiParts';
import { PosterCard } from './PosterCard';
import { PWAInstallHeaderButton } from './PWAInstallControls';

const CATEGORIES: CategoryKey[] = [
  'All',
  'Hollywood Action',
  'Nollywood',
  'Bollywood',
  'Kenyan Movies',
];

interface HomeViewProps {
  movies: MovieItem[];
  series: SeriesItem[];
  tmdbTrendingMovies?: MovieItem[];
  tmdbTrendingSeries?: SeriesItem[];
  localAds: LocalAd[];
  adConfig: AdConfig;
  selectedCategory: CategoryKey;
  watchProgress: WatchProgressItem[];
  myListIds: string[];
  onSelectCategory: (cat: CategoryKey) => void;
  onOpenSearch: () => void;
  onOpenSoon: () => void;
  onOpenProfile: () => void;
  onOpenFunZone: () => void;
  onSelectMovieDetails: (movie: MovieItem) => void;
  onPlayMovie: (movie: MovieItem, startSeconds?: number) => void;
  onSelectSeries: (series: SeriesItem, resumeEpisodeId?: string) => void;
  onToggleMyList: (id: string) => void;
  onResumeProgress: (item: WatchProgressItem) => void;
  onRemoveProgress: (item: WatchProgressItem) => void;
  onRequestMovie: (title?: string) => void;
  onBrowseTrendingTmdb: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  movies,
  series,
  tmdbTrendingMovies = [],
  tmdbTrendingSeries = [],
  localAds,
  adConfig,
  selectedCategory,
  watchProgress,
  myListIds,
  onSelectCategory,
  onOpenSearch,
  onOpenSoon,
  onOpenProfile,
  onOpenFunZone,
  onSelectMovieDetails,
  onPlayMovie,
  onSelectSeries,
  onToggleMyList,
  onResumeProgress,
  onRemoveProgress,
  onRequestMovie,
  onBrowseTrendingTmdb,
}) => {
  // Auto-fill with TMDB Trending movies when catalog has zero items
  const effectiveMovies =
    movies.length > 0 ? movies : tmdbTrendingMovies;
  const effectiveSeries =
    series.length > 0 ? series : tmdbTrendingSeries;

  // Combine unique trending list (local catalog + TMDB trending enrichment)
  const mergedWithTmdbMovies = [
    ...effectiveMovies,
    ...tmdbTrendingMovies.filter(
      (tm) =>
        !effectiveMovies.some(
          (m) => m.title.toLowerCase() === tm.title.toLowerCase()
        )
    ),
  ];

  const filteredMovies =
    selectedCategory === 'All'
      ? mergedWithTmdbMovies
      : mergedWithTmdbMovies.filter((m) => m.category === selectedCategory);

  const filteredSeries =
    selectedCategory === 'All'
      ? effectiveSeries
      : effectiveSeries.filter((s) => s.category === selectedCategory);

  const heroPoolMovies = filteredMovies.filter((m) => m.frontPage).slice(0, 4);
  const heroPool =
    heroPoolMovies.length > 0 ? heroPoolMovies : filteredMovies.slice(0, 4);

  const heroSlides: HeroSlideItem[] = [
    ...heroPool.map((m) => ({
      id: m.id,
      itemType: 'movie' as const,
      title: m.title,
      backdropUrl: m.backdropUrl || m.posterUrl,
      posterUrl: m.posterUrl,
      rating: m.rating,
      year: m.year,
      genres: m.genres,
      durationOrSeasons: m.durationLabel,
      description: m.description,
      isTmdbTrending: m.isTmdbTrending,
    })),
    ...filteredSeries.slice(0, 2).map((s) => ({
      id: s.id,
      itemType: 'series' as const,
      title: s.title,
      backdropUrl: s.backdropUrl || s.posterUrl,
      posterUrl: s.posterUrl,
      rating: s.rating,
      year: s.year,
      genres: s.genres,
      durationOrSeasons: `${s.seasons.length} Seasons`,
      description: s.description,
      isTmdbTrending: s.isTmdbTrending,
    })),
  ];

  const trendingMovies = filteredMovies.filter((m) => m.trending || m.isTmdbTrending);
  const top10Movies = [...filteredMovies]
    .sort((a, b) => b.views - a.views)
    .slice(0, 10);
  const newReleases = [...filteredMovies].sort((a, b) => b.year - a.year).slice(0, 12);
  const topRated = [...filteredMovies].sort((a, b) => b.rating - a.rating).slice(0, 12);

  const hollywoodMovies = mergedWithTmdbMovies.filter(
    (m) => m.category === 'Hollywood Action'
  );
  const nollywoodMovies = mergedWithTmdbMovies.filter((m) => m.category === 'Nollywood');
  const bollywoodMovies = mergedWithTmdbMovies.filter((m) => m.category === 'Bollywood');
  const kenyanMovies = mergedWithTmdbMovies.filter((m) => m.category === 'Kenyan Movies');

  const actionGenreMovies = filteredMovies.filter((m) =>
    m.genres.some((g) => /action|adventure/i.test(g))
  );
  const comedyGenreMovies = filteredMovies.filter((m) =>
    m.genres.some((g) => /comedy/i.test(g))
  );
  const dramaGenreMovies = filteredMovies.filter((m) =>
    m.genres.some((g) => /drama|crime|mystery/i.test(g))
  );

  const topAdSlot = resolveTopHomeAdSlot(adConfig.adsEnabled, localAds);
  const inFeedAdSlot = resolveInFeedAdSlot(adConfig.adsEnabled, localAds);

  const handleHeroPlay = (slide: HeroSlideItem) => {
    if (slide.itemType === 'series') {
      const ser = effectiveSeries.find((s) => s.id === slide.id);
      if (ser) onSelectSeries(ser);
      return;
    }
    const mov = mergedWithTmdbMovies.find((m) => m.id === slide.id);
    if (mov) onPlayMovie(mov);
  };

  const handleHeroInfo = (slide: HeroSlideItem) => {
    if (slide.itemType === 'series') {
      const ser = effectiveSeries.find((s) => s.id === slide.id);
      if (ser) onSelectSeries(ser);
      return;
    }
    const mov = mergedWithTmdbMovies.find((m) => m.id === slide.id);
    if (mov) onSelectMovieDetails(mov);
  };

  const renderMovieRow = (
    heading: string,
    items: MovieItem[],
    categoryTarget?: CategoryKey
  ) => {
    if (items.length === 0) return null;
    return (
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base sm:text-lg font-bold text-white tracking-tight">
            {heading}
          </h2>
          <button
            type="button"
            onClick={() =>
              categoryTarget ? onSelectCategory(categoryTarget) : onOpenSearch()
            }
            className="text-xs font-semibold text-[#E50914] hover:text-white inline-flex items-center gap-0.5 py-1 transition-colors"
          >
            <span>See all</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="flex items-start gap-3 overflow-x-auto no-scrollbar pb-1">
          {items.map((movie) => (
            <PosterCard
              key={`${heading}-${movie.id}`}
              title={movie.title}
              posterUrl={movie.posterUrl}
              year={movie.year}
              durationOrSeasons={movie.durationLabel}
              rating={movie.rating}
              badgeText={movie.trending && !movie.isTmdbTrending ? 'TRENDING' : undefined}
              isTmdbTrending={movie.isTmdbTrending}
              onClick={() => onSelectMovieDetails(movie)}
              onQuickPlay={() => onPlayMovie(movie)}
            />
          ))}
        </div>
      </section>
    );
  };

  const trulyEmpty =
    mergedWithTmdbMovies.length === 0 && effectiveSeries.length === 0;

  return (
    <div className="w-full max-w-7xl mx-auto px-4 pt-3 pb-24 space-y-5">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-4 h-12">
        <div className="flex items-center gap-2 shrink-0">
          <span
            aria-hidden="true"
            className="w-7 h-7 rounded-lg bg-[#E50914] flex items-center justify-center font-display font-extrabold text-sm text-white"
          >
            S
          </span>
          <span className="font-display text-xl font-extrabold tracking-tight text-white whitespace-nowrap">
            Stream<span className="text-[#E50914]">WILLY</span>
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <PWAInstallHeaderButton />
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Open search"
            className="min-h-[42px] min-w-[42px] rounded-full hover:bg-white/10 flex items-center justify-center text-white transition-colors"
          >
            <Search className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onOpenSoon}
            aria-label="Watch Later and Coming Soon"
            className="min-h-[42px] min-w-[42px] rounded-full hover:bg-white/10 flex items-center justify-center text-white transition-colors"
          >
            <Bell className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Open profile and settings"
            className="min-h-[42px] min-w-[42px] rounded-full hover:bg-white/10 flex items-center justify-center text-white transition-colors"
          >
            <span className="w-8 h-8 rounded-full bg-white/10 border border-white/25 flex items-center justify-center">
              <User className="w-4 h-4" />
            </span>
          </button>
        </div>
      </header>

      {/* Category Filter Chips */}
      <nav
        aria-label="Movie categories"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"
      >
        {CATEGORIES.map((category) => {
          const active = selectedCategory === category;
          return (
            <button
              key={category}
              type="button"
              onClick={() => onSelectCategory(category)}
              className={`min-h-[38px] px-4 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-[#E50914] text-white'
                  : 'bg-[#1C1C1E] text-neutral-300 hover:bg-[#262629]'
              }`}
            >
              {category}
            </button>
          );
        })}
      </nav>

      {/* Top Local Ads Slot */}
      {topAdSlot.type !== 'none' && (
        <NativeOrLocalAdSlot
          adConfig={adConfig}
          localAd={topAdSlot.type === 'local' ? topAdSlot.ad : null}
          variant="top_home"
        />
      )}

      {trulyEmpty ? (
        <LegendaryEmptyState
          onRequestMovie={onRequestMovie}
          onExploreFunZone={onOpenFunZone}
          onBrowseTrendingTmdb={onBrowseTrendingTmdb}
        />
      ) : (
        <>
          {/* Hero Auto-Sliding Carousel */}
          <HeroBannerCarousel
            slides={heroSlides}
            myListIds={myListIds}
            onPlay={handleHeroPlay}
            onToggleMyList={(slide) => onToggleMyList(slide.id)}
            onInfo={handleHeroInfo}
            onRequestMovie={onRequestMovie}
          />

          {/* Continue Watching Row */}
          <ContinueWatchingRow
            items={watchProgress}
            onResume={onResumeProgress}
            onRemove={onRemoveProgress}
          />

          {selectedCategory === 'All' ? (
            <div className="space-y-6">
              {renderMovieRow('Trending Now 🔥', trendingMovies)}

              <Top10Row
                title="Top 10 This Week"
                items={top10Movies.map((m) => ({
                  id: m.id,
                  title: m.title,
                  posterUrl: m.posterUrl,
                  year: m.year,
                  durationOrSeasons: m.durationLabel,
                  rating: m.rating,
                  isTmdbTrending: m.isTmdbTrending,
                }))}
                onSelect={(item) => {
                  const found = mergedWithTmdbMovies.find((m) => m.id === item.id);
                  if (found) onSelectMovieDetails(found);
                }}
                onSeeAll={onOpenSearch}
              />

              {renderMovieRow('New Releases', newReleases)}
              {renderMovieRow('Top Rated', topRated)}

              {effectiveSeries.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base sm:text-lg font-bold text-white tracking-tight">
                      Featured Series
                    </h2>
                    <button
                      type="button"
                      onClick={() => onSelectSeries(effectiveSeries[0])}
                      className="text-xs font-semibold text-[#E50914] hover:text-white inline-flex items-center gap-0.5 py-1 transition-colors"
                    >
                      <span>See all</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-start gap-3 overflow-x-auto no-scrollbar pb-1">
                    {effectiveSeries.map((ser) => (
                      <PosterCard
                        key={ser.id}
                        title={ser.title}
                        posterUrl={ser.posterUrl}
                        year={ser.year}
                        durationOrSeasons={`${ser.seasons.length} Seasons`}
                        rating={ser.rating}
                        badgeText={`S${ser.seasons.length}`}
                        isTmdbTrending={ser.isTmdbTrending}
                        onClick={() => onSelectSeries(ser)}
                      />
                    ))}
                  </div>
                </section>
              )}

              {renderMovieRow('Hollywood Action', hollywoodMovies, 'Hollywood Action')}

              {inFeedAdSlot.type !== 'none' && (
                <NativeOrLocalAdSlot
                  adConfig={adConfig}
                  localAd={inFeedAdSlot.type === 'local' ? inFeedAdSlot.ad : null}
                  variant="in_feed"
                />
              )}

              {renderMovieRow('Nollywood', nollywoodMovies, 'Nollywood')}
              {renderMovieRow('Bollywood', bollywoodMovies, 'Bollywood')}
              {renderMovieRow('Kenyan Movies', kenyanMovies, 'Kenyan Movies')}
              {renderMovieRow('Action', actionGenreMovies)}
              {renderMovieRow('Comedy', comedyGenreMovies)}
              {renderMovieRow('Drama & Crime', dramaGenreMovies)}
            </div>
          ) : (
            <div className="space-y-6">
              {renderMovieRow(`${selectedCategory} Trending`, filteredMovies, selectedCategory)}
              <Top10Row
                title={`Top 10 ${selectedCategory}`}
                items={top10Movies.map((m) => ({
                  id: m.id,
                  title: m.title,
                  posterUrl: m.posterUrl,
                  year: m.year,
                  durationOrSeasons: m.durationLabel,
                  rating: m.rating,
                  isTmdbTrending: m.isTmdbTrending,
                }))}
                onSelect={(item) => {
                  const found = mergedWithTmdbMovies.find((m) => m.id === item.id);
                  if (found) onSelectMovieDetails(found);
                }}
              />
              {inFeedAdSlot.type !== 'none' && (
                <NativeOrLocalAdSlot
                  adConfig={adConfig}
                  localAd={inFeedAdSlot.type === 'local' ? inFeedAdSlot.ad : null}
                  variant="in_feed"
                />
              )}
            </div>
          )}
        </>
      )}

      {/* Banner Ad at bottom of Home page (never on video) */}
      <AdMobBannerSlot adConfig={adConfig} placement="home_bottom" />
    </div>
  );
};

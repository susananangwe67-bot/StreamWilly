import React from 'react';
import { Bell, ChevronRight, Info, Play, Search, User } from 'lucide-react';
import type {
  AdConfig,
  CategoryKey,
  ContinueWatchingEntry,
  LocalAd,
  MovieItem,
  SeriesItem,
} from '../types/streamwilly';
import { resolveInFeedAdSlot, resolveTopHomeAdSlot } from '../utils/adsEngine';
import { AdMobBannerSlot, NativeOrLocalAdSlot } from './AdMobWidgets';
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
  localAds: LocalAd[];
  adConfig: AdConfig;
  selectedCategory: CategoryKey;
  continueWatching: ContinueWatchingEntry | null;
  unreadNotificationCount: number;
  onSelectCategory: (cat: CategoryKey) => void;
  onOpenSearch: () => void;
  onOpenNotifications: () => void;
  onOpenProfile: () => void;
  onSelectMovie: (movie: MovieItem) => void;
  onSelectSeries: (series: SeriesItem, resumeEpisodeId?: string) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  movies,
  series,
  localAds,
  adConfig,
  selectedCategory,
  continueWatching,
  unreadNotificationCount,
  onSelectCategory,
  onOpenSearch,
  onOpenNotifications,
  onOpenProfile,
  onSelectMovie,
  onSelectSeries,
}) => {
  const filteredMovies =
    selectedCategory === 'All'
      ? movies
      : movies.filter((m) => m.category === selectedCategory);

  const heroMovie =
    filteredMovies.find((m) => m.frontPage) || filteredMovies[0] || movies[0];

  const trendingMovies = filteredMovies.filter((m) => m.trending);
  const hollywoodMovies = movies.filter((m) => m.category === 'Hollywood Action');
  const nollywoodMovies = movies.filter((m) => m.category === 'Nollywood');
  const bollywoodMovies = movies.filter((m) => m.category === 'Bollywood');
  const kenyanMovies = movies.filter((m) => m.category === 'Kenyan Movies');

  const topAdSlot = resolveTopHomeAdSlot(adConfig.adsEnabled, localAds);
  const inFeedAdSlot = resolveInFeedAdSlot(adConfig.adsEnabled, localAds);

  const resumeSeries = continueWatching
    ? series.find((s) => s.id === continueWatching.seriesId)
    : null;

  const renderMovieRow = (
    heading: string,
    items: MovieItem[],
    categoryTarget?: CategoryKey
  ) => {
    if (items.length === 0) return null;
    return (
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base sm:text-lg font-bold text-white tracking-tight">
            {heading}
          </h2>
          <button
            type="button"
            onClick={() =>
              categoryTarget ? onSelectCategory(categoryTarget) : onOpenSearch()
            }
            className="text-xs font-medium text-neutral-400 hover:text-white inline-flex items-center gap-0.5 py-1 transition-colors"
          >
            <span>See all</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="flex items-start gap-3 overflow-x-auto no-scrollbar pb-1">
          {items.map((movie) => (
            <PosterCard
              key={movie.id}
              title={movie.title}
              posterUrl={movie.posterUrl}
              year={movie.year}
              durationOrSeasons={movie.durationLabel}
              onClick={() => onSelectMovie(movie)}
            />
          ))}
        </div>
      </section>
    );
  };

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
            className="min-h-[44px] min-w-[44px] rounded-full hover:bg-white/10 flex items-center justify-center text-white transition-colors"
          >
            <Search className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="Open notifications"
            className="relative min-h-[44px] min-w-[44px] rounded-full hover:bg-white/10 flex items-center justify-center text-white transition-colors"
          >
            <Bell className="w-5 h-5" />
            {unreadNotificationCount > 0 && (
              <span
                aria-label={`${unreadNotificationCount} unread notifications`}
                className="absolute top-2.5 right-2.5 w-2.5 h-2.5 rounded-full bg-[#E50914] ring-2 ring-[#0A0A0A]"
              />
            )}
          </button>
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Open profile and settings"
            className="min-h-[44px] min-w-[44px] rounded-full hover:bg-white/10 flex items-center justify-center text-white transition-colors"
          >
            <span className="w-8 h-8 rounded-full bg-white/10 border border-white/25 flex items-center justify-center">
              <User className="w-4 h-4" />
            </span>
          </button>
        </div>
      </header>

      {/* Greeting & Search Bar */}
      <section className="space-y-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#E50914]">
            Good Evening
          </p>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-white mt-0.5">
            What do you want to watch today?
          </h1>
        </div>

        <button
          type="button"
          onClick={onOpenSearch}
          className="w-full min-h-[46px] rounded-full bg-[#1C1C1E] border border-white/10 hover:border-white/20 px-4 flex items-center gap-3 text-left transition-colors"
        >
          <Search className="w-4 h-4 text-neutral-400 shrink-0" />
          <span className="text-sm text-neutral-400">Search movies, series...</span>
        </button>
      </section>

      {/* Category Filter Pills */}
      <nav aria-label="Movie categories" className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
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

      {/* Top Local Ads Slot (or AdMob Native fallback) */}
      {topAdSlot.type !== 'none' && (
        <NativeOrLocalAdSlot
          adConfig={adConfig}
          localAd={topAdSlot.type === 'local' ? topAdSlot.ad : null}
          variant="top_home"
        />
      )}

      {/* Hero Featured Banner */}
      {heroMovie && (
        <section
          aria-label={`Featured: ${heroMovie.title}`}
          className="relative w-full rounded-2xl overflow-hidden bg-[#141414] border border-white/10"
        >
          <div className="relative h-[220px] sm:h-[300px] lg:h-[360px] w-full">
            <img
              src={heroMovie.backdropUrl}
              alt={heroMovie.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-black/45 to-black/15" />

            <div className="absolute inset-x-4 bottom-4 sm:inset-x-6 sm:bottom-6 space-y-2.5 max-w-xl">
              <h2 className="font-display text-2xl sm:text-4xl font-extrabold uppercase tracking-tight text-white">
                {heroMovie.title}
              </h2>
              <p className="text-xs sm:text-sm text-neutral-200 font-medium tabular-nums">
                Now Streaming · {heroMovie.genres.join(' · ')} · {heroMovie.year} ·{' '}
                {heroMovie.durationLabel}
              </p>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => onSelectMovie(heroMovie)}
                  className="min-h-[44px] px-6 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Play</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectMovie(heroMovie)}
                  className="min-h-[44px] px-5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-sm text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Info className="w-4 h-4" />
                  <span>More Info</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Continue Watching Bar if user has saved progress */}
      {resumeSeries && continueWatching && (
        <section className="rounded-2xl bg-[#141414] border border-white/10 p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#E50914]">
              Continue Watching
            </p>
            <p className="text-sm font-bold text-white truncate">
              {resumeSeries.title} · S{continueWatching.seasonNumber} E
              {continueWatching.episodeNumber}: {continueWatching.episodeTitle}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onSelectSeries(resumeSeries, continueWatching.episodeId)
            }
            className="shrink-0 min-h-[40px] px-4 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Resume</span>
          </button>
        </section>
      )}

      {/* Rows */}
      {selectedCategory === 'All' ? (
        <div className="space-y-6">
          {renderMovieRow('Trending Now', trendingMovies)}

          {series.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base sm:text-lg font-bold text-white tracking-tight">
                  Featured Series
                </h2>
                <button
                  type="button"
                  onClick={() => onSelectSeries(series[0])}
                  className="text-xs font-medium text-neutral-400 hover:text-white inline-flex items-center gap-0.5 py-1 transition-colors"
                >
                  <span>Explore</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-start gap-3 overflow-x-auto no-scrollbar pb-1">
                {series.map((ser) => (
                  <PosterCard
                    key={ser.id}
                    title={ser.title}
                    posterUrl={ser.posterUrl}
                    year={ser.year}
                    durationOrSeasons={`${ser.seasons.length} Seasons`}
                    badgeText="Series"
                    onClick={() => onSelectSeries(ser)}
                  />
                ))}
              </div>
            </section>
          )}

          {renderMovieRow('Hollywood Hits', hollywoodMovies, 'Hollywood Action')}

          {/* Native Ad inside Home feed between rows */}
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
        </div>
      ) : (
        <div className="space-y-6">
          {renderMovieRow(`${selectedCategory}`, filteredMovies, selectedCategory)}
          {inFeedAdSlot.type !== 'none' && (
            <NativeOrLocalAdSlot
              adConfig={adConfig}
              localAd={inFeedAdSlot.type === 'local' ? inFeedAdSlot.ad : null}
              variant="in_feed"
            />
          )}
        </div>
      )}

      {/* Banner Ad at bottom of Home page (never on video) */}
      <AdMobBannerSlot adConfig={adConfig} placement="home_bottom" />
    </div>
  );
};

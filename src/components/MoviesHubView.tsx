import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, Search, SlidersHorizontal, User } from 'lucide-react';
import type {
  CategoryKey,
  HeroBannerConfig,
  LocalAd,
  MovieItem,
  WatchProgressItem,
} from '../types/streamwilly';
import {
  ContinueWatchingRow,
  HeroBannerCarousel,
  LegendaryEmptyState,
  Top10Row,
} from './NetflixUiParts';
import { PosterCard } from './PosterCard';
import {
  applyFrontPageOverridesToMovies,
  resolveFrontPageHeroSlides,
} from '../utils/frontPageSelection';

interface MoviesHubViewProps {
  movies: MovieItem[];
  tmdbTrendingMovies?: MovieItem[];
  heroBanner?: HeroBannerConfig;
  localAds?: LocalAd[];
  frontPageIds?: string[];
  frontPageOverrides?: Record<string, boolean>;
  selectedCategory: CategoryKey;
  watchProgress: WatchProgressItem[];
  myListIds: string[];
  onSelectCategory: (cat: CategoryKey) => void;
  onOpenSearch: () => void;
  onOpenProfile: () => void;
  onOpenFunZone: () => void;
  onSelectMovieDetails: (movie: MovieItem) => void;
  onPlayMovie: (movie: MovieItem, startSeconds?: number) => void;
  onToggleMyList: (movieId: string) => void;
  onResumeProgress: (item: WatchProgressItem) => void;
  onRemoveProgress: (item: WatchProgressItem) => void;
  onRequestMovie: (title?: string) => void;
  onBrowseTrendingTmdb: () => void;
}

const CATEGORIES: CategoryKey[] = [
  'All',
  'Hollywood Action',
  'Nollywood',
  'Bollywood',
  'Kenyan Movies',
];

const PAGE_SIZE = 20;

export const MoviesHubView: React.FC<MoviesHubViewProps> = ({
  movies,
  tmdbTrendingMovies = [],
  heroBanner,
  localAds = [],
  frontPageIds = [],
  frontPageOverrides = {},
  selectedCategory,
  watchProgress,
  myListIds,
  onSelectCategory,
  onOpenSearch,
  onOpenProfile,
  onOpenFunZone,
  onSelectMovieDetails,
  onPlayMovie,
  onToggleMyList,
  onResumeProgress,
  onRemoveProgress,
  onRequestMovie,
  onBrowseTrendingTmdb,
}) => {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  const effectiveMovies = applyFrontPageOverridesToMovies(
    [
      ...movies,
      ...tmdbTrendingMovies.filter(
        (tm) => !movies.some((m) => m.title.toLowerCase() === tm.title.toLowerCase())
      ),
    ],
    frontPageOverrides,
    frontPageIds
  );

  const visibleMovies =
    selectedCategory === 'All'
      ? effectiveMovies
      : effectiveMovies.filter((m) => m.category === selectedCategory);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [selectedCategory, visibleMovies.length]);

  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    if (visibleCount >= visibleMovies.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleCount((c) => Math.min(visibleMovies.length, c + PAGE_SIZE));
        }
      },
      { rootMargin: '240px 0px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [visibleCount, visibleMovies.length]);

  const movieContinueItems = watchProgress.filter((w) => w.itemType === 'movie');

  const heroSlides = useMemo(
    () =>
      resolveFrontPageHeroSlides({
        allMovies: effectiveMovies,
        allSeries: [],
        filteredMovies: visibleMovies,
        filteredSeries: [],
        localAds,
        heroBanner,
        frontPageIds,
        frontPageOverrides,
        selectedFilter: selectedCategory === 'All' ? 'Movies' : selectedCategory,
      }),
    [
      effectiveMovies,
      visibleMovies,
      localAds,
      heroBanner,
      frontPageIds,
      frontPageOverrides,
      selectedCategory,
    ]
  );

  const trendingMovies = visibleMovies.filter((m) => m.trending || m.isTmdbTrending);
  const top10Movies = [...visibleMovies]
    .sort((a, b) => b.views - a.views)
    .slice(0, 10);
  const newReleases = [...visibleMovies].sort((a, b) => b.year - a.year).slice(0, 12);
  const trendingSorted = [...visibleMovies].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 12);

  const hollywoodMovies = effectiveMovies.filter((m) => m.category === 'Hollywood Action');
  const nollywoodMovies = effectiveMovies.filter((m) => m.category === 'Nollywood');
  const bollywoodMovies = effectiveMovies.filter((m) => m.category === 'Bollywood');
  const kenyanMovies = effectiveMovies.filter((m) => m.category === 'Kenyan Movies');

  const paginatedMovies = visibleMovies.slice(0, visibleCount);
  const hasMore = visibleCount < visibleMovies.length;

  const renderMovieRow = (
    heading: string,
    items: MovieItem[],
    categoryTarget?: CategoryKey
  ) => {
    if (items.length === 0) return null;
    return (
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-[19px] sm:text-xl font-bold text-white tracking-tight">
            {heading}
          </h2>
          <button
            type="button"
            onClick={() =>
              categoryTarget ? onSelectCategory(categoryTarget) : onOpenSearch()
            }
            className="text-[15px] font-semibold text-[#E50914] hover:text-white inline-flex items-center gap-0.5 py-1 transition-colors"
          >
            <span>See all</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <div className="flex items-start gap-3 overflow-x-auto no-scrollbar pb-1">
          {items.map((movie) => (
            <PosterCard
              key={`${heading}-${movie.id}`}
              title={movie.title}
              posterUrl={movie.posterUrl}
              year={movie.year}
              durationOrSeasons={
                movie.type === 'series' && movie.numberOfSeasons
                  ? `${movie.numberOfSeasons} Season${movie.numberOfSeasons === 1 ? '' : 's'}`
                  : movie.durationLabel
              }
              isSeries={movie.type === 'series'}
              genre={movie.genres[0] || movie.category}
              onClick={() => onSelectMovieDetails(movie)}
            />
          ))}
        </div>
      </section>
    );
  };

  return (
    <div className="w-full px-3 sm:px-5 pt-3 pb-24 space-y-5">
      {/* Top Search Bar & Profile Trigger */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenSearch}
          className="flex-1 min-h-[48px] rounded-xl bg-[#1A1A1D] border border-white/10 hover:border-white/25 px-4 flex items-center justify-between gap-2 text-left transition-colors"
        >
          <span className="flex items-center gap-2.5 text-neutral-400 text-[15px] truncate">
            <Search className="w-4 h-4 shrink-0" />
            <span className="truncate">Search movies, genres, actors...</span>
          </span>
          <SlidersHorizontal className="w-4 h-4 text-neutral-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={onOpenProfile}
          aria-label="Open profile"
          className="min-h-[48px] min-w-[48px] rounded-full hover:bg-white/10 flex items-center justify-center text-white shrink-0"
        >
          <span className="w-9 h-9 rounded-full bg-white/10 border border-white/25 flex items-center justify-center">
            <User className="w-4 h-4" />
          </span>
        </button>
      </div>

      {/* Category Pills */}
      <nav
        aria-label="Movies category filter"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar"
      >
        {CATEGORIES.map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => onSelectCategory(category)}
            className={`min-h-[44px] py-2.5 px-4 rounded-xl text-[15px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
              selectedCategory === category
                ? 'bg-[#E50914] text-white'
                : 'bg-[#1C1C1E] text-neutral-300 hover:bg-[#262629]'
            }`}
          >
            {category}
          </button>
        ))}
      </nav>

      {/* Branding Title */}
      <div className="flex items-center justify-between">
        <div className="font-display text-2xl font-extrabold tracking-tight text-white select-none text-left">
          Stream<span className="text-[#E50914]">Willy</span>{' '}
          <span className="text-[15px] font-semibold text-neutral-400 ml-1">Movies</span>
        </div>
      </div>

      {visibleMovies.length === 0 ? (
        <LegendaryEmptyState
          onRequestMovie={onRequestMovie}
          onExploreFunZone={onOpenFunZone}
          onBrowseTrendingTmdb={onBrowseTrendingTmdb}
        />
      ) : (
        <div className="space-y-6">
          <HeroBannerCarousel
            slides={heroSlides}
            intervalSeconds={heroBanner?.intervalSeconds ?? 7}
            myListIds={myListIds}
            onPlay={(slide) => {
              if (slide.itemType === 'ad') return;
              const found = effectiveMovies.find((m) => m.id === slide.id);
              if (found) onPlayMovie(found);
            }}
            onToggleMyList={(slide) => {
              if (slide.itemType === 'ad') return;
              onToggleMyList(slide.id);
            }}
            onInfo={(slide) => {
              if (slide.itemType === 'ad') return;
              const found = effectiveMovies.find((m) => m.id === slide.id);
              if (found) onSelectMovieDetails(found);
            }}
            onRequestMovie={onRequestMovie}
          />

          <ContinueWatchingRow
            items={movieContinueItems}
            onResume={onResumeProgress}
            onRemove={onRemoveProgress}
          />

          {selectedCategory === 'All' ? (
            <>
              {renderMovieRow('Hollywood Action', hollywoodMovies, 'Hollywood Action')}
              {renderMovieRow('Nollywood', nollywoodMovies, 'Nollywood')}
              {renderMovieRow('Bollywood', bollywoodMovies, 'Bollywood')}
              {renderMovieRow('Kenyan Movies', kenyanMovies, 'Kenyan Movies')}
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
                  const found = effectiveMovies.find((m) => m.id === item.id);
                  if (found) onSelectMovieDetails(found);
                }}
                onSeeAll={onOpenSearch}
              />
              {renderMovieRow('New Releases', newReleases)}
              {renderMovieRow('Trending Now', trendingSorted)}
            </>
          ) : null}

          <section className="space-y-3">
            <h2 className="font-display text-[19px] sm:text-xl font-bold text-white tracking-tight">
              {selectedCategory === 'All'
                ? `All Movies (${visibleMovies.length})`
                : `${selectedCategory} (${visibleMovies.length})`}
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
              {paginatedMovies.map((movie) => (
                <PosterCard
                  key={`hub-grid-${movie.id}`}
                  title={movie.title}
                  posterUrl={movie.posterUrl}
                  year={movie.year}
                  durationOrSeasons={movie.durationLabel}
                  rating={movie.rating}
                  genre={movie.genres[0] || movie.category}
                  onClick={() => onSelectMovieDetails(movie)}
                  className="!w-full"
                />
              ))}
            </div>
            {hasMore && (
              <div ref={loadMoreRef} className="pt-2 flex justify-center">
                <button
                  type="button"
                  onClick={() =>
                    setVisibleCount((c) => Math.min(visibleMovies.length, c + PAGE_SIZE))
                  }
                  className="min-h-[48px] py-3.5 px-6 rounded-xl bg-[#1C1C1E] hover:bg-[#262629] border border-white/15 text-white text-[16px] font-bold"
                >
                  Load More Movies
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};

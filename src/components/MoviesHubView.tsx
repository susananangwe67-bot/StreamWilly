import React from 'react';
import { ChevronRight, Search, SlidersHorizontal, User } from 'lucide-react';
import type { CategoryKey, MovieItem, WatchProgressItem } from '../types/streamwilly';
import {
  ContinueWatchingRow,
  HeroBannerCarousel,
  LegendaryEmptyState,
  Top10Row,
  type HeroSlideItem,
} from './NetflixUiParts';
import { PosterCard } from './PosterCard';

interface MoviesHubViewProps {
  movies: MovieItem[];
  tmdbTrendingMovies?: MovieItem[];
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
  onSecretLogoTap?: () => void;
}

const CATEGORIES: CategoryKey[] = [
  'All',
  'Hollywood Action',
  'Nollywood',
  'Bollywood',
  'Kenyan Movies',
];

export const MoviesHubView: React.FC<MoviesHubViewProps> = ({
  movies,
  tmdbTrendingMovies = [],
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
  onSecretLogoTap,
}) => {
  const effectiveMovies = [
    ...movies,
    ...tmdbTrendingMovies.filter(
      (tm) => !movies.some((m) => m.title.toLowerCase() === tm.title.toLowerCase())
    ),
  ];

  const visibleMovies =
    selectedCategory === 'All'
      ? effectiveMovies
      : effectiveMovies.filter((m) => m.category === selectedCategory);

  const movieContinueItems = watchProgress.filter((w) => w.itemType === 'movie');

  const heroPool = visibleMovies.filter((m) => m.frontPage).slice(0, 5);
  const heroMovies = heroPool.length > 0 ? heroPool : visibleMovies.slice(0, 5);

  const heroSlides: HeroSlideItem[] = heroMovies.map((m) => ({
    id: m.id,
    itemType: 'movie',
    title: m.title,
    backdropUrl: m.backdropUrl || m.posterUrl,
    posterUrl: m.posterUrl,
    rating: m.rating,
    year: m.year,
    genres: m.genres,
    durationOrSeasons: m.durationLabel,
    description: m.description,
    isTmdbTrending: m.isTmdbTrending,
  }));

  const trendingMovies = visibleMovies.filter((m) => m.trending || m.isTmdbTrending);
  const top10Movies = [...visibleMovies]
    .sort((a, b) => b.views - a.views)
    .slice(0, 10);
  const newReleases = [...visibleMovies].sort((a, b) => b.year - a.year).slice(0, 12);
  const topRated = [...visibleMovies].sort((a, b) => b.rating - a.rating).slice(0, 12);

  const hollywoodMovies = effectiveMovies.filter((m) => m.category === 'Hollywood Action');
  const nollywoodMovies = effectiveMovies.filter((m) => m.category === 'Nollywood');
  const bollywoodMovies = effectiveMovies.filter((m) => m.category === 'Bollywood');
  const kenyanMovies = effectiveMovies.filter((m) => m.category === 'Kenyan Movies');
  const actionMovies = visibleMovies.filter((m) =>
    m.genres.some((g) => /action|adventure/i.test(g))
  );
  const comedyMovies = visibleMovies.filter((m) =>
    m.genres.some((g) => /comedy/i.test(g))
  );
  const dramaMovies = visibleMovies.filter((m) =>
    m.genres.some((g) => /drama|crime|thriller/i.test(g))
  );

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
              genre={movie.genres[0] || movie.category}
              onClick={() => onSelectMovieDetails(movie)}
            />
          ))}
        </div>
      </section>
    );
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 pt-3 pb-24 space-y-5">
      {/* Top Search Bar & Profile Trigger */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenSearch}
          className="flex-1 min-h-[44px] rounded-xl bg-[#1A1A1D] border border-white/10 hover:border-white/25 px-3.5 flex items-center justify-between gap-2 text-left transition-colors"
        >
          <span className="flex items-center gap-2.5 text-neutral-400 text-xs sm:text-sm truncate">
            <Search className="w-4 h-4 shrink-0" />
            <span className="truncate">Search movies, genres, actors...</span>
          </span>
          <SlidersHorizontal className="w-4 h-4 text-neutral-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={onOpenProfile}
          aria-label="Open profile"
          className="min-h-[44px] min-w-[44px] rounded-full hover:bg-white/10 flex items-center justify-center text-white shrink-0"
        >
          <span className="w-8 h-8 rounded-full bg-white/10 border border-white/25 flex items-center justify-center">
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
            className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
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
        <button
          type="button"
          onClick={onSecretLogoTap}
          aria-label="StreamWilly"
          className="font-display text-2xl font-extrabold tracking-tight text-white select-none text-left focus:outline-none"
        >
          Stream<span className="text-[#E50914]">Willy</span>{' '}
          <span className="text-sm font-semibold text-neutral-400 ml-1">Movies</span>
        </button>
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
            myListIds={myListIds}
            onPlay={(slide) => {
              const found = effectiveMovies.find((m) => m.id === slide.id);
              if (found) onPlayMovie(found);
            }}
            onToggleMyList={(slide) => onToggleMyList(slide.id)}
            onInfo={(slide) => {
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
              {renderMovieRow('Top Rated', topRated)}
              {renderMovieRow('Action', actionMovies)}
              {renderMovieRow('Comedy', comedyMovies)}
              {renderMovieRow('Drama & Thriller', dramaMovies)}
            </>
          ) : (
            <>
              {renderMovieRow(`${selectedCategory} Trending`, trendingMovies, selectedCategory)}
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
                  const found = effectiveMovies.find((m) => m.id === item.id);
                  if (found) onSelectMovieDetails(found);
                }}
              />
              {renderMovieRow('New Releases', newReleases)}
              {renderMovieRow('Top Rated', topRated)}
            </>
          )}
        </div>
      )}
    </div>
  );
};

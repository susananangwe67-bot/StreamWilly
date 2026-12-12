import React from 'react';
import { Bell, ChevronRight, Search, User } from 'lucide-react';
import type {
  CategoryKey,
  HeroBannerConfig,
  SeriesItem,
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
  applyFrontPageOverridesToSeries,
  resolveFrontPageHeroSlides,
} from '../utils/frontPageSelection';

interface SeriesHubViewProps {
  series: SeriesItem[];
  tmdbTrendingSeries?: SeriesItem[];
  heroBanner?: HeroBannerConfig;
  frontPageIds?: string[];
  frontPageOverrides?: Record<string, boolean>;
  selectedCategory: CategoryKey;
  watchProgress: WatchProgressItem[];
  myListIds: string[];
  onSelectCategory: (cat: CategoryKey) => void;
  onOpenSearch: () => void;
  onOpenSoon: () => void;
  onOpenProfile: () => void;
  onOpenFunZone: () => void;
  onSelectSeries: (series: SeriesItem, resumeEpisodeId?: string) => void;
  onToggleMyList: (seriesId: string) => void;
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

export const SeriesHubView: React.FC<SeriesHubViewProps> = ({
  series,
  tmdbTrendingSeries = [],
  heroBanner,
  frontPageIds = [],
  frontPageOverrides = {},
  selectedCategory,
  watchProgress,
  myListIds,
  onSelectCategory,
  onOpenSearch,
  onOpenSoon,
  onOpenProfile,
  onOpenFunZone,
  onSelectSeries,
  onToggleMyList,
  onResumeProgress,
  onRemoveProgress,
  onRequestMovie,
  onBrowseTrendingTmdb,
}) => {
  const effectiveSeries = applyFrontPageOverridesToSeries(
    [
      ...series,
      ...tmdbTrendingSeries.filter(
        (ts) => !series.some((s) => s.title.toLowerCase() === ts.title.toLowerCase())
      ),
    ],
    frontPageOverrides,
    frontPageIds
  );

  const visibleSeries =
    selectedCategory === 'All'
      ? effectiveSeries
      : effectiveSeries.filter((s) => s.category === selectedCategory);

  const seriesContinueItems = watchProgress.filter((w) => w.itemType === 'series');

  const heroSlides = resolveFrontPageHeroSlides({
    allMovies: [],
    allSeries: effectiveSeries,
    filteredMovies: [],
    filteredSeries: visibleSeries,
    heroBanner,
    frontPageIds,
    frontPageOverrides,
    selectedFilter: selectedCategory === 'All' ? 'Series' : selectedCategory,
  });

  const trendingSeries = [...visibleSeries].sort((a, b) => b.views - a.views);
  const top10Series = [...visibleSeries].sort((a, b) => b.views - a.views).slice(0, 10);
  const newReleases = [...visibleSeries].sort((a, b) => b.year - a.year);
  const topRated = [...visibleSeries].sort((a, b) => b.rating - a.rating);

  const hollywoodSeries = effectiveSeries.filter((s) => s.category === 'Hollywood Action');
  const nollywoodSeries = effectiveSeries.filter((s) => s.category === 'Nollywood');
  const bollywoodSeries = effectiveSeries.filter((s) => s.category === 'Bollywood');
  const kenyanSeries = effectiveSeries.filter((s) => s.category === 'Kenyan Movies');

  const renderSeriesRow = (
    heading: string,
    items: SeriesItem[],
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
          {items.map((ser) => (
            <PosterCard
              key={`${heading}-${ser.id}`}
              title={ser.title}
              posterUrl={ser.posterUrl}
              year={ser.year}
              durationOrSeasons={`${ser.seasons.length} Season${ser.seasons.length === 1 ? '' : 's'}`}
              rating={ser.rating}
              genre={ser.genres[0] || ser.category}
              onClick={() => onSelectSeries(ser)}
            />
          ))}
        </div>
      </section>
    );
  };

  return (
    <div className="w-full px-3 sm:px-5 pt-3 pb-24 space-y-5">
      {/* Header */}
      <header className="flex items-center justify-between gap-3 h-12">
        <div className="flex items-center gap-2 select-none text-left">
          <span className="font-display text-2xl font-extrabold tracking-tight text-white">
            Stream<span className="text-[#E50914]">Willy</span>
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search series"
            className="min-h-[44px] min-w-[44px] rounded-full hover:bg-white/10 flex items-center justify-center text-white"
          >
            <Search className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onOpenSoon}
            aria-label="My List and Upcoming"
            className="min-h-[44px] min-w-[44px] rounded-full hover:bg-white/10 flex items-center justify-center text-white"
          >
            <Bell className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Open profile"
            className="min-h-[44px] min-w-[44px] rounded-full hover:bg-white/10 flex items-center justify-center text-white"
          >
            <span className="w-9 h-9 rounded-full bg-white/10 border border-white/25 flex items-center justify-center">
              <User className="w-4 h-4" />
            </span>
          </button>
        </div>
      </header>

      {/* Category Pills */}
      <nav
        aria-label="Series category filter"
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

      {visibleSeries.length === 0 ? (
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
              const found = effectiveSeries.find((s) => s.id === slide.id);
              if (found) {
                const firstEp = found.seasons[0]?.episodes[0];
                onSelectSeries(found, firstEp?.id);
              }
            }}
            onToggleMyList={(slide) => {
              if (slide.itemType === 'ad') return;
              onToggleMyList(slide.id);
            }}
            onInfo={(slide) => {
              if (slide.itemType === 'ad') return;
              const found = effectiveSeries.find((s) => s.id === slide.id);
              if (found) onSelectSeries(found);
            }}
            onRequestMovie={onRequestMovie}
          />

          <ContinueWatchingRow
            items={seriesContinueItems}
            onResume={onResumeProgress}
            onRemove={onRemoveProgress}
          />

          {selectedCategory === 'All' ? (
            <>
              {renderSeriesRow('Trending Series 🔥', trendingSeries)}
              <Top10Row
                title="Top 10 Series"
                items={top10Series.map((s) => ({
                  id: s.id,
                  title: s.title,
                  posterUrl: s.posterUrl,
                  year: s.year,
                  durationOrSeasons: `${s.seasons.length} Seasons`,
                  rating: s.rating,
                  isTmdbTrending: s.isTmdbTrending,
                }))}
                onSelect={(item) => {
                  const found = effectiveSeries.find((s) => s.id === item.id);
                  if (found) onSelectSeries(found);
                }}
                onSeeAll={onOpenSearch}
              />
              {renderSeriesRow('New Releases', newReleases)}
              {renderSeriesRow('Top Rated', topRated)}
              {renderSeriesRow('Hollywood Action Series', hollywoodSeries, 'Hollywood Action')}
              {renderSeriesRow('Nollywood Series', nollywoodSeries, 'Nollywood')}
              {renderSeriesRow('Kenyan Series', kenyanSeries, 'Kenyan Movies')}
              {renderSeriesRow('Bollywood Series', bollywoodSeries, 'Bollywood')}
            </>
          ) : null}

          <section className="space-y-3">
            <h2 className="font-display text-[19px] sm:text-xl font-bold text-white tracking-tight">
              {selectedCategory === 'All'
                ? `All Series (${visibleSeries.length})`
                : `${selectedCategory} Series (${visibleSeries.length})`}
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
              {visibleSeries.map((ser) => (
                <PosterCard
                  key={`series-grid-${ser.id}`}
                  title={ser.title}
                  posterUrl={ser.posterUrl}
                  year={ser.year}
                  durationOrSeasons={`${ser.seasons.length} Season${ser.seasons.length === 1 ? '' : 's'}`}
                  rating={ser.rating}
                  genre={ser.genres[0] || ser.category}
                  onClick={() => onSelectSeries(ser)}
                  className="!w-full"
                />
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};

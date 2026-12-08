import React from 'react';
import { Bell, ChevronRight, Search, User } from 'lucide-react';
import type { CategoryKey, SeriesItem, WatchProgressItem } from '../types/streamwilly';
import {
  ContinueWatchingRow,
  HeroBannerCarousel,
  LegendaryEmptyState,
  Top10Row,
  type HeroSlideItem,
} from './NetflixUiParts';
import { PosterCard } from './PosterCard';

interface SeriesHubViewProps {
  series: SeriesItem[];
  tmdbTrendingSeries?: SeriesItem[];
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
  onSecretLogoTap?: () => void;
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
  onSecretLogoTap,
}) => {
  const effectiveSeries = [
    ...series,
    ...tmdbTrendingSeries.filter(
      (ts) => !series.some((s) => s.title.toLowerCase() === ts.title.toLowerCase())
    ),
  ];

  const visibleSeries =
    selectedCategory === 'All'
      ? effectiveSeries
      : effectiveSeries.filter((s) => s.category === selectedCategory);

  const seriesContinueItems = watchProgress.filter((w) => w.itemType === 'series');

  const heroPool = visibleSeries.filter((s) => s.frontPage).slice(0, 5);
  const heroSeries = heroPool.length > 0 ? heroPool : visibleSeries.slice(0, 5);

  const heroSlides: HeroSlideItem[] = heroSeries.map((s) => ({
    id: s.id,
    itemType: 'series',
    title: s.title,
    backdropUrl: s.backdropUrl || s.posterUrl,
    posterUrl: s.posterUrl,
    rating: s.rating,
    year: s.year,
    genres: s.genres,
    durationOrSeasons: `${s.seasons.length} Seasons`,
    description: s.description,
    isTmdbTrending: s.isTmdbTrending,
  }));

  const trendingSeries = [...visibleSeries].sort((a, b) => b.views - a.views);
  const top10Series = [...visibleSeries].sort((a, b) => b.views - a.views).slice(0, 10);
  const newReleases = [...visibleSeries].sort((a, b) => b.year - a.year);
  const topRated = [...visibleSeries].sort((a, b) => b.rating - a.rating);

  const hollywoodSeries = effectiveSeries.filter((s) => s.category === 'Hollywood Action');
  const nollywoodSeries = effectiveSeries.filter((s) => s.category === 'Nollywood');
  const bollywoodSeries = effectiveSeries.filter((s) => s.category === 'Bollywood');
  const kenyanSeries = effectiveSeries.filter((s) => s.category === 'Kenyan Movies');
  const actionDramaSeries = visibleSeries.filter((s) =>
    s.genres.some((g) => /action|drama|thriller|crime/i.test(g))
  );

  const renderSeriesRow = (
    heading: string,
    items: SeriesItem[],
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
    <div className="w-full max-w-7xl mx-auto px-4 pt-3 pb-24 space-y-5">
      {/* Header */}
      <header className="flex items-center justify-between gap-3 h-12">
        <button
          type="button"
          onClick={onSecretLogoTap}
          aria-label="StreamWilly"
          className="flex items-center gap-2 select-none text-left focus:outline-none"
        >
          <span className="font-display text-2xl font-extrabold tracking-tight text-white">
            Stream<span className="text-[#E50914]">Willy</span>
          </span>
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search series"
            className="min-h-[42px] min-w-[42px] rounded-full hover:bg-white/10 flex items-center justify-center text-white"
          >
            <Search className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onOpenSoon}
            aria-label="My List and Upcoming"
            className="min-h-[42px] min-w-[42px] rounded-full hover:bg-white/10 flex items-center justify-center text-white"
          >
            <Bell className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Open profile"
            className="min-h-[42px] min-w-[42px] rounded-full hover:bg-white/10 flex items-center justify-center text-white"
          >
            <span className="w-8 h-8 rounded-full bg-white/10 border border-white/25 flex items-center justify-center">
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
            myListIds={myListIds}
            onPlay={(slide) => {
              const found = effectiveSeries.find((s) => s.id === slide.id);
              if (found) {
                const firstEp = found.seasons[0]?.episodes[0];
                onSelectSeries(found, firstEp?.id);
              }
            }}
            onToggleMyList={(slide) => onToggleMyList(slide.id)}
            onInfo={(slide) => {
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
              {renderSeriesRow('Action & Drama', actionDramaSeries)}
            </>
          ) : (
            <>
              {renderSeriesRow(`${selectedCategory} Series`, visibleSeries, selectedCategory)}
              <Top10Row
                title={`Top 10 ${selectedCategory} Series`}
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
              />
            </>
          )}
        </div>
      )}
    </div>
  );
};

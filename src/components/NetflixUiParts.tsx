import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronRight,
  Film,
  Flame,
  Info,
  Play,
  Plus,
  Send,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import type { WatchProgressItem } from '../types/streamwilly';
import {
  getFallbackPosterForCategory,
  resolvePosterUrl,
} from '../utils/posterFallback';
import { formatTimecode } from '../utils/youtubeFilter';

export interface HeroSlideItem {
  id: string;
  itemType: 'movie' | 'series';
  title: string;
  backdropUrl: string;
  posterUrl: string;
  rating: number;
  year: number;
  genres: string[];
  durationOrSeasons: string;
  description: string;
  isTmdbTrending?: boolean;
}

interface HeroBannerCarouselProps {
  slides: HeroSlideItem[];
  myListIds: string[];
  onPlay: (slide: HeroSlideItem) => void;
  onToggleMyList: (slide: HeroSlideItem) => void;
  onInfo: (slide: HeroSlideItem) => void;
  onRequestMovie: (title?: string) => void;
}

export const HeroBannerCarousel: React.FC<HeroBannerCarouselProps> = ({
  slides,
  myListIds,
  onPlay,
  onToggleMyList,
  onInfo,
  onRequestMovie,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [slides.length]);

  useEffect(() => {
    if (activeIndex >= slides.length) {
      setActiveIndex(0);
    }
  }, [activeIndex, slides.length]);

  if (slides.length === 0) {
    return (
      <section className="relative rounded-2xl overflow-hidden bg-gradient-to-br from-[#1C0B0E] via-[#121214] to-black border border-white/10 p-6 sm:p-8 min-h-[260px] flex flex-col justify-end">
        <div className="space-y-3 max-w-xl">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#E50914]/20 border border-[#E50914]/40 text-[11px] font-bold uppercase tracking-wider text-[#E50914]">
            <Sparkles className="w-3.5 h-3.5" />
            Coming Soon
          </span>
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-white tracking-tight uppercase">
            New Cinema Drops Soon
          </h1>
          <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed">
            Our catalog is gearing up with fresh movies & series. Request any movie or series you want added next!
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => onRequestMovie()}
              className="min-h-[44px] px-5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-sm font-bold inline-flex items-center gap-2 transition-colors shadow-lg"
            >
              <Send className="w-4 h-4" />
              <span>Request a Movie</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  const slide = slides[activeIndex] || slides[0];
  const inMyList = myListIds.includes(slide.id);

  return (
    <section
      data-testid="hero-banner-carousel"
      className="relative rounded-2xl overflow-hidden bg-[#121214] border border-white/10 shadow-2xl min-h-[340px] sm:min-h-[420px] flex flex-col justify-end"
    >
      <img
        src={resolvePosterUrl(slide.backdropUrl || slide.posterUrl)}
        alt={slide.title}
        referrerPolicy="no-referrer"
        onError={(ev) => {
          const fb = getFallbackPosterForCategory();
          if (ev.currentTarget.getAttribute('src') !== fb) {
            ev.currentTarget.src = fb;
          }
        }}
        className="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-500"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-black/60 to-black/20" />
      <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/30 to-transparent" />

      {/* Top Indicator Row */}
      <div className="absolute top-3.5 left-4 right-4 flex items-center justify-between gap-2 z-10">
        <span className="px-2.5 py-1 rounded bg-[#E50914] text-[10px] font-extrabold uppercase tracking-wider text-white shadow">
          {slide.isTmdbTrending ? 'Trending' : 'Featured'}
        </span>

        {slides.length > 1 && (
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Featured titles">
            {slides.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={idx === activeIndex}
                aria-label={`Slide ${idx + 1}: ${s.title}`}
                onClick={() => setActiveIndex(idx)}
                className={`h-1.5 rounded-full transition-all ${
                  idx === activeIndex ? 'w-5 bg-[#E50914]' : 'w-1.5 bg-white/40 hover:bg-white/70'
                }`}
              />
            ))}
          </div>
        )}
      </div>

      {/* Hero Foreground Content */}
      <div className="relative z-10 p-4 sm:p-6 md:p-8 space-y-2.5 max-w-2xl">
        <h1 className="font-display text-2xl sm:text-4xl md:text-5xl font-extrabold text-white tracking-tight uppercase leading-[1.05] drop-shadow">
          {slide.title}
        </h1>

        <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-neutral-200 font-medium">
          <span className="inline-flex items-center gap-1 text-amber-400 font-bold tabular-nums">
            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
            {slide.rating.toFixed(1)}
          </span>
          <span className="text-neutral-400">·</span>
          <span className="tabular-nums">{slide.year}</span>
          {slide.genres.slice(0, 2).map((genre) => (
            <React.Fragment key={genre}>
              <span className="text-neutral-400">·</span>
              <span>{genre}</span>
            </React.Fragment>
          ))}
          <span className="text-neutral-400">·</span>
          <span>{slide.durationOrSeasons}</span>
        </div>

        <p className="text-xs sm:text-sm text-neutral-300 line-clamp-2 leading-relaxed max-w-xl">
          {slide.description}
        </p>

        <div className="pt-1.5 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onPlay(slide)}
            className="min-h-[44px] px-5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-sm font-bold inline-flex items-center gap-2 shadow-lg transition-transform active:scale-95"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Play</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleMyList(slide)}
            className="min-h-[44px] px-4 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
          >
            {inMyList ? (
              <>
                <Check className="w-4 h-4 text-emerald-400" />
                <span>In My List</span>
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                <span>My List</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onInfo(slide)}
            className="min-h-[44px] px-4 rounded-xl bg-black/55 hover:bg-black/80 backdrop-blur-md border border-white/15 text-neutral-100 text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <Info className="w-4 h-4" />
            <span>Info</span>
          </button>
        </div>
      </div>
    </section>
  );
};

interface ContinueWatchingRowProps {
  items: WatchProgressItem[];
  onResume: (item: WatchProgressItem) => void;
  onRemove: (item: WatchProgressItem) => void;
  onSeeAll?: () => void;
}

export const ContinueWatchingRow: React.FC<ContinueWatchingRowProps> = ({
  items,
  onResume,
  onRemove,
  onSeeAll,
}) => {
  if (items.length === 0) return null;

  return (
    <section className="space-y-3" data-testid="continue-watching-row">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-base sm:text-lg font-bold text-white tracking-tight">
          Continue Watching
        </h2>
        {onSeeAll && (
          <button
            type="button"
            onClick={onSeeAll}
            className="text-xs font-semibold text-[#E50914] hover:text-white inline-flex items-center gap-0.5 transition-colors"
          >
            <span>See all</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
        {items.map((item) => {
          const pct = Math.min(
            98,
            Math.max(4, Math.round((item.positionSeconds / Math.max(1, item.durationSeconds)) * 100))
          );
          const remainingMin = Math.max(
            1,
            Math.round((item.durationSeconds - item.positionSeconds) / 60)
          );
          const subLabel =
            item.itemType === 'series' && item.seasonNumber && item.episodeNumber
              ? `S${item.seasonNumber} · E${item.episodeNumber} · ${remainingMin}m left`
              : `${remainingMin}m left (${formatTimecode(item.positionSeconds)})`;

          return (
            <div
              key={item.id}
              className="group relative flex-shrink-0 w-[215px] sm:w-[248px] rounded-xl overflow-hidden bg-[#141416] border border-white/10"
            >
              <button
                type="button"
                onClick={() => onResume(item)}
                className="w-full text-left focus-visible:outline-2 focus-visible:outline-[#E50914]"
              >
                <div className="relative aspect-video w-full bg-black overflow-hidden">
                  <img
                    src={resolvePosterUrl(item.backdropUrl || item.posterUrl)}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    onError={(ev) => {
                      const fb = getFallbackPosterForCategory();
                      if (ev.currentTarget.getAttribute('src') !== fb) {
                        ev.currentTarget.src = fb;
                      }
                    }}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                  <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/75 border border-white/25 flex items-center justify-center text-white group-hover:bg-[#E50914] transition-colors">
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  </span>
                  <span className="absolute bottom-2 left-2.5 px-2 py-0.5 rounded bg-black/75 text-[10px] font-semibold text-white">
                    Resume
                  </span>
                </div>

                <div className="p-2.5 space-y-1">
                  <h3 className="font-display text-xs sm:text-sm font-bold text-white uppercase truncate">
                    {item.title}
                  </h3>
                  <p className="text-[11px] text-[#E50914] font-medium truncate tabular-nums">
                    {subLabel}
                  </p>
                </div>

                {/* Progress Bar */}
                <div className="h-1 w-full bg-white/15">
                  <div
                    className="h-full bg-[#E50914] transition-all"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRemove(item);
                }}
                aria-label={`Remove ${item.title} from Continue Watching`}
                className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/75 hover:bg-[#E50914] border border-white/20 text-white flex items-center justify-center transition-colors z-10"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
};

export interface RankedPosterItem {
  id: string;
  title: string;
  posterUrl: string;
  year: number;
  durationOrSeasons: string;
  rating?: number;
  isTmdbTrending?: boolean;
  badgeText?: string;
}

interface Top10RowProps {
  title: string;
  items: RankedPosterItem[];
  onSelect: (item: RankedPosterItem) => void;
  onSeeAll?: () => void;
}

export const Top10Row: React.FC<Top10RowProps> = ({
  title,
  items,
  onSelect,
  onSeeAll,
}) => {
  const topItems = items.slice(0, 10);
  if (topItems.length === 0) return null;

  return (
    <section className="space-y-3" data-testid="top-10-row">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-base sm:text-lg font-bold text-white tracking-tight">
          {title}
        </h2>
        {onSeeAll && (
          <button
            type="button"
            onClick={onSeeAll}
            className="text-xs font-semibold text-[#E50914] hover:text-white inline-flex items-center gap-0.5 transition-colors"
          >
            <span>See all</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="flex gap-4 overflow-x-auto no-scrollbar pb-1 pl-2">
        {topItems.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item)}
            aria-label={`#${idx + 1} ${item.title}`}
            className="group relative flex-shrink-0 flex items-end pl-6 sm:pl-8 text-left focus-visible:outline-2 focus-visible:outline-[#E50914]"
          >
            <span
              aria-hidden="true"
              className="font-display font-black text-[88px] sm:text-[106px] leading-[0.8] select-none absolute left-0 bottom-1 z-0 text-[#E50914]/35 group-hover:text-[#E50914]/65 transition-colors tabular-nums"
              style={{ WebkitTextStroke: '1.5px rgba(229,9,20,0.65)' }}
            >
              {idx + 1}
            </span>

            <div className="relative z-10 w-[114px] sm:w-[132px] aspect-[3/4] rounded-xl overflow-hidden bg-[#181818] border border-white/15 shadow-lg">
              <img
                src={resolvePosterUrl(item.posterUrl)}
                alt={item.title}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={(ev) => {
                  const fb = getFallbackPosterForCategory();
                  if (ev.currentTarget.getAttribute('src') !== fb) {
                    ev.currentTarget.src = fb;
                  }
                }}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
              />
              <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black via-black/75 to-transparent" />
              <div className="absolute inset-x-2 bottom-2">
                <h3 className="font-display text-xs font-bold text-white uppercase line-clamp-2 leading-tight">
                  {item.title}
                </h3>
                <p className="text-[10px] text-neutral-300 mt-0.5 truncate tabular-nums">
                  {item.year} · {item.durationOrSeasons}
                </p>
              </div>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
};

interface LegendaryEmptyStateProps {
  onRequestMovie: (title?: string) => void;
  onExploreFunZone: () => void;
  onBrowseTrendingTmdb: () => void;
  tmdbLoading?: boolean;
}

export const LegendaryEmptyState: React.FC<LegendaryEmptyStateProps> = ({
  onRequestMovie,
  onExploreFunZone,
  onBrowseTrendingTmdb,
  tmdbLoading = false,
}) => {
  const [quickTitle, setQuickTitle] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onRequestMovie(quickTitle.trim() || undefined);
    setQuickTitle('');
  };

  return (
    <section
      data-testid="legendary-empty-state"
      className="rounded-3xl bg-gradient-to-b from-[#17090B] via-[#111114] to-[#0A0A0A] border border-white/10 p-6 sm:p-10 text-center space-y-6 my-4"
    >
      <div className="mx-auto w-16 h-16 rounded-2xl bg-[#E50914] flex items-center justify-center shadow-2xl animate-bounce">
        <span className="font-display font-black text-3xl text-white">S</span>
      </div>

      <div className="space-y-2 max-w-md mx-auto">
        <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
          New Movies Dropping Soon
        </h2>
        <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
          Fresh full features and binge-worthy series are arriving shortly. Request any title, explore vertical trailers in FunZone, or browse live TMDB trending titles.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="max-w-md mx-auto flex flex-col sm:flex-row gap-2"
      >
        <input
          type="text"
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder="Type a movie or series to request..."
          aria-label="Movie or series request title"
          className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#1A1A1E] border border-white/15 focus:border-[#E50914] focus:outline-none text-sm text-white"
        />
        <button
          type="submit"
          className="min-h-[44px] px-5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
        >
          <Send className="w-4 h-4" />
          <span>Request Movie</span>
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
        <button
          type="button"
          onClick={onExploreFunZone}
          className="min-h-[44px] px-5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
        >
          <Flame className="w-4 h-4 text-[#E50914]" />
          <span>Explore FunZone</span>
        </button>

        <button
          type="button"
          disabled={tmdbLoading}
          onClick={onBrowseTrendingTmdb}
          className="min-h-[44px] px-5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-200 text-sm font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-60"
        >
          <Film className="w-4 h-4" />
          <span>{tmdbLoading ? 'Loading Trending...' : 'Browse Trending'}</span>
        </button>
      </div>
    </section>
  );
};

export const CatalogSkeleton: React.FC = () => {
  return (
    <div className="max-w-6xl mx-auto px-4 pt-4 pb-24 space-y-6" aria-busy="true">
      {/* Header shimmer */}
      <div className="flex items-center justify-between">
        <div className="h-8 w-36 rounded-lg skeleton-shimmer" />
        <div className="flex gap-2">
          <div className="h-9 w-9 rounded-full skeleton-shimmer" />
          <div className="h-9 w-9 rounded-full skeleton-shimmer" />
        </div>
      </div>

      {/* Hero banner shimmer */}
      <div className="h-[340px] sm:h-[400px] w-full rounded-2xl skeleton-shimmer" />

      {/* Continue Watching shimmer */}
      <div className="space-y-3">
        <div className="h-5 w-44 rounded skeleton-shimmer" />
        <div className="flex gap-3 overflow-hidden">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="flex-shrink-0 w-[220px] h-[155px] rounded-xl skeleton-shimmer"
            />
          ))}
        </div>
      </div>

      {/* Poster row shimmer */}
      {[1, 2].map((row) => (
        <div key={row} className="space-y-3">
          <div className="h-5 w-40 rounded skeleton-shimmer" />
          <div className="flex gap-3 overflow-hidden">
            {[1, 2, 3, 4, 5].map((card) => (
              <div
                key={card}
                className="flex-shrink-0 w-[138px] sm:w-[158px] aspect-[3/4] rounded-xl skeleton-shimmer"
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};

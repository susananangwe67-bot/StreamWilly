import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronRight,
  ExternalLink,
  Film,
  Flame,
  Info,
  MessageCircle,
  Phone,
  Play,
  Plus,
  Send,
  SkipForward,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import type { WatchProgressItem } from '../types/streamwilly';
import {
  optimizeCloudinaryImageUrl,
  optimizeCloudinaryVideoUrl,
} from '../utils/cloudinary';
import type { ResolvedHeroSlide } from '../utils/frontPageSelection';
import {
  getFallbackPosterForCategory,
  resolvePosterUrl,
} from '../utils/posterFallback';
import { formatTimecode } from '../utils/youtubeFilter';

export type HeroSlideItem = ResolvedHeroSlide;

interface HeroBannerCarouselProps {
  slides: ResolvedHeroSlide[];
  intervalSeconds?: 5 | 7 | 10;
  myListIds: string[];
  onPlay: (slide: ResolvedHeroSlide) => void;
  onToggleMyList: (slide: ResolvedHeroSlide) => void;
  onInfo: (slide: ResolvedHeroSlide) => void;
  onRequestMovie: (title?: string) => void;
}

export const HeroBannerCarousel: React.FC<HeroBannerCarouselProps> = ({
  slides,
  intervalSeconds = 7,
  myListIds,
  onPlay,
  onToggleMyList,
  onInfo,
  onRequestMovie,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const touchStartXRef = useRef<number | null>(null);

  useEffect(() => {
    if (slides.length <= 1) return;
    const delayMs = Math.max(3000, (intervalSeconds || 7) * 1000);
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, delayMs);
    return () => window.clearInterval(timer);
  }, [slides.length, intervalSeconds]);

  useEffect(() => {
    if (activeIndex >= slides.length) {
      setActiveIndex(0);
    }
  }, [activeIndex, slides.length]);

  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    if (touchStartXRef.current === null || slides.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const deltaX = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(deltaX) < 35) return;
    if (deltaX < 0) {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    } else {
      setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
    }
  };

  if (slides.length === 0) {
    return (
      <section className="relative rounded-2xl overflow-hidden bg-gradient-to-br from-[#1C0B0E] via-[#121214] to-black border border-white/10 p-6 sm:p-8 min-h-[280px] flex flex-col justify-end">
        <div className="space-y-3">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#E50914]/20 border border-[#E50914]/40 text-xs font-bold uppercase tracking-wider text-[#E50914]">
            <Sparkles className="w-3.5 h-3.5" />
            Coming Soon
          </span>
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-white tracking-tight uppercase">
            New Cinema Drops Soon
          </h1>
          <p className="text-[15px] text-neutral-300 leading-relaxed">
            Our catalog is gearing up with fresh movies &amp; series. Request any movie or series you want added next!
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => onRequestMovie()}
              className="min-h-[48px] py-3.5 px-5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-[16px] font-bold inline-flex items-center gap-2 transition-colors shadow-lg"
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
  const isAd = slide.itemType === 'ad';
  const inMyList = myListIds.includes(slide.id);
  const badgeText =
    slide.badge ||
    (isAd ? 'SPONSORED' : slide.isTmdbTrending ? 'TRENDING' : 'NEW');
  const bgImageSrc = optimizeCloudinaryImageUrl(
    resolvePosterUrl(slide.backdropUrl || slide.posterUrl),
    1080
  );
  const adVideoSrc =
    isAd && slide.videoUrl ? optimizeCloudinaryVideoUrl(slide.videoUrl, 720) : '';

  return (
    <section
      data-testid="hero-banner-carousel"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative rounded-2xl overflow-hidden bg-[#121214] border border-white/10 shadow-2xl min-h-[370px] sm:min-h-[430px] flex flex-col justify-end select-none"
    >
      {adVideoSrc ? (
        <video
          key={`hero-vid-${slide.id}`}
          src={adVideoSrc}
          poster={bgImageSrc || undefined}
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
      ) : (
        <img
          src={bgImageSrc}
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
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-black/65 to-black/25" />
      <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/35 to-transparent" />

      {/* Top Indicator Row */}
      <div className="absolute top-3.5 left-4 right-4 flex items-center justify-between gap-2 z-10">
        <span
          data-testid="hero-slide-badge"
          className={`px-3 py-1 rounded text-[11px] font-extrabold uppercase tracking-wider text-white shadow ${
            badgeText === 'SPONSORED' || badgeText === 'AD'
              ? 'bg-amber-500 text-black'
              : 'bg-[#E50914] text-white'
          }`}
        >
          {badgeText}
        </span>

        {slides.length > 1 && (
          <div className="flex items-center gap-2" role="tablist" aria-label="Featured titles">
            {slides.map((s, idx) => (
              <button
                key={`${s.id}-${idx}`}
                type="button"
                role="tab"
                aria-selected={idx === activeIndex}
                aria-label={`Slide ${idx + 1}: ${s.title}`}
                onClick={() => setActiveIndex(idx)}
                className={`h-2 rounded-full transition-all ${
                  idx === activeIndex ? 'w-6 bg-[#E50914]' : 'w-2 bg-white/45 hover:bg-white/75'
                }`}
              />
            ))}
          </div>
        )}
      </div>

      {/* Hero Foreground Content */}
      <div className="relative z-10 p-4 sm:p-6 md:p-8 space-y-2.5">
        <h1 className="font-display text-2xl sm:text-4xl md:text-5xl font-extrabold text-white tracking-tight uppercase leading-[1.08] drop-shadow">
          {slide.title}
        </h1>

        {!isAd ? (
          <div className="flex flex-wrap items-center gap-2 text-[15px] text-neutral-200 font-medium">
            {typeof slide.rating === 'number' && slide.rating > 0 && (
              <>
                <span className="inline-flex items-center gap-1 text-amber-400 font-bold tabular-nums">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                  {slide.rating.toFixed(1)}
                </span>
                <span className="text-neutral-400">·</span>
              </>
            )}
            {slide.year > 0 && (
              <span className="tabular-nums">{slide.year}</span>
            )}
            {slide.genres.slice(0, 2).map((genre) => (
              <React.Fragment key={genre}>
                <span className="text-neutral-400">·</span>
                <span>{genre}</span>
              </React.Fragment>
            ))}
            {slide.durationOrSeasons &&
              !/^(0+:0*|0+h\s*0*m?|0+m|0+|n\/a)$/i.test(slide.durationOrSeasons.trim()) && (
                <>
                  <span className="text-neutral-400">·</span>
                  <span>{slide.durationOrSeasons}</span>
                </>
              )}
          </div>
        ) : (
          <p className="text-[14px] font-bold uppercase tracking-wider text-amber-300">
            Local Business Partner Offer
          </p>
        )}

        <p className="text-[15px] text-neutral-200 line-clamp-2 leading-relaxed">
          {slide.description}
        </p>

        {isAd ? (
          <div className="pt-2 flex flex-wrap items-center gap-2.5">
            {slide.whatsappHref && (
              <a
                href={slide.whatsappHref}
                target={slide.whatsappHref.startsWith('tel:') ? undefined : '_blank'}
                rel={
                  slide.whatsappHref.startsWith('tel:')
                    ? undefined
                    : 'noopener noreferrer'
                }
                data-testid="hero-ad-visit-btn"
                className="min-h-[48px] py-3.5 px-5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-[16px] font-bold inline-flex items-center gap-2 shadow-lg transition-transform active:scale-95"
              >
                {slide.ad?.linkType === 'whatsapp' ? (
                  <MessageCircle className="w-4 h-4" />
                ) : (
                  <ExternalLink className="w-4 h-4" />
                )}
                <span>
                  {slide.ad?.linkType === 'whatsapp' ? 'Visit / WhatsApp' : 'Visit Offer'}
                </span>
              </a>
            )}

            {slide.callHref && (
              <a
                href={slide.callHref}
                data-testid="hero-ad-call-btn"
                className="min-h-[48px] py-3.5 px-4 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 text-white text-[16px] font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <Phone className="w-4 h-4" />
                <span>Call</span>
              </a>
            )}

            {slides.length > 1 && (
              <button
                type="button"
                onClick={() => setActiveIndex((prev) => (prev + 1) % slides.length)}
                data-testid="hero-ad-skip-btn"
                className="min-h-[48px] py-3.5 px-4 rounded-xl bg-black/60 hover:bg-black/85 backdrop-blur-md border border-white/20 text-neutral-100 text-[16px] font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <SkipForward className="w-4 h-4" />
                <span>Skip / Next &gt;&gt;</span>
              </button>
            )}
          </div>
        ) : (
          <div className="pt-2 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onPlay(slide)}
              className="min-h-[48px] py-3.5 px-5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-[16px] font-bold inline-flex items-center gap-2 shadow-lg transition-transform active:scale-95"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Play</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleMyList(slide)}
              className="min-h-[48px] py-3.5 px-4 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 text-white text-[16px] font-semibold inline-flex items-center gap-2 transition-colors"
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
              className="min-h-[48px] py-3.5 px-4 rounded-xl bg-black/55 hover:bg-black/80 backdrop-blur-md border border-white/15 text-neutral-100 text-[16px] font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <Info className="w-4 h-4" />
              <span>Info</span>
            </button>
          </div>
        )}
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
        <h2 className="font-display text-[19px] sm:text-xl font-bold text-white tracking-tight">
          Continue Watching
        </h2>
        {onSeeAll && (
          <button
            type="button"
            onClick={onSeeAll}
            className="text-[15px] font-semibold text-[#E50914] hover:text-white inline-flex items-center gap-0.5 py-1 transition-colors"
          >
            <span>See all</span>
            <ChevronRight className="w-4 h-4" />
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
              className="group relative flex-shrink-0 w-[236px] sm:w-[264px] rounded-xl overflow-hidden bg-[#141416] border border-white/10"
            >
              <button
                type="button"
                onClick={() => onResume(item)}
                className="w-full text-left focus-visible:outline-2 focus-visible:outline-[#E50914]"
              >
                <div className="relative aspect-video w-full bg-black overflow-hidden">
                  <img
                    src={optimizeCloudinaryImageUrl(
                      resolvePosterUrl(item.backdropUrl || item.posterUrl),
                      500
                    )}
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
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                  <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/75 border border-white/25 flex items-center justify-center text-white group-hover:bg-[#E50914] transition-colors">
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                  </span>
                  <span className="absolute bottom-2 left-2.5 px-2 py-0.5 rounded bg-black/75 text-xs font-semibold text-white">
                    Resume
                  </span>
                </div>

                <div className="p-3 space-y-1">
                  <h3 className="font-display text-[18px] font-bold text-white uppercase truncate">
                    {item.title}
                  </h3>
                  <p className="text-[13px] text-[#E50914] font-medium truncate tabular-nums">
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
                className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/75 hover:bg-[#E50914] border border-white/20 text-white flex items-center justify-center transition-colors z-10"
              >
                <X className="w-4 h-4" />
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
        <h2 className="font-display text-[19px] sm:text-xl font-bold text-white tracking-tight">
          {title}
        </h2>
        {onSeeAll && (
          <button
            type="button"
            onClick={onSeeAll}
            className="text-[15px] font-semibold text-[#E50914] hover:text-white inline-flex items-center gap-0.5 py-1 transition-colors"
          >
            <span>See all</span>
            <ChevronRight className="w-4 h-4" />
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
            className="group relative flex-shrink-0 flex items-end pl-7 sm:pl-9 text-left focus-visible:outline-2 focus-visible:outline-[#E50914]"
          >
            <span
              aria-hidden="true"
              className="font-display font-black text-[92px] sm:text-[110px] leading-[0.8] select-none absolute left-0 bottom-1 z-0 text-[#E50914]/35 group-hover:text-[#E50914]/65 transition-colors tabular-nums"
              style={{ WebkitTextStroke: '1.5px rgba(229,9,20,0.65)' }}
            >
              {idx + 1}
            </span>

            <div className="relative z-10 w-[136px] sm:w-[152px] aspect-[3/4] rounded-xl overflow-hidden bg-[#181818] border border-white/15 shadow-lg">
              <img
                src={optimizeCloudinaryImageUrl(resolvePosterUrl(item.posterUrl), 500)}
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
              <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black via-black/80 to-transparent" />
              <div className="absolute inset-x-2.5 bottom-2.5">
                <h3 className="font-display text-[18px] font-bold text-white uppercase line-clamp-1 leading-tight">
                  {item.title}
                </h3>
                <p className="text-xs text-neutral-300 mt-0.5 truncate tabular-nums flex items-center gap-1">
                  {typeof item.rating === 'number' && item.rating > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-amber-400 font-bold shrink-0">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      {item.rating.toFixed(1)}
                    </span>
                  )}
                  {typeof item.rating === 'number' &&
                    item.rating > 0 &&
                    ((item.durationOrSeasons &&
                      !/^(0+:0*|0+h\s*0*m?|0+m|0+|n\/a)$/i.test(item.durationOrSeasons.trim())) ||
                      item.year > 0) && <span>•</span>}
                  {item.durationOrSeasons &&
                  !/^(0+:0*|0+h\s*0*m?|0+m|0+|n\/a)$/i.test(item.durationOrSeasons.trim())
                    ? item.durationOrSeasons
                    : item.year > 0
                      ? item.year
                      : null}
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

      <div className="space-y-2">
        <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
          New Movies Dropping Soon
        </h2>
        <p className="text-[15px] text-neutral-300 leading-relaxed">
          Fresh full features and binge-worthy series are arriving shortly. Request any title, explore vertical trailers in FunZone, or browse live TMDB trending titles.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex flex-col sm:flex-row gap-2.5"
      >
        <input
          type="text"
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder="Type a movie or series to request..."
          aria-label="Movie or series request title"
          className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#1A1A1E] border border-white/15 focus:border-[#E50914] focus:outline-none text-[15px] text-white"
        />
        <button
          type="submit"
          className="min-h-[48px] py-3.5 px-5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-[16px] font-bold inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
        >
          <Send className="w-4 h-4" />
          <span>Request Movie</span>
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
        <button
          type="button"
          onClick={onExploreFunZone}
          className="min-h-[48px] py-3.5 px-5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-[16px] font-semibold inline-flex items-center gap-2 transition-colors"
        >
          <Flame className="w-4 h-4 text-[#E50914]" />
          <span>Explore FunZone</span>
        </button>

        <button
          type="button"
          disabled={tmdbLoading}
          onClick={onBrowseTrendingTmdb}
          className="min-h-[48px] py-3.5 px-5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-200 text-[16px] font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-60"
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
    <div className="w-full px-3 sm:px-5 pt-4 pb-24 space-y-6" aria-busy="true">
      {/* Header shimmer */}
      <div className="flex items-center justify-between">
        <div className="h-8 w-36 rounded-lg skeleton-shimmer" />
        <div className="flex gap-2">
          <div className="h-9 w-9 rounded-full skeleton-shimmer" />
          <div className="h-9 w-9 rounded-full skeleton-shimmer" />
        </div>
      </div>

      {/* Hero banner shimmer */}
      <div className="h-[370px] sm:h-[420px] w-full rounded-2xl skeleton-shimmer" />

      {/* Continue Watching shimmer */}
      <div className="space-y-3">
        <div className="h-5 w-44 rounded skeleton-shimmer" />
        <div className="flex gap-3 overflow-hidden">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="flex-shrink-0 w-[236px] h-[155px] rounded-xl skeleton-shimmer"
            />
          ))}
        </div>
      </div>

      {/* Poster row shimmer */}
      {[1, 2].map((row) => (
        <div key={row} className="space-y-3">
          <div className="h-5 w-40 rounded skeleton-shimmer" />
          <div className="flex gap-3 overflow-hidden">
            {[1, 2, 3, 4].map((card) => (
              <div
                key={card}
                className="flex-shrink-0 w-[166px] sm:w-[196px] aspect-[3/4] rounded-xl skeleton-shimmer"
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Bookmark,
  ChevronRight,
  Clapperboard,
  LogOut,
  Search,
  Settings,
  User,
  WifiOff,
  X,
} from 'lucide-react';
import {
  HOMEPAGE_FILTER_CHIPS,
  type AdConfig,
  type HeroBannerConfig,
  type HomeFilterKey,
  type LocalAd,
  type MovieItem,
  type NotificationItem,
  type SeriesItem,
  type StreamWillySettings,
  type UserAccountPublic,
  type WatchProgressItem,
} from '../types/streamwilly';
import { FeedAdCard } from './FeedAdCard';
import { getLocalViews } from '../utils/localEngagement';
import {
  fetchLiveTmdbEnrichment,
  getCachedTmdbEnrichment,
  mergeMovieWithEnrichment,
  type LiveTmdbEnrichment,
} from '../utils/liveTmdbEnricher';
import {
  ContinueWatchingRow,
  HeroBannerCarousel,
  LegendaryEmptyState,
  Top10Row,
} from './NetflixUiParts';
import { PosterCard } from './PosterCard';
import { PWAInstallHeaderButton, useOnlineStatus } from './PWAInstallControls';
import { selectFeedAds } from '../utils/adsEngine';
import {
  resolveFrontPageHeroSlides,
  type ResolvedHeroSlide,
} from '../utils/frontPageSelection';

interface HomeViewProps {
  movies: MovieItem[];
  series: SeriesItem[];
  tmdbTrendingMovies?: MovieItem[];
  tmdbTrendingSeries?: SeriesItem[];
  tmdbPopularMovies?: MovieItem[];
  tmdbTopRatedMovies?: MovieItem[];
  tmdbActionMovies?: MovieItem[];
  tmdbComedyMovies?: MovieItem[];
  tmdbError?: string | null;
  onRetryCatalog?: () => void;
  heroBanner?: HeroBannerConfig;
  frontPageIds?: string[];
  frontPagePinnedIds?: string[];
  frontPageOverrides?: Record<string, boolean>;
  localAds: LocalAd[];
  adConfig: AdConfig;
  settings: StreamWillySettings;
  user: UserAccountPublic | null;
  notifications: NotificationItem[];
  selectedFilter: HomeFilterKey;
  watchProgress: WatchProgressItem[];
  myListIds: string[];
  guestBannerDismissed: boolean;
  onDismissGuestBanner: () => void;
  onSelectFilter: (filter: HomeFilterKey) => void;
  onOpenSearch: () => void;
  onOpenBongoMovies: () => void;
  onOpenKids: () => void;
  onOpenSoon: () => void;
  onOpenMyList: () => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  onOpenFunZone: () => void;
  onOpenLogin: () => void;
  onOpenSignup: () => void;
  onLogoutUser: () => void;
  onMarkNotificationRead: (id: string) => void;
  onMarkAllNotificationsRead: () => void;
  onSelectMovieDetails: (movie: MovieItem) => void;
  onPlayMovie: (movie: MovieItem, startSeconds?: number) => void;
  onSelectSeries: (series: SeriesItem, resumeEpisodeId?: string) => void;
  onToggleMyList: (id: string, contentType: 'movie' | 'series') => void;
  onDownloadMovie: (movie: MovieItem) => void;
  onShareTitle: (target: { id: string; title: string }) => void;
  onResumeProgress: (item: WatchProgressItem) => void;
  onRemoveProgress: (item: WatchProgressItem) => void;
  onRequestMovie: (title?: string) => void;
  onBrowseTrendingTmdb: () => void;
  onOpenHelp: () => void;
  onOpenContact: () => void;
  onOpenTerms: () => void;
  onOpenPrivacy: () => void;
  onOpenAboutWelcome: () => void;
  onOpenMyDownloads: () => void;
  onShowToast?: (msg: string) => void;
}

function matchesFilterItem(
  item: { category: string; genres: string[]; description?: string },
  filter: HomeFilterKey
): boolean {
  if (filter === 'All' || filter === 'Movies' || filter === 'Series') return true;
  if (filter === 'Nollywood') {
    return (
      item.category === 'Nollywood' ||
      item.genres.some((g) => /nollywood/i.test(g))
    );
  }
  if (filter === 'Action') {
    return (
      item.category === 'Hollywood Action' ||
      item.genres.some((g) => /action|adventure/i.test(g))
    );
  }
  if (
    filter === 'Hollywood Action' ||
    filter === 'Bollywood' ||
    filter === 'Kenyan Movies'
  ) {
    return item.category === filter;
  }
  const needle = filter.toLowerCase();
  if (item.genres.some((g) => g.toLowerCase().includes(needle))) return true;
  if (filter === 'Kids') {
    return item.genres.some((g) => /family|animation|kids/i.test(g));
  }
  return false;
}

const PAGE_SIZE = 20;

export const HomeView: React.FC<HomeViewProps> = ({
  movies,
  series,
  tmdbTrendingMovies = [],
  tmdbTrendingSeries = [],
  tmdbPopularMovies = [],
  tmdbTopRatedMovies = [],
  tmdbActionMovies = [],
  tmdbComedyMovies = [],
  tmdbError = null,
  onRetryCatalog,
  heroBanner,
  frontPageIds = [],
  frontPagePinnedIds = [],
  frontPageOverrides = {},
  localAds,
  user,
  notifications,
  selectedFilter,
  watchProgress,
  myListIds,
  guestBannerDismissed,
  onDismissGuestBanner,
  onSelectFilter,
  onOpenSearch,
  onOpenBongoMovies,
  onOpenKids,
  onOpenSoon,
  onOpenMyList,
  onOpenProfile,
  onOpenSettings,
  onOpenFunZone,
  onOpenLogin,
  onOpenSignup,
  onLogoutUser,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onSelectMovieDetails,
  onPlayMovie,
  onSelectSeries,
  onToggleMyList,
  onResumeProgress,
  onRemoveProgress,
  onRequestMovie,
  onBrowseTrendingTmdb,
  onOpenHelp,
  onOpenContact,
  onOpenTerms,
  onOpenPrivacy,
  onOpenAboutWelcome,
  onOpenMyDownloads,
  onShowToast,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);
  const [retryingConnection, setRetryingConnection] = useState(false);
  const [visibleGridCount, setVisibleGridCount] = useState(PAGE_SIZE);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const isOnline = useOnlineStatus();

  const [tmdbEnrichMap, setTmdbEnrichMap] = useState<Record<string, LiveTmdbEnrichment>>({});

  // Auto-fill with TMDB Trending movies when catalog has zero items
  const effectiveMoviesRaw = movies.length > 0 ? movies : tmdbTrendingMovies;
  const effectiveSeries = series.length > 0 ? series : tmdbTrendingSeries;

  // Hydrate cached TMDB metadata immediately & live-fetch missing ones (rating, duration, cast)
  useEffect(() => {
    const initial: Record<string, LiveTmdbEnrichment> = {};
    const toFetch: MovieItem[] = [];
    for (const m of effectiveMoviesRaw.slice(0, 16)) {
      const cached = getCachedTmdbEnrichment(m);
      if (cached) {
        initial[m.id] = cached;
      } else if (
        !(m.rating > 0) ||
        !m.durationLabel ||
        /^(0+:0*|0+h\s*0*m?|0+m|0+)$/i.test(m.durationLabel.trim())
      ) {
        toFetch.push(m);
      }
    }
    if (Object.keys(initial).length > 0) {
      setTmdbEnrichMap((prev) => ({ ...initial, ...prev }));
    }
    if (toFetch.length === 0) return;

    let cancelled = false;
    (async () => {
      for (const m of toFetch.slice(0, 12)) {
        if (cancelled) break;
        const enriched = await fetchLiveTmdbEnrichment(m);
        if (!cancelled && enriched) {
          setTmdbEnrichMap((prev) => ({ ...prev, [m.id]: enriched }));
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [effectiveMoviesRaw]);

  const effectiveMovies = useMemo(
    () => effectiveMoviesRaw.map((m) => mergeMovieWithEnrichment(m, tmdbEnrichMap[m.id])),
    [effectiveMoviesRaw, tmdbEnrichMap]
  );

  const mergedWithTmdbMovies = useMemo(
    () => [
      ...effectiveMovies,
      ...tmdbTrendingMovies.filter(
        (tm) =>
          !effectiveMovies.some(
            (m) => m.title.toLowerCase() === tm.title.toLowerCase()
          )
      ),
    ],
    [effectiveMovies, tmdbTrendingMovies]
  );

  const filteredMovies = useMemo(() => {
    if (selectedFilter === 'Series') return [];
    if (selectedFilter === 'All' || selectedFilter === 'Movies') {
      return mergedWithTmdbMovies;
    }
    return mergedWithTmdbMovies.filter((m) => matchesFilterItem(m, selectedFilter));
  }, [mergedWithTmdbMovies, selectedFilter]);

  const filteredSeries = useMemo(() => {
    if (selectedFilter === 'Movies') return [];
    if (selectedFilter === 'All' || selectedFilter === 'Series') {
      return effectiveSeries;
    }
    return effectiveSeries.filter((s) => matchesFilterItem(s, selectedFilter));
  }, [effectiveSeries, selectedFilter]);

  useEffect(() => {
    setVisibleGridCount(PAGE_SIZE);
  }, [selectedFilter, filteredMovies.length]);

  useEffect(() => {
    const sentinel = loadMoreRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    if (visibleGridCount >= filteredMovies.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleGridCount((c) => Math.min(filteredMovies.length, c + PAGE_SIZE));
        }
      },
      { rootMargin: '250px 0px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [visibleGridCount, filteredMovies.length]);

  const heroSlides = useMemo(
    () =>
      resolveFrontPageHeroSlides({
        allMovies: mergedWithTmdbMovies,
        allSeries: effectiveSeries,
        filteredMovies,
        filteredSeries,
        localAds,
        heroBanner,
        frontPageIds,
        frontPagePinnedIds,
        frontPageOverrides,
        selectedFilter,
      }),
    [
      mergedWithTmdbMovies,
      effectiveSeries,
      filteredMovies,
      filteredSeries,
      localAds,
      heroBanner,
      frontPageIds,
      frontPagePinnedIds,
      frontPageOverrides,
      selectedFilter,
    ]
  );

  const feedAds = useMemo(() => selectFeedAds(localAds), [localAds]);

  // "Because You Watched [Title]" smart recommendations
  const recommendationTarget = watchProgress[0] || null;
  const becauseYouWatchedMovies = useMemo(() => {
    if (!recommendationTarget) return [];
    const baseMovie = mergedWithTmdbMovies.find(
      (m) => m.id === recommendationTarget.itemId
    );
    const baseSeries = effectiveSeries.find(
      (s) => s.id === recommendationTarget.itemId
    );
    const baseCategory = baseMovie?.category || baseSeries?.category;
    const baseGenres = baseMovie?.genres || baseSeries?.genres || [];

    return mergedWithTmdbMovies
      .filter((m) => m.id !== recommendationTarget.itemId)
      .filter((m) => {
        if (baseCategory && m.category === baseCategory) return true;
        return m.genres.some((g) => baseGenres.includes(g));
      })
      .slice(0, 12);
  }, [recommendationTarget, mergedWithTmdbMovies, effectiveSeries]);

  const getRealViews = (m: MovieItem) => Math.max(m.views || 0, getLocalViews(m.id));
  const trendingNowSorted = [...filteredMovies]
    .sort((a, b) => {
      const vDiff = getRealViews(b) - getRealViews(a);
      if (vDiff !== 0) return vDiff;
      const aTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const bTime = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return bTime - aTime;
    })
    .slice(0, 12);
  const trendingMovies = trendingNowSorted;
  const top10Movies = [...filteredMovies]
    .sort((a, b) => {
      const aScore = getRealViews(a) + (a.year >= new Date().getFullYear() - 1 ? 5 : 0);
      const bScore = getRealViews(b) + (b.year >= new Date().getFullYear() - 1 ? 5 : 0);
      if (bScore !== aScore) return bScore - aScore;
      return (b.popularity || 0) - (a.popularity || 0);
    })
    .slice(0, 10);
  const popularMovies = [...filteredMovies]
    .sort(
      (a, b) =>
        (b.voteCount || 0) + (b.popularity || 0) * 10 -
        ((a.voteCount || 0) + (a.popularity || 0) * 10)
    )
    .slice(0, 20);

  const hollywoodMovies = mergedWithTmdbMovies.filter(
    (m) => m.category === 'Hollywood Action'
  );
  const nollywoodMovies = mergedWithTmdbMovies.filter(
    (m) => m.category === 'Nollywood'
  );
  const bollywoodMovies = mergedWithTmdbMovies.filter(
    (m) => m.category === 'Bollywood'
  );
  const kenyanMovies = mergedWithTmdbMovies.filter(
    (m) => m.category === 'Kenyan Movies'
  );

  const actionGenreMovies = filteredMovies.filter((m) =>
    m.genres.some((g) => /action|adventure/i.test(g))
  );
  const comedyGenreMovies = filteredMovies.filter((m) =>
    m.genres.some((g) => /comedy/i.test(g))
  );
  const dramaGenreMovies = filteredMovies.filter((m) =>
    m.genres.some((g) => /drama|crime|mystery/i.test(g))
  );

  const paginatedGridMovies = filteredMovies.slice(0, visibleGridCount);
  const hasMoreGridMovies = visibleGridCount < filteredMovies.length;

  const handleTryAgainConnection = async () => {
    setRetryingConnection(true);
    try {
      const resp = await fetch(`/api/catalog?ping=${Date.now()}`, {
        cache: 'no-store',
      });
      if (resp.ok) {
        window.location.reload();
        return;
      }
      onShowToast?.('Still offline. Please check your internet connection.');
    } catch {
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        window.location.reload();
        return;
      }
      onShowToast?.('Still offline. Please check your internet connection.');
    } finally {
      setRetryingConnection(false);
    }
  };

  const unreadNotifsCount = notifications.filter((n) => !n.read).length;

  const handleHeroPlay = (slide: ResolvedHeroSlide) => {
    if (slide.itemType === 'ad') return;
    if (slide.itemType === 'series') {
      const ser = effectiveSeries.find((s) => s.id === slide.id);
      if (ser) onSelectSeries(ser);
      return;
    }
    const mov = mergedWithTmdbMovies.find((m) => m.id === slide.id);
    if (mov) onPlayMovie(mov);
  };

  const handleHeroInfo = (slide: ResolvedHeroSlide) => {
    if (slide.itemType === 'ad') return;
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
    filterTarget?: HomeFilterKey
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
              filterTarget ? onSelectFilter(filterTarget) : onOpenSearch()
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
              rating={movie.rating}
              views={getRealViews(movie)}
              isSeries={movie.type === 'series'}
              genre={movie.genres[0] || movie.category}
              onClick={() => onSelectMovieDetails(movie)}
            />
          ))}
        </div>
      </section>
    );
  };

  const trulyEmpty =
    mergedWithTmdbMovies.length === 0 && effectiveSeries.length === 0;
  const filteredEmpty =
    !trulyEmpty && filteredMovies.length === 0 && filteredSeries.length === 0;

  return (
    <div className="w-full px-2.5 sm:px-5 pt-3 pb-24 space-y-5 overflow-x-hidden">
      {/* Top Bar */}
      <header className="relative flex items-center justify-between gap-1.5 min-h-[48px] w-full">
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 select-none text-left">
          <span
            aria-hidden="true"
            className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#E50914] flex items-center justify-center font-display font-extrabold text-sm sm:text-base text-white"
          >
            S
          </span>
          <span className="font-display text-[16px] sm:text-xl font-extrabold tracking-tight text-white whitespace-nowrap">
            Stream<span className="text-[#E50914]">WILLY</span>
          </span>
        </div>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <PWAInstallHeaderButton />

          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Open search"
            className="min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] rounded-full hover:bg-white/10 flex items-center justify-center text-white transition-colors"
          >
            <Search className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
          </button>

          <button
            type="button"
            onClick={onOpenMyList}
            aria-label="My List"
            title="My List"
            className="hidden sm:flex min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 items-center justify-center text-white transition-colors"
          >
            <Bookmark className="w-5 h-5" />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                if (!user) {
                  onOpenSoon();
                  return;
                }
                setNotifOpen((prev) => !prev);
              }}
              aria-label="Notifications"
              data-testid="home-bell-btn"
              className="relative min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] rounded-full hover:bg-white/10 flex items-center justify-center text-white transition-colors"
            >
              <Bell className="w-[18px] h-[18px] sm:w-5 sm:h-5" />
              {user && unreadNotifsCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#E50914] text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums">
                  {unreadNotifsCount}
                </span>
              )}
            </button>

            {notifOpen && user && (
              <div
                data-testid="notifications-dropdown"
                className="absolute right-0 mt-2 w-72 sm:w-80 rounded-2xl bg-[#141414] border border-white/15 shadow-2xl p-3 space-y-2.5 z-50"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-xs font-extrabold uppercase tracking-wider text-white">
                    Notifications
                  </span>
                  {unreadNotifsCount > 0 && (
                    <button
                      type="button"
                      onClick={onMarkAllNotificationsRead}
                      className="text-xs font-bold text-[#E50914] hover:underline"
                    >
                      Mark all read
                    </button>
                  )}
                </div>

                {notifications.length === 0 ? (
                  <p className="text-[14px] text-neutral-400 py-4 text-center">
                    No new notifications. Follow a series to get alerted on new episodes.
                  </p>
                ) : (
                  <div className="max-h-64 overflow-y-auto space-y-1.5">
                    {notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          onMarkNotificationRead(n.id);
                          setNotifOpen(false);
                          if (n.seriesId) {
                            const found = effectiveSeries.find(
                              (s) => s.id === n.seriesId
                            );
                            if (found) onSelectSeries(found);
                          }
                        }}
                        className={`w-full text-left p-2.5 rounded-xl border text-[14px] transition-colors ${
                          n.read
                            ? 'bg-[#0A0A0A] border-white/5 text-neutral-400'
                            : 'bg-[#E50914]/10 border-[#E50914]/40 text-white'
                        }`}
                      >
                        <p className="leading-snug">{n.message}</p>
                        <p className="text-xs text-neutral-500 mt-1">
                          {new Date(n.createdAt).toLocaleDateString()}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open Settings"
            data-testid="home-settings-btn"
            className="hidden sm:flex min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 items-center justify-center text-white transition-colors"
          >
            <Settings className="w-5 h-5" />
          </button>

          {user ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onOpenProfile}
                aria-label="Open profile"
                className="min-h-[36px] sm:min-h-[40px] px-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs sm:text-sm font-bold text-white inline-flex items-center gap-1.5 max-w-[88px] sm:max-w-[130px]"
              >
                <User className="w-4 h-4 text-[#E50914] shrink-0" />
                <span className="truncate">{user.name}</span>
              </button>
              <button
                type="button"
                onClick={onLogoutUser}
                aria-label="Logout"
                title="Logout"
                className="min-h-[36px] min-w-[36px] sm:min-h-[40px] sm:min-w-[40px] rounded-xl bg-white/10 hover:bg-white/15 flex items-center justify-center text-neutral-300"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onOpenLogin}
                data-testid="home-login-btn"
                className="min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs sm:text-sm font-bold text-white whitespace-nowrap"
              >
                Login
              </button>
              <button
                type="button"
                onClick={onOpenSignup}
                data-testid="home-signup-btn"
                className="min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-xs sm:text-sm font-bold text-white whitespace-nowrap"
              >
                Sign Up
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Dismissible Guest Banner */}
      {!user && !guestBannerDismissed && (
        <div
          data-testid="guest-account-banner"
          className="rounded-2xl bg-[#141414] border border-[#E50914]/35 px-3.5 py-3 flex items-center justify-between gap-2.5"
        >
          <p className="text-[15px] text-neutral-200 font-medium leading-snug">
            Create free account to continue watching anywhere &amp; save My List
          </p>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenSignup}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-[15px] font-bold whitespace-nowrap"
            >
              Join Free
            </button>
            <button
              type="button"
              onClick={onDismissGuestBanner}
              aria-label="Dismiss account banner"
              className="min-h-[38px] min-w-[38px] rounded-xl hover:bg-white/10 flex items-center justify-center text-neutral-400"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Row 1 - Special Collections (Always visible above Row 2 filters) */}
      <nav
        aria-label="Special Collections"
        data-testid="home-special-collections"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"
      >
        <button
          type="button"
          onClick={onOpenBongoMovies}
          data-testid="special-collection-bongo-btn"
          className="min-h-[44px] py-2.5 px-4 rounded-xl bg-[#141414] border border-white/15 hover:border-[#E50914] text-white text-[15px] font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-2 transition-colors"
        >
          <Clapperboard className="w-4 h-4 text-[#E50914]" />
          <span>Bongo Movies</span>
        </button>
        <button
          type="button"
          onClick={onOpenKids}
          data-testid="special-collection-kids-btn"
          className="min-h-[44px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#FF3B30] via-[#FF9500] via-[#34C759] via-[#007AFF] to-[#AF52DE] hover:brightness-110 text-white text-[15px] font-extrabold whitespace-nowrap shrink-0 inline-flex items-center gap-2 border border-white/25 shadow-md shadow-purple-500/20 transition-all active:scale-95"
        >
          <span aria-hidden="true" className="text-base leading-none">
            🌈
          </span>
          <span className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]">Kids</span>
        </button>
      </nav>

      {/* Row 2 - Normal Filters: All / Movies / Series / Action / Comedy ... */}
      <nav
        aria-label="Categories and Genres"
        data-testid="home-filter-chips"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"
      >
        {HOMEPAGE_FILTER_CHIPS.map((chip) => {
          const active = selectedFilter === chip;
          return (
            <button
              key={chip}
              type="button"
              onClick={() => onSelectFilter(chip)}
              data-testid={`filter-chip-${chip.toLowerCase()}`}
              className={`min-h-[44px] py-2.5 px-4 rounded-xl text-[15px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-[#E50914] text-white'
                  : 'bg-[#1C1C1E] text-neutral-300 hover:bg-[#262629]'
              }`}
            >
              {chip}
            </button>
          );
        })}
      </nav>

      {!isOnline ? (
        <section
          data-testid="home-offline-box"
          className="rounded-3xl bg-[#141414] border border-white/10 p-6 sm:p-10 text-center space-y-5 my-4"
        >
          <div className="mx-auto w-16 h-16 rounded-2xl bg-[#E50914]/15 border border-[#E50914]/35 flex items-center justify-center text-[#E50914]">
            <WifiOff className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              You&apos;re Offline
            </h2>
            <p className="text-[15px] text-neutral-300 leading-relaxed">
              Connect to the internet to experience or view your downloads
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenMyDownloads}
              data-testid="offline-view-downloads-btn"
              className="min-h-[48px] py-3.5 px-5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-[16px] font-bold inline-flex items-center justify-center transition-colors"
            >
              View Downloads
            </button>
            <button
              type="button"
              disabled={retryingConnection}
              onClick={() => void handleTryAgainConnection()}
              data-testid="offline-try-again-btn"
              className="min-h-[48px] py-3.5 px-5 rounded-xl bg-white hover:bg-neutral-200 disabled:opacity-60 text-black text-[16px] font-bold inline-flex items-center justify-center transition-colors"
            >
              {retryingConnection ? 'Checking...' : 'Try Again'}
            </button>
          </div>
        </section>
      ) : trulyEmpty ? (
        <section
          data-testid="home-tmdb-retry-state"
          className="rounded-2xl bg-[#141414] border border-white/10 px-6 py-12 text-center space-y-4"
        >
          <p className="font-display text-xl font-bold text-white">
            Loading movies...
          </p>
          {tmdbError && (
            <p className="text-[15px] text-neutral-400 max-w-md mx-auto">
              {tmdbError}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                if (onRetryCatalog) onRetryCatalog();
                else window.location.reload();
              }}
              data-testid="home-tmdb-retry-btn"
              className="min-h-[48px] py-3.5 px-6 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-[16px] font-bold transition-colors"
            >
              Retry
            </button>
          </div>
        </section>
      ) : filteredEmpty ? (
        <div className="rounded-2xl bg-[#141414] border border-white/10 p-8 text-center space-y-3">
          <p className="font-display text-lg font-bold text-white">
            No titles found in {selectedFilter}
          </p>
          <p className="text-[15px] text-neutral-400">
            Try another genre filter or request your favorite movie or series.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onSelectFilter('All')}
              className="min-h-[48px] py-3.5 px-5 rounded-xl bg-[#E50914] text-white text-[16px] font-bold"
            >
              Show All Titles
            </button>
            <button
              type="button"
              onClick={() => onRequestMovie(selectedFilter)}
              className="min-h-[48px] py-3.5 px-5 rounded-xl bg-white/10 text-white text-[16px] font-bold"
            >
              Request Title
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Hero Auto-Sliding Carousel (Full Admin Control) */}
          <HeroBannerCarousel
            slides={heroSlides}
            intervalSeconds={heroBanner?.intervalSeconds ?? 7}
            myListIds={myListIds}
            onPlay={handleHeroPlay}
            onToggleMyList={(slide) => {
              if (slide.itemType === 'ad') return;
              onToggleMyList(slide.id, slide.itemType);
            }}
            onInfo={handleHeroInfo}
            onRequestMovie={onRequestMovie}
          />

          {/* Continue Watching Row */}
          <ContinueWatchingRow
            items={watchProgress}
            onResume={onResumeProgress}
            onRemove={onRemoveProgress}
          />

          {/* Because You Watched [Title] */}
          {recommendationTarget &&
            becauseYouWatchedMovies.length > 0 &&
            selectedFilter === 'All' &&
            renderMovieRow(
              `Because You Watched ${recommendationTarget.title}`,
              becauseYouWatchedMovies
            )}

          {selectedFilter === 'All' ? (
            <div className="space-y-6">
              {renderMovieRow('Trending Now 🔥', trendingMovies)}

              {feedAds[0] && <FeedAdCard ad={feedAds[0]} allowVideo />}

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
                  const found = mergedWithTmdbMovies.find(
                    (m) => m.id === item.id
                  );
                  if (found) onSelectMovieDetails(found);
                }}
                onSeeAll={onOpenSearch}
              />

              {renderMovieRow(
                'Popular Movies',
                popularMovies.length > 0 ? popularMovies : tmdbPopularMovies
              )}
              {renderMovieRow(
                'Trending Now',
                trendingNowSorted.length > 0 ? trendingNowSorted : trendingMovies
              )}
              {renderMovieRow(
                'Action Movies',
                tmdbActionMovies.length > 0
                  ? tmdbActionMovies
                  : mergedWithTmdbMovies.filter((m) =>
                      m.genres.some((g) => /action|adventure|thriller/i.test(g))
                    )
              )}
              {renderMovieRow(
                'Comedy',
                tmdbComedyMovies.length > 0
                  ? tmdbComedyMovies
                  : mergedWithTmdbMovies.filter((m) =>
                      m.genres.some((g) => /comedy|family|animation/i.test(g))
                    )
              )}

              {effectiveSeries.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-[19px] sm:text-xl font-bold text-white tracking-tight">
                      Featured Series
                    </h2>
                    <button
                      type="button"
                      onClick={() => onSelectSeries(effectiveSeries[0])}
                      className="text-[15px] font-semibold text-[#E50914] hover:text-white inline-flex items-center gap-0.5 py-1 transition-colors"
                    >
                      <span>See all</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex items-start gap-3 overflow-x-auto no-scrollbar pb-1">
                    {effectiveSeries.map((ser) => (
                      <PosterCard
                        key={ser.id}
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
              )}

              {feedAds[1] && <FeedAdCard ad={feedAds[1]} allowVideo={false} />}

              {renderMovieRow(
                'Hollywood Action',
                hollywoodMovies,
                'Action'
              )}

              {renderMovieRow('Nollywood', nollywoodMovies, 'Nollywood')}
              {renderMovieRow('Bollywood', bollywoodMovies)}
              {renderMovieRow('Kenyan Movies', kenyanMovies)}
              {renderMovieRow('Action', actionGenreMovies, 'Action')}
              {renderMovieRow('Comedy', comedyGenreMovies, 'Comedy')}
              {renderMovieRow('Drama & Crime', dramaGenreMovies, 'Drama')}

              {/* Browse All Movies Mobile 2-Col / Tablet 3-Col Paginated Grid */}
              {paginatedGridMovies.length > 0 && (
                <section className="space-y-3 pt-1">
                  <h2 className="font-display text-[19px] sm:text-xl font-bold text-white tracking-tight">
                    All Movies ({filteredMovies.length})
                  </h2>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
                    {paginatedGridMovies.map((movie) => (
                      <PosterCard
                        key={`home-grid-${movie.id}`}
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
                  {hasMoreGridMovies && (
                    <div ref={loadMoreRef} className="pt-2 flex justify-center">
                      <button
                        type="button"
                        onClick={() =>
                          setVisibleGridCount((c) =>
                            Math.min(filteredMovies.length, c + PAGE_SIZE)
                          )
                        }
                        className="min-h-[48px] py-3.5 px-6 rounded-xl bg-[#1C1C1E] hover:bg-[#262629] border border-white/15 text-white text-[16px] font-bold"
                      >
                        Load More Movies
                      </button>
                    </div>
                  )}
                </section>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {paginatedGridMovies.length > 0 && (
                <section className="space-y-3">
                  <h2 className="font-display text-[19px] sm:text-xl font-bold text-white tracking-tight">
                    {selectedFilter} Movies
                  </h2>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
                    {paginatedGridMovies.map((movie) => (
                      <PosterCard
                        key={`filtered-movie-${movie.id}`}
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
                  {hasMoreGridMovies && (
                    <div ref={loadMoreRef} className="pt-2 flex justify-center">
                      <button
                        type="button"
                        onClick={() =>
                          setVisibleGridCount((c) =>
                            Math.min(filteredMovies.length, c + PAGE_SIZE)
                          )
                        }
                        className="min-h-[48px] py-3.5 px-6 rounded-xl bg-[#1C1C1E] hover:bg-[#262629] border border-white/15 text-white text-[16px] font-bold"
                      >
                        Load More
                      </button>
                    </div>
                  )}
                </section>
              )}

              {filteredSeries.length > 0 && (
                <section className="space-y-3">
                  <h2 className="font-display text-[19px] sm:text-xl font-bold text-white tracking-tight">
                    {selectedFilter} Series
                  </h2>
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
                    {filteredSeries.map((ser) => (
                      <PosterCard
                        key={ser.id}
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
              )}

              {top10Movies.length > 0 && (
                <Top10Row
                  title={`Top 10 ${selectedFilter}`}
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
                    const found = mergedWithTmdbMovies.find(
                      (m) => m.id === item.id
                    );
                    if (found) onSelectMovieDetails(found);
                  }}
                />
              )}
            </div>
          )}
        </>
      )}

      {/* Home Footer Links */}
      <footer className="border-t border-white/10 pt-5 pb-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-[14px] text-neutral-400">
        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
          <button
            type="button"
            onClick={onOpenTerms}
            className="hover:text-white transition-colors"
          >
            Terms
          </button>
          <button
            type="button"
            onClick={onOpenPrivacy}
            className="hover:text-white transition-colors"
          >
            Privacy
          </button>
          <button
            type="button"
            onClick={onOpenContact}
            className="hover:text-white transition-colors"
          >
            Contact
          </button>
          <button
            type="button"
            onClick={onOpenHelp}
            className="hover:text-white transition-colors"
          >
            Help
          </button>
          <button
            type="button"
            onClick={onOpenAboutWelcome}
            className="hover:text-white transition-colors"
          >
            About StreamWilly
          </button>
        </div>
        <span className="text-xs text-neutral-500">
          StreamWilly · Free Movies &amp; Series
        </span>
      </footer>
    </div>
  );
};

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Film, Flame, Home, Send, Tv, User, X } from 'lucide-react';
import { InterstitialAdModal } from './components/AdMobWidgets';
import { AdminView } from './components/AdminView';
import { FunZoneView } from './components/FunZoneView';
import { HomeView } from './components/HomeView';
import { MovieDetailsView } from './components/MovieDetailsView';
import { MoviePlayerView } from './components/MoviePlayerView';
import { MoviesHubView } from './components/MoviesHubView';
import { CatalogSkeleton } from './components/NetflixUiParts';
import { OfflineIndicator } from './components/PWAInstallControls';
import { ProfileView } from './components/ProfileView';
import { SearchView } from './components/SearchView';
import { SeriesHubView } from './components/SeriesHubView';
import { SeriesView } from './components/SeriesView';
import { SettingsView } from './components/SettingsView';
import { SoonView } from './components/SoonView';
import type {
  AdConfig,
  AdminTrailer,
  CategoryKey,
  ContinueWatchingEntry,
  LocalAd,
  MovieItem,
  SeriesItem,
  ViewerProfile,
  WatchProgressItem,
} from './types/streamwilly';
import { DEFAULT_AD_CONFIG, shouldShowInterstitial } from './utils/adsEngine';

type PrimaryTab = 'home' | 'movies' | 'series' | 'funzone' | 'profile';
type ScreenMode =
  | { kind: 'tab'; tab: PrimaryTab }
  | { kind: 'movieDetails'; movieId: string }
  | {
      kind: 'movie';
      movieId: string;
      startSeconds?: number;
      playTrailer?: boolean;
      trailerYoutubeId?: string;
    }
  | { kind: 'series'; seriesId: string; episodeId?: string }
  | { kind: 'search' }
  | { kind: 'soon' }
  | { kind: 'settings' }
  | { kind: 'admin' };

export interface TrailerEngagementSummary {
  likesCount: number;
  likedByMe: boolean;
  commentsCount: number;
}

const STORAGE_WATCH_LATER = 'streamwilly_watch_later_v1';
const STORAGE_CONTINUE = 'streamwilly_continue_watching_v1';
const STORAGE_WATCH_PROGRESS = 'streamwilly_watch_progress_v1';
const STORAGE_REMINDERS = 'streamwilly_reminders_v1';
const STORAGE_VIEWER_ID = 'streamwilly_viewer_id_v1';
const STORAGE_VIEWER_NAME = 'streamwilly_viewer_name_v1';
const STORAGE_VIEWER_PROFILE = 'streamwilly_viewer_profile_v1';
const STORAGE_REQUESTED_TRAILERS = 'streamwilly_requested_trailers_v1';

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function getOrCreateBrowserViewerId(): string {
  try {
    const existing = localStorage.getItem(STORAGE_VIEWER_ID);
    if (existing && existing.trim()) return existing;
    const created = `viewer-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
    localStorage.setItem(STORAGE_VIEWER_ID, created);
    return created;
  } catch {
    return `viewer-${Date.now().toString(36)}`;
  }
}

export default function App() {
  const [screen, setScreen] = useState<ScreenMode>(() => {
    if (typeof window !== 'undefined' && window.location.pathname === '/admin') {
      return { kind: 'admin' };
    }
    return { kind: 'tab', tab: 'home' };
  });

  const [movies, setMovies] = useState<MovieItem[]>([]);
  const [series, setSeries] = useState<SeriesItem[]>([]);
  const [tmdbTrendingMovies, setTmdbTrendingMovies] = useState<MovieItem[]>([]);
  const [tmdbTrendingSeries, setTmdbTrendingSeries] = useState<SeriesItem[]>([]);
  const [trailers, setTrailers] = useState<AdminTrailer[]>([]);
  const [trailerEngagement, setTrailerEngagement] = useState<
    Record<string, TrailerEngagementSummary>
  >({});
  const [localAds, setLocalAds] = useState<LocalAd[]>([]);
  const [adConfig, setAdConfig] = useState<AdConfig>(DEFAULT_AD_CONFIG);
  const [youtubeApiConfigured, setYoutubeApiConfigured] = useState(false);
  const [subscribedToChannel, setSubscribedToChannel] = useState(false);
  const [loading, setLoading] = useState(true);

  const [browserViewerId] = useState<string>(() => getOrCreateBrowserViewerId());
  const [viewerProfile, setViewerProfile] = useState<ViewerProfile | null>(() =>
    readJsonStorage<ViewerProfile | null>(STORAGE_VIEWER_PROFILE, null)
  );
  const [customViewerName, setCustomViewerName] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_VIEWER_NAME) || '';
    } catch {
      return '';
    }
  });

  const viewerId = viewerProfile?.id || browserViewerId;
  const viewerName =
    viewerProfile?.displayName || customViewerName || 'StreamWilly Viewer';

  const [selectedCategory, setSelectedCategory] = useState<CategoryKey>('All');
  const [watchLaterIds, setWatchLaterIds] = useState<string[]>(() =>
    readJsonStorage(STORAGE_WATCH_LATER, [])
  );
  const [continueWatching, setContinueWatching] =
    useState<ContinueWatchingEntry | null>(() =>
      readJsonStorage(STORAGE_CONTINUE, null)
    );
  const [watchProgress, setWatchProgress] = useState<WatchProgressItem[]>(() =>
    readJsonStorage(STORAGE_WATCH_PROGRESS, [])
  );
  const [remindedIds, setRemindedIds] = useState<string[]>(() =>
    readJsonStorage(STORAGE_REMINDERS, [])
  );
  const [requestedTrailerIds, setRequestedTrailerIds] = useState<string[]>(() =>
    readJsonStorage(STORAGE_REQUESTED_TRAILERS, [])
  );

  // Quick Request Modal when triggered without title string
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [requestDraftTitle, setRequestDraftTitle] = useState('');
  const [requestDraftType, setRequestDraftType] = useState<'movie' | 'series'>('movie');
  const [requestSubmitting, setRequestSubmitting] = useState(false);

  // Settings preferences
  const [videoQuality, setVideoQuality] = useState('Auto (Recommended)');
  const [language, setLanguage] = useState('English');
  const [toast, setToast] = useState<string | null>(null);
  const [isLandscapePlayer, setIsLandscapePlayer] = useState(false);

  // AdMob Interstitial tracking (never overlaid on video)
  const [moviesWatchedCount, setMoviesWatchedCount] = useState(0);
  const [lastInterstitialAt, setLastInterstitialAt] = useState<number | null>(null);
  const [pendingInterstitialAction, setPendingInterstitialAction] = useState<
    (() => void) | null
  >(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2800);
  }, []);

  const allMovies = useMemo(
    () => [
      ...movies,
      ...tmdbTrendingMovies.filter(
        (tm) => !movies.some((m) => m.id === tm.id)
      ),
    ],
    [movies, tmdbTrendingMovies]
  );

  const allSeries = useMemo(
    () => [
      ...series,
      ...tmdbTrendingSeries.filter(
        (ts) => !series.some((s) => s.id === ts.id)
      ),
    ],
    [series, tmdbTrendingSeries]
  );

  const handleSignInProfile = async (params: {
    displayName: string;
    phoneNumber?: string;
    authMode: 'guest' | 'phone';
  }) => {
    const resp = await fetch('/api/profiles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: browserViewerId,
        displayName: params.displayName,
        phoneNumber: params.phoneNumber,
        authMode: params.authMode,
      }),
    });
    const data = await resp.json();
    if (!resp.ok || !data.profile) {
      throw new Error(data.error || 'Could not save profile.');
    }
    const saved = data.profile as ViewerProfile;
    setViewerProfile(saved);
    setCustomViewerName(saved.displayName);
    try {
      localStorage.setItem(STORAGE_VIEWER_PROFILE, JSON.stringify(saved));
      localStorage.setItem(STORAGE_VIEWER_NAME, saved.displayName);
    } catch {
      // ignore storage quota errors
    }
    showToast(`Signed in as ${saved.displayName}`);
  };

  const handleUpdateViewerName = (name: string) => {
    const clean = name.trim().slice(0, 40);
    setCustomViewerName(clean);
    try {
      if (clean) {
        localStorage.setItem(STORAGE_VIEWER_NAME, clean);
      } else {
        localStorage.removeItem(STORAGE_VIEWER_NAME);
      }
    } catch {
      // ignore
    }

    if (viewerProfile && clean) {
      const updatedProfile: ViewerProfile = {
        ...viewerProfile,
        displayName: clean,
        updatedAt: new Date().toISOString(),
      };
      setViewerProfile(updatedProfile);
      try {
        localStorage.setItem(
          STORAGE_VIEWER_PROFILE,
          JSON.stringify(updatedProfile)
        );
      } catch {
        // ignore
      }
      fetch('/api/profiles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: updatedProfile.id,
          displayName: clean,
          phoneNumber: updatedProfile.phoneNumber,
          authMode: updatedProfile.authMode,
        }),
      }).catch(() => {});
    }

    showToast(clean ? `Display name saved: ${clean}` : 'Display name reset');
  };

  const handleSignOutProfile = () => {
    setViewerProfile(null);
    setCustomViewerName('');
    try {
      localStorage.removeItem(STORAGE_VIEWER_PROFILE);
      localStorage.removeItem(STORAGE_VIEWER_NAME);
    } catch {
      // ignore
    }
    showToast('Signed out');
  };

  const fetchCatalog = useCallback(async () => {
    try {
      const [catResp, progResp] = await Promise.all([
        fetch(`/api/catalog?viewerId=${encodeURIComponent(viewerId)}`),
        fetch(`/api/watch-progress?viewerId=${encodeURIComponent(viewerId)}`),
      ]);
      if (catResp.ok) {
        const data = await catResp.json();
        setMovies(data.movies || []);
        setSeries(data.series || []);
        setTmdbTrendingMovies(data.tmdbTrending?.movies || []);
        setTmdbTrendingSeries(data.tmdbTrending?.series || []);
        setTrailers(data.trailers || []);
        setTrailerEngagement(data.trailerEngagement || {});
        setLocalAds(data.localAds || []);
        setAdConfig(data.adConfig || DEFAULT_AD_CONFIG);
        setYoutubeApiConfigured(Boolean(data.youtubeApiConfigured));
        setSubscribedToChannel(Boolean(data.subscribedByMe));
      }
      if (progResp.ok) {
        const progData = await progResp.json();
        if (Array.isArray(progData.items) && progData.items.length > 0) {
          setWatchProgress(progData.items);
          try {
            localStorage.setItem(
              STORAGE_WATCH_PROGRESS,
              JSON.stringify(progData.items)
            );
          } catch {
            // ignore
          }
        }
      }
    } finally {
      setLoading(false);
    }
  }, [viewerId]);

  useEffect(() => {
    void fetchCatalog();
  }, [fetchCatalog]);

  // Sync URL with /admin route
  useEffect(() => {
    const onPopState = () => {
      if (window.location.pathname === '/admin') {
        setScreen({ kind: 'admin' });
      } else {
        setScreen({ kind: 'tab', tab: 'home' });
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateTo = (next: ScreenMode) => {
    if (next.kind === 'admin' && window.location.pathname !== '/admin') {
      window.history.pushState({}, '', '/admin');
    } else if (next.kind !== 'admin' && window.location.pathname === '/admin') {
      window.history.pushState({}, '', '/');
    }
    setIsLandscapePlayer(false);
    setScreen(next);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const openMovieWithAdGate = (
    movie: MovieItem,
    fromHome: boolean,
    startSeconds = 0
  ) => {
    if (!movie.isTmdbTrending) {
      fetch(`/api/movies/${encodeURIComponent(movie.id)}/view`, {
        method: 'POST',
      }).catch(() => {});
    }

    const now = Date.now();
    const shouldFire = shouldShowInterstitial({
      adsEnabled: adConfig.adsEnabled,
      trigger: fromHome ? 'home_to_player' : 'after_movie',
      moviesWatchedCount,
      lastInterstitialAt,
      now,
    });

    const proceed = () => {
      navigateTo({
        kind: 'movie',
        movieId: movie.id,
        startSeconds: startSeconds > 0 ? startSeconds : undefined,
      });
    };

    if (shouldFire) {
      setLastInterstitialAt(now);
      setPendingInterstitialAction(() => proceed);
    } else {
      proceed();
    }
  };

  const openMovieDetails = (movie: MovieItem) => {
    navigateTo({ kind: 'movieDetails', movieId: movie.id });
  };

  const openMovieTrailer = (movie: MovieItem, trailerYoutubeId: string) => {
    navigateTo({
      kind: 'movie',
      movieId: movie.id,
      playTrailer: true,
      trailerYoutubeId,
    });
  };

  const openSeriesPage = (ser: SeriesItem, episodeId?: string) => {
    if (!ser.isTmdbTrending) {
      fetch(`/api/series/${encodeURIComponent(ser.id)}/view`, {
        method: 'POST',
      }).catch(() => {});
    }
    navigateTo({ kind: 'series', seriesId: ser.id, episodeId });
  };

  const handleMovieEnded = () => {
    const nextCount = moviesWatchedCount + 1;
    setMoviesWatchedCount(nextCount);
    const now = Date.now();
    if (
      shouldShowInterstitial({
        adsEnabled: adConfig.adsEnabled,
        trigger: 'after_movie',
        moviesWatchedCount: nextCount,
        lastInterstitialAt,
        now,
      })
    ) {
      setLastInterstitialAt(now);
      setMoviesWatchedCount(0);
      setPendingInterstitialAction(() => () => {});
    }
  };

  const handleToggleWatchLater = (itemId: string) => {
    setWatchLaterIds((prev) => {
      const exists = prev.includes(itemId);
      const next = exists
        ? prev.filter((id) => id !== itemId)
        : [itemId, ...prev];
      try {
        localStorage.setItem(STORAGE_WATCH_LATER, JSON.stringify(next));
      } catch {
        // ignore
      }
      showToast(exists ? 'Removed from My List' : 'Added to My List');
      return next;
    });
  };

  const upsertWatchProgress = useCallback(
    (entry: WatchProgressItem) => {
      setWatchProgress((prev) => {
        const next = [entry, ...prev.filter((w) => w.id !== entry.id)].slice(
          0,
          20
        );
        try {
          localStorage.setItem(STORAGE_WATCH_PROGRESS, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    []
  );

  const handleSaveMovieProgress = useCallback(
    (movie: MovieItem, positionSeconds: number, durationSeconds: number) => {
      const entry: WatchProgressItem = {
        id: `${viewerId}:movie:${movie.id}`,
        viewerId,
        itemType: 'movie',
        itemId: movie.id,
        title: movie.title,
        posterUrl: movie.posterUrl,
        backdropUrl: movie.backdropUrl || movie.posterUrl,
        positionSeconds: Math.max(1, Math.round(positionSeconds)),
        durationSeconds: Math.max(
          1,
          Math.round(durationSeconds || movie.durationSeconds || 5400)
        ),
        updatedAt: Date.now(),
      };
      upsertWatchProgress(entry);
      fetch('/api/watch-progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry),
      }).catch(() => {});
    },
    [upsertWatchProgress, viewerId]
  );

  const handleSaveSeriesProgress = useCallback(
    (entry: ContinueWatchingEntry) => {
      setContinueWatching(entry);
      try {
        localStorage.setItem(STORAGE_CONTINUE, JSON.stringify(entry));
      } catch {
        // ignore storage quota errors
      }

      const matchingSeries = allSeries.find((s) => s.id === entry.seriesId);
      const progressItem: WatchProgressItem = {
        id: `${viewerId}:series:${entry.seriesId}`,
        viewerId,
        itemType: 'series',
        itemId: entry.seriesId,
        title: matchingSeries?.title || entry.episodeTitle,
        posterUrl: matchingSeries?.posterUrl || '',
        backdropUrl: matchingSeries?.backdropUrl || matchingSeries?.posterUrl || '',
        seasonNumber: entry.seasonNumber,
        episodeId: entry.episodeId,
        episodeNumber: entry.episodeNumber,
        episodeTitle: entry.episodeTitle,
        positionSeconds: entry.positionSeconds,
        durationSeconds: Math.max(1, entry.durationSeconds || 2400),
        updatedAt: entry.updatedAt,
      };
      upsertWatchProgress(progressItem);
      fetch('/api/watch-progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(progressItem),
      }).catch(() => {});
    },
    [allSeries, upsertWatchProgress, viewerId]
  );

  const handleRemoveProgress = (item: WatchProgressItem) => {
    setWatchProgress((prev) => {
      const next = prev.filter((w) => w.id !== item.id && w.itemId !== item.itemId);
      try {
        localStorage.setItem(STORAGE_WATCH_PROGRESS, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    fetch(
      `/api/watch-progress/${encodeURIComponent(item.itemId)}?viewerId=${encodeURIComponent(viewerId)}`,
      { method: 'DELETE' }
    ).catch(() => {});
    showToast('Removed from Continue Watching');
  };

  const handleResumeProgress = (item: WatchProgressItem) => {
    if (item.itemType === 'movie') {
      const found = allMovies.find((m) => m.id === item.itemId);
      if (found) {
        openMovieWithAdGate(found, false, item.positionSeconds);
        return;
      }
      showToast('That title is no longer in the catalog');
      return;
    }

    const foundSeries = allSeries.find((s) => s.id === item.itemId);
    if (foundSeries) {
      openSeriesPage(foundSeries, item.episodeId);
      return;
    }
    showToast('That series is no longer in the catalog');
  };

  const submitMovieRequest = async (
    rawTitle: string,
    explicitType?: 'movie' | 'series'
  ) => {
    const cleanTitle = rawTitle.trim().slice(0, 160);
    if (!cleanTitle) return;
    const reqType: 'movie' | 'series' =
      explicitType ||
      (/\bseries|season|episode\b/i.test(cleanTitle) ? 'series' : 'movie');

    const resp = await fetch('/api/requests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        viewerId,
        requesterName: viewerName,
        trailerId: 'general-request',
        title: cleanTitle,
        type: reqType,
      }),
    });
    if (!resp.ok) {
      const data = await resp.json().catch(() => ({}));
      showToast(data.error || 'Could not send request');
      return;
    }
    showToast('Request Sent to Admin');
  };

  const handleRequestMovie = (title?: string) => {
    if (title && title.trim()) {
      void submitMovieRequest(title);
      return;
    }
    setRequestDraftTitle('');
    setRequestDraftType(screen.kind === 'tab' && screen.tab === 'series' ? 'series' : 'movie');
    setShowRequestModal(true);
  };

  const handleBrowseTrendingTmdb = async () => {
    try {
      const resp = await fetch('/api/tmdb/trending');
      if (!resp.ok) {
        showToast('Unable to load TMDB Trending right now');
        return;
      }
      const data = await resp.json();
      const nextMovies: MovieItem[] = data.movies || [];
      const nextSeries: SeriesItem[] = data.series || [];
      setTmdbTrendingMovies(nextMovies);
      setTmdbTrendingSeries(nextSeries);
      if (!data.configured || (nextMovies.length === 0 && nextSeries.length === 0)) {
        showToast('Add TMDB_API_KEY in Secrets to enable live TMDB Trending');
      } else {
        showToast(
          `Loaded ${nextMovies.length + nextSeries.length} Trending titles from TMDB`
        );
      }
    } catch {
      showToast('Network error loading TMDB Trending');
    }
  };

  const handleToggleRemind = (id: string) => {
    setRemindedIds((prev) => {
      const next = prev.includes(id)
        ? prev.filter((item) => item !== id)
        : [...prev, id];
      localStorage.setItem(STORAGE_REMINDERS, JSON.stringify(next));
      return next;
    });
  };

  const handleTrailerRequested = (trailerId: string) => {
    setRequestedTrailerIds((prev) => {
      if (prev.includes(trailerId)) return prev;
      const next = [trailerId, ...prev];
      localStorage.setItem(STORAGE_REQUESTED_TRAILERS, JSON.stringify(next));
      return next;
    });
  };

  const handleTrailerEngagementUpdate = (
    trailerId: string,
    patch: Partial<TrailerEngagementSummary>
  ) => {
    setTrailerEngagement((prev) => {
      const current = prev[trailerId] || {
        likesCount: 0,
        likedByMe: false,
        commentsCount: 0,
      };
      return {
        ...prev,
        [trailerId]: {
          ...current,
          ...patch,
        },
      };
    });
  };

  if (screen.kind === 'admin') {
    return (
      <AdminView
        onExitAdmin={() => navigateTo({ kind: 'tab', tab: 'home' })}
        onCatalogMutated={() => {
          void fetchCatalog();
        }}
      />
    );
  }

  const activeDetailsMovie =
    screen.kind === 'movieDetails'
      ? allMovies.find((m) => m.id === screen.movieId) || allMovies[0] || null
      : null;

  const activeMovie =
    screen.kind === 'movie'
      ? allMovies.find((m) => m.id === screen.movieId) || allMovies[0] || null
      : null;

  const activeSeries =
    screen.kind === 'series'
      ? allSeries.find((s) => s.id === screen.seriesId) || allSeries[0] || null
      : null;

  const activeTab: PrimaryTab | null =
    screen.kind === 'tab' ? screen.tab : null;

  const hideBottomNav = isLandscapePlayer;

  const relatedForActiveMovie = activeMovie
    ? allMovies.filter((m) => m.id !== activeMovie.id).slice(0, 10)
    : [];

  const similarForDetailsMovie = activeDetailsMovie
    ? allMovies
        .filter((m) => m.id !== activeDetailsMovie.id)
        .sort((a, b) => {
          const aMatch = a.category === activeDetailsMovie.category ? 1 : 0;
          const bMatch = b.category === activeDetailsMovie.category ? 1 : 0;
          return bMatch - aMatch || b.rating - a.rating;
        })
        .slice(0, 10)
    : [];

  const similarForActiveSeries = activeSeries
    ? allSeries
        .filter((s) => s.id !== activeSeries.id)
        .sort((a, b) => {
          const aMatch = a.category === activeSeries.category ? 1 : 0;
          const bMatch = b.category === activeSeries.category ? 1 : 0;
          return bMatch - aMatch || b.rating - a.rating;
        })
        .slice(0, 10)
    : [];

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white">
      {loading ? (
        <CatalogSkeleton />
      ) : (
        <main>
          {screen.kind === 'tab' && screen.tab === 'home' && (
            <HomeView
              movies={movies}
              series={series}
              tmdbTrendingMovies={tmdbTrendingMovies}
              tmdbTrendingSeries={tmdbTrendingSeries}
              localAds={localAds}
              adConfig={adConfig}
              selectedCategory={selectedCategory}
              watchProgress={watchProgress}
              myListIds={watchLaterIds}
              onSelectCategory={setSelectedCategory}
              onOpenSearch={() => navigateTo({ kind: 'search' })}
              onOpenSoon={() => navigateTo({ kind: 'soon' })}
              onOpenProfile={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onOpenFunZone={() => navigateTo({ kind: 'tab', tab: 'funzone' })}
              onSelectMovieDetails={openMovieDetails}
              onPlayMovie={(m, startSec) => openMovieWithAdGate(m, true, startSec || 0)}
              onSelectSeries={(s, episodeId) => openSeriesPage(s, episodeId)}
              onToggleMyList={handleToggleWatchLater}
              onResumeProgress={handleResumeProgress}
              onRemoveProgress={handleRemoveProgress}
              onRequestMovie={handleRequestMovie}
              onBrowseTrendingTmdb={handleBrowseTrendingTmdb}
            />
          )}

          {screen.kind === 'tab' && screen.tab === 'movies' && (
            <MoviesHubView
              movies={movies}
              tmdbTrendingMovies={tmdbTrendingMovies}
              selectedCategory={selectedCategory}
              watchProgress={watchProgress}
              myListIds={watchLaterIds}
              onSelectCategory={setSelectedCategory}
              onOpenSearch={() => navigateTo({ kind: 'search' })}
              onOpenProfile={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onOpenFunZone={() => navigateTo({ kind: 'tab', tab: 'funzone' })}
              onSelectMovieDetails={openMovieDetails}
              onPlayMovie={(m, startSec) => openMovieWithAdGate(m, true, startSec || 0)}
              onToggleMyList={handleToggleWatchLater}
              onResumeProgress={handleResumeProgress}
              onRemoveProgress={handleRemoveProgress}
              onRequestMovie={handleRequestMovie}
              onBrowseTrendingTmdb={handleBrowseTrendingTmdb}
            />
          )}

          {screen.kind === 'tab' && screen.tab === 'series' && (
            <SeriesHubView
              series={series}
              tmdbTrendingSeries={tmdbTrendingSeries}
              selectedCategory={selectedCategory}
              watchProgress={watchProgress}
              myListIds={watchLaterIds}
              onSelectCategory={setSelectedCategory}
              onOpenSearch={() => navigateTo({ kind: 'search' })}
              onOpenSoon={() => navigateTo({ kind: 'soon' })}
              onOpenProfile={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onOpenFunZone={() => navigateTo({ kind: 'tab', tab: 'funzone' })}
              onSelectSeries={(s, episodeId) => openSeriesPage(s, episodeId)}
              onToggleMyList={handleToggleWatchLater}
              onResumeProgress={handleResumeProgress}
              onRemoveProgress={handleRemoveProgress}
              onRequestMovie={handleRequestMovie}
              onBrowseTrendingTmdb={handleBrowseTrendingTmdb}
            />
          )}

          {screen.kind === 'tab' && screen.tab === 'funzone' && (
            <FunZoneView
              trailers={trailers}
              trailerEngagement={trailerEngagement}
              viewerId={viewerId}
              viewerName={viewerName}
              requestedTrailerIds={requestedTrailerIds}
              onTrailerRequested={(id) => handleTrailerRequested(id)}
              onTrailerEngagementUpdate={handleTrailerEngagementUpdate}
              onShowToast={showToast}
            />
          )}

          {screen.kind === 'tab' && screen.tab === 'profile' && (
            <ProfileView
              viewerProfile={viewerProfile}
              viewerId={viewerId}
              viewerName={viewerName}
              watchLaterCount={watchLaterIds.length}
              subscribedToChannel={subscribedToChannel}
              onSignInProfile={handleSignInProfile}
              onUpdateViewerName={handleUpdateViewerName}
              onSignOutProfile={handleSignOutProfile}
              onOpenSettings={() => navigateTo({ kind: 'settings' })}
              onOpenWatchLater={() => navigateTo({ kind: 'soon' })}
              onOpenAdmin={() => navigateTo({ kind: 'admin' })}
              onShowToast={showToast}
            />
          )}

          {screen.kind === 'settings' && (
            <SettingsView
              viewerProfile={viewerProfile}
              viewerName={viewerName}
              videoQuality={videoQuality}
              language={language}
              onBack={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onOpenFeedback={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onOpenProfile={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onOpenAdmin={() => navigateTo({ kind: 'admin' })}
              onChangeVideoQuality={(q) => {
                setVideoQuality(q);
                showToast(`Video quality set to ${q}`);
              }}
              onChangeLanguage={(lang) => {
                setLanguage(lang);
                showToast(`Language changed to ${lang}`);
              }}
              onLogout={() => {
                handleSignOutProfile();
                navigateTo({ kind: 'tab', tab: 'profile' });
              }}
            />
          )}

          {screen.kind === 'search' && (
            <SearchView
              movies={movies}
              series={series}
              tmdbTrendingMovies={tmdbTrendingMovies}
              tmdbTrendingSeries={tmdbTrendingSeries}
              youtubeApiConfigured={youtubeApiConfigured}
              onBack={() => navigateTo({ kind: 'tab', tab: 'home' })}
              onSelectMovieDetails={openMovieDetails}
              onPlayMovie={(m) => openMovieWithAdGate(m, false)}
              onSelectSeries={(s) => openSeriesPage(s)}
              onRequestTitle={(title) => handleRequestMovie(title)}
            />
          )}

          {screen.kind === 'soon' && (
            <SoonView
              watchLaterIds={watchLaterIds}
              movies={allMovies}
              series={allSeries}
              remindedIds={remindedIds}
              onToggleRemind={handleToggleRemind}
              onSelectMovie={(m) => openMovieDetails(m)}
              onSelectSeries={(s) => openSeriesPage(s)}
              onRemoveWatchLater={handleToggleWatchLater}
            />
          )}

          {screen.kind === 'movieDetails' && activeDetailsMovie && (
            <MovieDetailsView
              movie={activeDetailsMovie}
              similarMovies={similarForDetailsMovie}
              adConfig={adConfig}
              isInMyList={watchLaterIds.includes(activeDetailsMovie.id)}
              viewerId={viewerId}
              viewerName={viewerName}
              onBack={() => navigateTo({ kind: 'tab', tab: 'home' })}
              onPlayMovie={(m) => openMovieWithAdGate(m, false)}
              onWatchTrailer={openMovieTrailer}
              onToggleMyList={handleToggleWatchLater}
              onSelectMovieDetails={openMovieDetails}
              onShowToast={showToast}
            />
          )}

          {screen.kind === 'movie' && activeMovie && (
            <MoviePlayerView
              movie={activeMovie}
              relatedMovies={relatedForActiveMovie}
              adConfig={adConfig}
              isInWatchLater={watchLaterIds.includes(activeMovie.id)}
              initialStartSeconds={screen.startSeconds}
              initialMode={screen.playTrailer ? 'trailer' : 'movie'}
              initialTrailerYoutubeId={screen.trailerYoutubeId}
              viewerId={viewerId}
              viewerName={viewerName}
              onBack={() => navigateTo({ kind: 'movieDetails', movieId: activeMovie.id })}
              onToggleWatchLater={handleToggleWatchLater}
              onSelectRelated={(rel) => openMovieWithAdGate(rel, false)}
              onMovieEnded={handleMovieEnded}
              onSaveProgress={handleSaveMovieProgress}
              onLandscapeChange={setIsLandscapePlayer}
              onShowToast={showToast}
            />
          )}

          {screen.kind === 'series' && activeSeries && (
            <SeriesView
              series={activeSeries}
              similarSeries={similarForActiveSeries}
              adConfig={adConfig}
              initialEpisodeId={screen.episodeId}
              continueWatching={continueWatching}
              isInMyList={watchLaterIds.includes(activeSeries.id)}
              viewerId={viewerId}
              viewerName={viewerName}
              onBack={() => navigateTo({ kind: 'tab', tab: 'series' })}
              onOpenSearch={() => navigateTo({ kind: 'search' })}
              onOpenProfile={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onSaveProgress={handleSaveSeriesProgress}
              onToggleMyList={handleToggleWatchLater}
              onSelectSimilarSeries={(s) => openSeriesPage(s)}
              onLandscapeChange={setIsLandscapePlayer}
              onShowToast={showToast}
            />
          )}
        </main>
      )}

      {/* Offline Status Indicator */}
      <OfflineIndicator />

      {/* Quick Request Movie/Series Modal */}
      {showRequestModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Request a Movie or Series"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#141416] border border-white/15 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white">
                Request a Movie or Series
              </h2>
              <button
                type="button"
                onClick={() => setShowRequestModal(false)}
                aria-label="Close request modal"
                className="p-2 rounded-lg hover:bg-white/10 text-neutral-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!requestDraftTitle.trim() || requestSubmitting) return;
                setRequestSubmitting(true);
                try {
                  await submitMovieRequest(requestDraftTitle, requestDraftType);
                  setShowRequestModal(false);
                } finally {
                  setRequestSubmitting(false);
                }
              }}
              className="space-y-3"
            >
              <div className="flex gap-2">
                {(['movie', 'series'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setRequestDraftType(t)}
                    className={`flex-1 min-h-[40px] rounded-xl text-xs font-bold capitalize border transition-colors ${
                      requestDraftType === t
                        ? 'bg-[#E50914] border-[#E50914] text-white'
                        : 'bg-[#1D1D22] border-white/10 text-neutral-300'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <input
                type="text"
                autoFocus
                value={requestDraftTitle}
                onChange={(e) => setRequestDraftTitle(e.target.value)}
                placeholder="Enter movie or series title..."
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#1A1A1E] border border-white/15 focus:border-[#E50914] focus:outline-none text-sm text-white"
              />

              <button
                type="submit"
                disabled={requestSubmitting || !requestDraftTitle.trim()}
                className="w-full min-h-[44px] rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Send className="w-4 h-4" />
                <span>{requestSubmitting ? 'Sending...' : 'Send Request to Admin'}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-2rem)] px-4 py-2 rounded-xl bg-white text-black text-xs font-semibold shadow-lg text-center leading-snug"
        >
          {toast}
        </div>
      )}

      {/* Interstitial Ad Modal (never overlaid over an active video) */}
      <InterstitialAdModal
        open={Boolean(pendingInterstitialAction)}
        unitId={adConfig.interstitialUnitId}
        onClose={() => {
          const action = pendingInterstitialAction;
          setPendingInterstitialAction(null);
          action?.();
        }}
      />

      {/* Bottom Navigation: Strictly 5 tabs: Home, Movies, Series, FunZone, Profile */}
      {!hideBottomNav && (
        <nav
          aria-label="Primary navigation"
          className="fixed bottom-0 inset-x-0 z-40 bg-[#0F0F10]/95 backdrop-blur-md border-t border-white/10"
        >
          <div className="max-w-3xl mx-auto grid grid-cols-5 h-16">
            {(
              [
                { key: 'home', label: 'Home', icon: Home },
                { key: 'movies', label: 'Movies', icon: Film },
                { key: 'series', label: 'Series', icon: Tv },
                { key: 'funzone', label: 'FunZone', icon: Flame },
                { key: 'profile', label: 'Profile', icon: User },
              ] as const
            ).map(({ key, label, icon: Icon }) => {
              const active = activeTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => navigateTo({ kind: 'tab', tab: key })}
                  className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                    active ? 'text-[#E50914]' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}

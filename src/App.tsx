import { useCallback, useEffect, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { Film, Flame, Home, Tv, User } from 'lucide-react';
import { InterstitialAdModal } from './components/AdMobWidgets';
import { AdminView } from './components/AdminView';
import { FunZoneView } from './components/FunZoneView';
import { HomeView } from './components/HomeView';
import { MoviePlayerView } from './components/MoviePlayerView';
import { MoviesHubView } from './components/MoviesHubView';
import { OfflineIndicator } from './components/PWAInstallControls';
import { ProfileView } from './components/ProfileView';
import { SearchView } from './components/SearchView';
import { SeriesHubView } from './components/SeriesHubView';
import { SeriesView } from './components/SeriesView';
import { SettingsView } from './components/SettingsView';
import { SoonView } from './components/SoonView';
import { signOutFirebase, subscribeFirebaseAuth } from './firebase';
import type {
  AdConfig,
  AdminTrailer,
  CategoryKey,
  ContinueWatchingEntry,
  LocalAd,
  MovieItem,
  SeriesItem,
} from './types/streamwilly';
import { DEFAULT_AD_CONFIG, shouldShowInterstitial } from './utils/adsEngine';

type PrimaryTab = 'home' | 'movies' | 'series' | 'funzone' | 'profile';
type ScreenMode =
  | { kind: 'tab'; tab: PrimaryTab }
  | { kind: 'movie'; movieId: string }
  | { kind: 'series'; seriesId: string; episodeId?: string }
  | { kind: 'search' }
  | { kind: 'soon' }
  | { kind: 'settings' }
  | { kind: 'admin' };

const STORAGE_WATCH_LATER = 'streamwilly_watch_later_v1';
const STORAGE_CONTINUE = 'streamwilly_continue_watching_v1';
const STORAGE_REMINDERS = 'streamwilly_reminders_v1';
const STORAGE_VIEWER_ID = 'streamwilly_viewer_id_v1';
const STORAGE_VIEWER_NAME = 'streamwilly_viewer_name_v1';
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
  const [trailers, setTrailers] = useState<AdminTrailer[]>([]);
  const [localAds, setLocalAds] = useState<LocalAd[]>([]);
  const [adConfig, setAdConfig] = useState<AdConfig>(DEFAULT_AD_CONFIG);
  const [youtubeApiConfigured, setYoutubeApiConfigured] = useState(false);
  const [subscribedToChannel, setSubscribedToChannel] = useState(false);
  const [loading, setLoading] = useState(true);

  const [browserViewerId] = useState<string>(() => getOrCreateBrowserViewerId());
  const [customViewerName, setCustomViewerName] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_VIEWER_NAME) || '';
    } catch {
      return '';
    }
  });
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);

  const viewerId = firebaseUser?.uid || browserViewerId;
  const viewerName = firebaseUser?.displayName || customViewerName || 'StreamWilly Viewer';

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
    showToast(clean ? `Display name saved: ${clean}` : 'Display name reset');
  };

  const [selectedCategory, setSelectedCategory] = useState<CategoryKey>('All');
  const [watchLaterIds, setWatchLaterIds] = useState<string[]>(() =>
    readJsonStorage(STORAGE_WATCH_LATER, [])
  );
  const [continueWatching, setContinueWatching] =
    useState<ContinueWatchingEntry | null>(() =>
      readJsonStorage(STORAGE_CONTINUE, null)
    );
  const [remindedIds, setRemindedIds] = useState<string[]>(() =>
    readJsonStorage(STORAGE_REMINDERS, [])
  );
  const [requestedTrailerIds, setRequestedTrailerIds] = useState<string[]>(() =>
    readJsonStorage(STORAGE_REQUESTED_TRAILERS, [])
  );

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

  useEffect(() => {
    const unsub = subscribeFirebaseAuth((user, _ready, redirectError) => {
      setFirebaseUser(user);
      if (redirectError) {
        setToast(redirectError);
      }
    });
    return unsub;
  }, []);

  const fetchCatalog = useCallback(async () => {
    try {
      const resp = await fetch(`/api/catalog?viewerId=${encodeURIComponent(viewerId)}`);
      if (!resp.ok) return;
      const data = await resp.json();
      setMovies(data.movies || []);
      setSeries(data.series || []);
      setTrailers(data.trailers || []);
      setLocalAds(data.localAds || []);
      setAdConfig(data.adConfig || DEFAULT_AD_CONFIG);
      setYoutubeApiConfigured(Boolean(data.youtubeApiConfigured));
      setSubscribedToChannel(Boolean(data.subscribedByMe));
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

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2800);
  };

  const openMovieWithAdGate = (movie: MovieItem, fromHome: boolean) => {
    fetch(`/api/movies/${encodeURIComponent(movie.id)}/view`, {
      method: 'POST',
    }).catch(() => {});

    const now = Date.now();
    const shouldFire = shouldShowInterstitial({
      adsEnabled: adConfig.adsEnabled,
      trigger: fromHome ? 'home_to_player' : 'after_movie',
      moviesWatchedCount,
      lastInterstitialAt,
      now,
    });

    const proceed = () => {
      navigateTo({ kind: 'movie', movieId: movie.id });
    };

    if (shouldFire) {
      setLastInterstitialAt(now);
      setPendingInterstitialAction(() => proceed);
    } else {
      proceed();
    }
  };

  const openSeriesPage = (ser: SeriesItem, episodeId?: string) => {
    fetch(`/api/series/${encodeURIComponent(ser.id)}/view`, {
      method: 'POST',
    }).catch(() => {});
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

  const handleToggleWatchLater = (movieId: string) => {
    setWatchLaterIds((prev) => {
      const exists = prev.includes(movieId);
      const next = exists
        ? prev.filter((id) => id !== movieId)
        : [movieId, ...prev];
      localStorage.setItem(STORAGE_WATCH_LATER, JSON.stringify(next));
      showToast(exists ? 'Removed from Watch Later' : 'Added to Watch Later');
      return next;
    });
  };

  const handleSaveSeriesProgress = (entry: ContinueWatchingEntry) => {
    setContinueWatching(entry);
    try {
      localStorage.setItem(STORAGE_CONTINUE, JSON.stringify(entry));
    } catch {
      // ignore storage quota errors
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

  const activeMovie =
    screen.kind === 'movie'
      ? movies.find((m) => m.id === screen.movieId) || movies[0]
      : null;

  const activeSeries =
    screen.kind === 'series'
      ? series.find((s) => s.id === screen.seriesId) || series[0]
      : null;

  const activeTab: PrimaryTab | null =
    screen.kind === 'tab' ? screen.tab : null;

  const hideBottomNav = isLandscapePlayer;

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white">
      {loading ? (
        <div className="min-h-screen flex items-center justify-center">
          <div className="text-center space-y-2">
            <span className="font-display text-2xl font-extrabold text-white">
              Stream<span className="text-[#E50914]">WILLY</span>
            </span>
            <p className="text-xs text-neutral-400">Loading catalog...</p>
          </div>
        </div>
      ) : (
        <main>
          {screen.kind === 'tab' && screen.tab === 'home' && (
            <HomeView
              movies={movies}
              series={series}
              localAds={localAds}
              adConfig={adConfig}
              selectedCategory={selectedCategory}
              continueWatching={continueWatching}
              onSelectCategory={setSelectedCategory}
              onOpenSearch={() => navigateTo({ kind: 'search' })}
              onOpenProfile={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onSelectMovie={(m) => openMovieWithAdGate(m, true)}
              onSelectSeries={(s, episodeId) => openSeriesPage(s, episodeId)}
            />
          )}

          {screen.kind === 'tab' && screen.tab === 'movies' && (
            <MoviesHubView
              movies={movies}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              onOpenSearch={() => navigateTo({ kind: 'search' })}
              onOpenProfile={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onSelectMovie={(m) => openMovieWithAdGate(m, true)}
            />
          )}

          {screen.kind === 'tab' && screen.tab === 'series' && (
            <SeriesHubView
              series={series}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              onOpenSearch={() => navigateTo({ kind: 'search' })}
              onOpenProfile={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onSelectSeries={(s) => openSeriesPage(s)}
            />
          )}

          {screen.kind === 'tab' && screen.tab === 'funzone' && (
            <FunZoneView
              trailers={trailers}
              viewerId={viewerId}
              viewerName={viewerName}
              requestedTrailerIds={requestedTrailerIds}
              onTrailerRequested={(id) => handleTrailerRequested(id)}
              onShowToast={showToast}
            />
          )}

          {screen.kind === 'tab' && screen.tab === 'profile' && (
            <ProfileView
              firebaseUser={firebaseUser}
              viewerId={viewerId}
              viewerName={viewerName}
              watchLaterCount={watchLaterIds.length}
              subscribedToChannel={subscribedToChannel}
              onUpdateViewerName={handleUpdateViewerName}
              onOpenSettings={() => navigateTo({ kind: 'settings' })}
              onOpenWatchLater={() => navigateTo({ kind: 'soon' })}
              onOpenAdmin={() => navigateTo({ kind: 'admin' })}
              onShowToast={showToast}
            />
          )}

          {screen.kind === 'settings' && (
            <SettingsView
              firebaseUser={firebaseUser}
              videoQuality={videoQuality}
              language={language}
              onBack={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onOpenFeedback={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onOpenAdmin={() => navigateTo({ kind: 'admin' })}
              onShowToast={showToast}
              onChangeVideoQuality={(q) => {
                setVideoQuality(q);
                showToast(`Video quality set to ${q}`);
              }}
              onChangeLanguage={(lang) => {
                setLanguage(lang);
                showToast(`Language changed to ${lang}`);
              }}
              onLogout={() => {
                void signOutFirebase().catch(() => {});
                showToast('Signed out');
                navigateTo({ kind: 'tab', tab: 'home' });
              }}
            />
          )}

          {screen.kind === 'search' && (
            <SearchView
              movies={movies}
              series={series}
              youtubeApiConfigured={youtubeApiConfigured}
              onBack={() => navigateTo({ kind: 'tab', tab: 'home' })}
              onSelectMovie={(m) => openMovieWithAdGate(m, false)}
              onSelectSeries={(s) => openSeriesPage(s)}
            />
          )}

          {screen.kind === 'soon' && (
            <SoonView
              watchLaterIds={watchLaterIds}
              movies={movies}
              series={series}
              remindedIds={remindedIds}
              onToggleRemind={handleToggleRemind}
              onSelectMovie={(m) => openMovieWithAdGate(m, false)}
              onRemoveWatchLater={handleToggleWatchLater}
            />
          )}

          {screen.kind === 'movie' && activeMovie && (
            <MoviePlayerView
              movie={activeMovie}
              relatedMovies={movies
                .filter((m) => m.id !== activeMovie.id)
                .slice(0, 8)}
              adConfig={adConfig}
              isInWatchLater={watchLaterIds.includes(activeMovie.id)}
              viewerId={viewerId}
              viewerName={viewerName}
              onBack={() => navigateTo({ kind: 'tab', tab: 'home' })}
              onToggleWatchLater={handleToggleWatchLater}
              onSelectRelated={(rel) => openMovieWithAdGate(rel, false)}
              onMovieEnded={handleMovieEnded}
              onLandscapeChange={setIsLandscapePlayer}
              onShowToast={showToast}
            />
          )}

          {screen.kind === 'series' && activeSeries && (
            <SeriesView
              series={activeSeries}
              adConfig={adConfig}
              initialEpisodeId={screen.episodeId}
              continueWatching={continueWatching}
              viewerId={viewerId}
              viewerName={viewerName}
              onBack={() => navigateTo({ kind: 'tab', tab: 'home' })}
              onOpenSearch={() => navigateTo({ kind: 'search' })}
              onOpenProfile={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onSaveProgress={handleSaveSeriesProgress}
              onLandscapeChange={setIsLandscapePlayer}
              onShowToast={showToast}
            />
          )}
        </main>
      )}

      {/* Offline Status Indicator */}
      <OfflineIndicator />

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-2rem)] px-4 py-2 rounded-xl bg-white text-black text-xs font-semibold shadow-lg text-center leading-snug"
        >
          {toast}
        </div>
      )}

      {/* Interstitial Ad Modal (never overlaid over an active YouTube video) */}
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

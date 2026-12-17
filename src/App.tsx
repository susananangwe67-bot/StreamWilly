import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Film,
  Flame,
  Home,
  Lock,
  Send,
  ShieldAlert,
  Tv,
  User,
  X,
} from 'lucide-react';
import {
  ReportModal,
  ShareSheetModal,
  type ReportTarget,
  type ShareTarget,
} from './components/ActionModals';
import { AuthPages, type AuthModeView } from './components/AuthPages';
import { BongoMoviesView } from './components/BongoMoviesView';
import { MyDownloadsView } from './components/DownloadUi';
import { FbLiteModal } from './components/FbLiteModal';
const FunZoneView = lazy(() =>
  import('./components/FunZoneView').then((m) => ({ default: m.FunZoneView }))
);
import { HomeView } from './components/HomeView';
import { KidsPlayerView } from './components/KidsPlayerView';
import { KidsView } from './components/KidsView';
import {
  isKidsMovie,
  isNonKidsMovie,
  isNonKidsSeries,
  isNonKidsTrailer,
} from './utils/kidsFilter';
import { MovieDetailsView } from './components/MovieDetailsView';
import { MoviePlayerView } from './components/MoviePlayerView';
import { MoviesHubView } from './components/MoviesHubView';
import { CatalogSkeleton } from './components/NetflixUiParts';
import { PreRollAdPlayer } from './components/PreRollAdPlayer';
import { SplashScreen } from './components/SplashScreen';
import { getLocalMyList, toggleLocalMyList } from './utils/localEngagement';
import { ProfileView } from './components/ProfileView';
import { SearchView } from './components/SearchView';
import { SeriesHubView } from './components/SeriesHubView';
import { SeriesView } from './components/SeriesView';
import { SettingsView } from './components/SettingsView';
import { SoonView } from './components/SoonView';
import {
  ContactPageView,
  DownloadHistoryPageView,
  HelpCenterView,
  LegalPageView,
  MyListPageView,
} from './components/SupportPages';
import { WelcomeOverlay } from './components/WelcomeOverlay';
import type {
  AdConfig,
  AdminTrailer,
  CategoryKey,
  ContinueWatchingEntry,
  DownloadHistoryItem,
  HeroBannerConfig,
  HomeFilterKey,
  LocalAd,
  MovieItem,
  MyListItem,
  NotificationItem,
  SeriesFollowItem,
  SeriesItem,
  StreamWillySettings,
  UserAccountPublic,
  ViewerProfile,
  WatchProgressItem,
} from './types/streamwilly';
import {
  DEFAULT_AD_CONFIG,
  LOCAL_PREROLL_ROTATION_KEY,
  LOCAL_PREROLL_STORAGE_KEY,
  selectEligiblePreRollAd,
} from './utils/adsEngine';
import {
  clearPersistedUserSession,
  loadPersistedUserSession,
  savePersistedUserSession,
} from './utils/authFlow';
import { resolveTmdbKeyWithSource } from './utils/adminVault';
import { listOfflineDownloads } from './utils/download';
import { isFbLiteUserAgent } from './utils/fbLite';
import { DEFAULT_HERO_BANNER_CONFIG } from './utils/frontPageSelection';
import {
  ADMIN_SESSION_AUTH_KEY,
  getAdminLockoutState,
  hasStoredAdminPassword,
  recordFailedAdminLogin,
  resetAdminLockout,
  setStoredAdminPassword,
  verifyStoredAdminPassword,
} from './utils/secretAdminTrigger';
import {
  WELCOME_STORAGE_KEY,
  loadLocalSettings,
  saveLocalSettings,
} from './utils/settings';
import {
  fetchMoviesFromSupabase,
  recordViewToSupabase,
} from './utils/supabaseClient';
import { visitorTracker } from './utils/visitorTracker';

const AdminView = lazy(() =>
  import('./components/AdminView').then((m) => ({ default: m.AdminView }))
);

type PrimaryTab = 'home' | 'movies' | 'series' | 'funzone' | 'profile';
type ScreenMode =
  | { kind: 'tab'; tab: PrimaryTab }
  | { kind: 'bongoMovies' }
  | { kind: 'kids' }
  | { kind: 'kidsPlayer'; movieId: string }
  | { kind: 'movieDetails'; movieId: string }
  | {
      kind: 'movie';
      movieId: string;
      startSeconds?: number;
      playTrailer?: boolean;
      trailerYoutubeId?: string;
    }
  | { kind: 'series'; seriesId: string; episodeId?: string }
  | { kind: 'watchSlug'; slugId: string }
  | { kind: 'search' }
  | { kind: 'soon' }
  | { kind: 'settings' }
  | { kind: 'myDownloads' }
  | { kind: 'downloadHistory' }
  | { kind: 'myList' }
  | { kind: 'help' }
  | { kind: 'contact' }
  | { kind: 'legal'; mode: 'terms' | 'privacy' }
  | { kind: 'auth'; mode: AuthModeView; email?: string }
  | { kind: 'admin' }
  | { kind: 'notFound' };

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
const STORAGE_GUEST_BANNER_DISMISSED = 'streamwilly_guest_banner_dismissed_v1';
const STORAGE_CACHED_CATALOG = 'streamwilly_cached_catalog_v1';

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

function parseUrlToScreen(pathname: string): ScreenMode {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/') return { kind: 'tab', tab: 'home' };
  if (clean === '/admin') {
    if (typeof window !== 'undefined') {
      window.history.replaceState({}, '', '/');
    }
    return { kind: 'tab', tab: 'home' };
  }
  if (clean === '/admin-secret-2026') return { kind: 'admin' };
  if (clean === '/bongo-movies') return { kind: 'bongoMovies' };
  if (clean === '/kids') return { kind: 'kids' };
  if (clean.startsWith('/kids/watch/')) {
    const movieId = decodeURIComponent(clean.slice('/kids/watch/'.length));
    if (movieId) return { kind: 'kidsPlayer', movieId };
  }
  if (clean === '/my-downloads') return { kind: 'myDownloads' };
  if (clean === '/downloads-history') return { kind: 'downloadHistory' };
  if (clean === '/my-list') return { kind: 'myList' };
  if (clean === '/settings') return { kind: 'settings' };
  if (clean === '/help') return { kind: 'help' };
  if (clean === '/contact') return { kind: 'contact' };
  if (clean === '/terms') return { kind: 'legal', mode: 'terms' };
  if (clean === '/privacy') return { kind: 'legal', mode: 'privacy' };
  if (clean === '/signup') return { kind: 'auth', mode: 'signup' };
  if (clean === '/login') return { kind: 'auth', mode: 'login' };
  if (clean === '/verify') return { kind: 'auth', mode: 'verify' };
  if (clean === '/forgot-password') return { kind: 'auth', mode: 'forgot' };
  if (clean === '/reset-password') return { kind: 'auth', mode: 'reset' };
  if (clean.startsWith('/watch/')) {
    const slugId = decodeURIComponent(clean.slice('/watch/'.length));
    if (slugId) return { kind: 'watchSlug', slugId };
  }
  return { kind: 'notFound' };
}

function screenToUrl(next: ScreenMode): string {
  switch (next.kind) {
    case 'admin':
      return '/admin-secret-2026';
    case 'bongoMovies':
      return '/bongo-movies';
    case 'kids':
      return '/kids';
    case 'kidsPlayer':
      return `/kids/watch/${encodeURIComponent(next.movieId)}`;
    case 'myDownloads':
      return '/my-downloads';
    case 'downloadHistory':
      return '/downloads-history';
    case 'myList':
      return '/my-list';
    case 'settings':
      return '/settings';
    case 'help':
      return '/help';
    case 'contact':
      return '/contact';
    case 'legal':
      return next.mode === 'terms' ? '/terms' : '/privacy';
    case 'auth':
      if (next.mode === 'signup') return '/signup';
      if (next.mode === 'login') return '/login';
      if (next.mode === 'verify') return '/verify';
      if (next.mode === 'forgot') return '/forgot-password';
      return '/reset-password';
    case 'movieDetails':
    case 'movie':
      return `/watch/${encodeURIComponent(next.movieId)}`;
    case 'series':
      return `/watch/${encodeURIComponent(next.seriesId)}`;
    case 'watchSlug':
      return `/watch/${encodeURIComponent(next.slugId)}`;
    default:
      return '/';
  }
}

function hasSeenWelcomeOverlay(): boolean {
  try {
    return localStorage.getItem(WELCOME_STORAGE_KEY) === 'true';
  } catch {
    return true;
  }
}

export default function App() {
  const [screen, setScreen] = useState<ScreenMode>(() => {
    if (typeof window !== 'undefined') {
      return parseUrlToScreen(window.location.pathname);
    }
    return { kind: 'tab', tab: 'home' };
  });

  const [showWelcome, setShowWelcome] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const clean = window.location.pathname.replace(/\/+$/, '');
      if (clean === '/admin-secret-2026' || clean === '/admin') {
        return false;
      }
    }
    return !hasSeenWelcomeOverlay();
  });

  const [movies, setMovies] = useState<MovieItem[]>([]);
  const [series, setSeries] = useState<SeriesItem[]>([]);
  const [tmdbTrendingMovies, setTmdbTrendingMovies] = useState<MovieItem[]>([]);
  const [tmdbTrendingSeries, setTmdbTrendingSeries] = useState<SeriesItem[]>([]);
  const [tmdbPopularMovies, setTmdbPopularMovies] = useState<MovieItem[]>([]);
  const [tmdbTopRatedMovies, setTmdbTopRatedMovies] = useState<MovieItem[]>([]);
  const [tmdbActionMovies, setTmdbActionMovies] = useState<MovieItem[]>([]);
  const [tmdbComedyMovies, setTmdbComedyMovies] = useState<MovieItem[]>([]);
  const [tmdbError, setTmdbError] = useState<string | null>(null);
  const [heroBanner, setHeroBanner] = useState<HeroBannerConfig>(
    DEFAULT_HERO_BANNER_CONFIG
  );
  const [frontPageIds, setFrontPageIds] = useState<string[]>([]);
  const [frontPagePinnedIds, setFrontPagePinnedIds] = useState<string[]>([]);
  const [frontPageOverrides, setFrontPageOverrides] = useState<
    Record<string, boolean>
  >({});
  const [trailers, setTrailers] = useState<AdminTrailer[]>([]);
  const [trailerEngagement, setTrailerEngagement] = useState<
    Record<string, TrailerEngagementSummary>
  >({});
  const [localAds, setLocalAds] = useState<LocalAd[]>([]);
  const [adConfig, setAdConfig] = useState<AdConfig>(DEFAULT_AD_CONFIG);
  const [youtubeApiConfigured, setYoutubeApiConfigured] = useState(false);
  const [subscribedToChannel, setSubscribedToChannel] = useState(false);
  const [loading, setLoading] = useState(true);

  // Account Auth State
  const [user, setUser] = useState<UserAccountPublic | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [settings, setSettings] = useState<StreamWillySettings>(() =>
    loadLocalSettings()
  );
  const [myList, setMyList] = useState<MyListItem[]>([]);
  const [follows, setFollows] = useState<SeriesFollowItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [downloadHistory, setDownloadHistory] = useState<DownloadHistoryItem[]>(
    []
  );
  const [offlineDownloadsCount, setOfflineDownloadsCount] = useState(0);
  const [guestBannerDismissed, setGuestBannerDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_GUEST_BANNER_DISMISSED) === '1';
    } catch {
      return false;
    }
  });

  // Guest Viewer Profile State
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

  const viewerId = user?.id || viewerProfile?.id || browserViewerId;
  const viewerName =
    user?.name ||
    viewerProfile?.displayName ||
    customViewerName ||
    'StreamWilly Viewer';

  const [selectedFilter, setSelectedFilter] = useState<HomeFilterKey>('All');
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

  // Modals
  const [shareTarget, setShareTarget] = useState<ShareTarget | null>(null);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [requestDraftTitle, setRequestDraftTitle] = useState('');
  const [requestDraftType, setRequestDraftType] = useState<'movie' | 'series'>(
    'movie'
  );
  const [requestSubmitting, setRequestSubmitting] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [isLandscapePlayer, setIsLandscapePlayer] = useState(false);

  // FB Lite ONLY popup state
  const isFbLite = useMemo(() => isFbLiteUserAgent(), []);
  const [fbLitePendingAction, setFbLitePendingAction] = useState<{
    run: () => void;
  } | null>(null);

  // Pre-Roll Local Ad state & rotation index
  const [lastPreRollAdAt, setLastPreRollAdAt] = useState<number | null>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_PREROLL_STORAGE_KEY);
      const parsed = raw ? Number(raw) : NaN;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    } catch {
      return null;
    }
  });
  const [preRollRotationIndex, setPreRollRotationIndex] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_PREROLL_ROTATION_KEY);
      const parsed = raw ? Number(raw) : 0;
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    } catch {
      return 0;
    }
  });
  const [pendingPreRoll, setPendingPreRoll] = useState<{
    ad: LocalAd;
    onComplete: () => void;
  } | null>(null);

  // Secret Admin Password Lock state (ONLY for /admin-secret-2026)
  const [adminUnlocked, setAdminUnlocked] = useState<boolean>(() => {
    try {
      return (
        typeof sessionStorage !== 'undefined' &&
        sessionStorage.getItem(ADMIN_SESSION_AUTH_KEY) === '1'
      );
    } catch {
      return false;
    }
  });
  const [adminHasPassword, setAdminHasPassword] = useState<boolean>(() =>
    hasStoredAdminPassword()
  );
  const [adminPinInput, setAdminPinInput] = useState('');
  const [adminConfirmPinInput, setAdminConfirmPinInput] = useState('');
  const [adminPinError, setAdminPinError] = useState<string | null>(null);
  const [adminLockout, setAdminLockout] = useState(() => getAdminLockoutState());

  useEffect(() => {
    if (!adminLockout.isLocked) return;
    const timer = window.setInterval(() => {
      setAdminLockout(getAdminLockoutState());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [adminLockout.isLocked]);

  const showToast = useCallback((msg: string, durationMs = 2800) => {
    setToast(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, durationMs);
  }, []);

  const showDownloadComingSoon = useCallback(() => {
    showToast('Download Coming Soon', 2000);
  }, [showToast]);

  const kidsMovies = useMemo(() => movies.filter(isKidsMovie), [movies]);
  const mainCatalogMovies = useMemo(() => movies.filter(isNonKidsMovie), [movies]);
  const mainCatalogSeries = useMemo(() => series.filter(isNonKidsSeries), [series]);
  const nonKidsTmdbTrendingMovies = useMemo(
    () => tmdbTrendingMovies.filter(isNonKidsMovie),
    [tmdbTrendingMovies]
  );
  const nonKidsTmdbTrendingSeries = useMemo(
    () => tmdbTrendingSeries.filter(isNonKidsSeries),
    [tmdbTrendingSeries]
  );
  const nonKidsTmdbPopularMovies = useMemo(
    () => tmdbPopularMovies.filter(isNonKidsMovie),
    [tmdbPopularMovies]
  );
  const nonKidsTmdbTopRatedMovies = useMemo(
    () => tmdbTopRatedMovies.filter(isNonKidsMovie),
    [tmdbTopRatedMovies]
  );
  const nonKidsTmdbActionMovies = useMemo(
    () => tmdbActionMovies.filter(isNonKidsMovie),
    [tmdbActionMovies]
  );
  const nonKidsTmdbComedyMovies = useMemo(
    () => tmdbComedyMovies.filter(isNonKidsMovie),
    [tmdbComedyMovies]
  );
  const nonKidsTrailers = useMemo(
    () => trailers.filter((t) => isNonKidsTrailer(t, kidsMovies)),
    [trailers, kidsMovies]
  );

  const allMovies = useMemo(() => {
    const seen = new Set<string>();
    const combined: MovieItem[] = [];
    for (const m of [...mainCatalogMovies, ...nonKidsTmdbTrendingMovies]) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      combined.push(m);
    }
    return combined;
  }, [mainCatalogMovies, nonKidsTmdbTrendingMovies]);

  const allSeries = useMemo(() => {
    const seen = new Set<string>();
    const combined: SeriesItem[] = [];
    for (const s of [...mainCatalogSeries, ...nonKidsTmdbTrendingSeries]) {
      if (seen.has(s.id)) continue;
      seen.add(s.id);
      combined.push(s);
    }
    return combined;
  }, [mainCatalogSeries, nonKidsTmdbTrendingSeries]);

  const [localMyListIds, setLocalMyListIds] = useState<string[]>(() => getLocalMyList());

  const myListIds = useMemo(() => {
    const merged = new Set<string>(localMyListIds);
    if (user) {
      for (const item of myList) merged.add(item.contentId);
    }
    return Array.from(merged);
  }, [user, myList, localMyListIds]);

  const followSeriesIds = useMemo(
    () => follows.map((f) => f.seriesId),
    [follows]
  );

  const hubCategory: CategoryKey =
    selectedFilter === 'Hollywood Action' ||
    selectedFilter === 'Nollywood' ||
    selectedFilter === 'Bollywood' ||
    selectedFilter === 'Kenyan Movies'
      ? selectedFilter
      : 'All';

  const refreshAccountCollections = useCallback(async (token: string | null) => {
    if (!token) return;
    const headers: HeadersInit = { Authorization: `Bearer ${token}` };
    const [listResp, folResp, notifResp, histResp] = await Promise.all([
      fetch('/api/my-list', { credentials: 'include', headers }),
      fetch('/api/follows', { credentials: 'include', headers }),
      fetch('/api/notifications', { credentials: 'include', headers }),
      fetch('/api/download-history', { credentials: 'include', headers }),
    ]);
    if (listResp.ok) {
      const d = await listResp.json();
      setMyList(d.items || []);
    }
    if (folResp.ok) {
      const d = await folResp.json();
      setFollows(d.items || []);
    }
    if (notifResp.ok) {
      const d = await notifResp.json();
      setNotifications(d.items || []);
    }
    if (histResp.ok) {
      const d = await histResp.json();
      setDownloadHistory(d.items || []);
    }
  }, []);

  const refreshOfflineCount = useCallback(async () => {
    const rows = await listOfflineDownloads();
    setOfflineDownloadsCount(rows.length);
  }, []);

  // Bootstrap persisted user session & refresh from /api/auth/me
  useEffect(() => {
    let active = true;
    const localSession = loadPersistedUserSession();
    if (localSession?.user && localSession?.token) {
      setUser(localSession.user);
      setAuthToken(localSession.token);
      if (localSession.settings) {
        setSettings(localSession.settings);
        saveLocalSettings(localSession.settings);
      }
      void refreshAccountCollections(localSession.token);
    }

    fetch('/api/auth/me', { credentials: 'include' })
      .then(async (r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d || !d.user) return;
        setUser(d.user);
        setAuthToken(d.token || null);
        if (d.settings) {
          setSettings(d.settings);
          saveLocalSettings(d.settings);
        }
        if (d.token) {
          savePersistedUserSession({
            user: d.user,
            token: d.token,
            settings: d.settings || null,
          });
        }
        void refreshAccountCollections(d.token || null);
      })
      .catch(() => {});

    void refreshOfflineCount();
    return () => {
      active = false;
    };
  }, [refreshAccountCollections, refreshOfflineCount]);

  const handleUpdateSettings = useCallback(
    (next: StreamWillySettings) => {
      setSettings(next);
      saveLocalSettings(next);
      if (user && authToken) {
        fetch('/api/user-settings', {
          method: 'PUT',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify(next),
        }).catch(() => {});
      }
    },
    [user, authToken]
  );

  const navigateTo = useCallback((next: ScreenMode) => {
    const nextUrl = screenToUrl(next);
    if (
      typeof window !== 'undefined' &&
      next.kind !== 'notFound' &&
      window.location.pathname !== nextUrl
    ) {
      window.history.pushState({}, '', nextUrl);
    }
    setIsLandscapePlayer(false);
    setScreen(next);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const handleAuthSuccess = (payload: {
    user: UserAccountPublic;
    token: string;
    settings?: StreamWillySettings | null;
  }) => {
    savePersistedUserSession(payload);
    setUser(payload.user);
    setAuthToken(payload.token);
    if (payload.settings) {
      setSettings(payload.settings);
      saveLocalSettings(payload.settings);
    }
    void refreshAccountCollections(payload.token);
    navigateTo({ kind: 'tab', tab: 'home' });
  };

  const handleLogoutUser = async () => {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
    }).catch(() => {});
    clearPersistedUserSession();
    setUser(null);
    setAuthToken(null);
    setMyList([]);
    setFollows([]);
    setNotifications([]);
    setDownloadHistory([]);
    showToast('Logged out');
  };

  const handleDeleteAccount = async (): Promise<boolean> => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (authToken) {
      headers.Authorization = `Bearer ${authToken}`;
    }
    const resp = await fetch('/api/auth/account', {
      method: 'DELETE',
      credentials: 'include',
      headers,
      body: JSON.stringify({ confirmation: 'DELETE' }),
    });
    if (!resp.ok) {
      showToast('Could not delete account.');
      return false;
    }
    clearPersistedUserSession();
    setUser(null);
    setAuthToken(null);
    setMyList([]);
    setFollows([]);
    setNotifications([]);
    setDownloadHistory([]);
    showToast('Account deleted.');
    navigateTo({ kind: 'tab', tab: 'home' });
    return true;
  };

  const handleToggleMyList = async (
    contentId: string,
    contentType: 'movie' | 'series' = 'movie'
  ) => {
    // 1. Always update localStorage immediately (no login required!)
    const localRes = toggleLocalMyList(contentId);
    setLocalMyListIds(localRes.list);
    showToast(localRes.added ? 'Added to My List' : 'Removed from My List');

    // 2. If logged in, also sync to backend account My List
    if (!user || !authToken) return;
    try {
      const resp = await fetch('/api/my-list/toggle', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ contentId, contentType }),
      });
      if (resp.ok) {
        const data = await resp.json();
        setMyList(data.items || []);
      }
    } catch {
      // keep localStorage state
    }
  };

  const handleToggleFollowSeries = async (seriesId: string) => {
    if (!user || !authToken) {
      showToast('Create account to follow series');
      return;
    }
    try {
      const resp = await fetch('/api/follows/toggle', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ seriesId }),
      });
      if (!resp.ok) {
        showToast('Could not update follow');
        return;
      }
      const data = await resp.json();
      setFollows(data.items || []);
      showToast(
        data.following
          ? 'Following! You will be notified of new episodes.'
          : 'Unfollowed series'
      );
    } catch {
      showToast('Network error updating follow');
    }
  };

  const handleMarkNotificationRead = (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
    if (authToken) {
      fetch(`/api/notifications/${encodeURIComponent(id)}/read`, {
        method: 'PATCH',
        credentials: 'include',
        headers: { Authorization: `Bearer ${authToken}` },
      }).catch(() => {});
    }
  };

  const handleMarkAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    if (authToken) {
      fetch('/api/notifications/read-all', {
        method: 'PATCH',
        credentials: 'include',
        headers: { Authorization: `Bearer ${authToken}` },
      }).catch(() => {});
    }
  };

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
      // ignore
    }
    showToast(`Saved display name: ${saved.displayName}`);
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
    showToast('Cleared guest display profile');
  };

  const fetchCatalog = useCallback(async () => {
    let loadedFromBackend = false;
    let resolvedMovies: MovieItem[] = [];
    let resolvedSeries: SeriesItem[] = [];
    try {
      const [catResp, progResp] = await Promise.all([
        fetch(`/api/catalog?viewerId=${encodeURIComponent(viewerId)}`),
        fetch(`/api/watch-progress?viewerId=${encodeURIComponent(viewerId)}`),
      ]);
      if (catResp.ok) {
        const data = await catResp.json().catch(() => null);
        if (data && Array.isArray(data.movies)) {
          loadedFromBackend = true;
          const backendMovies = data.movies as MovieItem[];
          if (data.supabaseMoviesOk === false) {
            const sbRes = await fetchMoviesFromSupabase();
            if (sbRes.ok && sbRes.movies.length > 0) {
              const seen = new Set(backendMovies.map((m) => m.title.toLowerCase()));
              resolvedMovies = [
                ...backendMovies,
                ...sbRes.movies.filter((sm) => !seen.has(sm.title.toLowerCase())),
              ];
            } else {
              resolvedMovies = backendMovies;
            }
          } else {
            resolvedMovies = backendMovies;
          }
          resolvedSeries = data.series || [];
          setMovies(resolvedMovies);
          setSeries(resolvedSeries);
          setTmdbTrendingMovies(data.tmdbTrending?.movies || []);
          setTmdbTrendingSeries(data.tmdbTrending?.series || []);
          setTmdbPopularMovies(data.tmdbTrending?.popular || []);
          setTmdbTopRatedMovies(data.tmdbTrending?.topRated || []);
          setTmdbActionMovies(data.tmdbTrending?.action || []);
          setTmdbComedyMovies(data.tmdbTrending?.comedy || []);
          setTmdbError(data.tmdbError || null);
          const resolvedSource =
            data.tmdbKeySource || resolveTmdbKeyWithSource().source;
          console.log(`TMDB Key loaded from: ${resolvedSource}`);
          if (data.tmdbError) {
            console.error(
              `TMDB Error: ${data.tmdbStatusCode ?? ''} ${data.tmdbError}`.trim()
            );
          }
          if (data.heroBanner) setHeroBanner(data.heroBanner);
          if (Array.isArray(data.frontPageIds)) setFrontPageIds(data.frontPageIds);
          if (Array.isArray(data.frontPagePinnedIds)) {
            setFrontPagePinnedIds(data.frontPagePinnedIds);
          }
          if (data.frontPageOverrides && typeof data.frontPageOverrides === 'object') {
            setFrontPageOverrides(data.frontPageOverrides);
          }
          setTrailers(data.trailers || []);
          setTrailerEngagement(data.trailerEngagement || {});
          setLocalAds(data.localAds || []);
          setAdConfig(data.adConfig || DEFAULT_AD_CONFIG);
          setYoutubeApiConfigured(Boolean(data.youtubeApiConfigured));
          setSubscribedToChannel(Boolean(data.subscribedByMe));
        }
      }
      if (progResp.ok) {
        const progData = await progResp.json().catch(() => null);
        if (progData && Array.isArray(progData.items) && progData.items.length > 0) {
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
    } catch {
      // Fall back to Supabase or offline cache
    }

    if (!loadedFromBackend) {
      try {
        const sbRes = await fetchMoviesFromSupabase();
        if (sbRes.ok) {
          loadedFromBackend = true;
          resolvedMovies = sbRes.movies;
          setMovies(resolvedMovies);
          if (sbRes.funZoneTrailers && sbRes.funZoneTrailers.length > 0) {
            setTrailers(sbRes.funZoneTrailers);
          }
        }
      } catch {
        // Offline fallback below
      }
    }

    if (loadedFromBackend) {
      try {
        localStorage.setItem(
          STORAGE_CACHED_CATALOG,
          JSON.stringify({ movies: resolvedMovies, series: resolvedSeries })
        );
      } catch {
        // ignore storage quota errors
      }
    } else {
      const cached = readJsonStorage<{
        movies?: MovieItem[];
        series?: SeriesItem[];
      } | null>(STORAGE_CACHED_CATALOG, null);
      if (cached) {
        if (Array.isArray(cached.movies)) setMovies(cached.movies);
        if (Array.isArray(cached.series)) setSeries(cached.series);
      }
    }

    setLoading(false);
  }, [viewerId]);

  useEffect(() => {
    void fetchCatalog();
  }, [fetchCatalog]);

  // Sync URL with SPA routes + browser back/forward
  useEffect(() => {
    const onPopState = () => {
      setScreen(parseUrlToScreen(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Lightweight anonymous live visitor tracking (never blocks streaming, skips secret Admin)
  useEffect(() => {
    if (screen.kind === 'admin') {
      visitorTracker.stop();
      return;
    }

    let page = 'Home';
    let movieWatched = '';

    if (screen.kind === 'tab') {
      const tabNames: Record<PrimaryTab, string> = {
        home: 'Home',
        movies: 'Movies',
        series: 'Series',
        funzone: 'FunZone',
        profile: 'Profile',
      };
      page = tabNames[screen.tab] || 'Home';
    } else if (screen.kind === 'bongoMovies') {
      page = 'Bongo Movies';
    } else if (screen.kind === 'kids' || screen.kind === 'kidsPlayer') {
      page = 'Kids';
    } else if (screen.kind === 'movieDetails') {
      const m = allMovies.find((item) => item.id === screen.movieId);
      page = m ? `Details` : 'Movie Details';
    } else if (screen.kind === 'movie') {
      const m = allMovies.find((item) => item.id === screen.movieId);
      page = 'Movie';
      movieWatched = m ? m.title : 'Movie';
    } else if (screen.kind === 'series') {
      const s = allSeries.find((item) => item.id === screen.seriesId);
      page = 'Series';
      movieWatched = s ? s.title : 'Series';
    } else if (screen.kind === 'search') {
      page = 'Search';
    } else if (screen.kind === 'settings') {
      page = 'Settings';
    } else if (screen.kind === 'soon') {
      page = 'Coming Soon';
    }

    visitorTracker.start({ page, movieWatched });
    visitorTracker.update({ page, movieWatched });
  }, [screen, allMovies, allSeries]);

  // Resolve /watch/:slugId once catalog loads
  useEffect(() => {
    if (screen.kind !== 'watchSlug' || loading) return;
    const foundSeries = allSeries.find((s) => s.id === screen.slugId);
    if (foundSeries) {
      setScreen({ kind: 'series', seriesId: foundSeries.id });
      return;
    }
    const foundKids = kidsMovies.find((m) => m.id === screen.slugId);
    if (foundKids) {
      setScreen({ kind: 'kidsPlayer', movieId: foundKids.id });
      return;
    }
    const foundMovie = allMovies.find((m) => m.id === screen.slugId);
    if (foundMovie) {
      if (isFbLite) {
        setFbLitePendingAction({
          run: () => setScreen({ kind: 'movieDetails', movieId: foundMovie.id }),
        });
        setScreen({ kind: 'tab', tab: 'home' });
      } else {
        setScreen({ kind: 'movieDetails', movieId: foundMovie.id });
      }
      return;
    }
    setScreen({ kind: 'tab', tab: 'home' });
  }, [screen, loading, allMovies, allSeries, kidsMovies, isFbLite]);

  const lastTrackedViewRef = useRef<{ key: string; at: number }>({
    key: '',
    at: 0,
  });

  const trackPlayView = useCallback(
    (target: {
      movieId: string;
      title: string;
      category: string;
      posterUrl?: string;
      itemType: 'movie' | 'series' | 'trailer';
    }) => {
      const cleanId = String(target.movieId || '').trim();
      if (!cleanId) return;
      const now = Date.now();
      const dedupeKey = `${cleanId}|${user?.id || viewerId}`;
      if (
        lastTrackedViewRef.current.key === dedupeKey &&
        now - lastTrackedViewRef.current.at < 1500
      ) {
        return;
      }
      lastTrackedViewRef.current = { key: dedupeKey, at: now };

      const payload = {
        movie_id: cleanId,
        user_id: user?.id || viewerId || null,
        title: target.title,
        category: target.category,
        poster_url: target.posterUrl,
        item_type: target.itemType,
      };

      fetch('/api/views', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
        .then((r) => {
          if (!r.ok) {
            void recordViewToSupabase({
              movie_id: cleanId,
              user_id: payload.user_id,
            }).catch(() => {});
          }
        })
        .catch(() => {
          void recordViewToSupabase({
            movie_id: cleanId,
            user_id: payload.user_id,
          }).catch(() => {});
        });
    },
    [user?.id, viewerId]
  );

  const runWithPreRollAd = useCallback(
    (proceed: () => void, movieId?: string) => {
      const now = Date.now();
      const eligibleAd = selectEligiblePreRollAd({
        localAds,
        lastPreRollAdAt,
        movieId,
        rotationIndex: preRollRotationIndex,
        now,
      });

      if (!eligibleAd) {
        proceed();
        return;
      }

      const nextRotation = preRollRotationIndex + 1;
      setPreRollRotationIndex(nextRotation);
      setLastPreRollAdAt(now);
      try {
        localStorage.setItem(LOCAL_PREROLL_STORAGE_KEY, String(now));
        localStorage.setItem(LOCAL_PREROLL_ROTATION_KEY, String(nextRotation));
      } catch {
        // ignore storage quota errors
      }
      setPendingPreRoll({ ad: eligibleAd, onComplete: proceed });
    },
    [localAds, lastPreRollAdAt, preRollRotationIndex]
  );

  const openMovieWithAdGate = (
    movie: MovieItem,
    _fromHome: boolean,
    startSeconds = 0
  ) => {
    const startPlayback = () => {
      trackPlayView({
        movieId: movie.id,
        title: movie.title,
        category: movie.category,
        posterUrl: movie.posterUrl,
        itemType: 'movie',
      });

      runWithPreRollAd(() => {
        navigateTo({
          kind: 'movie',
          movieId: movie.id,
          startSeconds: startSeconds > 0 ? startSeconds : undefined,
        });
      }, movie.id);
    };

    if (isFbLite) {
      setFbLitePendingAction({ run: startPlayback });
      return;
    }

    startPlayback();
  };

  const openMovieDetails = (movie: MovieItem) => {
    const proceedDetails = () => {
      navigateTo({ kind: 'movieDetails', movieId: movie.id });
    };

    if (isFbLite) {
      setFbLitePendingAction({ run: proceedDetails });
      return;
    }

    proceedDetails();
  };

  const openMovieTrailer = (movie: MovieItem, trailerYoutubeId: string) => {
    const startTrailer = () => {
      trackPlayView({
        movieId: movie.id,
        title: movie.title,
        category: movie.category,
        posterUrl: movie.posterUrl,
        itemType: 'movie',
      });
      navigateTo({
        kind: 'movie',
        movieId: movie.id,
        playTrailer: true,
        trailerYoutubeId,
      });
    };

    if (isFbLite) {
      setFbLitePendingAction({ run: startTrailer });
      return;
    }

    startTrailer();
  };

  const openSeriesPage = (ser: SeriesItem, episodeId?: string) => {
    if (episodeId) {
      const startEpisode = () => {
        trackPlayView({
          movieId: ser.id,
          title: ser.title,
          category: ser.category,
          posterUrl: ser.posterUrl,
          itemType: 'series',
        });
        runWithPreRollAd(() => {
          navigateTo({ kind: 'series', seriesId: ser.id, episodeId });
        }, ser.id);
      };

      if (isFbLite) {
        setFbLitePendingAction({ run: startEpisode });
        return;
      }

      startEpisode();
      return;
    }
    navigateTo({ kind: 'series', seriesId: ser.id, episodeId });
  };

  const handleMovieEnded = () => {
    // No post-movie interstitials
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
      showToast(exists ? 'Removed from Watch Later' : 'Added to Watch Later');
      return next;
    });
  };

  const upsertWatchProgress = useCallback((entry: WatchProgressItem) => {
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
  }, []);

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
        backdropUrl:
          matchingSeries?.backdropUrl || matchingSeries?.posterUrl || '',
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
      const next = prev.filter(
        (w) => w.id !== item.id && w.itemId !== item.itemId
      );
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
    setRequestDraftType(
      screen.kind === 'tab' && screen.tab === 'series' ? 'series' : 'movie'
    );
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
      if (
        !data.configured ||
        (nextMovies.length === 0 && nextSeries.length === 0)
      ) {
        showToast('Configure TMDB Key in Admin Vault to enable live Trending');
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

  const handleSelectGenreAndGoHome = (genre: string) => {
    setSelectedFilter(genre as HomeFilterKey);
    navigateTo({ kind: 'tab', tab: 'home' });
  };

  const handleSelectFilterChip = (nextFilter: HomeFilterKey) => {
    setSelectedFilter(nextFilter);
    if (screen.kind === 'bongoMovies' || screen.kind === 'kids') {
      navigateTo({ kind: 'tab', tab: 'home' });
    }
  };

  const handleAdminLogout = () => {
    try {
      sessionStorage.removeItem(ADMIN_SESSION_AUTH_KEY);
    } catch {
      // ignore
    }
    setAdminUnlocked(false);
    setAdminPinInput('');
    setAdminConfirmPinInput('');
    setAdminPinError(null);
    navigateTo({ kind: 'tab', tab: 'home' });
  };

  // Strict code-split Secret Admin Gate (/admin-secret-2026 ONLY)
  if (screen.kind === 'admin') {
    if (!adminUnlocked) {
      return (
        <div
          data-testid="admin-lock-screen"
          className="min-h-screen bg-[#0A0A0A] text-white flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-3xl bg-[#141416] border border-white/15 p-6 space-y-5 shadow-2xl">
            <div className="text-center space-y-2">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-[#E50914]/15 border border-[#E50914]/40 flex items-center justify-center text-[#E50914]">
                <Lock className="w-6 h-6" />
              </div>
              <h1 className="font-display text-2xl font-extrabold text-white">
                StreamWilly Admin
              </h1>
              <p className="text-sm text-neutral-400">
                {adminHasPassword
                  ? 'Enter your Admin password to unlock.'
                  : 'Create your Admin password for first-time setup.'}
              </p>
            </div>

            {!adminHasPassword ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = adminPinInput.trim();
                  if (clean.length < 4) {
                    setAdminPinError('Password must be at least 4 characters.');
                    return;
                  }
                  if (clean !== adminConfirmPinInput.trim()) {
                    setAdminPinError('Passwords do not match.');
                    return;
                  }
                  setStoredAdminPassword(clean);
                  resetAdminLockout();
                  setAdminHasPassword(true);
                  try {
                    sessionStorage.setItem(ADMIN_SESSION_AUTH_KEY, '1');
                  } catch {
                    // ignore
                  }
                  setAdminUnlocked(true);
                  setAdminPinInput('');
                  setAdminConfirmPinInput('');
                  setAdminPinError(null);
                }}
                className="space-y-3"
              >
                <input
                  type="password"
                  autoFocus
                  value={adminPinInput}
                  onChange={(e) => {
                    setAdminPinInput(e.target.value);
                    if (adminPinError) setAdminPinError(null);
                  }}
                  placeholder="Create Admin Password (min 4 chars)"
                  data-testid="admin-create-password-input"
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#0A0A0A] border border-white/15 focus:border-[#E50914] focus:outline-none text-base text-white"
                />
                <input
                  type="password"
                  value={adminConfirmPinInput}
                  onChange={(e) => {
                    setAdminConfirmPinInput(e.target.value);
                    if (adminPinError) setAdminPinError(null);
                  }}
                  placeholder="Confirm Admin Password"
                  data-testid="admin-confirm-password-input"
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#0A0A0A] border border-white/15 focus:border-[#E50914] focus:outline-none text-base text-white"
                />
                {adminPinError && (
                  <p
                    data-testid="admin-password-error"
                    className="text-xs font-semibold text-[#ff5a5f] text-center"
                  >
                    {adminPinError}
                  </p>
                )}
                <button
                  type="submit"
                  data-testid="admin-create-password-submit"
                  className="w-full py-3.5 min-h-[48px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-base font-bold transition-colors"
                >
                  Save &amp; Enter Admin
                </button>
              </form>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const lock = getAdminLockoutState();
                  if (lock.isLocked) {
                    setAdminLockout(lock);
                    setAdminPinError(
                      `Locked. Try again in ${lock.remainingSeconds}s`
                    );
                    return;
                  }
                  if (verifyStoredAdminPassword(adminPinInput)) {
                    resetAdminLockout();
                    setAdminLockout(getAdminLockoutState());
                    try {
                      sessionStorage.setItem(ADMIN_SESSION_AUTH_KEY, '1');
                    } catch {
                      // ignore
                    }
                    setAdminUnlocked(true);
                    setAdminPinInput('');
                    setAdminPinError(null);
                  } else {
                    const nextLock = recordFailedAdminLogin();
                    setAdminLockout(nextLock);
                    setAdminPinError(
                      nextLock.isLocked
                        ? `Too many wrong attempts. Locked for ${nextLock.remainingSeconds}s`
                        : `Wrong Password (${3 - nextLock.failedAttempts} attempts left)`
                    );
                  }
                }}
                className="space-y-3"
              >
                <input
                  type="password"
                  autoFocus
                  disabled={adminLockout.isLocked}
                  value={adminPinInput}
                  onChange={(e) => {
                    setAdminPinInput(e.target.value);
                    if (adminPinError) setAdminPinError(null);
                  }}
                  placeholder="Enter Admin Password"
                  data-testid="admin-password-input"
                  className="w-full min-h-[48px] px-4 rounded-xl bg-[#0A0A0A] border border-white/15 focus:border-[#E50914] focus:outline-none text-base text-white text-center tracking-widest disabled:opacity-50"
                />

                {adminLockout.isLocked ? (
                  <p
                    data-testid="admin-lockout-message"
                    className="text-xs font-bold text-[#ff5a5f] text-center"
                  >
                    Too many wrong attempts. Try again in {adminLockout.remainingSeconds}s
                  </p>
                ) : (
                  adminPinError && (
                    <p
                      data-testid="admin-password-error"
                      className="text-xs font-semibold text-[#ff5a5f] text-center"
                    >
                      {adminPinError}
                    </p>
                  )
                )}

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    data-testid="admin-password-cancel"
                    onClick={() => navigateTo({ kind: 'tab', tab: 'home' })}
                    className="py-3.5 min-h-[48px] rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-bold transition-colors"
                  >
                    Back to Home
                  </button>
                  <button
                    type="submit"
                    disabled={adminLockout.isLocked}
                    data-testid="admin-password-unlock"
                    className="py-3.5 min-h-[48px] rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-50 text-white text-sm font-bold transition-colors"
                  >
                    Unlock
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      );
    }

    return (
      <Suspense fallback={<CatalogSkeleton />}>
        <AdminView
          onExitAdmin={() => navigateTo({ kind: 'tab', tab: 'home' })}
          onLogout={handleAdminLogout}
          onCatalogMutated={() => {
            void fetchCatalog();
          }}
        />
      </Suspense>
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

  const activeKidsMovie =
    screen.kind === 'kidsPlayer'
      ? kidsMovies.find((m) => m.id === screen.movieId) || kidsMovies[0] || null
      : null;

  const activeTab: PrimaryTab | null =
    screen.kind === 'tab' ? screen.tab : null;

  const hideBottomNav =
    isLandscapePlayer ||
    screen.kind === 'kidsPlayer' ||
    screen.kind === 'auth' ||
    screen.kind === 'notFound';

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
      <SplashScreen />
      {loading && screen.kind !== 'notFound' ? (
        <CatalogSkeleton />
      ) : (
        <main>
          {screen.kind === 'notFound' && (
            <div
              data-testid="page-not-found"
              className="min-h-screen flex flex-col items-center justify-center p-6 text-center space-y-4"
            >
              <div className="w-14 h-14 rounded-2xl bg-[#E50914]/15 border border-[#E50914]/40 flex items-center justify-center text-[#E50914]">
                <ShieldAlert className="w-7 h-7" />
              </div>
              <h1 className="font-display text-2xl font-extrabold text-white">
                Page Not Found
              </h1>
              <p className="text-[15px] text-neutral-400 max-w-xs">
                The page you requested does not exist on StreamWilly.
              </p>
              <button
                type="button"
                onClick={() => navigateTo({ kind: 'tab', tab: 'home' })}
                className="py-3.5 px-6 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-[16px] font-bold inline-flex items-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Home</span>
              </button>
            </div>
          )}

          {screen.kind === 'tab' && screen.tab === 'home' && (
            <HomeView
              movies={mainCatalogMovies}
              series={mainCatalogSeries}
              tmdbTrendingMovies={nonKidsTmdbTrendingMovies}
              tmdbTrendingSeries={nonKidsTmdbTrendingSeries}
              tmdbPopularMovies={nonKidsTmdbPopularMovies}
              tmdbTopRatedMovies={nonKidsTmdbTopRatedMovies}
              tmdbActionMovies={nonKidsTmdbActionMovies}
              tmdbComedyMovies={nonKidsTmdbComedyMovies}
              tmdbError={tmdbError}
              onRetryCatalog={() => void fetchCatalog()}
              heroBanner={heroBanner}
              frontPageIds={frontPageIds}
              frontPagePinnedIds={frontPagePinnedIds}
              frontPageOverrides={frontPageOverrides}
              localAds={localAds}
              adConfig={adConfig}
              settings={settings}
              user={user}
              notifications={notifications}
              selectedFilter={selectedFilter}
              watchProgress={watchProgress}
              myListIds={myListIds}
              guestBannerDismissed={guestBannerDismissed}
              onDismissGuestBanner={() => {
                setGuestBannerDismissed(true);
                try {
                  localStorage.setItem(STORAGE_GUEST_BANNER_DISMISSED, '1');
                } catch {
                  // ignore
                }
              }}
              onSelectFilter={handleSelectFilterChip}
              onOpenSearch={() => navigateTo({ kind: 'search' })}
              onOpenBongoMovies={() => navigateTo({ kind: 'bongoMovies' })}
              onOpenKids={() => navigateTo({ kind: 'kids' })}
              onOpenSoon={() => navigateTo({ kind: 'soon' })}
              onOpenMyList={() => navigateTo({ kind: 'myList' })}
              onOpenProfile={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onOpenSettings={() => navigateTo({ kind: 'settings' })}
              onOpenFunZone={() => navigateTo({ kind: 'tab', tab: 'funzone' })}
              onOpenLogin={() => navigateTo({ kind: 'auth', mode: 'login' })}
              onOpenSignup={() => navigateTo({ kind: 'auth', mode: 'signup' })}
              onLogoutUser={() => void handleLogoutUser()}
              onMarkNotificationRead={handleMarkNotificationRead}
              onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
              onSelectMovieDetails={(m) => openMovieDetails(m)}
              onPlayMovie={(m, startSec) =>
                openMovieWithAdGate(m, true, startSec || 0)
              }
              onSelectSeries={(s, episodeId) => openSeriesPage(s, episodeId)}
              onToggleMyList={(id, type) => void handleToggleMyList(id, type)}
              onDownloadMovie={showDownloadComingSoon}
              onShareTitle={(target) => setShareTarget(target)}
              onResumeProgress={handleResumeProgress}
              onRemoveProgress={handleRemoveProgress}
              onRequestMovie={handleRequestMovie}
              onBrowseTrendingTmdb={handleBrowseTrendingTmdb}
              onOpenHelp={() => navigateTo({ kind: 'help' })}
              onOpenContact={() => navigateTo({ kind: 'contact' })}
              onOpenTerms={() => navigateTo({ kind: 'legal', mode: 'terms' })}
              onOpenPrivacy={() =>
                navigateTo({ kind: 'legal', mode: 'privacy' })
              }
              onOpenAboutWelcome={() => setShowWelcome(true)}
              onOpenMyDownloads={() => navigateTo({ kind: 'myDownloads' })}
              onShowToast={showToast}
            />
          )}

          {screen.kind === 'bongoMovies' && (
            <BongoMoviesView
              user={user}
              onBackHome={() => navigateTo({ kind: 'tab', tab: 'home' })}
              onOpenSearch={() => navigateTo({ kind: 'search' })}
              onOpenProfile={() => navigateTo({ kind: 'tab', tab: 'profile' })}
            />
          )}

          {screen.kind === 'kids' && (
            <KidsView
              movies={kidsMovies}
              onBackHome={() => navigateTo({ kind: 'tab', tab: 'home' })}
              onSelectMovieDetails={(m) => navigateTo({ kind: 'kidsPlayer', movieId: m.id })}
              onPlayMovie={(m) => navigateTo({ kind: 'kidsPlayer', movieId: m.id })}
            />
          )}

          {screen.kind === 'kidsPlayer' && activeKidsMovie && (
            <KidsPlayerView
              movie={activeKidsMovie}
              kidsMovies={kidsMovies}
              onBackToKids={() => navigateTo({ kind: 'kids' })}
              onSelectKidsMovie={(m) => navigateTo({ kind: 'kidsPlayer', movieId: m.id })}
            />
          )}

          {screen.kind === 'tab' && screen.tab === 'movies' && (
            <MoviesHubView
              movies={mainCatalogMovies}
              tmdbTrendingMovies={nonKidsTmdbTrendingMovies}
              heroBanner={heroBanner}
              localAds={localAds}
              frontPageIds={frontPageIds}
              frontPageOverrides={frontPageOverrides}
              selectedCategory={hubCategory}
              watchProgress={watchProgress}
              myListIds={myListIds}
              onSelectCategory={(cat) => setSelectedFilter(cat)}
              onOpenSearch={() => navigateTo({ kind: 'search' })}
              onOpenProfile={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onOpenFunZone={() => navigateTo({ kind: 'tab', tab: 'funzone' })}
              onSelectMovieDetails={(m) => openMovieDetails(m)}
              onPlayMovie={(m, startSec) =>
                openMovieWithAdGate(m, true, startSec || 0)
              }
              onToggleMyList={(id) => void handleToggleMyList(id, 'movie')}
              onResumeProgress={handleResumeProgress}
              onRemoveProgress={handleRemoveProgress}
              onRequestMovie={handleRequestMovie}
              onBrowseTrendingTmdb={handleBrowseTrendingTmdb}
            />
          )}

          {screen.kind === 'tab' && screen.tab === 'series' && (
            <SeriesHubView
              series={mainCatalogSeries}
              tmdbTrendingSeries={nonKidsTmdbTrendingSeries}
              heroBanner={heroBanner}
              frontPageIds={frontPageIds}
              frontPageOverrides={frontPageOverrides}
              selectedCategory={hubCategory}
              watchProgress={watchProgress}
              myListIds={myListIds}
              onSelectCategory={(cat) => setSelectedFilter(cat)}
              onOpenSearch={() => navigateTo({ kind: 'search' })}
              onOpenSoon={() => navigateTo({ kind: 'soon' })}
              onOpenProfile={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onOpenFunZone={() => navigateTo({ kind: 'tab', tab: 'funzone' })}
              onSelectSeries={(s, episodeId) => openSeriesPage(s, episodeId)}
              onToggleMyList={(id) => void handleToggleMyList(id, 'series')}
              onResumeProgress={handleResumeProgress}
              onRemoveProgress={handleRemoveProgress}
              onRequestMovie={handleRequestMovie}
              onBrowseTrendingTmdb={handleBrowseTrendingTmdb}
            />
          )}

          {screen.kind === 'tab' && screen.tab === 'funzone' && (
            <Suspense
              fallback={
                <div className="min-h-[70vh] bg-[#0A0A0A] p-4 space-y-4">
                  <div className="h-8 w-40 rounded-lg bg-white/10 animate-pulse" />
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div
                        key={i}
                        className="aspect-[3/4] rounded-xl bg-white/10 animate-pulse"
                      />
                    ))}
                  </div>
                </div>
              }
            >
              <FunZoneView
              trailers={nonKidsTrailers}
              uploadedMovies={mainCatalogMovies}
              uploadedSeries={mainCatalogSeries}
              trailerEngagement={trailerEngagement}
              viewerId={viewerId}
              viewerName={viewerName}
              requestedTrailerIds={requestedTrailerIds}
              onTrailerRequested={(id) => handleTrailerRequested(id)}
              onWatchFullMovie={(movie) => openMovieWithAdGate(movie, false)}
              onWatchFullSeries={(ser) => openSeriesPage(ser)}
              onTrailerEngagementUpdate={handleTrailerEngagementUpdate}
              onTrackTrailerPlay={(trl) =>
                trackPlayView({
                  movieId: trl.id,
                  title: trl.title,
                  category: trl.funZoneCategory || trl.category,
                  posterUrl: trl.posterUrl,
                  itemType:
                    trl.typeLabel === 'Series' || trl.mediaType === 'tv'
                      ? 'series'
                      : 'trailer',
                })
              }
              onShowToast={showToast}
            />
            </Suspense>
          )}

          {screen.kind === 'tab' && screen.tab === 'profile' && (
            <ProfileView
              user={user}
              viewerProfile={viewerProfile}
              viewerId={viewerId}
              viewerName={viewerName}
              watchLaterCount={watchLaterIds.length}
              myListCount={myList.length}
              offlineDownloadsCount={offlineDownloadsCount}
              downloadHistoryCount={downloadHistory.length}
              subscribedToChannel={subscribedToChannel}
              onSignInProfile={handleSignInProfile}
              onUpdateViewerName={handleUpdateViewerName}
              onSignOutProfile={handleSignOutProfile}
              onOpenLogin={() => navigateTo({ kind: 'auth', mode: 'login' })}
              onOpenSignup={() => navigateTo({ kind: 'auth', mode: 'signup' })}
              onLogoutAccount={() => void handleLogoutUser()}
              onOpenMyList={() => navigateTo({ kind: 'myList' })}
              onOpenMyDownloads={() => navigateTo({ kind: 'myDownloads' })}
              onOpenDownloadHistory={() =>
                navigateTo({ kind: 'downloadHistory' })
              }
              onOpenHelp={() => navigateTo({ kind: 'help' })}
              onOpenSettings={() => navigateTo({ kind: 'settings' })}
              onOpenWatchLater={() => navigateTo({ kind: 'soon' })}
              onShowToast={showToast}
            />
          )}

          {screen.kind === 'settings' && (
            <SettingsView
              settings={settings}
              user={user}
              onUpdateSettings={handleUpdateSettings}
              onBack={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onOpenMyDownloads={() => navigateTo({ kind: 'myDownloads' })}
              onOpenHelp={() => navigateTo({ kind: 'help' })}
              onOpenTerms={() => navigateTo({ kind: 'legal', mode: 'terms' })}
              onOpenPrivacy={() =>
                navigateTo({ kind: 'legal', mode: 'privacy' })
              }
              onOpenAboutWelcome={() => setShowWelcome(true)}
              onOpenLogin={() => navigateTo({ kind: 'auth', mode: 'login' })}
              onOpenSignup={() => navigateTo({ kind: 'auth', mode: 'signup' })}
              onLogoutUser={() => void handleLogoutUser()}
              onDeleteAccount={handleDeleteAccount}
              onToast={showToast}
            />
          )}

          {screen.kind === 'myDownloads' && (
            <MyDownloadsView
              settings={settings}
              onBack={() => {
                void refreshOfflineCount();
                navigateTo({ kind: 'tab', tab: 'profile' });
              }}
              onToast={showToast}
            />
          )}

          {screen.kind === 'downloadHistory' && (
            <DownloadHistoryPageView
              user={user}
              history={downloadHistory}
              onBack={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onOpenMyDownloads={() => navigateTo({ kind: 'myDownloads' })}
              onLogin={() => navigateTo({ kind: 'auth', mode: 'login' })}
            />
          )}

          {screen.kind === 'myList' && (
            <MyListPageView
              user={user}
              myList={myList}
              movies={allMovies}
              series={allSeries}
              onOpenMovie={openMovieDetails}
              onOpenSeries={(s) => openSeriesPage(s)}
              onToggleMyList={(id, type) => void handleToggleMyList(id, type)}
              onLogin={() => navigateTo({ kind: 'auth', mode: 'login' })}
              onSignup={() => navigateTo({ kind: 'auth', mode: 'signup' })}
              onBack={() => navigateTo({ kind: 'tab', tab: 'home' })}
            />
          )}

          {screen.kind === 'help' && (
            <HelpCenterView
              onBack={() => navigateTo({ kind: 'tab', tab: 'home' })}
              onContactSupport={() => navigateTo({ kind: 'contact' })}
            />
          )}

          {screen.kind === 'contact' && (
            <ContactPageView
              user={user}
              onBack={() => navigateTo({ kind: 'tab', tab: 'home' })}
              onToast={showToast}
            />
          )}

          {screen.kind === 'legal' && (
            <LegalPageView
              mode={screen.mode}
              onBack={() => navigateTo({ kind: 'tab', tab: 'home' })}
            />
          )}

          {screen.kind === 'auth' && (
            <AuthPages
              mode={screen.mode}
              initialEmail={screen.email}
              onNavigateMode={(nextMode, email) =>
                navigateTo({ kind: 'auth', mode: nextMode, email })
              }
              onNavigateTerms={() =>
                navigateTo({ kind: 'legal', mode: 'terms' })
              }
              onNavigatePrivacy={() =>
                navigateTo({ kind: 'legal', mode: 'privacy' })
              }
              onBackHome={() => navigateTo({ kind: 'tab', tab: 'home' })}
              onAuthSuccess={handleAuthSuccess}
              onToast={showToast}
            />
          )}

          {screen.kind === 'search' && (
            <SearchView
              movies={mainCatalogMovies}
              series={mainCatalogSeries}
              tmdbTrendingMovies={nonKidsTmdbTrendingMovies}
              tmdbTrendingSeries={nonKidsTmdbTrendingSeries}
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
              blockAds={settings.blockAds}
              isInMyList={myListIds.includes(activeDetailsMovie.id)}
              myListIds={myListIds}
              viewerId={viewerId}
              viewerName={viewerName}
              user={user}
              authToken={authToken}
              onBack={() => navigateTo({ kind: 'tab', tab: 'home' })}
              onPlayMovie={(m) => openMovieWithAdGate(m, false)}
              onWatchTrailer={openMovieTrailer}
              onDownloadMovie={showDownloadComingSoon}
              onShareTitle={(target) => setShareTarget(target)}
              onReportTitle={(target) => setReportTarget(target)}
              onToggleMyList={(id) => void handleToggleMyList(id, 'movie')}
              onSelectMovieDetails={(m) => openMovieDetails(m)}
              onSelectGenre={handleSelectGenreAndGoHome}
              onRequireLogin={() =>
                navigateTo({ kind: 'auth', mode: 'login' })
              }
              onShowToast={showToast}
            />
          )}

          {screen.kind === 'movie' && activeMovie && (
            <MoviePlayerView
              movie={activeMovie}
              relatedMovies={relatedForActiveMovie}
              adConfig={adConfig}
              settings={settings}
              isInWatchLater={myListIds.includes(activeMovie.id)}
              myListIds={myListIds}
              initialStartSeconds={screen.startSeconds}
              initialMode={screen.playTrailer ? 'trailer' : 'movie'}
              initialTrailerYoutubeId={screen.trailerYoutubeId}
              viewerId={viewerId}
              viewerName={viewerName}
              user={user}
              authToken={authToken}
              onBack={() =>
                navigateTo({ kind: 'movieDetails', movieId: activeMovie.id })
              }
              onToggleWatchLater={(id) => void handleToggleMyList(id, 'movie')}
              onDownloadMovie={showDownloadComingSoon}
              onShareTitle={(target) => setShareTarget(target)}
              onReportTitle={(target) => setReportTarget(target)}
              onSelectRelated={(rel) => openMovieWithAdGate(rel, false)}
              onSelectGenre={handleSelectGenreAndGoHome}
              onMovieEnded={handleMovieEnded}
              onSaveProgress={handleSaveMovieProgress}
              onLandscapeChange={setIsLandscapePlayer}
              onRequireLogin={() =>
                navigateTo({ kind: 'auth', mode: 'login' })
              }
              onOpenSignup={() => navigateTo({ kind: 'auth', mode: 'signup' })}
              onShowToast={showToast}
            />
          )}

          {screen.kind === 'series' && activeSeries && (
            <SeriesView
              series={activeSeries}
              similarSeries={similarForActiveSeries}
              adConfig={adConfig}
              settings={settings}
              initialEpisodeId={screen.episodeId}
              continueWatching={continueWatching}
              isInMyList={myListIds.includes(activeSeries.id)}
              isFollowing={followSeriesIds.includes(activeSeries.id)}
              myListIds={myListIds}
              viewerId={viewerId}
              viewerName={viewerName}
              user={user}
              authToken={authToken}
              onBack={() => navigateTo({ kind: 'tab', tab: 'series' })}
              onOpenSearch={() => navigateTo({ kind: 'search' })}
              onOpenProfile={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onSaveProgress={handleSaveSeriesProgress}
              onToggleMyList={(id) => void handleToggleMyList(id, 'series')}
              onToggleFollow={(id) => void handleToggleFollowSeries(id)}
              onOpenSeriesDownload={showDownloadComingSoon}
              onShareTitle={(target) => setShareTarget(target)}
              onReportTitle={(target) => setReportTarget(target)}
              onSelectGenre={handleSelectGenreAndGoHome}
              onSelectSimilarSeries={(s) => openSeriesPage(s)}
              onLandscapeChange={setIsLandscapePlayer}
              onTrackEpisodePlay={(s) =>
                trackPlayView({
                  movieId: s.id,
                  title: s.title,
                  category: s.category,
                  posterUrl: s.posterUrl,
                  itemType: 'series',
                })
              }
              onPlayWithAdGate={(proceed) =>
                runWithPreRollAd(proceed, activeSeries.id)
              }
              onRequireLogin={() =>
                navigateTo({ kind: 'auth', mode: 'login' })
              }
              onShowToast={showToast}
            />
          )}
        </main>
      )}

      {/* First-Time Welcome Overlay */}
      {showWelcome && (
        <WelcomeOverlay
          onClose={() => setShowWelcome(false)}
          onSignup={() => {
            setShowWelcome(false);
            navigateTo({ kind: 'auth', mode: 'signup' });
          }}
          onLogin={() => {
            setShowWelcome(false);
            navigateTo({ kind: 'auth', mode: 'login' });
          }}
        />
      )}

      {/* FB Lite ONLY Popup Modal */}
      {fbLitePendingAction && (
        <FbLiteModal
          onCopyLink={() => {
            const url =
              typeof window !== 'undefined' && window.location.href
                ? window.location.href
                : 'https://streamwilly-app.vercel.app';
            if (typeof navigator !== 'undefined' && navigator.clipboard) {
              void navigator.clipboard.writeText(url).catch(() => {});
            }
          }}
          onTryPlayingHere={() => {
            const run = fbLitePendingAction.run;
            setFbLitePendingAction(null);
            run();
          }}
          onShowToast={showToast}
        />
      )}

      {/* Social Share Sheet Modal */}
      <ShareSheetModal
        target={shareTarget}
        onClose={() => setShareTarget(null)}
        onToast={showToast}
      />

      {/* Report Video Issue Modal */}
      <ReportModal
        target={reportTarget}
        authToken={authToken}
        onClose={() => setReportTarget(null)}
        onToast={showToast}
      />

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
                    className={`flex-1 min-h-[44px] rounded-xl text-sm font-bold capitalize border transition-colors ${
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
                className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#1A1A1E] border border-white/15 focus:border-[#E50914] focus:outline-none text-[15px] text-white"
              />

              <button
                type="submit"
                disabled={requestSubmitting || !requestDraftTitle.trim()}
                className="w-full py-3.5 min-h-[48px] rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-60 text-white text-[16px] font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Send className="w-4 h-4" />
                <span>
                  {requestSubmitting ? 'Sending...' : 'Send Request to Admin'}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          data-testid="app-toast"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[140] max-w-[calc(100vw-2rem)] px-4 py-2.5 rounded-xl bg-white text-black text-sm font-bold shadow-xl text-center leading-snug"
        >
          {toast}
        </div>
      )}

      {/* Pre-Roll Local Business Ad */}
      {pendingPreRoll && (
        <PreRollAdPlayer
          ad={pendingPreRoll.ad}
          onComplete={() => {
            const finish = pendingPreRoll.onComplete;
            setPendingPreRoll(null);
            finish();
          }}
        />
      )}

      {/* Bottom Navigation: Strictly 5 tabs (Home, Movies, Series, FunZone, Profile) */}
      {!hideBottomNav && (
        <nav
          aria-label="Primary navigation"
          className="fixed bottom-0 inset-x-0 z-40 bg-[#0F0F10]/95 backdrop-blur-md border-t border-white/10"
        >
          <div className="w-full grid grid-cols-5 h-[68px]">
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
                  className={`flex flex-col items-center justify-center gap-1 text-[12px] font-semibold transition-colors ${
                    active ? 'text-[#E50914]' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-7 h-7" />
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

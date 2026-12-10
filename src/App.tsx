import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Film, Flame, Home, Send, Tv, User, X } from 'lucide-react';
import {
  ReportModal,
  ShareSheetModal,
  type ReportTarget,
  type ShareTarget,
} from './components/ActionModals';
import { AdminView } from './components/AdminView';
import { PreRollAdPlayer } from './components/PreRollAdPlayer';
import { AuthPages, type AuthModeView } from './components/AuthPages';
import { BongoMoviesView } from './components/BongoMoviesView';
import {
  ClassicView,
  type LiveMovieDownloadProgress,
} from './components/ClassicView';
import {
  MovieDownloadModal,
  MyDownloadsView,
  SeriesDownloadModal,
} from './components/DownloadUi';
import { FunZoneView } from './components/FunZoneView';
import { HomeView } from './components/HomeView';
import { MovieDetailsView } from './components/MovieDetailsView';
import { MoviePlayerView } from './components/MoviePlayerView';
import { MoviesHubView } from './components/MoviesHubView';
import { CatalogSkeleton } from './components/NetflixUiParts';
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
import { YouTubePlayerFrame } from './components/YouTubePlayerFrame';
import type {
  AdConfig,
  AdminTrailer,
  CategoryKey,
  ContinueWatchingEntry,
  DownloadHistoryItem,
  HomeFilterKey,
  LocalAd,
  MovieItem,
  MyListItem,
  NotificationItem,
  OfflineDownloadItem,
  SeriesFollowItem,
  SeriesItem,
  StreamWillySettings,
  UserAccountPublic,
  ViewerProfile,
  WatchProgressItem,
} from './types/streamwilly';
import {
  DEFAULT_AD_CONFIG,
  LOCAL_PREROLL_STORAGE_KEY,
  selectEligiblePreRollAd,
} from './utils/adsEngine';
import {
  toClassicMovieItem,
  toClassicSeriesItem,
  type ArchivePlayableFile,
  type ClassicArchiveCatalogPayload,
  type ClassicArchiveItem,
} from './utils/archiveOrgClassic';
import {
  deleteOfflineDownload,
  getOfflineVideoBlobUrl,
  listOfflineDownloads,
} from './utils/download';
import {
  WELCOME_STORAGE_KEY,
  loadLocalSettings,
  saveLocalSettings,
} from './utils/settings';
import {
  recordSecretAdminTap,
  verifyAdminPassword,
} from './utils/secretAdminTrigger';
import {
  fetchMoviesFromSupabase,
  recordViewToSupabase,
} from './utils/supabaseClient';

type PrimaryTab = 'home' | 'movies' | 'series' | 'funzone' | 'profile';
type ScreenMode =
  | { kind: 'tab'; tab: PrimaryTab }
  | { kind: 'classic' }
  | { kind: 'bongoMovies' }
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
const STORAGE_GUEST_BANNER_DISMISSED = 'streamwilly_guest_banner_dismissed_v1';
const STORAGE_CACHED_CATALOG = 'streamwilly_cached_catalog_v1';
const STORAGE_CACHED_CLASSIC = 'streamwilly_cached_classic_v1';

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
  if (clean === '/admin' || clean === '/admin-secret-2026') return { kind: 'admin' };
  if (clean === '/classic') return { kind: 'classic' };
  if (clean === '/bongo-movies') return { kind: 'bongoMovies' };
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
  return { kind: 'tab', tab: 'home' };
}

function screenToUrl(next: ScreenMode): string {
  switch (next.kind) {
    case 'admin':
      return '/admin';
    case 'classic':
      return '/classic';
    case 'bongoMovies':
      return '/bongo-movies';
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
    if (
      typeof window !== 'undefined' &&
      ['/admin', '/admin-secret-2026'].includes(
        window.location.pathname.replace(/\/+$/, '')
      )
    ) {
      return false;
    }
    return !hasSeenWelcomeOverlay();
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

  // Account Auth State (Token stored strictly in React memory + HttpOnly cookie)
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
  const [offlineDownloads, setOfflineDownloads] = useState<OfflineDownloadItem[]>(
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

  // Guest Viewer Profile State (non-account display fallback)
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

  // Global V2 Modals
  const [downloadMovieTarget, setDownloadMovieTarget] =
    useState<MovieItem | null>(null);
  const [downloadSeriesTarget, setDownloadSeriesTarget] =
    useState<SeriesItem | null>(null);
  const [downloadInAppOnly, setDownloadInAppOnly] = useState(false);
  const [liveMovieDownloads, setLiveMovieDownloads] = useState<
    Record<string, LiveMovieDownloadProgress>
  >({});
  const [offlinePlayingItem, setOfflinePlayingItem] = useState<{
    item: OfflineDownloadItem;
    blobUrl: string;
  } | null>(null);
  const [detailsOrigin, setDetailsOrigin] = useState<'home' | 'classic'>('home');
  const [shareTarget, setShareTarget] = useState<ShareTarget | null>(null);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);

  // Quick Request Modal when triggered without title string
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [requestDraftTitle, setRequestDraftTitle] = useState('');
  const [requestDraftType, setRequestDraftType] = useState<'movie' | 'series'>(
    'movie'
  );
  const [requestSubmitting, setRequestSubmitting] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const [isLandscapePlayer, setIsLandscapePlayer] = useState(false);

  // Pre-Roll Local Video Ad state (Max 1 Ad per 30 minutes per user)
  const [lastPreRollAdAt, setLastPreRollAdAt] = useState<number | null>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_PREROLL_STORAGE_KEY);
      const parsed = raw ? Number(raw) : NaN;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    } catch {
      return null;
    }
  });
  const [pendingPreRoll, setPendingPreRoll] = useState<{
    ad: LocalAd;
    onComplete: () => void;
  } | null>(null);

  // Admin Password Lock state (in-memory for current app session only)
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [showAdminPinModal, setShowAdminPinModal] = useState(false);
  const [adminPinInput, setAdminPinInput] = useState('');
  const [adminPinError, setAdminPinError] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2800);
  }, []);

  const [classicCatalog, setClassicCatalog] =
    useState<ClassicArchiveCatalogPayload | null>(() =>
      readJsonStorage<ClassicArchiveCatalogPayload | null>(STORAGE_CACHED_CLASSIC, null)
    );
  const [classicLoading, setClassicLoading] = useState(false);
  const [classicError, setClassicError] = useState<string | null>(null);
  const [resolvingClassicId, setResolvingClassicId] = useState<string | null>(null);
  const [resolvedClassicMovies, setResolvedClassicMovies] = useState<
    Record<string, MovieItem>
  >({});
  const [resolvedClassicSeries, setResolvedClassicSeries] = useState<
    Record<string, SeriesItem>
  >({});

  const allMovies = useMemo(() => {
    const extras = Object.values(resolvedClassicMovies);
    const seen = new Set<string>();
    const combined: MovieItem[] = [];
    for (const m of [...movies, ...tmdbTrendingMovies, ...extras]) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      combined.push(m);
    }
    return combined;
  }, [movies, tmdbTrendingMovies, resolvedClassicMovies]);

  const allSeries = useMemo(() => {
    const extras = Object.values(resolvedClassicSeries);
    const seen = new Set<string>();
    const combined: SeriesItem[] = [];
    for (const s of [...series, ...tmdbTrendingSeries, ...extras]) {
      if (seen.has(s.id)) continue;
      seen.add(s.id);
      combined.push(s);
    }
    return combined;
  }, [series, tmdbTrendingSeries, resolvedClassicSeries]);

  const fetchClassicCatalog = useCallback(async (force = false) => {
    setClassicLoading(true);
    setClassicError(null);
    try {
      const resp = await fetch(`/api/classic${force ? '?refresh=1' : ''}`);
      if (!resp.ok) {
        const d = await resp.json().catch(() => ({}));
        throw new Error(d.error || 'Could not load Classic catalog.');
      }
      const data = (await resp.json()) as ClassicArchiveCatalogPayload;
      setClassicCatalog(data);
      try {
        localStorage.setItem(STORAGE_CACHED_CLASSIC, JSON.stringify(data));
      } catch {
        // ignore storage quota errors on large catalogs
      }
    } catch (err) {
      setClassicError(
        err instanceof Error
          ? err.message
          : 'Could not load Classic catalog.'
      );
    } finally {
      setClassicLoading(false);
    }
  }, []);

  useEffect(() => {
    if (screen.kind === 'classic' && !classicCatalog && !classicLoading) {
      void fetchClassicCatalog(false);
    }
  }, [screen.kind, classicCatalog, classicLoading, fetchClassicCatalog]);

  const myListIds = useMemo(() => {
    if (!user) return [];
    return myList.map((item) => item.contentId);
  }, [user, myList]);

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

  const refreshAccountCollections = useCallback(
    async (token: string | null) => {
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
    },
    []
  );

  const refreshOfflineCount = useCallback(async () => {
    const rows = await listOfflineDownloads();
    setOfflineDownloads(rows);
    setOfflineDownloadsCount(rows.length);
  }, []);

  // Bootstrap Email Account Session via cookie on initial mount
  useEffect(() => {
    let active = true;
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

  const handleAuthSuccess = (payload: {
    user: UserAccountPublic;
    token: string;
    settings?: StreamWillySettings | null;
  }) => {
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
    if (!user || !authToken) {
      showToast('Create account to save');
      return;
    }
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
      if (!resp.ok) {
        showToast('Could not update My List');
        return;
      }
      const data = await resp.json();
      setMyList(data.items || []);
      showToast(data.saved ? 'Added to My List' : 'Removed from My List');
    } catch {
      showToast('Network error updating My List');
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
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      }).catch(() => {});
    }
  };

  const handleMarkAllNotificationsRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    if (authToken) {
      fetch('/api/notifications/read-all', {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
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
      // ignore storage quota errors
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
      // Fall back to direct Supabase query or offline cache below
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

  // Resolve /watch/:slugId once catalog loads
  useEffect(() => {
    if (screen.kind !== 'watchSlug' || loading) return;
    const foundSeries = allSeries.find((s) => s.id === screen.slugId);
    if (foundSeries) {
      setScreen({ kind: 'series', seriesId: foundSeries.id });
      return;
    }
    const foundMovie = allMovies.find((m) => m.id === screen.slugId);
    if (foundMovie) {
      setScreen({ kind: 'movieDetails', movieId: foundMovie.id });
      return;
    }
    setScreen({ kind: 'tab', tab: 'home' });
  }, [screen, loading, allMovies, allSeries]);

  const navigateTo = useCallback((next: ScreenMode) => {
    const nextUrl = screenToUrl(next);
    if (
      typeof window !== 'undefined' &&
      window.location.pathname !== nextUrl
    ) {
      window.history.pushState({}, '', nextUrl);
    }
    setIsLandscapePlayer(false);
    setScreen(next);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const secretLogoTapsRef = useRef<number[]>([]);
  const handleSecretLogoTap = useCallback(() => {
    const res = recordSecretAdminTap(secretLogoTapsRef.current, Date.now());
    secretLogoTapsRef.current = res.nextTimestamps;
    if (res.triggered) {
      if (adminUnlocked) {
        navigateTo({ kind: 'admin' });
      } else {
        setAdminPinInput('');
        setAdminPinError(null);
        setShowAdminPinModal(true);
      }
    }
  }, [adminUnlocked, navigateTo]);

  useEffect(() => {
    if (screen.kind === 'admin' && !adminUnlocked && !showAdminPinModal) {
      setAdminPinInput('');
      setAdminPinError(null);
      setShowAdminPinModal(true);
    }
  }, [screen.kind, adminUnlocked, showAdminPinModal]);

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
    (proceed: () => void) => {
      const now = Date.now();
      const eligibleAd = selectEligiblePreRollAd({
        localAds,
        lastPreRollAdAt,
        now,
      });

      if (!eligibleAd) {
        proceed();
        return;
      }

      setLastPreRollAdAt(now);
      try {
        localStorage.setItem(LOCAL_PREROLL_STORAGE_KEY, String(now));
      } catch {
        // ignore storage quota errors
      }
      setPendingPreRoll({ ad: eligibleAd, onComplete: proceed });
    },
    [localAds, lastPreRollAdAt]
  );

  const openMovieWithAdGate = (
    movie: MovieItem,
    _fromHome: boolean,
    startSeconds = 0
  ) => {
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
    });
  };

  const openMovieDetails = (movie: MovieItem, origin: 'home' | 'classic' = 'home') => {
    setDetailsOrigin(origin);
    navigateTo({ kind: 'movieDetails', movieId: movie.id });
  };

  const openMovieTrailer = (movie: MovieItem, trailerYoutubeId: string) => {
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

  const openSeriesPage = (
    ser: SeriesItem,
    episodeId?: string,
    origin: 'home' | 'classic' = 'home'
  ) => {
    setDetailsOrigin(origin);
    if (episodeId) {
      trackPlayView({
        movieId: ser.id,
        title: ser.title,
        category: ser.category,
        posterUrl: ser.posterUrl,
        itemType: 'series',
      });
      runWithPreRollAd(() => {
        navigateTo({ kind: 'series', seriesId: ser.id, episodeId });
      });
      return;
    }
    navigateTo({ kind: 'series', seriesId: ser.id, episodeId });
  };

  const handlePlayOfflineItem = async (download: OfflineDownloadItem) => {
    const blobUrl = await getOfflineVideoBlobUrl(download.id);
    if (!blobUrl) {
      showToast('Offline video missing. Re-download while connected.');
      return;
    }
    setOfflinePlayingItem({ item: download, blobUrl });
  };

  const handleCloseOfflinePlayer = async (endedNormally = false) => {
    const current = offlinePlayingItem;
    if (!current) return;
    URL.revokeObjectURL(current.blobUrl);
    setOfflinePlayingItem(null);
    if (endedNormally && settings.deleteAfterWatching) {
      await deleteOfflineDownload(current.item.id);
      void refreshOfflineCount();
      showToast('Removed after watching to save space.');
    }
  };

  const handleMovieEnded = () => {
    // No post-movie AdMob interstitials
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

  const handleSelectGenreAndGoHome = (genre: string) => {
    setSelectedFilter(genre as HomeFilterKey);
    navigateTo({ kind: 'tab', tab: 'home' });
  };

  const handleSelectFilterChip = (nextFilter: HomeFilterKey) => {
    setSelectedFilter(nextFilter);
    if (screen.kind === 'classic' || screen.kind === 'bongoMovies') {
      navigateTo({ kind: 'tab', tab: 'home' });
    }
  };

  const resolveClassicMovie = useCallback(
    async (item: ClassicArchiveItem): Promise<MovieItem> => {
      const existing = resolvedClassicMovies[item.id];
      if (existing) return existing;

      setResolvingClassicId(item.id);
      try {
        const resp = await fetch(
          `/api/classic/resolve-media/${encodeURIComponent(item.identifier)}`
        );
        const data = resp.ok ? await resp.json().catch(() => null) : null;
        const movie = toClassicMovieItem(item, {
          directUrl: data?.primaryStreamUrl,
          downloadProxyUrl: data?.primaryDownloadProxyUrl,
        });
        setResolvedClassicMovies((prev) => ({ ...prev, [item.id]: movie }));
        return movie;
      } catch {
        const fallbackMovie = toClassicMovieItem(item);
        setResolvedClassicMovies((prev) => ({
          ...prev,
          [item.id]: fallbackMovie,
        }));
        return fallbackMovie;
      } finally {
        setResolvingClassicId(null);
      }
    },
    [resolvedClassicMovies]
  );

  const resolveClassicSeries = useCallback(
    async (item: ClassicArchiveItem): Promise<SeriesItem> => {
      const existing = resolvedClassicSeries[item.id];
      if (existing) return existing;

      setResolvingClassicId(item.id);
      try {
        const resp = await fetch(
          `/api/classic/resolve-media/${encodeURIComponent(item.identifier)}`
        );
        const data = resp.ok ? await resp.json().catch(() => null) : null;
        const files = Array.isArray(data?.files)
          ? (data.files as ArchivePlayableFile[])
          : undefined;
        const ser = toClassicSeriesItem(item, files);
        setResolvedClassicSeries((prev) => ({ ...prev, [item.id]: ser }));
        return ser;
      } catch {
        const fallbackSeries = toClassicSeriesItem(item);
        setResolvedClassicSeries((prev) => ({
          ...prev,
          [item.id]: fallbackSeries,
        }));
        return fallbackSeries;
      } finally {
        setResolvingClassicId(null);
      }
    },
    [resolvedClassicSeries]
  );

  if (screen.kind === 'admin' && adminUnlocked) {
    return (
      <AdminView
        onExitAdmin={() => navigateTo({ kind: 'tab', tab: 'home' })}
        onCatalogMutated={() => {
          void fetchCatalog();
          void fetchClassicCatalog(false);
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

  const hideBottomNav = isLandscapePlayer || screen.kind === 'auth';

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

  const showHomeUnderAdminLock = screen.kind === 'admin' && !adminUnlocked;

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white">
      {loading ? (
        <CatalogSkeleton />
      ) : (
        <main>
          {((screen.kind === 'tab' && screen.tab === 'home') || showHomeUnderAdminLock) && (
            <HomeView
              movies={movies}
              series={series}
              tmdbTrendingMovies={tmdbTrendingMovies}
              tmdbTrendingSeries={tmdbTrendingSeries}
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
              onOpenClassic={() => navigateTo({ kind: 'classic' })}
              onOpenBongoMovies={() => navigateTo({ kind: 'bongoMovies' })}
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
              onSelectMovieDetails={(m) => openMovieDetails(m, 'home')}
              onPlayMovie={(m, startSec) =>
                openMovieWithAdGate(m, true, startSec || 0)
              }
              onSelectSeries={(s, episodeId) =>
                openSeriesPage(s, episodeId, 'home')
              }
              onToggleMyList={(id, type) => void handleToggleMyList(id, type)}
              onDownloadMovie={(m) => {
                setDownloadInAppOnly(true);
                setDownloadMovieTarget(m);
              }}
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
              onSecretLogoTap={handleSecretLogoTap}
            />
          )}

          {screen.kind === 'classic' && (
            <ClassicView
              classicCatalog={classicCatalog}
              classicLoading={classicLoading}
              classicError={classicError}
              offlineDownloads={offlineDownloads}
              liveMovieDownloads={liveMovieDownloads}
              resolvingItemId={resolvingClassicId}
              user={user}
              onRetryLoad={() => void fetchClassicCatalog(false)}
              onBackHome={() => navigateTo({ kind: 'tab', tab: 'home' })}
              onOpenBongoMovies={() => navigateTo({ kind: 'bongoMovies' })}
              onSelectFilter={handleSelectFilterChip}
              onOpenSearch={() => navigateTo({ kind: 'search' })}
              onOpenProfile={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onOpenMyDownloads={() => navigateTo({ kind: 'myDownloads' })}
              onPlayClassicMovie={(item) => {
                void resolveClassicMovie(item).then((mov) => {
                  setDetailsOrigin('classic');
                  openMovieWithAdGate(mov, false);
                });
              }}
              onPlayClassicSeries={(item) => {
                void resolveClassicSeries(item).then((ser) => {
                  const firstEpId = ser.seasons[0]?.episodes[0]?.id;
                  openSeriesPage(ser, firstEpId, 'classic');
                });
              }}
              onPlayOfflineItem={(dl) => void handlePlayOfflineItem(dl)}
              onOpenClassicMovieDetails={(item) => {
                void resolveClassicMovie(item).then((mov) => {
                  openMovieDetails(mov, 'classic');
                });
              }}
              onDownloadClassicMovie={(item) => {
                void resolveClassicMovie(item).then((mov) => {
                  setDownloadInAppOnly(true);
                  setDownloadMovieTarget(mov);
                });
              }}
              onDownloadClassicSeries={(item) => {
                void resolveClassicSeries(item).then((ser) => {
                  setDownloadInAppOnly(true);
                  setDownloadSeriesTarget(ser);
                });
              }}
              onSecretLogoTap={handleSecretLogoTap}
            />
          )}

          {screen.kind === 'bongoMovies' && (
            <BongoMoviesView
              user={user}
              onBackHome={() => navigateTo({ kind: 'tab', tab: 'home' })}
              onOpenClassic={() => navigateTo({ kind: 'classic' })}
              onOpenSearch={() => navigateTo({ kind: 'search' })}
              onOpenProfile={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onSecretLogoTap={handleSecretLogoTap}
            />
          )}

          {screen.kind === 'tab' && screen.tab === 'movies' && (
            <MoviesHubView
              movies={movies}
              tmdbTrendingMovies={tmdbTrendingMovies}
              selectedCategory={hubCategory}
              watchProgress={watchProgress}
              myListIds={myListIds}
              onSelectCategory={(cat) => setSelectedFilter(cat)}
              onOpenSearch={() => navigateTo({ kind: 'search' })}
              onOpenProfile={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onOpenFunZone={() => navigateTo({ kind: 'tab', tab: 'funzone' })}
              onSelectMovieDetails={(m) => openMovieDetails(m, 'home')}
              onPlayMovie={(m, startSec) =>
                openMovieWithAdGate(m, true, startSec || 0)
              }
              onToggleMyList={(id) => void handleToggleMyList(id, 'movie')}
              onResumeProgress={handleResumeProgress}
              onRemoveProgress={handleRemoveProgress}
              onRequestMovie={handleRequestMovie}
              onBrowseTrendingTmdb={handleBrowseTrendingTmdb}
              onSecretLogoTap={handleSecretLogoTap}
            />
          )}

          {screen.kind === 'tab' && screen.tab === 'series' && (
            <SeriesHubView
              series={series}
              tmdbTrendingSeries={tmdbTrendingSeries}
              selectedCategory={hubCategory}
              watchProgress={watchProgress}
              myListIds={myListIds}
              onSelectCategory={(cat) => setSelectedFilter(cat)}
              onOpenSearch={() => navigateTo({ kind: 'search' })}
              onOpenSoon={() => navigateTo({ kind: 'soon' })}
              onOpenProfile={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onOpenFunZone={() => navigateTo({ kind: 'tab', tab: 'funzone' })}
              onSelectSeries={(s, episodeId) =>
                openSeriesPage(s, episodeId, 'home')
              }
              onToggleMyList={(id) => void handleToggleMyList(id, 'series')}
              onResumeProgress={handleResumeProgress}
              onRemoveProgress={handleRemoveProgress}
              onRequestMovie={handleRequestMovie}
              onBrowseTrendingTmdb={handleBrowseTrendingTmdb}
              onSecretLogoTap={handleSecretLogoTap}
            />
          )}

          {screen.kind === 'tab' && screen.tab === 'funzone' && (
            <FunZoneView
              trailers={trailers}
              uploadedMovies={movies}
              uploadedSeries={series}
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
              blockAds={settings.blockAds}
              isInMyList={myListIds.includes(activeDetailsMovie.id)}
              myListIds={myListIds}
              viewerId={viewerId}
              viewerName={viewerName}
              user={user}
              authToken={authToken}
              onBack={() =>
                navigateTo(
                  detailsOrigin === 'classic'
                    ? { kind: 'classic' }
                    : { kind: 'tab', tab: 'home' }
                )
              }
              onPlayMovie={(m) => openMovieWithAdGate(m, false)}
              onWatchTrailer={openMovieTrailer}
              onDownloadMovie={(m) => {
                setDownloadInAppOnly(true);
                setDownloadMovieTarget(m);
              }}
              onShareTitle={(target) => setShareTarget(target)}
              onReportTitle={(target) => setReportTarget(target)}
              onToggleMyList={(id) => void handleToggleMyList(id, 'movie')}
              onSelectMovieDetails={(m) => openMovieDetails(m, detailsOrigin)}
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
              onDownloadMovie={(m) => {
                setDownloadInAppOnly(true);
                setDownloadMovieTarget(m);
              }}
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
              onBack={() =>
                navigateTo(
                  detailsOrigin === 'classic'
                    ? { kind: 'classic' }
                    : { kind: 'tab', tab: 'series' }
                )
              }
              onOpenSearch={() => navigateTo({ kind: 'search' })}
              onOpenProfile={() => navigateTo({ kind: 'tab', tab: 'profile' })}
              onSaveProgress={handleSaveSeriesProgress}
              onToggleMyList={(id) => void handleToggleMyList(id, 'series')}
              onToggleFollow={(id) => void handleToggleFollowSeries(id)}
              onOpenSeriesDownload={(s) => {
                setDownloadInAppOnly(true);
                setDownloadSeriesTarget(s);
              }}
              onShareTitle={(target) => setShareTarget(target)}
              onReportTitle={(target) => setReportTarget(target)}
              onSelectGenre={handleSelectGenreAndGoHome}
              onSelectSimilarSeries={(s) =>
                openSeriesPage(s, undefined, detailsOrigin)
              }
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
              onPlayWithAdGate={runWithPreRollAd}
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

      {/* Single Movie In-App Storage Download Modal */}
      <MovieDownloadModal
        movie={downloadMovieTarget}
        settings={settings}
        authToken={authToken}
        inAppOnly={downloadInAppOnly}
        onDownloadStateChange={(movieId, state) => {
          setLiveMovieDownloads((prev) => ({ ...prev, [movieId]: state }));
          if (state.status === 'done') {
            void refreshOfflineCount();
            if (authToken) void refreshAccountCollections(authToken);
          }
        }}
        onClose={() => {
          setDownloadMovieTarget(null);
          setDownloadInAppOnly(false);
          void refreshOfflineCount();
          if (authToken) void refreshAccountCollections(authToken);
        }}
        onOpenMyDownloads={() => {
          setDownloadMovieTarget(null);
          setDownloadInAppOnly(false);
          navigateTo({ kind: 'myDownloads' });
        }}
        onToast={showToast}
      />

      {/* Series Per-Season Batch In-App Download Modal */}
      <SeriesDownloadModal
        series={downloadSeriesTarget}
        settings={settings}
        authToken={authToken}
        inAppOnly={downloadInAppOnly}
        onDownloadCompleted={() => {
          void refreshOfflineCount();
          if (authToken) void refreshAccountCollections(authToken);
        }}
        onClose={() => {
          setDownloadSeriesTarget(null);
          setDownloadInAppOnly(false);
          void refreshOfflineCount();
          if (authToken) void refreshAccountCollections(authToken);
        }}
        onOpenMyDownloads={() => {
          setDownloadSeriesTarget(null);
          setDownloadInAppOnly(false);
          navigateTo({ kind: 'myDownloads' });
        }}
        onToast={showToast}
      />

      {/* In-App Offline Player Modal (Triggered from Classic Offline Mode — Zero Export/Share/Copy) */}
      {offlinePlayingItem && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="classic-offline-player-modal"
          onContextMenu={(e) => e.preventDefault()}
          className="fixed inset-0 z-[95] bg-black flex flex-col select-none"
        >
          <div className="p-3 bg-black/90 border-b border-white/10 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => void handleCloseOfflinePlayer(false)}
              className="min-h-[44px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Classic</span>
            </button>
            <span className="text-xs font-bold text-emerald-400 truncate">
              Playing Offline · {offlinePlayingItem.item.title}
            </span>
          </div>

          <div className="flex-1 flex items-center justify-center bg-black p-2 sm:p-4">
            <div className="w-full max-w-4xl">
              <YouTubePlayerFrame
                youtubeId=""
                videoType="upload"
                videoUrl={offlinePlayingItem.blobUrl}
                title={offlinePlayingItem.item.title}
                posterUrl={offlinePlayingItem.item.posterUrl}
                subtitleKey={`offline:${offlinePlayingItem.item.id}`}
                skipSeconds={settings.skipJumpsSeconds}
                initialPlaybackRate={settings.startingSpeed}
                autoSubtitles={settings.subtitlesOnAuto}
                replayLabel="Replay"
                nextLabel="Close Player"
                onEnded={() => {
                  if (settings.deleteAfterWatching) {
                    void handleCloseOfflinePlayer(true);
                  }
                }}
                onNextItem={() => void handleCloseOfflinePlayer(false)}
              />
            </div>
          </div>
        </div>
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
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[90] max-w-[calc(100vw-2rem)] px-4 py-2 rounded-xl bg-white text-black text-xs font-semibold shadow-lg text-center leading-snug"
        >
          {toast}
        </div>
      )}

      {/* YouTube-Style Local Video Pre-Roll Ad (Autoplay, 15s max, Skip after 10s) */}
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

      {/* Admin Password Lock Popup (after 5 taps on StreamWilly logo) */}
      {showAdminPinModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Enter Admin Password"
          data-testid="admin-password-modal"
          onClick={() => {
            setShowAdminPinModal(false);
            setAdminPinInput('');
            setAdminPinError(null);
            navigateTo({ kind: 'tab', tab: 'home' });
          }}
          className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs rounded-2xl bg-[#141416] border border-white/15 p-5 space-y-4 shadow-2xl"
          >
            <h2 className="font-display text-lg font-bold text-white text-center">
              Enter Admin Password
            </h2>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (verifyAdminPassword(adminPinInput)) {
                  setAdminUnlocked(true);
                  setShowAdminPinModal(false);
                  setAdminPinInput('');
                  setAdminPinError(null);
                  navigateTo({ kind: 'admin' });
                } else {
                  setAdminPinError('Wrong Password');
                }
              }}
              className="space-y-3"
            >
              <input
                type="password"
                inputMode="numeric"
                autoFocus
                value={adminPinInput}
                onChange={(e) => {
                  setAdminPinInput(e.target.value);
                  if (adminPinError) setAdminPinError(null);
                }}
                placeholder="Password"
                data-testid="admin-password-input"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 focus:border-[#E50914] focus:outline-none text-sm text-white text-center tracking-widest"
              />

              {adminPinError && (
                <p
                  data-testid="admin-password-error"
                  className="text-xs font-semibold text-[#ff5a5f] text-center"
                >
                  {adminPinError}
                </p>
              )}

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  data-testid="admin-password-cancel"
                  onClick={() => {
                    setShowAdminPinModal(false);
                    setAdminPinInput('');
                    setAdminPinError(null);
                    navigateTo({ kind: 'tab', tab: 'home' });
                  }}
                  className="min-h-[42px] rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="admin-password-unlock"
                  className="min-h-[42px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-xs font-bold transition-colors"
                >
                  Unlock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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


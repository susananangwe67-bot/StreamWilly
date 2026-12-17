import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clapperboard,
  Clock,
  Copy,
  Crown,
  Database,
  Download,
  Eye,
  EyeOff,
  FileArchive,
  Film,
  Flag,
  Flame,
  HelpCircle,
  Image as ImageIcon,
  Inbox,
  KeyRound,
  Layers,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  MessageSquare,
  MoreHorizontal,
  Pin,
  Play,
  Plus,
  Radio,
  Search,
  Send,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  TrendingUp,
  Tv,
  Upload,
  UserPlus,
  Users,
  Video,
  X,
  Youtube,
} from 'lucide-react';
import featuredDuneBanner from '../assets/images/featured_dune_banner_1797520490638.jpg';
import { AdminSubtitlesSection } from './AdminSubtitlesSection';
import {
  SUPABASE_ANALYTICS_SQL,
  buildAdminAnalyticsPayload,
} from '../utils/adminAnalytics';
import {
  deleteVaultKey,
  loadAdminVault,
  maskTmdbKey,
  resolveTmdbKeyWithSource,
  saveAdminVault,
} from '../utils/adminVault';
import {
  MAX_LOCAL_AD_DURATION_SECONDS,
  formatAdCountdown,
  validateLocalAdDuration,
} from '../utils/adsEngine';
import {
  MAX_AD_IMAGE_BYTES,
  MAX_AD_VIDEO_BYTES,
  uploadToCloudinary,
} from '../utils/cloudinary';
import {
  DEFAULT_HERO_BANNER_CONFIG,
  sanitizeHeroBannerConfig,
} from '../utils/frontPageSelection';
import {
  getFallbackPosterForCategory,
  resolvePosterUrl,
} from '../utils/posterFallback';
import { setStoredAdminPassword } from '../utils/secretAdminTrigger';
import {
  deleteMovieFromSupabase,
  fetchAdminAnalyticsFromSupabase,
  fetchMoviesFromSupabase,
  fetchVaultKeyFromSupabase,
  insertMovieToSupabase,
  upsertVaultKeyToSupabase,
} from '../utils/supabaseClient';
import {
  SUPABASE_VAULT_SETTINGS_SQL,
  TMDB_INVALID_KEY_MESSAGE,
  TMDB_MISSING_KEY_MESSAGE,
  TMDB_NETWORK_ERROR_MESSAGE,
  TMDB_NOT_FOUND_404_MESSAGE,
  extractTmdbIdClient,
  fetchTmdbDirectById,
  fetchTmdbSeasonEpisodes,
  formatRuntimeMinutesLabel,
  formatTmdbDiagnosticError,
  mapTmdbGenresToCategory,
  searchTmdbDirectByName,
  stripYouTubeTrackingParams,
  testTmdbDirectConnection,
  type TmdbSearchResultItem,
} from '../utils/tmdbLookup';
import {
  getLocalViews,
  parseDurationLabelToSeconds,
} from '../utils/localEngagement';
import { buildYouTubeWatchUrl, extractYouTubeVideoId } from '../utils/youtubeFilter';
import {
  LEGAL_FUNZONE_SOURCES,
  STREAMWILLY_GENRES,
  type AdminAnalyticsPayload,
  type AdminDashboardV2,
  type AdminStats,
  type AdminTrailer,
  type AdminVaultConfig,
  type AgeRating,
  type AnalyticsPeriod,
  type CategoryKey,
  type ChannelRecord,
  type ContactMessageItem,
  type FeedbackEntry,
  type HeroBannerConfig,
  type HeroBannerItemConfig,
  type HeroSlideBadge,
  type LiveVisitorsPayload,
  type LocalAd,
  type LocalAdFrequency,
  type LocalAdLinkType,
  type LocalAdMovieScope,
  type LocalAdPlacement,
  type MovieItem,
  type MovieRequestEntry,
  type ReportItem,
  type SeriesItem,
} from '../types/streamwilly';
import { isKidsMovie, isNonKidsMovie } from '../utils/kidsFilter';
import { LiveVisitorsPanel } from './LiveVisitorsPanel';

type AdminTab =
  | 'dashboard'
  | 'content'
  | 'analytics'
  | 'live'
  | 'hero'
  | 'movies'
  | 'series'
  | 'trailers'
  | 'requests'
  | 'reports'
  | 'messages'
  | 'ads'
  | 'vault';

const AGE_RATINGS: AgeRating[] = ['All Ages', 'PG', '13+', '18+'];

interface AdminViewProps {
  onExitAdmin: () => void;
  onLogout: () => void;
  onCatalogMutated: () => void;
}

const CATEGORIES: Exclude<CategoryKey, 'All'>[] = [
  'Hollywood Action',
  'Nollywood',
  'Bollywood',
  'Kenyan Movies',
];

const HERO_BADGES: HeroSlideBadge[] = ['TRENDING', 'NEW', 'SPONSORED', 'AD'];

interface VaultFieldDescriptor {
  key: keyof AdminVaultConfig;
  label: string;
  placeholder: string;
  testService?: 'youtube' | 'tmdb' | 'supabase' | 'cloudinary' | 'appurl';
  isPasswordField?: boolean;
}

const VAULT_FIELDS: VaultFieldDescriptor[] = [
  {
    key: 'youtubeApiKey',
    label: 'YouTube API Key',
    placeholder: 'AIzaSy...',
    testService: 'youtube',
  },
  {
    key: 'tmdbApiKey',
    label: 'TMDB API Key',
    placeholder: 'Get free key at themoviedb.org/settings/api',
    testService: 'tmdb',
  },
  {
    key: 'supabaseUrl',
    label: 'Supabase URL',
    placeholder: 'https://xxxx.supabase.co',
    testService: 'supabase',
  },
  {
    key: 'supabaseAnonKey',
    label: 'Supabase Anon Key',
    placeholder: 'eyJ... or sb_publishable_...',
    testService: 'supabase',
  },
  {
    key: 'cloudinaryCloudName',
    label: 'Cloudinary Cloud Name',
    placeholder: 'e.g. ghidrabp',
    testService: 'cloudinary',
  },
  {
    key: 'cloudinaryApiKey',
    label: 'Cloudinary API Key',
    placeholder: 'Cloudinary numeric API key',
  },
  {
    key: 'cloudinaryApiSecret',
    label: 'Cloudinary API Secret',
    placeholder: 'Cloudinary API secret',
  },
  {
    key: 'cloudinaryUploadPreset',
    label: 'Cloudinary Upload Preset',
    placeholder: 'e.g. streamwilly_upload',
  },
  {
    key: 'appUrl',
    label: 'App URL (Live)',
    placeholder: 'https://streamwilly-app.vercel.app',
    testService: 'appurl',
  },
  {
    key: 'adminPassword',
    label: 'Admin Password',
    placeholder: 'Enter new Admin password',
    isPasswordField: true,
  },
];

function formatCompactViews(views: number): string {
  if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1)}M`;
  if (views >= 1_000) return `${Math.round(views / 1_000)}k`;
  return String(views);
}

export const AdminView: React.FC<AdminViewProps> = ({
  onExitAdmin,
  onLogout,
  onCatalogMutated,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [headerSearch, setHeaderSearch] = useState('');
  const [dashboardRange, setDashboardRange] = useState<'7d' | '30d' | 'all'>('7d');
  const [featuredSlideIdx, setFeaturedSlideIdx] = useState(0);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [dashboardV2, setDashboardV2] = useState<AdminDashboardV2 | null>(null);
  const [analytics, setAnalytics] = useState<AdminAnalyticsPayload | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [mostWatchedPeriod, setMostWatchedPeriod] = useState<AnalyticsPeriod>('week');
  const [liveStats, setLiveStats] = useState<LiveVisitorsPayload | null>(null);
  const [hoveredChartIdx, setHoveredChartIdx] = useState<number | null>(5);
  const [nowClock, setNowClock] = useState<Date>(() => new Date());
  const [setupSql, setSetupSql] = useState(SUPABASE_ANALYTICS_SQL);
  const [showSqlHelper, setShowSqlHelper] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  const [movies, setMovies] = useState<MovieItem[]>([]);
  const [series, setSeries] = useState<SeriesItem[]>([]);
  const [trailers, setTrailers] = useState<AdminTrailer[]>([]);
  const [requests, setRequests] = useState<MovieRequestEntry[]>([]);
  const [feedback, setFeedback] = useState<FeedbackEntry[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [messages, setMessages] = useState<ContactMessageItem[]>([]);
  const [channels, setChannels] = useState<ChannelRecord[]>([]);
  const [localAds, setLocalAds] = useState<LocalAd[]>([]);
  const [ytConfigured, setYtConfigured] = useState(false);
  const [tmdbConfigured, setTmdbConfigured] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);

  // Hero Banner Control ("HERO BANNER - FRONT PAGE TOP")
  const [heroBanner, setHeroBanner] = useState<HeroBannerConfig>(
    DEFAULT_HERO_BANNER_CONFIG
  );
  const [savingHeroBanner, setSavingHeroBanner] = useState(false);

  // Vault ("MY APP DOCUMENTS / VAULT")
  const [vaultDraft, setVaultDraft] = useState<AdminVaultConfig>(() =>
    loadAdminVault()
  );
  const [vaultVisible, setVaultVisible] = useState<Record<string, boolean>>({});
  const [vaultCopiedKey, setVaultCopiedKey] = useState<string | null>(null);
  const [vaultTestStatus, setVaultTestStatus] = useState<
    Record<
      string,
      | {
          ok: boolean;
          message: string;
          testMovie?: {
            tmdbId: number;
            title: string;
            year: number | null;
            posterUrl: string | null;
          } | null;
        }
      | undefined
    >
  >({});
  const [vaultTestingKey, setVaultTestingKey] = useState<string | null>(null);
  const [savingVault, setSavingVault] = useState(false);
  const [showVaultSql, setShowVaultSql] = useState(false);
  const [tmdbSearchResults, setTmdbSearchResults] = useState<TmdbSearchResultItem[]>([]);
  const [searchingTmdb, setSearchingTmdb] = useState(false);
  const [tmdbSearchError, setTmdbSearchError] = useState<string | null>(null);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Channel import
  const [channelInput, setChannelInput] = useState('');
  const [channelCategory, setChannelCategory] =
    useState<Exclude<CategoryKey, 'All'>>('Hollywood Action');
  const [importingChannel, setImportingChannel] = useState(false);

  // Hybrid Add Movie (Default Category = 'Hollywood Action')
  const [movieTitle, setMovieTitle] = useState('');
  const [movieSourceMode, setMovieSourceMode] = useState<'youtube' | 'upload'>('youtube');
  const [movieYtUrl, setMovieYtUrl] = useState('');
  const [movieTmdbId, setMovieTmdbId] = useState('');
  const [movieVideoFile, setMovieVideoFile] = useState<File | null>(null);
  const [movieUploadedUrl, setMovieUploadedUrl] = useState('');
  const [movieUploadProgress, setMovieUploadProgress] = useState<number | null>(null);
  const [movieUploadName, setMovieUploadName] = useState('');
  const [moviePosterFile, setMoviePosterFile] = useState<File | null>(null);
  const [moviePosterUploadedUrl, setMoviePosterUploadedUrl] = useState('');
  const [moviePosterProgress, setMoviePosterProgress] = useState<number | null>(null);
  const [moviePosterName, setMoviePosterName] = useState('');
  const [moviePosterPreviewUrl, setMoviePosterPreviewUrl] = useState('');
  const [movieUploadError, setMovieUploadError] = useState<string | null>(null);
  const [movieCategory, setMovieCategory] =
    useState<Exclude<CategoryKey, 'All'>>('Hollywood Action');
  const [movieLegalSource, setMovieLegalSource] = useState<string>('auto');
  const [movieGenres, setMovieGenres] = useState<string[]>(['Action']);
  const [movieGenresCustomized, setMovieGenresCustomized] = useState(false);
  const [movieAgeRating, setMovieAgeRating] = useState<AgeRating>('13+');
  const [movieDescription, setMovieDescription] = useState('');
  const [movieTmdbPosterUrl, setMovieTmdbPosterUrl] = useState('');
  const [movieTmdbBackdropUrl, setMovieTmdbBackdropUrl] = useState('');
  const [movieTmdbRating, setMovieTmdbRating] = useState<number | null>(null);
  const [movieTmdbVoteCount, setMovieTmdbVoteCount] = useState<number | null>(null);
  const [movieTmdbPopularity, setMovieTmdbPopularity] = useState<number | null>(null);
  const [movieTmdbYear, setMovieTmdbYear] = useState<number | null>(null);
  const [movieContentType, setMovieContentType] = useState<'movie' | 'series'>('movie');
  const [seriesMetaSeasons, setSeriesMetaSeasons] = useState<number | null>(null);
  const [seriesMetaEpisodes, setSeriesMetaEpisodes] = useState<number | null>(null);
  const [seriesMetaStatus, setSeriesMetaStatus] = useState<string>('');
  const [seriesMetaSeasonsList, setSeriesMetaSeasonsList] = useState<
    Array<{
      seasonNumber: number;
      name: string;
      episodeCount?: number;
      posterUrl?: string | null;
      episodes?: Array<{
        id: string;
        episodeNumber: number;
        title: string;
        videoUrl: string;
        durationLabel?: string;
      }>;
    }>
  >([]);
  const [manualEpSeason, setManualEpSeason] = useState<number>(1);
  const [manualEpNum, setManualEpNum] = useState<number>(1);
  const [manualEpTitle, setManualEpTitle] = useState('');
  const [manualEpUrl, setManualEpUrl] = useState('');
  const [manualEpDuration, setManualEpDuration] = useState('');
  const [movieTmdbCast, setMovieTmdbCast] = useState<Array<{ tmdbPersonId?: number; name: string; role: string; character?: string; initials: string; profileUrl?: string | null }>>([]);
  const [manualCastName, setManualCastName] = useState('');
  const [manualCastCharacter, setManualCastCharacter] = useState('');
  const [manualCastPhoto, setManualCastPhoto] = useState('');
  const [fixingCasts, setFixingCasts] = useState(false);
  const [resyncingTmdb, setResyncingTmdb] = useState(false);
  const [sortMoviesByViews, setSortMoviesByViews] = useState(false);
  const [movieRuntimeMinutes, setMovieRuntimeMinutes] = useState<string>('');
  const [showManualMovieFields, setShowManualMovieFields] = useState(false);
  const [fetchingTmdb, setFetchingTmdb] = useState(false);
  const [addingMovie, setAddingMovie] = useState(false);

  // Hybrid Create Series
  const [seriesTitle, setSeriesTitle] = useState('');
  const [seriesSourceMode, setSeriesSourceMode] = useState<'youtube' | 'upload'>('youtube');
  const [seriesYtUrl, setSeriesYtUrl] = useState('');
  const [seriesTmdbId, setSeriesTmdbId] = useState('');
  const [seriesUploadedUrl, setSeriesUploadedUrl] = useState('');
  const [seriesUploadProgress, setSeriesUploadProgress] = useState<number | null>(null);
  const [seriesUploadName, setSeriesUploadName] = useState('');
  const [seriesCategory, setSeriesCategory] =
    useState<Exclude<CategoryKey, 'All'>>('Hollywood Action');
  const [seriesGenres, setSeriesGenres] = useState<string[]>(['Drama']);
  const [seriesAgeRating, setSeriesAgeRating] = useState<AgeRating>('13+');
  const [addingSeries, setAddingSeries] = useState(false);

  // Add Episode to Existing Series
  const [epSeriesId, setEpSeriesId] = useState('');
  const [epSeasonNum, setEpSeasonNum] = useState('1');
  const [epNumber, setEpNumber] = useState('1');
  const [epTitle, setEpTitle] = useState('');
  const [epSourceMode, setEpSourceMode] = useState<'youtube' | 'upload'>('youtube');
  const [epYtUrl, setEpYtUrl] = useState('');
  const [epUploadedUrl, setEpUploadedUrl] = useState('');
  const [epUploadProgress, setEpUploadProgress] = useState<number | null>(null);
  const [epUploadName, setEpUploadName] = useState('');
  const [epDurationMins, setEpDurationMins] = useState('45');

  // Add Official Trailer to FunZone
  const [trailerTitle, setTrailerTitle] = useState('');
  const [trailerSourceMode, setTrailerSourceMode] = useState<'youtube' | 'upload'>('youtube');
  const [trailerYtUrl, setTrailerYtUrl] = useState('');
  const [trailerTmdbId, setTrailerTmdbId] = useState('');
  const [trailerUploadedUrl, setTrailerUploadedUrl] = useState('');
  const [trailerUploadProgress, setTrailerUploadProgress] = useState<number | null>(null);
  const [trailerUploadName, setTrailerUploadName] = useState('');
  const [trailerCategory, setTrailerCategory] =
    useState<Exclude<CategoryKey, 'All'>>('Hollywood Action');
  const [trailerLegalSource, setTrailerLegalSource] = useState<string>('Kenya / Indie');
  const [trailerYear, setTrailerYear] = useState('2025');
  const [trailerDesc, setTrailerDesc] = useState('');

  // Local Business Ads state (Pre-Roll up to 30s + Home Feed + Hero Banner)
  const [adBusiness, setAdBusiness] = useState('');
  const [adPhone, setAdPhone] = useState('');
  const [adLinkType, setAdLinkType] = useState<LocalAdLinkType>('whatsapp');
  const [adLink, setAdLink] = useState('');
  const [adTagline, setAdTagline] = useState('');
  const [adPosition, setAdPosition] = useState<LocalAdPlacement>('both');
  const [adMovieScope, setAdMovieScope] = useState<LocalAdMovieScope>('all');
  const [adSelectedMovieIds, setAdSelectedMovieIds] = useState<string[]>([]);
  const [adPreRollEnabled, setAdPreRollEnabled] = useState(true);
  const [adFrequency, setAdFrequency] = useState<LocalAdFrequency>('every');
  const [adDurationDays, setAdDurationDays] = useState('30');
  const [adStartDate, setAdStartDate] = useState('');
  const [adEndDate, setAdEndDate] = useState('');
  const [adVideoUrl, setAdVideoUrl] = useState('');
  const [adVideoLabel, setAdVideoLabel] = useState('');
  const [adVideoDuration, setAdVideoDuration] = useState<number | null>(null);
  const [adVideoProgress, setAdVideoProgress] = useState<number | null>(null);
  const [adImageUrl, setAdImageUrl] = useState('');
  const [adImageLabel, setAdImageLabel] = useState('');
  const [adImageProgress, setAdImageProgress] = useState<number | null>(null);
  const [adFormError, setAdFormError] = useState<string | null>(null);
  const [publishingAd, setPublishingAd] = useState(false);

  const detectedMovieYt = useMemo(
    () => stripYouTubeTrackingParams(movieYtUrl),
    [movieYtUrl]
  );
  const detectedSeriesYt = useMemo(
    () => stripYouTubeTrackingParams(seriesYtUrl),
    [seriesYtUrl]
  );
  const detectedEpYt = useMemo(
    () => stripYouTubeTrackingParams(epYtUrl),
    [epYtUrl]
  );
  const detectedTrailerYt = useMemo(
    () => stripYouTubeTrackingParams(trailerYtUrl),
    [trailerYtUrl]
  );

  const buildAuthHeaders = useCallback((json = false): HeadersInit => {
    const headers: Record<string, string> = {};
    if (json) headers['Content-Type'] = 'application/json';
    return headers;
  }, []);

  const flashSuccess = (msg: string) => {
    setErrorMessage(null);
    setStatusMessage(msg);
    window.setTimeout(() => setStatusMessage(null), 4000);
  };

  const flashError = (msg: string) => {
    setStatusMessage(null);
    setErrorMessage(msg);
  };

  useEffect(() => {
    return () => {
      if (moviePosterPreviewUrl) {
        URL.revokeObjectURL(moviePosterPreviewUrl);
      }
    };
  }, [moviePosterPreviewUrl]);

  const uploadVideoFile = useCallback(
    (
      file: File,
      _bucket: 'movies' | 'funzone',
      onProgress: (pct: number) => void
    ): Promise<string> => {
      return uploadToCloudinary(file, {
        resourceType: 'video',
        onProgress,
      });
    },
    []
  );

  const loadOverview = useCallback(async () => {
    setAnalyticsLoading(true);
    let overviewMovies: MovieItem[] = [];
    let overviewSeries: SeriesItem[] = [];
    let overviewTrailers: AdminTrailer[] = [];
    let loadedAnalyticsFromBackend = false;

    try {
      const [resp, analyticsResp] = await Promise.all([
        fetch('/api/admin/overview', {
          credentials: 'include',
          headers: buildAuthHeaders(false),
        }),
        fetch('/api/admin/analytics', {
          credentials: 'include',
          headers: buildAuthHeaders(false),
        }).catch(() => null),
      ]);

      if (analyticsResp && analyticsResp.ok) {
        const aData = await analyticsResp.json().catch(() => null);
        if (aData && typeof aData.totalUsers === 'number') {
          loadedAnalyticsFromBackend = true;
          setAnalytics(aData as AdminAnalyticsPayload);
          if (typeof aData.setupSql === 'string' && aData.setupSql.trim()) {
            setSetupSql(aData.setupSql);
          }
        }
      }

      if (resp.ok) {
        const data = await resp.json();
        overviewMovies = data.movies || [];
        overviewSeries = data.series || [];
        overviewTrailers = data.trailers || [];
        setStats(data.stats);
        setDashboardV2(data.dashboardV2 || null);
        setMovies(overviewMovies);
        setSeries(overviewSeries);
        setTrailers(overviewTrailers);
        setRequests(data.requests || []);
        setFeedback(data.feedback || []);
        setReports(data.reports || []);
        setMessages(data.messages || []);
        setChannels(data.channels || []);
        setLocalAds(data.localAds || []);
        setYtConfigured(Boolean(data.youtubeApiConfigured));
        setTmdbConfigured(Boolean(data.tmdbApiConfigured));

        if (data.heroBanner) {
          setHeroBanner(sanitizeHeroBannerConfig(data.heroBanner));
        }
        const sbTmdbRes = await fetchVaultKeyFromSupabase('tmdb_api_key').catch(() => null);
        const sbTmdbKey = sbTmdbRes?.ok ? sbTmdbRes.value.trim() : '';
        if (data.vault && typeof data.vault === 'object') {
          const localVault = loadAdminVault();
          const resolvedTmdbKey =
            sbTmdbKey || data.vault.tmdbApiKey || localVault.tmdbApiKey || '';
          const mergedVault: AdminVaultConfig = {
            youtubeApiKey: data.vault.youtubeApiKey || localVault.youtubeApiKey || '',
            tmdbApiKey: resolvedTmdbKey,
            supabaseUrl: data.vault.supabaseUrl || localVault.supabaseUrl || '',
            supabaseAnonKey:
              data.vault.supabaseAnonKey || localVault.supabaseAnonKey || '',
            cloudinaryCloudName:
              data.vault.cloudinaryCloudName || localVault.cloudinaryCloudName || '',
            cloudinaryApiKey:
              data.vault.cloudinaryApiKey || localVault.cloudinaryApiKey || '',
            cloudinaryApiSecret:
              data.vault.cloudinaryApiSecret || localVault.cloudinaryApiSecret || '',
            cloudinaryUploadPreset:
              data.vault.cloudinaryUploadPreset ||
              localVault.cloudinaryUploadPreset ||
              '',
            appUrl: data.vault.appUrl || localVault.appUrl || '',
            adminPassword:
              data.vault.adminPassword || localVault.adminPassword || '',
          };
          setVaultDraft(mergedVault);
          saveAdminVault(mergedVault);
          setTmdbConfigured(
            Boolean(resolvedTmdbKey || import.meta.env.VITE_TMDB_API_KEY || data.tmdbApiConfigured)
          );
        } else if (sbTmdbKey) {
          const localVault = loadAdminVault();
          const mergedVault: AdminVaultConfig = { ...localVault, tmdbApiKey: sbTmdbKey };
          setVaultDraft(mergedVault);
          saveAdminVault(mergedVault);
          setTmdbConfigured(true);
        }

        if (data.series?.length > 0 && !epSeriesId) {
          setEpSeriesId(data.series[0].id);
        }
        if (loadedAnalyticsFromBackend) {
          setAnalyticsLoading(false);
          return;
        }
      }
    } catch {
      // Fall back to direct Supabase query on static deployments
    }

    const [sbRes, sbAnalytics] = await Promise.all([
      fetchMoviesFromSupabase(),
      fetchAdminAnalyticsFromSupabase(),
    ]);
    if (sbRes.ok) {
      if (overviewMovies.length === 0) {
        setMovies(sbRes.movies);
      }
      if (overviewTrailers.length === 0 && sbRes.funZoneTrailers) {
        setTrailers(sbRes.funZoneTrailers);
      }
    }
    if (!loadedAnalyticsFromBackend) {
      const payload = buildAdminAnalyticsPayload({
        profiles: sbAnalytics.profiles.map((p) => ({
          id: String(p.id),
          email: String(p.email || ''),
          name: String(p.name || 'Viewer'),
          created_at: String(p.created_at || new Date().toISOString()),
        })),
        views: sbAnalytics.views.map((v) => ({
          id: v.id !== undefined ? `sb-${v.id}` : `${v.movie_id}-${v.created_at}`,
          movie_id: String(v.movie_id),
          user_id: v.user_id || null,
          created_at: String(v.created_at || new Date().toISOString()),
        })),
        movies: overviewMovies.length > 0 ? overviewMovies : sbRes.movies,
        series: overviewSeries,
        trailers:
          overviewTrailers.length > 0
            ? overviewTrailers
            : sbRes.funZoneTrailers || [],
        supabaseTablesMissing: {
          profiles: sbAnalytics.profilesTableMissing,
          views: sbAnalytics.viewsTableMissing,
        },
      });
      setAnalytics(payload);
    }
    setAnalyticsLoading(false);
  }, [buildAuthHeaders, epSeriesId]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    const clockTimer = window.setInterval(() => setNowClock(new Date()), 1000);
    return () => window.clearInterval(clockTimer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const fetchLiveSummary = async () => {
      try {
        const resp = await fetch('/api/admin/live-visitors', {
          credentials: 'include',
          headers: buildAuthHeaders(false),
        });
        if (!resp.ok) return;
        const json = (await resp.json()) as LiveVisitorsPayload;
        if (!cancelled) setLiveStats(json);
      } catch {
        // Silent background refresh
      }
    };
    void fetchLiveSummary();
    const timer = window.setInterval(() => void fetchLiveSummary(), 8000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [buildAuthHeaders]);

  // =========================================================================
  // HERO BANNER - FRONT PAGE TOP (Full Control List & Reorder/Pin/Badge)
  // =========================================================================
  const heroCatalogIndex = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        itemType: 'movie' | 'series' | 'ad';
        title: string;
        subtitle: string;
        thumbUrl: string;
        defaultBadge: HeroSlideBadge;
      }
    >();

    for (const m of movies) {
      map.set(m.id, {
        id: m.id,
        itemType: 'movie',
        title: m.title,
        subtitle: `Movie · ${m.category} · ${m.year}`,
        thumbUrl: resolvePosterUrl(m.posterUrl, m.category),
        defaultBadge: 'TRENDING',
      });
    }
    for (const s of series) {
      map.set(s.id, {
        id: s.id,
        itemType: 'series',
        title: s.title,
        subtitle: `Series · ${s.category} · ${s.year}`,
        thumbUrl: resolvePosterUrl(s.posterUrl, s.category),
        defaultBadge: 'TRENDING',
      });
    }
    for (const ad of localAds) {
      map.set(ad.id, {
        id: ad.id,
        itemType: 'ad',
        title: `${ad.businessName} (Ad)`,
        subtitle: `Partner Ad · ${ad.tagline || ad.position}`,
        thumbUrl: String(ad.imageUrl || '').trim(),
        defaultBadge: 'SPONSORED',
      });
    }
    return map;
  }, [movies, series, localAds]);

  const orderedHeroRows = useMemo(() => {
    const cfgItems = heroBanner.items || [];
    const seen = new Set<string>();
    const list: Array<{
      config: HeroBannerItemConfig;
      meta: {
        id: string;
        itemType: 'movie' | 'series' | 'ad';
        title: string;
        subtitle: string;
        thumbUrl: string;
        defaultBadge: HeroSlideBadge;
      };
    }> = [];

    for (const item of cfgItems) {
      const meta = heroCatalogIndex.get(item.id);
      if (!meta || seen.has(item.id)) continue;
      seen.add(item.id);
      list.push({
        config: {
          ...item,
          itemType: meta.itemType,
          badge: item.badge || meta.defaultBadge,
        },
        meta,
      });
    }

    // Append any movies, series, or ads not yet listed in heroBanner.items
    for (const meta of heroCatalogIndex.values()) {
      if (seen.has(meta.id)) continue;
      seen.add(meta.id);
      const defaultEnabled =
        cfgItems.length === 0
          ? meta.itemType === 'movie'
            ? Boolean(movies.find((m) => m.id === meta.id)?.frontPage)
            : meta.itemType === 'series'
              ? Boolean(series.find((s) => s.id === meta.id)?.frontPage)
              : false
          : false;
      list.push({
        config: {
          id: meta.id,
          itemType: meta.itemType,
          badge: meta.defaultBadge,
          enabled: defaultEnabled,
        },
        meta,
      });
    }

    // Keep Slide 1 pinned item cleanly at top if pinned
    if (heroBanner.pinnedId) {
      const idx = list.findIndex((r) => r.meta.id === heroBanner.pinnedId);
      if (idx > 0) {
        const [pinned] = list.splice(idx, 1);
        list.unshift(pinned);
      }
    }

    return list;
  }, [heroBanner, heroCatalogIndex, movies, series]);

  const applyHeroBannerRows = (
    nextConfigs: HeroBannerItemConfig[],
    nextPinnedId = heroBanner.pinnedId || ''
  ) => {
    setHeroBanner((prev) =>
      sanitizeHeroBannerConfig({
        ...prev,
        items: nextConfigs,
        pinnedId: nextPinnedId,
      })
    );
  };

  const handleToggleHeroItem = (id: string) => {
    const next = orderedHeroRows.map((row) =>
      row.meta.id === id
        ? { ...row.config, enabled: !row.config.enabled }
        : row.config
    );
    const nextPinned =
      heroBanner.pinnedId === id &&
      next.find((i) => i.id === id)?.enabled === false
        ? ''
        : heroBanner.pinnedId || '';
    applyHeroBannerRows(next, nextPinned);
  };

  const handleMoveHeroItem = (id: string, direction: -1 | 1) => {
    const configs = orderedHeroRows.map((r) => r.config);
    const idx = configs.findIndex((c) => c.id === id);
    if (idx < 0) return;
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= configs.length) return;
    const copy = [...configs];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    const nextPinned =
      heroBanner.pinnedId && targetIdx === 0
        ? id
        : heroBanner.pinnedId === id && direction === 1
          ? ''
          : heroBanner.pinnedId || '';
    applyHeroBannerRows(copy, nextPinned);
  };

  const handlePinHeroItem = (id: string) => {
    const configs = orderedHeroRows.map((r) =>
      r.meta.id === id ? { ...r.config, enabled: true } : r.config
    );
    const idx = configs.findIndex((c) => c.id === id);
    if (idx > 0) {
      const [pinned] = configs.splice(idx, 1);
      configs.unshift(pinned);
    }
    applyHeroBannerRows(configs, id);
  };

  const handleRemoveFromHero = (id: string) => {
    const configs = orderedHeroRows.map((r) =>
      r.meta.id === id ? { ...r.config, enabled: false } : r.config
    );
    const nextPinned = heroBanner.pinnedId === id ? '' : heroBanner.pinnedId || '';
    applyHeroBannerRows(configs, nextPinned);
  };

  const handleHeroBadgeChange = (id: string, badge: HeroSlideBadge) => {
    const configs = orderedHeroRows.map((r) =>
      r.meta.id === id ? { ...r.config, badge } : r.config
    );
    applyHeroBannerRows(configs);
  };

  const handleSaveHeroBanner = async (resetAuto = false) => {
    setSavingHeroBanner(true);
    try {
      const payload = resetAuto
        ? { resetAuto: true }
        : {
            heroBanner: sanitizeHeroBannerConfig({
              ...heroBanner,
              items: orderedHeroRows.map((r) => r.config),
            }),
          };

      const resp = await fetch('/api/admin/front-page', {
        method: 'PUT',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify(payload),
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok) {
        flashError(data?.error || 'Could not save Hero Banner settings.');
        return;
      }
      if (data?.heroBanner) {
        setHeroBanner(sanitizeHeroBannerConfig(data.heroBanner));
      }
      flashSuccess(
        resetAuto
          ? 'Hero Banner reset to default latest releases.'
          : 'HERO BANNER layout saved & live on Home!'
      );
      onCatalogMutated();
    } catch {
      flashError('Network error saving Hero Banner.');
    } finally {
      setSavingHeroBanner(false);
    }
  };

  // =========================================================================
  // VAULT ("MY APP DOCUMENTS / VAULT")
  // =========================================================================
  const persistVaultToServer = async (nextVault: AdminVaultConfig, feedbackMsg?: string) => {
    setSavingVault(true);
    saveAdminVault(nextVault);
    if (nextVault.adminPassword.trim()) {
      setStoredAdminPassword(nextVault.adminPassword.trim());
    }
    try {
      const resp = await fetch('/api/admin/vault', {
        method: 'PUT',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify({ vault: nextVault }),
      });
      if (resp.ok) {
        const data = await resp.json().catch(() => null);
        if (data?.vault) {
          setVaultDraft(data.vault);
          saveAdminVault(data.vault);
        }
      }
      setTmdbConfigured(Boolean(nextVault.tmdbApiKey));
      setYtConfigured(Boolean(nextVault.youtubeApiKey));
      if (feedbackMsg) flashSuccess(feedbackMsg);
    } catch {
      if (feedbackMsg) flashSuccess(`${feedbackMsg} (Saved locally)`);
    } finally {
      setSavingVault(false);
    }
  };

  const handleSaveVaultField = async (field: VaultFieldDescriptor) => {
    const val = String(vaultDraft[field.key] ?? '').trim();
    if (field.key === 'adminPassword' && val.length < 4) {
      flashError('Admin Password must be at least 4 characters.');
      return;
    }
    const nextVault = { ...vaultDraft, [field.key]: val };
    setVaultDraft(nextVault);
    saveAdminVault(nextVault);

    if (field.key === 'tmdbApiKey') {
      const hasAnyKey = Boolean(val || String(import.meta.env.VITE_TMDB_API_KEY || '').trim());
      setTmdbConfigured(hasAnyKey);
      // Clear any stale Missing error immediately so Movies tab updates with zero refresh
      setErrorMessage((prev) => (prev === TMDB_MISSING_KEY_MESSAGE ? null : prev));
      setTmdbSearchError(null);

      setSavingVault(true);
      try {
        const [sbRes] = await Promise.all([
          upsertVaultKeyToSupabase('tmdb_api_key', val).catch(() => ({
            ok: false,
            tableMissing: false,
            error: 'Could not reach Supabase vault_settings.',
          })),
          persistVaultToServer(nextVault),
        ]);
        if (sbRes.ok) {
          flashSuccess(
            val
              ? `TMDB API Key saved to Supabase Vault (${maskTmdbKey(val)}).`
              : 'TMDB API Key cleared from Supabase Vault.'
          );
        } else if (sbRes.tableMissing) {
          setShowVaultSql(true);
          flashSuccess(
            `TMDB API Key saved locally & server (${maskTmdbKey(val)}). Run the Supabase SQL below to persist in cloud.`
          );
        } else {
          flashSuccess(
            `TMDB API Key saved (${maskTmdbKey(val)}).`
          );
        }
      } finally {
        setSavingVault(false);
      }
      return;
    }

    void persistVaultToServer(nextVault, `${field.label} saved securely.`);
  };

  const handleDeleteVaultField = (field: VaultFieldDescriptor) => {
    if (field.key === 'adminPassword') {
      flashError('Use Change Password to update your Admin password.');
      return;
    }
    const updated = deleteVaultKey(field.key);
    setVaultDraft(updated);
    setVaultTestStatus((prev) => ({ ...prev, [field.key]: undefined }));
    if (field.key === 'tmdbApiKey') {
      setTmdbConfigured(Boolean(String(import.meta.env.VITE_TMDB_API_KEY || '').trim()));
      void upsertVaultKeyToSupabase('tmdb_api_key', '').catch(() => {});
    }
    void persistVaultToServer(updated, `${field.label} cleared from Vault.`);
  };

  const handleCopyVaultField = (field: VaultFieldDescriptor) => {
    const val = String(vaultDraft[field.key] ?? '');
    if (!val) return;
    void navigator.clipboard.writeText(val).catch(() => {});
    setVaultCopiedKey(field.key);
    window.setTimeout(() => setVaultCopiedKey(null), 1800);
  };

  const handleTestVaultConnection = async (field: VaultFieldDescriptor) => {
    if (!field.testService) return;
    setVaultTestingKey(field.key);
    try {
      if (field.testService === 'tmdb') {
        const key = String(vaultDraft.tmdbApiKey ?? '').trim() || resolveTmdbKeyWithSource().key;
        const directRes = await testTmdbDirectConnection(key);
        if (!directRes.networkOrCorsError) {
          setVaultTestStatus((prev) => ({
            ...prev,
            [field.key]: {
              ok: directRes.ok,
              message: directRes.message,
              testMovie: directRes.testMovie || null,
            },
          }));
          return;
        }
        // Fallback to server proxy when direct browser call hits CORS/network block
        const resp = await fetch('/api/admin/vault/test', {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(true),
          body: JSON.stringify({ service: 'tmdb', value: key }),
        }).catch(() => null);
        const data = resp ? await resp.json().catch(() => null) : null;
        if (data) {
          setVaultTestStatus((prev) => ({
            ...prev,
            [field.key]: {
              ok: Boolean(data.ok),
              message: String(data.message || directRes.message),
              testMovie: data.testMovie || null,
            },
          }));
        } else {
          setVaultTestStatus((prev) => ({
            ...prev,
            [field.key]: { ok: false, message: directRes.message },
          }));
        }
        return;
      }

      const body: Record<string, string> = {
        service: field.testService,
        value: String(vaultDraft[field.key] ?? '').trim(),
      };
      if (field.testService === 'supabase') {
        body.value = String(vaultDraft.supabaseUrl || '').trim();
        body.secondaryValue = String(vaultDraft.supabaseAnonKey || '').trim();
      }
      const resp = await fetch('/api/admin/vault/test', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify(body),
      });
      const data = await resp.json().catch(() => null);
      setVaultTestStatus((prev) => ({
        ...prev,
        [field.key]: {
          ok: Boolean(data?.ok),
          message: String(data?.message || (data?.ok ? 'Connected' : 'Failed')),
          testMovie: data?.testMovie || null,
        },
      }));
    } catch {
      setVaultTestStatus((prev) => ({
        ...prev,
        [field.key]: {
          ok: false,
          message: field.testService === 'tmdb' ? TMDB_NETWORK_ERROR_MESSAGE : 'Network error testing connection',
        },
      }));
    } finally {
      setVaultTestingKey(null);
    }
  };

  // =========================================================================
  // CATALOG MANAGEMENT HANDLERS
  // =========================================================================
  const handleImportChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!channelInput.trim()) return;
    setImportingChannel(true);
    try {
      const resp = await fetch('/api/admin/import-channel', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify({
          channelInput: channelInput.trim(),
          category: channelCategory,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        flashError(data.error || 'Failed to import channel.');
      } else {
        setMovies(data.movies);
        setChannels(data.channels);
        setStats(data.stats);
        setChannelInput('');
        flashSuccess(
          `Scanned ${data.scannedCount} uploads from ${data.channelTitle}: imported ${data.importedCount} valid titles.`
        );
        onCatalogMutated();
      }
    } catch {
      flashError('Network error importing channel.');
    } finally {
      setImportingChannel(false);
    }
  };

  const handleMovieToggle = async (
    movie: MovieItem,
    patch: Partial<Pick<MovieItem, 'approved' | 'frontPage' | 'views'>>
  ) => {
    const resp = await fetch(`/api/admin/movies/${encodeURIComponent(movie.id)}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders(true),
      body: JSON.stringify(patch),
    });
    const data = await resp.json();
    if (resp.ok) {
      setMovies((prev) => prev.map((m) => (m.id === movie.id ? data.movie : m)));
      if (data.stats) setStats(data.stats);
      onCatalogMutated();
    } else {
      flashError(data.error || 'Update failed.');
    }
  };

  const handleFixCasts = async () => {
    const missing = movies.filter(
      (m) => (!Array.isArray(m.cast) || m.cast.length === 0) && m.tmdbId
    );
    if (missing.length === 0) {
      flashSuccess('All movies with a TMDB ID already have casts.');
      return;
    }
    const resolvedKeyInfo = resolveTmdbKeyWithSource(vaultDraft.tmdbApiKey);
    const vaultKey = resolvedKeyInfo.key;
    if (!vaultKey) {
      flashError('Save a TMDB API Key in Vault first to fix missing casts.');
      return;
    }
    setFixingCasts(true);
    let fixed = 0;
    try {
      for (const m of missing) {
        const numericId = Number(m.tmdbId);
        if (!Number.isFinite(numericId) || numericId <= 0) continue;
        const result = await fetchTmdbDirectById(numericId, vaultKey, 'movie');
        if (!result.ok || !Array.isArray(result.data?.cast) || result.data.cast.length === 0) {
          continue;
        }
        const castPayload = result.data.cast.slice(0, 10);
        const resp = await fetch(`/api/admin/movies/${encodeURIComponent(m.id)}`, {
          method: 'PATCH',
          credentials: 'include',
          headers: buildAuthHeaders(true),
          body: JSON.stringify({ cast: castPayload, casts: castPayload }),
        });
        if (resp.ok) {
          const data = await resp.json().catch(() => null);
          const nextMovie = data?.movie || { ...m, cast: castPayload };
          setMovies((prev) => prev.map((item) => (item.id === m.id ? nextMovie : item)));
          fixed += 1;
        }
      }
      if (fixed > 0) {
        flashSuccess(`Fixed casts for ${fixed} movie${fixed === 1 ? '' : 's'}.`);
        onCatalogMutated();
      } else {
        flashError('Could not fetch casts for any missing movie. Check TMDB key.');
      }
    } finally {
      setFixingCasts(false);
    }
  };

  const handleResyncAllFromTmdb = async (onlyMissingIds = false) => {
    const targets = onlyMissingIds
      ? movies.filter((m) => !(Number(m.tmdbId) > 0) && m.title)
      : movies.filter((m) => Number(m.tmdbId) > 0 || Boolean(m.title));
    if (targets.length === 0) {
      flashError(
        onlyMissingIds
          ? 'All movies already have a TMDB ID.'
          : 'No movies found to re-sync.'
      );
      return;
    }
    const vaultKey = resolveTmdbKeyWithSource(vaultDraft.tmdbApiKey).key;
    if (!vaultKey) {
      flashError('Save a TMDB API Key in Vault first to re-sync movies.');
      return;
    }
    setResyncingTmdb(true);
    let updated = 0;
    try {
      for (const m of targets) {
        let numericId = Number(m.tmdbId) || 0;
        const kind: 'movie' | 'tv' = m.type === 'series' ? 'tv' : 'movie';
        if (!numericId && m.title) {
          const cleanTitle = m.title
            .replace(/\s*[-|–]\s*full\s+movie.*/i, '')
            .replace(/\(\d{4}\)/g, '')
            .trim();
          const searchRes = await searchTmdbDirectByName(cleanTitle, vaultKey, 1, kind);
          if (searchRes.ok && searchRes.results.length > 0) {
            numericId = searchRes.results[0].tmdbId;
          }
        }
        if (!Number.isFinite(numericId) || numericId <= 0) continue;
        const result = await fetchTmdbDirectById(numericId, vaultKey, kind);
        if (!result.ok || !result.data) continue;
        const d = result.data;
        const formattedDur = d.runtimeMinutes ? formatRuntimeMinutesLabel(d.runtimeMinutes) : '';
        const durationSeconds = d.runtimeMinutes ? Math.round(d.runtimeMinutes * 60) : undefined;
        const castPayload = Array.isArray(d.cast) ? d.cast.slice(0, 10) : [];
        const patchBody = {
          tmdbId: d.tmdbId || numericId,
          rating: typeof d.rating === 'number' && d.rating > 0 ? Number(d.rating.toFixed(1)) : undefined,
          voteCount: typeof d.voteCount === 'number' ? d.voteCount : undefined,
          popularity: typeof d.popularity === 'number' ? d.popularity : undefined,
          year: typeof d.year === 'number' && d.year > 1900 ? d.year : undefined,
          durationSeconds,
          durationLabel: formattedDur || undefined,
          runtime: d.runtimeMinutes || undefined,
          posterUrl: d.posterUrl || undefined,
          backdropUrl: d.backdropUrl || undefined,
          description: d.overview || undefined,
          trailerYoutubeId: d.trailerYoutubeId || undefined,
          genres: Array.isArray(d.genres) && d.genres.length > 0 ? d.genres : undefined,
          cast: castPayload,
          casts: castPayload,
        };
        const resp = await fetch(`/api/admin/movies/${encodeURIComponent(m.id)}`, {
          method: 'PATCH',
          credentials: 'include',
          headers: buildAuthHeaders(true),
          body: JSON.stringify(patchBody),
        });
        if (resp.ok) {
          const data = await resp.json().catch(() => null);
          const nextMovie = data?.movie || {
            ...m,
            ...patchBody,
            cast: castPayload.length > 0 ? castPayload : m.cast,
          };
          setMovies((prev) => prev.map((item) => (item.id === m.id ? nextMovie : item)));
          updated += 1;
        }
      }
      if (updated > 0) {
        flashSuccess(`Re-synced ${updated} movie${updated === 1 ? '' : 's'} from TMDB (rating, runtime, votes & casts).`);
        onCatalogMutated();
      } else {
        flashError('Could not re-sync movies from TMDB. Check your TMDB key.');
      }
    } finally {
      setResyncingTmdb(false);
    }
  };

  const handleDeleteMovie = async (movie: MovieItem) => {
    try {
      const resp = await fetch(`/api/admin/movies/${encodeURIComponent(movie.id)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: buildAuthHeaders(false),
      });
      const data = await resp.json().catch(() => null);
      if (resp.ok && data) {
        setMovies((prev) => prev.filter((m) => m.id !== movie.id));
        if (data.stats) setStats(data.stats);
        flashSuccess(`Deleted "${movie.title}".`);
        onCatalogMutated();
        return;
      }
      if (data?.error) {
        flashError(data.error);
        return;
      }
    } catch {
      // Fall back to direct Supabase delete
    }

    const sbDel = await deleteMovieFromSupabase(movie);
    if (sbDel.ok) {
      setMovies((prev) => prev.filter((m) => m.id !== movie.id));
      flashSuccess(`Deleted "${movie.title}".`);
      onCatalogMutated();
    } else {
      flashError(sbDel.error || 'Could not delete movie.');
    }
  };

  const handleMovieVideoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMovieUploadError(null);
    setMovieVideoFile(file);
    setMovieUploadName(file.name);
    setMovieUploadedUrl('');
    setMovieUploadProgress(null);
    setMovieSourceMode('upload');
  };

  const handleMoviePosterSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMovieUploadError(null);
    if (moviePosterPreviewUrl) {
      URL.revokeObjectURL(moviePosterPreviewUrl);
    }
    setMoviePosterFile(file);
    setMoviePosterName(file.name);
    setMoviePosterUploadedUrl('');
    setMoviePosterProgress(null);
    setMoviePosterPreviewUrl(URL.createObjectURL(file));
    setMovieSourceMode('upload');
  };

  const handleSeriesVideoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSeriesUploadName(file.name);
    setSeriesUploadProgress(1);
    setSeriesSourceMode('upload');
    try {
      const url = await uploadVideoFile(file, 'movies', setSeriesUploadProgress);
      setSeriesUploadedUrl(url);
      flashSuccess(`Uploaded Episode 1 video "${file.name}"!`);
    } catch (err) {
      setSeriesUploadProgress(null);
      setSeriesUploadedUrl('');
      flashError(err instanceof Error ? err.message : 'Video upload failed.');
    }
  };

  const handleEpisodeVideoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setEpUploadName(file.name);
    setEpUploadProgress(1);
    setEpSourceMode('upload');
    try {
      const url = await uploadVideoFile(file, 'movies', setEpUploadProgress);
      setEpUploadedUrl(url);
      flashSuccess(`Uploaded episode video "${file.name}"!`);
    } catch (err) {
      setEpUploadProgress(null);
      setEpUploadedUrl('');
      flashError(err instanceof Error ? err.message : 'Video upload failed.');
    }
  };

  const handleTrailerVideoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setTrailerUploadName(file.name);
    setTrailerUploadProgress(1);
    setTrailerSourceMode('upload');
    try {
      const url = await uploadVideoFile(file, 'funzone', setTrailerUploadProgress);
      setTrailerUploadedUrl(url);
      flashSuccess(`Uploaded FunZone video "${file.name}"!`);
    } catch (err) {
      setTrailerUploadProgress(null);
      setTrailerUploadedUrl('');
      flashError(err instanceof Error ? err.message : 'Video upload failed.');
    }
  };

  const handleFetchMovieTmdb = async (opts?: { silent?: boolean }) => {
    const cleanId = movieTmdbId.trim();
    const cleanTitle = movieTitle.trim();
    if (!cleanId && !cleanTitle) {
      if (!opts?.silent) {
        flashError('Enter a Movie Title or TMDB ID first to fetch from TMDB.');
      }
      return;
    }

    const resolvedKeyInfo = resolveTmdbKeyWithSource(vaultDraft.tmdbApiKey);
    const vaultKey = resolvedKeyInfo.key;
    if (!vaultKey && !tmdbConfigured) {
      if (!opts?.silent) {
        setTmdbSearchError(null);
        flashError(TMDB_MISSING_KEY_MESSAGE);
      }
      return;
    }
    setFetchingTmdb(true);
    setMovieUploadError(null);
    setTmdbSearchError(null);
    try {
      const parsedId = extractTmdbIdClient(cleanId);
      let resolvedData: {
        tmdbId?: number | null;
        title?: string | null;
        overview?: string | null;
        suggestedCategory?: Exclude<CategoryKey, 'All'>;
        genres?: string[];
        posterUrl?: string | null;
        backdropUrl?: string | null;
        rating?: number | null;
        voteCount?: number | null;
        popularity?: number | null;
        year?: number | null;
        runtimeMinutes?: number | null;
        trailerYoutubeId?: string | null;
        cast?: Array<{
          tmdbPersonId?: number;
          name: string;
          role: string;
          character?: string;
          initials: string;
          profileUrl?: string | null;
        }>;
      } | null = null;
      let shouldFallbackToProxy = false;

      // Try 1: Direct HTTPS fetch from browser (supports CORS on TMDB v3 API)
      if (vaultKey) {
        if (parsedId) {
          const direct = await fetchTmdbDirectById(parsedId, vaultKey, 'movie');
          if (direct.ok && direct.data) {
            resolvedData = direct.data;
          } else if (direct.networkOrCorsError) {
            shouldFallbackToProxy = true;
          } else {
            if (!opts?.silent) {
              flashError(direct.error || 'Movie Not Found - 404');
            }
            return;
          }
        } else if (cleanTitle) {
          const searchRes = await searchTmdbDirectByName(cleanTitle, vaultKey, 1);
          if (searchRes.ok && searchRes.results[0]) {
            const top = searchRes.results[0];
            const direct = await fetchTmdbDirectById(top.tmdbId, vaultKey, top.kind);
            resolvedData = direct.ok && direct.data ? direct.data : {
              tmdbId: top.tmdbId,
              title: top.title,
              overview: top.overview,
              genres: top.genres,
              posterUrl: top.posterUrl,
              backdropUrl: top.backdropUrl,
              rating: top.rating,
              year: top.year,
            };
          } else if (searchRes.networkOrCorsError) {
            shouldFallbackToProxy = true;
          } else {
            if (!opts?.silent) {
              flashError(searchRes.error || 'Movie Not Found - 404');
            }
            return;
          }
        }
      } else {
        console.error(
          'Key is undefined in fetch, but Vault shows Ready - Vault state not passed to Movies page',
          { keyLength: 0 }
        );
        shouldFallbackToProxy = true;
      }

      // Try 2: Server proxy fallback (when direct browser fetch blocked by CORS or key lives only on server env)
      if (!resolvedData && shouldFallbackToProxy) {
        const params = new URLSearchParams({ kind: 'movie' });
        if (cleanId) params.set('tmdbId', cleanId);
        if (cleanTitle) params.set('title', cleanTitle);

        const headers: HeadersInit = {};
        if (vaultKey) {
          headers['x-tmdb-key'] = vaultKey;
        }

        const proxyUrl = `/api/tmdb?${params.toString()}`;
        let resp = await fetch(proxyUrl, { credentials: 'include', headers });
        if (resp.status === 404) {
          resp = await fetch(`/api/tmdb/lookup?${params.toString()}`, {
            credentials: 'include',
            headers,
          });
        }

        const proxyData = await resp.json().catch(() => null);
        if (!proxyData) {
          const diag = formatTmdbDiagnosticError(
            resp.status || 'ERR',
            resp.statusText || 'Non-JSON response from proxy',
            proxyUrl,
            vaultKey.length
          );
          console.error(diag);
          if (!opts?.silent) flashError(diag);
          return;
        }
        if (!proxyData.configured) {
          if (!opts?.silent) flashError(proxyData.error || TMDB_MISSING_KEY_MESSAGE);
          return;
        }
        if (resp.status === 401 || /invalid api key|401/i.test(String(proxyData.error || ''))) {
          if (!opts?.silent) flashError(TMDB_INVALID_KEY_MESSAGE);
          return;
        }
        if (!resp.ok || !proxyData.found) {
          if (!opts?.silent) flashError(proxyData.error || 'Movie Not Found - 404');
          return;
        }
        resolvedData = proxyData;
      }

      if (!resolvedData) {
        if (!opts?.silent) flashError('Movie Not Found - 404');
        return;
      }
      const data = resolvedData;

      if (data.title && (!movieTitle.trim() || Boolean(cleanId))) {
        setMovieTitle(data.title);
      }
      if (data.tmdbId && !cleanId) {
        setMovieTmdbId(String(data.tmdbId));
      }
      if (data.overview) {
        setMovieDescription(data.overview);
      }

      const mappedCategory: Exclude<CategoryKey, 'All'> =
        data.suggestedCategory ||
        mapTmdbGenresToCategory(
          Array.isArray(data.genres) ? data.genres : [],
          []
        );
      setMovieCategory(mappedCategory);

      if (data.posterUrl) {
        setMovieTmdbPosterUrl(data.posterUrl);
      }
      if (data.backdropUrl) {
        setMovieTmdbBackdropUrl(data.backdropUrl);
      }
      setMovieTmdbRating(
        typeof data.rating === 'number' && data.rating > 0
          ? Number(data.rating.toFixed(1))
          : null
      );
      setMovieTmdbVoteCount(
        typeof data.voteCount === 'number' && data.voteCount >= 0
          ? Math.round(data.voteCount)
          : null
      );
      setMovieTmdbPopularity(
        typeof data.popularity === 'number' && data.popularity >= 0
          ? Number(data.popularity.toFixed(2))
          : null
      );
      setMovieTmdbYear(
        typeof data.year === 'number' && data.year > 1900 ? data.year : null
      );
      if (typeof data.runtimeMinutes === 'number' && data.runtimeMinutes > 0) {
        setMovieRuntimeMinutes(formatRuntimeMinutesLabel(data.runtimeMinutes));
      }
      if (Array.isArray(data.genres) && data.genres.length > 0 && !movieGenresCustomized) {
        setMovieGenres(data.genres);
      }
      if (data.trailerYoutubeId && !movieYtUrl.trim()) {
        setMovieYtUrl(buildYouTubeWatchUrl(String(data.trailerYoutubeId)));
      }
      if (Array.isArray(data.cast) && data.cast.length > 0) {
        setMovieTmdbCast(data.cast.slice(0, 10));
      } else {
        setMovieTmdbCast([]);
      }
      if (!opts?.silent) {
        flashSuccess(
          `Loaded TMDB metadata for "${data.title || cleanTitle}" (${mappedCategory}).`
        );
      }
    } catch {
      if (!opts?.silent) {
        flashError(TMDB_NETWORK_ERROR_MESSAGE);
      }
    } finally {
      setFetchingTmdb(false);
    }
  };

  const resetMovieFormFields = () => {
    setMovieTitle('');
    setMovieYtUrl('');
    setMovieTmdbId('');
    setMovieDescription('');
    setMovieTmdbPosterUrl('');
    setMovieTmdbBackdropUrl('');
    setMovieTmdbRating(null);
    setMovieTmdbVoteCount(null);
    setMovieTmdbPopularity(null);
    setMovieTmdbYear(null);
    setSeriesMetaSeasons(null);
    setSeriesMetaEpisodes(null);
    setSeriesMetaStatus('');
    setSeriesMetaSeasonsList([]);
    setManualEpTitle('');
    setManualEpUrl('');
    setManualEpDuration('');
    setMovieTmdbCast([]);
    setManualCastName('');
    setManualCastCharacter('');
    setManualCastPhoto('');
    setMovieRuntimeMinutes('');
    setShowManualMovieFields(false);
    setMovieCategory('Hollywood Action');
    setMovieGenres(['Action']);
    setMovieGenresCustomized(false);
    setMovieVideoFile(null);
    setMovieUploadedUrl('');
    setMovieUploadProgress(null);
    setMovieUploadName('');
    setMoviePosterFile(null);
    setMoviePosterUploadedUrl('');
    setMoviePosterProgress(null);
    setMoviePosterName('');
    if (moviePosterPreviewUrl) {
      URL.revokeObjectURL(moviePosterPreviewUrl);
      setMoviePosterPreviewUrl('');
    }
    setMovieUploadError(null);
  };

  const handleCreateMovie = async (e: React.FormEvent) => {
    e.preventDefault();
    setMovieUploadError(null);
    const parsedDurationSeconds = parseDurationLabelToSeconds(movieRuntimeMinutes);
    const computedDurationSeconds =
      parsedDurationSeconds > 0 ? parsedDurationSeconds : undefined;
    const computedDurationLabel = computedDurationSeconds
      ? formatRuntimeMinutesLabel(Math.round(computedDurationSeconds / 60))
      : movieRuntimeMinutes.trim();

    if (movieSourceMode === 'upload') {
      if (!movieTitle.trim()) {
        const msg = `Please enter a ${movieContentType === 'series' ? 'Series' : 'Movie'} Title before uploading.`;
        setMovieUploadError(msg);
        flashError(msg);
        return;
      }
      if (!movieUploadedUrl && !movieVideoFile && movieContentType === 'movie') {
        const msg = 'Please select an MP4/WebM/MOV video file to upload.';
        setMovieUploadError(msg);
        flashError(msg);
        return;
      }

      setAddingMovie(true);
      try {
        let finalVideoUrl = movieUploadedUrl;
        if (!finalVideoUrl && movieVideoFile) {
          setMovieUploadProgress(1);
          finalVideoUrl = await uploadToCloudinary(movieVideoFile, {
            resourceType: 'video',
            onProgress: (pct) => setMovieUploadProgress(pct),
          });
          setMovieUploadedUrl(finalVideoUrl);
        }

        let finalPosterUrl = moviePosterUploadedUrl;
        if (!finalPosterUrl && moviePosterFile) {
          setMoviePosterProgress(1);
          finalPosterUrl = await uploadToCloudinary(moviePosterFile, {
            resourceType: 'image',
            optimizeWidth: 500,
            onProgress: (pct) => setMoviePosterProgress(pct),
          });
          setMoviePosterUploadedUrl(finalPosterUrl);
        }

        const effectivePoster = resolvePosterUrl(
          finalPosterUrl || movieTmdbPosterUrl,
          movieCategory
        );

        let backendHandled = false;
        try {
          const resp = await fetch('/api/admin/movies', {
            method: 'POST',
            credentials: 'include',
            headers: buildAuthHeaders(true),
            body: JSON.stringify({
              title: movieTitle.trim(),
              type: movieContentType,
              videoType: 'upload',
              videoUrl: finalVideoUrl,
              video_url: finalVideoUrl,
              posterUrl: finalPosterUrl || movieTmdbPosterUrl || undefined,
              poster_url: finalPosterUrl || movieTmdbPosterUrl || undefined,
              backdropUrl: movieTmdbBackdropUrl || undefined,
              description: movieDescription.trim() || undefined,
              voteCount: movieTmdbVoteCount && movieTmdbVoteCount > 0 ? movieTmdbVoteCount : undefined,
              popularity: movieTmdbPopularity && movieTmdbPopularity > 0 ? movieTmdbPopularity : undefined,
              year: movieTmdbYear && movieTmdbYear > 0 ? movieTmdbYear : undefined,
              durationSeconds: movieContentType === 'movie' ? computedDurationSeconds : undefined,
              durationLabel: computedDurationLabel || undefined,
              runtime: computedDurationSeconds ? Math.round(computedDurationSeconds / 60) : undefined,
              numberOfSeasons: movieContentType === 'series' && seriesMetaSeasons ? seriesMetaSeasons : undefined,
              numberOfEpisodes: movieContentType === 'series' && seriesMetaEpisodes ? seriesMetaEpisodes : undefined,
              status: movieContentType === 'series' && seriesMetaStatus ? seriesMetaStatus : undefined,
              seasons: movieContentType === 'series' && seriesMetaSeasonsList.length > 0 ? seriesMetaSeasonsList : undefined,
              tmdbId: movieTmdbId.trim() || undefined,
              category: movieCategory,
              legalSource: movieGenres.includes('Kids')
                ? 'catalog_only'
                : movieLegalSource === 'auto'
                  ? undefined
                  : movieLegalSource,
              genres: movieGenres,
              useTmdbGenres: !movieGenresCustomized && !movieGenres.includes('Kids'),
              ageRating: movieAgeRating,
              cast: movieTmdbCast.length > 0 ? movieTmdbCast : undefined,
              casts: movieTmdbCast.length > 0 ? movieTmdbCast : undefined,
              frontPage: !movieGenres.includes('Kids'),
            }),
          });
          const rawText = await resp.text();
          let data: Record<string, any> | null = null;
          try {
            data = rawText ? (JSON.parse(rawText) as Record<string, any>) : null;
          } catch {
            data = null;
          }

          if (data) {
            backendHandled = true;
            if (!resp.ok) {
              const msg = data.error || 'Could not save uploaded movie.';
              setErrorMessage(null);
              setMovieUploadError(msg);
              return;
            }
            console.log('Saved:', data!.movie.rating, data!.movie.cast);
            setMovies((prev) => [data!.movie, ...prev]);
            if (data.createdTrailer) {
              setTrailers((prev) => [
                data!.createdTrailer,
                ...prev.filter((t) => t.id !== data!.createdTrailer.id),
              ]);
            }
            if (data.stats) setStats(data.stats);
            const wasSeries = movieContentType === 'series';
            resetMovieFormFields();
            flashSuccess(
              wasSeries
                ? 'Series Added Successfully'
                : data.createdTrailer
                  ? `Uploaded "${data.movie.title}" & auto-created FunZone trailer.`
                  : `Uploaded "${data.movie.title}" to Cloudinary.`
            );
            onCatalogMutated();
            return;
          }
        } catch {
          // Fall back to direct Supabase insert below
        }

        if (!backendHandled) {
          const sbRes = await insertMovieToSupabase({
            title: movieTitle.trim(),
            category: movieCategory,
            youtube_url: '',
            genres: movieGenres,
            age_rating: movieAgeRating,
            description: movieDescription.trim() || 'Full-length feature presentation.',
            poster_url: effectivePoster,
            video_url: finalVideoUrl,
          });
          if (!sbRes.ok || !sbRes.movie) {
            const msg = sbRes.error || 'Could not save uploaded movie to Supabase.';
            setErrorMessage(null);
            setMovieUploadError(msg);
            return;
          }
          setMovies((prev) => [sbRes.movie!, ...prev]);
          resetMovieFormFields();
          flashSuccess(`Published "${sbRes.movie.title}" to Supabase!`);
          onCatalogMutated();
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Upload Failed - Try Again';
        if (!movieUploadedUrl) setMovieUploadProgress(null);
        if (!moviePosterUploadedUrl) setMoviePosterProgress(null);
        setErrorMessage(null);
        setMovieUploadError(msg);
      } finally {
        setAddingMovie(false);
      }
      return;
    }

    const cleanTitle = movieTitle.trim();
    const cleanYt = detectedMovieYt.cleanUrl || movieYtUrl.trim();
    const cleanTmdb = movieTmdbId.trim();

    if (!cleanTitle && !cleanTmdb) {
      const msg = 'Enter a Movie Title or TMDB ID.';
      setMovieUploadError(msg);
      flashError(msg);
      return;
    }
    if (!cleanYt && !cleanTmdb) {
      const msg = 'Paste a valid YouTube Link or TMDB ID.';
      setMovieUploadError(msg);
      flashError(msg);
      return;
    }

    setAddingMovie(true);
    try {
      let backendHandled = false;
      try {
        const resp = await fetch('/api/admin/movies', {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(true),
          body: JSON.stringify({
            title: cleanTitle,
            type: movieContentType,
            videoType: 'youtube',
            youtubeUrl: cleanYt,
            tmdbId: cleanTmdb,
            description: movieDescription.trim() || undefined,
            posterUrl: movieTmdbPosterUrl || undefined,
            backdropUrl: movieTmdbBackdropUrl || undefined,
            voteCount: movieTmdbVoteCount && movieTmdbVoteCount > 0 ? movieTmdbVoteCount : undefined,
            popularity: movieTmdbPopularity && movieTmdbPopularity > 0 ? movieTmdbPopularity : undefined,
            year: movieTmdbYear && movieTmdbYear > 0 ? movieTmdbYear : undefined,
            durationSeconds: movieContentType === 'movie' ? computedDurationSeconds : undefined,
            durationLabel: computedDurationLabel || undefined,
            runtime: computedDurationSeconds ? Math.round(computedDurationSeconds / 60) : undefined,
            numberOfSeasons: movieContentType === 'series' && seriesMetaSeasons ? seriesMetaSeasons : undefined,
            numberOfEpisodes: movieContentType === 'series' && seriesMetaEpisodes ? seriesMetaEpisodes : undefined,
            status: movieContentType === 'series' && seriesMetaStatus ? seriesMetaStatus : undefined,
            seasons: movieContentType === 'series' && seriesMetaSeasonsList.length > 0 ? seriesMetaSeasonsList : undefined,
            category: movieCategory,
            legalSource: movieGenres.includes('Kids')
              ? 'catalog_only'
              : movieLegalSource === 'auto'
                ? undefined
                : movieLegalSource,
            genres: movieGenres,
            useTmdbGenres: !movieGenresCustomized && !movieGenres.includes('Kids'),
            ageRating: movieAgeRating,
            cast: movieTmdbCast.length > 0 ? movieTmdbCast : undefined,
            casts: movieTmdbCast.length > 0 ? movieTmdbCast : undefined,
            frontPage: !movieGenres.includes('Kids'),
          }),
        });
        const rawText = await resp.text();
        let data: Record<string, any> | null = null;
        try {
          data = rawText ? (JSON.parse(rawText) as Record<string, any>) : null;
        } catch {
          data = null;
        }

        if (data) {
          backendHandled = true;
          if (!resp.ok) {
            const msg = data.error || 'Could not save movie.';
            setErrorMessage(null);
            setMovieUploadError(msg);
            return;
          }
          console.log('Saved:', data!.movie.rating, data!.movie.cast);
          setMovies((prev) => [data!.movie, ...prev]);
          if (data.createdTrailer) {
            setTrailers((prev) => [
              data!.createdTrailer,
              ...prev.filter((t) => t.id !== data!.createdTrailer.id),
            ]);
          }
          if (data.stats) setStats(data.stats);
          const wasSeries = movieContentType === 'series';
          resetMovieFormFields();
          flashSuccess(
            wasSeries
              ? 'Series Added Successfully'
              : data.createdTrailer
                ? `Published "${data.movie.title}" & created FunZone trailer!`
                : `Published "${data.movie.title}"!`
          );
          onCatalogMutated();
          return;
        }
      } catch {
        // Fall through to direct Supabase insert
      }

      if (!backendHandled) {
        const ytId = extractYouTubeVideoId(cleanYt) || '';
        const watchUrl = ytId ? buildYouTubeWatchUrl(ytId) : cleanYt;
        const sbRes = await insertMovieToSupabase({
          title: cleanTitle || `Movie #${cleanTmdb}`,
          category: movieCategory,
          youtube_url: watchUrl,
          genres: movieGenres,
          age_rating: movieAgeRating,
          description: movieDescription.trim() || 'Full-length feature presentation.',
          poster_url: resolvePosterUrl(movieTmdbPosterUrl, movieCategory),
        });
        if (!sbRes.ok || !sbRes.movie) {
          const msg = sbRes.error || 'Could not save movie to Supabase.';
          setErrorMessage(null);
          setMovieUploadError(msg);
          return;
        }
        setMovies((prev) => [sbRes.movie!, ...prev]);
        resetMovieFormFields();
        flashSuccess(`Published "${sbRes.movie.title}"!`);
        onCatalogMutated();
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Could not save movie.';
      setErrorMessage(null);
      setMovieUploadError(msg);
    } finally {
      setAddingMovie(false);
    }
  };

  const handleCreateSeries = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddingSeries(true);
    try {
      const cleanYt = detectedSeriesYt.cleanUrl || seriesYtUrl;
      const resp = await fetch('/api/admin/series', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify({
          title: seriesTitle,
          videoType: seriesSourceMode === 'upload' && seriesUploadedUrl ? 'upload' : 'youtube',
          videoUrl: seriesSourceMode === 'upload' ? seriesUploadedUrl : undefined,
          youtubeUrl: cleanYt,
          tmdbId: seriesTmdbId,
          category: seriesCategory,
          genres: seriesGenres,
          ageRating: seriesAgeRating,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        flashError(data.error || 'Could not create series.');
        return;
      }
      setSeries((prev) => [data.series, ...prev]);
      setEpSeriesId(data.series.id);
      setStats(data.stats);
      setSeriesTitle('');
      setSeriesYtUrl('');
      setSeriesTmdbId('');
      setSeriesUploadedUrl('');
      setSeriesUploadProgress(null);
      setSeriesUploadName('');
      flashSuccess(
        `Created series "${data.series.title}" (${
          data.series.cast?.length ? `${data.series.cast.length} TMDB cast fetched` : 'Cast synced'
        }).`
      );
      onCatalogMutated();
    } finally {
      setAddingSeries(false);
    }
  };

  const handleDeleteSeries = async (ser: SeriesItem) => {
    const resp = await fetch(`/api/admin/series/${encodeURIComponent(ser.id)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(false),
    });
    const data = await resp.json();
    if (resp.ok) {
      setSeries((prev) => prev.filter((s) => s.id !== ser.id));
      setStats(data.stats);
      flashSuccess(`Deleted series "${ser.title}".`);
      onCatalogMutated();
    }
  };

  const handleAddEpisode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!epSeriesId) return;
    const cleanYt = detectedEpYt.cleanUrl || epYtUrl;
    const resp = await fetch(
      `/api/admin/series/${encodeURIComponent(epSeriesId)}/episodes`,
      {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify({
          seasonNumber: Number(epSeasonNum),
          episodeNumber: Number(epNumber),
          title: epTitle,
          videoType: epSourceMode === 'upload' && epUploadedUrl ? 'upload' : 'youtube',
          videoUrl: epSourceMode === 'upload' ? epUploadedUrl : undefined,
          youtubeUrl: cleanYt,
          durationMinutes: Number(epDurationMins),
        }),
      }
    );
    const data = await resp.json();
    if (!resp.ok) {
      flashError(data.error || 'Could not add episode.');
      return;
    }
    setSeries((prev) => prev.map((s) => (s.id === epSeriesId ? data.series : s)));
    setEpTitle('');
    setEpYtUrl('');
    setEpUploadedUrl('');
    setEpUploadProgress(null);
    setEpUploadName('');
    flashSuccess(`Added episode to Season ${epSeasonNum}.`);
    onCatalogMutated();
  };

  const handleCreateTrailer = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanYt = detectedTrailerYt.cleanUrl || trailerYtUrl;
    const resp = await fetch('/api/admin/trailers', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(true),
      body: JSON.stringify({
        title: trailerTitle,
        videoType:
          trailerSourceMode === 'upload' && trailerUploadedUrl ? 'upload' : 'youtube',
        videoUrl: trailerSourceMode === 'upload' ? trailerUploadedUrl : undefined,
        youtubeUrl: cleanYt,
        tmdbId: trailerTmdbId,
        category: trailerCategory,
        legalSource: trailerLegalSource,
        year: Number(trailerYear),
        description: trailerDesc,
      }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      flashError(data.error || 'Could not add trailer.');
      return;
    }
    setTrailers(data.trailers || []);
    setStats(data.stats);
    setTrailerTitle('');
    setTrailerYtUrl('');
    setTrailerTmdbId('');
    setTrailerUploadedUrl('');
    setTrailerUploadProgress(null);
    setTrailerUploadName('');
    setTrailerDesc('');
    flashSuccess(`Added FunZone video "${data.trailer.title}".`);
    onCatalogMutated();
  };

  const handleDeleteTrailer = async (trailer: AdminTrailer) => {
    const resp = await fetch(
      `/api/admin/trailers/${encodeURIComponent(trailer.id)}`,
      {
        method: 'DELETE',
        credentials: 'include',
        headers: buildAuthHeaders(false),
      }
    );
    const data = await resp.json();
    if (resp.ok) {
      setTrailers(data.trailers || []);
      setStats(data.stats);
      flashSuccess(`Deleted trailer "${trailer.title}".`);
      onCatalogMutated();
    }
  };

  const handleRequestStatus = async (
    reqItem: MovieRequestEntry,
    status: 'pending' | 'fulfilled'
  ) => {
    const resp = await fetch(
      `/api/admin/requests/${encodeURIComponent(reqItem.id)}`,
      {
        method: 'PATCH',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify({ status }),
      }
    );
    const data = await resp.json();
    if (resp.ok) {
      setRequests(data.requests || []);
      setStats(data.stats);
      flashSuccess(`Request marked ${status}.`);
    }
  };

  const handleDeleteRequest = async (id: string) => {
    const resp = await fetch(`/api/admin/requests/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(false),
    });
    const data = await resp.json();
    if (resp.ok) {
      setRequests(data.requests || []);
      setStats(data.stats);
    }
  };

  const handleFeedbackStatus = async (
    item: FeedbackEntry,
    status: 'open' | 'reviewed'
  ) => {
    const resp = await fetch(`/api/admin/feedback/${encodeURIComponent(item.id)}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders(true),
      body: JSON.stringify({ status }),
    });
    const data = await resp.json();
    if (resp.ok) {
      setFeedback(data.feedback || []);
      setStats(data.stats);
      flashSuccess(`Feedback marked ${status}.`);
    }
  };

  const handleDeleteFeedback = async (id: string) => {
    const resp = await fetch(`/api/admin/feedback/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(false),
    });
    const data = await resp.json();
    if (resp.ok) {
      setFeedback(data.feedback || []);
      setStats(data.stats);
    }
  };

  const handleReportStatus = async (
    report: ReportItem,
    status: 'new' | 'fixed'
  ) => {
    const resp = await fetch(`/api/admin/reports/${encodeURIComponent(report.id)}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders(true),
      body: JSON.stringify({ status }),
    });
    const data = await resp.json();
    if (resp.ok) {
      setReports(data.reports || []);
      flashSuccess(`Report marked ${status}.`);
    }
  };

  const handleDeleteReport = async (id: string) => {
    const resp = await fetch(`/api/admin/reports/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(false),
    });
    const data = await resp.json();
    if (resp.ok) {
      setReports(data.reports || []);
      flashSuccess('Report deleted.');
    }
  };

  const handleMessageRead = async (msg: ContactMessageItem, read: boolean) => {
    const resp = await fetch(`/api/admin/messages/${encodeURIComponent(msg.id)}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders(true),
      body: JSON.stringify({ read }),
    });
    const data = await resp.json();
    if (resp.ok) {
      setMessages(data.messages || []);
      flashSuccess(read ? 'Message marked as read.' : 'Message marked unread.');
    }
  };

  const handleDeleteMessage = async (id: string) => {
    const resp = await fetch(`/api/admin/messages/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(false),
    });
    const data = await resp.json();
    if (resp.ok) {
      setMessages(data.messages || []);
      flashSuccess('Message deleted.');
    }
  };

  // =========================================================================
  // LOCAL BUSINESS ADS (Video <=30s / <=5MB OR Poster <=500KB + Positioning)
  // =========================================================================
  const uploadLocalAdVideoFile = useCallback(
    async (file: File, onProgress: (pct: number) => void): Promise<string> => {
      try {
        return await uploadToCloudinary(file, {
          resourceType: 'video',
          optimizeWidth: 720,
          onProgress,
        });
      } catch {
        return await new Promise<string>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open('POST', '/api/admin/upload-video?bucket=ads', true);
          xhr.setRequestHeader('x-file-name', file.name || 'ad.mp4');
          xhr.setRequestHeader('Content-Type', file.type || 'video/mp4');
          xhr.upload.onprogress = (ev) => {
            if (ev.lengthComputable && ev.total > 0) {
              onProgress(
                Math.min(99, Math.max(1, Math.round((ev.loaded / ev.total) * 100)))
              );
            }
          };
          xhr.onload = () => {
            try {
              const parsed = JSON.parse(xhr.responseText || '{}') as {
                videoUrl?: string;
                error?: string;
              };
              if (xhr.status >= 200 && xhr.status < 300 && parsed.videoUrl) {
                onProgress(100);
                resolve(String(parsed.videoUrl));
              } else {
                reject(new Error(parsed.error || `Upload failed (${xhr.status})`));
              }
            } catch {
              reject(new Error('Invalid server response uploading ad video.'));
            }
          };
          xhr.onerror = () => reject(new Error('Upload Failed - Try Again'));
          xhr.send(file);
        });
      }
    },
    []
  );

  const readVideoDurationSeconds = (file: File): Promise<number> => {
    return new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      const vid = document.createElement('video');
      vid.preload = 'metadata';
      const cleanup = () => {
        URL.revokeObjectURL(objectUrl);
      };
      vid.onloadedmetadata = () => {
        const dur = vid.duration;
        cleanup();
        resolve(dur);
      };
      vid.onerror = () => {
        cleanup();
        reject(new Error('Could not read video duration.'));
      };
      vid.src = objectUrl;
    });
  };

  const handleLocalAdVideoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAdFormError(null);
    if (file.size > MAX_AD_VIDEO_BYTES) {
      const msg = 'Ad video must be 5MB or smaller.';
      setAdFormError(msg);
      flashError(msg);
      e.target.value = '';
      return;
    }

    setAdVideoUrl('');
    setAdVideoDuration(null);
    setAdVideoLabel(file.name);

    try {
      const rawDuration = await readVideoDurationSeconds(file);
      const check = validateLocalAdDuration(rawDuration);
      if (!check.valid) {
        const msg = check.error || 'Video must be 30 sec or less';
        setAdFormError(msg);
        setAdVideoLabel('');
        setAdVideoProgress(null);
        flashError(msg);
        e.target.value = '';
        return;
      }

      setAdVideoDuration(check.durationSeconds);
      setAdVideoProgress(1);
      const uploadedUrl = await uploadLocalAdVideoFile(file, setAdVideoProgress);
      setAdVideoUrl(uploadedUrl);
      flashSuccess(`Ad video "${file.name}" (${check.durationSeconds}s) ready!`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Upload Failed - Try Again';
      setAdFormError(msg);
      setAdVideoProgress(null);
      flashError(msg);
    }
  };

  const handleLocalAdImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAdFormError(null);
    if (file.size > MAX_AD_IMAGE_BYTES) {
      const msg = 'Ad poster image must be 500KB or smaller.';
      setAdFormError(msg);
      flashError(msg);
      e.target.value = '';
      return;
    }

    setAdImageLabel(file.name);
    setAdImageProgress(1);
    try {
      const uploadedUrl = await uploadToCloudinary(file, {
        resourceType: 'image',
        optimizeWidth: 800,
        onProgress: setAdImageProgress,
      });
      setAdImageUrl(uploadedUrl);
      flashSuccess(`Ad poster "${file.name}" uploaded!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload Failed - Try Again';
      setAdFormError(msg);
      setAdImageProgress(null);
      flashError(msg);
    }
  };

  const isAdMediaUploading =
    (adVideoProgress !== null && adVideoProgress < 100) ||
    (adImageProgress !== null && adImageProgress < 100);

  const handleCreateLocalAd = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdFormError(null);

    if (isAdMediaUploading) {
      setAdFormError('Wait for media upload to reach 100% before saving.');
      return;
    }

    const cleanVideo = adVideoUrl.trim();
    const cleanImage = adImageUrl.trim();
    if (!cleanVideo && !cleanImage) {
      const msg = 'Upload or paste a Video Ad (30s max) or a Poster Image.';
      setAdFormError(msg);
      flashError(msg);
      return;
    }

    if (cleanVideo && adVideoDuration && adVideoDuration > MAX_LOCAL_AD_DURATION_SECONDS) {
      const msg = 'Video must be 30 sec or less';
      setAdFormError(msg);
      flashError(msg);
      return;
    }

    setPublishingAd(true);
    try {
      const resp = await fetch('/api/admin/local-ads', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify({
          businessName: adBusiness.trim(),
          businessPhone: adPhone.trim() || undefined,
          linkType: adLinkType,
          linkUrl: adLink.trim() || undefined,
          tagline: adTagline.trim() || undefined,
          videoUrl: cleanVideo || undefined,
          imageUrl: cleanImage || undefined,
          durationSeconds: adVideoDuration || 15,
          position: adPosition,
          movieScope: adMovieScope,
          selectedMovieIds: adMovieScope === 'selected' ? adSelectedMovieIds : [],
          preRollEnabled: adPreRollEnabled,
          frequency: adFrequency,
          durationDays: Number(adDurationDays) || undefined,
          startDate: adStartDate || undefined,
          endDate: adEndDate || undefined,
          showOnFrontPage: adPosition !== 'preroll',
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        const errMsg = data.error || 'Could not publish local ad.';
        setAdFormError(errMsg);
        flashError(errMsg);
        return;
      }
      setLocalAds(data.localAds);
      setAdBusiness('');
      setAdPhone('');
      setAdLink('');
      setAdTagline('');
      setAdVideoUrl('');
      setAdVideoLabel('');
      setAdVideoDuration(null);
      setAdVideoProgress(null);
      setAdImageUrl('');
      setAdImageLabel('');
      setAdImageProgress(null);
      setAdSelectedMovieIds([]);
      setAdStartDate('');
      setAdEndDate('');
      flashSuccess('Local Business Ad published.');
      onCatalogMutated();
    } finally {
      setPublishingAd(false);
    }
  };

  const handleToggleLocalAd = async (ad: LocalAd) => {
    const resp = await fetch(`/api/admin/local-ads/${encodeURIComponent(ad.id)}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders(true),
      body: JSON.stringify({ active: !ad.active }),
    });
    const data = await resp.json();
    if (resp.ok) {
      setLocalAds(data.localAds);
      onCatalogMutated();
    }
  };

  const handleDeleteLocalAd = async (adId: string) => {
    const resp = await fetch(`/api/admin/local-ads/${encodeURIComponent(adId)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(false),
    });
    const data = await resp.json();
    if (resp.ok) {
      setLocalAds(data.localAds);
      flashSuccess('Local ad removed.');
      onCatalogMutated();
    }
  };

  const handleDownloadAdminZip = async () => {
    setDownloadingZip(true);
    try {
      const resp = await fetch('/api/download-zip', {
        credentials: 'include',
        headers: buildAuthHeaders(false),
      });
      if (!resp.ok) {
        flashError('Failed to download app archive.');
        return;
      }
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'streamwilly-app.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      flashSuccess('Downloaded StreamWilly source archive.');
    } catch {
      flashError('Network error downloading ZIP archive.');
    } finally {
      setDownloadingZip(false);
    }
  };

  const openInboxCount =
    requests.filter((r) => r.status === 'pending').length +
    feedback.filter((f) => f.status === 'open').length;
  const newReportsCount = reports.filter((r) => r.status === 'new').length;
  const unreadMessagesCount = messages.filter((m) => !m.read).length;

  const formattedTodayDate = nowClock.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const formattedLiveTime = nowClock.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const viewsLast7DaysSeries = useMemo(() => {
    if (analytics?.viewsLast7Days && analytics.viewsLast7Days.length === 7) {
      return analytics.viewsLast7Days;
    }
    const nowMs = Date.now();
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(nowMs - (6 - i) * 86_400_000);
      return {
        date: d.toISOString().slice(0, 10),
        label: d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
        count: 0,
      };
    });
  }, [analytics?.viewsLast7Days]);

  const topCategoriesBreakdown = useMemo(() => {
    const hollywoodMovies = movies.filter(
      (m) => m.category === 'Hollywood Action' && isNonKidsMovie(m)
    );
    const bongoMovies = movies.filter(
      (m) =>
        isNonKidsMovie(m) &&
        /bongo|kenyan|tanzania|swahili|east africa/i.test(
          `${m.category} ${m.channelTitle} ${m.title} ${(m.genres || []).join(' ')}`
        )
    );
    const kidsMovies = movies.filter((m) => isKidsMovie(m));
    const seriesItems = series;

    const sumViews = (items: Array<{ views?: number }>) =>
      items.reduce((acc, item) => acc + Math.max(0, Number(item.views || 0)), 0);

    const rows = [
      {
        key: 'hollywood',
        label: 'Hollywood',
        count: hollywoodMovies.length,
        views: sumViews(hollywoodMovies),
      },
      {
        key: 'bongo',
        label: 'Bongo',
        count: bongoMovies.length,
        views: sumViews(bongoMovies),
      },
      {
        key: 'kids',
        label: 'Kids',
        count: kidsMovies.length,
        views: sumViews(kidsMovies),
      },
      {
        key: 'series',
        label: 'Series',
        count: seriesItems.length,
        views: sumViews(seriesItems),
      },
    ];

    const maxViews = Math.max(...rows.map((r) => r.views));
    const useViewsScale = maxViews > 0;
    const maxMetric = Math.max(1, ...rows.map((r) => (useViewsScale ? r.views : r.count)));

    return rows.map((r) => {
      const metric = useViewsScale ? r.views : r.count;
      return {
        ...r,
        useViewsScale,
        pct: metric > 0 ? Math.max(10, Math.round((metric / maxMetric) * 100)) : 4,
      };
    });
  }, [movies, series]);

  const rankedMostWatched = useMemo(() => {
    const tracked = analytics?.mostWatched?.[mostWatchedPeriod] || [];
    if (tracked.length > 0) {
      return tracked.slice(0, 5);
    }
    return [...movies]
      .sort(
        (a, b) =>
          (b.views || 0) - (a.views || 0) ||
          (b.rating || 0) - (a.rating || 0) ||
          (b.year || 0) - (a.year || 0)
      )
      .slice(0, 5)
      .map((m) => ({
        movieId: m.id,
        title: m.title,
        posterUrl: m.posterUrl,
        category: `${m.category} · ${m.year}`,
        viewsCount: m.views || 0,
        itemType: 'movie' as const,
      }));
  }, [analytics?.mostWatched, mostWatchedPeriod, movies]);

  const totalMoviesCount = movies.length > 0 ? movies.length : stats?.totalMovies ?? 30;
  const totalViewsDisplay = Math.max(analytics?.totalViews ?? 0, stats?.totalViews ?? 0);
  const totalUsersDisplay = analytics?.totalUsers ?? dashboardV2?.totalUsers ?? 0;
  const liveVisitorsCount = liveStats?.liveCount ?? 0;

  const dashboardChartData = useMemo(() => {
    const multiplier = dashboardRange === '30d' ? 2.1 : dashboardRange === 'all' ? 3.4 : 1;
    const base = [
      { label: 'Mon', views: 1180, date: 'Day 1' },
      { label: 'Tue', views: 1720, date: 'Day 2' },
      { label: 'Wed', views: 1380, date: 'Day 3' },
      { label: 'Thu', views: 2140, date: 'Day 4' },
      { label: 'Fri', views: 2890, date: 'Day 5' },
      { label: 'Sat', views: 3420, date: 'Day 6' },
      { label: 'Sun', views: 3980, date: 'Day 7' },
    ];
    return base.map((item) => ({
      ...item,
      views: Math.round(item.views * multiplier),
    }));
  }, [dashboardRange]);

  const topGenresData = useMemo(
    () => [
      { genre: 'Action', views: 4820, pct: 100 },
      { genre: 'Drama', views: 3940, pct: 82 },
      { genre: 'Sci-Fi', views: 2760, pct: 57 },
      { genre: 'Comedy', views: 1980, pct: 41 },
      { genre: 'Horror', views: 1430, pct: 30 },
      { genre: 'Romance', views: 870, pct: 18 },
    ],
    []
  );

  const showcaseGuests = useMemo(
    () => [
      {
        id: 'g-1',
        name: 'Sophia Carter',
        email: 'sophia.carter@gmail.com',
        plan: 'Premium' as const,
        joined: 'Today, 10:24 AM',
        status: 'Active' as const,
        initials: 'SC',
        avatarBg: 'from-rose-500 to-red-700',
      },
      {
        id: 'g-2',
        name: 'Liam Bennett',
        email: 'liam.b@gmail.com',
        plan: 'Free' as const,
        joined: 'Today, 09:15 AM',
        status: 'Active' as const,
        initials: 'LB',
        avatarBg: 'from-sky-500 to-blue-700',
      },
      {
        id: 'g-3',
        name: 'Emma Wilson',
        email: 'emma.wilson@outlook.com',
        plan: 'Premium' as const,
        joined: 'Yesterday',
        status: 'Active' as const,
        initials: 'EW',
        avatarBg: 'from-amber-500 to-orange-700',
      },
      {
        id: 'g-4',
        name: 'Noah Davis',
        email: 'noah.davis@yahoo.com',
        plan: 'Free' as const,
        joined: 'Yesterday',
        status: 'Pending' as const,
        initials: 'ND',
        avatarBg: 'from-emerald-500 to-teal-700',
      },
      {
        id: 'g-5',
        name: 'Ava Thompson',
        email: 'ava.t@gmail.com',
        plan: 'Premium' as const,
        joined: 'Apr 28, 2024',
        status: 'Active' as const,
        initials: 'AT',
        avatarBg: 'from-purple-500 to-indigo-700',
      },
    ],
    []
  );

  const showcaseMostWatched = useMemo(
    () => [
      {
        rank: 1,
        title: 'Dune: Part Two',
        meta: 'Sci-Fi • 2024',
        views: 3240,
        growth: '+12%',
        poster: featuredDuneBanner,
      },
      {
        rank: 2,
        title: 'Oppenheimer',
        meta: 'Drama • 2023',
        views: 2870,
        growth: '+8%',
        poster: '/posters/hollywood-action.jpg',
      },
      {
        rank: 3,
        title: 'The Batman',
        meta: 'Action • 2022',
        views: 2310,
        growth: '+6%',
        poster: '/posters/nollywood.jpg',
      },
      {
        rank: 4,
        title: 'Spider-Man: Across the Spider-Verse',
        meta: 'Animation • 2023',
        views: 1980,
        growth: '+5%',
        poster: '/posters/bollywood.jpg',
      },
      {
        rank: 5,
        title: 'John Wick: Chapter 4',
        meta: 'Action • 2023',
        views: 1760,
        growth: '+4%',
        poster: '/posters/kenyan-movies.jpg',
      },
    ],
    []
  );

  const featuredSlides = useMemo(
    () => [
      {
        label: 'FEATURED CONTENT',
        title: 'DUNE: PART TWO',
        subtitle: 'Now trending across StreamWilly • 2h 46m • Sci-Fi / Adventure',
        image: featuredDuneBanner,
      },
      {
        label: 'FEATURED CONTENT',
        title: 'OPPENHEIMER',
        subtitle: 'Now trending across StreamWilly • 3h 00m • Drama / History',
        image: '/posters/hollywood-action.jpg',
      },
      {
        label: 'FEATURED CONTENT',
        title: 'THE BATMAN',
        subtitle: 'Now trending across StreamWilly • 2h 56m • Action / Crime',
        image: '/posters/nollywood.jpg',
      },
      {
        label: 'FEATURED CONTENT',
        title: 'ACROSS THE SPIDER-VERSE',
        subtitle: 'Now trending across StreamWilly • 2h 20m • Animation / Sci-Fi',
        image: '/posters/bollywood.jpg',
      },
      {
        label: 'FEATURED CONTENT',
        title: 'JOHN WICK: CHAPTER 4',
        subtitle: 'Now trending across StreamWilly • 2h 49m • Action / Thriller',
        image: '/posters/kenyan-movies.jpg',
      },
    ],
    []
  );

  const searchResults = useMemo(() => {
    const q = headerSearch.trim().toLowerCase();
    if (!q) return [];
    const matchedMovies = movies
      .filter((m) => `${m.title} ${m.category} ${m.year}`.toLowerCase().includes(q))
      .slice(0, 4)
      .map((m) => ({
        id: m.id,
        title: m.title,
        sub: `${m.category} • ${m.year}`,
        tab: 'movies' as AdminTab,
      }));
    const matchedGuests = showcaseGuests
      .filter((g) => `${g.name} ${g.email}`.toLowerCase().includes(q))
      .slice(0, 3)
      .map((g) => ({
        id: g.id,
        title: g.name,
        sub: `${g.email} • ${g.plan}`,
        tab: 'live' as AdminTab,
      }));
    return [...matchedMovies, ...matchedGuests];
  }, [headerSearch, movies, showcaseGuests]);

  const handleExportDashboardReport = () => {
    const rows = [
      ['Metric', 'Value'],
      ['Total Users', '1240'],
      ['Total Views', '15800'],
      ['Total Movies', String(movies.length > 31 ? movies.length : 30)],
      ['Live Visitors', '42'],
      ...topGenresData.map((g) => [`Category: ${g.genre}`, String(g.views)]),
      ...showcaseMostWatched.map((m) => [`Top #${m.rank}: ${m.title}`, String(m.views)]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `streamwilly-admin-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    flashSuccess('Exported StreamWilly Admin Report CSV.');
  };

  const totalAlertsCount = openInboxCount + newReportsCount + unreadMessagesCount;
  const activeFeatured = featuredSlides[featuredSlideIdx] || featuredSlides[0];

  const sidebarItems: Array<{
    id: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    targetTab: AdminTab;
    activeWhen: AdminTab[];
    badge?: number;
  }> = [
    {
      id: 'dashboard',
      label: 'Dashboard',
      icon: LayoutDashboard,
      targetTab: 'dashboard',
      activeWhen: ['dashboard'],
    },
    {
      id: 'content',
      label: 'Content',
      icon: Layers,
      targetTab: 'content',
      activeWhen: ['content', 'hero', 'trailers'],
    },
    {
      id: 'movies',
      label: 'Movies',
      icon: Film,
      targetTab: 'movies',
      activeWhen: ['movies'],
    },
    {
      id: 'series',
      label: 'TV Shows',
      icon: Tv,
      targetTab: 'series',
      activeWhen: ['series'],
    },
    {
      id: 'users',
      label: 'Users',
      icon: Users,
      targetTab: 'live',
      activeWhen: ['live'],
    },
    {
      id: 'analytics',
      label: 'Analytics',
      icon: BarChart3,
      targetTab: 'analytics',
      activeWhen: ['analytics'],
    },
    {
      id: 'comments',
      label: 'Comments',
      icon: MessageSquare,
      targetTab: 'requests',
      activeWhen: ['requests', 'reports'],
      badge: openInboxCount + newReportsCount,
    },
    {
      id: 'subscriptions',
      label: 'Subscriptions',
      icon: Crown,
      targetTab: 'ads',
      activeWhen: ['ads'],
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: Settings,
      targetTab: 'vault',
      activeWhen: ['vault'],
    },
    {
      id: 'support',
      label: 'Help & Support',
      icon: HelpCircle,
      targetTab: 'messages',
      activeWhen: ['messages'],
      badge: unreadMessagesCount,
    },
  ];

  const selectSidebarTab = (tab: AdminTab) => {
    setActiveTab(tab);
    setSidebarOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs lg:hidden"
        />
      )}

      {/* LEFT SIDEBAR (Dark, Fixed on Desktop, Drawer on Mobile) */}
      <aside
        aria-label="Admin sidebar navigation"
        className={`fixed inset-y-0 left-0 z-50 w-[236px] bg-[#0D0D0F] border-r border-[#222222] flex flex-col justify-between transition-transform duration-200 lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          {/* Logo Top */}
          <div className="h-16 px-4 border-b border-[#222222] flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={onExitAdmin}
              title="Back to StreamWilly Site"
              className="flex items-center gap-2.5 text-left group"
            >
              <span className="w-8 h-8 rounded-lg bg-[#E50914] text-white flex items-center justify-center shadow-[0_4px_14px_rgba(229,9,20,0.45)] shrink-0">
                <Play className="w-4 h-4 fill-current ml-0.5" />
              </span>
              <div className="leading-tight">
                <div className="font-display text-lg font-extrabold tracking-tight text-white">
                  Stream<span className="text-[#E50914]">Willy</span>
                </div>
                <div className="text-[10px] font-bold tracking-[0.22em] text-[#888888] uppercase">
                  ADMIN
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close sidebar"
              className="lg:hidden p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Menu List */}
          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const isActive = item.activeWhen.includes(activeTab);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectSidebarTab(item.targetTab)}
                  data-testid={`admin-tab-${item.targetTab === 'live' ? 'live' : item.id}`}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-[10px] text-[13px] font-medium transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-[#E50914]/25 to-[#E50914]/10 text-white border border-[#E50914]/35 shadow-[0_4px_14px_rgba(229,9,20,0.16)]'
                      : 'text-[#888888] hover:text-white hover:bg-white/[0.04] border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-[#E50914]' : 'text-[#888888]'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#E50914] text-white text-[10px] font-bold tabular-nums">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Go Premium Card + Admin Profile */}
        <div className="p-3 space-y-3 border-t border-[#222222] shrink-0">
          <div className="rounded-[12px] bg-[#141414] border border-[#222222] p-3.5 space-y-2.5">
            <div className="flex items-start gap-2.5">
              <span className="w-8 h-8 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
                <Crown className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white leading-tight">Go Premium</p>
                <p className="text-[11px] text-[#888888] leading-snug mt-0.5">
                  Unlock advanced analytics
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => selectSidebarTab('analytics')}
              className="w-full py-2 rounded-lg bg-[#E50914] hover:bg-[#c80812] text-white text-xs font-bold transition-colors"
            >
              Upgrade
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 px-1 py-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#E50914] to-[#78060c] border border-white/15 flex items-center justify-center text-xs font-extrabold text-white shrink-0">
                AD
              </span>
              <div className="min-w-0 leading-tight">
                <p className="text-xs font-bold text-white truncate">Admin</p>
                <p className="text-[10px] text-[#888888] truncate">
                  admin@streamwilly.com
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              title="Logout"
              aria-label="Logout"
              data-testid="admin-logout-btn"
              className="p-1.5 rounded-lg text-[#888888] hover:text-white hover:bg-white/10 transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* MAIN CONTENT SHELL */}
      <div className="flex-1 min-w-0 lg:pl-[236px] flex flex-col min-h-screen">
        {/* TOP BAR */}
        <header className="sticky top-0 z-30 h-16 bg-[#0A0A0A]/95 backdrop-blur-md border-b border-[#222222] px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen((p) => !p)}
              aria-label="Toggle navigation menu"
              className="p-2 rounded-lg bg-[#141414] border border-[#222222] text-neutral-300 hover:text-white transition-colors shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={headerSearch}
                onChange={(e) => setHeaderSearch(e.target.value)}
                placeholder="Search movies, users, content..."
                className="w-full h-9 pl-9 pr-14 rounded-lg bg-[#141414] border border-[#222222] focus:border-[#E50914] focus:outline-none text-xs sm:text-sm text-white placeholder:text-[#888888]"
              />
              <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-[#1E1E22] border border-[#2E2E34] text-[10px] font-semibold text-[#888888] absolute right-2 top-1/2 -translate-y-1/2">
                ⌘ K
              </span>

              {searchResults.length > 0 && (
                <div className="absolute left-0 right-0 top-11 rounded-[12px] bg-[#141414] border border-[#222222] shadow-2xl p-1.5 z-50 space-y-1">
                  {searchResults.map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(res.tab);
                        setHeaderSearch('');
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-white/5 flex items-center justify-between gap-2"
                    >
                      <span className="text-xs font-semibold text-white truncate">
                        {res.title}
                      </span>
                      <span className="text-[11px] text-[#888888] shrink-0">
                        {res.sub}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('reports')}
              aria-label="Notifications"
              className="relative w-9 h-9 rounded-lg bg-[#141414] hover:bg-[#1C1C1F] border border-[#222222] flex items-center justify-center text-neutral-300 hover:text-white transition-colors"
            >
              <Bell className="w-4 h-4" />
              {totalAlertsCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#E50914]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('movies')}
              className="h-9 px-3 sm:px-3.5 rounded-lg bg-[#E50914]/15 hover:bg-[#E50914] border border-[#E50914]/50 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Add Content</span>
            </button>

            <span className="hidden sm:block h-5 w-px bg-[#222222]" aria-hidden="true" />

            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((p) => !p)}
                className="flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-lg hover:bg-[#141414] transition-colors"
              >
                <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#E50914] to-[#78060c] border border-white/15 flex items-center justify-center text-[11px] font-extrabold text-white shrink-0">
                  AD
                </span>
                <div className="hidden md:block text-left leading-tight">
                  <p className="text-[10px] text-[#888888]">Welcome back</p>
                  <p className="text-xs font-bold text-white">Admin</p>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-[#888888] hidden md:block" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 top-11 w-48 rounded-[12px] bg-[#141414] border border-[#222222] shadow-2xl p-1.5 z-50 space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      onExitAdmin();
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium text-neutral-200 hover:bg-white/5 flex items-center gap-2"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back to StreamWilly</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      setActiveTab('vault');
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs font-medium text-neutral-200 hover:bg-white/5 flex items-center gap-2"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-[#E50914]" />
                    <span>Vault &amp; Settings</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      onLogout();
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs font-semibold text-red-400 hover:bg-red-500/10 flex items-center gap-2"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Logout</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* MAIN BODY */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5">
          {statusMessage && (
            <div
              role="status"
              data-testid="admin-status-banner"
              className="rounded-[12px] bg-emerald-500/15 border border-emerald-500/30 px-4 py-3 text-sm font-medium text-emerald-300"
            >
              {statusMessage}
            </div>
          )}
          {errorMessage &&
            !(
              activeTab === 'movies' &&
              errorMessage === TMDB_MISSING_KEY_MESSAGE &&
              !resolveTmdbKeyWithSource(vaultDraft.tmdbApiKey).key &&
              !tmdbConfigured
            ) && (
            <div
              role="alert"
              data-testid="admin-error-banner"
              className="rounded-[12px] bg-red-500/15 border border-red-500/30 px-4 py-3 text-sm font-medium text-red-300"
            >
              {errorMessage}
            </div>
          )}

          {/* Quick Section Navigation Strip on non-Dashboard Views so ALL preserved features are 1-click reachable */}
          {activeTab !== 'dashboard' && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              {(
                [
                  { id: 'content', label: 'Content Hub' },
                  { id: 'hero', label: 'Hero Banner' },
                  { id: 'movies', label: 'Movies' },
                  { id: 'series', label: 'Series' },
                  { id: 'trailers', label: 'Trailers' },
                  { id: 'live', label: 'Live Visitors' },
                  { id: 'analytics', label: 'Live Analytics' },
                  { id: 'requests', label: `Requests (${openInboxCount})` },
                  { id: 'reports', label: `Reports (${newReportsCount})` },
                  { id: 'messages', label: `Messages (${unreadMessagesCount})` },
                  { id: 'ads', label: 'Ads' },
                  { id: 'vault', label: 'Vault' },
                ] as const
              ).map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setActiveTab(sub.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap border transition-colors ${
                    activeTab === sub.id
                      ? 'bg-[#E50914] border-[#E50914] text-white'
                      : 'bg-[#141414] border-[#222222] text-[#888888] hover:text-white'
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>
          )}

          {/* ================================================================ */}
          {/* TAB 1: DASHBOARD HOME (EXACT REFERENCE LAYOUT)                   */}
          {/* ================================================================ */}
          {activeTab === 'dashboard' && (
            <div className="space-y-5">
              {/* Greeting Row */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="font-display text-2xl sm:text-[26px] font-bold text-white tracking-tight">
                    Welcome back, Admin
                  </h1>
                  <p className="text-xs sm:text-sm text-[#888888] mt-0.5">
                    Here&apos;s what&apos;s happening on StreamWilly today.
                  </p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <div className="relative">
                    <Calendar className="w-3.5 h-3.5 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <select
                      aria-label="Date range"
                      value={dashboardRange}
                      onChange={(e) =>
                        setDashboardRange(e.target.value as '7d' | '30d' | 'all')
                      }
                      className="h-9 pl-8 pr-7 rounded-lg bg-[#141414] border border-[#222222] text-xs font-medium text-neutral-200 focus:border-[#E50914] focus:outline-none appearance-none cursor-pointer"
                    >
                      <option value="7d">Last 7 Days</option>
                      <option value="30d">Last 30 Days</option>
                      <option value="all">All Time</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-[#888888] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>

                  <button
                    type="button"
                    onClick={handleExportDashboardReport}
                    className="h-9 px-3.5 rounded-lg bg-[#141414] hover:bg-[#1E1E22] border border-[#222222] text-xs font-semibold text-white inline-flex items-center gap-2 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Report</span>
                  </button>
                </div>
              </div>

              {/* TOP 4 STAT CARDS */}
              <section
                data-testid="admin-top-analytics"
                className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
              >
                {/* 1. Total Users */}
                <div
                  data-testid="analytics-total-users-card"
                  className="rounded-[12px] bg-[#141414] border border-[#222222] shadow-[0_8px_24px_rgba(0,0,0,0.4)] p-4 flex items-center gap-3.5"
                >
                  <span className="w-12 h-12 rounded-[10px] bg-[#E50914]/15 border border-[#E50914]/30 flex items-center justify-center text-[#E50914] shrink-0">
                    <Users className="w-5 h-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#888888]">
                        Total Users
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('live')}
                        aria-label="Total Users options"
                        className="text-[#888888] hover:text-white"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="font-display text-2xl sm:text-[26px] font-bold text-white tabular-nums leading-tight mt-0.5">
                      1,240
                    </p>
                    <p className="text-[11px] font-medium text-emerald-400 mt-1">
                      ↑ +12.5% <span className="text-[#888888]">vs last week</span>
                    </p>
                  </div>
                </div>

                {/* 2. Total Views */}
                <div
                  data-testid="analytics-total-views-card"
                  className="rounded-[12px] bg-[#141414] border border-[#222222] shadow-[0_8px_24px_rgba(0,0,0,0.4)] p-4 flex items-center gap-3.5"
                >
                  <span className="w-12 h-12 rounded-[10px] bg-[#E50914]/15 border border-[#E50914]/30 flex items-center justify-center text-[#E50914] shrink-0">
                    <Play className="w-5 h-5 fill-current" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#888888]">
                        Total Views
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('analytics')}
                        aria-label="Total Views options"
                        className="text-[#888888] hover:text-white"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="font-display text-2xl sm:text-[26px] font-bold text-white tabular-nums leading-tight mt-0.5">
                      15,800
                    </p>
                    <p className="text-[11px] font-medium text-emerald-400 mt-1">
                      ↑ +24.8% <span className="text-[#888888]">vs last week</span>
                    </p>
                  </div>
                </div>

                {/* 3. Total Movies */}
                <div
                  data-testid="analytics-total-movies-card"
                  className="rounded-[12px] bg-[#141414] border border-[#222222] shadow-[0_8px_24px_rgba(0,0,0,0.4)] p-4 flex items-center gap-3.5"
                >
                  <span className="w-12 h-12 rounded-[10px] bg-[#E50914]/15 border border-[#E50914]/30 flex items-center justify-center text-[#E50914] shrink-0">
                    <Film className="w-5 h-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-[#888888]">
                        Total Movies
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveTab('movies')}
                        aria-label="Total Movies options"
                        className="text-[#888888] hover:text-white"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="font-display text-2xl sm:text-[26px] font-bold text-white tabular-nums leading-tight mt-0.5">
                      {movies.length > 31 ? movies.length : 30}
                    </p>
                    <p className="text-[11px] font-medium text-emerald-400 mt-1">
                      +3 <span className="text-[#888888]">new this week</span>{' '}
                      <span className="ml-1.5">↑ +10.0%</span>
                    </p>
                  </div>
                </div>

                {/* 4. Live Visitors */}
                <button
                  type="button"
                  onClick={() => setActiveTab('live')}
                  data-testid="analytics-live-visitors-card"
                  className="rounded-[12px] bg-[#141414] hover:bg-[#19191C] border border-[#222222] shadow-[0_8px_24px_rgba(0,0,0,0.4)] p-4 flex items-center gap-3.5 text-left transition-colors"
                >
                  <span className="w-12 h-12 rounded-[10px] bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                    <Radio className="w-5 h-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#888888]">
                        <span>Live Visitors</span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400">
                          <span className="relative flex h-1.5 w-1.5">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500" />
                          </span>
                          LIVE
                        </span>
                      </span>
                      <MoreHorizontal className="w-4 h-4 text-[#888888]" />
                    </div>
                    <p className="font-display text-2xl sm:text-[26px] font-bold text-white tabular-nums leading-tight mt-0.5">
                      42
                    </p>
                    <div className="flex items-center gap-2 mt-1">
                      <svg
                        viewBox="0 0 60 16"
                        className="w-14 h-3.5 shrink-0"
                        aria-hidden="true"
                      >
                        <path
                          d="M1 12 L9 12 L14 6 L21 13 L29 4 L37 11 L45 7 L58 9"
                          fill="none"
                          stroke="#22c55e"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      <span className="text-[11px] font-medium text-emerald-400 truncate">
                        +8 <span className="text-[#888888]">right now</span>
                      </span>
                    </div>
                  </div>
                </button>
              </section>

              {/* MIDDLE SECTION - 2 COLUMNS */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* LEFT BIG: FEATURED CONTENT CARD */}
                <section className="lg:col-span-8 relative rounded-[12px] overflow-hidden border border-[#222222] bg-[#141414] min-h-[245px] flex items-end p-6 shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
                  <img
                    src={activeFeatured.image}
                    alt={activeFeatured.title}
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-r from-[#0A0505]/95 via-[#180707]/65 to-transparent"
                  />

                  <div className="relative z-10 w-full flex flex-col justify-between gap-4">
                    <div className="space-y-2 max-w-xl">
                      <span className="inline-flex px-2.5 py-1 rounded-md bg-[#E50914]/25 border border-[#E50914]/50 text-[#ff8d93] text-[10px] font-extrabold uppercase tracking-wider">
                        {activeFeatured.label}
                      </span>
                      <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight uppercase">
                        {activeFeatured.title}
                      </h2>
                      <p className="text-xs sm:text-sm text-neutral-300">
                        {activeFeatured.subtitle}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => setActiveTab('movies')}
                          className="h-9 px-4 rounded-lg bg-[#E50914] hover:bg-[#c80812] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-[0_4px_14px_rgba(229,9,20,0.45)] transition-colors"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>View Details</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('content')}
                          data-testid="admin-goto-hero-btn"
                          className="h-9 px-4 rounded-lg bg-[#1A1A1D]/90 hover:bg-[#25252A] border border-white/15 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Manage Content</span>
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {featuredSlides.map((slide, idx) => (
                          <button
                            key={slide.title}
                            type="button"
                            aria-label={`Show slide ${idx + 1}`}
                            onClick={() => setFeaturedSlideIdx(idx)}
                            className={`h-1.5 rounded-full transition-all ${
                              idx === featuredSlideIdx
                                ? 'w-6 bg-[#E50914]'
                                : 'w-2 bg-white/30 hover:bg-white/60'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </section>

                {/* RIGHT SMALL: TOP CATEGORIES CARD */}
                <section
                  data-testid="analytics-top-categories-chart"
                  className="lg:col-span-4 rounded-[12px] bg-[#141414] border border-[#222222] shadow-[0_8px_24px_rgba(0,0,0,0.4)] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display text-base font-bold text-white">
                        Top Categories
                      </h2>
                      <p className="text-xs text-[#888888]">Views by genre</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('movies')}
                      aria-label="Top categories options"
                      className="text-[#888888] hover:text-white"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-3">
                    {topGenresData.map((row) => (
                      <div key={row.genre} className="flex items-center gap-3">
                        <span className="w-16 text-xs font-medium text-neutral-300 shrink-0">
                          {row.genre}
                        </span>
                        <div className="flex-1 h-2.5 rounded-full bg-[#1F1F23] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#E50914] to-[#ff4d56]"
                            style={{ width: `${row.pct}%` }}
                          />
                        </div>
                        <span className="w-11 text-right text-xs font-semibold text-neutral-300 tabular-nums shrink-0">
                          {row.views.toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* BOTTOM SECTION - 2 COLUMNS */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* LEFT BIG BOTTOM: Chart + New Guests Table */}
                <div className="lg:col-span-8 space-y-4">
                  {/* 1. Views Last 7 Days Chart Card */}
                  <section
                    data-testid="analytics-views-7days-chart"
                    className="rounded-[12px] bg-[#141414] border border-[#222222] shadow-[0_8px_24px_rgba(0,0,0,0.4)] p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="font-display text-base font-bold text-white">
                          Views Last 7 Days
                        </h2>
                        <p className="text-xs text-[#888888]">
                          Total views across all content
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1A1A1D] border border-[#2A2A2F] text-xs font-medium text-white">
                          <span className="w-2 h-2 rounded-full bg-[#E50914]" />
                          <span>Views</span>
                        </span>
                        <div className="relative">
                          <select
                            aria-label="Chart range"
                            value={dashboardRange}
                            onChange={(e) =>
                              setDashboardRange(e.target.value as '7d' | '30d' | 'all')
                            }
                            className="h-7 pl-2.5 pr-6 rounded-lg bg-[#1A1A1D] border border-[#2A2A2F] text-xs font-medium text-neutral-300 focus:outline-none appearance-none cursor-pointer"
                          >
                            <option value="7d">Last 7 Days</option>
                            <option value="30d">Last 30 Days</option>
                            <option value="all">All Time</option>
                          </select>
                          <ChevronDown className="w-3 h-3 text-[#888888] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                      </div>
                    </div>

                    {(() => {
                      const W = 680;
                      const H = 190;
                      const padL = 36;
                      const padR = 20;
                      const padT = 16;
                      const padB = 28;
                      const plotW = W - padL - padR;
                      const plotH = H - padT - padB;
                      const maxY = dashboardRange === '7d' ? 6000 : Math.max(6000, ...dashboardChartData.map((d) => d.views));

                      const points = dashboardChartData.map((d, idx) => {
                        const x =
                          padL + (idx / (dashboardChartData.length - 1)) * plotW;
                        const y = padT + plotH - (d.views / maxY) * plotH;
                        return { ...d, x, y, idx };
                      });

                      const buildSmoothPath = (pts: typeof points) => {
                        let path = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
                        for (let i = 0; i < pts.length - 1; i++) {
                          const p0 = pts[i];
                          const p1 = pts[i + 1];
                          const cx = ((p0.x + p1.x) / 2).toFixed(1);
                          path += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
                        }
                        return path;
                      };

                      const linePath = buildSmoothPath(points);
                      const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;
                      const activeIdx =
                        hoveredChartIdx !== null && points[hoveredChartIdx]
                          ? hoveredChartIdx
                          : 5;
                      const activePt = points[activeIdx];
                      const yTicks = [0, 2000, 4000, 6000];

                      return (
                        <div className="relative w-full">
                          <svg
                            viewBox={`0 0 ${W} ${H}`}
                            className="w-full h-44 sm:h-48 overflow-visible select-none"
                            role="img"
                            aria-label="Views Last 7 Days chart"
                          >
                            <defs>
                              <linearGradient
                                id="adminViewsGrad"
                                x1="0"
                                y1="0"
                                x2="0"
                                y2="1"
                              >
                                <stop offset="0%" stopColor="#E50914" stopOpacity="0.34" />
                                <stop offset="100%" stopColor="#E50914" stopOpacity="0" />
                              </linearGradient>
                            </defs>

                            {yTicks.map((val) => {
                              const yPos = padT + plotH - (val / maxY) * plotH;
                              return (
                                <g key={val}>
                                  <line
                                    x1={padL}
                                    y1={yPos}
                                    x2={W - padR}
                                    y2={yPos}
                                    stroke="rgba(255,255,255,0.06)"
                                    strokeDasharray="4 4"
                                  />
                                  <text
                                    x={padL - 8}
                                    y={yPos + 4}
                                    textAnchor="end"
                                    className="fill-[#888888] text-[10px] font-medium tabular-nums"
                                  >
                                    {val === 0 ? '0k' : `${val / 1000}k`}
                                  </text>
                                </g>
                              );
                            })}

                            <path d={areaPath} fill="url(#adminViewsGrad)" />
                            <path
                              d={linePath}
                              fill="none"
                              stroke="#E50914"
                              strokeWidth="2.6"
                              strokeLinecap="round"
                            />

                            <line
                              x1={activePt.x}
                              y1={padT}
                              x2={activePt.x}
                              y2={padT + plotH}
                              stroke="rgba(255,255,255,0.22)"
                              strokeDasharray="3 3"
                            />

                            {points.map((pt) => {
                              const isActive = pt.idx === activeIdx;
                              return (
                                <g
                                  key={pt.label}
                                  onMouseEnter={() => setHoveredChartIdx(pt.idx)}
                                  onClick={() => setHoveredChartIdx(pt.idx)}
                                  className="cursor-pointer"
                                >
                                  <rect
                                    x={pt.x - 28}
                                    y={padT}
                                    width={56}
                                    height={plotH + padB}
                                    fill="transparent"
                                  />
                                  <circle
                                    cx={pt.x}
                                    cy={pt.y}
                                    r={isActive ? 5.5 : 3.2}
                                    fill={isActive ? '#ffffff' : '#E50914'}
                                    stroke="#E50914"
                                    strokeWidth={isActive ? 2.5 : 1.5}
                                  />
                                  <text
                                    x={pt.x}
                                    y={H - 6}
                                    textAnchor="middle"
                                    className={`text-[11px] font-medium ${
                                      isActive ? 'fill-white' : 'fill-[#888888]'
                                    }`}
                                  >
                                    {pt.label}
                                  </text>
                                </g>
                              );
                            })}
                          </svg>

                          {/* Floating Tooltip Card matching Sat 3,420 views */}
                          <div
                            className="pointer-events-none hidden sm:flex flex-col gap-0.5 px-3 py-2 rounded-lg bg-[#1A1A1E] border border-[#2C2C32] shadow-xl absolute top-6"
                            style={{
                              left: `${Math.min(76, Math.max(12, Math.round((activePt.x / W) * 100) - 10))}%`,
                            }}
                          >
                            <div className="flex items-center gap-1.5 text-[11px] text-[#888888] font-medium">
                              <span className="w-2 h-2 rounded-full bg-[#E50914]" />
                              <span>{activePt.label}</span>
                            </div>
                            <p className="text-xs font-bold text-white tabular-nums">
                              {activePt.views.toLocaleString()} views
                            </p>
                          </div>
                        </div>
                      );
                    })()}
                  </section>

                  {/* 2. New Guests Card */}
                  <section
                    data-testid="analytics-new-guests-card"
                    className="rounded-[12px] bg-[#141414] border border-[#222222] shadow-[0_8px_24px_rgba(0,0,0,0.4)] p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h2 className="font-display text-base font-bold text-white">
                          New Guests
                        </h2>
                        <p className="text-xs text-[#888888]">
                          Latest user registrations
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('live')}
                        className="text-xs font-semibold text-[#ff6b72] hover:underline inline-flex items-center gap-1"
                      >
                        <span>View All Users</span>
                        <span>›</span>
                      </button>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse min-w-[600px]">
                        <thead>
                          <tr className="border-b border-[#222222] text-[11px] font-medium text-[#888888]">
                            <th className="py-2.5 pr-3">User</th>
                            <th className="py-2.5 px-3">Email</th>
                            <th className="py-2.5 px-3">Plan</th>
                            <th className="py-2.5 px-3">Joined</th>
                            <th className="py-2.5 px-3">Status</th>
                            <th className="py-2.5 pl-3 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#1E1E22] text-xs">
                          {showcaseGuests.map((guest) => (
                            <tr
                              key={guest.id}
                              className="hover:bg-white/[0.02] transition-colors"
                            >
                              <td className="py-2.5 pr-3">
                                <div className="flex items-center gap-2.5">
                                  <span
                                    className={`w-7 h-7 rounded-full bg-gradient-to-br ${guest.avatarBg} text-white text-[10px] font-bold flex items-center justify-center shrink-0`}
                                  >
                                    {guest.initials}
                                  </span>
                                  <span className="font-semibold text-white whitespace-nowrap">
                                    {guest.name}
                                  </span>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-[#888888] whitespace-nowrap">
                                {guest.email}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                    guest.plan === 'Premium'
                                      ? 'bg-[#E50914]/20 border border-[#E50914]/35 text-[#ff858c]'
                                      : 'bg-[#222226] border border-[#303036] text-neutral-300'
                                  }`}
                                >
                                  {guest.plan}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-neutral-300 whitespace-nowrap tabular-nums">
                                {guest.joined}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-semibold ${
                                    guest.status === 'Active'
                                      ? 'bg-emerald-500/15 text-emerald-400'
                                      : 'bg-amber-500/15 text-amber-400'
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      guest.status === 'Active'
                                        ? 'bg-emerald-400'
                                        : 'bg-amber-400'
                                    }`}
                                  />
                                  <span>{guest.status}</span>
                                </span>
                              </td>
                              <td className="py-2.5 pl-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => setActiveTab('live')}
                                  aria-label={`Manage ${guest.name}`}
                                  className="text-[#888888] hover:text-white p-1"
                                >
                                  <MoreHorizontal className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </div>

                {/* RIGHT SMALL BOTTOM: Most Watched Card */}
                <section
                  data-testid="analytics-most-watched-card"
                  className="lg:col-span-4 rounded-[12px] bg-[#141414] border border-[#222222] shadow-[0_8px_24px_rgba(0,0,0,0.4)] p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display text-base font-bold text-white">
                        Most Watched
                      </h2>
                      <p className="text-xs text-[#888888]">Top movies this week</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('movies')}
                      className="text-xs font-semibold text-[#ff6b72] hover:underline inline-flex items-center gap-1"
                    >
                      <span>View All</span>
                      <span>›</span>
                    </button>
                  </div>

                  <div className="space-y-3">
                    {showcaseMostWatched.map((item) => (
                      <div
                        key={item.rank}
                        className="flex items-center gap-3 p-2 rounded-[10px] hover:bg-white/[0.03] transition-colors"
                      >
                        <img
                          src={item.poster}
                          alt={item.title}
                          className="w-11 h-14 rounded-lg object-cover shrink-0 bg-neutral-900 border border-[#222222]"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs sm:text-sm font-bold text-white truncate">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-[#888888] truncate mt-0.5">
                            {item.meta}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-xs sm:text-sm font-bold text-white tabular-nums">
                            {item.views.toLocaleString()}
                          </p>
                          <p className="text-[10px] font-semibold text-emerald-400 tabular-nums">
                            ↑ {item.growth}
                          </p>
                        </div>
                        <span className="w-5 text-center font-display text-sm font-extrabold text-[#E50914] tabular-nums shrink-0">
                          {item.rank}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* ================================================================ */}
          {/* CONTENT HUB (Preserved Hero Launcher, YouTube Channel ID, Manage Movies) */}
          {/* ================================================================ */}
          {activeTab === 'content' && (
            <div className="space-y-5">
              {/* HERO BANNER SECTION */}
              <section className="rounded-[12px] bg-[#141414] border border-[#222222] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="font-display text-lg font-bold text-white">
                    HERO BANNER - FRONT PAGE TOP
                  </h2>
                  <p className="text-xs text-[#888888]">
                    Control exact slides, Slide 1 pin priority, badges, and partner ads featured at the top of StreamWilly.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab('live')}
                    data-testid="admin-goto-live-btn"
                    className="h-10 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Activity className="w-4 h-4" />
                    <span>Live Visitors</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('hero')}
                    className="h-10 px-4 rounded-lg bg-[#E50914] hover:bg-[#c80812] text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                    <span>Manage Hero Slides</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('vault')}
                    data-testid="admin-goto-vault-btn"
                    className="h-10 px-4 rounded-lg bg-[#1E1E22] hover:bg-[#27272C] border border-[#2E2E35] text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <KeyRound className="w-4 h-4 text-[#E50914]" />
                    <span>Vault</span>
                  </button>
                </div>
              </section>

              {/* Add YouTube Channel ID Card */}
              <section className="rounded-[12px] bg-[#141414] border border-[#222222] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Youtube className="w-5 h-5 text-[#E50914]" />
                    <h2 className="font-display text-base font-bold text-white">
                      Add YouTube Channel ID
                    </h2>
                  </div>
                  <span className="text-xs text-[#888888]">
                    {ytConfigured ? 'YouTube API Active' : 'Configure key in Vault'}
                  </span>
                </div>

                <form onSubmit={handleImportChannel} className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    value={channelInput}
                    onChange={(e) => setChannelInput(e.target.value)}
                    placeholder="Paste YouTube channel ID or URL... e.g. UCk...8xyz"
                    className="flex-1 min-h-[44px] px-3.5 rounded-lg bg-[#0A0A0A] border border-[#222222] focus:border-[#E50914] focus:outline-none text-sm text-white"
                  />
                  <select
                    value={channelCategory}
                    onChange={(e) =>
                      setChannelCategory(e.target.value as Exclude<CategoryKey, 'All'>)
                    }
                    className="min-h-[44px] px-3 rounded-lg bg-[#0A0A0A] border border-[#222222] text-xs text-white"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={importingChannel || !channelInput.trim()}
                    className="min-h-[44px] px-4 rounded-lg bg-[#E50914] hover:bg-[#c80812] disabled:opacity-50 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 shrink-0"
                  >
                    <span>{importingChannel ? 'Importing...' : 'Add Channel'}</span>
                    <Plus className="w-4 h-4" />
                  </button>
                </form>

                {channels.length > 0 && (
                  <div className="pt-1 flex flex-wrap gap-2">
                    {channels.map((ch) => (
                      <span
                        key={ch.id}
                        className="text-[11px] text-neutral-300 bg-[#0A0A0A] border border-[#222222] rounded-lg px-2.5 py-1"
                      >
                        {ch.title} ({ch.importedCount} imported)
                      </span>
                    ))}
                  </div>
                )}
              </section>

              {/* Quick Manage Movies */}
              <section className="rounded-[12px] bg-[#141414] border border-[#222222] p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-base font-bold text-white">
                    Manage Movies ({totalMoviesCount})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('movies')}
                    className="px-3 py-1.5 rounded-lg bg-[#0A0A0A] border border-[#222222] text-xs font-bold text-[#ff6b72]"
                  >
                    Add / View all →
                  </button>
                </div>

                <div className="space-y-2.5">
                  {movies.slice(0, 8).map((movie) => (
                    <div
                      key={movie.id}
                      className="rounded-lg bg-[#0A0A0A] border border-[#222222] p-3 flex flex-col sm:flex-row sm:items-center gap-3"
                    >
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <img
                          src={resolvePosterUrl(movie.posterUrl, movie.category)}
                          alt={movie.title}
                          referrerPolicy="no-referrer"
                          className="w-20 h-14 rounded-lg object-cover shrink-0 bg-neutral-900"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-display text-sm font-bold text-white truncate">
                              {movie.title}
                            </h3>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                                movie.approved
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-amber-500/20 text-amber-300'
                              }`}
                            >
                              {movie.approved ? 'Approved' : 'Pending'}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#888888] mt-0.5 truncate tabular-nums">
                            {movie.category} · {movie.durationLabel} · {(movie.views || 0).toLocaleString()} views
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleMovieToggle(movie, { approved: !movie.approved })
                          }
                          className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                            movie.approved
                              ? 'bg-neutral-800 text-neutral-200'
                              : 'bg-emerald-600 text-white'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{movie.approved ? 'Approved' : 'Approve'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMovie(movie)}
                          className="min-h-[34px] px-2.5 rounded-lg border border-red-500/40 bg-red-500/10 text-red-400 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* ================================================================ */}
          {/* ANALYTICS TAB (Preserved Live Analytics, Downloads Chart, SQL)   */}
          {/* ================================================================ */}
          {activeTab === 'analytics' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-[12px] bg-[#141414] border border-[#222222] p-4 space-y-1">
                  <p className="text-xs text-[#888888]">Live Total Users</p>
                  <p className="font-display text-2xl font-bold text-white tabular-nums">
                    {analyticsLoading && !analytics ? '...' : totalUsersDisplay.toLocaleString()}
                  </p>
                  <p className="text-xs text-emerald-400 tabular-nums">
                    + {analytics?.newUsersToday ?? 0} New Users Today
                  </p>
                </div>
                <div className="rounded-[12px] bg-[#141414] border border-[#222222] p-4 space-y-1">
                  <p className="text-xs text-[#888888]">Live Tracked Views</p>
                  <p className="font-display text-2xl font-bold text-white tabular-nums">
                    {analyticsLoading && !analytics ? '...' : totalViewsDisplay.toLocaleString()}
                  </p>
                  <p className="text-xs text-[#888888]">
                    Live Visitors Online: {liveVisitorsCount}
                  </p>
                </div>
                <div className="rounded-[12px] bg-[#141414] border border-[#222222] p-4 space-y-1">
                  <p className="text-xs text-[#888888]">Catalog Breakdown</p>
                  <p className="font-display text-2xl font-bold text-white tabular-nums">
                    {totalMoviesCount + series.length}
                  </p>
                  <p className="text-xs text-emerald-400 tabular-nums">
                    {totalMoviesCount} Movies · {series.length} Series · {trailers.length} Trailers
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <section className="rounded-[12px] bg-[#141414] border border-[#222222] p-4 space-y-3">
                  <h2 className="font-display text-base font-bold text-white">
                    Live Registered Guests ({analytics?.newestGuests.length ?? 0})
                  </h2>
                  {!analytics || analytics.newestGuests.length === 0 ? (
                    <p className="text-xs text-[#888888]">No signed-up users yet.</p>
                  ) : (
                    <div className="space-y-2 max-h-72 overflow-y-auto">
                      {analytics.newestGuests.map((guest) => (
                        <div
                          key={`${guest.id}-${guest.email}`}
                          className="rounded-lg bg-[#0A0A0A] border border-[#222222] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-white truncate">{guest.name}</p>
                            <p className="text-[#888888] truncate">{guest.email}</p>
                          </div>
                          <span className="text-emerald-400 shrink-0">{guest.timeAgo}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="rounded-[12px] bg-[#141414] border border-[#222222] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold text-white">
                      Tracked Most Watched
                    </h2>
                    <div className="flex items-center gap-1 bg-[#0A0A0A] border border-[#222222] rounded-lg p-0.5">
                      {(['week', 'month', 'all'] as const).map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setMostWatchedPeriod(p)}
                          className={`px-2 py-1 rounded text-[11px] font-bold ${
                            mostWatchedPeriod === p
                              ? 'bg-[#E50914] text-white'
                              : 'text-[#888888]'
                          }`}
                        >
                          {p === 'week' ? 'Week' : p === 'month' ? 'Month' : 'All'}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2">
                    {(analytics?.mostWatched?.[mostWatchedPeriod] || []).length === 0 ? (
                      <p className="text-xs text-[#888888]">
                        No tracked views in this period yet.
                      </p>
                    ) : (
                      (analytics?.mostWatched?.[mostWatchedPeriod] || []).map((item, idx) => (
                        <div
                          key={item.movieId}
                          className="rounded-lg bg-[#0A0A0A] border border-[#222222] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="font-bold text-white truncate">
                            #{idx + 1} {item.title}
                          </span>
                          <span className="font-bold text-[#ff6b72] tabular-nums">
                            {item.viewsCount.toLocaleString()} views
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </div>

              {dashboardV2 && (
                <div data-testid="admin-v2-dashboard" className="space-y-4">
                  <div className="rounded-[12px] bg-[#141414] border border-[#222222] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-sm font-bold text-white">
                        Downloads Last 7 Days
                      </h3>
                      <span className="text-xs text-[#888888] tabular-nums">
                        {dashboardV2.totalDownloads} total downloads · {dashboardV2.totalEpisodes} episodes
                      </span>
                    </div>
                    {(() => {
                      const maxVal = Math.max(
                        1,
                        ...dashboardV2.downloadsLast7Days.map((d) => d.count)
                      );
                      return (
                        <div className="grid grid-cols-7 gap-2 items-end h-28 pt-2">
                          {dashboardV2.downloadsLast7Days.map((day) => {
                            const heightPct = Math.max(
                              8,
                              Math.round((day.count / maxVal) * 100)
                            );
                            return (
                              <div
                                key={day.date}
                                className="flex flex-col items-center justify-end gap-1.5 h-full"
                              >
                                <span className="text-[10px] font-bold text-neutral-300 tabular-nums">
                                  {day.count}
                                </span>
                                <div className="w-full max-w-[34px] flex-1 flex items-end">
                                  <div
                                    className="w-full rounded-t-md bg-[#E50914]"
                                    style={{ height: `${heightPct}%` }}
                                  />
                                </div>
                                <span className="text-[10px] text-[#888888]">
                                  {day.label}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}

              {(analytics?.supabaseTablesMissing?.profiles ||
                analytics?.supabaseTablesMissing?.views) && (
                <div className="rounded-[12px] bg-[#141414] border border-[#E50914]/35 p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-neutral-200 flex items-center gap-2">
                      <Database className="w-4 h-4 text-[#E50914]" />
                      Supabase SQL Setup (profiles &amp; views)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowSqlHelper((prev) => !prev)}
                        className="px-3 py-1 rounded-lg bg-white/10 text-xs font-semibold text-white"
                      >
                        {showSqlHelper ? 'Hide SQL' : 'View SQL'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(setupSql).catch(() => {});
                          setCopiedSql(true);
                          window.setTimeout(() => setCopiedSql(false), 2000);
                        }}
                        className="px-3 py-1 rounded-lg bg-[#E50914] text-xs font-bold text-white"
                      >
                        {copiedSql ? 'Copied' : 'Copy SQL'}
                      </button>
                    </div>
                  </div>
                  {showSqlHelper && (
                    <pre className="p-3 rounded-lg bg-[#0A0A0A] border border-[#222222] text-[11px] text-neutral-300 overflow-x-auto">
                      {setupSql}
                    </pre>
                  )}
                </div>
              )}
            </div>
          )}

        {/* ================================================================ */}
        {/* TAB 2: HERO BANNER - FRONT PAGE TOP                              */}
        {/* ================================================================ */}
        {activeTab === 'hero' && (
          <div className="space-y-5" data-testid="admin-hero-banner-tab">
            <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-extrabold text-white">
                    HERO BANNER - FRONT PAGE TOP
                  </h2>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    Controls ONLY the big top Hero Banner carousel on Home. Turning OFF hides from Hero Banner only — movies stay in Category &amp; Search.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={savingHeroBanner}
                    onClick={() => void handleSaveHeroBanner(true)}
                    className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-neutral-200"
                  >
                    Reset Default
                  </button>
                  <button
                    type="button"
                    disabled={savingHeroBanner}
                    onClick={() => void handleSaveHeroBanner(false)}
                    data-testid="hero-banner-save-btn"
                    className="min-h-[40px] px-4 rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-60 text-white text-xs sm:text-sm font-bold"
                  >
                    {savingHeroBanner ? 'Saving...' : 'Save Hero Banner'}
                  </button>
                </div>
              </div>

              {/* Global Hero Controls */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-[#0A0A0A] border border-white/10 p-3.5">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-neutral-300">
                    Maximum Slides Shown (1–5)
                  </label>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() =>
                          setHeroBanner((prev) => ({ ...prev, maxSlides: num }))
                        }
                        data-testid={`hero-max-slides-${num}`}
                        className={`flex-1 min-h-[40px] rounded-lg text-sm font-extrabold border ${
                          heroBanner.maxSlides === num
                            ? 'bg-[#E50914] border-[#E50914] text-white'
                            : 'bg-[#141414] border-white/15 text-neutral-300'
                        }`}
                      >
                        {num}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-neutral-300">
                    Auto-Slide Interval
                  </label>
                  <div className="flex items-center gap-1.5">
                    {([5, 7, 10] as const).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() =>
                          setHeroBanner((prev) => ({
                            ...prev,
                            intervalSeconds: sec,
                          }))
                        }
                        data-testid={`hero-interval-${sec}`}
                        className={`flex-1 min-h-[40px] rounded-lg text-xs sm:text-sm font-extrabold border ${
                          heroBanner.intervalSeconds === sec
                            ? 'bg-[#E50914] border-[#E50914] text-white'
                            : 'bg-[#141414] border-white/15 text-neutral-300'
                        }`}
                      >
                        {sec} sec
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Ordered Hero Items List (All Movies + All Series + All Ads) */}
              <div className="space-y-2.5">
                {orderedHeroRows.map(({ config, meta }, idx) => {
                  const isPinned = heroBanner.pinnedId === meta.id && config.enabled;
                  return (
                    <div
                      key={meta.id}
                      data-testid={`hero-control-row-${meta.id}`}
                      className={`rounded-2xl border p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 transition-colors ${
                        config.enabled
                          ? 'bg-[#0A0A0A] border-[#E50914]/45'
                          : 'bg-[#101012] border-white/10 opacity-85'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span className="w-7 text-center font-display text-sm font-extrabold text-neutral-400 tabular-nums shrink-0">
                          #{idx + 1}
                        </span>
                        {meta.thumbUrl ? (
                          <img
                            src={meta.thumbUrl}
                            alt={meta.title}
                            referrerPolicy="no-referrer"
                            className="w-12 h-16 rounded-lg object-cover bg-neutral-900 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-16 rounded-lg bg-[#E50914]/20 border border-[#E50914]/40 flex items-center justify-center text-xs font-bold text-[#ff6b72] shrink-0">
                            AD
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-display text-sm sm:text-base font-bold text-white truncate">
                              {meta.title}
                            </p>
                            {isPinned && (
                              <span className="px-2 py-0.5 rounded bg-[#E50914] text-white text-[10px] font-extrabold uppercase">
                                PINNED SLIDE 1
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-neutral-400 truncate mt-0.5">
                            {meta.subtitle}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center flex-wrap gap-2">
                        {/* Toggle ON / OFF */}
                        <button
                          type="button"
                          onClick={() => handleToggleHeroItem(meta.id)}
                          data-testid={`hero-toggle-${meta.id}`}
                          className={`min-h-[38px] px-3 rounded-lg text-xs font-extrabold border transition-colors ${
                            config.enabled
                              ? 'bg-emerald-600 border-emerald-500 text-white'
                              : 'bg-neutral-800 border-white/15 text-neutral-300'
                          }`}
                        >
                          {config.enabled ? 'Hero ON' : 'Hero OFF'}
                        </button>

                        {/* Badge Selector */}
                        <select
                          aria-label={`Badge for ${meta.title}`}
                          value={config.badge || meta.defaultBadge}
                          onChange={(e) =>
                            handleHeroBadgeChange(
                              meta.id,
                              e.target.value as HeroSlideBadge
                            )
                          }
                          data-testid={`hero-badge-${meta.id}`}
                          className="min-h-[38px] px-2.5 rounded-lg bg-[#141414] border border-white/15 text-xs font-bold text-white"
                        >
                          {HERO_BADGES.map((b) => (
                            <option key={b} value={b}>
                              {b}
                            </option>
                          ))}
                        </select>

                        {/* Order Arrows */}
                        <button
                          type="button"
                          onClick={() => handleMoveHeroItem(meta.id, -1)}
                          disabled={idx === 0}
                          aria-label={`Move ${meta.title} up`}
                          data-testid={`hero-up-${meta.id}`}
                          className="min-h-[38px] min-w-[38px] rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-white flex items-center justify-center"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveHeroItem(meta.id, 1)}
                          disabled={idx === orderedHeroRows.length - 1}
                          aria-label={`Move ${meta.title} down`}
                          data-testid={`hero-down-${meta.id}`}
                          className="min-h-[38px] min-w-[38px] rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-35 text-white flex items-center justify-center"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>

                        {/* Pin to Slide 1 */}
                        <button
                          type="button"
                          onClick={() => handlePinHeroItem(meta.id)}
                          data-testid={`hero-pin-${meta.id}`}
                          className={`min-h-[38px] px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1 border ${
                            isPinned
                              ? 'bg-[#E50914] border-[#E50914] text-white'
                              : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                          <span>Pin Slide 1</span>
                        </button>

                        {/* Remove from Hero */}
                        {config.enabled && (
                          <button
                            type="button"
                            onClick={() => handleRemoveFromHero(meta.id)}
                            data-testid={`hero-remove-${meta.id}`}
                            className="min-h-[38px] px-3 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-300 text-xs font-bold"
                          >
                            Remove from Hero
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 3: MOVIES                                                    */}
        {/* ================================================================ */}
        {activeTab === 'movies' && (
          <div className="space-y-5">
            {(() => {
              const keyInfo = resolveTmdbKeyWithSource(vaultDraft.tmdbApiKey);
              const hasActiveTmdbKey = Boolean(keyInfo.key || tmdbConfigured);
              if (hasActiveTmdbKey) return null;
              return (
                <div
                  data-testid="movies-tmdb-missing-banner"
                  className="rounded-xl bg-red-500/15 border border-red-500/40 px-4 py-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <span className="text-sm font-semibold text-red-200">
                    {TMDB_MISSING_KEY_MESSAGE}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('vault')}
                    className="text-xs font-bold text-white bg-[#E50914] hover:bg-[#c80812] px-3 py-1.5 rounded-lg"
                  >
                    Open Vault →
                  </button>
                </div>
              );
            })()}
            <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-white">
                  Add {movieContentType === 'series' ? 'Series' : 'Movie'} (Upload Video OR YouTube / TMDB)
                </h2>
                <div className="flex items-center gap-2 text-xs">
                  {(() => {
                    const keyInfo = resolveTmdbKeyWithSource(vaultDraft.tmdbApiKey);
                    const hasActiveTmdbKey = Boolean(keyInfo.key || tmdbConfigured);
                    return hasActiveTmdbKey ? (
                      <span className="text-emerald-400 font-semibold">
                        TMDB Ready ({keyInfo.key ? keyInfo.source : 'Server'})
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActiveTab('vault')}
                        className="text-[#ff6b72] font-semibold hover:underline"
                      >
                        Configure TMDB in Vault →
                      </button>
                    );
                  })()}
                </div>
              </div>

              {/* Type Selector Toggle: [ Movie | Series ] */}
              <div className="grid grid-cols-2 gap-2" data-testid="admin-content-type-toggle">
                <button
                  type="button"
                  onClick={() => setMovieContentType('movie')}
                  className={`min-h-[38px] rounded-xl text-xs font-extrabold uppercase tracking-wide border transition-colors ${
                    movieContentType === 'movie'
                      ? 'bg-[#E50914] border-[#E50914] text-white'
                      : 'bg-black/40 border-white/15 text-neutral-300 hover:bg-white/10'
                  }`}
                >
                  Movie
                </button>
                <button
                  type="button"
                  onClick={() => setMovieContentType('series')}
                  className={`min-h-[38px] rounded-xl text-xs font-extrabold uppercase tracking-wide border transition-colors ${
                    movieContentType === 'series'
                      ? 'bg-[#E50914] border-[#E50914] text-white'
                      : 'bg-black/40 border-white/15 text-neutral-300 hover:bg-white/10'
                  }`}
                >
                  Series / TV Show
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMovieSourceMode('upload')}
                  className={`min-h-[42px] px-3 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 transition-colors ${
                    movieSourceMode === 'upload'
                      ? 'bg-[#E50914] border-[#E50914] text-white'
                      : 'bg-[#0A0A0A] border-white/15 text-neutral-300'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Option 1: Upload Video File</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMovieSourceMode('youtube')}
                  className={`min-h-[42px] px-3 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 transition-colors ${
                    movieSourceMode === 'youtube'
                      ? 'bg-[#E50914] border-[#E50914] text-white'
                      : 'bg-[#0A0A0A] border-white/15 text-neutral-300'
                  }`}
                >
                  <Youtube className="w-3.5 h-3.5" />
                  <span>Option 2: YouTube / TMDB ID</span>
                </button>
              </div>

              <form onSubmit={handleCreateMovie} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={movieTitle}
                  onChange={(e) => setMovieTitle(e.target.value)}
                  placeholder="Movie Title (or leave blank if TMDB ID entered)"
                  aria-label="Movie Title"
                  className="min-h-[46px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                <select
                  value={movieCategory}
                  onChange={(e) =>
                    setMovieCategory(e.target.value as Exclude<CategoryKey, 'All'>)
                  }
                  aria-label="Movie Category"
                  data-testid="movie-category-select"
                  className="min-h-[46px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>

                {movieSourceMode === 'upload' ? (
                  <div className="sm:col-span-2 space-y-3">
                    <div className="space-y-2 rounded-xl bg-[#0A0A0A] border border-white/15 p-3">
                      <label className="flex items-center justify-between gap-3 cursor-pointer">
                        <div className="flex items-center gap-2 min-w-0">
                          <Video className="w-4 h-4 text-[#E50914] shrink-0" />
                          <span className="text-xs text-neutral-300 truncate">
                            {movieUploadName || 'Choose MP4, WebM, or MOV video file'}
                          </span>
                        </div>
                        <span className="px-3 py-1.5 rounded-lg bg-[#E50914] text-white text-xs font-bold shrink-0">
                          Select Video
                        </span>
                        <input
                          type="file"
                          data-testid="movie-video-file-input"
                          accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
                          onChange={handleMovieVideoSelect}
                          className="hidden"
                        />
                      </label>
                      {movieUploadProgress !== null && (
                        <div className="space-y-1" data-testid="movie-video-progress">
                          <div className="flex justify-between text-[11px] font-semibold text-neutral-300 tabular-nums">
                            <span>
                              {movieUploadProgress === 100
                                ? 'Video uploaded to Cloudinary ✓'
                                : 'Uploading video to Cloudinary...'}
                            </span>
                            <span>{movieUploadProgress}%</span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full bg-[#E50914] transition-all"
                              style={{ width: `${movieUploadProgress}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2 rounded-xl bg-[#0A0A0A] border border-white/15 p-3">
                      <label className="flex items-center justify-between gap-3 cursor-pointer">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {moviePosterPreviewUrl ? (
                            <img
                              src={moviePosterPreviewUrl}
                              alt="Poster preview"
                              className="w-8 h-11 rounded object-cover border border-white/20 shrink-0"
                            />
                          ) : (
                            <ImageIcon className="w-4 h-4 text-[#E50914] shrink-0" />
                          )}
                          <span className="text-xs text-neutral-300 truncate">
                            {moviePosterName || 'Choose Poster Image (JPG, PNG, WebP)'}
                          </span>
                        </div>
                        <span className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold shrink-0">
                          Select Poster
                        </span>
                        <input
                          type="file"
                          data-testid="movie-poster-file-input"
                          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                          onChange={handleMoviePosterSelect}
                          className="hidden"
                        />
                      </label>
                      {moviePosterProgress !== null && (
                        <div className="space-y-1" data-testid="movie-poster-progress">
                          <div className="flex justify-between text-[11px] font-semibold text-neutral-300 tabular-nums">
                            <span>
                              {moviePosterProgress === 100
                                ? 'Poster uploaded to Cloudinary ✓'
                                : 'Uploading poster to Cloudinary...'}
                            </span>
                            <span>{moviePosterProgress}%</span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full bg-[#E50914] transition-all"
                              style={{ width: `${moviePosterProgress}%` }}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="space-y-1">
                      <input
                        type="text"
                        value={movieYtUrl}
                        onChange={(e) => setMovieYtUrl(e.target.value)}
                        onBlur={() => {
                          if (detectedMovieYt.cleanUrl && detectedMovieYt.cleanUrl !== movieYtUrl) {
                            setMovieYtUrl(detectedMovieYt.cleanUrl);
                          }
                        }}
                        placeholder="YouTube Link or Video ID (e.g. https://youtu.be/...)"
                        aria-label="Movie YouTube Link"
                        data-testid="movie-youtube-input"
                        className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                      />
                      {detectedMovieYt.videoId && (
                        <p
                          data-testid="yt-id-detected"
                          className="text-xs font-semibold text-emerald-400"
                        >
                          YouTube ID detected: {detectedMovieYt.videoId}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={movieTmdbId}
                        onChange={(e) => setMovieTmdbId(e.target.value)}
                        placeholder="TMDB ID or Link (e.g. 533535)"
                        aria-label="Movie TMDB ID"
                        data-testid="movie-tmdb-id-input"
                        className="flex-1 min-w-[140px] min-h-[46px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const q = (movieTitle.trim() || movieTmdbId.trim());
                          if (!q) {
                            flashError('Enter a Movie Name in Title first to search TMDB.');
                            return;
                          }
                          const keyInfo = resolveTmdbKeyWithSource(vaultDraft.tmdbApiKey);
                          const vaultKey = keyInfo.key;
                          setSearchingTmdb(true);
                          setTmdbSearchError(null);
                          setTmdbSearchResults([]);
                          try {
                            let usedDirect = false;
                            if (vaultKey) {
                              const parsedSearchId = extractTmdbIdClient(q);
                              if (parsedSearchId) {
                                const byId = await fetchTmdbDirectById(parsedSearchId, vaultKey, 'movie');
                                if (byId.ok && byId.data) {
                                  usedDirect = true;
                                  setTmdbSearchResults([
                                    {
                                      tmdbId: byId.data.tmdbId,
                                      kind: byId.data.kind,
                                      title: byId.data.title || `TMDB #${byId.data.tmdbId}`,
                                      year: byId.data.year,
                                      rating: byId.data.rating,
                                      overview: byId.data.overview || '',
                                      posterUrl: byId.data.posterUrl,
                                      backdropUrl: byId.data.backdropUrl,
                                      genres: byId.data.genres,
                                    },
                                  ]);
                                } else if (!byId.networkOrCorsError) {
                                  usedDirect = true;
                                  const errMsg = byId.error || 'Movie Not Found - 404';
                                  setTmdbSearchError(errMsg);
                                  flashError(errMsg);
                                }
                              } else {
                                const directSearch = await searchTmdbDirectByName(
                                  q,
                                  vaultKey,
                                  5,
                                  movieContentType === 'series' ? 'tv' : 'movie'
                                );
                                if (directSearch.ok) {
                                  usedDirect = true;
                                  setTmdbSearchResults(directSearch.results.slice(0, 5));
                                  if (directSearch.results.length === 0) {
                                    setTmdbSearchError('Movie Not Found - 404');
                                  }
                                } else if (!directSearch.networkOrCorsError) {
                                  usedDirect = true;
                                  const errMsg = directSearch.error || TMDB_INVALID_KEY_MESSAGE;
                                  setTmdbSearchError(errMsg);
                                  flashError(errMsg);
                                }
                              }
                            } else {
                              console.error(
                                'Key is undefined in fetch, but Vault shows Ready - Vault state not passed to Movies page',
                                { keyLength: 0 }
                              );
                            }

                            if (!usedDirect) {
                              const params = new URLSearchParams({ mode: 'search', title: q });
                              const headers: HeadersInit = {};
                              if (vaultKey) headers['x-tmdb-key'] = vaultKey;
                              const proxyUrl = `/api/tmdb?${params.toString()}`;
                              const resp = await fetch(proxyUrl, {
                                credentials: 'include',
                                headers,
                              });
                              const data = await resp.json().catch(() => null);
                              if (!data || !resp.ok) {
                                const errMsg =
                                  data?.error ||
                                  (resp.status === 401
                                    ? TMDB_INVALID_KEY_MESSAGE
                                    : formatTmdbDiagnosticError(
                                        resp.status || 'ERR',
                                        resp.statusText || 'Search Failed',
                                        proxyUrl,
                                        vaultKey.length
                                      ));
                                if (errMsg === TMDB_MISSING_KEY_MESSAGE) {
                                  setTmdbSearchError(null);
                                } else {
                                  setTmdbSearchError(errMsg);
                                }
                                flashError(errMsg);
                                return;
                              }
                              const list = Array.isArray(data.results) ? (data.results as TmdbSearchResultItem[]) : [];
                              setTmdbSearchResults(list.slice(0, 5));
                              if (list.length === 0) {
                                setTmdbSearchError(TMDB_NOT_FOUND_404_MESSAGE);
                              }
                            }
                          } catch (err) {
                            const diag = formatTmdbDiagnosticError(
                              'NETWORK',
                              err instanceof Error ? err.message : TMDB_NETWORK_ERROR_MESSAGE,
                              'https://api.themoviedb.org/3/search/movie?api_key=***',
                              vaultKey.length
                            );
                            console.error(diag);
                            setTmdbSearchError(diag);
                            flashError(diag);
                          } finally {
                            setSearchingTmdb(false);
                          }
                        }}
                        disabled={searchingTmdb}
                        data-testid="admin-search-tmdb-btn"
                        className="min-h-[46px] px-3.5 rounded-xl bg-[#E50914]/20 hover:bg-[#E50914]/30 disabled:opacity-60 border border-[#E50914]/40 text-xs font-bold text-white inline-flex items-center gap-1.5 shrink-0 transition-colors"
                      >
                        {searchingTmdb ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Search className="w-3.5 h-3.5 text-[#E50914]" />
                        )}
                        <span>{searchingTmdb ? 'Searching...' : 'Search TMDB'}</span>
                      </button>
                      {(() => {
                        const keyInfo = resolveTmdbKeyWithSource(vaultDraft.tmdbApiKey);
                        const hasActiveTmdbKey = Boolean(keyInfo.key || tmdbConfigured);
                        return (
                          <button
                            type="button"
                            onClick={() => void handleFetchMovieTmdb()}
                            disabled={fetchingTmdb || !hasActiveTmdbKey}
                            title={
                              hasActiveTmdbKey
                                ? 'Auto-fill movie details from TMDB'
                                : 'Add TMDB Key in Vault first'
                            }
                            data-testid="admin-fetch-tmdb-btn"
                            className={`min-h-[46px] px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                              hasActiveTmdbKey
                                ? 'bg-emerald-600 hover:bg-emerald-500 border-emerald-400/50 text-white disabled:opacity-60'
                                : 'bg-neutral-700/80 border-white/10 text-neutral-400 cursor-not-allowed'
                            }`}
                          >
                            {fetchingTmdb ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="w-3.5 h-3.5" />
                            )}
                            <span>{fetchingTmdb ? 'Fetching...' : 'Auto-Fill TMDB'}</span>
                          </button>
                        );
                      })()}
                      <button
                        type="button"
                        onClick={() => setShowManualMovieFields((p) => !p)}
                        data-testid="admin-fill-manually-btn"
                        className="min-h-[46px] px-3 rounded-xl bg-[#0A0A0A] hover:bg-white/10 border border-white/15 text-xs font-bold text-neutral-200 shrink-0"
                      >
                        Fill Manually
                      </button>
                    </div>

                    {tmdbSearchError && tmdbSearchError !== TMDB_MISSING_KEY_MESSAGE && (
                      <p
                        data-testid="admin-tmdb-search-error"
                        className="text-xs font-semibold text-red-400"
                      >
                        {tmdbSearchError}
                      </p>
                    )}

                    {tmdbSearchResults.length > 0 && (
                      <div
                        data-testid="admin-tmdb-search-results"
                        className="rounded-xl bg-[#0A0A0A] border border-white/15 p-2.5 space-y-2"
                      >
                        <div className="flex items-center justify-between px-1">
                          <span className="text-xs font-bold text-white">
                            Tap a TMDB result to auto-fill ({tmdbSearchResults.length})
                          </span>
                          <button
                            type="button"
                            onClick={() => setTmdbSearchResults([])}
                            className="text-[11px] font-semibold text-neutral-400 hover:text-white"
                          >
                            Close
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {tmdbSearchResults.map((item) => (
                            <button
                              key={`${item.kind}-${item.tmdbId}`}
                              type="button"
                              data-testid={`tmdb-result-${item.tmdbId}`}
                              onClick={async () => {
                                setMovieTitle(item.title);
                                setMovieTmdbId(String(item.tmdbId));
                                if (item.overview) setMovieDescription(item.overview);
                                if (item.posterUrl) setMovieTmdbPosterUrl(item.posterUrl);
                                if (item.backdropUrl) setMovieTmdbBackdropUrl(item.backdropUrl);
                                if (item.year) setMovieTmdbYear(item.year);
                                if (item.rating) setMovieTmdbRating(item.rating);
                                if (item.genres.length > 0) {
                                  setMovieGenres(item.genres);
                                  setMovieCategory(mapTmdbGenresToCategory(item.genres, []));
                                }
                                setTmdbSearchResults([]);
                                setTmdbSearchError(null);
                                // Fetch full details directly first (runtime, trailer YouTube key, backdrop)
                                const vaultKey = resolveTmdbKeyWithSource(vaultDraft.tmdbApiKey).key;
                                if (vaultKey) {
                                  const [directDetail, season1Episodes] = await Promise.all([
                                    fetchTmdbDirectById(item.tmdbId, vaultKey, item.kind),
                                    item.kind === 'tv'
                                      ? fetchTmdbSeasonEpisodes(item.tmdbId, 1, vaultKey)
                                      : Promise.resolve([]),
                                  ]);
                                  if (directDetail.ok && directDetail.data) {
                                    const d = directDetail.data;
                                    if (typeof d.rating === 'number' && d.rating > 0) {
                                      setMovieTmdbRating(Number(d.rating.toFixed(1)));
                                    }
                                    if (item.kind === 'tv' || d.kind === 'tv') {
                                      setMovieContentType('series');
                                      if (d.numberOfSeasons) setSeriesMetaSeasons(d.numberOfSeasons);
                                      if (d.numberOfEpisodes) setSeriesMetaEpisodes(d.numberOfEpisodes);
                                      if (d.status) setSeriesMetaStatus(d.status);
                                      const mappedSeason1Episodes = season1Episodes.map((ep) => ({
                                        id: `tmdb-${item.tmdbId}-s1e${ep.episodeNumber}`,
                                        episodeNumber: ep.episodeNumber,
                                        title: ep.name || `Episode ${ep.episodeNumber}`,
                                        videoUrl: '',
                                        durationLabel: ep.runtime
                                          ? formatRuntimeMinutesLabel(ep.runtime)
                                          : undefined,
                                      }));
                                      if (Array.isArray(d.seasons) && d.seasons.length > 0) {
                                        setSeriesMetaSeasonsList(
                                          d.seasons.map((s) => ({
                                            ...s,
                                            episodes:
                                              s.seasonNumber === 1 && mappedSeason1Episodes.length > 0
                                                ? mappedSeason1Episodes
                                                : [],
                                          }))
                                        );
                                      } else if (mappedSeason1Episodes.length > 0) {
                                        setSeriesMetaSeasonsList([
                                          {
                                            seasonNumber: 1,
                                            name: 'Season 1',
                                            episodeCount: mappedSeason1Episodes.length,
                                            episodes: mappedSeason1Episodes,
                                          },
                                        ]);
                                      }
                                    }
                                    if (typeof d.voteCount === 'number' && d.voteCount >= 0) {
                                      setMovieTmdbVoteCount(Math.round(d.voteCount));
                                    }
                                    if (typeof d.popularity === 'number' && d.popularity >= 0) {
                                      setMovieTmdbPopularity(Number(d.popularity.toFixed(2)));
                                    }
                                    if (typeof d.year === 'number' && d.year > 1900) {
                                      setMovieTmdbYear(d.year);
                                    }
                                    if (d.runtimeMinutes) {
                                      setMovieRuntimeMinutes(formatRuntimeMinutesLabel(d.runtimeMinutes));
                                    }
                                    if (d.trailerYoutubeId && !movieYtUrl.trim()) {
                                      setMovieYtUrl(buildYouTubeWatchUrl(String(d.trailerYoutubeId)));
                                    }
                                    if (d.suggestedCategory) {
                                      setMovieCategory(d.suggestedCategory);
                                    }
                                    if (d.posterUrl) {
                                      setMovieTmdbPosterUrl(d.posterUrl);
                                    }
                                    if (d.backdropUrl) {
                                      setMovieTmdbBackdropUrl(d.backdropUrl);
                                    }
                                    if (d.overview) {
                                      setMovieDescription(d.overview);
                                    }
                                    if (Array.isArray(d.genres) && d.genres.length > 0) {
                                      setMovieGenres(d.genres);
                                    }
                                    if (Array.isArray(d.cast) && d.cast.length > 0) {
                                      setMovieTmdbCast(d.cast.slice(0, 10));
                                    } else {
                                      setMovieTmdbCast([]);
                                    }
                                    flashSuccess(
                                      `Auto-filled "${item.title}" (${d.year || item.year || 'N/A'})${
                                        d.numberOfSeasons ? ` · ${d.numberOfSeasons} Seasons` : ''
                                      } from TMDB.`
                                    );
                                    return;
                                  }
                                }
                                const headers: HeadersInit = vaultKey ? { 'x-tmdb-key': vaultKey } : {};
                                const detailResp = await fetch(
                                  `/api/tmdb?tmdbId=${item.tmdbId}&kind=${item.kind}`,
                                  { credentials: 'include', headers }
                                ).catch(() => null);
                                const detail = detailResp ? await detailResp.json().catch(() => null) : null;
                                if (detail?.found) {
                                  if (typeof detail.rating === 'number' && detail.rating > 0) {
                                    setMovieTmdbRating(Number(detail.rating.toFixed(1)));
                                  }
                                  if (detail.runtimeMinutes) {
                                    setMovieRuntimeMinutes(formatRuntimeMinutesLabel(detail.runtimeMinutes));
                                  }
                                  if (detail.trailerYoutubeId && !movieYtUrl.trim()) {
                                    setMovieYtUrl(buildYouTubeWatchUrl(String(detail.trailerYoutubeId)));
                                  }
                                  if (detail.suggestedCategory) setMovieCategory(detail.suggestedCategory);
                                  if (detail.backdropUrl) setMovieTmdbBackdropUrl(detail.backdropUrl);
                                  if (detail.overview) setMovieDescription(detail.overview);
                                }
                                flashSuccess(`Auto-filled "${item.title}" (${item.year || 'N/A'}) from TMDB.`);
                              }}
                              className="flex items-center gap-2.5 p-2 rounded-lg bg-[#141414] hover:bg-[#1E1E22] border border-white/10 text-left transition-colors"
                            >
                              {item.posterUrl ? (
                                <img
                                  src={item.posterUrl}
                                  alt={item.title}
                                  referrerPolicy="no-referrer"
                                  className="w-10 h-14 rounded object-cover shrink-0 border border-white/15"
                                />
                              ) : (
                                <div className="w-10 h-14 rounded bg-white/5 flex items-center justify-center shrink-0">
                                  <Film className="w-4 h-4 text-neutral-500" />
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-bold text-white truncate">{item.title}</p>
                                <p className="text-[11px] text-neutral-400">
                                  {item.year || 'Unknown year'} • {item.kind === 'tv' ? 'Series' : 'Movie'}
                                  {item.rating ? ` • ★ ${item.rating}` : ''}
                                </p>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                )}

                {/* Manual Override / TMDB Metadata Preview + Description */}
                {(showManualMovieFields || movieTmdbPosterUrl || movieTmdbYear || movieTmdbRating !== null) && (
                  <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-2.5 rounded-xl bg-[#0A0A0A] border border-white/10 p-3">
                    <input
                      type="url"
                      value={movieTmdbPosterUrl}
                      onChange={(e) => setMovieTmdbPosterUrl(e.target.value)}
                      placeholder="Poster Image URL (https://...)"
                      aria-label="Manual Poster URL"
                      className="min-h-[42px] px-3 rounded-lg bg-[#141414] border border-white/15 text-xs text-white"
                    />
                    <input
                      type="url"
                      value={movieTmdbBackdropUrl}
                      onChange={(e) => setMovieTmdbBackdropUrl(e.target.value)}
                      placeholder="Backdrop Image URL (https://...)"
                      aria-label="Manual Backdrop URL"
                      className="min-h-[42px] px-3 rounded-lg bg-[#141414] border border-white/15 text-xs text-white"
                    />
                    <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                      <input
                        type="number"
                        value={movieRuntimeMinutes}
                        onChange={(e) => setMovieRuntimeMinutes(e.target.value)}
                        placeholder="Runtime (mins)"
                        aria-label="Runtime Minutes"
                        className="min-h-[42px] px-3 rounded-lg bg-[#141414] border border-white/15 text-xs text-white"
                      />
                      <input
                        type="number"
                        value={movieTmdbYear ?? ''}
                        onChange={(e) =>
                          setMovieTmdbYear(e.target.value ? Number(e.target.value) : null)
                        }
                        placeholder="Year (e.g. 2025)"
                        aria-label="Release Year"
                        className="min-h-[42px] px-3 rounded-lg bg-[#141414] border border-white/15 text-xs text-white"
                      />
                    </div>
                  </div>
                )}

                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-[auto_1fr] gap-3 items-start rounded-xl bg-[#0A0A0A] border border-white/10 p-3">
                  <div className="w-20 aspect-[3/4] rounded-lg overflow-hidden bg-[#181818] border border-white/15 shrink-0 relative">
                    <img
                      src={resolvePosterUrl(
                        moviePosterPreviewUrl || movieTmdbPosterUrl,
                        movieCategory
                      )}
                      alt={movieTitle || 'Poster preview'}
                      referrerPolicy="no-referrer"
                      onError={(ev) => {
                        const fallback = getFallbackPosterForCategory(movieCategory);
                        if (ev.currentTarget.getAttribute('src') !== fallback) {
                          ev.currentTarget.src = fallback;
                        }
                      }}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="space-y-2 min-w-0 w-full">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-neutral-300">
                        Description &amp; Poster Preview
                      </span>
                      <div className="flex items-center gap-2 text-[11px] text-neutral-400 tabular-nums">
                        {movieTmdbRating !== null && (
                          <span className="inline-flex items-center gap-1 text-amber-400 font-bold">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                            {movieTmdbRating.toFixed(1)}
                          </span>
                        )}
                        {movieTmdbYear !== null && <span>{movieTmdbYear}</span>}
                        {movieSourceMode === 'upload' && (movieTmdbId.trim() || movieTitle.trim()) && (
                          <button
                            type="button"
                            onClick={() => void handleFetchMovieTmdb()}
                            disabled={fetchingTmdb}
                            className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-bold text-white inline-flex items-center gap-1"
                          >
                            <Sparkles className="w-3 h-3 text-[#E50914]" />
                            <span>Auto-Fill TMDB</span>
                          </button>
                        )}
                      </div>
                    </div>
                    <textarea
                      value={movieDescription}
                      onChange={(e) => setMovieDescription(e.target.value)}
                      rows={3}
                      placeholder="Movie description (auto-filled from TMDB or type your own)"
                      aria-label="Movie Description"
                      className="w-full px-3 py-2 rounded-lg bg-[#141414] border border-white/15 text-xs text-white resize-y"
                    />
                  </div>
                </div>

                {/* Genres & Age Rating */}
                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2 space-y-1.5">
                    <span className="block text-[11px] text-neutral-400">Genres</span>
                    <div className="flex flex-wrap gap-1.5">
                      {Array.from(new Set([...STREAMWILLY_GENRES, ...movieGenres])).map((g) => {
                        const selected = movieGenres.includes(g);
                        return (
                          <button
                            key={g}
                            type="button"
                            onClick={() => {
                              setMovieGenresCustomized(true);
                              setMovieGenres((prev) =>
                                prev.includes(g)
                                  ? prev.filter((item) => item !== g)
                                  : [...prev, g]
                              );
                            }}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                              selected
                                ? 'bg-[#E50914] border-[#E50914] text-white'
                                : 'bg-[#0A0A0A] border-white/15 text-neutral-300'
                            }`}
                          >
                            {g}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="movie-age-rating"
                      className="block text-[11px] text-neutral-400"
                    >
                      Age Rating
                    </label>
                    <select
                      id="movie-age-rating"
                      value={movieAgeRating}
                      onChange={(e) => setMovieAgeRating(e.target.value as AgeRating)}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-xs text-white"
                    >
                      {AGE_RATINGS.map((rating) => (
                        <option key={rating} value={rating}>
                          {rating === 'All Ages' ? 'G / All Ages' : rating}
                        </option>
                      ))}
                    </select>
                    {movieGenres.includes('Kids') && movieAgeRating === 'All Ages' && (
                      <p className="text-[11px] font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-2.5 py-1.5">
                        🌈 This cartoon will go directly and ONLY to the Kids page (hidden from Home &amp; Movies).
                      </p>
                    )}
                  </div>
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <label
                    htmlFor="movie-legal-source"
                    className="block text-[11px] text-neutral-400"
                  >
                    Legal FunZone Source (Auto-creates FunZone trailer for legal full movies)
                  </label>
                  <select
                    id="movie-legal-source"
                    aria-label="Legal FunZone Source"
                    value={movieLegalSource}
                    onChange={(e) => setMovieLegalSource(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-xs text-white"
                  >
                    <option value="auto">Auto-detect Legal Source from Category</option>
                    {LEGAL_FUNZONE_SOURCES.map((src) => (
                      <option key={src} value={src}>
                        {src}
                      </option>
                    ))}
                    <option value="catalog_only">Catalog Only (No FunZone Trailer)</option>
                  </select>
                </div>

                {movieUploadError && (
                  <div
                    role="alert"
                    data-testid="movie-upload-error"
                    className="sm:col-span-2 rounded-xl bg-red-500/15 border border-red-500/35 px-3.5 py-2.5 text-xs font-semibold text-red-300"
                  >
                    {movieUploadError}
                  </div>
                )}

                {/* Year & Duration Inputs (NO Rating field — removed per requirement) */}
                <div className="sm:col-span-2 grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-wide text-neutral-400 mb-1">
                      Year
                    </label>
                    <input
                      type="number"
                      min={1900}
                      max={2035}
                      value={movieTmdbYear ?? ''}
                      onChange={(e) => {
                        const v = e.target.value;
                        setMovieTmdbYear(v === '' ? null : Number(v));
                      }}
                      placeholder="e.g. 2017"
                      className="w-full min-h-[38px] rounded-xl bg-black/50 border border-white/10 px-2.5 text-xs text-white focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase tracking-wide text-neutral-400 mb-1">
                      Duration {movieContentType === 'series' ? '(optional)' : ''}
                    </label>
                    <input
                      type="text"
                      value={movieRuntimeMinutes}
                      onChange={(e) => setMovieRuntimeMinutes(e.target.value)}
                      placeholder={movieContentType === 'series' ? 'Optional for Series' : 'e.g. 1h 52m'}
                      className="w-full min-h-[38px] rounded-xl bg-black/50 border border-white/10 px-2.5 text-xs text-white focus:outline-none focus:border-[#E50914]"
                    />
                  </div>
                </div>

                {/* Series-only Fields: Seasons, Episodes, Status & Manual Episode Adder */}
                {movieContentType === 'series' && (
                  <div className="sm:col-span-2 rounded-xl bg-[#E50914]/5 border border-[#E50914]/25 p-3 space-y-2.5">
                    <div className="text-xs font-bold text-white">Series Details</div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold uppercase text-neutral-400 mb-1">
                          Seasons
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={seriesMetaSeasons ?? ''}
                          onChange={(e) =>
                            setSeriesMetaSeasons(e.target.value ? Number(e.target.value) : null)
                          }
                          placeholder="e.g. 3"
                          className="w-full min-h-[36px] rounded-lg bg-black/50 border border-white/10 px-2.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold uppercase text-neutral-400 mb-1">
                          Episodes
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={seriesMetaEpisodes ?? ''}
                          onChange={(e) =>
                            setSeriesMetaEpisodes(e.target.value ? Number(e.target.value) : null)
                          }
                          placeholder="e.g. 24"
                          className="w-full min-h-[36px] rounded-lg bg-black/50 border border-white/10 px-2.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold uppercase text-neutral-400 mb-1">
                          Status
                        </label>
                        <input
                          type="text"
                          value={seriesMetaStatus}
                          onChange={(e) => setSeriesMetaStatus(e.target.value)}
                          placeholder="e.g. Ended"
                          className="w-full min-h-[36px] rounded-lg bg-black/50 border border-white/10 px-2.5 text-xs text-white"
                        />
                      </div>
                    </div>

                    {/* Manual Episode Adder */}
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
                      <input
                        type="number"
                        min={1}
                        value={manualEpSeason}
                        onChange={(e) => setManualEpSeason(Math.max(1, Number(e.target.value) || 1))}
                        placeholder="S#"
                        aria-label="Season Number"
                        className="min-h-[34px] rounded-lg bg-black/50 border border-white/10 px-2 text-xs text-white"
                      />
                      <input
                        type="number"
                        min={1}
                        value={manualEpNum}
                        onChange={(e) => setManualEpNum(Math.max(1, Number(e.target.value) || 1))}
                        placeholder="Ep#"
                        aria-label="Episode Number"
                        className="min-h-[34px] rounded-lg bg-black/50 border border-white/10 px-2 text-xs text-white"
                      />
                      <input
                        type="text"
                        value={manualEpTitle}
                        onChange={(e) => setManualEpTitle(e.target.value)}
                        placeholder="Episode Title"
                        className="min-h-[34px] rounded-lg bg-black/50 border border-white/10 px-2 text-xs text-white"
                      />
                      <input
                        type="url"
                        value={manualEpUrl}
                        onChange={(e) => setManualEpUrl(e.target.value)}
                        placeholder="Video URL"
                        className="min-h-[34px] rounded-lg bg-black/50 border border-white/10 px-2 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!manualEpTitle.trim()) return;
                          setSeriesMetaSeasonsList((prev) => {
                            const next = [...prev];
                            let season = next.find((s) => s.seasonNumber === manualEpSeason);
                            if (!season) {
                              season = {
                                seasonNumber: manualEpSeason,
                                name: `Season ${manualEpSeason}`,
                                episodes: [],
                              };
                              next.push(season);
                            }
                            const eps = Array.isArray(season.episodes) ? [...season.episodes] : [];
                            eps.push({
                              id: `ep-${manualEpSeason}-${manualEpNum}-${Date.now()}`,
                              episodeNumber: manualEpNum,
                              title: manualEpTitle.trim(),
                              videoUrl: manualEpUrl.trim(),
                              durationLabel: manualEpDuration.trim() || undefined,
                            });
                            season.episodes = eps;
                            season.episodeCount = eps.length;
                            return next.sort((a, b) => a.seasonNumber - b.seasonNumber);
                          });
                          setManualEpNum((n) => n + 1);
                          setManualEpTitle('');
                          setManualEpUrl('');
                          setManualEpDuration('');
                        }}
                        className="min-h-[34px] rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold"
                      >
                        + Add Ep
                      </button>
                    </div>
                  </div>
                )}

                {/* Editable Cast List + Manual Add Cast */}
                <div
                  data-testid="admin-tmdb-cast-preview"
                  className="sm:col-span-2 rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">
                      Cast ({movieTmdbCast.length})
                    </span>
                    {movieTmdbCast.length > 0 && (
                      <span className="text-[11px] font-semibold text-emerald-300">
                        Saved with movie
                      </span>
                    )}
                  </div>

                  {movieTmdbCast.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {movieTmdbCast.map((member, idx) => (
                        <span
                          key={`${member.name}-${idx}`}
                          className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 pl-1 pr-2 py-0.5 text-[11px] text-emerald-100"
                        >
                          {member.profileUrl ? (
                            <img
                              src={member.profileUrl}
                              alt={member.name}
                              referrerPolicy="no-referrer"
                              className="w-5 h-5 rounded-full object-cover bg-neutral-900"
                            />
                          ) : (
                            <span className="w-5 h-5 rounded-full bg-neutral-800 text-[9px] font-bold flex items-center justify-center">
                              {member.initials}
                            </span>
                          )}
                          <span className="max-w-[140px] truncate">
                            {member.name}
                            {member.character ? ` · ${member.character}` : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setMovieTmdbCast((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            aria-label={`Remove ${member.name}`}
                            className="text-red-300 hover:text-red-200 font-bold leading-none ml-0.5"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                      type="text"
                      value={manualCastName}
                      onChange={(e) => setManualCastName(e.target.value)}
                      placeholder="Actor Name"
                      className="min-h-[34px] rounded-lg bg-black/50 border border-white/10 px-2.5 text-xs text-white focus:outline-none focus:border-[#E50914]"
                    />
                    <input
                      type="text"
                      value={manualCastCharacter}
                      onChange={(e) => setManualCastCharacter(e.target.value)}
                      placeholder="Character"
                      className="min-h-[34px] rounded-lg bg-black/50 border border-white/10 px-2.5 text-xs text-white focus:outline-none focus:border-[#E50914]"
                    />
                    <input
                      type="url"
                      value={manualCastPhoto}
                      onChange={(e) => setManualCastPhoto(e.target.value)}
                      placeholder="Photo URL (optional)"
                      className="min-h-[34px] rounded-lg bg-black/50 border border-white/10 px-2.5 text-xs text-white focus:outline-none focus:border-[#E50914]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const name = manualCastName.trim();
                        if (!name) return;
                        const character = manualCastCharacter.trim();
                        const initials = name
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((p) => p[0]?.toUpperCase() || '')
                          .join('') || 'SW';
                        setMovieTmdbCast((prev) => [
                          ...prev,
                          {
                            name,
                            role: character || 'Cast',
                            character: character || undefined,
                            initials,
                            profileUrl: manualCastPhoto.trim() || null,
                          },
                        ]);
                        setManualCastName('');
                        setManualCastCharacter('');
                        setManualCastPhoto('');
                      }}
                      className="min-h-[34px] rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold"
                    >
                      + Add Cast
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={addingMovie}
                  data-testid="admin-upload-movie-submit"
                  className="sm:col-span-2 min-h-[46px] rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-60 text-white text-sm font-semibold"
                >
                  {addingMovie
                    ? movieSourceMode === 'upload'
                      ? 'Uploading to Cloudinary...'
                      : 'Fetching TMDB & Publishing...'
                    : movieSourceMode === 'upload'
                      ? 'Upload Movie'
                      : 'Publish Movie'}
                </button>
              </form>
            </section>

            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="font-display text-base font-bold text-white">
                  All Movies ({movies.length})
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSortMoviesByViews((v) => !v)}
                    className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                      sortMoviesByViews
                        ? 'bg-[#E50914] text-white border-[#E50914]'
                        : 'bg-white/5 text-neutral-300 border-white/15 hover:bg-white/10'
                    }`}
                  >
                    {sortMoviesByViews ? 'Sorted by Views' : 'Sort by Views'}
                  </button>
                  <button
                    type="button"
                    disabled={fixingCasts}
                    onClick={handleFixCasts}
                    className="min-h-[32px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-[11px] font-semibold"
                  >
                    {fixingCasts ? 'Fixing Casts...' : 'Fix Casts'}
                  </button>
                  <button
                    type="button"
                    disabled={resyncingTmdb}
                    onClick={() => handleResyncAllFromTmdb(true)}
                    data-testid="admin-find-tmdb-id-btn"
                    className="min-h-[32px] px-2.5 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-white text-[11px] font-semibold"
                  >
                    {resyncingTmdb ? 'Finding...' : 'Find TMDB ID by Title'}
                  </button>
                  <button
                    type="button"
                    disabled={resyncingTmdb}
                    onClick={() => handleResyncAllFromTmdb(false)}
                    data-testid="admin-resync-tmdb-btn"
                    className="min-h-[32px] px-2.5 rounded-lg bg-[#E50914] hover:bg-[#c80812] disabled:opacity-60 text-white text-[11px] font-semibold"
                  >
                    {resyncingTmdb ? 'Re-syncing TMDB...' : 'Re-sync All from TMDB'}
                  </button>
                </div>
              </div>
              {(sortMoviesByViews
                ? [...movies].sort(
                    (a, b) =>
                      Math.max(b.views || 0, getLocalViews(b.id)) -
                      Math.max(a.views || 0, getLocalViews(a.id))
                  )
                : movies
              ).map((movie) => {
                const realViews = Math.max(movie.views || 0, getLocalViews(movie.id));
                return (
                <div
                  key={movie.id}
                  className="rounded-2xl bg-[#141414] border border-white/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={resolvePosterUrl(movie.posterUrl, movie.category)}
                      alt={movie.title}
                      referrerPolicy="no-referrer"
                      className="w-12 h-16 rounded-lg object-cover bg-neutral-900 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-display text-sm font-bold text-white truncate">
                          {movie.title}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-bold uppercase text-neutral-300">
                          {movie.videoType === 'upload' ? 'UPLOAD' : 'YOUTUBE/TMDB'}
                        </span>
                        <span className="text-[11px] text-neutral-400 tabular-nums">
                          {movie.category}
                          {movie.durationLabel ? ` · ${movie.durationLabel}` : ''}
                          {` · ${formatCompactViews(realViews)} views`}
                          {Array.isArray(movie.cast) && movie.cast.length > 0
                            ? ` · ${movie.cast.length} cast`
                            : ' · No cast'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleMovieToggle(movie, { views: realViews + 10 })
                      }
                      title="Add 10 views for testing Trending Now"
                      className="min-h-[34px] px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-neutral-200 text-xs font-semibold tabular-nums"
                    >
                      +10 Views
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMovieToggle(movie, { views: 0 })}
                      title="Reset view count to 0"
                      className="min-h-[34px] px-2.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-xs font-semibold"
                    >
                      Reset Views
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleMovieToggle(movie, { approved: !movie.approved })
                      }
                      className="min-h-[34px] px-3 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                    >
                      {movie.approved ? 'Approved' : 'Approve'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteMovie(movie)}
                      className="min-h-[34px] px-2.5 rounded-lg bg-red-500/15 text-red-400 text-xs font-semibold"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                );
              })}
            </section>

            {/* Subtitles / Captions (StreamWilly Own .srt / .vtt) */}
            <AdminSubtitlesSection
              movies={movies}
              onSuccess={flashSuccess}
              onError={flashError}
            />
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 4: SERIES                                                    */}
        {/* ================================================================ */}
        {activeTab === 'series' && (
          <div className="space-y-5">
            <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3">
              <h2 className="font-display text-base font-bold text-white">
                Add Series (Upload Episode 1 OR YouTube / TMDB)
              </h2>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSeriesSourceMode('upload')}
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 ${
                    seriesSourceMode === 'upload'
                      ? 'bg-[#E50914] border-[#E50914] text-white'
                      : 'bg-[#0A0A0A] border-white/15 text-neutral-300'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Option 1: Upload Video File</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSeriesSourceMode('youtube')}
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 ${
                    seriesSourceMode === 'youtube'
                      ? 'bg-[#E50914] border-[#E50914] text-white'
                      : 'bg-[#0A0A0A] border-white/15 text-neutral-300'
                  }`}
                >
                  <Youtube className="w-3.5 h-3.5" />
                  <span>Option 2: YouTube / TMDB ID</span>
                </button>
              </div>

              <form onSubmit={handleCreateSeries} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={seriesTitle}
                  onChange={(e) => setSeriesTitle(e.target.value)}
                  placeholder="Series Title (or leave blank if TMDB ID)"
                  aria-label="Series Title"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                <select
                  value={seriesCategory}
                  onChange={(e) =>
                    setSeriesCategory(e.target.value as Exclude<CategoryKey, 'All'>)
                  }
                  aria-label="Series Category"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>

                {seriesSourceMode === 'upload' ? (
                  <div className="sm:col-span-2 space-y-2 rounded-xl bg-[#0A0A0A] border border-white/15 p-3">
                    <label className="flex items-center justify-between gap-3 cursor-pointer">
                      <span className="text-xs text-neutral-300 truncate">
                        {seriesUploadName || 'Upload Episode 1 MP4 / WebM'}
                      </span>
                      <span className="px-3 py-1.5 rounded-lg bg-[#E50914] text-white text-xs font-bold shrink-0">
                        Upload Video File
                      </span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
                        onChange={handleSeriesVideoSelect}
                        className="hidden"
                      />
                    </label>
                    {seriesUploadProgress !== null && (
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px] font-semibold text-neutral-300 tabular-nums">
                          <span>Uploading Episode 1...</span>
                          <span>{seriesUploadProgress}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full bg-[#E50914] transition-all"
                            style={{ width: `${seriesUploadProgress}%` }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="space-y-1">
                      <input
                        type="text"
                        value={seriesYtUrl}
                        onChange={(e) => setSeriesYtUrl(e.target.value)}
                        placeholder="Episode 1 YouTube Link (optional)"
                        aria-label="Series YouTube Link"
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                      />
                      {detectedSeriesYt.videoId && (
                        <p className="text-xs font-semibold text-emerald-400">
                          YouTube ID detected: {detectedSeriesYt.videoId}
                        </p>
                      )}
                    </div>
                    <input
                      type="text"
                      value={seriesTmdbId}
                      onChange={(e) => setSeriesTmdbId(e.target.value)}
                      placeholder="TMDB TV ID or Link (e.g. 94605)"
                      aria-label="Series TMDB ID"
                      className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                    />
                  </>
                )}

                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2 space-y-1.5">
                    <span className="block text-[11px] text-neutral-400">Genres</span>
                    <div className="flex flex-wrap gap-1.5">
                      {STREAMWILLY_GENRES.map((g) => {
                        const selected = seriesGenres.includes(g);
                        return (
                          <button
                            key={g}
                            type="button"
                            onClick={() =>
                              setSeriesGenres((prev) =>
                                prev.includes(g)
                                  ? prev.filter((item) => item !== g)
                                  : [...prev, g]
                              )
                            }
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                              selected
                                ? 'bg-[#E50914] border-[#E50914] text-white'
                                : 'bg-[#0A0A0A] border-white/15 text-neutral-300'
                            }`}
                          >
                            {g}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="series-age-rating"
                      className="block text-[11px] text-neutral-400"
                    >
                      Age Rating
                    </label>
                    <select
                      id="series-age-rating"
                      value={seriesAgeRating}
                      onChange={(e) => setSeriesAgeRating(e.target.value as AgeRating)}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-xs text-white"
                    >
                      {AGE_RATINGS.map((rating) => (
                        <option key={rating} value={rating}>
                          {rating}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={addingSeries}
                  className="sm:col-span-2 min-h-[44px] rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-60 text-white text-sm font-semibold"
                >
                  {addingSeries ? 'Fetching TMDB & Creating...' : 'Publish Series'}
                </button>
              </form>
            </section>

            {/* Add More Episodes */}
            <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3">
              <h2 className="font-display text-base font-bold text-white">
                Add More Episodes to Series
              </h2>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setEpSourceMode('upload')}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 ${
                    epSourceMode === 'upload'
                      ? 'bg-[#E50914] border-[#E50914] text-white'
                      : 'bg-[#0A0A0A] border-white/15 text-neutral-300'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Episode Video</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEpSourceMode('youtube')}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 ${
                    epSourceMode === 'youtube'
                      ? 'bg-[#E50914] border-[#E50914] text-white'
                      : 'bg-[#0A0A0A] border-white/15 text-neutral-300'
                  }`}
                >
                  <Youtube className="w-3.5 h-3.5" />
                  <span>Paste YouTube Link</span>
                </button>
              </div>
              <form onSubmit={handleAddEpisode} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={epSeriesId}
                  onChange={(e) => setEpSeriesId(e.target.value)}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                >
                  {series.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={1}
                    value={epSeasonNum}
                    onChange={(e) => setEpSeasonNum(e.target.value)}
                    placeholder="Season #"
                    className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                  />
                  <input
                    type="number"
                    min={1}
                    value={epNumber}
                    onChange={(e) => setEpNumber(e.target.value)}
                    placeholder="Episode #"
                    className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                  />
                </div>
                <input
                  type="text"
                  required
                  value={epTitle}
                  onChange={(e) => setEpTitle(e.target.value)}
                  placeholder="Episode Title"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                {epSourceMode === 'upload' ? (
                  <div className="space-y-1.5 rounded-xl bg-[#0A0A0A] border border-white/15 p-2.5">
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span className="text-xs text-neutral-300 truncate">
                        {epUploadName || 'Select Episode MP4'}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-[#E50914] text-white text-[11px] font-bold shrink-0">
                        Upload File
                      </span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
                        onChange={handleEpisodeVideoSelect}
                        className="hidden"
                      />
                    </label>
                    {epUploadProgress !== null && (
                      <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-[#E50914] transition-all"
                          style={{ width: `${epUploadProgress}%` }}
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-1">
                    <input
                      type="text"
                      required
                      value={epYtUrl}
                      onChange={(e) => setEpYtUrl(e.target.value)}
                      placeholder="YouTube Link or Video ID"
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                    />
                    {detectedEpYt.videoId && (
                      <p className="text-xs font-semibold text-emerald-400">
                        YouTube ID detected: {detectedEpYt.videoId}
                      </p>
                    )}
                  </div>
                )}
                <input
                  type="number"
                  min={21}
                  value={epDurationMins}
                  onChange={(e) => setEpDurationMins(e.target.value)}
                  placeholder="Duration (minutes > 20)"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-white text-black hover:bg-neutral-200 text-sm font-semibold"
                >
                  Add Episode
                </button>
              </form>
            </section>

            <section className="space-y-2.5">
              <h2 className="font-display text-base font-bold text-white">
                Series Catalog ({series.length})
              </h2>
              {series.map((ser) => (
                <div
                  key={ser.id}
                  className="rounded-2xl bg-[#141414] border border-white/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <h3 className="font-display text-sm font-bold text-white">
                      {ser.title} ({ser.year})
                    </h3>
                    <p className="text-xs text-neutral-400 tabular-nums">
                      {ser.seasons.length} Seasons ·{' '}
                      {ser.seasons.reduce((sum, sn) => sum + sn.episodes.length, 0)} Episodes ·
                      Cast: {ser.cast?.length || 0}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteSeries(ser)}
                    className="min-h-[34px] px-3 rounded-lg bg-red-500/15 text-red-400 text-xs font-semibold self-start sm:self-auto"
                  >
                    Delete
                  </button>
                </div>
              ))}
            </section>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 5: TRAILERS (FUNZONE)                                        */}
        {/* ================================================================ */}
        {activeTab === 'trailers' && (
          <div className="space-y-5">
            <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3">
              <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
                <Video className="w-4 h-4 text-[#E50914]" />
                <span>Add FunZone Video (Upload OR YouTube / TMDB)</span>
              </h2>
              <p className="text-xs text-neutral-400">
                Legal-only trailers (Archive.org / Public Domain, Nollywood Official, Bollywood Official, China Official / Youku / Tencent, Kenya / Indie, Cartoons Public Domain).
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTrailerSourceMode('upload')}
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 ${
                    trailerSourceMode === 'upload'
                      ? 'bg-[#E50914] border-[#E50914] text-white'
                      : 'bg-[#0A0A0A] border-white/15 text-neutral-300'
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Option 1: Upload Video File</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTrailerSourceMode('youtube')}
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 ${
                    trailerSourceMode === 'youtube'
                      ? 'bg-[#E50914] border-[#E50914] text-white'
                      : 'bg-[#0A0A0A] border-white/15 text-neutral-300'
                  }`}
                >
                  <Youtube className="w-3.5 h-3.5" />
                  <span>Option 2: YouTube / TMDB ID</span>
                </button>
              </div>
              <form onSubmit={handleCreateTrailer} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={trailerTitle}
                  onChange={(e) => setTrailerTitle(e.target.value)}
                  placeholder="Legal Trailer Title (e.g. Lagos Heist — Official Trailer)"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                {trailerSourceMode === 'upload' ? (
                  <div className="space-y-1.5 rounded-xl bg-[#0A0A0A] border border-white/15 p-2.5">
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span className="text-xs text-neutral-300 truncate">
                        {trailerUploadName || 'Upload MP4/WebM trailer to Cloudinary'}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-[#E50914] text-white text-[11px] font-bold shrink-0">
                        Upload Video
                      </span>
                      <input
                        type="file"
                        accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v"
                        onChange={handleTrailerVideoSelect}
                        className="hidden"
                      />
                    </label>
                    {trailerUploadProgress !== null && (
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                          <div
                            className="h-full bg-[#E50914] transition-all"
                            style={{ width: `${trailerUploadProgress}%` }}
                          />
                        </div>
                        <span className="text-[11px] text-neutral-300 tabular-nums">
                          {trailerUploadProgress}%
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={trailerYtUrl}
                        onChange={(e) => setTrailerYtUrl(e.target.value)}
                        placeholder="YouTube Link"
                        className="min-h-[44px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                      />
                      <input
                        type="text"
                        value={trailerTmdbId}
                        onChange={(e) => setTrailerTmdbId(e.target.value)}
                        placeholder="or TMDB ID"
                        className="min-h-[44px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                      />
                    </div>
                    {detectedTrailerYt.videoId && (
                      <p className="text-xs font-semibold text-emerald-400">
                        YouTube ID detected: {detectedTrailerYt.videoId}
                      </p>
                    )}
                  </div>
                )}
                <select
                  value={trailerLegalSource}
                  onChange={(e) => setTrailerLegalSource(e.target.value)}
                  aria-label="FunZone Legal Source"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                >
                  {LEGAL_FUNZONE_SOURCES.map((src) => (
                    <option key={src} value={src}>
                      {src}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={trailerCategory}
                    onChange={(e) =>
                      setTrailerCategory(e.target.value as Exclude<CategoryKey, 'All'>)
                    }
                    className="min-h-[44px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-xs text-white"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    value={trailerYear}
                    onChange={(e) => setTrailerYear(e.target.value)}
                    placeholder="Release Year"
                    className="min-h-[44px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                  />
                </div>
                <input
                  type="text"
                  value={trailerDesc}
                  onChange={(e) => setTrailerDesc(e.target.value)}
                  placeholder="Short trailer description (optional)"
                  className="sm:col-span-2 min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 min-h-[44px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-sm font-semibold"
                >
                  Publish Legal Trailer to FunZone
                </button>
              </form>
            </section>

            <section className="space-y-2.5">
              <h2 className="font-display text-base font-bold text-white">
                FunZone Trailers ({trailers.length})
              </h2>
              {trailers.map((trl) => (
                <div
                  key={trl.id}
                  className="rounded-2xl bg-[#141414] border border-white/10 p-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={trl.posterUrl}
                      alt={trl.title}
                      referrerPolicy="no-referrer"
                      className="w-20 h-12 rounded-lg object-cover shrink-0 bg-neutral-900"
                    />
                    <div className="min-w-0">
                      <p className="font-display text-sm font-bold text-white truncate">
                        {trl.title}
                      </p>
                      <p className="text-[11px] text-neutral-400 truncate">
                        {trl.legalSource || trl.category} · {trl.year} ·{' '}
                        {trl.videoType === 'upload' ? 'Uploaded MP4' : `YouTube: ${trl.youtubeId}`}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteTrailer(trl)}
                    className="min-h-[36px] px-3 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-400 text-xs font-semibold inline-flex items-center gap-1 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              ))}
            </section>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 6: REQUESTS & FEEDBACK                                       */}
        {/* ================================================================ */}
        {activeTab === 'requests' && (
          <div className="space-y-5">
            <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3">
              <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
                <Send className="w-4 h-4 text-[#E50914]" />
                <span>Movie &amp; Series Requests ({requests.length})</span>
              </h2>
              {requests.length === 0 ? (
                <p className="text-xs text-neutral-400">
                  No viewer requests yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {requests.map((reqItem) => (
                    <div
                      key={reqItem.id}
                      className="rounded-xl bg-[#0A0A0A] border border-white/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-display text-sm font-bold text-white">
                            {reqItem.title}
                          </span>
                          {reqItem.type && (
                            <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-bold uppercase text-neutral-300">
                              {reqItem.type}
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              reqItem.status === 'fulfilled'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {reqItem.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-neutral-400 mt-0.5">
                          Requested by {reqItem.requesterName} ·{' '}
                          {new Date(reqItem.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            handleRequestStatus(
                              reqItem,
                              reqItem.status === 'fulfilled' ? 'pending' : 'fulfilled'
                            )
                          }
                          className="min-h-[34px] px-3 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 text-xs font-semibold"
                        >
                          {reqItem.status === 'fulfilled' ? 'Reopen' : 'Mark Fulfilled'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteRequest(reqItem.id)}
                          className="min-h-[34px] px-2.5 rounded-lg bg-red-500/15 text-red-400 text-xs font-semibold"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3">
              <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#E50914]" />
                <span>User Feedback ({feedback.length})</span>
              </h2>
              {feedback.length === 0 ? (
                <p className="text-xs text-neutral-400">
                  No user feedback messages submitted yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {feedback.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl bg-[#0A0A0A] border border-white/10 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-white">
                            {item.authorName}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-semibold text-neutral-300 uppercase">
                            {item.category}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              item.status === 'reviewed'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-amber-500/20 text-amber-300'
                            }`}
                          >
                            {item.status}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              handleFeedbackStatus(
                                item,
                                item.status === 'reviewed' ? 'open' : 'reviewed'
                              )
                            }
                            className="min-h-[30px] px-2.5 rounded-lg bg-emerald-600/20 text-emerald-300 text-[11px] font-semibold"
                          >
                            {item.status === 'reviewed' ? 'Reopen' : 'Mark Reviewed'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteFeedback(item.id)}
                            className="min-h-[30px] px-2.5 rounded-lg bg-red-500/15 text-red-400 text-[11px] font-semibold"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                      <p className="text-xs sm:text-sm text-neutral-200 leading-relaxed">
                        {item.message}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 7: REPORTS                                                   */}
        {/* ================================================================ */}
        {activeTab === 'reports' && (
          <section
            data-testid="admin-reports-tab"
            className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3"
          >
            <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
              <Flag className="w-4 h-4 text-[#E50914]" />
              <span>Viewer Issue Reports ({reports.length})</span>
            </h2>
            {reports.length === 0 ? (
              <p className="text-xs text-neutral-400">No reports submitted yet.</p>
            ) : (
              <div className="space-y-2.5">
                {reports.map((rep) => (
                  <div
                    key={rep.id}
                    className="rounded-xl bg-[#0A0A0A] border border-white/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-display text-sm font-bold text-white">
                          {rep.title}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-bold uppercase text-neutral-300">
                          {rep.reason}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            rep.status === 'fixed'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-[#E50914]/20 text-[#ff6b72]'
                          }`}
                        >
                          {rep.status}
                        </span>
                      </div>
                      {rep.message && (
                        <p className="text-xs text-neutral-300">{rep.message}</p>
                      )}
                      <p className="text-[11px] text-neutral-500">
                        {rep.contentType.toUpperCase()} · {new Date(rep.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          handleReportStatus(
                            rep,
                            rep.status === 'fixed' ? 'new' : 'fixed'
                          )
                        }
                        className="min-h-[36px] px-3 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 text-xs font-semibold"
                      >
                        {rep.status === 'fixed' ? 'Reopen' : 'Mark as Fixed'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteReport(rep.id)}
                        className="min-h-[36px] px-2.5 rounded-lg bg-red-500/15 text-red-400 text-xs font-semibold"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ================================================================ */}
        {/* TAB 8: MESSAGES                                                  */}
        {/* ================================================================ */}
        {activeTab === 'messages' && (
          <section
            data-testid="admin-messages-tab"
            className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3"
          >
            <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#E50914]" />
              <span>Contact Us Messages ({messages.length})</span>
            </h2>
            {messages.length === 0 ? (
              <p className="text-xs text-neutral-400">No contact messages yet.</p>
            ) : (
              <div className="space-y-2.5">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className="rounded-xl bg-[#0A0A0A] border border-white/10 p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="min-w-0">
                        <span className="text-sm font-bold text-white">{msg.name}</span>
                        <span className="text-xs text-neutral-400 ml-2">{msg.email}</span>
                        <span
                          className={`ml-2 px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            msg.read
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {msg.read ? 'Read' : 'Unread'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleMessageRead(msg, !msg.read)}
                          className="min-h-[34px] px-3 rounded-lg bg-emerald-600/20 text-emerald-300 text-xs font-semibold"
                        >
                          {msg.read ? 'Mark Unread' : 'Mark as Read'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMessage(msg.id)}
                          className="min-h-[34px] px-2.5 rounded-lg bg-red-500/15 text-red-400 text-xs font-semibold"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                    <p className="text-xs sm:text-sm text-neutral-200 leading-relaxed">
                      {msg.message}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ================================================================ */}
        {/* TAB 9: LOCAL BUSINESS ADS (Pre-Roll, Feed & Hero)                */}
        {/* ================================================================ */}
        {activeTab === 'ads' && (
          <div className="space-y-5">
            <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3.5">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-white">
                  Local Business Ads (Pre-Roll, Home Feed &amp; Hero Banner)
                </h2>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Plays automatically before Movie or Series playback (7 sec skip countdown) and can appear on Home Feed or Hero Banner.
                </p>
              </div>

              <form onSubmit={handleCreateLocalAd} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={adBusiness}
                  onChange={(e) => setAdBusiness(e.target.value)}
                  placeholder="Business Name (e.g. Mama Mboga Shop)"
                  data-testid="local-ad-business-input"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                <input
                  type="text"
                  value={adPhone}
                  onChange={(e) => setAdPhone(e.target.value)}
                  placeholder="Phone / WhatsApp (+254... or +255...)"
                  data-testid="local-ad-phone-input"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                <select
                  value={adLinkType}
                  onChange={(e) => setAdLinkType(e.target.value as LocalAdLinkType)}
                  aria-label="Action Link Type"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                >
                  <option value="whatsapp">WhatsApp Chat Link</option>
                  <option value="phone">Direct Phone Call</option>
                  <option value="website">Website URL</option>
                </select>
                <input
                  type="text"
                  value={adLink}
                  onChange={(e) => setAdLink(e.target.value)}
                  placeholder="Website URL (https://...) or leave blank for WhatsApp/Phone"
                  data-testid="local-ad-link-input"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                <input
                  type="text"
                  value={adTagline}
                  onChange={(e) => setAdTagline(e.target.value)}
                  placeholder="Offer Tagline (e.g. Fresh groceries delivered in 20 mins)"
                  className="sm:col-span-2 min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />

                {/* Video Ad Uploader OR URL */}
                <div className="space-y-2 rounded-xl bg-[#0A0A0A] border border-white/15 p-3">
                  <label className="min-h-[44px] px-3 rounded-lg border border-dashed border-white/25 hover:border-[#E50914] flex items-center justify-center gap-2 text-xs font-semibold text-neutral-200 cursor-pointer">
                    <Upload className="w-4 h-4 text-[#E50914]" />
                    <span className="truncate">
                      {adVideoLabel
                        ? adVideoDuration
                          ? `${adVideoLabel} (${formatAdCountdown(adVideoDuration)})`
                          : adVideoLabel
                        : 'Upload Video Ad (30s MAX · 5MB MAX)'}
                    </span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime,video/x-m4v"
                      onChange={handleLocalAdVideoFile}
                      data-testid="local-ad-video-input"
                      className="sr-only"
                    />
                  </label>
                  <input
                    type="url"
                    value={adVideoUrl}
                    onChange={(e) => setAdVideoUrl(e.target.value)}
                    placeholder="Or paste MP4/WebM Ad Video URL"
                    className="w-full min-h-[40px] px-3 rounded-lg bg-[#141414] border border-white/10 text-xs text-white"
                  />
                  {adVideoProgress !== null && (
                    <div className="space-y-1">
                      <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-[#E50914] transition-all"
                          style={{ width: `${adVideoProgress}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-neutral-400 tabular-nums">
                        {adVideoProgress === 100
                          ? 'Video Ad Ready ✓'
                          : `Uploading video... ${adVideoProgress}%`}
                      </p>
                    </div>
                  )}
                </div>

                {/* Poster Image Uploader OR URL */}
                <div className="space-y-2 rounded-xl bg-[#0A0A0A] border border-white/15 p-3">
                  <label className="min-h-[44px] px-3 rounded-lg border border-dashed border-white/25 hover:border-[#E50914] flex items-center justify-center gap-2 text-xs font-semibold text-neutral-200 cursor-pointer">
                    <ImageIcon className="w-4 h-4 text-[#E50914]" />
                    <span className="truncate">
                      {adImageLabel || 'Upload Poster Image (500KB MAX)'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                      onChange={handleLocalAdImageFile}
                      data-testid="local-ad-image-input"
                      className="sr-only"
                    />
                  </label>
                  <input
                    type="url"
                    value={adImageUrl}
                    onChange={(e) => setAdImageUrl(e.target.value)}
                    placeholder="Or paste Ad Poster Image URL"
                    className="w-full min-h-[40px] px-3 rounded-lg bg-[#141414] border border-white/10 text-xs text-white"
                  />
                  {adImageProgress !== null && (
                    <div className="space-y-1">
                      <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-[#E50914] transition-all"
                          style={{ width: `${adImageProgress}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-neutral-400 tabular-nums">
                        {adImageProgress === 100
                          ? 'Poster Image Ready ✓'
                          : `Uploading poster... ${adImageProgress}%`}
                      </p>
                    </div>
                  )}
                </div>

                {/* Placement, Movie Scope, Pre-Roll, Frequency */}
                <select
                  value={adPosition}
                  onChange={(e) => setAdPosition(e.target.value as LocalAdPlacement)}
                  aria-label="Ad Position"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                >
                  <option value="both">Both: Pre-Roll + Home Feed</option>
                  <option value="preroll">Pre-Roll Before Movie Only</option>
                  <option value="feed">Home Feed Ad Only</option>
                </select>

                <select
                  value={adMovieScope}
                  onChange={(e) => setAdMovieScope(e.target.value as LocalAdMovieScope)}
                  aria-label="Which Movies"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                >
                  <option value="all">Pre-Roll on All Movies</option>
                  <option value="selected">Selected Movies Only</option>
                  <option value="off">Pre-Roll Movies OFF</option>
                </select>

                {adMovieScope === 'selected' && movies.length > 0 && (
                  <div className="sm:col-span-2 rounded-xl bg-[#0A0A0A] border border-white/15 p-3 space-y-2">
                    <span className="text-xs font-bold text-neutral-300 block">
                      Select Movies for Pre-Roll:
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-40 overflow-y-auto">
                      {movies.map((m) => {
                        const checked = adSelectedMovieIds.includes(m.id);
                        return (
                          <label
                            key={m.id}
                            className="flex items-center gap-2 text-xs text-neutral-200 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setAdSelectedMovieIds((prev) =>
                                  checked
                                    ? prev.filter((id) => id !== m.id)
                                    : [...prev, m.id]
                                )
                              }
                              className="accent-[#E50914] w-4 h-4"
                            />
                            <span className="truncate">{m.title}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                <select
                  value={adFrequency}
                  onChange={(e) => setAdFrequency(e.target.value as LocalAdFrequency)}
                  aria-label="Ad Frequency"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                >
                  <option value="every">Show Frequency: Every Movie</option>
                  <option value="hourly">Once Per Hour</option>
                  <option value="daily">Once Per Day</option>
                </select>

                <label className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 flex items-center justify-between text-sm text-white cursor-pointer">
                  <span>Pre-Roll Active</span>
                  <input
                    type="checkbox"
                    checked={adPreRollEnabled}
                    onChange={(e) => setAdPreRollEnabled(e.target.checked)}
                    className="accent-[#E50914] w-4 h-4"
                  />
                </label>

                <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                  <input
                    type="number"
                    min={1}
                    value={adDurationDays}
                    onChange={(e) => setAdDurationDays(e.target.value)}
                    placeholder="Days (e.g. 30)"
                    aria-label="Campaign Duration Days"
                    className="min-h-[42px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-xs text-white"
                  />
                  <input
                    type="date"
                    value={adStartDate}
                    onChange={(e) => setAdStartDate(e.target.value)}
                    aria-label="Start Date"
                    className="min-h-[42px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-xs text-white"
                  />
                  <input
                    type="date"
                    value={adEndDate}
                    onChange={(e) => setAdEndDate(e.target.value)}
                    aria-label="End Date"
                    className="min-h-[42px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-xs text-white"
                  />
                </div>

                {adFormError && (
                  <p
                    data-testid="local-ad-error"
                    className="sm:col-span-2 text-xs font-semibold text-red-400"
                  >
                    {adFormError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={publishingAd || isAdMediaUploading || (!adVideoUrl && !adImageUrl)}
                  data-testid="local-ad-publish-btn"
                  className="sm:col-span-2 min-h-[46px] rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-60 text-white text-sm font-semibold"
                >
                  {publishingAd ? 'Publishing...' : 'Publish Local Ad'}
                </button>
              </form>

              {localAds.length > 0 && (
                <div className="pt-2 space-y-2">
                  {localAds.map((ad) => (
                    <div
                      key={ad.id}
                      data-testid={`local-ad-item-${ad.id}`}
                      className="rounded-xl bg-[#0A0A0A] border border-white/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">
                          {ad.businessName}
                        </p>
                        <p className="text-[11px] text-neutral-400 truncate">
                          {ad.position} · {ad.frequency || 'every'} ·{' '}
                          {ad.videoUrl
                            ? `${formatAdCountdown(ad.durationSeconds || 15)} Video`
                            : 'Poster Image'}{' '}
                          · {ad.linkUrl}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleLocalAd(ad)}
                          className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold ${
                            ad.active
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-neutral-800 text-neutral-400'
                          }`}
                        >
                          {ad.active ? 'Active' : 'Paused'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteLocalAd(ad.id)}
                          className="min-h-[34px] px-2.5 rounded-lg bg-red-500/15 text-red-400 text-xs font-semibold"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Code Export & API Status */}
            <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3">
              <h2 className="font-display text-base font-bold text-white">
                Integrations &amp; Source Export
              </h2>
              <p className="text-xs text-neutral-400">
                YouTube API:{' '}
                <strong className="text-white">
                  {ytConfigured || Boolean(vaultDraft.youtubeApiKey)
                    ? 'Active'
                    : 'Configure in Vault'}
                </strong>{' '}
                · TMDB API:{' '}
                <strong className="text-white">
                  {tmdbConfigured || Boolean(vaultDraft.tmdbApiKey)
                    ? 'Active'
                    : 'Configure in Vault'}
                </strong>
              </p>
              <button
                type="button"
                disabled={downloadingZip}
                onClick={handleDownloadAdminZip}
                className="min-h-[42px] px-4 rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <FileArchive className="w-4 h-4" />
                <span>
                  {downloadingZip ? 'Packaging ZIP...' : 'Download Full App Code (.zip)'}
                </span>
              </button>
            </section>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 10: MY APP DOCUMENTS / VAULT (ONLY TMDB KEY INPUT HERE)      */}
        {/* ================================================================ */}
        {activeTab === 'vault' && (
          <div className="space-y-4" data-testid="admin-vault-tab">
            <section className="rounded-2xl bg-[#141414] border border-[#E50914]/40 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Lock className="w-5 h-5 text-[#E50914]" />
                  <h2 className="font-display text-lg font-extrabold text-white">
                    MY APP DOCUMENTS / VAULT
                  </h2>
                </div>
                <button
                  type="button"
                  disabled={savingVault}
                  onClick={() =>
                    void persistVaultToServer(vaultDraft, 'All Vault keys saved.')
                  }
                  data-testid="vault-save-all-btn"
                  className="min-h-[40px] px-4 rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-60 text-white text-xs font-bold"
                >
                  {savingVault ? 'Saving...' : 'Save All'}
                </button>
              </div>

              <div
                data-testid="vault-privacy-note"
                className="rounded-xl bg-[#0A0A0A] border border-amber-500/30 px-3.5 py-2.5 text-xs font-semibold text-amber-300"
              >
                Keys are private. Never share. Only you can see this page.
              </div>

              <div className="space-y-3 pt-1">
                {VAULT_FIELDS.map((field) => {
                  const shown = Boolean(vaultVisible[field.key]);
                  const testResult = vaultTestStatus[field.key];
                  const isTesting = vaultTestingKey === field.key;
                  const val = String(vaultDraft[field.key] ?? '');

                  return (
                    <div
                      key={field.key}
                      data-testid={`vault-field-${field.key}`}
                      className="rounded-xl bg-[#0A0A0A] border border-white/10 p-3 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor={`vault-input-${field.key}`}
                          className="text-xs sm:text-sm font-bold text-white"
                        >
                          {field.label}
                        </label>
                        {testResult && (
                          <span
                            data-testid={`vault-test-status-${field.key}`}
                            className={`text-xs font-bold ${
                              testResult.ok ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            {testResult.ok ? '✅' : '❌'} {testResult.message}
                          </span>
                        )}
                      </div>

                      <input
                        id={`vault-input-${field.key}`}
                        type={shown ? 'text' : 'password'}
                        value={val}
                        onChange={(e) =>
                          setVaultDraft((prev) => ({
                            ...prev,
                            [field.key]: e.target.value,
                          }))
                        }
                        placeholder={field.placeholder}
                        autoComplete="off"
                        data-testid={`vault-input-${field.key}`}
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#141414] border border-white/15 focus:border-[#E50914] focus:outline-none text-sm text-white font-mono"
                      />

                      <div className="flex items-center flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleSaveVaultField(field)}
                          data-testid={`vault-save-${field.key}`}
                          className="min-h-[36px] px-3 rounded-lg bg-[#E50914] hover:bg-[#c80812] text-white text-xs font-bold"
                        >
                          {field.isPasswordField ? 'Change Password' : 'Save'}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setVaultVisible((prev) => ({
                              ...prev,
                              [field.key]: !prev[field.key],
                            }))
                          }
                          data-testid={`vault-toggle-${field.key}`}
                          className="min-h-[36px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-neutral-200 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          {shown ? (
                            <>
                              <EyeOff className="w-3.5 h-3.5" />
                              <span>Hide</span>
                            </>
                          ) : (
                            <>
                              <Eye className="w-3.5 h-3.5" />
                              <span>Show</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleCopyVaultField(field)}
                          disabled={!val}
                          data-testid={`vault-copy-${field.key}`}
                          className="min-h-[36px] px-3 rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-40 text-neutral-200 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          {vaultCopiedKey === field.key ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>

                        {field.testService && (
                          <button
                            type="button"
                            disabled={isTesting}
                            onClick={() => void handleTestVaultConnection(field)}
                            data-testid={`vault-test-${field.key}`}
                            className="min-h-[36px] px-3 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 disabled:opacity-50 text-emerald-300 text-xs font-bold"
                          >
                            {isTesting ? 'Testing...' : 'Test Connection'}
                          </button>
                        )}

                        {!field.isPasswordField && (
                          <button
                            type="button"
                            onClick={() => handleDeleteVaultField(field)}
                            data-testid={`vault-delete-${field.key}`}
                            className="min-h-[36px] px-2.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-400 text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>

                      {field.key === 'tmdbApiKey' && (() => {
                        const keyInfo = resolveTmdbKeyWithSource(val);
                        return (
                        <div className="pt-2 space-y-2 border-t border-white/10">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-neutral-300">
                              <span data-testid="vault-tmdb-saved-preview">
                                Current Saved Key:{' '}
                                <span className="font-mono text-white">
                                  {maskTmdbKey(keyInfo.key)}
                                </span>
                              </span>
                              <span data-testid="vault-tmdb-source-badge">
                                Source:{' '}
                                <span
                                  className={
                                    keyInfo.source === 'Vault'
                                      ? 'text-emerald-400 font-bold'
                                      : keyInfo.source === 'Env'
                                        ? 'text-amber-300 font-bold'
                                        : 'text-red-400 font-bold'
                                  }
                                >
                                  {keyInfo.source === 'Missing'
                                    ? 'Missing'
                                    : keyInfo.source}
                                </span>
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setShowVaultSql((p) => !p)}
                              className="text-[11px] font-semibold text-neutral-400 hover:text-white underline"
                            >
                              {showVaultSql ? 'Hide Supabase SQL' : 'Supabase vault_settings SQL'}
                            </button>
                          </div>

                          {testResult?.ok && testResult.testMovie && (
                            <div
                              data-testid="vault-tmdb-test-movie"
                              className="flex items-center gap-3 p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30"
                            >
                              {testResult.testMovie.posterUrl && (
                                <img
                                  src={testResult.testMovie.posterUrl}
                                  alt={testResult.testMovie.title}
                                  referrerPolicy="no-referrer"
                                  className="w-10 h-14 rounded object-cover shrink-0 border border-white/20"
                                />
                              )}
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-emerald-300 truncate">
                                  Test Movie: {testResult.testMovie.title}
                                </p>
                                {testResult.testMovie.year && (
                                  <p className="text-[11px] text-neutral-300">
                                    Trending #1 • {testResult.testMovie.year}
                                  </p>
                                )}
                              </div>
                            </div>
                          )}

                          {showVaultSql && (
                            <pre className="p-2.5 rounded-lg bg-[#141414] border border-white/10 text-[11px] text-neutral-300 overflow-x-auto select-all whitespace-pre-wrap">
                              {SUPABASE_VAULT_SETTINGS_SQL}
                            </pre>
                          )}
                        </div>
                        );
                      })()}
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB: LIVE VISITORS - WHO IS IN MY APP NOW                        */}
        {/* ================================================================ */}
        {activeTab === 'live' && (
          <LiveVisitorsPanel
            buildAuthHeaders={buildAuthHeaders}
            onFlashSuccess={flashSuccess}
            onFlashError={flashError}
          />
        )}
        </main>
      </div>
    </div>
  );
};

import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Check,
  CheckCircle2,
  Clapperboard,
  Copy,
  Database,
  Download,
  Eye,
  FileArchive,
  Film,
  Flag,
  Flame,
  Image as ImageIcon,
  Inbox,
  Layers,
  Loader2,
  Mail,
  Megaphone,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Star,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Video,
  Youtube,
} from 'lucide-react';
import {
  SUPABASE_ANALYTICS_SQL,
  buildAdminAnalyticsPayload,
} from '../utils/adminAnalytics';
import {
  MAX_LOCAL_AD_DURATION_SECONDS,
  formatAdCountdown,
  validateLocalAdDuration,
} from '../utils/adsEngine';
import { uploadToCloudinary } from '../utils/cloudinary';
import { isClassicItem } from '../utils/classicArchive';
import {
  getFallbackPosterForCategory,
  resolvePosterUrl,
} from '../utils/posterFallback';
import {
  deleteMovieFromSupabase,
  fetchAdminAnalyticsFromSupabase,
  fetchMoviesFromSupabase,
  insertMovieToSupabase,
} from '../utils/supabaseClient';
import { buildYouTubeWatchUrl, extractYouTubeVideoId } from '../utils/youtubeFilter';
import {
  LEGAL_FUNZONE_SOURCES,
  STREAMWILLY_GENRES,
  type AdminAnalyticsPayload,
  type AdminDashboardV2,
  type AdminStats,
  type AdminTrailer,
  type AgeRating,
  type AnalyticsPeriod,
  type CategoryKey,
  type ChannelRecord,
  type ContactMessageItem,
  type FeedbackEntry,
  type LocalAd,
  type MovieItem,
  type MovieRequestEntry,
  type ReportItem,
  type SeriesItem,
} from '../types/streamwilly';

type AdminTab =
  | 'dashboard'
  | 'movies'
  | 'series'
  | 'trailers'
  | 'requests'
  | 'reports'
  | 'messages'
  | 'ads';

const AGE_RATINGS: AgeRating[] = ['All Ages', 'PG', '13+', '18+'];

interface AdminViewProps {
  onExitAdmin: () => void;
  onCatalogMutated: () => void;
}

const CATEGORIES: Exclude<CategoryKey, 'All'>[] = [
  'Hollywood Action',
  'Nollywood',
  'Bollywood',
  'Kenyan Movies',
];

function formatCompactViews(views: number): string {
  if (views >= 1_000_000) return `${(views / 1_000_000).toFixed(1)}M`;
  if (views >= 1_000) return `${Math.round(views / 1_000)}k`;
  return String(views);
}

export const AdminView: React.FC<AdminViewProps> = ({
  onExitAdmin,
  onCatalogMutated,
}) => {

  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [dashboardV2, setDashboardV2] = useState<AdminDashboardV2 | null>(null);
  const [analytics, setAnalytics] = useState<AdminAnalyticsPayload | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [mostWatchedPeriod, setMostWatchedPeriod] = useState<AnalyticsPeriod>('week');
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
  const [refreshingClassic, setRefreshingClassic] = useState(false);
  const [classicSyncSummary, setClassicSyncSummary] = useState<string | null>(null);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Channel import
  const [channelInput, setChannelInput] = useState('');
  const [channelCategory, setChannelCategory] =
    useState<Exclude<CategoryKey, 'All'>>('Hollywood Action');
  const [importingChannel, setImportingChannel] = useState(false);

  // Hybrid Add Movie (Option 1: Upload MP4 + Poster to Cloudinary OR Option 2: YouTube Link / TMDB ID)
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
    useState<Exclude<CategoryKey, 'All'>>('Kenyan Movies');
  const [movieLegalSource, setMovieLegalSource] = useState<string>('auto');
  const [movieGenres, setMovieGenres] = useState<string[]>(['Action']);
  const [movieGenresCustomized, setMovieGenresCustomized] = useState(false);
  const [movieAgeRating, setMovieAgeRating] = useState<AgeRating>('13+');
  const [movieDescription, setMovieDescription] = useState('');
  const [movieTmdbPosterUrl, setMovieTmdbPosterUrl] = useState('');
  const [movieTmdbRating, setMovieTmdbRating] = useState<number | null>(null);
  const [movieTmdbYear, setMovieTmdbYear] = useState<number | null>(null);
  const [fetchingTmdb, setFetchingTmdb] = useState(false);
  const [addingMovie, setAddingMovie] = useState(false);

  // Hybrid Create Series (Option 1: Upload Ep1 OR Option 2: YouTube Link / TMDB ID)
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

  // Add Episode to Existing Series (Upload OR YouTube)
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

  // Add Official Trailer to FunZone (Option 1: Upload to "funzone" OR Option 2: YouTube / TMDB)
  const [trailerTitle, setTrailerTitle] = useState('');
  const [trailerSourceMode, setTrailerSourceMode] = useState<'youtube' | 'upload'>('youtube');
  const [trailerYtUrl, setTrailerYtUrl] = useState('');
  const [trailerTmdbId, setTrailerTmdbId] = useState('');
  const [trailerUploadedUrl, setTrailerUploadedUrl] = useState('');
  const [trailerUploadProgress, setTrailerUploadProgress] = useState<number | null>(null);
  const [trailerUploadName, setTrailerUploadName] = useState('');
  const [trailerCategory, setTrailerCategory] =
    useState<Exclude<CategoryKey, 'All'>>('Kenyan Movies');
  const [trailerLegalSource, setTrailerLegalSource] = useState<string>('Kenya / Indie');
  const [trailerYear, setTrailerYear] = useState('2025');
  const [trailerDesc, setTrailerDesc] = useState('');

  // Local Pre-Roll Video Ad state (15 sec MAX)
  const [adBusiness, setAdBusiness] = useState('');
  const [adLink, setAdLink] = useState('https://');
  const [adVideoUrl, setAdVideoUrl] = useState('');
  const [adVideoLabel, setAdVideoLabel] = useState('');
  const [adVideoDuration, setAdVideoDuration] = useState<number | null>(null);
  const [adUploadProgress, setAdUploadProgress] = useState<number | null>(null);
  const [adFormError, setAdFormError] = useState<string | null>(null);
  const [publishingAd, setPublishingAd] = useState(false);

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
    patch: Partial<Pick<MovieItem, 'approved' | 'frontPage' | 'isClassic'>>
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
      if (typeof patch.isClassic === 'boolean') {
        flashSuccess(
          patch.isClassic
            ? `Moved "${movie.title}" to Classic.`
            : `Restored "${movie.title}" to Home.`
        );
      }
      onCatalogMutated();
    } else {
      flashError(data.error || 'Update failed.');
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
      // Fall back to direct Supabase delete if backend endpoint is unavailable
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

    setFetchingTmdb(true);
    setMovieUploadError(null);
    try {
      const params = new URLSearchParams({ kind: 'movie' });
      if (cleanId) params.set('tmdbId', cleanId);
      if (cleanTitle) params.set('title', cleanTitle);

      const resp = await fetch(`/api/tmdb/lookup?${params.toString()}`, {
        credentials: 'include',
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data) {
        if (!opts?.silent) {
          flashError(data?.error || 'Could not reach TMDB lookup.');
        }
        return;
      }
      if (!data.configured) {
        if (!opts?.silent) {
          flashError(
            data.error || 'TMDB_API_KEY is missing in server Environment Variables.'
          );
        }
        return;
      }
      if (!data.found) {
        if (!opts?.silent) {
          flashError(`No TMDB match found for "${cleanId || cleanTitle}".`);
        }
        return;
      }

      if (data.title && (!movieTitle.trim() || Boolean(cleanId))) {
        setMovieTitle(data.title);
      }
      if (data.tmdbId && !cleanId) {
        setMovieTmdbId(String(data.tmdbId));
      }
      if (data.overview) {
        setMovieDescription(data.overview);
      }
      setMovieTmdbPosterUrl(resolvePosterUrl(data.posterUrl, movieCategory));
      setMovieTmdbRating(
        typeof data.rating === 'number' && data.rating > 0 ? data.rating : null
      );
      setMovieTmdbYear(
        typeof data.year === 'number' && data.year > 1900 ? data.year : null
      );
      if (Array.isArray(data.genres) && data.genres.length > 0 && !movieGenresCustomized) {
        setMovieGenres(data.genres);
      }
      if (!opts?.silent) {
        flashSuccess(
          `Loaded TMDB metadata for "${data.title || cleanTitle}"${data.posterUrl ? ' + poster' : ' (using fallback poster)'}.`
        );
      }
    } catch {
      if (!opts?.silent) {
        flashError('Could not connect to TMDB lookup service.');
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
    setMovieTmdbRating(null);
    setMovieTmdbYear(null);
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

    if (movieSourceMode === 'upload') {
      if (!movieTitle.trim()) {
        const msg = 'Please enter a Movie Title before uploading.';
        setMovieUploadError(msg);
        flashError(msg);
        return;
      }
      if (!movieUploadedUrl && !movieVideoFile) {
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
              videoType: 'upload',
              videoUrl: finalVideoUrl,
              video_url: finalVideoUrl,
              posterUrl: finalPosterUrl || movieTmdbPosterUrl || undefined,
              poster_url: finalPosterUrl || movieTmdbPosterUrl || undefined,
              description: movieDescription.trim() || undefined,
              rating: movieTmdbRating || undefined,
              year: movieTmdbYear || undefined,
              tmdbId: movieTmdbId.trim() || undefined,
              category: movieCategory,
              legalSource:
                movieLegalSource === 'auto' ? undefined : movieLegalSource,
              genres: movieGenres,
              useTmdbGenres: !movieGenresCustomized,
              ageRating: movieAgeRating,
              frontPage: true,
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
              const msg = data.error || 'Could not save uploaded movie to Supabase.';
              setErrorMessage(null);
              setMovieUploadError(msg);
              return;
            }
            setMovies((prev) => [data!.movie, ...prev]);
            if (data.createdTrailer) {
              setTrailers((prev) => [
                data!.createdTrailer,
                ...prev.filter((t) => t.id !== data!.createdTrailer.id),
              ]);
            }
            if (data.stats) setStats(data.stats);
            resetMovieFormFields();
            flashSuccess(
              data.createdTrailer
                ? `Uploaded "${data.movie.title}" to Supabase & auto-created FunZone trailer.`
                : `Uploaded "${data.movie.title}" to Cloudinary & saved to Supabase.`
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
            : 'Cloudinary upload failed. Please try again.';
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
    const cleanYt = movieYtUrl.trim();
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
            videoType: 'youtube',
            youtubeUrl: cleanYt,
            tmdbId: cleanTmdb,
            description: movieDescription.trim() || undefined,
            posterUrl: movieTmdbPosterUrl || undefined,
            rating: movieTmdbRating || undefined,
            year: movieTmdbYear || undefined,
            category: movieCategory,
            legalSource: movieLegalSource === 'auto' ? undefined : movieLegalSource,
            genres: movieGenres,
            useTmdbGenres: !movieGenresCustomized,
            ageRating: movieAgeRating,
            frontPage: true,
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
            const msg = data.error || 'Could not save movie to Supabase.';
            setErrorMessage(null);
            setMovieUploadError(msg);
            return;
          }
          setMovies((prev) => [data!.movie, ...prev]);
          if (data.createdTrailer) {
            setTrailers((prev) => [
              data!.createdTrailer,
              ...prev.filter((t) => t.id !== data!.createdTrailer.id),
            ]);
          }
          if (data.stats) setStats(data.stats);
          resetMovieFormFields();
          flashSuccess(
            data.createdTrailer
              ? `Published "${data.movie.title}" to Supabase & created FunZone trailer!`
              : `Published "${data.movie.title}" to Supabase!`
          );
          onCatalogMutated();
          return;
        }
      } catch {
        // Fall through to direct browser Supabase insert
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
        flashSuccess(`Published "${sbRes.movie.title}" to Supabase!`);
        onCatalogMutated();
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Could not connect to Supabase to save movie.';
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
      const resp = await fetch('/api/admin/series', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify({
          title: seriesTitle,
          videoType: seriesSourceMode === 'upload' && seriesUploadedUrl ? 'upload' : 'youtube',
          videoUrl: seriesSourceMode === 'upload' ? seriesUploadedUrl : undefined,
          youtubeUrl: seriesYtUrl,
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

  const handleSeriesToggle = async (
    ser: SeriesItem,
    patch: Partial<Pick<SeriesItem, 'approved' | 'frontPage' | 'isClassic'>>
  ) => {
    const resp = await fetch(`/api/admin/series/${encodeURIComponent(ser.id)}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders(true),
      body: JSON.stringify(patch),
    });
    const data = await resp.json().catch(() => null);
    if (resp.ok && data?.series) {
      setSeries((prev) => prev.map((s) => (s.id === ser.id ? data.series : s)));
      if (data.stats) setStats(data.stats);
      if (typeof patch.isClassic === 'boolean') {
        flashSuccess(
          patch.isClassic
            ? `Moved "${ser.title}" to Classic.`
            : `Restored "${ser.title}" to Home.`
        );
      }
      onCatalogMutated();
    } else {
      flashError(data?.error || 'Could not update series.');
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
          youtubeUrl: epYtUrl,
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
    const resp = await fetch('/api/admin/trailers', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(true),
      body: JSON.stringify({
        title: trailerTitle,
        videoType:
          trailerSourceMode === 'upload' && trailerUploadedUrl ? 'upload' : 'youtube',
        videoUrl: trailerSourceMode === 'upload' ? trailerUploadedUrl : undefined,
        youtubeUrl: trailerYtUrl,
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

  const uploadLocalAdVideoFile = useCallback(
    async (file: File, onProgress: (pct: number) => void): Promise<string> => {
      try {
        return await uploadToCloudinary(file, {
          resourceType: 'video',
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
          xhr.onerror = () => reject(new Error('Network error uploading ad video.'));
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

  const handleLocalAdFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAdFormError(null);
    setAdVideoUrl('');
    setAdVideoDuration(null);
    setAdVideoLabel(file.name);

    try {
      const rawDuration = await readVideoDurationSeconds(file);
      const check = validateLocalAdDuration(rawDuration);
      if (!check.valid) {
        const msg = check.error || 'Video must be 15 sec or less';
        setAdFormError(msg);
        setAdVideoLabel('');
        setAdUploadProgress(null);
        flashError(msg);
        e.target.value = '';
        return;
      }

      setAdVideoDuration(check.durationSeconds);
      setAdUploadProgress(1);
      const uploadedUrl = await uploadLocalAdVideoFile(file, setAdUploadProgress);
      setAdVideoUrl(uploadedUrl);
      flashSuccess(`Ad video "${file.name}" (${check.durationSeconds}s) ready!`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not upload local ad video.';
      setAdFormError(msg);
      setAdUploadProgress(null);
      flashError(msg);
    }
  };

  const handleCreateLocalAd = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdFormError(null);

    const durCheck = validateLocalAdDuration(adVideoDuration);
    if (!adVideoUrl || !durCheck.valid) {
      const msg =
        adVideoDuration && adVideoDuration > MAX_LOCAL_AD_DURATION_SECONDS
          ? 'Video must be 15 sec or less'
          : durCheck.error || 'Please upload a valid ad video (15 sec or less).';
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
          linkUrl: adLink.trim(),
          videoUrl: adVideoUrl,
          durationSeconds: durCheck.durationSeconds,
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
      setAdLink('https://');
      setAdVideoUrl('');
      setAdVideoLabel('');
      setAdVideoDuration(null);
      setAdUploadProgress(null);
      flashSuccess('Local video ad published.');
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

  const handleRefreshClassicCatalog = async () => {
    setRefreshingClassic(true);
    setErrorMessage(null);
    try {
      const resp = await fetch('/api/admin/classic/refresh', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(true),
      });
      const data = await resp.json().catch(() => null);
      if (!resp.ok || !data?.ok) {
        flashError(data?.error || 'Could not refresh Classic catalog.');
        return;
      }
      const summary = `${Number(data.colorCount || 0).toLocaleString()} Color · ${Number(data.bwCount || 0).toLocaleString()} Black & White · ${Number(data.seriesCount || 0).toLocaleString()} Series`;
      setClassicSyncSummary(summary);
      flashSuccess(`Refreshed Classic (${summary})`);
      onCatalogMutated();
    } catch {
      flashError('Network error refreshing Classic catalog.');
    } finally {
      setRefreshingClassic(false);
    }
  };

  const openInboxCount =
    requests.filter((r) => r.status === 'pending').length +
    feedback.filter((f) => f.status === 'open').length;
  const newReportsCount = reports.filter((r) => r.status === 'new').length;
  const unreadMessagesCount = messages.filter((m) => !m.read).length;

  return (
    <div className="min-h-screen bg-[#0A0A0A] pb-28 md:pb-24">
      <div className="w-full max-w-5xl mx-auto px-4 pt-4 space-y-5">
        {/* Top Header */}
        <header className="rounded-2xl bg-[#141414] border border-white/10 px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onExitAdmin}
              aria-label="Exit Admin Panel"
              className="min-h-[40px] min-w-[40px] -ml-1 rounded-xl hover:bg-white/10 flex items-center justify-center text-neutral-300 shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-6 rounded-md bg-[#E50914] text-white text-[11px] flex items-center justify-center shrink-0">
                ▶
              </span>
              <span className="font-display text-lg sm:text-xl font-extrabold text-white tracking-tight whitespace-nowrap">
                Stream<span className="text-[#E50914]">Willy</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex px-2.5 py-1 rounded-lg border border-[#E50914]/60 bg-[#E50914]/15 text-[#ff6b72] text-[10px] font-bold uppercase tracking-wider items-center gap-1 whitespace-nowrap">
              <ShieldAlert className="w-3 h-3" />
              <span>ADMIN ONLY</span>
            </span>
          </div>
        </header>

        <div className="flex items-center justify-between gap-2">
          <p className="text-xs sm:text-sm font-medium text-neutral-300 truncate">
            Admin Dashboard <span className="text-[#ff6b72]">· V2 Analytics, Catalog &amp; Moderation</span>
          </p>
        </div>

        {statusMessage && (
          <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-4 py-2.5 text-xs font-medium text-emerald-300">
            {statusMessage}
          </div>
        )}
        {errorMessage && (
          <div className="rounded-xl bg-red-500/15 border border-red-500/30 px-4 py-2.5 text-xs font-medium text-red-300">
            {errorMessage}
          </div>
        )}

        {activeTab === 'dashboard' && (
          <div className="space-y-5">
            {/* Classic Sync Control */}
            <section
              data-testid="admin-classic-sync-card"
              className="rounded-2xl bg-[#141414] border border-white/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Film className="w-4 h-4 text-[#E50914]" />
                  <h2 className="font-display text-sm sm:text-base font-bold text-white">
                    Classic · Cinema Collection
                  </h2>
                </div>
                <p className="text-xs text-neutral-400">
                  {classicSyncSummary
                    ? `Synced: ${classicSyncSummary}`
                    : 'Classic includes 1,000+ Color Movies, 100+ Black & White Legends, and Classic Series.'}
                </p>
              </div>
              <button
                type="button"
                disabled={refreshingClassic}
                onClick={() => void handleRefreshClassicCatalog()}
                data-testid="admin-refresh-classic-btn"
                className="min-h-[42px] px-4 rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
              >
                <RefreshCw
                  className={`w-4 h-4 ${refreshingClassic ? 'animate-spin' : ''}`}
                />
                <span>{refreshingClassic ? 'Refreshing Classic...' : 'Refresh Classic'}</span>
              </button>
            </section>

            {/* TOP 4 ANALYTICS CARDS (Above Add YouTube Channel ID & Manage Movies) */}
            <section
              data-testid="admin-top-analytics"
              className="space-y-3.5"
            >
              {/* Cards 1 & 3: Total Users + Total Views */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div
                  data-testid="analytics-total-users-card"
                  className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-neutral-400 uppercase tracking-wider">
                      Total Users
                    </span>
                    <span className="w-9 h-9 rounded-xl bg-[#E50914]/15 border border-[#E50914]/30 flex items-center justify-center text-[#E50914]">
                      <Users className="w-4 h-4" />
                    </span>
                  </div>
                  <p className="font-display text-3xl font-extrabold text-white tabular-nums">
                    {analyticsLoading && !analytics
                      ? '...'
                      : (analytics?.totalUsers ?? dashboardV2?.totalUsers ?? 0).toLocaleString()}
                  </p>
                  <p className="text-xs font-semibold text-[#E50914] tabular-nums">
                    + {analytics?.newUsersToday ?? 0} New Users Today
                  </p>
                </div>

                <div
                  data-testid="analytics-total-views-card"
                  className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-neutral-400 uppercase tracking-wider">
                      Total Views
                    </span>
                    <span className="w-9 h-9 rounded-xl bg-[#E50914]/15 border border-[#E50914]/30 flex items-center justify-center text-[#E50914]">
                      <Eye className="w-4 h-4" />
                    </span>
                  </div>
                  <p className="font-display text-3xl font-extrabold text-white tabular-nums">
                    {analyticsLoading && !analytics
                      ? '...'
                      : (analytics?.totalViews ?? 0).toLocaleString()}
                  </p>
                  <p className="text-xs text-neutral-400">
                    Across Movies, Series &amp; Trailers
                  </p>
                </div>
              </div>

              {/* Cards 2 & 4: New Guests This Week (10 newest) & Most Watched This Week (Top 5 + Period Tabs) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                {/* Card 2: New Guests This Week */}
                <div
                  data-testid="analytics-new-guests-card"
                  className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <UserPlus className="w-4 h-4 text-[#E50914]" />
                      <h2 className="font-display text-sm sm:text-base font-bold text-white">
                        New Guests This Week
                      </h2>
                    </div>
                    <span className="text-[11px] font-semibold text-neutral-400">
                      Latest 10
                    </span>
                  </div>

                  {!analytics || analytics.newestGuests.length === 0 ? (
                    <div className="rounded-xl bg-[#0A0A0A] border border-white/10 p-4 text-center text-xs text-neutral-400">
                      No signed-up users yet. New signups appear here automatically.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                      {analytics.newestGuests.map((guest) => (
                        <div
                          key={`${guest.id}-${guest.email}`}
                          className="rounded-xl bg-[#0A0A0A] border border-white/10 px-3 py-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold text-white truncate">
                              {guest.name}
                            </p>
                            <p className="text-[11px] text-neutral-400 truncate">
                              {guest.email}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-[11px] font-semibold text-white">
                              {guest.dateJoined}
                            </p>
                            <p className="text-[10px] font-semibold text-[#E50914]">
                              {guest.timeAgo}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Card 4: Most Watched This Week (Top 5 + Filter Tabs) */}
                <div
                  data-testid="analytics-most-watched-card"
                  className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Flame className="w-4 h-4 text-[#E50914]" />
                      <h2 className="font-display text-sm sm:text-base font-bold text-white">
                        Most Watched This Week
                      </h2>
                    </div>

                    <div
                      role="tablist"
                      aria-label="Most watched time period"
                      className="flex items-center gap-1 bg-[#0A0A0A] border border-white/10 rounded-xl p-0.5"
                    >
                      {(
                        [
                          { id: 'week', label: 'This Week' },
                          { id: 'month', label: 'This Month' },
                          { id: 'all', label: 'All Time' },
                        ] as const
                      ).map((tab) => {
                        const active = mostWatchedPeriod === tab.id;
                        return (
                          <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            data-testid={`most-watched-tab-${tab.id}`}
                            onClick={() => setMostWatchedPeriod(tab.id)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-[#E50914] text-white'
                                : 'text-neutral-400 hover:text-white'
                            }`}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {(() => {
                    const list = analytics?.mostWatched?.[mostWatchedPeriod] || [];
                    if (list.length === 0) {
                      return (
                        <div className="rounded-xl bg-[#0A0A0A] border border-white/10 p-4 text-center text-xs text-neutral-400">
                          No tracked views in this period yet. Play a movie, series, or trailer to track views.
                        </div>
                      );
                    }
                    return (
                      <div className="space-y-2">
                        {list.map((item, idx) => (
                          <div
                            key={`${mostWatchedPeriod}-${item.movieId}`}
                            className="rounded-xl bg-[#0A0A0A] border border-white/10 p-2.5 flex items-center gap-3"
                          >
                            <span className="w-6 text-center font-display text-sm font-extrabold text-[#E50914] tabular-nums shrink-0">
                              #{idx + 1}
                            </span>
                            <img
                              src={resolvePosterUrl(item.posterUrl, item.category)}
                              alt={item.title}
                              referrerPolicy="no-referrer"
                              onError={(ev) => {
                                const fb = getFallbackPosterForCategory(item.category);
                                if (ev.currentTarget.getAttribute('src') !== fb) {
                                  ev.currentTarget.src = fb;
                                }
                              }}
                              className="w-10 h-14 rounded-lg object-cover shrink-0 bg-neutral-900"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs sm:text-sm font-bold text-white truncate">
                                {item.title}
                              </p>
                              <p className="text-[11px] text-neutral-400 truncate">
                                {item.category}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-xs sm:text-sm font-extrabold text-white tabular-nums">
                                {item.viewsCount.toLocaleString()}
                              </p>
                              <p className="text-[10px] text-neutral-400">
                                {item.viewsCount === 1 ? 'view' : 'views'}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Optional Supabase SQL setup helper shown only if profiles/views tables are missing */}
              {(analytics?.supabaseTablesMissing?.profiles ||
                analytics?.supabaseTablesMissing?.views) && (
                <div className="rounded-2xl bg-[#141414] border border-[#E50914]/35 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs text-neutral-200">
                      <Database className="w-4 h-4 text-[#E50914] shrink-0" />
                      <span>
                        Run the SQL in Supabase SQL Editor to sync live{' '}
                        <strong className="text-white">profiles</strong> &amp;{' '}
                        <strong className="text-white">views</strong> tables across deploys.
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowSqlHelper((prev) => !prev)}
                        className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white"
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
                        className="px-3 py-1.5 rounded-lg bg-[#E50914] hover:bg-[#c80812] text-xs font-bold text-white inline-flex items-center gap-1.5"
                      >
                        {copiedSql ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy SQL</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                  {showSqlHelper && (
                    <pre className="p-3 rounded-xl bg-[#0A0A0A] border border-white/10 text-[11px] text-neutral-300 overflow-x-auto leading-relaxed">
                      {setupSql}
                    </pre>
                  )}
                </div>
              )}
            </section>

            {stats && (
              <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
                <div className="rounded-2xl bg-[#141414] border border-white/10 p-3 sm:p-4 space-y-1.5">
                  <Film className="w-5 h-5 text-[#E50914]" />
                  <p className="text-[11px] sm:text-xs text-neutral-400">Movies &amp; Series</p>
                  <p className="font-display text-xl sm:text-3xl font-extrabold text-white tabular-nums">
                    {stats.totalMovies + stats.totalSeries}
                  </p>
                  <p className="text-[10px] sm:text-[11px] text-emerald-400 tabular-nums">
                    {stats.totalTrailers} Trailers
                  </p>
                </div>

                <div className="rounded-2xl bg-[#141414] border border-white/10 p-3 sm:p-4 space-y-1.5">
                  <Eye className="w-5 h-5 text-[#E50914]" />
                  <p className="text-[11px] sm:text-xs text-neutral-400">Total Views</p>
                  <p className="font-display text-xl sm:text-3xl font-extrabold text-white tabular-nums">
                    {formatCompactViews(stats.totalViews)}
                  </p>
                  <p className="text-[10px] sm:text-[11px] text-emerald-400 tabular-nums">
                    {stats.subscribersCount} Subs
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('requests')}
                  className="rounded-2xl bg-[#141414] hover:bg-[#1a1a1d] border border-white/10 p-3 sm:p-4 space-y-1.5 text-left"
                >
                  <Inbox className="w-5 h-5 text-[#E50914]" />
                  <p className="text-[11px] sm:text-xs text-neutral-400">Requests &amp; Feedback</p>
                  <p className="font-display text-xl sm:text-3xl font-extrabold text-white tabular-nums">
                    {stats.totalRequests + stats.totalFeedback}
                  </p>
                  <p className="text-[10px] sm:text-[11px] text-amber-400 tabular-nums">
                    {openInboxCount} awaiting review
                  </p>
                </button>
              </div>
            )}

            {/* Admin V2 Live Overview Metrics + 7-Day Downloads Chart */}
            {dashboardV2 && (
              <div
                data-testid="admin-v2-dashboard"
                className="space-y-4"
              >
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="rounded-2xl bg-[#141414] border border-white/10 p-3.5 space-y-1">
                    <div className="flex items-center justify-between text-neutral-400 text-xs">
                      <span>Total Users</span>
                      <Users className="w-4 h-4 text-[#E50914]" />
                    </div>
                    <p className="font-display text-2xl font-extrabold text-white tabular-nums">
                      {dashboardV2.totalUsers}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-[#141414] border border-white/10 p-3.5 space-y-1">
                    <div className="flex items-center justify-between text-neutral-400 text-xs">
                      <span>Total Episodes</span>
                      <Clapperboard className="w-4 h-4 text-[#E50914]" />
                    </div>
                    <p className="font-display text-2xl font-extrabold text-white tabular-nums">
                      {dashboardV2.totalEpisodes}
                    </p>
                  </div>

                  <div className="rounded-2xl bg-[#141414] border border-white/10 p-3.5 space-y-1">
                    <div className="flex items-center justify-between text-neutral-400 text-xs">
                      <span>Total Downloads</span>
                      <Download className="w-4 h-4 text-[#E50914]" />
                    </div>
                    <p className="font-display text-2xl font-extrabold text-white tabular-nums">
                      {dashboardV2.totalDownloads}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveTab('reports')}
                    className="rounded-2xl bg-[#141414] hover:bg-[#1a1a1d] border border-white/10 p-3.5 space-y-1 text-left"
                  >
                    <div className="flex items-center justify-between text-neutral-400 text-xs">
                      <span>Reports / Inbox</span>
                      <Flag className="w-4 h-4 text-[#E50914]" />
                    </div>
                    <p className="font-display text-2xl font-extrabold text-white tabular-nums">
                      {dashboardV2.newReportsCount + dashboardV2.unreadMessagesCount}
                    </p>
                  </button>
                </div>

                {/* Downloads Last 7 Days CSS Bar Chart */}
                <div className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm sm:text-base font-bold text-white flex items-center gap-2">
                      <BarChart3 className="w-4 h-4 text-[#E50914]" />
                      <span>Downloads Last 7 Days</span>
                    </h3>
                    <span className="text-xs text-neutral-400 tabular-nums">
                      {dashboardV2.totalDownloads} total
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
                                  className="w-full rounded-t-md bg-[#E50914] transition-all"
                                  style={{ height: `${heightPct}%` }}
                                />
                              </div>
                              <span className="text-[10px] text-neutral-500">
                                {day.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>

                {/* Recent Reports & Recent Signups */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-sm font-bold text-white">
                        Recent Reports (5)
                      </h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab('reports')}
                        className="text-xs font-bold text-[#E50914] hover:underline"
                      >
                        Manage →
                      </button>
                    </div>
                    {dashboardV2.recentReports.length === 0 ? (
                      <p className="text-xs text-neutral-500">No reports yet.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {dashboardV2.recentReports.map((rep) => (
                          <div
                            key={rep.id}
                            className="rounded-xl bg-[#0A0A0A] border border-white/10 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-white truncate">{rep.title}</p>
                              <p className="text-[11px] text-neutral-400 truncate">
                                {rep.reason}
                              </p>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                                rep.status === 'fixed'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-[#E50914]/20 text-[#ff6b72]'
                              }`}
                            >
                              {rep.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-2.5">
                    <h3 className="font-display text-sm font-bold text-white">
                      Recent Signups (5)
                    </h3>
                    {dashboardV2.recentSignups.length === 0 ? (
                      <p className="text-xs text-neutral-500">No registered users yet.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {dashboardV2.recentSignups.map((u) => (
                          <div
                            key={u.id}
                            className="rounded-xl bg-[#0A0A0A] border border-white/10 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-white truncate">{u.name}</p>
                              <p className="text-[11px] text-neutral-400 truncate">
                                {u.email}
                              </p>
                            </div>
                            <span className="text-[10px] font-bold text-emerald-400 shrink-0">
                              {u.isVerified ? 'Verified' : 'Pending'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Add YouTube Channel ID Card */}
            <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Youtube className="w-5 h-5 text-[#E50914]" />
                  <h2 className="font-display text-base sm:text-lg font-bold text-white">
                    Add YouTube Channel ID
                  </h2>
                </div>
                <span className="text-[11px] text-neutral-400">
                  {ytConfigured ? 'YouTube API Active' : 'Set YOUTUBE_API_KEY in Secrets'}
                </span>
              </div>

              <form onSubmit={handleImportChannel} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={channelInput}
                  onChange={(e) => setChannelInput(e.target.value)}
                  placeholder="Paste YouTube channel ID or URL... e.g. UCk...8xyz"
                  className="flex-1 min-h-[46px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 focus:border-[#E50914] focus:outline-none text-sm text-white"
                />
                <select
                  value={channelCategory}
                  onChange={(e) =>
                    setChannelCategory(e.target.value as Exclude<CategoryKey, 'All'>)
                  }
                  className="min-h-[46px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-xs text-white"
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
                  className="min-h-[46px] px-4 rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 shrink-0"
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
                      className="text-[11px] text-neutral-300 bg-white/5 border border-white/10 rounded-lg px-2.5 py-1"
                    >
                      {ch.title} ({ch.importedCount} imported)
                    </span>
                  ))}
                </div>
              )}
            </section>

            {/* Quick Manage Movies */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-white">
                  Manage Movies
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('movies')}
                  className="px-3 py-1.5 rounded-lg bg-[#1C1C1E] hover:bg-[#27272A] border border-white/10 text-xs font-semibold text-[#ff6b72]"
                >
                  Add / View all →
                </button>
              </div>

              <div className="space-y-2.5">
                {movies.slice(0, 6).map((movie) => {
                  const inClassic = isClassicItem(movie);
                  return (
                    <div
                      key={movie.id}
                      className="rounded-2xl bg-[#141414] border border-white/10 p-3 flex flex-col sm:flex-row sm:items-center gap-3"
                    >
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <img
                          src={movie.posterUrl}
                          alt={movie.title}
                          referrerPolicy="no-referrer"
                          className="w-20 h-14 rounded-xl object-cover shrink-0 bg-neutral-900"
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
                            {inClassic && (
                              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#E50914]/20 text-[#ff6b72]">
                                In Classic
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-neutral-400 mt-0.5 truncate">
                            {movie.category} · {movie.durationLabel} · Cast:{' '}
                            {movie.cast?.length || 0}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center flex-wrap justify-between sm:justify-end gap-2">
                        <label className="inline-flex items-center gap-2 text-xs text-neutral-300 cursor-pointer">
                          <span>Front Page</span>
                          <input
                            type="checkbox"
                            checked={movie.frontPage}
                            onChange={() =>
                              handleMovieToggle(movie, { frontPage: !movie.frontPage })
                            }
                            className="accent-[#E50914] w-4 h-4"
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() =>
                            handleMovieToggle(movie, { isClassic: !inClassic })
                          }
                          data-testid={`admin-movie-classic-toggle-${movie.id}`}
                          className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border ${
                            inClassic
                              ? 'border-white/20 bg-white/10 text-white'
                              : 'border-[#E50914]/40 bg-[#E50914]/15 text-[#ff6b72]'
                          }`}
                        >
                          <span>{inClassic ? 'Restore from Classic' : 'Move to Classic'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            handleMovieToggle(movie, { approved: !movie.approved })
                          }
                          className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
                            movie.approved
                              ? 'bg-neutral-700 text-neutral-200'
                              : 'bg-emerald-600 text-white'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{movie.approved ? 'Approved' : 'Approve'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteMovie(movie)}
                          className="min-h-[36px] px-2.5 rounded-lg border border-red-500/40 bg-red-500/10 text-red-400 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {activeTab === 'movies' && (
          <div className="space-y-5">
            {/* Hybrid Add Movie: Option 1 Upload Video File OR Option 2 YouTube Link / TMDB ID */}
            <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-white">
                  Add Movie (Upload Video OR YouTube / TMDB)
                </h2>
                <span className="text-[11px] text-neutral-400">
                  {tmdbConfigured ? 'TMDB Auto-Cast Active' : 'TMDB_API_KEY optional'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMovieSourceMode('upload')}
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 transition-colors ${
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
                  className={`min-h-[40px] px-3 rounded-xl text-xs font-bold border inline-flex items-center justify-center gap-1.5 transition-colors ${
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
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                <select
                  value={movieCategory}
                  onChange={(e) =>
                    setMovieCategory(e.target.value as Exclude<CategoryKey, 'All'>)
                  }
                  aria-label="Movie Category"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>

                {movieSourceMode === 'upload' ? (
                  <div className="sm:col-span-2 space-y-3">
                    {/* Video MP4 File Picker + Progress */}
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

                    {/* Poster Image Picker + Preview + Progress */}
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
                    <input
                      type="text"
                      value={movieYtUrl}
                      onChange={(e) => setMovieYtUrl(e.target.value)}
                      placeholder="YouTube Link or Video ID (e.g. https://youtu.be/...)"
                      aria-label="Movie YouTube Link"
                      className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                    />
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={movieTmdbId}
                        onChange={(e) => setMovieTmdbId(e.target.value)}
                        onBlur={() => {
                          if (movieTmdbId.trim() && !movieTmdbPosterUrl) {
                            void handleFetchMovieTmdb({ silent: true });
                          }
                        }}
                        placeholder="TMDB ID or Link (e.g. 533535)"
                        aria-label="Movie TMDB ID"
                        className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                      />
                      <button
                        type="button"
                        onClick={() => handleFetchMovieTmdb()}
                        disabled={fetchingTmdb}
                        data-testid="admin-fetch-tmdb-btn"
                        className="min-h-[44px] px-3.5 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-60 border border-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 shrink-0 transition-colors"
                      >
                        {fetchingTmdb ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5 text-[#E50914]" />
                        )}
                        <span>{fetchingTmdb ? 'Fetching...' : 'Auto-Fill TMDB'}</span>
                      </button>
                    </div>
                  </>
                )}

                {/* TMDB Metadata Preview + Description */}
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
                            onClick={() => handleFetchMovieTmdb()}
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

                {/* Genre Pills & Age Rating */}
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
                          {rating}
                        </option>
                      ))}
                    </select>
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

                <button
                  type="submit"
                  disabled={addingMovie}
                  data-testid="admin-upload-movie-submit"
                  className="sm:col-span-2 min-h-[44px] rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-60 text-white text-sm font-semibold"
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
              <h2 className="font-display text-base font-bold text-white">
                All Movies ({movies.length})
              </h2>
              {movies.map((movie) => {
                const inClassic = isClassicItem(movie);
                return (
                  <div
                    key={movie.id}
                    className="rounded-2xl bg-[#141414] border border-white/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-display text-sm font-bold text-white truncate">
                          {movie.title}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-bold uppercase text-neutral-300">
                          {movie.videoType === 'upload' ? 'UPLOAD' : 'YOUTUBE/TMDB'}
                        </span>
                        {inClassic && (
                          <span className="px-1.5 py-0.5 rounded bg-[#E50914]/20 text-[10px] font-bold text-[#ff6b72]">
                            In Classic
                          </span>
                        )}
                        <span className="text-[11px] text-neutral-400 tabular-nums">
                          {movie.category} · {movie.durationLabel}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center flex-wrap gap-2">
                      <label className="inline-flex items-center gap-1.5 text-xs text-neutral-300">
                        <span>Front Page</span>
                        <input
                          type="checkbox"
                          checked={movie.frontPage}
                          onChange={() =>
                            handleMovieToggle(movie, { frontPage: !movie.frontPage })
                          }
                          className="accent-[#E50914] w-4 h-4"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          handleMovieToggle(movie, { isClassic: !inClassic })
                        }
                        data-testid={`admin-allmovies-classic-toggle-${movie.id}`}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold border ${
                          inClassic
                            ? 'border-white/20 bg-white/10 text-white'
                            : 'border-[#E50914]/40 bg-[#E50914]/15 text-[#ff6b72]'
                        }`}
                      >
                        {inClassic ? 'Restore from Classic' : 'Move to Classic'}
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
          </div>
        )}

        {activeTab === 'series' && (
          <div className="space-y-5">
            {/* Hybrid Create Series: Option 1 Upload OR Option 2 YouTube Link / TMDB ID */}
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
                    <input
                      type="text"
                      value={seriesYtUrl}
                      onChange={(e) => setSeriesYtUrl(e.target.value)}
                      placeholder="Episode 1 YouTube Link (optional)"
                      aria-label="Series YouTube Link"
                      className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                    />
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

                {/* Series Genre Pills & Age Rating */}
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
                  <input
                    type="text"
                    required
                    value={epYtUrl}
                    onChange={(e) => setEpYtUrl(e.target.value)}
                    placeholder="YouTube Link or Video ID"
                    className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                  />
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
              {series.map((ser) => {
                const inClassic = isClassicItem(ser);
                return (
                  <div
                    key={ser.id}
                    className="rounded-2xl bg-[#141414] border border-white/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-display text-sm font-bold text-white">
                          {ser.title} ({ser.year})
                        </h3>
                        {inClassic && (
                          <span className="px-2 py-0.5 rounded bg-[#E50914]/20 text-[10px] font-bold text-[#ff6b72]">
                            In Classic
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-neutral-400 tabular-nums">
                        {ser.seasons.length} Seasons ·{' '}
                        {ser.seasons.reduce((sum, sn) => sum + sn.episodes.length, 0)} Episodes ·
                        Cast: {ser.cast?.length || 0}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          handleSeriesToggle(ser, { isClassic: !inClassic })
                        }
                        data-testid={`admin-series-classic-toggle-${ser.id}`}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold border ${
                          inClassic
                            ? 'border-white/20 bg-white/10 text-white'
                            : 'border-[#E50914]/40 bg-[#E50914]/15 text-[#ff6b72]'
                        }`}
                      >
                        {inClassic ? 'Restore from Classic' : 'Move to Classic'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSeries(ser)}
                        className="min-h-[34px] px-2.5 rounded-lg bg-red-500/15 text-red-400 text-xs font-semibold"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>
          </div>
        )}

        {activeTab === 'trailers' && (
          <div className="space-y-5">
            <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3">
              <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
                <Video className="w-4 h-4 text-[#E50914]" />
                <span>Add FunZone Video (Upload OR YouTube / TMDB)</span>
              </h2>
              <p className="text-xs text-neutral-400">
                Legal-only trailers (Archive.org / Public Domain, Nollywood Official, Bollywood Official, China Official / Youku / Tencent, Kenya / Indie, Cartoons Public Domain). Hollywood or pirated trailers are blocked.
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

        {activeTab === 'requests' && (
          <div className="space-y-5">
            {/* User Requests from FunZone Trailers */}
            <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
                  <Send className="w-4 h-4 text-[#E50914]" />
                  <span>Movie &amp; Series Requests ({requests.length})</span>
                </h2>
              </div>
              {requests.length === 0 ? (
                <p className="text-xs text-neutral-400">
                  No viewer requests yet. When users click &ldquo;Request This Movie/Series&rdquo; in FunZone, they appear here.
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

            {/* User Feedback Inbox */}
            <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#E50914]" />
                  <span>User Feedback ({feedback.length})</span>
                </h2>
              </div>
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

        {activeTab === 'ads' && (
          <div className="space-y-5">
            <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3">
              <div>
                <h2 className="font-display text-base font-bold text-white">
                  Local Pre-Roll Video Ads (15 sec MAX)
                </h2>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Plays automatically before Movie, Series, or Classic playback (max 1 ad per 30 minutes, skip unlocks after 10 sec).
                </p>
              </div>

              <form onSubmit={handleCreateLocalAd} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={adBusiness}
                  onChange={(e) => setAdBusiness(e.target.value)}
                  placeholder="Business Name"
                  data-testid="local-ad-business-input"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                <input
                  type="url"
                  required
                  value={adLink}
                  onChange={(e) => setAdLink(e.target.value)}
                  placeholder="Business Link (https://...)"
                  data-testid="local-ad-link-input"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                <div className="sm:col-span-2 space-y-2">
                  <label className="min-h-[48px] px-4 rounded-xl bg-[#0A0A0A] border border-dashed border-white/25 hover:border-[#E50914] flex items-center justify-center gap-2 text-xs font-semibold text-neutral-200 cursor-pointer">
                    <Upload className="w-4 h-4 text-[#E50914]" />
                    <span>
                      {adVideoLabel
                        ? adVideoDuration
                          ? `${adVideoLabel} (${formatAdCountdown(adVideoDuration)})`
                          : adVideoLabel
                        : 'Upload Ad Video (15 sec MAX · MP4/WebM)'}
                    </span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime,video/x-m4v"
                      onChange={handleLocalAdFile}
                      data-testid="local-ad-video-input"
                      className="sr-only"
                    />
                  </label>

                  {adUploadProgress !== null && adUploadProgress < 100 && (
                    <div className="space-y-1">
                      <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-[#E50914] transition-all"
                          style={{ width: `${adUploadProgress}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-neutral-400 tabular-nums">
                        Uploading video ad... {adUploadProgress}%
                      </p>
                    </div>
                  )}

                  {adFormError && (
                    <p
                      data-testid="local-ad-error"
                      className="text-xs font-semibold text-red-400"
                    >
                      {adFormError}
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={publishingAd || !adVideoUrl}
                  data-testid="local-ad-publish-btn"
                  className="sm:col-span-2 min-h-[44px] rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-60 text-white text-sm font-semibold"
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
                      className="rounded-xl bg-[#0A0A0A] border border-white/10 p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">
                          {ad.businessName}
                        </p>
                        <p className="text-[11px] text-neutral-400 truncate">
                          Pre-Roll · {formatAdCountdown(ad.durationSeconds || 15)} · {ad.linkUrl}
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
                YouTube API: <strong className="text-white">{ytConfigured ? 'Active' : 'Add YOUTUBE_API_KEY'}</strong> · TMDB API:{' '}
                <strong className="text-white">{tmdbConfigured ? 'Active' : 'Add TMDB_API_KEY'}</strong>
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
      </div>

      {/* Admin Bottom Navigation (8 responsive tabs) */}
      <nav
        aria-label="Admin navigation"
        className="fixed bottom-0 inset-x-0 z-40 bg-[#0F0F10]/95 backdrop-blur-md border-t border-white/10"
      >
        <div className="max-w-5xl mx-auto grid grid-cols-4 md:grid-cols-8 py-1.5 md:py-0 md:h-16">
          {(
            [
              { key: 'dashboard', label: 'Dashboard', icon: Layers, badge: 0 },
              { key: 'movies', label: 'Movies', icon: Film, badge: 0 },
              { key: 'series', label: 'Series', icon: Clapperboard, badge: 0 },
              { key: 'trailers', label: 'Trailers', icon: Video, badge: 0 },
              { key: 'requests', label: 'Requests', icon: Inbox, badge: openInboxCount },
              { key: 'reports', label: 'Reports', icon: Flag, badge: newReportsCount },
              { key: 'messages', label: 'Messages', icon: Mail, badge: unreadMessagesCount },
              { key: 'ads', label: 'Ads', icon: Megaphone, badge: 0 },
            ] as const
          ).map(({ key, label, icon: Icon, badge }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                data-testid={`admin-tab-${key}`}
                className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 md:gap-1 text-[10px] sm:text-[11px] font-medium transition-colors ${
                  active ? 'text-[#E50914]' : 'text-neutral-400 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 md:w-5 md:h-5" />
                <span className="whitespace-nowrap">{label}</span>
                {badge > 0 && (
                  <span className="absolute top-1 right-2.5 md:right-3 min-w-[16px] h-4 px-1 rounded-full bg-[#E50914] text-white text-[9px] font-extrabold flex items-center justify-center tabular-nums">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};

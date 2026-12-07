import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clapperboard,
  Eye,
  EyeOff,
  FileArchive,
  Film,
  Image as ImageIcon,
  Inbox,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  Megaphone,
  MessageSquare,
  Plus,
  Send,
  ShieldAlert,
  Trash2,
  Upload,
  Video,
  Youtube,
} from 'lucide-react';
import { uploadToCloudinary } from '../utils/cloudinary';
import type {
  AdConfig,
  AdminStats,
  AdminTrailer,
  CategoryKey,
  ChannelRecord,
  FeedbackEntry,
  LocalAd,
  MovieItem,
  MovieRequestEntry,
  SeriesItem,
} from '../types/streamwilly';

type AdminTab = 'dashboard' | 'movies' | 'series' | 'trailers' | 'requests' | 'ads';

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

const STORAGE_ADMIN_SESSION = 'streamwilly_admin_session_v2';

function readStoredAdminToken(): string | null {
  try {
    const lsVal = localStorage.getItem(STORAGE_ADMIN_SESSION);
    if (lsVal && lsVal.includes('.')) return lsVal;
  } catch {
    // ignore
  }
  try {
    const ssVal = sessionStorage.getItem(STORAGE_ADMIN_SESSION);
    if (ssVal && ssVal.includes('.')) {
      try {
        localStorage.setItem(STORAGE_ADMIN_SESSION, ssVal);
      } catch {
        // ignore
      }
      return ssVal;
    }
  } catch {
    // ignore
  }
  return null;
}

function writeStoredAdminToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(STORAGE_ADMIN_SESSION, token);
    } else {
      localStorage.removeItem(STORAGE_ADMIN_SESSION);
    }
  } catch {
    // ignore
  }
  try {
    if (token) {
      sessionStorage.setItem(STORAGE_ADMIN_SESSION, token);
    } else {
      sessionStorage.removeItem(STORAGE_ADMIN_SESSION);
    }
  } catch {
    // ignore
  }
}

export const AdminView: React.FC<AdminViewProps> = ({
  onExitAdmin,
  onCatalogMutated,
}) => {
  // Server-verified HMAC session persisted in localStorage + HttpOnly cookie
  const [authenticated, setAuthenticated] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [sessionToken, setSessionToken] = useState<string | null>(() =>
    readStoredAdminToken()
  );

  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [needsPasswordSetup, setNeedsPasswordSetup] = useState(false);
  const [adminPasswordConfigured, setAdminPasswordConfigured] = useState(true);
  const [showSetupForm, setShowSetupForm] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [movies, setMovies] = useState<MovieItem[]>([]);
  const [series, setSeries] = useState<SeriesItem[]>([]);
  const [trailers, setTrailers] = useState<AdminTrailer[]>([]);
  const [requests, setRequests] = useState<MovieRequestEntry[]>([]);
  const [feedback, setFeedback] = useState<FeedbackEntry[]>([]);
  const [channels, setChannels] = useState<ChannelRecord[]>([]);
  const [localAds, setLocalAds] = useState<LocalAd[]>([]);
  const [adConfig, setAdConfig] = useState<AdConfig | null>(null);
  const [ytConfigured, setYtConfigured] = useState(false);
  const [tmdbConfigured, setTmdbConfigured] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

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
    useState<Exclude<CategoryKey, 'All'>>('Hollywood Action');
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
    useState<Exclude<CategoryKey, 'All'>>('Hollywood Action');
  const [trailerYear, setTrailerYear] = useState('2025');
  const [trailerDesc, setTrailerDesc] = useState('');

  // Local Ad state
  const [adBusiness, setAdBusiness] = useState('');
  const [adTagline, setAdTagline] = useState('');
  const [adLink, setAdLink] = useState('https://');
  const [adPosition, setAdPosition] = useState<'top_home' | 'in_feed'>('top_home');
  const [adImageData, setAdImageData] = useState('');
  const [adImageLabel, setAdImageLabel] = useState('');
  const [bannerIdInput, setBannerIdInput] = useState('');
  const [interstitialIdInput, setInterstitialIdInput] = useState('');

  const buildAuthHeaders = useCallback(
    (json = false): HeadersInit => {
      const headers: Record<string, string> = {};
      if (json) headers['Content-Type'] = 'application/json';
      const activeToken = sessionToken || readStoredAdminToken();
      if (activeToken) headers.Authorization = `Bearer ${activeToken}`;
      return headers;
    },
    [sessionToken]
  );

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

  const handleAdminLogout = useCallback(async () => {
    await fetch('/api/admin/logout', { method: 'POST', credentials: 'include' }).catch(
      () => {}
    );
    writeStoredAdminToken(null);
    setSessionToken(null);
    setAuthenticated(false);
    setPasswordInput('');
    setAuthError(null);
  }, []);

  const loadOverview = useCallback(async () => {
    const resp = await fetch('/api/admin/overview', {
      credentials: 'include',
      headers: buildAuthHeaders(false),
    });
    if (resp.status === 401) {
      writeStoredAdminToken(null);
      setAuthenticated(false);
      setSessionToken(null);
      return;
    }
    if (!resp.ok) return;
    const data = await resp.json();
    setStats(data.stats);
    setMovies(data.movies || []);
    setSeries(data.series || []);
    setTrailers(data.trailers || []);
    setRequests(data.requests || []);
    setFeedback(data.feedback || []);
    setChannels(data.channels || []);
    setLocalAds(data.localAds || []);
    setAdConfig(data.adConfig || null);
    setYtConfigured(Boolean(data.youtubeApiConfigured));
    setTmdbConfigured(Boolean(data.tmdbApiConfigured));
    if (data.adConfig) {
      setBannerIdInput(data.adConfig.bannerUnitId || '');
      setInterstitialIdInput(data.adConfig.interstitialUnitId || '');
    }
    if (data.series?.length > 0 && !epSeriesId) {
      setEpSeriesId(data.series[0].id);
    }
  }, [buildAuthHeaders, epSeriesId]);

  useEffect(() => {
    let active = true;
    fetch('/api/admin/auth-status', {
      credentials: 'include',
      headers: buildAuthHeaders(false),
    })
      .then(async (r) => {
        if (!r.ok) return null;
        return (await r.json()) as {
          authenticated?: boolean;
          adminPasswordConfigured?: boolean;
          needsPasswordSetup?: boolean;
        };
      })
      .then((d) => {
        if (!active || !d) return;
        const setupNeeded = Boolean(d.needsPasswordSetup);
        setAdminPasswordConfigured(d.adminPasswordConfigured !== false);
        setNeedsPasswordSetup(setupNeeded);
        setShowSetupForm(setupNeeded);
        if (d.authenticated) {
          setAuthenticated(true);
        } else {
          writeStoredAdminToken(null);
          setSessionToken(null);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setCheckingAuth(false);
      });
    return () => {
      active = false;
    };
  }, [buildAuthHeaders]);

  useEffect(() => {
    if (authenticated) {
      void loadOverview();
    }
  }, [authenticated, loadOverview]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const resp = await fetch('/api/admin/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: passwordInput,
        }),
      });
      const data = (await resp.json()) as { token?: string; error?: string };
      if (!resp.ok || !data.token) {
        setAuthError(data.error || 'Wrong Password');
      } else {
        writeStoredAdminToken(data.token);
        setSessionToken(data.token);
        setPasswordInput('');
        setAuthenticated(true);
      }
    } catch {
      setAuthError('Wrong Password');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleSetupPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const clean = passwordInput.trim();
    const confirm = confirmPasswordInput.trim();
    if (clean.length < 4) {
      setAuthError('Password must be at least 4 characters.');
      return;
    }
    if (clean !== confirm) {
      setAuthError('Passwords do not match.');
      return;
    }
    setAuthSubmitting(true);
    try {
      const resp = await fetch('/api/admin/setup-password', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: clean,
          confirmPassword: confirm,
        }),
      });
      const data = (await resp.json()) as { token?: string; error?: string };
      if (!resp.ok || !data.token) {
        setAuthError(data.error || 'Could not save new password.');
        if (resp.status === 403) {
          setNeedsPasswordSetup(false);
          setShowSetupForm(false);
        }
      } else {
        writeStoredAdminToken(data.token);
        setSessionToken(data.token);
        setPasswordInput('');
        setConfirmPasswordInput('');
        setNeedsPasswordSetup(false);
        setShowSetupForm(false);
        setAuthenticated(true);
        flashSuccess('New Admin password saved! Your login will stay remembered.');
      }
    } catch {
      setAuthError('Network error saving password.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleChangeAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newAdminPassword.trim();
    if (clean.length < 4) {
      flashError('New password must be at least 4 characters.');
      return;
    }
    setSavingPassword(true);
    try {
      const resp = await fetch('/api/admin/change-password', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify({ newPassword: clean }),
      });
      const data = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok) {
        flashError(data.error || 'Could not update password.');
        return;
      }
      setNewAdminPassword('');
      flashSuccess('Admin password updated and saved permanently.');
    } catch {
      flashError('Network error updating password.');
    } finally {
      setSavingPassword(false);
    }
  };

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
    patch: Partial<Pick<MovieItem, 'approved' | 'frontPage'>>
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
      setStats(data.stats);
      onCatalogMutated();
    } else {
      flashError(data.error || 'Update failed.');
    }
  };

  const handleDeleteMovie = async (movie: MovieItem) => {
    const resp = await fetch(`/api/admin/movies/${encodeURIComponent(movie.id)}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(false),
    });
    const data = await resp.json();
    if (resp.ok) {
      setMovies((prev) => prev.filter((m) => m.id !== movie.id));
      setStats(data.stats);
      flashSuccess(`Deleted "${movie.title}".`);
      onCatalogMutated();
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

        const resp = await fetch('/api/admin/movies', {
          method: 'POST',
          credentials: 'include',
          headers: buildAuthHeaders(true),
          body: JSON.stringify({
            title: movieTitle.trim(),
            videoType: 'upload',
            videoUrl: finalVideoUrl,
            video_url: finalVideoUrl,
            posterUrl: finalPosterUrl || undefined,
            poster_url: finalPosterUrl || undefined,
            category: movieCategory,
            frontPage: true,
          }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          const msg = data.error || 'Could not save uploaded movie.';
          setMovieUploadError(msg);
          flashError(msg);
          return;
        }

        setMovies((prev) => [data.movie, ...prev]);
        setStats(data.stats);
        setMovieTitle('');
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
        flashSuccess(`Uploaded "${data.movie.title}" to Cloudinary & saved to catalog.`);
        onCatalogMutated();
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

    setAddingMovie(true);
    try {
      const resp = await fetch('/api/admin/movies', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify({
          title: movieTitle,
          videoType: 'youtube',
          youtubeUrl: movieYtUrl,
          tmdbId: movieTmdbId,
          category: movieCategory,
          frontPage: true,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        const msg = data.error || 'Could not add movie.';
        setMovieUploadError(msg);
        flashError(msg);
        return;
      }
      setMovies((prev) => [data.movie, ...prev]);
      setStats(data.stats);
      setMovieTitle('');
      setMovieYtUrl('');
      setMovieTmdbId('');
      flashSuccess(`Added "${data.movie.title}" (YouTube/TMDB Stream).`);
      onCatalogMutated();
    } catch {
      const msg = 'Network error saving movie.';
      setMovieUploadError(msg);
      flashError(msg);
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

  const handleLocalAdFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      flashError('Banner image must be under 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAdImageData(reader.result);
        setAdImageLabel(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateLocalAd = async (e: React.FormEvent) => {
    e.preventDefault();
    const resp = await fetch('/api/admin/local-ads', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(true),
      body: JSON.stringify({
        businessName: adBusiness,
        tagline: adTagline,
        linkUrl: adLink,
        position: adPosition,
        imageData: adImageData,
      }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      flashError(data.error || 'Could not publish local ad.');
      return;
    }
    setLocalAds(data.localAds);
    setAdBusiness('');
    setAdTagline('');
    setAdLink('https://');
    setAdImageData('');
    setAdImageLabel('');
    flashSuccess('Local business ad published.');
    onCatalogMutated();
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

  const handleUpdateAdConfig = async (patch: Partial<AdConfig>) => {
    const resp = await fetch('/api/admin/ad-config', {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders(true),
      body: JSON.stringify(patch),
    });
    const data = await resp.json();
    if (resp.ok) {
      setAdConfig(data.adConfig);
      flashSuccess(
        typeof patch.adsEnabled === 'boolean'
          ? `Ads turned ${patch.adsEnabled ? 'ON' : 'OFF'}.`
          : 'AdMob unit IDs updated.'
      );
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

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] flex items-center justify-center text-xs text-neutral-400">
        Verifying admin session...
      </div>
    );
  }

  // Auth Gate Screen (Password-Only, Remembered Persistently)
  if (!authenticated) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-[#141414] border border-white/10 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <span className="font-display text-2xl font-extrabold text-white">
              Stream<span className="text-[#E50914]">Willy</span>
            </span>
            <span className="px-2.5 py-1 rounded-md border border-[#E50914]/60 bg-[#E50914]/15 text-[#ff6b72] text-[10px] font-bold uppercase tracking-wider">
              ADMIN ONLY
            </span>
          </div>

          <div className="space-y-1">
            <h1 className="font-display text-xl font-bold text-white flex items-center gap-2">
              <Lock className="w-5 h-5 text-[#E50914]" />
              <span>{showSetupForm ? 'Set New Admin Password' : 'Admin Sign In'}</span>
            </h1>
            <p className="text-xs text-neutral-400">
              {showSetupForm
                ? 'Choose your Admin Password below (4+ characters) or configure ADMIN_PASSWORD in Secrets.'
                : 'Enter the Admin Password to unlock Movies, Series, Trailers, Requests, and Feedback.'}
            </p>
            {!adminPasswordConfigured && (
              <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-1.5">
                Tip: ADMIN_PASSWORD is not set in Secrets yet. Set ADMIN_PASSWORD in Secrets or create one below.
              </p>
            )}
          </div>

          <form
            onSubmit={showSetupForm ? handleSetupPasswordSubmit : handleAuthSubmit}
            className="space-y-3"
          >
            <div>
              <label
                htmlFor="admin-password"
                className="block text-[11px] font-semibold text-neutral-300 mb-1"
              >
                {showSetupForm ? 'New Admin Password' : 'Admin Password'}
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={showSetupForm ? 4 : 1}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  autoComplete="current-password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder={showSetupForm ? 'Type your new password (min 4 chars)' : 'Enter Admin Password'}
                  className="w-full min-h-[46px] pl-10 pr-11 rounded-xl bg-[#0A0A0A] border border-white/15 focus:border-[#E50914] focus:outline-none text-sm text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[34px] min-h-[34px] rounded-lg hover:bg-white/10 flex items-center justify-center text-neutral-400"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {showSetupForm && (
              <div>
                <label
                  htmlFor="admin-password-confirm"
                  className="block text-[11px] font-semibold text-neutral-300 mb-1"
                >
                  Confirm New Password
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-password-confirm"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={4}
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    placeholder="Repeat your new password"
                    className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-[#0A0A0A] border border-white/15 focus:border-[#E50914] focus:outline-none text-sm text-white"
                  />
                </div>
              </div>
            )}

            {authError && (
              <p
                role="alert"
                className="text-xs font-semibold text-red-500 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2"
              >
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full min-h-[46px] rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
            >
              {authSubmitting
                ? 'Saving...'
                : showSetupForm
                ? 'Save Password & Unlock'
                : 'Unlock Admin Panel'}
            </button>
          </form>

          {needsPasswordSetup && (
            <button
              type="button"
              onClick={() => {
                setAuthError(null);
                setShowSetupForm((v) => !v);
              }}
              className="w-full text-center text-xs font-medium text-neutral-400 hover:text-white py-1"
            >
              {showSetupForm
                ? 'Already have an Admin Password? Sign In'
                : 'Need to set a new Admin Password? Create it here'}
            </button>
          )}

          <button
            type="button"
            onClick={onExitAdmin}
            className="w-full min-h-[42px] rounded-xl bg-white/5 hover:bg-white/10 text-neutral-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to StreamWilly App</span>
          </button>
        </div>
      </div>
    );
  }

  const openInboxCount =
    requests.filter((r) => r.status === 'pending').length +
    feedback.filter((f) => f.status === 'open').length;

  return (
    <div className="min-h-screen bg-[#0A0A0A] pb-24">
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
            <span className="hidden sm:inline-flex px-2.5 py-1 rounded-lg border border-[#E50914]/60 bg-[#E50914]/15 text-[#ff6b72] text-[10px] font-bold uppercase tracking-wider items-center gap-1 whitespace-nowrap">
              <ShieldAlert className="w-3 h-3" />
              <span>ADMIN ONLY</span>
            </span>
            <button
              type="button"
              onClick={handleAdminLogout}
              className="min-h-[38px] px-3 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-400 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>LOGOUT</span>
            </button>
          </div>
        </header>

        <div className="flex items-center justify-between gap-2">
          <p className="text-xs sm:text-sm font-medium text-neutral-300 truncate">
            Admin Dashboard <span className="text-[#ff6b72]">· Catalog, Trailers &amp; Requests</span>
          </p>
          {adConfig && (
            <button
              type="button"
              onClick={() => handleUpdateAdConfig({ adsEnabled: !adConfig.adsEnabled })}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold border whitespace-nowrap shrink-0 transition-colors ${
                adConfig.adsEnabled
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-neutral-800 border-white/15 text-neutral-300'
              }`}
            >
              Ads: {adConfig.adsEnabled ? 'ON' : 'OFF'}
            </button>
          )}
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
                {movies.slice(0, 6).map((movie) => (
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
                        </div>
                        <p className="text-[11px] text-neutral-400 mt-0.5 truncate">
                          {movie.category} · {movie.durationLabel} · Cast:{' '}
                          {movie.cast?.length || 0}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2">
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
                ))}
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
                      placeholder="YouTube Link or Video ID (optional if TMDB ID)"
                      aria-label="Movie YouTube Link"
                      className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                    />
                    <input
                      type="text"
                      value={movieTmdbId}
                      onChange={(e) => setMovieTmdbId(e.target.value)}
                      placeholder="TMDB ID or Link (e.g. 533535)"
                      aria-label="Movie TMDB ID"
                      className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                    />
                  </>
                )}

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
              {movies.map((movie) => (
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
                      <span className="text-[11px] text-neutral-400 tabular-nums">
                        {movie.category} · {movie.durationLabel}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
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
              ))}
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
              {series.map((ser) => (
                <div
                  key={ser.id}
                  className="rounded-2xl bg-[#141414] border border-white/10 p-3.5 flex items-center justify-between gap-3"
                >
                  <div>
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
                    className="min-h-[34px] px-2.5 rounded-lg bg-red-500/15 text-red-400 text-xs font-semibold"
                  >
                    Delete
                  </button>
                </div>
              ))}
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
                Videos added here appear in the FunZone TikTok feed with Like, Comment, Share, and &ldquo;Request This Movie/Series&rdquo;.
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
                  placeholder="Trailer Title (e.g. Gladiator II — Official Trailer)"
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
                  value={trailerCategory}
                  onChange={(e) =>
                    setTrailerCategory(e.target.value as Exclude<CategoryKey, 'All'>)
                  }
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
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
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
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
                  Publish Trailer to FunZone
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
                        {trl.category} · {trl.year} ·{' '}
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

        {activeTab === 'ads' && (
          <div className="space-y-5">
            {adConfig && (
              <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-white">
                      Google AdMob Monetization
                    </h2>
                    <p className="text-xs text-neutral-400">
                      Banner, Interstitial, and Native ads (never overlaid on video).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateAdConfig({ adsEnabled: !adConfig.adsEnabled })
                    }
                    className={`min-h-[40px] px-4 rounded-xl text-xs font-bold ${
                      adConfig.adsEnabled
                        ? 'bg-[#E50914] text-white'
                        : 'bg-neutral-800 text-neutral-300'
                    }`}
                  >
                    {adConfig.adsEnabled ? 'Ads ON' : 'Ads OFF'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-neutral-400 mb-1">
                      AdMob Banner Unit ID
                    </label>
                    <input
                      type="text"
                      value={bannerIdInput}
                      onChange={(e) => setBannerIdInput(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-xs font-mono-tabular text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-neutral-400 mb-1">
                      AdMob Interstitial Unit ID
                    </label>
                    <input
                      type="text"
                      value={interstitialIdInput}
                      onChange={(e) => setInterstitialIdInput(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-xs font-mono-tabular text-white"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleUpdateAdConfig({
                      bannerUnitId: bannerIdInput,
                      interstitialUnitId: interstitialIdInput,
                    })
                  }
                  className="min-h-[40px] px-4 rounded-xl bg-white text-black text-xs font-semibold"
                >
                  Save AdMob Unit IDs
                </button>
              </section>
            )}

            <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3">
              <h2 className="font-display text-base font-bold text-white">
                Manage Local Business Ads
              </h2>
              <form onSubmit={handleCreateLocalAd} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={adBusiness}
                  onChange={(e) => setAdBusiness(e.target.value)}
                  placeholder="Business Name"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                <input
                  type="text"
                  value={adTagline}
                  onChange={(e) => setAdTagline(e.target.value)}
                  placeholder="Short tagline or offer"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                <input
                  type="url"
                  required
                  value={adLink}
                  onChange={(e) => setAdLink(e.target.value)}
                  placeholder="Destination Link (https://...)"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                <select
                  value={adPosition}
                  onChange={(e) =>
                    setAdPosition(e.target.value as 'top_home' | 'in_feed')
                  }
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                >
                  <option value="top_home">Top of Home Banner Slot</option>
                  <option value="in_feed">In-Feed Between Rows</option>
                </select>
                <div className="sm:col-span-2 flex flex-col sm:flex-row gap-2.5">
                  <label className="min-h-[44px] px-4 rounded-xl bg-[#0A0A0A] border border-dashed border-white/25 hover:border-[#E50914] flex items-center justify-center gap-2 text-xs text-neutral-300 cursor-pointer">
                    <Upload className="w-4 h-4 text-[#E50914]" />
                    <span>{adImageLabel || 'Upload Banner Image (PNG/JPG)'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleLocalAdFile}
                      className="sr-only"
                    />
                  </label>
                  <input
                    type="text"
                    value={adImageData.startsWith('data:') ? '' : adImageData}
                    onChange={(e) => setAdImageData(e.target.value)}
                    placeholder="Or paste https:// image URL..."
                    className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                  />
                </div>
                <button
                  type="submit"
                  className="sm:col-span-2 min-h-[44px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-sm font-semibold"
                >
                  Publish Local Ad
                </button>
              </form>

              {localAds.length > 0 && (
                <div className="pt-2 space-y-2">
                  {localAds.map((ad) => (
                    <div
                      key={ad.id}
                      className="rounded-xl bg-[#0A0A0A] border border-white/10 p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">
                          {ad.businessName}
                        </p>
                        <p className="text-[11px] text-neutral-400">
                          Slot: {ad.position === 'top_home' ? 'Top of Home' : 'In-Feed'}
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

            {/* Admin Security: Password-Only Login Management */}
            <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#E50914]" />
                <h2 className="font-display text-base font-bold text-white">
                  Admin Password (Password-Only Login)
                </h2>
              </div>
              <p className="text-xs text-neutral-400">
                No Secret Key is required anymore. Your login stays remembered across reloads and restarts until you click LOGOUT.
              </p>
              <form onSubmit={handleChangeAdminPassword} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="password"
                  minLength={4}
                  maxLength={100}
                  value={newAdminPassword}
                  onChange={(e) => setNewAdminPassword(e.target.value)}
                  placeholder="Set new Admin Password (min 4 chars)"
                  aria-label="New Admin Password"
                  className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 focus:border-[#E50914] focus:outline-none text-xs sm:text-sm text-white"
                />
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="min-h-[42px] px-4 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-50 text-white text-xs font-semibold shrink-0"
                >
                  {savingPassword ? 'Saving...' : 'Update Password'}
                </button>
              </form>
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

      {/* Admin Bottom Navigation (6 tabs) */}
      <nav
        aria-label="Admin navigation"
        className="fixed bottom-0 inset-x-0 z-40 bg-[#0F0F10]/95 backdrop-blur-md border-t border-white/10"
      >
        <div className="max-w-5xl mx-auto grid grid-cols-6 h-16">
          {(
            [
              { key: 'dashboard', label: 'Dashboard', icon: Layers },
              { key: 'movies', label: 'Movies', icon: Film },
              { key: 'series', label: 'Series', icon: Clapperboard },
              { key: 'trailers', label: 'Trailers', icon: Video },
              { key: 'requests', label: 'Requests', icon: Inbox },
              { key: 'ads', label: 'Ads', icon: Megaphone },
            ] as const
          ).map(({ key, label, icon: Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`relative flex flex-col items-center justify-center gap-1 text-[10px] sm:text-[11px] font-medium transition-colors ${
                  active ? 'text-[#E50914]' : 'text-neutral-400 hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{label}</span>
                {key === 'requests' && openInboxCount > 0 && (
                  <span className="absolute top-1.5 right-3 min-w-[16px] h-4 px-1 rounded-full bg-[#E50914] text-white text-[9px] font-extrabold flex items-center justify-center tabular-nums">
                    {openInboxCount}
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

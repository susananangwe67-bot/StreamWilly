import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clapperboard,
  Eye,
  FileArchive,
  Film,
  Flag,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  Megaphone,
  Plus,
  RotateCcw,
  Settings,
  ShieldAlert,
  Trash2,
  Upload,
  Users,
  Video,
  Youtube,
} from 'lucide-react';
import type {
  AdConfig,
  AdminStats,
  CategoryKey,
  ChannelRecord,
  LocalAd,
  MovieItem,
  ReelItem,
  SeriesItem,
} from '../types/streamwilly';

type AdminTab = 'dashboard' | 'movies' | 'series' | 'reels' | 'ads' | 'settings';

const ADMIN_SESSION_KEY = 'streamwilly_admin_session_v1';

interface StoredAdminSession {
  token: string;
  expiresAt: number;
}

function readStoredAdminToken(): string | null {
  try {
    const raw = localStorage.getItem(ADMIN_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredAdminSession;
    if (
      parsed &&
      typeof parsed.token === 'string' &&
      typeof parsed.expiresAt === 'number' &&
      parsed.expiresAt > Date.now()
    ) {
      return parsed.token;
    }
    localStorage.removeItem(ADMIN_SESSION_KEY);
    return null;
  } catch {
    return null;
  }
}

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
  if (views >= 1_000_000) {
    return `${(views / 1_000_000).toFixed(1)}M`;
  }
  if (views >= 1_000) {
    return `${Math.round(views / 1_000)}k`;
  }
  return String(views);
}

export const AdminView: React.FC<AdminViewProps> = ({
  onExitAdmin,
  onCatalogMutated,
}) => {
  const [token, setToken] = useState<string | null>(() => readStoredAdminToken());
  const [passwordInput, setPasswordInput] = useState('');
  const [secretInput, setSecretInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [movies, setMovies] = useState<MovieItem[]>([]);
  const [series, setSeries] = useState<SeriesItem[]>([]);
  const [reels, setReels] = useState<ReelItem[]>([]);
  const [channels, setChannels] = useState<ChannelRecord[]>([]);
  const [localAds, setLocalAds] = useState<LocalAd[]>([]);
  const [adConfig, setAdConfig] = useState<AdConfig | null>(null);
  const [ytConfigured, setYtConfigured] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Channel import state
  const [channelInput, setChannelInput] = useState('');
  const [channelCategory, setChannelCategory] =
    useState<Exclude<CategoryKey, 'All'>>('Hollywood Action');
  const [importingChannel, setImportingChannel] = useState(false);

  // Add movie state
  const [movieTitle, setMovieTitle] = useState('');
  const [movieYtUrl, setMovieYtUrl] = useState('');
  const [movieDurationMins, setMovieDurationMins] = useState('95');
  const [movieCategory, setMovieCategory] =
    useState<Exclude<CategoryKey, 'All'>>('Hollywood Action');
  const [movieYear, setMovieYear] = useState('2024');
  const [movieDesc, setMovieDesc] = useState('');

  // Series & Episode state
  const [seriesTitle, setSeriesTitle] = useState('');
  const [seriesCategory, setSeriesCategory] =
    useState<Exclude<CategoryKey, 'All'>>('Hollywood Action');
  const [seriesYear, setSeriesYear] = useState('2024');
  const [seriesGenres, setSeriesGenres] = useState('Thriller, Drama');
  const [seriesDesc, setSeriesDesc] = useState('');

  const [epSeriesId, setEpSeriesId] = useState('');
  const [epSeasonNum, setEpSeasonNum] = useState('1');
  const [epNumber, setEpNumber] = useState('1');
  const [epTitle, setEpTitle] = useState('');
  const [epYtUrl, setEpYtUrl] = useState('');
  const [epDurationMins, setEpDurationMins] = useState('45');
  const [epDesc, setEpDesc] = useState('');

  // Local Ad state
  const [adBusiness, setAdBusiness] = useState('');
  const [adTagline, setAdTagline] = useState('');
  const [adLink, setAdLink] = useState('https://');
  const [adPosition, setAdPosition] = useState<'top_home' | 'in_feed'>('top_home');
  const [adImageData, setAdImageData] = useState('');
  const [adImageLabel, setAdImageLabel] = useState('');

  // AdMob Unit IDs edit
  const [bannerIdInput, setBannerIdInput] = useState('');
  const [interstitialIdInput, setInterstitialIdInput] = useState('');

  const flashSuccess = (msg: string) => {
    setErrorMessage(null);
    setStatusMessage(msg);
    window.setTimeout(() => setStatusMessage(null), 4000);
  };

  const flashError = (msg: string) => {
    setStatusMessage(null);
    setErrorMessage(msg);
  };

  const handleAdminLogout = useCallback(() => {
    localStorage.removeItem(ADMIN_SESSION_KEY);
    setToken(null);
    setPasswordInput('');
    setSecretInput('');
    setAuthError(null);
  }, []);

  const loadOverview = useCallback(
    async (authToken: string) => {
      const resp = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (resp.status === 401) {
        handleAdminLogout();
        return;
      }
      if (!resp.ok) return;
      const data = await resp.json();
      setStats(data.stats);
      setMovies(data.movies);
      setSeries(data.series);
      setReels(data.reels || []);
      setChannels(data.channels);
      setLocalAds(data.localAds);
      setAdConfig(data.adConfig);
      setYtConfigured(Boolean(data.youtubeApiConfigured));
      setBannerIdInput(data.adConfig.bannerUnitId);
      setInterstitialIdInput(data.adConfig.interstitialUnitId);
      if (data.series.length > 0 && !epSeriesId) {
        setEpSeriesId(data.series[0].id);
      }
    },
    [epSeriesId, handleAdminLogout]
  );

  useEffect(() => {
    if (token) {
      loadOverview(token);
    }
  }, [token, loadOverview]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const resp = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          password: passwordInput,
          secretValue: secretInput,
        }),
      });
      const data = (await resp.json()) as {
        token?: string;
        expiresAt?: number;
        error?: string;
      };
      if (!resp.ok || !data.token) {
        setAuthError(data.error || 'Wrong Password or Secret Value');
      } else {
        const expiresAt = data.expiresAt || Date.now() + 24 * 60 * 60 * 1000;
        localStorage.setItem(
          ADMIN_SESSION_KEY,
          JSON.stringify({ token: data.token, expiresAt })
        );
        setPasswordInput('');
        setSecretInput('');
        setToken(data.token);
      }
    } catch {
      setAuthError('Wrong Password or Secret Value');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleDeleteReel = async (reel: ReelItem) => {
    if (!token) return;
    const resp = await fetch(`/api/admin/reels/${encodeURIComponent(reel.id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await resp.json();
    if (resp.ok) {
      setReels(data.reels || []);
      setStats(data.stats);
      flashSuccess(`Deleted reel "${reel.title}".`);
      onCatalogMutated();
    } else {
      flashError(data.error || 'Could not delete reel.');
    }
  };

  const handleRestoreReel = async (reel: ReelItem) => {
    if (!token) return;
    const resp = await fetch(
      `/api/admin/reels/${encodeURIComponent(reel.id)}/restore`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    const data = await resp.json();
    if (resp.ok) {
      setReels(data.reels || []);
      setStats(data.stats);
      flashSuccess(`Restored reel "${reel.title}" to FunZone.`);
      onCatalogMutated();
    } else {
      flashError(data.error || 'Could not restore reel.');
    }
  };

  const handleDownloadAdminZip = async () => {
    if (!token) return;
    setDownloadingZip(true);
    try {
      const resp = await fetch('/api/download-zip', {
        headers: { Authorization: `Bearer ${token}` },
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

  const handleImportChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !channelInput.trim()) return;
    setImportingChannel(true);
    try {
      const resp = await fetch('/api/admin/import-channel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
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
          `Scanned ${data.scannedCount} uploads from ${data.channelTitle}: imported ${data.importedCount} valid full movies/episodes.`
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
    if (!token) return;
    const resp = await fetch(`/api/admin/movies/${encodeURIComponent(movie.id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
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
    if (!token) return;
    const resp = await fetch(`/api/admin/movies/${encodeURIComponent(movie.id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await resp.json();
    if (resp.ok) {
      setMovies((prev) => prev.filter((m) => m.id !== movie.id));
      setStats(data.stats);
      flashSuccess(`Deleted "${movie.title}".`);
      onCatalogMutated();
    }
  };

  const handleCreateMovie = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const resp = await fetch('/api/admin/movies', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        title: movieTitle,
        youtubeUrl: movieYtUrl,
        durationMinutes: Number(movieDurationMins),
        category: movieCategory,
        year: Number(movieYear),
        description: movieDesc,
        frontPage: true,
      }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      flashError(data.error || 'Could not add movie.');
      return;
    }
    setMovies((prev) => [data.movie, ...prev]);
    setStats(data.stats);
    setMovieTitle('');
    setMovieYtUrl('');
    setMovieDesc('');
    flashSuccess(`Added "${data.movie.title}" to catalog.`);
    onCatalogMutated();
  };

  const handleCreateSeries = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const resp = await fetch('/api/admin/series', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        title: seriesTitle,
        year: Number(seriesYear),
        category: seriesCategory,
        genres: seriesGenres,
        description: seriesDesc,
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
    setSeriesDesc('');
    flashSuccess(`Created series "${data.series.title}".`);
    onCatalogMutated();
  };

  const handleAddEpisode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !epSeriesId) return;
    const resp = await fetch(
      `/api/admin/series/${encodeURIComponent(epSeriesId)}/episodes`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          seasonNumber: Number(epSeasonNum),
          episodeNumber: Number(epNumber),
          title: epTitle,
          youtubeUrl: epYtUrl,
          durationMinutes: Number(epDurationMins),
          description: epDesc,
        }),
      }
    );
    const data = await resp.json();
    if (!resp.ok) {
      flashError(data.error || 'Could not add episode.');
      return;
    }
    setSeries((prev) =>
      prev.map((s) => (s.id === epSeriesId ? data.series : s))
    );
    setEpTitle('');
    setEpYtUrl('');
    setEpDesc('');
    flashSuccess(`Added episode to Season ${epSeasonNum}.`);
    onCatalogMutated();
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
    if (!token) return;
    const resp = await fetch('/api/admin/local-ads', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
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
    if (!token) return;
    const resp = await fetch(`/api/admin/local-ads/${encodeURIComponent(ad.id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ active: !ad.active }),
    });
    const data = await resp.json();
    if (resp.ok) {
      setLocalAds(data.localAds);
      onCatalogMutated();
    }
  };

  const handleDeleteLocalAd = async (adId: string) => {
    if (!token) return;
    const resp = await fetch(`/api/admin/local-ads/${encodeURIComponent(adId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await resp.json();
    if (resp.ok) {
      setLocalAds(data.localAds);
      flashSuccess('Local ad removed.');
      onCatalogMutated();
    }
  };

  const handleUpdateAdConfig = async (patch: Partial<AdConfig>) => {
    if (!token) return;
    const resp = await fetch('/api/admin/ad-config', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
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

  // Auth Gate Screen (Password + Secret Value)
  if (!token) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-[#141414] border border-white/10 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-display text-2xl font-extrabold text-white">
                Stream<span className="text-[#E50914]">Willy</span>
              </span>
            </div>
            <span className="px-2.5 py-1 rounded-md border border-[#E50914]/60 bg-[#E50914]/15 text-[#ff6b72] text-[10px] font-bold uppercase tracking-wider">
              ADMIN ONLY
            </span>
          </div>

          <div className="space-y-1">
            <h1 className="font-display text-xl font-bold text-white flex items-center gap-2">
              <Lock className="w-5 h-5 text-[#E50914]" />
              <span>Admin Sign In</span>
            </h1>
            <p className="text-xs text-neutral-400">
              Enter your Admin Password and Secret Value. Session stays signed in for 24 hours.
            </p>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-3">
            <div>
              <label
                htmlFor="admin-password"
                className="block text-[11px] font-semibold text-neutral-300 mb-1"
              >
                Admin Password
              </label>
              <input
                id="admin-password"
                type="password"
                required
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Enter Admin Password"
                className="w-full min-h-[46px] px-4 rounded-xl bg-[#0A0A0A] border border-white/15 focus:border-[#E50914] focus:outline-none text-sm text-white"
              />
            </div>

            <div>
              <label
                htmlFor="admin-secret"
                className="block text-[11px] font-semibold text-neutral-300 mb-1"
              >
                Secret Value
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="admin-secret"
                  type="password"
                  required
                  value={secretInput}
                  onChange={(e) => setSecretInput(e.target.value)}
                  placeholder="Enter Secret Value"
                  className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-[#0A0A0A] border border-white/15 focus:border-[#E50914] focus:outline-none text-sm text-white"
                />
              </div>
            </div>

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
              {authSubmitting ? 'Verifying...' : 'Unlock Admin Panel'}
            </button>
          </form>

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

  const reportedReels = reels.filter((r) => r.reports.length > 0 || r.autoHidden);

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
            Admin Dashboard <span className="text-[#ff6b72]">· Manage content</span>
          </p>
          <div className="flex items-center gap-2 shrink-0">
            {reportedReels.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('reels')}
                className="min-h-[36px] px-3 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>{reportedReels.length} Reported</span>
              </button>
            )}
            {adConfig && (
              <button
                type="button"
                onClick={() => handleUpdateAdConfig({ adsEnabled: !adConfig.adsEnabled })}
                aria-label="Toggle all ads ON or OFF"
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
            {/* 3 Stat Cards matching Reference Image 4 */}
            {stats && (
              <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
                <div className="rounded-2xl bg-[#141414] border border-white/10 p-3 sm:p-4 space-y-1.5">
                  <Clapperboard className="w-5 h-5 text-[#E50914]" />
                  <p className="text-[11px] sm:text-xs text-neutral-400 whitespace-nowrap">
                    Total Movies
                  </p>
                  <p className="font-display text-xl sm:text-3xl font-extrabold text-white tabular-nums">
                    {stats.totalMovies.toLocaleString()}
                  </p>
                  <p className="text-[10px] sm:text-[11px] text-emerald-400 tabular-nums whitespace-nowrap">
                    ↑ {stats.weeklyMoviesDelta} this week
                  </p>
                </div>

                <div className="rounded-2xl bg-[#141414] border border-white/10 p-3 sm:p-4 space-y-1.5">
                  <Users className="w-5 h-5 text-[#E50914]" />
                  <p className="text-[11px] sm:text-xs text-neutral-400 whitespace-nowrap">
                    Total Users
                  </p>
                  <p className="font-display text-xl sm:text-3xl font-extrabold text-white tabular-nums">
                    {stats.totalUsers.toLocaleString()}
                  </p>
                  <p className="text-[10px] sm:text-[11px] text-emerald-400 tabular-nums whitespace-nowrap">
                    ↑ {stats.weeklyUsersDelta} this wk
                  </p>
                </div>

                <div className="rounded-2xl bg-[#141414] border border-white/10 p-3 sm:p-4 space-y-1.5">
                  <Eye className="w-5 h-5 text-[#E50914]" />
                  <p className="text-[11px] sm:text-xs text-neutral-400 whitespace-nowrap">
                    Total Views
                  </p>
                  <p className="font-display text-xl sm:text-3xl font-extrabold text-white tabular-nums">
                    {formatCompactViews(stats.totalViews)}
                  </p>
                  <p className="text-[10px] sm:text-[11px] text-emerald-400 tabular-nums whitespace-nowrap">
                    ↑ 312k this wk
                  </p>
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
                  {ytConfigured ? 'API Key Active' : 'Set YOUTUBE_API_KEY in Secrets'}
                </span>
              </div>
              <p className="text-xs text-neutral-400">
                Auto-imports only Full Movies (&gt;40m) and Full Episodes (&gt;20m), excluding trailers, teasers, clips, and shorts.
              </p>

              <form onSubmit={handleImportChannel} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={channelInput}
                  onChange={(e) => setChannelInput(e.target.value)}
                  placeholder="Paste YouTube channel ID or URL... e.g. UCk...8xyz"
                  aria-label="YouTube channel ID or URL"
                  className="flex-1 min-h-[46px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 focus:border-[#E50914] focus:outline-none text-sm text-white placeholder:text-neutral-500"
                />
                <select
                  value={channelCategory}
                  onChange={(e) =>
                    setChannelCategory(e.target.value as Exclude<CategoryKey, 'All'>)
                  }
                  aria-label="Channel category"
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
                  className="min-h-[46px] px-4 rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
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

            {/* Manage Movies Section */}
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
                  View all →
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
                          Uploaded {movie.uploadedAt} · Channel: {movie.channelTitle} ·{' '}
                          {movie.durationLabel}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2 pt-1 sm:pt-0">
                      <label className="inline-flex items-center gap-2 text-xs text-neutral-300 cursor-pointer">
                        <span>Front Page</span>
                        <input
                          type="checkbox"
                          checked={movie.frontPage}
                          onChange={() =>
                            handleMovieToggle(movie, { frontPage: !movie.frontPage })
                          }
                          aria-label={`Front Page toggle for ${movie.title}`}
                          className="accent-[#E50914] w-4 h-4"
                        />
                      </label>

                      <button
                        type="button"
                        onClick={() =>
                          handleMovieToggle(movie, { approved: !movie.approved })
                        }
                        aria-label={
                          movie.approved
                            ? `Unapprove ${movie.title}`
                            : `Approve ${movie.title}`
                        }
                        className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                          movie.approved
                            ? 'bg-neutral-700 text-neutral-200 hover:bg-neutral-600'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{movie.approved ? 'Approved' : 'Approve'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteMovie(movie)}
                        aria-label={`Delete ${movie.title}`}
                        className="min-h-[36px] px-2.5 rounded-lg border border-red-500/40 bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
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
            <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3">
              <h2 className="font-display text-base font-bold text-white">
                Add Full Movie (&gt; 40 minutes)
              </h2>
              <form onSubmit={handleCreateMovie} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={movieTitle}
                  onChange={(e) => setMovieTitle(e.target.value)}
                  placeholder="Movie Title"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                <input
                  type="text"
                  required
                  value={movieYtUrl}
                  onChange={(e) => setMovieYtUrl(e.target.value)}
                  placeholder="YouTube URL or Video ID"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                <input
                  type="number"
                  min={41}
                  required
                  value={movieDurationMins}
                  onChange={(e) => setMovieDurationMins(e.target.value)}
                  placeholder="Duration (minutes > 40)"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                <select
                  value={movieCategory}
                  onChange={(e) =>
                    setMovieCategory(e.target.value as Exclude<CategoryKey, 'All'>)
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
                  value={movieYear}
                  onChange={(e) => setMovieYear(e.target.value)}
                  placeholder="Release Year"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                <input
                  type="text"
                  value={movieDesc}
                  onChange={(e) => setMovieDesc(e.target.value)}
                  placeholder="Short synopsis"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 min-h-[44px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-sm font-semibold"
                >
                  Publish Full Movie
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
                    <div className="flex items-center gap-2">
                      <span className="font-display text-sm font-bold text-white truncate">
                        {movie.title}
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
            <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3">
              <h2 className="font-display text-base font-bold text-white">
                Create New Series
              </h2>
              <form onSubmit={handleCreateSeries} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={seriesTitle}
                  onChange={(e) => setSeriesTitle(e.target.value)}
                  placeholder="Series Title"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                <select
                  value={seriesCategory}
                  onChange={(e) =>
                    setSeriesCategory(e.target.value as Exclude<CategoryKey, 'All'>)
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
                  value={seriesYear}
                  onChange={(e) => setSeriesYear(e.target.value)}
                  placeholder="Year"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                <input
                  type="text"
                  value={seriesGenres}
                  onChange={(e) => setSeriesGenres(e.target.value)}
                  placeholder="Genres (comma separated)"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                <input
                  type="text"
                  value={seriesDesc}
                  onChange={(e) => setSeriesDesc(e.target.value)}
                  placeholder="Series description"
                  className="sm:col-span-2 min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 min-h-[44px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-sm font-semibold"
                >
                  Create Series
                </button>
              </form>
            </section>

            <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3">
              <h2 className="font-display text-base font-bold text-white">
                Add YouTube Episode to Season (&gt; 20 minutes)
              </h2>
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
                <input
                  type="text"
                  required
                  value={epYtUrl}
                  onChange={(e) => setEpYtUrl(e.target.value)}
                  placeholder="YouTube URL or Video ID"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                <input
                  type="number"
                  min={21}
                  required
                  value={epDurationMins}
                  onChange={(e) => setEpDurationMins(e.target.value)}
                  placeholder="Duration (minutes > 20)"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                <input
                  type="text"
                  value={epDesc}
                  onChange={(e) => setEpDesc(e.target.value)}
                  placeholder="Episode description"
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 min-h-[44px] rounded-xl bg-white text-black hover:bg-neutral-200 text-sm font-semibold"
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
                      {ser.seasons.reduce((sum, sn) => sum + sn.episodes.length, 0)}{' '}
                      Episodes
                    </p>
                  </div>
                </div>
              ))}
            </section>
          </div>
        )}

        {activeTab === 'reels' && (
          <div className="space-y-5">
            <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
                  <Flag className="w-4 h-4 text-amber-400" />
                  <span>Reported &amp; Auto-Hidden Reels ({reportedReels.length})</span>
                </h2>
                <span className="text-[11px] text-neutral-400">
                  3+ reports auto-hide
                </span>
              </div>

              {reportedReels.length === 0 ? (
                <p className="text-xs text-neutral-400">
                  No reported reels awaiting review.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {reportedReels.map((reel) => (
                    <div
                      key={reel.id}
                      className="rounded-xl bg-[#0A0A0A] border border-amber-500/30 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={reel.posterUrl}
                          alt={reel.title}
                          className="w-14 h-16 rounded-lg object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-display text-sm font-bold text-white truncate">
                              {reel.title}
                            </h3>
                            {reel.autoHidden && (
                              <span className="px-2 py-0.5 rounded bg-red-500/20 text-red-300 text-[10px] font-bold">
                                Auto-Hidden
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold tabular-nums">
                              {reel.reports.length} Reports
                            </span>
                          </div>
                          <p className="text-[11px] text-neutral-400 truncate mt-0.5">
                            By @{reel.authorUsername} · {reel.caption}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleRestoreReel(reel)}
                          className="min-h-[36px] px-3 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Restore</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteReel(reel)}
                          aria-label={`Delete reel ${reel.title}`}
                          className="min-h-[36px] px-3 rounded-lg bg-red-500/15 hover:bg-red-500/25 text-red-400 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="space-y-2.5">
              <h2 className="font-display text-base font-bold text-white">
                All FunZone Reels ({reels.length})
              </h2>
              {reels.map((reel) => (
                <div
                  key={reel.id}
                  className="rounded-2xl bg-[#141414] border border-white/10 p-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={reel.posterUrl}
                      alt={reel.title}
                      className="w-12 h-14 rounded-lg object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="font-display text-sm font-bold text-white truncate">
                        {reel.title}
                      </p>
                      <p className="text-[11px] text-neutral-400 truncate">
                        @{reel.authorUsername} · {reel.likes.length} likes ·{' '}
                        {reel.comments.length} comments · {reel.reports.length} reports
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteReel(reel)}
                    aria-label={`Delete reel ${reel.title}`}
                    className="min-h-[36px] px-3 rounded-lg border border-red-500/40 bg-red-500/10 hover:bg-red-500/20 text-red-400 text-xs font-semibold inline-flex items-center gap-1 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              ))}
            </section>
          </div>
        )}

        {activeTab === 'ads' && adConfig && (
          <div className="space-y-5">
            {/* Master Ads ON/OFF & AdMob IDs */}
            <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-white">
                    Google AdMob Monetization
                  </h2>
                  <p className="text-xs text-neutral-400">
                    Global ON/OFF switch and unit IDs (Banner, Interstitial, Native).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleUpdateAdConfig({ adsEnabled: !adConfig.adsEnabled })
                  }
                  className={`min-h-[40px] px-4 rounded-xl text-xs font-bold transition-colors ${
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

            {/* Manage Local Business Ads */}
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
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={ad.imageUrl}
                          alt={ad.businessName}
                          referrerPolicy="no-referrer"
                          className="w-16 h-12 rounded-lg object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate">
                            {ad.businessName}
                          </p>
                          <p className="text-[11px] text-neutral-400">
                            Slot: {ad.position === 'top_home' ? 'Top of Home' : 'In-Feed'}
                          </p>
                        </div>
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
                          aria-label={`Delete local ad ${ad.businessName}`}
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
          </div>
        )}

        {activeTab === 'settings' && (
          <section className="rounded-2xl bg-[#141414] border border-white/10 p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-white">
              Admin Session, Code Export &amp; Integration Health
            </h2>
            <ul className="space-y-2 text-xs text-neutral-300">
              <li>
                Session Persistence:{' '}
                <strong className="text-white">
                  Signed in for 24 hours (localStorage protected)
                </strong>
              </li>
              <li>
                YouTube Data API v3:{' '}
                <strong className="text-white">
                  {ytConfigured ? 'Configured via server Secrets' : 'Not configured yet (add YOUTUBE_API_KEY)'}
                </strong>
              </li>
              <li>
                AdMob Integration:{' '}
                <strong className="text-white">
                  {adConfig?.adsEnabled ? 'Active' : 'Paused'} ({adConfig?.bannerUnitId})
                </strong>
              </li>
              <li>
                FunZone Safety:{' '}
                <strong className="text-white">
                  {stats?.totalReels ?? reels.length} Reels · {reportedReels.length} Reported
                </strong>
              </li>
            </ul>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={downloadingZip}
                onClick={handleDownloadAdminZip}
                className="min-h-[42px] px-4 rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <FileArchive className="w-4 h-4" />
                <span>
                  {downloadingZip
                    ? 'Packaging ZIP...'
                    : 'Download Full App Code (.zip)'}
                </span>
              </button>
              <button
                type="button"
                onClick={handleAdminLogout}
                className="min-h-[42px] px-4 rounded-xl bg-red-500/15 border border-red-500/30 text-red-400 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <LogOut className="w-4 h-4" />
                <span>LOGOUT</span>
              </button>
            </div>
          </section>
        )}
      </div>

      {/* Admin Bottom Navigation */}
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
              { key: 'reels', label: 'Reels', icon: Video },
              { key: 'ads', label: 'Ads', icon: Megaphone },
              { key: 'settings', label: 'Code', icon: Settings },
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
                {key === 'reels' && reportedReels.length > 0 && (
                  <span className="absolute top-1.5 right-3 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-black text-[9px] font-extrabold flex items-center justify-center">
                    {reportedReels.length}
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

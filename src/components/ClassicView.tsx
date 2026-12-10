import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clapperboard,
  Download,
  Eye,
  Film,
  HardDrive,
  Loader2,
  Play,
  Search,
  Sparkles,
  Tv,
  User,
  WifiOff,
} from 'lucide-react';
import {
  HOMEPAGE_FILTER_CHIPS,
  type HomeFilterKey,
  type OfflineDownloadItem,
  type UserAccountPublic,
} from '../types/streamwilly';
import {
  filterClassicOfflineItems,
  formatArchiveDownloadsCount,
  type ClassicArchiveCatalogPayload,
  type ClassicArchiveItem,
} from '../utils/archiveOrgClassic';
import { PWAInstallHeaderButton, useOnlineStatus } from './PWAInstallControls';

export interface LiveMovieDownloadProgress {
  progress: number;
  status: 'downloading' | 'done' | 'error';
}

interface ClassicViewProps {
  classicCatalog: ClassicArchiveCatalogPayload | null;
  classicLoading: boolean;
  classicError: string | null;
  offlineDownloads: OfflineDownloadItem[];
  liveMovieDownloads: Record<string, LiveMovieDownloadProgress>;
  resolvingItemId: string | null;
  user: UserAccountPublic | null;
  onRetryLoad: () => void;
  onBackHome: () => void;
  onOpenBongoMovies: () => void;
  onSelectFilter: (filter: HomeFilterKey) => void;
  onOpenSearch: () => void;
  onOpenProfile: () => void;
  onOpenMyDownloads: () => void;
  onPlayClassicMovie: (item: ClassicArchiveItem) => void;
  onPlayClassicSeries: (item: ClassicArchiveItem) => void;
  onPlayOfflineItem: (download: OfflineDownloadItem) => void;
  onOpenClassicMovieDetails: (item: ClassicArchiveItem) => void;
  onDownloadClassicMovie: (item: ClassicArchiveItem) => void;
  onDownloadClassicSeries: (item: ClassicArchiveItem) => void;
  onSecretLogoTap?: () => void;
}

const PAGE_SIZE = 36;

interface ClassicPosterThumbProps {
  title: string;
  posterUrl: string;
  fallbackPosterUrl: string;
}

const ClassicPosterThumb: React.FC<ClassicPosterThumbProps> = ({
  title,
  posterUrl,
  fallbackPosterUrl,
}) => {
  const [attempt, setAttempt] = useState<0 | 1 | 2>(0);
  const activeSrc =
    attempt === 0 ? posterUrl : attempt === 1 ? fallbackPosterUrl : '';

  if (attempt === 2 || !activeSrc) {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#19191c] via-[#1c0c0f] to-[#0a0a0a] flex flex-col items-center justify-center p-3 text-center">
        <Film className="w-7 h-7 text-[#E50914] mb-2 opacity-90" />
        <span className="font-display text-xs font-bold text-white uppercase tracking-wide line-clamp-3">
          {title}
        </span>
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={title}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => {
        setAttempt((prev) => (prev === 0 ? 1 : 2));
      }}
      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
    />
  );
};

export const ClassicView: React.FC<ClassicViewProps> = ({
  classicCatalog,
  classicLoading,
  classicError,
  offlineDownloads,
  liveMovieDownloads,
  resolvingItemId,
  user,
  onRetryLoad,
  onBackHome,
  onOpenBongoMovies,
  onSelectFilter,
  onOpenSearch,
  onOpenProfile,
  onOpenMyDownloads,
  onPlayClassicMovie,
  onPlayClassicSeries,
  onPlayOfflineItem,
  onOpenClassicMovieDetails,
  onDownloadClassicMovie,
  onDownloadClassicSeries,
  onSecretLogoTap,
}) => {
  // Default division tab is always Movies
  const [divisionTab, setDivisionTab] = useState<'movies' | 'series'>('movies');
  const [movieSubFilter, setMovieSubFilter] = useState<'all' | 'color' | 'bw'>('all');
  const [sortMode, setSortMode] = useState<'downloads' | 'year_desc' | 'year_asc'>(
    'downloads'
  );
  const [localQuery, setLocalQuery] = useState('');
  const [colorLimit, setColorLimit] = useState(PAGE_SIZE);
  const [bwLimit, setBwLimit] = useState(PAGE_SIZE);
  const [seriesLimit, setSeriesLimit] = useState(PAGE_SIZE);
  const isOnline = useOnlineStatus();

  const completedDownloads = useMemo(
    () => offlineDownloads.filter((d) => d.status === 'downloaded'),
    [offlineDownloads]
  );

  const downloadByContentId = useMemo(() => {
    const map = new Map<string, OfflineDownloadItem>();
    for (const d of completedDownloads) {
      if (!map.has(d.contentId)) map.set(d.contentId, d);
      if (d.seriesId && !map.has(d.seriesId)) map.set(d.seriesId, d);
    }
    return map;
  }, [completedDownloads]);

  const applyFilterAndSort = useMemo(() => {
    const needle = localQuery.trim().toLowerCase();
    return (list: ClassicArchiveItem[]): ClassicArchiveItem[] => {
      const searched = needle
        ? list.filter(
            (item) =>
              item.title.toLowerCase().includes(needle) ||
              item.category.toLowerCase().includes(needle) ||
              String(item.year || '').includes(needle)
          )
        : list;

      if (sortMode === 'year_desc') {
        return [...searched].sort(
          (a, b) => (b.year || 0) - (a.year || 0) || b.downloads - a.downloads
        );
      }
      if (sortMode === 'year_asc') {
        return [...searched].sort(
          (a, b) => (a.year || 9999) - (b.year || 9999) || b.downloads - a.downloads
        );
      }
      return [...searched].sort(
        (a, b) => b.downloads - a.downloads || (b.year || 0) - (a.year || 0)
      );
    };
  }, [localQuery, sortMode]);

  const rawColorMovies = useMemo(() => {
    const list = classicCatalog?.colorMovies || [];
    return isOnline ? list : filterClassicOfflineItems(list, offlineDownloads);
  }, [classicCatalog?.colorMovies, isOnline, offlineDownloads]);

  const rawBwMovies = useMemo(() => {
    const list = classicCatalog?.bwMovies || [];
    return isOnline ? list : filterClassicOfflineItems(list, offlineDownloads);
  }, [classicCatalog?.bwMovies, isOnline, offlineDownloads]);

  const rawSeries = useMemo(() => {
    const list = classicCatalog?.series || [];
    return isOnline ? list : filterClassicOfflineItems(list, offlineDownloads);
  }, [classicCatalog?.series, isOnline, offlineDownloads]);

  const visibleColorMovies = useMemo(
    () => applyFilterAndSort(rawColorMovies),
    [applyFilterAndSort, rawColorMovies]
  );
  const visibleBwMovies = useMemo(
    () => applyFilterAndSort(rawBwMovies),
    [applyFilterAndSort, rawBwMovies]
  );
  const visibleSeries = useMemo(
    () => applyFilterAndSort(rawSeries),
    [applyFilterAndSort, rawSeries]
  );

  const totalMoviesCount = visibleColorMovies.length + visibleBwMovies.length;

  const renderMovieCard = (movie: ClassicArchiveItem) => {
    const downloadedRecord = downloadByContentId.get(movie.id);
    const liveState = liveMovieDownloads[movie.id];
    const isDownloading = liveState?.status === 'downloading';
    const isDownloaded = Boolean(downloadedRecord) || liveState?.status === 'done';
    const isResolving = resolvingItemId === movie.id;

    return (
      <article
        key={movie.id}
        data-testid={`classic-movie-card-${movie.identifier}`}
        className="group rounded-2xl bg-[#141414] border border-white/10 overflow-hidden flex flex-col justify-between transition-colors hover:border-white/25"
      >
        {/* Poster & Metadata */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => onOpenClassicMovieDetails(movie)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenClassicMovieDetails(movie);
            }
          }}
          aria-label={`Open ${movie.title}`}
          className="cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E50914]"
        >
          <div className="relative aspect-[3/4] w-full bg-[#181818] overflow-hidden">
            <ClassicPosterThumb
              title={movie.title}
              posterUrl={movie.posterUrl}
              fallbackPosterUrl={movie.fallbackPosterUrl}
            />
            {isDownloaded && (
              <span
                data-testid={`classic-downloaded-badge-${movie.identifier}`}
                className="absolute top-2 left-2 px-2 py-1 rounded-lg bg-emerald-600/95 text-white text-[10px] font-extrabold inline-flex items-center gap-1 shadow"
              >
                <CheckCircle2 className="w-3 h-3" />
                <span>Downloaded ✓</span>
              </span>
            )}
          </div>

          <div className="p-3 pb-2 space-y-1">
            <h3 className="font-display text-xs sm:text-sm font-bold text-white uppercase leading-snug line-clamp-1 group-hover:text-[#E50914] transition-colors">
              {movie.title}
            </h3>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-neutral-400 tabular-nums">
              <span className="font-semibold text-neutral-200">
                {movie.year || 'Classic'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <Eye className="w-3 h-3 text-neutral-400" />
                <span>{formatArchiveDownloadsCount(movie.downloads)}</span>
              </span>
            </div>
            <p className="text-[11px] font-medium text-[#ff6b72] truncate">
              {movie.category} · {movie.durationLabel}
            </p>
          </div>
        </div>

        {/* Direct Play & Safe In-App Download ONLY (Zero Share / Export / Copy) */}
        <div className="px-3 pb-3 pt-1 space-y-2">
          {isDownloading && liveState && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px] font-bold text-white tabular-nums">
                <span>Saving offline...</span>
                <span>{liveState.progress}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[#E50914] transition-all"
                  style={{ width: `${liveState.progress}%` }}
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={isResolving}
              onClick={() => {
                if (!isOnline && downloadedRecord) {
                  onPlayOfflineItem(downloadedRecord);
                } else {
                  onPlayClassicMovie(movie);
                }
              }}
              data-testid={`classic-play-btn-${movie.identifier}`}
              className="min-h-[40px] px-2.5 rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-70 text-white text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors"
            >
              {isResolving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Play className="w-3.5 h-3.5 fill-current shrink-0" />
              )}
              <span>Play</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (isDownloaded) {
                  onOpenMyDownloads();
                } else {
                  onDownloadClassicMovie(movie);
                }
              }}
              data-testid={`classic-download-btn-${movie.identifier}`}
              className={`min-h-[40px] px-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors ${
                isDownloaded
                  ? 'bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30'
                  : 'bg-white/10 hover:bg-white/15 text-white'
              }`}
            >
              {isDownloaded ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Downloaded ✓</span>
                </>
              ) : isDownloading && liveState ? (
                <span className="tabular-nums">{liveState.progress}%</span>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>Download</span>
                </>
              )}
            </button>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div
      data-testid="classic-page"
      className="w-full max-w-7xl mx-auto px-4 pt-3 pb-24 space-y-5 select-none"
    >
      {/* Top Bar */}
      <header className="relative flex items-center justify-between gap-2 h-12">
        <button
          type="button"
          onClick={onSecretLogoTap}
          aria-label="StreamWilly"
          className="flex items-center gap-2 shrink-0 select-none text-left focus:outline-none"
        >
          <span
            aria-hidden="true"
            className="w-7 h-7 rounded-lg bg-[#E50914] flex items-center justify-center font-display font-extrabold text-sm text-white"
          >
            S
          </span>
          <span className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-white whitespace-nowrap">
            Stream<span className="text-[#E50914]">WILLY</span>
          </span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <PWAInstallHeaderButton />

          <button
            type="button"
            onClick={onOpenMyDownloads}
            aria-label="View Downloads"
            data-testid="classic-header-downloads-btn"
            className="min-h-[38px] px-2.5 sm:px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5"
          >
            <HardDrive className="w-3.5 h-3.5 text-[#E50914]" />
            <span className="hidden sm:inline">Downloads</span>
            {completedDownloads.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-[#E50914] text-[10px] font-extrabold text-white tabular-nums">
                {completedDownloads.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Open search"
            className="min-h-[38px] min-w-[38px] rounded-full hover:bg-white/10 flex items-center justify-center text-white transition-colors"
          >
            <Search className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Open profile"
            className="min-h-[38px] px-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 max-w-[100px]"
          >
            <User className="w-3.5 h-3.5 text-[#E50914] shrink-0" />
            <span className="truncate">{user?.name || 'Profile'}</span>
          </button>
        </div>
      </header>

      {/* Row 1 - Special Collections: [ Classic ] [ Bongo Movies ] */}
      <nav
        aria-label="Special Collections"
        data-testid="classic-special-collections"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"
      >
        <button
          type="button"
          onClick={onBackHome}
          aria-label="Back to Home"
          className="min-h-[40px] min-w-[40px] px-3 rounded-xl bg-[#141414] border border-white/15 hover:bg-white/10 text-neutral-300 hover:text-white inline-flex items-center justify-center transition-colors shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          aria-current="page"
          data-testid="special-collection-classic-btn"
          className="min-h-[40px] px-4 rounded-xl bg-[#E50914] border border-[#E50914] text-white text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors"
        >
          <Film className="w-3.5 h-3.5" />
          <span>Classic</span>
        </button>

        <button
          type="button"
          onClick={onOpenBongoMovies}
          data-testid="special-collection-bongo-btn"
          className="min-h-[40px] px-4 rounded-xl bg-[#141414] border border-white/15 hover:border-white/35 text-neutral-200 hover:text-white text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors"
        >
          <Clapperboard className="w-3.5 h-3.5 text-[#E50914]" />
          <span>Bongo Movies</span>
        </button>
      </nav>

      {/* Row 2 - Normal Filters: All / Movies / Series / Action / Comedy ... */}
      <nav
        aria-label="Categories and Genres"
        data-testid="classic-filter-chips"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"
      >
        {HOMEPAGE_FILTER_CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => onSelectFilter(chip)}
            data-testid={`classic-top-chip-${chip.toLowerCase()}`}
            className="min-h-[38px] px-4 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 bg-[#1C1C1E] text-neutral-300 hover:bg-[#262629] transition-colors"
          >
            {chip}
          </button>
        ))}
      </nav>

      {/* Classic Banner */}
      <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-xl sm:text-2xl font-extrabold text-white tracking-tight">
            Classic Cinema
          </h1>
          <p className="text-xs sm:text-sm text-neutral-400">
            {isOnline
              ? 'Timeless full-length Color Movies, Black & White Legends, and Classic TV.'
              : 'You are offline. Showing only downloaded Classic titles stored inside StreamWilly.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenMyDownloads}
          data-testid="classic-view-downloads-btn"
          className="min-h-[44px] px-4 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
        >
          <HardDrive className="w-4 h-4" />
          <span>View Downloads</span>
        </button>
      </section>

      {!isOnline && (
        <div
          data-testid="classic-offline-banner"
          className="rounded-2xl bg-[#E50914]/10 border border-[#E50914]/35 px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm text-white font-semibold"
        >
          <WifiOff className="w-4 h-4 text-[#E50914] shrink-0" />
          <span>
            Offline Mode — Only downloaded Classic titles are shown below.
          </span>
        </div>
      )}

      {/* Division Tabs: [ Movies ] [ Series ] */}
      <div
        role="tablist"
        aria-label="Classic division tabs"
        className="grid grid-cols-2 gap-2.5 max-w-md"
      >
        <button
          type="button"
          role="tab"
          aria-selected={divisionTab === 'movies'}
          data-testid="classic-tab-movies"
          onClick={() => setDivisionTab('movies')}
          className={`min-h-[46px] px-4 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 border transition-colors ${
            divisionTab === 'movies'
              ? 'bg-[#E50914] border-[#E50914] text-white'
              : 'bg-[#141414] border-white/10 text-neutral-300 hover:text-white'
          }`}
        >
          <Film className="w-4 h-4" />
          <span>Movies</span>
          <span className="px-1.5 py-0.5 rounded-md bg-black/30 text-[11px] font-extrabold tabular-nums">
            {totalMoviesCount}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={divisionTab === 'series'}
          data-testid="classic-tab-series"
          onClick={() => setDivisionTab('series')}
          className={`min-h-[46px] px-4 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 border transition-colors ${
            divisionTab === 'series'
              ? 'bg-[#E50914] border-[#E50914] text-white'
              : 'bg-[#141414] border-white/10 text-neutral-300 hover:text-white'
          }`}
        >
          <Tv className="w-4 h-4" />
          <span>Series</span>
          <span className="px-1.5 py-0.5 rounded-md bg-black/30 text-[11px] font-extrabold tabular-nums">
            {visibleSeries.length}
          </span>
        </button>
      </div>

      {/* Filter & Sort Controls inside Classic */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={localQuery}
            onChange={(e) => setLocalQuery(e.target.value)}
            placeholder={`Search Classic ${divisionTab === 'movies' ? 'movies' : 'series'} or year...`}
            data-testid="classic-search-input"
            className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl bg-[#141414] border border-white/10 focus:border-[#E50914] focus:outline-none text-xs sm:text-sm text-white placeholder:text-neutral-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {divisionTab === 'movies' && (
            <>
              {(
                [
                  { id: 'all', label: 'All Movies' },
                  { id: 'color', label: `Color (${visibleColorMovies.length})` },
                  { id: 'bw', label: `Black & White (${visibleBwMovies.length})` },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMovieSubFilter(opt.id)}
                  data-testid={`classic-subfilter-${opt.id}`}
                  className={`min-h-[38px] px-3 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 border transition-colors ${
                    movieSubFilter === opt.id
                      ? 'bg-[#E50914] border-[#E50914] text-white'
                      : 'bg-[#141414] border-white/10 text-neutral-300 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </>
          )}

          <select
            aria-label="Sort Classic titles"
            value={sortMode}
            onChange={(e) =>
              setSortMode(e.target.value as 'downloads' | 'year_desc' | 'year_asc')
            }
            data-testid="classic-sort-select"
            className="min-h-[38px] px-3 rounded-xl bg-[#141414] border border-white/10 text-xs font-bold text-white focus:border-[#E50914] focus:outline-none shrink-0"
          >
            <option value="downloads">Most Downloaded</option>
            <option value="year_desc">Year (Newest)</option>
            <option value="year_asc">Year (Classic Oldest)</option>
          </select>
        </div>
      </div>

      {/* Loading / Error State */}
      {classicLoading && !classicCatalog ? (
        <div
          data-testid="classic-loading-grid"
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5"
        >
          {Array.from({ length: 12 }).map((_, i) => (
            <div
              key={i}
              className="aspect-[3/4] rounded-2xl bg-[#141414] border border-white/5 animate-pulse"
            />
          ))}
        </div>
      ) : classicError && !classicCatalog ? (
        <div className="rounded-2xl bg-[#141414] border border-white/10 p-8 text-center space-y-3">
          <Film className="w-8 h-8 text-[#E50914] mx-auto" />
          <h2 className="font-display text-lg font-bold text-white">
            Could Not Load Classic Catalog
          </h2>
          <p className="text-xs text-neutral-400 max-w-md mx-auto">
            {classicError}
          </p>
          <button
            type="button"
            onClick={onRetryLoad}
            className="min-h-[42px] px-5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-xs font-bold"
          >
            Try Again
          </button>
        </div>
      ) : divisionTab === 'movies' ? (
        <section data-testid="classic-movies-panel" className="space-y-8">
          {totalMoviesCount === 0 ? (
            <div className="rounded-2xl bg-[#141414] border border-white/10 p-8 sm:p-10 text-center space-y-3">
              {!isOnline ? (
                <WifiOff className="w-8 h-8 text-[#E50914] mx-auto" />
              ) : (
                <Film className="w-8 h-8 text-neutral-500 mx-auto" />
              )}
              <h2 className="font-display text-lg font-bold text-white">
                {!isOnline
                  ? 'No Downloaded Classic Movies'
                  : 'No Classic Movies Match'}
              </h2>
              <p className="text-xs sm:text-sm text-neutral-400 max-w-md mx-auto">
                {!isOnline
                  ? 'Download Classic movies while connected to watch them offline inside StreamWilly.'
                  : 'Clear your search filter or try another keyword.'}
              </p>
              <button
                type="button"
                onClick={isOnline ? () => setLocalQuery('') : onOpenMyDownloads}
                className="min-h-[42px] px-5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-xs font-bold inline-flex items-center gap-2"
              >
                <HardDrive className="w-4 h-4" />
                <span>{isOnline ? 'Reset Filter' : 'View Downloads'}</span>
              </button>
            </div>
          ) : (
            <>
              {/* Group A: Color Movies (1000+) Shown First */}
              {(movieSubFilter === 'all' || movieSubFilter === 'color') &&
                visibleColorMovies.length > 0 && (
                  <div
                    data-testid="classic-color-movies-section"
                    className="space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-[#E50914]" />
                        <h2 className="font-display text-lg sm:text-xl font-extrabold text-white tracking-tight">
                          Color Feature Movies
                        </h2>
                      </div>
                      <span
                        data-testid="classic-color-count"
                        className="text-xs font-bold text-neutral-400 tabular-nums"
                      >
                        {visibleColorMovies.length.toLocaleString()} Movies
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
                      {visibleColorMovies.slice(0, colorLimit).map(renderMovieCard)}
                    </div>

                    {visibleColorMovies.length > colorLimit && (
                      <div className="flex justify-center pt-1">
                        <button
                          type="button"
                          onClick={() => setColorLimit((prev) => prev + PAGE_SIZE)}
                          data-testid="classic-load-more-color-btn"
                          className="min-h-[44px] px-6 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs sm:text-sm font-bold text-white transition-colors tabular-nums"
                        >
                          Load More Color Movies (
                          {(visibleColorMovies.length - colorLimit).toLocaleString()} remaining)
                        </button>
                      </div>
                    )}
                  </div>
                )}

              {/* Group B: Black & White Legends (100+) Separate Sub-section */}
              {(movieSubFilter === 'all' || movieSubFilter === 'bw') &&
                visibleBwMovies.length > 0 && (
                  <div
                    data-testid="classic-bw-legends-section"
                    className="space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                      <div className="flex items-center gap-2">
                        <Film className="w-4 h-4 text-[#E50914]" />
                        <h2 className="font-display text-lg sm:text-xl font-extrabold text-white tracking-tight">
                          Black &amp; White Legends
                        </h2>
                      </div>
                      <span
                        data-testid="classic-bw-count"
                        className="text-xs font-bold text-neutral-400 tabular-nums"
                      >
                        {visibleBwMovies.length.toLocaleString()} Classics
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
                      {visibleBwMovies.slice(0, bwLimit).map(renderMovieCard)}
                    </div>

                    {visibleBwMovies.length > bwLimit && (
                      <div className="flex justify-center pt-1">
                        <button
                          type="button"
                          onClick={() => setBwLimit((prev) => prev + PAGE_SIZE)}
                          data-testid="classic-load-more-bw-btn"
                          className="min-h-[44px] px-6 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs sm:text-sm font-bold text-white transition-colors tabular-nums"
                        >
                          Load More Black &amp; White (
                          {(visibleBwMovies.length - bwLimit).toLocaleString()} remaining)
                        </button>
                      </div>
                    )}
                  </div>
                )}
            </>
          )}
        </section>
      ) : (
        /* Classic Series / Old TV Shows Tab */
        <section data-testid="classic-series-panel" className="space-y-4">
          {visibleSeries.length === 0 ? (
            <div className="rounded-2xl bg-[#141414] border border-white/10 p-8 sm:p-10 text-center space-y-3">
              {!isOnline ? (
                <WifiOff className="w-8 h-8 text-[#E50914] mx-auto" />
              ) : (
                <Tv className="w-8 h-8 text-neutral-500 mx-auto" />
              )}
              <h2 className="font-display text-lg font-bold text-white">
                {!isOnline
                  ? 'No Downloaded Classic Series'
                  : 'No Classic Series Match'}
              </h2>
              <p className="text-xs sm:text-sm text-neutral-400 max-w-md mx-auto">
                {!isOnline
                  ? 'Download Classic TV episodes while connected to watch offline inside StreamWilly.'
                  : 'Clear your search filter or try another keyword.'}
              </p>
              <button
                type="button"
                onClick={isOnline ? () => setLocalQuery('') : onOpenMyDownloads}
                className="min-h-[42px] px-5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-xs font-bold inline-flex items-center gap-2"
              >
                <HardDrive className="w-4 h-4" />
                <span>{isOnline ? 'Reset Filter' : 'View Downloads'}</span>
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2">
                  <Tv className="w-4 h-4 text-[#E50914]" />
                  <h2 className="font-display text-lg sm:text-xl font-extrabold text-white tracking-tight">
                    Classic Series &amp; Old TV Shows
                  </h2>
                </div>
                <span className="text-xs font-bold text-neutral-400 tabular-nums">
                  {visibleSeries.length.toLocaleString()} Shows
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5">
                {visibleSeries.slice(0, seriesLimit).map((ser) => {
                  const downloadedRecord = downloadByContentId.get(ser.id);
                  const isDownloaded = Boolean(downloadedRecord);
                  const isResolving = resolvingItemId === ser.id;

                  return (
                    <article
                      key={ser.id}
                      data-testid={`classic-series-card-${ser.identifier}`}
                      className="group rounded-2xl bg-[#141414] border border-white/10 overflow-hidden flex flex-col justify-between transition-colors hover:border-white/25"
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => onPlayClassicSeries(ser)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onPlayClassicSeries(ser);
                          }
                        }}
                        aria-label={`Open ${ser.title}`}
                        className="cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E50914]"
                      >
                        <div className="relative aspect-[3/4] w-full bg-[#181818] overflow-hidden">
                          <ClassicPosterThumb
                            title={ser.title}
                            posterUrl={ser.posterUrl}
                            fallbackPosterUrl={ser.fallbackPosterUrl}
                          />
                          {isDownloaded && (
                            <span className="absolute top-2 left-2 px-2 py-1 rounded-lg bg-emerald-600/95 text-white text-[10px] font-extrabold inline-flex items-center gap-1 shadow">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Downloaded ✓</span>
                            </span>
                          )}
                        </div>

                        <div className="p-3 pb-2 space-y-1">
                          <h3 className="font-display text-xs sm:text-sm font-bold text-white uppercase leading-snug line-clamp-1 group-hover:text-[#E50914] transition-colors">
                            {ser.title}
                          </h3>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-neutral-400 tabular-nums">
                            <span className="font-semibold text-neutral-200">
                              {ser.year || 'Classic TV'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <Eye className="w-3 h-3 text-neutral-400" />
                              <span>{formatArchiveDownloadsCount(ser.downloads)}</span>
                            </span>
                          </div>
                          <p className="text-[11px] font-medium text-[#ff6b72] truncate">
                            {ser.category}
                          </p>
                        </div>
                      </div>

                      <div className="px-3 pb-3 pt-1">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            disabled={isResolving}
                            onClick={() => {
                              if (!isOnline && downloadedRecord) {
                                onPlayOfflineItem(downloadedRecord);
                              } else {
                                onPlayClassicSeries(ser);
                              }
                            }}
                            data-testid={`classic-play-series-btn-${ser.identifier}`}
                            className="min-h-[40px] px-2.5 rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-70 text-white text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors"
                          >
                            {isResolving ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                            ) : (
                              <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                            )}
                            <span>Play</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (!isOnline && isDownloaded) {
                                onOpenMyDownloads();
                              } else {
                                onDownloadClassicSeries(ser);
                              }
                            }}
                            data-testid={`classic-download-series-btn-${ser.identifier}`}
                            className={`min-h-[40px] px-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors ${
                              isDownloaded
                                ? 'bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30'
                                : 'bg-white/10 hover:bg-white/15 text-white'
                            }`}
                          >
                            {isDownloaded ? (
                              <>
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">Downloaded ✓</span>
                              </>
                            ) : (
                              <>
                                <Download className="w-3.5 h-3.5 shrink-0" />
                                <span>Download</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {visibleSeries.length > seriesLimit && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    onClick={() => setSeriesLimit((prev) => prev + PAGE_SIZE)}
                    data-testid="classic-load-more-series-btn"
                    className="min-h-[44px] px-6 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs sm:text-sm font-bold text-white transition-colors tabular-nums"
                  >
                    Load More Series (
                    {(visibleSeries.length - seriesLimit).toLocaleString()} remaining)
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
};

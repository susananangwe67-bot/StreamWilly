import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Download,
  HardDrive,
  Play,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import type {
  Episode,
  MovieItem,
  OfflineDownloadItem,
  SeriesItem,
  StreamWillySettings,
} from '../types/streamwilly';
import {
  clearAllOfflineDownloads,
  deleteOfflineDownload,
  downloadFile,
  formatBytes,
  getDownloadUrl,
  getOfflineVideoBlobUrl,
  getTotalOfflineStorageBytes,
  isCellularConnection,
  isDownloadableMediaUrl,
  listOfflineDownloads,
  resolveQueueItemDelayMs,
  startInAppDownload,
} from '../utils/download';
import { YouTubePlayerFrame } from './YouTubePlayerFrame';

// ============================================================================
// /my-downloads VIEW + OFFLINE VIDEO PLAYER MODAL
// ============================================================================

interface MyDownloadsViewProps {
  settings: StreamWillySettings;
  onBack: () => void;
  onToast: (msg: string) => void;
}

export const MyDownloadsView: React.FC<MyDownloadsViewProps> = ({
  settings,
  onBack,
  onToast,
}) => {
  const [items, setItems] = useState<OfflineDownloadItem[]>([]);
  const [totalBytes, setTotalBytes] = useState(0);
  const [loading, setLoading] = useState(true);
  const [playingItem, setPlayingItem] = useState<{
    item: OfflineDownloadItem;
    blobUrl: string;
  } | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const refreshList = async () => {
    setLoading(true);
    const [rows, bytes] = await Promise.all([
      listOfflineDownloads(),
      getTotalOfflineStorageBytes(),
    ]);
    setItems(rows);
    setTotalBytes(bytes);
    setLoading(false);
  };

  useEffect(() => {
    void refreshList();
  }, []);

  const handlePlayOffline = async (item: OfflineDownloadItem) => {
    const blobUrl = await getOfflineVideoBlobUrl(item.id);
    if (!blobUrl) {
      onToast('Offline file missing. Try re-downloading this title.');
      return;
    }
    setPlayingItem({ item, blobUrl });
  };

  const handleClosePlayer = async (endedNormally = false) => {
    const current = playingItem;
    if (current) {
      URL.revokeObjectURL(current.blobUrl);
      setPlayingItem(null);
      if (endedNormally && settings.deleteAfterWatching) {
        await deleteOfflineDownload(current.item.id);
        onToast('Removed after watching to save space.');
        void refreshList();
      }
    }
  };

  const handleDeleteOne = async (id: string) => {
    await deleteOfflineDownload(id);
    onToast('Download deleted.');
    void refreshList();
  };

  const handleDeleteAll = async () => {
    await clearAllOfflineDownloads();
    setConfirmClearAll(false);
    onToast('All downloads deleted.');
    void refreshList();
  };

  return (
    <div
      data-testid="my-downloads-page"
      className="w-full max-w-4xl mx-auto px-4 pt-3 pb-24 space-y-5"
    >
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="min-h-[44px] min-w-[44px] -ml-2 rounded-full hover:bg-white/10 flex items-center justify-center text-white"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-white">
              My Downloads
            </h1>
            <p className="text-xs text-neutral-400">
              Saved inside StreamWilly private storage · In-app offline playback only
            </p>
          </div>
        </div>
      </header>

      {/* Top Storage Used & Delete All Bar */}
      <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-[#E50914]/15 text-[#E50914] flex items-center justify-center">
            <HardDrive className="w-5 h-5" />
          </span>
          <div>
            <p className="text-xs text-neutral-400">Total Storage Used</p>
            <p
              data-testid="my-downloads-storage-used"
              className="text-base font-extrabold text-white tabular-nums"
            >
              {formatBytes(totalBytes)}
            </p>
          </div>
        </div>

        {items.length > 0 && (
          <button
            type="button"
            onClick={() => setConfirmClearAll(true)}
            data-testid="delete-all-downloads-btn"
            className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-[#E50914] text-white text-xs font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete All Downloads</span>
          </button>
        )}
      </section>

      {/* Downloads List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-24 rounded-2xl bg-[#141414] border border-white/10 animate-pulse"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl bg-[#141414] border border-white/10 p-10 text-center space-y-2">
          <Download className="w-8 h-8 text-neutral-500 mx-auto" />
          <p className="text-sm font-bold text-white">No offline downloads yet</p>
          <p className="text-xs text-neutral-400">
            Tap Download Movie or Download Series to watch offline without internet.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <article
              key={item.id}
              data-testid={`offline-item-${item.id}`}
              className="rounded-2xl bg-[#141414] border border-white/10 p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={item.posterUrl}
                  alt={item.title}
                  className="w-20 h-14 rounded-xl object-cover bg-black shrink-0 border border-white/10"
                />
                <div className="min-w-0 space-y-1">
                  <h2 className="font-display text-sm sm:text-base font-bold text-white truncate">
                    {item.title}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
                    <span>{formatBytes(item.sizeBytes)}</span>
                    <span>·</span>
                    <span
                      className={`font-bold ${
                        item.status === 'downloaded'
                          ? 'text-emerald-400'
                          : item.status === 'failed'
                            ? 'text-[#E50914]'
                            : 'text-amber-300'
                      }`}
                    >
                      {item.status === 'downloaded'
                        ? 'Downloaded'
                        : item.status === 'failed'
                          ? 'Failed'
                          : `Downloading ${item.progress}%`}
                    </span>
                  </div>
                  {item.errorMessage && (
                    <p className="text-xs text-[#ff6b72]">{item.errorMessage}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {item.status === 'downloaded' && (
                  <button
                    type="button"
                    onClick={() => void handlePlayOffline(item)}
                    data-testid={`play-offline-btn-${item.id}`}
                    className="min-h-[44px] px-4 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Play Offline</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleDeleteOne(item.id)}
                  aria-label={`Delete ${item.title}`}
                  className="min-h-[44px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-neutral-200 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Confirm Delete All */}
      {confirmClearAll && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#141414] border border-white/15 p-5 space-y-4">
            <h3 className="font-display text-lg font-bold text-white">
              Delete All Downloads?
            </h3>
            <p className="text-xs text-neutral-300">
              This removes all offline videos stored inside StreamWilly and frees{' '}
              {formatBytes(totalBytes)}.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="flex-1 min-h-[44px] rounded-xl bg-white/10 text-white text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteAll()}
                className="flex-1 min-h-[44px] rounded-xl bg-[#E50914] text-white text-xs font-bold"
              >
                Delete All
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Offline Video Player Modal (In-App Only — Zero Export/Share/Copy) */}
      {playingItem && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="offline-player-modal"
          onContextMenu={(e) => e.preventDefault()}
          className="fixed inset-0 z-[95] bg-black flex flex-col select-none"
        >
          <div className="p-3 bg-black/90 border-b border-white/10 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => void handleClosePlayer(false)}
              className="min-h-[44px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to My Downloads</span>
            </button>
            <span className="text-xs font-bold text-emerald-400 truncate">
              Playing Offline · {playingItem.item.title}
            </span>
          </div>

          <div className="flex-1 flex items-center justify-center bg-black p-2 sm:p-4">
            <div className="w-full max-w-4xl">
              <YouTubePlayerFrame
                youtubeId=""
                videoType="upload"
                videoUrl={playingItem.blobUrl}
                title={playingItem.item.title}
                posterUrl={playingItem.item.posterUrl}
                subtitleKey={`offline:${playingItem.item.id}`}
                skipSeconds={settings.skipJumpsSeconds}
                initialPlaybackRate={settings.startingSpeed}
                autoSubtitles={settings.subtitlesOnAuto}
                replayLabel="Replay"
                nextLabel="Close Player"
                onEnded={() => {
                  if (settings.deleteAfterWatching) {
                    void handleClosePlayer(true);
                  }
                }}
                onNextItem={() => void handleClosePlayer(false)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// MOVIE SINGLE DOWNLOAD MODAL (IN-APP DEFAULT + DEVICE FALLBACK + WIFI CHECK)
// ============================================================================

async function logDownloadHistory(params: {
  contentId: string;
  contentType: 'movie' | 'episode';
  title: string;
  seasonNumber?: number;
  episodeNumber?: number;
  posterUrl?: string;
  authToken?: string | null;
}) {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (params.authToken) headers.Authorization = `Bearer ${params.authToken}`;
    await fetch('/api/download-history', {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    });
  } catch {
    // non-fatal
  }
}

interface MovieDownloadModalProps {
  movie: MovieItem | null;
  settings: StreamWillySettings;
  authToken?: string | null;
  inAppOnly?: boolean;
  onDownloadStateChange?: (
    movieId: string,
    state: { progress: number; status: 'downloading' | 'done' | 'error' }
  ) => void;
  onClose: () => void;
  onOpenMyDownloads: () => void;
  onToast: (msg: string) => void;
}

export const MovieDownloadModal: React.FC<MovieDownloadModalProps> = ({
  movie,
  settings,
  authToken,
  inAppOnly = false,
  onDownloadStateChange,
  onClose,
  onOpenMyDownloads,
  onToast,
}) => {
  const [wifiConfirmOpen, setWifiConfirmOpen] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<'idle' | 'downloading' | 'done' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!movie) {
      setStatus('idle');
      setProgress(0);
      setErrorMsg(null);
      setWifiConfirmOpen(false);
      return;
    }
    if (settings.wifiOnly && isCellularConnection()) {
      setWifiConfirmOpen(true);
      return;
    }
    void beginDownload();
    return () => {
      abortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [movie?.id]);

  if (!movie) return null;

  const beginDownload = async () => {
    setWifiConfirmOpen(false);
    setErrorMsg(null);

    const mediaSourceUrl = (movie.downloadUrl || movie.videoUrl || '').trim();
    if (!mediaSourceUrl || !isDownloadableMediaUrl(mediaSourceUrl)) {
      setStatus('error');
      setErrorMsg(
        'This title streams via external video link. Upload an MP4/Cloudinary source in Admin to download offline.'
      );
      onDownloadStateChange?.(movie.id, { progress: 0, status: 'error' });
      return;
    }

    if (settings.saveToDeviceFiles && !inAppOnly) {
      downloadFile(mediaSourceUrl, movie.title);
      void logDownloadHistory({
        contentId: movie.id,
        contentType: 'movie',
        title: movie.title,
        posterUrl: movie.posterUrl,
        authToken,
      });
      setStatus('done');
      setProgress(100);
      onDownloadStateChange?.(movie.id, { progress: 100, status: 'done' });
      if (settings.tellMeWhenFinishes) {
        onToast(`Download started for ${movie.title}`);
      }
      return;
    }

    setStatus('downloading');
    setProgress(0);
    onDownloadStateChange?.(movie.id, { progress: 0, status: 'downloading' });
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await startInAppDownload({
        id: `mov:${movie.id}`,
        contentId: movie.id,
        contentType: 'movie',
        title: movie.title,
        posterUrl: movie.posterUrl,
        videoUrl: getDownloadUrl(mediaSourceUrl, movie.title),
        filename: movie.title,
        signal: controller.signal,
        onProgress: (pct) => {
          setProgress(pct);
          onDownloadStateChange?.(movie.id, { progress: pct, status: 'downloading' });
        },
      });
      await logDownloadHistory({
        contentId: movie.id,
        contentType: 'movie',
        title: movie.title,
        posterUrl: movie.posterUrl,
        authToken,
      });
      setStatus('done');
      setProgress(100);
      onDownloadStateChange?.(movie.id, { progress: 100, status: 'done' });
      if (settings.tellMeWhenFinishes) {
        onToast(`${movie.title} saved inside StreamWilly for offline viewing!`);
      }
    } catch (err) {
      setStatus('error');
      setErrorMsg(err instanceof Error ? err.message : 'Download failed.');
      onDownloadStateChange?.(movie.id, { progress: 0, status: 'error' });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="movie-download-modal"
      className="fixed inset-0 z-[85] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-[#141414] border border-white/15 p-5 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-white truncate">
            {wifiConfirmOpen ? 'Wi-Fi Only Warning' : `Download · ${movie.title}`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close download modal"
            className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 flex items-center justify-center text-neutral-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {wifiConfirmOpen ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30">
              <Wifi className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <p className="text-xs text-neutral-200 leading-relaxed">
                Wi-Fi only is enabled in Settings, and you appear to be on mobile data.
                Download anyway?
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[44px] rounded-xl bg-white/10 text-white text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void beginDownload()}
                className="flex-1 min-h-[44px] rounded-xl bg-[#E50914] text-white text-xs font-bold"
              >
                Download Anyway
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <img
                src={movie.posterUrl}
                alt={movie.title}
                className="w-16 h-22 rounded-xl object-cover bg-black shrink-0"
              />
              <div className="min-w-0 space-y-1">
                <p className="font-display text-sm font-bold text-white truncate">
                  {movie.title}
                </p>
                <p className="text-xs text-neutral-400">
                  Quality: {settings.bestQuality} ·{' '}
                  {!inAppOnly && settings.saveToDeviceFiles
                    ? 'Device Files'
                    : 'StreamWilly Private App Storage'}
                </p>
                <p className="text-xs font-bold text-[#E50914] tabular-nums">
                  {status === 'downloading'
                    ? `Downloading ${progress}%`
                    : status === 'done'
                      ? 'Downloaded ✓ (100%)'
                      : status === 'error'
                        ? 'Download Failed'
                        : 'Preparing...'}
                </p>
              </div>
            </div>

            <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#E50914] transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>

            {errorMsg && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-[#E50914]/15 border border-[#E50914]/40 text-xs text-red-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex items-center gap-2">
              {status === 'done' && (inAppOnly || !settings.saveToDeviceFiles) && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenMyDownloads();
                  }}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-xs font-bold"
                >
                  Open My Downloads
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold"
              >
                {status === 'downloading' ? 'Close' : 'Done'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// SERIES PER-SEASON SELECT ALL & BATCH QUEUE DOWNLOAD MODAL
// ============================================================================

interface SeriesDownloadModalProps {
  series: SeriesItem | null;
  settings: StreamWillySettings;
  authToken?: string | null;
  inAppOnly?: boolean;
  onDownloadCompleted?: () => void;
  onClose: () => void;
  onOpenMyDownloads: () => void;
  onToast: (msg: string) => void;
}

export const SeriesDownloadModal: React.FC<SeriesDownloadModalProps> = ({
  series,
  settings,
  authToken,
  inAppOnly = false,
  onDownloadCompleted,
  onClose,
  onOpenMyDownloads,
  onToast,
}) => {
  const [activeSeason, setActiveSeason] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [wifiWarnOpen, setWifiWarnOpen] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [queueProgress, setQueueProgress] = useState<{
    currentIdx: number;
    total: number;
    currentTitle: string;
    pct: number;
    error?: string;
  } | null>(null);

  useEffect(() => {
    if (series && series.seasons.length > 0) {
      setActiveSeason(series.seasons[0].seasonNumber);
      setSelectedIds({});
      setWifiWarnOpen(false);
      setIsDownloading(false);
      setQueueProgress(null);
    }
  }, [series?.id]);

  const seasonData = useMemo(() => {
    if (!series) return undefined;
    return (
      series.seasons.find((s) => s.seasonNumber === activeSeason) || series.seasons[0]
    );
  }, [series, activeSeason]);

  const selectedEntries = useMemo(() => {
    if (!series) return [];
    const list: Array<{ seasonNumber: number; episode: Episode }> = [];
    for (const s of series.seasons) {
      for (const ep of s.episodes) {
        if (selectedIds[ep.id]) {
          list.push({ seasonNumber: s.seasonNumber, episode: ep });
        }
      }
    }
    return list;
  }, [series, selectedIds]);

  if (!series) return null;

  const currentSeasonEpisodes = seasonData?.episodes || [];
  const selectedInSeasonCount = currentSeasonEpisodes.filter(
    (ep) => selectedIds[ep.id]
  ).length;
  const allInSeasonSelected =
    currentSeasonEpisodes.length > 0 &&
    selectedInSeasonCount === currentSeasonEpisodes.length;

  const toggleSeasonSelectAll = () => {
    setSelectedIds((prev) => {
      const next = { ...prev };
      const targetValue = !allInSeasonSelected;
      for (const ep of currentSeasonEpisodes) {
        next[ep.id] = targetValue;
      }
      return next;
    });
  };

  const toggleEpisode = (episodeId: string) => {
    setSelectedIds((prev) => ({
      ...prev,
      [episodeId]: !prev[episodeId],
    }));
  };

  const handleTriggerStart = () => {
    if (selectedEntries.length === 0 || isDownloading) return;
    if (settings.wifiOnly && isCellularConnection()) {
      setWifiWarnOpen(true);
      return;
    }
    void executeBatchDownload();
  };

  const executeBatchDownload = async () => {
    setWifiWarnOpen(false);
    setIsDownloading(true);
    const delayMs = resolveQueueItemDelayMs(settings.downloadSpeed);
    const total = selectedEntries.length;

    for (let idx = 0; idx < selectedEntries.length; idx += 1) {
      const { seasonNumber, episode } = selectedEntries[idx];
      const fileLabel = `${series.title} - S${seasonNumber}E${episode.episodeNumber}`;
      setQueueProgress({
        currentIdx: idx + 1,
        total,
        currentTitle: `${fileLabel} · ${episode.title}`,
        pct: 0,
      });

      const epMediaUrl = (episode.downloadUrl || episode.videoUrl || '').trim();
      const hasFile = Boolean(epMediaUrl && isDownloadableMediaUrl(epMediaUrl));
      if (settings.saveToDeviceFiles && !inAppOnly && hasFile && epMediaUrl) {
        downloadFile(epMediaUrl, `${fileLabel}.mp4`);
        await logDownloadHistory({
          contentId: episode.id,
          contentType: 'episode',
          title: fileLabel,
          seasonNumber,
          episodeNumber: episode.episodeNumber,
          posterUrl: episode.thumbnailUrl || series.posterUrl,
          authToken,
        });
      } else if (hasFile && epMediaUrl) {
        try {
          await startInAppDownload({
            id: `ep:${episode.id}`,
            contentId: episode.id,
            contentType: 'episode',
            seriesId: series.id,
            seasonNumber,
            episodeNumber: episode.episodeNumber,
            title: fileLabel,
            subtitle: episode.title,
            posterUrl: episode.thumbnailUrl || series.posterUrl,
            videoUrl: getDownloadUrl(epMediaUrl, fileLabel),
            filename: `${fileLabel}.mp4`,
            onProgress: (pct) =>
              setQueueProgress((prev) => (prev ? { ...prev, pct } : prev)),
          });
          await logDownloadHistory({
            contentId: episode.id,
            contentType: 'episode',
            title: fileLabel,
            seasonNumber,
            episodeNumber: episode.episodeNumber,
            posterUrl: episode.thumbnailUrl || series.posterUrl,
            authToken,
          });
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Episode download failed.';
          setQueueProgress((prev) => (prev ? { ...prev, error: msg } : prev));
        }
      } else {
        setQueueProgress((prev) =>
          prev
            ? {
                ...prev,
                error: `Episode S${seasonNumber}E${episode.episodeNumber} has no uploaded MP4 source yet.`,
              }
            : prev
        );
      }

      if (idx < selectedEntries.length - 1) {
        await new Promise((r) => window.setTimeout(r, delayMs));
      }
    }

    setIsDownloading(false);
    onDownloadCompleted?.();
    onToast('Downloaded ✓ inside StreamWilly!');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      data-testid="series-download-modal"
      className="fixed inset-0 z-[85] bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[90dvh] rounded-t-2xl sm:rounded-2xl bg-[#141414] border border-white/15 flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <h2 className="font-display text-base sm:text-lg font-extrabold text-white truncate">
            Download - {series.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close download modal"
            className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 flex items-center justify-center text-neutral-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Season Tabs */}
        <div className="px-4 pt-3 pb-2 flex items-center gap-2 overflow-x-auto no-scrollbar border-b border-white/10 shrink-0">
          {series.seasons.map((season) => {
            const active = season.seasonNumber === seasonData?.seasonNumber;
            const seasonSelectedCount = season.episodes.filter(
              (ep) => selectedIds[ep.id]
            ).length;
            return (
              <button
                key={season.seasonNumber}
                type="button"
                onClick={() => setActiveSeason(season.seasonNumber)}
                data-testid={`download-season-tab-${season.seasonNumber}`}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 border transition-colors ${
                  active
                    ? 'bg-[#E50914] border-[#E50914] text-white'
                    : 'bg-[#0A0A0A] border-white/10 text-neutral-300 hover:text-white'
                }`}
              >
                Season {season.seasonNumber}
                {seasonSelectedCount > 0 ? ` (${seasonSelectedCount})` : ''}
              </button>
            );
          })}
        </div>

        {/* Select All Episodes in Active Season */}
        <div className="px-4 py-2.5 bg-[#0A0A0A] border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <label className="flex items-center gap-2.5 cursor-pointer min-h-[36px]">
            <input
              type="checkbox"
              checked={allInSeasonSelected}
              onChange={toggleSeasonSelectAll}
              data-testid="select-all-season-checkbox"
              className="w-4 h-4 accent-[#E50914]"
            />
            <span className="text-xs sm:text-sm font-bold text-white">
              Select All Episodes in Season {seasonData?.seasonNumber || 1}
            </span>
          </label>
          <span className="text-xs font-bold text-neutral-400 tabular-nums">
            {selectedInSeasonCount}/{currentSeasonEpisodes.length}
          </span>
        </div>

        {/* Episode List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {currentSeasonEpisodes.length === 0 ? (
            <p className="text-xs text-neutral-400 text-center py-8">
              No episodes in Season {seasonData?.seasonNumber || 1}.
            </p>
          ) : (
            currentSeasonEpisodes.map((ep) => {
              const checked = Boolean(selectedIds[ep.id]);
              return (
                <label
                  key={ep.id}
                  data-testid={`download-episode-row-${ep.id}`}
                  className={`min-h-[60px] p-2.5 rounded-xl border flex items-center gap-3 cursor-pointer transition-colors ${
                    checked
                      ? 'bg-[#E50914]/15 border-[#E50914]'
                      : 'bg-[#0A0A0A] border-white/10 hover:border-white/25'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleEpisode(ep.id)}
                    className="w-4 h-4 accent-[#E50914] shrink-0"
                  />
                  <img
                    src={ep.thumbnailUrl || series.posterUrl}
                    alt={ep.title}
                    className="w-16 h-10 rounded-lg object-cover bg-black shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs sm:text-sm font-bold text-white truncate">
                      S{seasonData?.seasonNumber || 1}E{ep.episodeNumber} - {ep.title}
                    </p>
                    <p className="text-[11px] text-neutral-400">{ep.durationLabel}</p>
                  </div>
                  {checked && <Check className="w-4 h-4 text-[#E50914] shrink-0" />}
                </label>
              );
            })
          )}
        </div>

        {/* Wi-Fi Warning */}
        {wifiWarnOpen && (
          <div className="px-4 py-3 bg-amber-500/15 border-t border-amber-500/30 space-y-2 shrink-0">
            <p className="text-xs text-amber-200 font-semibold">
              Wi-Fi only is enabled and cellular data was detected. Download anyway?
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setWifiWarnOpen(false)}
                className="flex-1 min-h-[40px] rounded-xl bg-white/10 text-white text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void executeBatchDownload()}
                className="flex-1 min-h-[40px] rounded-xl bg-[#E50914] text-white text-xs font-bold"
              >
                Download Anyway
              </button>
            </div>
          </div>
        )}

        {/* Queue Progress */}
        {queueProgress && (
          <div className="px-4 py-3 bg-[#0A0A0A] border-t border-white/10 space-y-1.5 shrink-0">
            <div className="flex items-center justify-between text-xs text-white font-semibold">
              <span className="truncate">
                ({queueProgress.currentIdx}/{queueProgress.total}) {queueProgress.currentTitle}
              </span>
              <span className="tabular-nums">{queueProgress.pct}%</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#E50914] transition-all"
                style={{ width: `${queueProgress.pct}%` }}
              />
            </div>
            {queueProgress.error && (
              <p className="text-[11px] text-[#ff6b72]">{queueProgress.error}</p>
            )}
          </div>
        )}

        {/* Sticky Footer */}
        <div className="p-4 border-t border-white/10 bg-[#141414] space-y-2 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={selectedEntries.length === 0 || isDownloading}
              onClick={handleTriggerStart}
              data-testid="download-selected-btn"
              className="flex-1 min-h-[48px] rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-40 text-white text-sm font-bold inline-flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>
                {isDownloading
                  ? 'Downloading...'
                  : `Download Selected (${selectedEntries.length})`}
              </span>
            </button>

            {!isDownloading && queueProgress && (inAppOnly || !settings.saveToDeviceFiles) && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenMyDownloads();
                }}
                className="min-h-[48px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold whitespace-nowrap"
              >
                My Downloads
              </button>
            )}
          </div>
          <p className="text-[11px] text-neutral-400 text-center">
            {selectedEntries.length} episode{selectedEntries.length === 1 ? '' : 's'} will
            download one by one
          </p>
        </div>
      </div>
    </div>
  );
};

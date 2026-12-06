import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Download,
  Play,
  Search,
  User,
} from 'lucide-react';
import type {
  AdConfig,
  ContinueWatchingEntry,
  Episode,
  SeriesItem,
} from '../types/streamwilly';
import { formatTimecode } from '../utils/youtubeFilter';
import { AdMobBannerSlot } from './AdMobWidgets';
import { YouTubePlayerFrame } from './YouTubePlayerFrame';

interface SeriesViewProps {
  series: SeriesItem;
  adConfig: AdConfig;
  initialEpisodeId?: string;
  continueWatching: ContinueWatchingEntry | null;
  downloadedEpisodeIds: string[];
  onBack: () => void;
  onOpenSearch: () => void;
  onOpenProfile: () => void;
  onSaveProgress: (entry: ContinueWatchingEntry) => void;
  onToggleDownloadEpisode: (series: SeriesItem, seasonNumber: number, episode: Episode) => void;
  onLandscapeChange?: (isLandscape: boolean) => void;
}

export const SeriesView: React.FC<SeriesViewProps> = ({
  series,
  adConfig,
  initialEpisodeId,
  continueWatching,
  downloadedEpisodeIds,
  onBack,
  onOpenSearch,
  onOpenProfile,
  onSaveProgress,
  onToggleDownloadEpisode,
  onLandscapeChange,
}) => {
  const [isLandscape, setIsLandscape] = useState(false);

  const handleLandscapeChange = (next: boolean) => {
    setIsLandscape(next);
    onLandscapeChange?.(next);
  };
  const initialSeason = useMemo(() => {
    if (initialEpisodeId) {
      const found = series.seasons.find((s) =>
        s.episodes.some((e) => e.id === initialEpisodeId)
      );
      if (found) return found.seasonNumber;
    }
    if (continueWatching && continueWatching.seriesId === series.id) {
      return continueWatching.seasonNumber;
    }
    return series.seasons[0]?.seasonNumber || 1;
  }, [series, initialEpisodeId, continueWatching]);

  const [selectedSeason, setSelectedSeason] = useState<number>(initialSeason);
  const [activeEpisode, setActiveEpisode] = useState<{
    seasonNumber: number;
    episode: Episode;
    startSeconds: number;
  } | null>(() => {
    if (initialEpisodeId) {
      for (const s of series.seasons) {
        const ep = s.episodes.find((e) => e.id === initialEpisodeId);
        if (ep) {
          const resumeSec =
            continueWatching &&
            continueWatching.seriesId === series.id &&
            continueWatching.episodeId === ep.id
              ? continueWatching.positionSeconds
              : 0;
          return { seasonNumber: s.seasonNumber, episode: ep, startSeconds: resumeSec };
        }
      }
    }
    return null;
  });
  const [autoPlayNext, setAutoPlayNext] = useState(true);

  const currentSeasonObj =
    series.seasons.find((s) => s.seasonNumber === selectedSeason) || series.seasons[0];
  const episodes = currentSeasonObj?.episodes || [];

  const handlePlayEpisode = (seasonNum: number, ep: Episode) => {
    const resumeSec =
      continueWatching &&
      continueWatching.seriesId === series.id &&
      continueWatching.episodeId === ep.id
        ? continueWatching.positionSeconds
        : 0;
    setSelectedSeason(seasonNum);
    setActiveEpisode({
      seasonNumber: seasonNum,
      episode: ep,
      startSeconds: resumeSec,
    });
  };

  const handleMainPlay = () => {
    if (continueWatching && continueWatching.seriesId === series.id) {
      const s = series.seasons.find(
        (sn) => sn.seasonNumber === continueWatching.seasonNumber
      );
      const ep = s?.episodes.find((e) => e.id === continueWatching.episodeId);
      if (s && ep) {
        handlePlayEpisode(s.seasonNumber, ep);
        return;
      }
    }
    const firstSeason = series.seasons[0];
    const firstEp = firstSeason?.episodes[0];
    if (firstSeason && firstEp) {
      handlePlayEpisode(firstSeason.seasonNumber, firstEp);
    }
  };

  const handleEpisodeEnded = () => {
    if (!autoPlayNext || !activeEpisode) return;
    const seasonIdx = series.seasons.findIndex(
      (s) => s.seasonNumber === activeEpisode.seasonNumber
    );
    if (seasonIdx === -1) return;
    const currentS = series.seasons[seasonIdx];
    const epIdx = currentS.episodes.findIndex(
      (e) => e.id === activeEpisode.episode.id
    );
    if (epIdx !== -1 && epIdx + 1 < currentS.episodes.length) {
      const nextEp = currentS.episodes[epIdx + 1];
      handlePlayEpisode(currentS.seasonNumber, nextEp);
      return;
    }
    const nextSeason = series.seasons[seasonIdx + 1];
    if (nextSeason && nextSeason.episodes.length > 0) {
      handlePlayEpisode(nextSeason.seasonNumber, nextSeason.episodes[0]);
    }
  };

  const handleDownloadAllSeason = () => {
    episodes.forEach((ep) => {
      if (!downloadedEpisodeIds.includes(ep.id)) {
        onToggleDownloadEpisode(series, selectedSeason, ep);
      }
    });
  };

  return (
    <div className={isLandscape ? 'w-full' : 'w-full max-w-5xl mx-auto pb-24'}>
      {/* Header (hidden in landscape mode) */}
      {!isLandscape && (
        <header className="sticky top-0 z-30 bg-[#0A0A0A]/95 backdrop-blur-md border-b border-white/10 px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to home"
              className="min-h-[44px] min-w-[44px] -ml-2 rounded-full hover:bg-white/10 flex items-center justify-center text-white transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <span className="w-6 h-6 rounded-md bg-[#E50914] flex items-center justify-center font-display font-bold text-xs text-white">
              S
            </span>
            <span className="font-display text-lg font-bold text-white">
              StreamWilly
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Search series and movies"
              className="min-h-[44px] min-w-[44px] rounded-full hover:bg-white/10 flex items-center justify-center text-white transition-colors"
            >
              <Search className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onOpenProfile}
              aria-label="Profile settings"
              className="min-h-[44px] min-w-[44px] rounded-full hover:bg-white/10 flex items-center justify-center text-white transition-colors"
            >
              <span className="w-8 h-8 rounded-full bg-white/10 border border-white/25 flex items-center justify-center">
                <User className="w-4 h-4" />
              </span>
            </button>
          </div>
        </header>
      )}

      {/* Active Episode YouTube Player */}
      {activeEpisode ? (
        <div>
          <YouTubePlayerFrame
            key={activeEpisode.episode.id}
            youtubeId={activeEpisode.episode.youtubeId}
            title={`${series.title} - ${activeEpisode.episode.title}`}
            posterUrl={activeEpisode.episode.thumbnailUrl || series.backdropUrl}
            initialStartSeconds={activeEpisode.startSeconds}
            fallbackDurationSeconds={activeEpisode.episode.durationSeconds}
            onProgress={(cur, dur) => {
              onSaveProgress({
                seriesId: series.id,
                seasonNumber: activeEpisode.seasonNumber,
                episodeId: activeEpisode.episode.id,
                episodeNumber: activeEpisode.episode.episodeNumber,
                episodeTitle: activeEpisode.episode.title,
                positionSeconds: Math.floor(cur),
                durationSeconds: Math.floor(dur),
                updatedAt: Date.now(),
              });
            }}
            onEnded={handleEpisodeEnded}
            onLandscapeChange={handleLandscapeChange}
          />
          {!isLandscape && (
            <div className="px-4 pt-3 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#E50914] uppercase tracking-wider">
                    Now Playing · Season {activeEpisode.seasonNumber} Episode{' '}
                    {activeEpisode.episode.episodeNumber}
                  </p>
                  <h2 className="font-display text-lg font-bold text-white truncate">
                    {activeEpisode.episode.title}
                  </h2>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-neutral-300 cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={autoPlayNext}
                    onChange={(e) => setAutoPlayNext(e.target.checked)}
                    className="accent-[#E50914] w-4 h-4 rounded"
                  />
                  <span>Auto-play Next</span>
                </label>
              </div>
              <AdMobBannerSlot adConfig={adConfig} placement="below_player" />
            </div>
          )}
        </div>
      ) : null}

      {!isLandscape && (
        <div className="px-4 pt-4 space-y-5">
        {/* Top Series Banner */}
        <section className="relative rounded-2xl overflow-hidden bg-[#141414] border border-white/10">
          <div className="relative h-[220px] sm:h-[280px] w-full">
            <img
              src={series.backdropUrl}
              alt={series.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-black/45 to-black/15" />

            <div className="absolute inset-x-4 bottom-4 sm:inset-x-6 sm:bottom-6 space-y-2.5">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-tight text-white">
                {series.title}
              </h1>
              <p className="text-xs sm:text-sm text-neutral-200 tabular-nums">
                {series.year} · {series.seasons.length} Seasons ·{' '}
                {series.genres.join(' · ')} · {series.maturityRating}
              </p>

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleMainPlay}
                  className="min-h-[44px] px-6 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>
                    {continueWatching && continueWatching.seriesId === series.id
                      ? `Resume S${continueWatching.seasonNumber} E${continueWatching.episodeNumber}`
                      : 'Play'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadAllSeason}
                  className="min-h-[44px] px-5 rounded-xl bg-black/60 hover:bg-black/80 border border-white/25 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Download</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Season Tabs */}
        <div
          role="tablist"
          aria-label="Seasons"
          className="flex items-center gap-2.5 overflow-x-auto no-scrollbar"
        >
          {series.seasons.map((season) => {
            const active = season.seasonNumber === selectedSeason;
            return (
              <button
                key={season.seasonNumber}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedSeason(season.seasonNumber)}
                className={`min-h-[42px] px-5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-black'
                    : 'bg-[#1F1F22] text-neutral-300 hover:bg-[#2C2C30]'
                }`}
              >
                Season {season.seasonNumber}
              </button>
            );
          })}
        </div>

        {/* Episodes Header */}
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-white">Episodes</h2>
          <span className="text-xs sm:text-sm text-neutral-400 tabular-nums">
            {episodes.length} {episodes.length === 1 ? 'Episode' : 'Episodes'}
          </span>
        </div>

        {/* Vertical List of Episodes */}
        <div className="divide-y divide-white/10">
          {episodes.length === 0 ? (
            <div className="py-10 text-center text-sm text-neutral-400">
              No episodes added to Season {selectedSeason} yet.
            </div>
          ) : (
            episodes.map((ep) => {
              const isDownloaded = downloadedEpisodeIds.includes(ep.id);
              const isCurrent = activeEpisode?.episode.id === ep.id;
              const savedProgress =
                continueWatching &&
                continueWatching.seriesId === series.id &&
                continueWatching.episodeId === ep.id
                  ? continueWatching
                  : null;

              return (
                <article
                  key={ep.id}
                  className={`py-4 flex items-center gap-3.5 rounded-xl transition-colors ${
                    isCurrent ? 'bg-white/[0.04] px-2' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handlePlayEpisode(selectedSeason, ep)}
                    aria-label={`Play Episode ${ep.episodeNumber}: ${ep.title}`}
                    className="relative w-28 sm:w-36 aspect-video rounded-xl overflow-hidden bg-neutral-900 shrink-0 group"
                  >
                    <img
                      src={ep.thumbnailUrl || series.backdropUrl}
                      alt={ep.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                    <span className="absolute inset-0 bg-black/25 flex items-center justify-center">
                      <span className="w-8 h-8 rounded-full bg-black/60 border border-white/40 flex items-center justify-center text-white">
                        <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                      </span>
                    </span>
                  </button>

                  <div className="flex-1 min-w-0 space-y-1">
                    <h3 className="font-display text-sm sm:text-base font-bold text-white truncate">
                      Episode {ep.episodeNumber} · {ep.title}
                    </h3>
                    <p className="text-xs text-neutral-400 line-clamp-2 leading-relaxed">
                      <span className="text-neutral-300 font-medium tabular-nums">
                        {ep.durationLabel}
                      </span>{' '}
                      · {ep.description}
                    </p>
                    {savedProgress && savedProgress.positionSeconds > 5 && (
                      <p className="text-[11px] font-medium text-[#E50914] tabular-nums">
                        Resume at {formatTimecode(savedProgress.positionSeconds)}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handlePlayEpisode(selectedSeason, ep)}
                      aria-label={`Play Episode ${ep.episodeNumber}`}
                      className="min-h-[44px] min-w-[44px] rounded-full border border-white/25 hover:border-[#E50914] hover:text-[#E50914] flex items-center justify-center text-neutral-200 transition-colors"
                    >
                      <Play className="w-4 h-4 ml-0.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onToggleDownloadEpisode(series, selectedSeason, ep)
                      }
                      aria-label={
                        isDownloaded
                          ? `Remove Episode ${ep.episodeNumber} download`
                          : `Download Episode ${ep.episodeNumber}`
                      }
                      className={`min-h-[44px] min-w-[44px] rounded-full hover:bg-white/10 flex items-center justify-center transition-colors ${
                        isDownloaded ? 'text-[#E50914]' : 'text-neutral-300'
                      }`}
                    >
                      {isDownloaded ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BellRing,
  Check,
  Download,
  Flag,
  Heart,
  Play,
  Search,
  Share2,
  Star,
  User,
} from 'lucide-react';
import type {
  AdConfig,
  ContinueWatchingEntry,
  Episode,
  SeriesItem,
  StreamWillySettings,
  UserAccountPublic,
} from '../types/streamwilly';
import { formatTimecode } from '../utils/youtubeFilter';
import { PlayerEngagementBar } from './PlayerEngagementBar';
import { PosterCard } from './PosterCard';
import { YouTubePlayerFrame } from './YouTubePlayerFrame';

interface SeriesViewProps {
  series: SeriesItem;
  similarSeries?: SeriesItem[];
  adConfig: AdConfig;
  settings: StreamWillySettings;
  initialEpisodeId?: string;
  continueWatching: ContinueWatchingEntry | null;
  isInMyList?: boolean;
  isFollowing?: boolean;
  myListIds?: string[];
  viewerId: string;
  viewerName: string;
  user?: UserAccountPublic | null;
  authToken?: string | null;
  onBack: () => void;
  onOpenSearch: () => void;
  onOpenProfile: () => void;
  onSaveProgress: (entry: ContinueWatchingEntry) => void;
  onToggleMyList?: (seriesId: string) => void;
  onToggleFollow?: (seriesId: string) => void;
  onOpenSeriesDownload?: (series: SeriesItem) => void;
  onShareTitle: (target: { id: string; title: string }) => void;
  onReportTitle: (target: {
    contentId: string;
    contentType: 'movie' | 'series';
    title: string;
  }) => void;
  onSelectGenre?: (genre: string) => void;
  onSelectSimilarSeries?: (series: SeriesItem) => void;
  onLandscapeChange?: (isLandscape: boolean) => void;
  onTrackEpisodePlay?: (series: SeriesItem) => void;
  onPlayWithAdGate?: (proceed: () => void) => void;
  onRequireLogin?: () => void;
  onShowToast?: (msg: string) => void;
}

export const SeriesView: React.FC<SeriesViewProps> = ({
  series,
  similarSeries = [],
  adConfig,
  settings,
  initialEpisodeId,
  continueWatching,
  isInMyList = false,
  isFollowing = false,
  myListIds = [],
  viewerId,
  viewerName,
  user = null,
  authToken = null,
  onBack,
  onOpenSearch,
  onOpenProfile,
  onSaveProgress,
  onToggleMyList,
  onToggleFollow,
  onOpenSeriesDownload,
  onShareTitle,
  onReportTitle,
  onSelectGenre,
  onSelectSimilarSeries,
  onLandscapeChange,
  onTrackEpisodePlay,
  onPlayWithAdGate,
  onRequireLogin,
  onShowToast,
}) => {
  const [isLandscape, setIsLandscape] = useState(false);
  const [playingTrailer, setPlayingTrailer] = useState(false);
  const [resolvedCast, setResolvedCast] = useState(series.cast || []);
  const [resolvedTrailerId, setResolvedTrailerId] = useState(
    series.trailerYoutubeId || ''
  );
  const [trailerLoading, setTrailerLoading] = useState(!series.trailerYoutubeId);
  const lastProgressSyncRef = useRef(0);

  useEffect(() => {
    setPlayingTrailer(false);
    setResolvedCast(series.cast || []);
    setResolvedTrailerId(series.trailerYoutubeId || '');

    const needsLookup = !series.trailerYoutubeId || !series.cast?.length;
    if (!needsLookup || (!series.title && !series.tmdbId)) {
      setTrailerLoading(false);
      return;
    }

    setTrailerLoading(!series.trailerYoutubeId);
    let active = true;
    const params = new URLSearchParams({
      kind: 'tv',
      title: series.title,
    });
    if (series.tmdbId) params.set('tmdbId', String(series.tmdbId));

    fetch(`/api/tmdb/play-info?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active) return;
        const fallbackEpId = series.seasons[0]?.episodes[0]?.youtubeId || '';
        if (data) {
          if ((!series.cast || series.cast.length === 0) && Array.isArray(data.cast)) {
            setResolvedCast(data.cast);
          }
          if (!series.trailerYoutubeId) {
            setResolvedTrailerId(data.trailerYoutubeId || fallbackEpId);
          }
        } else if (!series.trailerYoutubeId && fallbackEpId) {
          setResolvedTrailerId(fallbackEpId);
        }
      })
      .catch(() => {
        const fallbackEpId = series.seasons[0]?.episodes[0]?.youtubeId || '';
        if (active && !series.trailerYoutubeId && fallbackEpId) {
          setResolvedTrailerId(fallbackEpId);
        }
      })
      .finally(() => {
        if (active) setTrailerLoading(false);
      });

    return () => {
      active = false;
    };
  }, [series]);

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
  const [autoPlayNext, setAutoPlayNext] = useState(settings.playNextEpisodeAuto);

  useEffect(() => {
    setAutoPlayNext(settings.playNextEpisodeAuto);
  }, [settings.playNextEpisodeAuto]);

  const currentSeasonObj =
    series.seasons.find((s) => s.seasonNumber === selectedSeason) || series.seasons[0];
  const episodes = currentSeasonObj?.episodes || [];

  const handlePlayEpisode = (
    seasonNum: number,
    ep: Episode,
    options?: { skipAdGate?: boolean }
  ) => {
    const startEpisode = () => {
      const resumeSec =
        continueWatching &&
        continueWatching.seriesId === series.id &&
        continueWatching.episodeId === ep.id
          ? continueWatching.positionSeconds
          : 0;
      const epWithFallback =
        !ep.youtubeId && !ep.videoUrl && resolvedTrailerId
          ? { ...ep, youtubeId: resolvedTrailerId }
          : ep;
      onTrackEpisodePlay?.(series);
      setPlayingTrailer(false);
      setSelectedSeason(seasonNum);
      setActiveEpisode({
        seasonNumber: seasonNum,
        episode: epWithFallback,
        startSeconds: resumeSec,
      });
    };

    if (!options?.skipAdGate && onPlayWithAdGate) {
      onPlayWithAdGate(startEpisode);
    } else {
      startEpisode();
    }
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
      handlePlayEpisode(currentS.seasonNumber, nextEp, { skipAdGate: true });
      return;
    }
    const nextSeason = series.seasons[seasonIdx + 1];
    if (nextSeason && nextSeason.episodes.length > 0) {
      handlePlayEpisode(nextSeason.seasonNumber, nextSeason.episodes[0], {
        skipAdGate: true,
      });
    }
  };

  return (
    <div
      className={isLandscape ? 'w-full' : 'w-full pb-24'}
      data-testid={
        playingTrailer
          ? 'series-trailer-player'
          : activeEpisode
            ? 'series-episode-player'
            : 'series-details-page'
      }
    >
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

      {/* Custom Horizontal StreamWilly Player — Full Episode or Official Series Trailer */}
      {playingTrailer && resolvedTrailerId ? (
        <div>
          <YouTubePlayerFrame
            key={`ser-trl-${series.id}-${resolvedTrailerId}`}
            youtubeId={resolvedTrailerId}
            videoType="youtube"
            title={`${series.title} — Trailer`}
            posterUrl={series.backdropUrl || series.posterUrl}
            subtitleKey={`series:${series.id}`}
            subtitleOverview={series.description}
            fallbackDurationSeconds={150}
            skipSeconds={settings.skipJumpsSeconds}
            initialPlaybackRate={settings.startingSpeed}
            autoSubtitles={settings.subtitlesOnAuto}
            replayLabel="Replay Trailer"
            nextLabel="Play Full Series"
            onNextItem={() => {
              setPlayingTrailer(false);
              handleMainPlay();
            }}
            onLandscapeChange={handleLandscapeChange}
          />
          {!isLandscape && (
            <div className="px-4 pt-3 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#E50914] uppercase tracking-wider">
                    Now Playing · Official Trailer
                  </p>
                  <h2 className="font-display text-lg font-bold text-white truncate">
                    {series.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPlayingTrailer(false);
                    handleMainPlay();
                  }}
                  className="min-h-[38px] px-4 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Play Full Series</span>
                </button>
              </div>
            </div>
          )}
        </div>
      ) : activeEpisode ? (
        <div>
          <YouTubePlayerFrame
            key={`${activeEpisode.episode.id}-${activeEpisode.episode.youtubeId}-${activeEpisode.episode.videoUrl || ''}`}
            youtubeId={activeEpisode.episode.youtubeId}
            videoType={activeEpisode.episode.videoType}
            videoUrl={activeEpisode.episode.videoUrl}
            title={`${series.title} - ${activeEpisode.episode.title}`}
            posterUrl={activeEpisode.episode.thumbnailUrl || series.backdropUrl}
            subtitleKey={`series:${series.id}`}
            subtitleOverview={activeEpisode.episode.description || series.description}
            initialStartSeconds={activeEpisode.startSeconds}
            fallbackDurationSeconds={activeEpisode.episode.durationSeconds}
            skipSeconds={settings.skipJumpsSeconds}
            initialPlaybackRate={settings.startingSpeed}
            autoSubtitles={settings.subtitlesOnAuto}
            nextLabel="Next Episode on StreamWilly"
            onNextItem={() => {
              const seasonIdx = series.seasons.findIndex(
                (s) => s.seasonNumber === activeEpisode.seasonNumber
              );
              if (seasonIdx !== -1) {
                const currentS = series.seasons[seasonIdx];
                const epIdx = currentS.episodes.findIndex(
                  (e) => e.id === activeEpisode.episode.id
                );
                if (epIdx !== -1 && epIdx + 1 < currentS.episodes.length) {
                  handlePlayEpisode(currentS.seasonNumber, currentS.episodes[epIdx + 1], {
                    skipAdGate: true,
                  });
                  return;
                }
                const nextSeason = series.seasons[seasonIdx + 1];
                if (nextSeason && nextSeason.episodes.length > 0) {
                  handlePlayEpisode(nextSeason.seasonNumber, nextSeason.episodes[0], {
                    skipAdGate: true,
                  });
                  return;
                }
              }
              onBack();
            }}
            onProgress={(cur, dur) => {
              const now = Date.now();
              if (cur >= 4 && now - lastProgressSyncRef.current >= 4000) {
                lastProgressSyncRef.current = now;
                onSaveProgress({
                  seriesId: series.id,
                  seasonNumber: activeEpisode.seasonNumber,
                  episodeId: activeEpisode.episode.id,
                  episodeNumber: activeEpisode.episode.episodeNumber,
                  episodeTitle: activeEpisode.episode.title,
                  positionSeconds: Math.floor(cur),
                  durationSeconds: Math.floor(dur),
                  updatedAt: now,
                });
              }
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

              {/* Player Page Action Buttons: Download, My List Heart, Share, Report */}
              <div className="flex flex-wrap items-center gap-2">
                {onOpenSeriesDownload && (
                  <button
                    type="button"
                    onClick={() => onOpenSeriesDownload(series)}
                    data-testid="player-download-series-btn"
                    className="min-h-[44px] px-4 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download</span>
                  </button>
                )}
                {onToggleMyList && (
                  <button
                    type="button"
                    onClick={() => onToggleMyList(series.id)}
                    data-testid="player-series-mylist-btn"
                    className={`min-h-[44px] px-4 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                      isInMyList
                        ? 'bg-white text-black border-white'
                        : 'bg-[#181818] hover:bg-[#222] text-white border-white/15'
                    }`}
                  >
                    {isInMyList ? (
                      <>
                        <Check className="w-4 h-4 text-[#E50914]" />
                        <span>In My List</span>
                      </>
                    ) : (
                      <>
                        <Heart className="w-4 h-4" />
                        <span>My List</span>
                      </>
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onShareTitle({ id: series.id, title: series.title })}
                  data-testid="player-series-share-btn"
                  className="min-h-[44px] px-4 rounded-xl bg-[#181818] hover:bg-[#222] border border-white/15 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Share2 className="w-4 h-4" />
                  <span>Share</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onReportTitle({
                      contentId: series.id,
                      contentType: 'series',
                      title: series.title,
                    })
                  }
                  data-testid="player-series-report-btn"
                  className="min-h-[44px] px-4 rounded-xl bg-[#181818] hover:bg-[#222] border border-white/15 text-neutral-300 hover:text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Flag className="w-4 h-4" />
                  <span>Report</span>
                </button>
              </div>
            </div>
          )}
        </div>
      ) : null}

      {!isLandscape && (
        <div className="px-4 pt-4 space-y-5">
          {/* Full Series Details Hero */}
          <section className="relative rounded-2xl overflow-hidden bg-[#141414] border border-white/10">
            <div className="relative h-[240px] sm:h-[320px] w-full">
              <img
                src={series.backdropUrl || series.posterUrl}
                alt={series.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-black/55 to-black/15" />

              <div className="absolute inset-x-4 bottom-4 sm:inset-x-6 sm:bottom-6 flex items-end gap-4">
                <img
                  src={series.posterUrl}
                  alt={series.title}
                  referrerPolicy="no-referrer"
                  className="hidden sm:block w-24 aspect-[3/4] rounded-xl object-cover border border-white/20 shadow-2xl shrink-0"
                />
                <div className="space-y-2 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {series.isTmdbTrending && (
                      <span className="inline-block px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/30 text-[10px] font-bold uppercase text-amber-300">
                        Trending
                      </span>
                    )}
                    <span className="inline-block px-2 py-0.5 rounded bg-white/15 border border-white/20 text-[10px] font-extrabold uppercase text-white">
                      {series.ageRating || series.maturityRating || 'PG'}
                    </span>
                  </div>
                  <h1 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-tight text-white">
                    {series.title}
                  </h1>
                  <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-neutral-200 tabular-nums">
                    <span className="inline-flex items-center gap-1 text-amber-400 font-bold">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      {series.rating.toFixed(1)}
                    </span>
                    <span>·</span>
                    <span>{series.year}</span>
                    <span>·</span>
                    <span>
                      {series.seasons.length}{' '}
                      {series.seasons.length === 1 ? 'Season' : 'Seasons'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-4 sm:p-6 pt-3 space-y-4">
              {series.genres.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {Array.from(new Set(series.genres)).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => onSelectGenre?.(g)}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-[#E50914] text-[11px] font-semibold text-neutral-200 hover:text-white transition-colors"
                    >
                      {g}
                    </button>
                  ))}
                </div>
              )}

              <p className="text-[15px] text-neutral-300 leading-relaxed">
                {series.description}
              </p>

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    handleMainPlay();
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  data-testid="series-play-btn"
                  className="w-full min-h-[50px] py-3.5 px-5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-[16px] font-bold inline-flex items-center justify-center gap-2 shadow-lg transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>
                    {continueWatching && continueWatching.seriesId === series.id
                      ? `Resume S${continueWatching.seasonNumber} E${continueWatching.episodeNumber}`
                      : 'Play Series'}
                  </span>
                </button>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (!resolvedTrailerId) {
                        onShowToast?.(
                          trailerLoading
                            ? 'Loading trailer...'
                            : 'Trailer is unavailable right now.'
                        );
                        return;
                      }
                      onTrackEpisodePlay?.(series);
                      setActiveEpisode(null);
                      setPlayingTrailer(true);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    data-testid="series-trailer-btn"
                    className="min-h-[48px] py-3.5 px-3 rounded-xl bg-[#1F1F22] hover:bg-[#2B2B30] border border-white/20 text-white text-[16px] font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <Play className="w-4 h-4 fill-[#E50914] text-[#E50914]" />
                    <span>
                      {trailerLoading && !resolvedTrailerId
                        ? 'Loading...'
                        : 'Watch Trailer'}
                    </span>
                  </button>

                  {onOpenSeriesDownload && (
                    <button
                      type="button"
                      onClick={() => onOpenSeriesDownload(series)}
                      data-testid="download-series-btn"
                      className="min-h-[48px] py-3.5 px-3 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-[16px] font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download Series</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-0.5">
                  {onToggleMyList && (
                    <button
                      type="button"
                      onClick={() => onToggleMyList(series.id)}
                      data-testid="series-mylist-btn"
                      className={`min-h-[48px] py-3.5 px-3 rounded-xl border text-[16px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                        isInMyList
                          ? 'bg-white text-black border-white'
                          : 'bg-[#1F1F22] hover:bg-[#2B2B30] text-white border-white/15'
                      }`}
                    >
                      {isInMyList ? (
                        <>
                          <Check className="w-4 h-4 text-[#E50914]" />
                          <span>In My List</span>
                        </>
                      ) : (
                        <>
                          <Heart className="w-4 h-4" />
                          <span>My List</span>
                        </>
                      )}
                    </button>
                  )}

                  {onToggleFollow && (
                    <button
                      type="button"
                      onClick={() => onToggleFollow(series.id)}
                      data-testid="follow-series-btn"
                      className={`min-h-[48px] py-3.5 px-3 rounded-xl border text-[16px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                        isFollowing
                          ? 'bg-[#E50914] text-white border-[#E50914]'
                          : 'bg-[#1F1F22] hover:bg-[#2B2B30] text-white border-white/15'
                      }`}
                    >
                      {isFollowing ? (
                        <>
                          <BellRing className="w-4 h-4" />
                          <span>Following</span>
                        </>
                      ) : (
                        <>
                          <Bell className="w-4 h-4" />
                          <span>Follow</span>
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onShareTitle({ id: series.id, title: series.title })}
                    data-testid="series-share-btn"
                    className="min-h-[48px] py-3.5 px-3 rounded-xl bg-[#1F1F22] hover:bg-[#2B2B30] border border-white/15 text-white text-[16px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>Share</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onReportTitle({
                        contentId: series.id,
                        contentType: 'series',
                        title: series.title,
                      })
                    }
                    data-testid="report-series-btn"
                    className="min-h-[48px] py-3.5 px-3 rounded-xl bg-[#1F1F22] hover:bg-[#2B2B30] border border-white/15 text-neutral-300 hover:text-white text-[16px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Flag className="w-4 h-4" />
                    <span>Report</span>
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
                  className={`min-h-[44px] py-2.5 px-5 rounded-xl text-[15px] font-semibold whitespace-nowrap shrink-0 ${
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
                      <h3 className="font-display text-[18px] font-bold text-white truncate">
                        Episode {ep.episodeNumber} · {ep.title}
                      </h3>
                      <p className="text-[15px] text-neutral-400 line-clamp-2 leading-relaxed">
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

                    <button
                      type="button"
                      onClick={() => handlePlayEpisode(selectedSeason, ep)}
                      aria-label={`Play Episode ${ep.episodeNumber}`}
                      className="min-h-[44px] min-w-[44px] rounded-full border border-white/25 hover:border-[#E50914] hover:text-[#E50914] flex items-center justify-center text-neutral-200 transition-colors shrink-0"
                    >
                      <Play className="w-4 h-4 ml-0.5" />
                    </button>
                  </article>
                );
              })
            )}
          </div>

          {/* @StreamWilly, Subscribe pill (FREE), Views, Likes, Cast, Reviews */}
          <PlayerEngagementBar
            targetType="series"
            targetId={series.id}
            views={series.views || 0}
            cast={resolvedCast}
            viewerId={viewerId}
            viewerName={viewerName}
            user={user}
            authToken={authToken}
            onRequireLogin={onRequireLogin}
            onShowToast={onShowToast}
          />

          {/* More Like This */}
          {similarSeries.length > 0 && onSelectSimilarSeries && (
            <section className="space-y-3 pt-1">
              <h2 className="font-display text-lg font-bold text-white">More Like This</h2>
              <div className="flex items-start gap-3 overflow-x-auto no-scrollbar pb-2">
                {similarSeries.map((rel) => (
                  <PosterCard
                    key={rel.id}
                    title={rel.title}
                    posterUrl={rel.posterUrl}
                    year={rel.year}
                    durationOrSeasons={`${rel.seasons.length} Season${rel.seasons.length === 1 ? '' : 's'}`}
                    rating={rel.rating}
                    genre={rel.genres[0] || rel.category}
                    onClick={() => onSelectSimilarSeries(rel)}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};

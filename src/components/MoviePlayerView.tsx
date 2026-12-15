import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Download,
  Flag,
  Heart,
  Play,
  Share2,
  Star,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  AdConfig,
  MovieItem,
  MovieSubtitleTrack,
  StreamWillySettings,
  UserAccountPublic,
} from '../types/streamwilly';
import { resolvePosterUrl } from '../utils/posterFallback';
import { recordMovieViewIfEligible } from '../utils/localEngagement';
import { buildTinySourceCredit } from '../utils/sourceCredit';
import { fetchSubtitlesFromSupabase } from '../utils/supabaseClient';
import { extractYouTubeVideoId } from '../utils/youtubeFilter';
import { PlayerEngagementBar } from './PlayerEngagementBar';
import { PosterCard } from './PosterCard';
import { YouTubePlayerFrame } from './YouTubePlayerFrame';

interface MoviePlayerViewProps {
  movie: MovieItem;
  relatedMovies: MovieItem[];
  adConfig: AdConfig;
  settings: StreamWillySettings;
  isInWatchLater: boolean;
  myListIds?: string[];
  initialStartSeconds?: number;
  initialMode?: 'movie' | 'trailer';
  initialTrailerYoutubeId?: string;
  viewerId: string;
  viewerName: string;
  user?: UserAccountPublic | null;
  authToken?: string | null;
  onBack: () => void;
  onToggleWatchLater: (movieId: string) => void;
  onDownloadMovie: (movie: MovieItem) => void;
  onShareTitle: (target: { id: string; title: string }) => void;
  onReportTitle: (target: {
    contentId: string;
    contentType: 'movie' | 'series';
    title: string;
  }) => void;
  onSelectRelated: (movie: MovieItem) => void;
  onSelectGenre?: (genre: string) => void;
  onMovieEnded: (movieId: string) => void;
  onSaveProgress?: (
    movie: MovieItem,
    positionSeconds: number,
    durationSeconds: number
  ) => void;
  onLandscapeChange?: (isLandscape: boolean) => void;
  onRequireLogin?: () => void;
  onOpenSignup?: () => void;
  onShowToast?: (msg: string) => void;
}

export const MoviePlayerView: React.FC<MoviePlayerViewProps> = ({
  movie,
  relatedMovies,
  adConfig,
  settings,
  isInWatchLater,
  myListIds = [],
  initialStartSeconds = 0,
  initialMode = 'movie',
  initialTrailerYoutubeId,
  viewerId,
  viewerName,
  user = null,
  authToken = null,
  onBack,
  onToggleWatchLater,
  onDownloadMovie,
  onShareTitle,
  onReportTitle,
  onSelectRelated,
  onSelectGenre,
  onMovieEnded,
  onSaveProgress,
  onLandscapeChange,
  onRequireLogin,
  onOpenSignup,
  onShowToast,
}) => {
  const initialMovieYoutubeId =
    movie.youtubeId || extractYouTubeVideoId(movie.youtubeUrl || '') || '';
  const [playNonce, setPlayNonce] = useState(0);
  const [isLandscape, setIsLandscape] = useState(false);
  const [playerMode, setPlayerMode] = useState<'movie' | 'trailer'>(initialMode);
  const [resolvedYoutubeId, setResolvedYoutubeId] = useState(initialMovieYoutubeId);
  const [resolvedTrailerId, setResolvedTrailerId] = useState(
    initialTrailerYoutubeId || movie.trailerYoutubeId || ''
  );
  const [resolvedCast, setResolvedCast] = useState(movie.cast || []);
  const [movieSubtitles, setMovieSubtitles] = useState<MovieSubtitleTrack[]>([]);
  const [showPostMovieGuestPrompt, setShowPostMovieGuestPrompt] = useState(false);
  const lastSavedAtRef = useRef(0);
  const sourceCredit = buildTinySourceCredit({
    videoType: movie.videoType,
    videoUrl: movie.videoUrl,
    youtubeId: resolvedYoutubeId || movie.youtubeId,
    youtubeUrl: movie.youtubeUrl,
    channelTitle: movie.channelTitle,
    legalSource: movie.legalSource,
  });

  // Load StreamWilly Own .srt / .vtt subtitles for this movie
  useEffect(() => {
    let active = true;
    setMovieSubtitles([]);
    fetch(`/api/subtitles/${encodeURIComponent(movie.id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active) return;
        const apiTracks = Array.isArray(data?.subtitles) ? data.subtitles : [];
        if (apiTracks.length > 0) {
          setMovieSubtitles(apiTracks);
          return;
        }
        return fetchSubtitlesFromSupabase(movie.id).then((sbRes) => {
          if (active && sbRes.ok && sbRes.subtitles.length > 0) {
            setMovieSubtitles(sbRes.subtitles);
          }
        });
      })
      .catch(() => {
        fetchSubtitlesFromSupabase(movie.id)
          .then((sbRes) => {
            if (active && sbRes.ok && sbRes.subtitles.length > 0) {
              setMovieSubtitles(sbRes.subtitles);
            }
          })
          .catch(() => {});
      });
    return () => {
      active = false;
    };
  }, [movie.id]);

  useEffect(() => {
    const baseYoutubeId =
      movie.youtubeId || extractYouTubeVideoId(movie.youtubeUrl || '') || '';
    setPlayerMode(initialMode);
    setResolvedYoutubeId(baseYoutubeId);
    setResolvedTrailerId(
      initialTrailerYoutubeId || movie.trailerYoutubeId || ''
    );
    setResolvedCast(movie.cast || []);
    setShowPostMovieGuestPrompt(false);

    const needsTmdbLookup =
      !movie.id.startsWith('arc-') &&
      ((!baseYoutubeId && movie.videoType !== 'upload') ||
        (!initialTrailerYoutubeId && !movie.trailerYoutubeId) ||
        !movie.cast?.length);

    if (!needsTmdbLookup || (!movie.title && !movie.tmdbId)) return;

    let active = true;
    const params = new URLSearchParams({
      kind: 'movie',
      title: movie.title,
    });
    if (movie.tmdbId) params.set('tmdbId', String(movie.tmdbId));

    fetch(`/api/tmdb/play-info?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (!baseYoutubeId && data.trailerYoutubeId) {
          setResolvedYoutubeId(data.trailerYoutubeId);
        }
        if (!initialTrailerYoutubeId && !movie.trailerYoutubeId) {
          setResolvedTrailerId(data.trailerYoutubeId || baseYoutubeId || '');
        }
        if ((!movie.cast || movie.cast.length === 0) && Array.isArray(data.cast)) {
          setResolvedCast(data.cast);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [movie, initialMode, initialTrailerYoutubeId]);

  const handleLandscapeChange = (next: boolean) => {
    setIsLandscape(next);
    onLandscapeChange?.(next);
  };

  const handleSwitchToFullMovie = () => {
    setPlayerMode('movie');
    setPlayNonce((n) => n + 1);
  };

  const handleSwitchToTrailer = () => {
    if (!resolvedTrailerId && !resolvedYoutubeId) {
      onShowToast?.('Trailer is unavailable right now.');
      return;
    }
    setPlayerMode('trailer');
    setPlayNonce((n) => n + 1);
  };

  const isTrailerMode = playerMode === 'trailer';
  const activeYoutubeId = isTrailerMode
    ? resolvedTrailerId || resolvedYoutubeId
    : resolvedYoutubeId;

  return (
    <div
      className={isLandscape ? 'w-full' : 'w-full pb-24'}
      data-testid={isTrailerMode ? 'movie-trailer-player-page' : 'movie-full-player-page'}
    >
      {/* Top Bar (hidden in landscape mode) */}
      {!isLandscape && (
        <header className="sticky top-0 z-30 bg-[#0A0A0A]/95 backdrop-blur-md border-b border-white/10 px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to browse"
              className="min-h-[44px] min-w-[44px] -ml-2 rounded-full hover:bg-white/10 flex items-center justify-center text-white transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-6 h-6 rounded-md bg-[#E50914] flex items-center justify-center font-display font-bold text-xs text-white shrink-0">
                S
              </span>
              <span className="font-display text-base font-bold text-white truncate">
                StreamWilly
              </span>
              {isTrailerMode && (
                <span className="px-2 py-0.5 rounded bg-[#E50914]/20 border border-[#E50914]/40 text-[10px] font-bold uppercase tracking-wider text-white shrink-0">
                  Official Trailer
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                onReportTitle({
                  contentId: movie.id,
                  contentType: 'movie',
                  title: movie.title,
                })
              }
              aria-label="Report video issue"
              className="min-h-[44px] min-w-[44px] rounded-full hover:bg-white/10 flex items-center justify-center text-neutral-300 hover:text-white transition-colors"
            >
              <Flag className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onShareTitle({ id: movie.id, title: movie.title })}
              aria-label="Share movie"
              className="min-h-[44px] min-w-[44px] rounded-full hover:bg-white/10 flex items-center justify-center text-white transition-colors"
            >
              <Share2 className="w-5 h-5" />
            </button>
          </div>
        </header>
      )}

      {/* Custom Hybrid StreamWilly Player */}
      <YouTubePlayerFrame
        key={`${movie.id}-${playerMode}-${activeYoutubeId}-${isTrailerMode ? '' : movie.videoUrl || ''}-${playNonce}`}
        youtubeId={activeYoutubeId}
        videoType={isTrailerMode ? 'youtube' : movie.videoType}
        videoUrl={isTrailerMode ? undefined : movie.videoUrl}
        title={isTrailerMode ? `${movie.title} — Trailer` : movie.title}
        posterUrl={resolvePosterUrl(movie.backdropUrl || movie.posterUrl, movie.category)}
        subtitleKey={`movie:${movie.id}`}
        subtitles={movieSubtitles}
        initialStartSeconds={isTrailerMode ? 0 : initialStartSeconds}
        fallbackDurationSeconds={isTrailerMode ? 150 : movie.durationSeconds}
        skipSeconds={settings.skipJumpsSeconds}
        initialPlaybackRate={settings.startingSpeed}
        autoSubtitles={settings.subtitlesOnAuto}
        replayLabel={isTrailerMode ? 'Replay Trailer' : 'Replay'}
        nextLabel={isTrailerMode ? 'Play Full Movie' : 'Next Movie'}
        onBackToBrowse={onBack}
        onNextItem={() => {
          if (isTrailerMode) {
            handleSwitchToFullMovie();
            return;
          }
          if (relatedMovies.length > 0) {
            onSelectRelated(relatedMovies[0]);
          } else {
            setPlayNonce((n) => n + 1);
          }
        }}
        onProgress={(cur, dur) => {
          if (isTrailerMode) return;
          if (cur > 30) {
            const viewRes = recordMovieViewIfEligible(movie.id, cur);
            if (viewRes.counted && typeof window !== 'undefined') {
              window.dispatchEvent(
                new CustomEvent('streamwilly:views-updated', {
                  detail: { movieId: movie.id, views: viewRes.views },
                })
              );
              fetch(`/api/movies/${encodeURIComponent(movie.id)}/view`, {
                method: 'POST',
              }).catch(() => undefined);
            }
          }
          if (!onSaveProgress || cur < 5) return;
          const now = Date.now();
          if (now - lastSavedAtRef.current < 4000) return;
          lastSavedAtRef.current = now;
          onSaveProgress(movie, cur, dur);
        }}
        onEnded={() => {
          if (!isTrailerMode) {
            onMovieEnded(movie.id);
            if (!user) {
              setShowPostMovieGuestPrompt(true);
            }
          }
        }}
        onLandscapeChange={handleLandscapeChange}
      />

      {!isLandscape && (
        <div className="px-4 pt-4 space-y-5">
          {/* Movie Title & Metadata */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded bg-white/15 text-[11px] font-extrabold uppercase text-white">
                {movie.ageRating || 'PG'}
              </span>
              <span className="px-2 py-0.5 rounded bg-white/10 text-[11px] font-bold uppercase text-neutral-300">
                {movie.category}
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-tight text-white">
              {isTrailerMode ? `${movie.title} — Official Trailer` : movie.title}
            </h1>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] text-neutral-300 tabular-nums">
              <span>{movie.year}</span>
              <span aria-hidden="true">·</span>
              <span>{isTrailerMode ? 'Official Trailer' : movie.durationLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-amber-400 font-semibold">
                <Star className="w-4 h-4 fill-current" />
                <span>{movie.rating.toFixed(1)}</span>
              </span>
            </div>

            {movie.genres.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {Array.from(new Set(movie.genres)).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => onSelectGenre?.(g)}
                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-[#E50914] text-xs font-semibold text-neutral-200 hover:text-white transition-colors"
                  >
                    {g}
                  </button>
                ))}
              </div>
            )}

            <p className="text-[15px] text-neutral-300 leading-relaxed">
              {movie.description}
            </p>
          </section>

          {/* Action Buttons Row */}
          <div className="flex flex-wrap items-center gap-2.5">
            {isTrailerMode ? (
              <button
                type="button"
                onClick={handleSwitchToFullMovie}
                data-testid="switch-to-full-movie-btn"
                className="min-h-[48px] py-3.5 px-5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-[16px] font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Play Full Movie</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setPlayNonce((n) => n + 1)}
                  className="min-h-[48px] py-3.5 px-5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-[16px] font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Play Movie</span>
                </button>
                {(resolvedTrailerId || resolvedYoutubeId) && (
                  <button
                    type="button"
                    onClick={handleSwitchToTrailer}
                    className="min-h-[48px] py-3.5 px-4 rounded-xl bg-[#181818] hover:bg-[#222] border border-white/15 text-white text-[16px] font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Play className="w-4 h-4 text-[#E50914]" />
                    <span>Watch Trailer</span>
                  </button>
                )}
              </>
            )}

            <button
              type="button"
              onClick={() => onDownloadMovie(movie)}
              data-testid="player-download-movie-btn"
              className="min-h-[48px] py-3.5 px-4 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-[16px] font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Download Movie</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleWatchLater(movie.id)}
              className={`min-h-[48px] py-3.5 px-4 rounded-xl border text-[16px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                isInWatchLater
                  ? 'bg-white text-black border-white'
                  : 'bg-[#181818] hover:bg-[#222] text-white border-white/15'
              }`}
            >
              {isInWatchLater ? (
                <>
                  <Check className="w-4 h-4 shrink-0 text-[#E50914]" />
                  <span>In My List</span>
                </>
              ) : (
                <>
                  <Heart className="w-4 h-4 shrink-0" />
                  <span>My List</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onShareTitle({ id: movie.id, title: movie.title })}
              className="min-h-[48px] py-3.5 px-4 rounded-xl bg-[#181818] hover:bg-[#222] border border-white/15 text-white text-[16px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Share2 className="w-4 h-4" />
              <span>Share</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onReportTitle({
                  contentId: movie.id,
                  contentType: 'movie',
                  title: movie.title,
                })
              }
              data-testid="player-report-btn"
              className="min-h-[48px] py-3.5 px-4 rounded-xl bg-[#181818] hover:bg-[#222] border border-white/15 text-neutral-300 hover:text-white text-[16px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Flag className="w-4 h-4" />
              <span>Report</span>
            </button>
          </div>

          {/* Netflix-style Engagement Row: Likes, Comments, Views, My List & Real TMDB Cast */}
          <PlayerEngagementBar
            targetType="movie"
            targetId={movie.id}
            views={movie.views}
            cast={resolvedCast}
            viewerId={viewerId}
            viewerName={viewerName}
            user={user}
            authToken={authToken}
            isInMyList={isInWatchLater}
            onToggleMyList={() => onToggleWatchLater(movie.id)}
            onRequireLogin={onRequireLogin}
            onShowToast={onShowToast}
          />

          {/* More Like This */}
          {relatedMovies.length > 0 && (
            <section className="space-y-3 pt-1">
              <h2 className="font-display text-lg font-bold text-white">
                More Like This
              </h2>
              <div className="flex items-start gap-3 overflow-x-auto no-scrollbar pb-2">
                {relatedMovies.map((rel) => (
                  <PosterCard
                    key={rel.id}
                    title={rel.title}
                    posterUrl={rel.posterUrl}
                    year={rel.year}
                    durationOrSeasons={rel.durationLabel}
                    rating={rel.rating}
                    genre={rel.genres[0] || rel.category}
                    onClick={() => onSelectRelated(rel)}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Tiny, discreet legal footer credit (10px grey, after Cast & More Like This) */}
          <footer
            data-testid="player-footer-credit"
            className="pt-6 pb-2 border-t border-white/5 flex items-center justify-between gap-2 text-[10px] text-neutral-600"
          >
            <span>© 2026 StreamWilly</span>
            {sourceCredit.url ? (
              <a
                href={sourceCredit.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[10px] text-neutral-600 hover:text-neutral-400 transition-colors"
              >
                {sourceCredit.label}
              </a>
            ) : (
              <span>{sourceCredit.label}</span>
            )}
          </footer>
        </div>
      )}

      {/* Post-Movie Guest Account Prompt */}
      {showPostMovieGuestPrompt && !user && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="post-movie-guest-popup"
          className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#141414] border border-white/15 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#E50914]">
                <UserPlus className="w-5 h-5" />
                <span className="text-xs font-extrabold uppercase tracking-wider">
                  Free Account
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowPostMovieGuestPrompt(false)}
                aria-label="Dismiss"
                className="min-h-[36px] min-w-[36px] rounded-full hover:bg-white/10 flex items-center justify-center text-neutral-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="font-display text-lg font-bold text-white">
              Liked it? Create free account to save it to My List
            </p>
            <p className="text-xs text-neutral-400">
              Sync My List, Continue Watching, Download History, and personalized recommendations across your devices.
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setShowPostMovieGuestPrompt(false);
                  onOpenSignup?.();
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-xs font-bold"
              >
                Create Account
              </button>
              <button
                type="button"
                onClick={() => setShowPostMovieGuestPrompt(false)}
                className="flex-1 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold"
              >
                Maybe Later
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

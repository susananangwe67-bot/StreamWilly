import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  Play,
  Share2,
  Star,
} from 'lucide-react';
import type { AdConfig, MovieItem } from '../types/streamwilly';
import { AdMobBannerSlot } from './AdMobWidgets';
import { PlayerEngagementBar } from './PlayerEngagementBar';
import { PosterCard } from './PosterCard';
import { YouTubePlayerFrame } from './YouTubePlayerFrame';

interface MoviePlayerViewProps {
  movie: MovieItem;
  relatedMovies: MovieItem[];
  adConfig: AdConfig;
  isInWatchLater: boolean;
  initialStartSeconds?: number;
  viewerId: string;
  viewerName: string;
  onBack: () => void;
  onToggleWatchLater: (movieId: string) => void;
  onSelectRelated: (movie: MovieItem) => void;
  onMovieEnded: (movieId: string) => void;
  onSaveProgress?: (
    movie: MovieItem,
    positionSeconds: number,
    durationSeconds: number
  ) => void;
  onLandscapeChange?: (isLandscape: boolean) => void;
  onShowToast?: (msg: string) => void;
}

export const MoviePlayerView: React.FC<MoviePlayerViewProps> = ({
  movie,
  relatedMovies,
  adConfig,
  isInWatchLater,
  initialStartSeconds = 0,
  viewerId,
  viewerName,
  onBack,
  onToggleWatchLater,
  onSelectRelated,
  onMovieEnded,
  onSaveProgress,
  onLandscapeChange,
  onShowToast,
}) => {
  const [shareCopied, setShareCopied] = useState(false);
  const [playNonce, setPlayNonce] = useState(0);
  const [isLandscape, setIsLandscape] = useState(false);
  const [resolvedYoutubeId, setResolvedYoutubeId] = useState(movie.youtubeId);
  const [resolvedCast, setResolvedCast] = useState(movie.cast || []);
  const lastSavedAtRef = useRef(0);

  useEffect(() => {
    setResolvedYoutubeId(movie.youtubeId);
    setResolvedCast(movie.cast || []);

    // If this is a TMDB Trending movie without a direct upload or youtubeId yet, resolve on demand
    if (movie.videoType === 'upload' && movie.videoUrl) return;
    if (movie.youtubeId && movie.cast && movie.cast.length > 0) return;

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
        if (!movie.youtubeId && data.trailerYoutubeId) {
          setResolvedYoutubeId(data.trailerYoutubeId);
        }
        if ((!movie.cast || movie.cast.length === 0) && Array.isArray(data.cast)) {
          setResolvedCast(data.cast);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [movie]);

  const handleLandscapeChange = (next: boolean) => {
    setIsLandscape(next);
    onLandscapeChange?.(next);
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/?movie=${encodeURIComponent(movie.id)}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${movie.title} on StreamWilly`,
          text: movie.description,
          url: shareUrl,
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2500);
    } catch {
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2500);
    }
  };

  return (
    <div className={isLandscape ? 'w-full' : 'w-full max-w-5xl mx-auto pb-24'}>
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
            </div>
          </div>

          <button
            type="button"
            onClick={handleShare}
            aria-label="Share movie"
            className="min-h-[44px] min-w-[44px] rounded-full hover:bg-white/10 flex items-center justify-center text-white transition-colors shrink-0"
          >
            {shareCopied ? (
              <Check className="w-5 h-5 text-emerald-400" />
            ) : (
              <Share2 className="w-5 h-5" />
            )}
          </button>
        </header>
      )}

      {/* Custom Hybrid StreamWilly Player (Priority #1 Upload, Fallback #2 YouTube/TMDB) */}
      <YouTubePlayerFrame
        key={`${movie.id}-${resolvedYoutubeId}-${movie.videoUrl || ''}-${playNonce}`}
        youtubeId={resolvedYoutubeId}
        videoType={movie.videoType}
        videoUrl={movie.videoUrl}
        title={movie.title}
        posterUrl={movie.backdropUrl}
        initialStartSeconds={initialStartSeconds}
        fallbackDurationSeconds={movie.durationSeconds}
        nextLabel="Next Movie from StreamWilly"
        onNextItem={() => {
          if (relatedMovies.length > 0) {
            onSelectRelated(relatedMovies[0]);
          } else {
            setPlayNonce((n) => n + 1);
          }
        }}
        onProgress={(cur, dur) => {
          if (!onSaveProgress || cur < 5) return;
          const now = Date.now();
          if (now - lastSavedAtRef.current < 4000) return;
          lastSavedAtRef.current = now;
          onSaveProgress(movie, cur, dur);
        }}
        onEnded={() => onMovieEnded(movie.id)}
        onLandscapeChange={handleLandscapeChange}
      />

      {!isLandscape && (
        <div className="px-4 pt-4 space-y-5">
          {/* AdMob Banner BELOW the player (never on video) */}
          <AdMobBannerSlot adConfig={adConfig} placement="below_player" />

          {/* Movie Title & Metadata */}
          <section className="space-y-2.5">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-tight text-white">
              {movie.title}
            </h1>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-neutral-300 tabular-nums">
              <span>{movie.year}</span>
              <span aria-hidden="true">·</span>
              <span>{movie.durationLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{movie.genres.join(', ')}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-amber-400 font-semibold">
                <Star className="w-3.5 h-3.5 fill-current" />
                <span>{movie.rating.toFixed(1)}</span>
              </span>
            </div>

            <p className="text-sm text-neutral-300 leading-relaxed max-w-3xl">
              {movie.description}
            </p>
          </section>

          {/* Action Buttons Row */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPlayNonce((n) => n + 1)}
              className="min-h-[44px] px-4 sm:px-5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Play</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleWatchLater(movie.id)}
              className={`flex-1 sm:flex-none min-h-[44px] px-3 sm:px-4 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                isInWatchLater
                  ? 'bg-white text-black border-white'
                  : 'bg-[#181818] hover:bg-[#222] text-white border-white/15'
              }`}
            >
              {isInWatchLater ? (
                <>
                  <Check className="w-4 h-4 shrink-0" />
                  <span>Saved</span>
                </>
              ) : (
                <>
                  <Bookmark className="w-4 h-4 shrink-0" />
                  <span>Add to Watch Later</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="min-h-[44px] px-3.5 sm:px-4 rounded-xl bg-[#181818] hover:bg-[#222] border border-white/15 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              {shareCopied ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <Share2 className="w-4 h-4" />
              )}
              <span>{shareCopied ? 'Copied' : 'Share'}</span>
            </button>
          </div>

          {/* @StreamWilly, Subscribe pill (FREE), Views, Likes, Cast, Comments */}
          <PlayerEngagementBar
            targetType="movie"
            targetId={movie.id}
            views={movie.views}
            cast={resolvedCast}
            viewerId={viewerId}
            viewerName={viewerName}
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
                    isTmdbTrending={rel.isTmdbTrending}
                    onClick={() => onSelectRelated(rel)}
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

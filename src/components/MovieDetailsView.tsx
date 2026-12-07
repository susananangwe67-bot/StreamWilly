import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Play,
  Plus,
  Share2,
  Star,
} from 'lucide-react';
import type { AdConfig, MovieItem } from '../types/streamwilly';
import { AdMobBannerSlot } from './AdMobWidgets';
import { PlayerEngagementBar } from './PlayerEngagementBar';
import { PosterCard } from './PosterCard';

interface MovieDetailsViewProps {
  movie: MovieItem;
  similarMovies: MovieItem[];
  adConfig: AdConfig;
  isInMyList: boolean;
  viewerId: string;
  viewerName: string;
  onBack: () => void;
  onPlayMovie: (movie: MovieItem) => void;
  onWatchTrailer: (movie: MovieItem, trailerYoutubeId: string) => void;
  onToggleMyList: (movieId: string) => void;
  onSelectMovieDetails: (movie: MovieItem) => void;
  onShowToast?: (msg: string) => void;
}

export const MovieDetailsView: React.FC<MovieDetailsViewProps> = ({
  movie,
  similarMovies,
  adConfig,
  isInMyList,
  viewerId,
  viewerName,
  onBack,
  onPlayMovie,
  onWatchTrailer,
  onToggleMyList,
  onSelectMovieDetails,
  onShowToast,
}) => {
  const [shareCopied, setShareCopied] = useState(false);
  const [resolvedCast, setResolvedCast] = useState(movie.cast || []);
  const [resolvedTrailerId, setResolvedTrailerId] = useState<string>(
    movie.trailerYoutubeId || ''
  );
  const [trailerLoading, setTrailerLoading] = useState(!movie.trailerYoutubeId);
  const [resolvedOverview, setResolvedOverview] = useState(movie.description);

  useEffect(() => {
    setResolvedCast(movie.cast || []);
    setResolvedTrailerId(movie.trailerYoutubeId || '');
    setResolvedOverview(movie.description);

    const needsTmdbLookup =
      !movie.trailerYoutubeId || !movie.cast?.length || !movie.description;
    if (!needsTmdbLookup || (!movie.title && !movie.tmdbId)) {
      setTrailerLoading(false);
      return;
    }

    setTrailerLoading(!movie.trailerYoutubeId);
    let active = true;
    const params = new URLSearchParams({
      kind: 'movie',
      title: movie.title,
    });
    if (movie.tmdbId) params.set('tmdbId', String(movie.tmdbId));

    fetch(`/api/tmdb/play-info?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active) return;
        if (data) {
          if (Array.isArray(data.cast) && data.cast.length > 0) {
            setResolvedCast(data.cast);
          }
          if (!movie.trailerYoutubeId) {
            setResolvedTrailerId(data.trailerYoutubeId || movie.youtubeId || '');
          }
          if (!movie.description && data.overview) {
            setResolvedOverview(data.overview);
          }
        } else if (!movie.trailerYoutubeId && movie.youtubeId) {
          setResolvedTrailerId(movie.youtubeId);
        }
      })
      .catch(() => {
        if (active && !movie.trailerYoutubeId && movie.youtubeId) {
          setResolvedTrailerId(movie.youtubeId);
        }
      })
      .finally(() => {
        if (active) setTrailerLoading(false);
      });

    return () => {
      active = false;
    };
  }, [movie]);

  const handleOpenTrailer = () => {
    const targetTrailerId = resolvedTrailerId || movie.youtubeId || '';
    if (!targetTrailerId) {
      onShowToast?.(
        trailerLoading
          ? 'Loading trailer...'
          : 'Trailer is unavailable right now.'
      );
      return;
    }
    onWatchTrailer(movie, targetTrailerId);
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/?movie=${encodeURIComponent(movie.id)}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${movie.title} on StreamWilly`,
          text: resolvedOverview,
          url: shareUrl,
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // ignore
    }
    setShareCopied(true);
    onShowToast?.('Movie link copied!');
    window.setTimeout(() => setShareCopied(false), 2500);
  };

  return (
    <div className="w-full max-w-5xl mx-auto pb-24">
      {/* Top Floating Header */}
      <header className="sticky top-0 z-30 bg-[#0A0A0A]/90 backdrop-blur-md border-b border-white/10 px-4 h-14 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="min-h-[44px] px-2 -ml-2 rounded-full hover:bg-white/10 inline-flex items-center gap-2 text-white transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
          <span className="font-display text-sm font-bold truncate max-w-[200px]">
            {movie.title}
          </span>
        </button>

        <button
          type="button"
          onClick={handleShare}
          aria-label="Share movie"
          className="min-h-[44px] min-w-[44px] rounded-full hover:bg-white/10 flex items-center justify-center text-white"
        >
          {shareCopied ? (
            <Check className="w-5 h-5 text-emerald-400" />
          ) : (
            <Share2 className="w-5 h-5" />
          )}
        </button>
      </header>

      {/* Backdrop Hero + Poster Card */}
      <section className="relative">
        <div className="relative h-[260px] sm:h-[360px] w-full overflow-hidden bg-black">
          <img
            src={movie.backdropUrl || movie.posterUrl}
            alt={movie.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-black/60 to-black/25" />
        </div>

        <div className="px-4 -mt-24 sm:-mt-28 relative z-10 flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-6">
          <div className="w-28 sm:w-36 aspect-[3/4] rounded-2xl overflow-hidden bg-[#181818] border border-white/15 shadow-2xl shrink-0">
            <img
              src={movie.posterUrl}
              alt={movie.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="flex-1 space-y-2 pb-1">
            <div className="flex flex-wrap items-center gap-2">
              {movie.isTmdbTrending && (
                <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/30 text-[10px] font-bold uppercase text-amber-300">
                  Trending
                </span>
              )}
              {movie.videoType === 'upload' && (
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/30 text-[10px] font-bold uppercase text-emerald-300">
                  HD Stream
                </span>
              )}
              <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-bold uppercase text-neutral-200">
                {movie.category}
              </span>
            </div>

            <h1 className="font-display text-2xl sm:text-4xl font-extrabold uppercase tracking-tight text-white leading-tight">
              {movie.title}
            </h1>

            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-neutral-300 tabular-nums">
              <span className="inline-flex items-center gap-1 text-amber-400 font-bold">
                <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                {movie.rating.toFixed(1)}
              </span>
              <span>·</span>
              <span>{movie.year}</span>
              <span>·</span>
              <span>{movie.durationLabel}</span>
              <span>·</span>
              <span>{movie.genres.join(', ')}</span>
            </div>
          </div>
        </div>
      </section>

      <div className="px-4 pt-5 space-y-6">
        {/* Primary Actions: ▶ Play Movie and ▶ Watch Trailer */}
        <div className="flex flex-col gap-2.5 max-w-sm">
          <button
            type="button"
            onClick={() => onPlayMovie(movie)}
            data-testid="movie-play-btn"
            className="w-full min-h-[48px] px-6 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-lg transition-transform active:scale-95"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Play Movie</span>
          </button>

          <button
            type="button"
            onClick={handleOpenTrailer}
            data-testid="movie-trailer-btn"
            disabled={trailerLoading && !resolvedTrailerId}
            className="w-full min-h-[46px] px-5 rounded-xl bg-[#1B1B1E] hover:bg-[#27272D] disabled:opacity-60 border border-white/20 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Play className="w-4 h-4 fill-[#E50914] text-[#E50914]" />
            <span>
              {trailerLoading && !resolvedTrailerId ? 'Loading Trailer...' : 'Watch Trailer'}
            </span>
          </button>

          <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
            <button
              type="button"
              onClick={() => onToggleMyList(movie.id)}
              className={`flex-1 min-h-[44px] px-4 rounded-xl border text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                isInMyList
                  ? 'bg-white text-black border-white'
                  : 'bg-[#1B1B1E] hover:bg-[#25252A] text-white border-white/15'
              }`}
            >
              {isInMyList ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>In My List</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>Add to My List</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="min-h-[44px] px-4 rounded-xl bg-[#1B1B1E] hover:bg-[#25252A] border border-white/15 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              {shareCopied ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <Share2 className="w-4 h-4" />
              )}
              <span>{shareCopied ? 'Copied' : 'Share'}</span>
            </button>
          </div>
        </div>

        {/* Overview */}
        <section className="space-y-1.5">
          <h2 className="font-display text-base font-bold text-white">Overview</h2>
          <p className="text-sm text-neutral-300 leading-relaxed max-w-3xl">
            {resolvedOverview || 'Full-length feature presentation.'}
          </p>
        </section>

        <AdMobBannerSlot adConfig={adConfig} placement="below_player" />

        {/* Cast, Likes, Subscribe, Comments */}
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
        {similarMovies.length > 0 && (
          <section className="space-y-3 pt-1">
            <h2 className="font-display text-lg font-bold text-white">More Like This</h2>
            <div className="flex items-start gap-3 overflow-x-auto no-scrollbar pb-2">
              {similarMovies.map((rel) => (
                <PosterCard
                  key={rel.id}
                  title={rel.title}
                  posterUrl={rel.posterUrl}
                  year={rel.year}
                  durationOrSeasons={rel.durationLabel}
                  rating={rel.rating}
                  isTmdbTrending={rel.isTmdbTrending}
                  onClick={() => onSelectMovieDetails(rel)}
                  onQuickPlay={() => onPlayMovie(rel)}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};

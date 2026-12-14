import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Download,
  Flag,
  Heart,
  Play,
  Share2,
  Star,
} from 'lucide-react';
import type { AdConfig, MovieItem, UserAccountPublic } from '../types/streamwilly';
import {
  getFallbackPosterForCategory,
  resolvePosterUrl,
} from '../utils/posterFallback';
import { buildTinySourceCredit } from '../utils/sourceCredit';
import {
  fetchLiveTmdbEnrichment,
  getCachedTmdbEnrichment,
  sanitizeDurationLabel,
} from '../utils/liveTmdbEnricher';
import { PlayerEngagementBar } from './PlayerEngagementBar';
import { PosterCard } from './PosterCard';

interface MovieDetailsViewProps {
  movie: MovieItem;
  similarMovies: MovieItem[];
  adConfig: AdConfig;
  blockAds?: boolean;
  isInMyList: boolean;
  myListIds?: string[];
  viewerId: string;
  viewerName: string;
  user?: UserAccountPublic | null;
  authToken?: string | null;
  onBack: () => void;
  onPlayMovie: (movie: MovieItem) => void;
  onWatchTrailer: (movie: MovieItem, trailerYoutubeId: string) => void;
  onDownloadMovie: (movie: MovieItem) => void;
  onShareTitle: (target: { id: string; title: string }) => void;
  onReportTitle: (target: {
    contentId: string;
    contentType: 'movie' | 'series';
    title: string;
  }) => void;
  onToggleMyList: (movieId: string) => void;
  onSelectMovieDetails: (movie: MovieItem) => void;
  onSelectGenre?: (genre: string) => void;
  onRequireLogin?: () => void;
  onShowToast?: (msg: string) => void;
}

export const MovieDetailsView: React.FC<MovieDetailsViewProps> = ({
  movie,
  similarMovies,
  adConfig,
  blockAds = false,
  isInMyList,
  myListIds = [],
  viewerId,
  viewerName,
  user = null,
  authToken = null,
  onBack,
  onPlayMovie,
  onWatchTrailer,
  onDownloadMovie,
  onShareTitle,
  onReportTitle,
  onToggleMyList,
  onSelectMovieDetails,
  onSelectGenre,
  onRequireLogin,
  onShowToast,
}) => {
  const initialCached = getCachedTmdbEnrichment(movie);
  const [resolvedCast, setResolvedCast] = useState(
    movie.cast?.length ? movie.cast : initialCached?.cast || []
  );
  const [resolvedRating, setResolvedRating] = useState<number>(
    movie.rating > 0 ? movie.rating : initialCached?.rating || 0
  );
  const [resolvedVoteCount, setResolvedVoteCount] = useState<number>(
    (movie.voteCount || 0) > 0 ? movie.voteCount || 0 : initialCached?.voteCount || 0
  );
  const [resolvedYear, setResolvedYear] = useState<number>(
    movie.year > 0 ? movie.year : initialCached?.year || 0
  );
  const [resolvedDuration, setResolvedDuration] = useState<string>(
    sanitizeDurationLabel(movie.durationLabel) || initialCached?.durationLabel || ''
  );
  const [castLoading, setCastLoading] = useState<boolean>(
    !(movie.cast?.length || initialCached?.cast?.length)
  );
  const [resolvedTrailerId, setResolvedTrailerId] = useState<string>(
    movie.trailerYoutubeId || ''
  );
  const [trailerLoading, setTrailerLoading] = useState(!movie.trailerYoutubeId);
  const [resolvedOverview, setResolvedOverview] = useState(
    movie.description && movie.description !== 'Full-length feature presentation.'
      ? movie.description
      : initialCached?.overview || movie.description
  );

  useEffect(() => {
    const cached = getCachedTmdbEnrichment(movie);
    setResolvedCast(movie.cast?.length ? movie.cast : cached?.cast || []);
    setResolvedRating(movie.rating > 0 ? movie.rating : cached?.rating || 0);
    setResolvedVoteCount(
      (movie.voteCount || 0) > 0 ? movie.voteCount || 0 : cached?.voteCount || 0
    );
    setResolvedYear(movie.year > 0 ? movie.year : cached?.year || 0);
    setResolvedDuration(
      sanitizeDurationLabel(movie.durationLabel) || cached?.durationLabel || ''
    );
    setResolvedTrailerId(movie.trailerYoutubeId || '');
    setResolvedOverview(
      movie.description && movie.description !== 'Full-length feature presentation.'
        ? movie.description
        : cached?.overview || movie.description
    );

    let active = true;
    const needsEnrich =
      !(movie.cast?.length || cached?.cast?.length) ||
      !(movie.rating > 0 || (cached?.rating || 0) > 0) ||
      !(sanitizeDurationLabel(movie.durationLabel) || cached?.durationLabel);

    if (needsEnrich && (movie.tmdbId || movie.title)) {
      setCastLoading(!(movie.cast?.length || cached?.cast?.length));
      fetchLiveTmdbEnrichment(movie)
        .then((enriched) => {
          if (!active || !enriched) return;
          if (enriched.cast.length > 0 && !movie.cast?.length) {
            setResolvedCast(enriched.cast);
          }
          if (enriched.rating > 0 && !(movie.rating > 0)) {
            setResolvedRating(enriched.rating);
          }
          if (enriched.voteCount > 0 && !((movie.voteCount || 0) > 0)) {
            setResolvedVoteCount(enriched.voteCount);
          }
          if (enriched.year > 0 && !(movie.year > 0)) {
            setResolvedYear(enriched.year);
          }
          if (enriched.durationLabel && !sanitizeDurationLabel(movie.durationLabel)) {
            setResolvedDuration(enriched.durationLabel);
          }
          if (
            enriched.overview &&
            (!movie.description || movie.description === 'Full-length feature presentation.')
          ) {
            setResolvedOverview(enriched.overview);
          }
        })
        .finally(() => {
          if (active) setCastLoading(false);
        });
    } else {
      setCastLoading(false);
    }

    const needsTrailerLookup = !movie.id.startsWith('arc-') && !movie.trailerYoutubeId;
    if (!needsTrailerLookup || (!movie.title && !movie.tmdbId)) {
      setTrailerLoading(false);
    } else {
      setTrailerLoading(true);
      const params = new URLSearchParams({
        kind: movie.type === 'series' ? 'tv' : 'movie',
        title: movie.title,
      });
      if (movie.tmdbId) params.set('tmdbId', String(movie.tmdbId));

      fetch(`/api/tmdb/play-info?${params.toString()}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!active) return;
          if (data) {
            if (Array.isArray(data.cast) && data.cast.length > 0) {
              setResolvedCast((prev) => (prev.length > 0 ? prev : data.cast));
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
    }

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

  const sourceCredit = buildTinySourceCredit({
    videoType: movie.videoType,
    videoUrl: movie.videoUrl,
    youtubeId: movie.youtubeId,
    youtubeUrl: movie.youtubeUrl,
    channelTitle: movie.channelTitle,
    legalSource: movie.legalSource,
  });

  return (
    <div className="w-full pb-24">
      {/* Top Floating Header */}
      <header className="sticky top-0 z-30 bg-[#0A0A0A]/90 backdrop-blur-md border-b border-white/10 px-4 h-14 flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="min-h-[44px] px-2 -ml-2 rounded-full hover:bg-white/10 inline-flex items-center gap-2 text-white transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
          <span className="font-display text-base font-bold truncate max-w-[220px]">
            {movie.title}
          </span>
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              onReportTitle({
                contentId: movie.id,
                contentType: 'movie',
                title: movie.title,
              })
            }
            aria-label="Report issue"
            className="min-h-[44px] min-w-[44px] rounded-full hover:bg-white/10 flex items-center justify-center text-neutral-300 hover:text-white"
          >
            <Flag className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onShareTitle({ id: movie.id, title: movie.title })}
            aria-label="Share movie"
            className="min-h-[44px] min-w-[44px] rounded-full hover:bg-white/10 flex items-center justify-center text-white"
          >
            <Share2 className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Backdrop Hero + Poster Card */}
      <section className="relative">
        <div className="relative h-[260px] sm:h-[360px] w-full overflow-hidden bg-black">
          <img
            src={resolvePosterUrl(movie.backdropUrl || movie.posterUrl, movie.category)}
            alt={movie.title}
            referrerPolicy="no-referrer"
            onError={(ev) => {
              const fb = getFallbackPosterForCategory(movie.category);
              if (ev.currentTarget.getAttribute('src') !== fb) {
                ev.currentTarget.src = fb;
              }
            }}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-black/60 to-black/25" />
        </div>

        <div className="px-4 -mt-24 sm:-mt-28 relative z-10 flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-6">
          <div className="w-32 sm:w-40 aspect-[3/4] rounded-2xl overflow-hidden bg-[#181818] border border-white/15 shadow-2xl shrink-0">
            <img
              src={resolvePosterUrl(movie.posterUrl, movie.category)}
              alt={movie.title}
              referrerPolicy="no-referrer"
              onError={(ev) => {
                const fb = getFallbackPosterForCategory(movie.category);
                if (ev.currentTarget.getAttribute('src') !== fb) {
                  ev.currentTarget.src = fb;
                }
              }}
              className="w-full h-full object-cover"
            />
          </div>

          <div className="flex-1 space-y-2 pb-1">
            <div className="flex flex-wrap items-center gap-2">
              {movie.isTmdbTrending && (
                <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/30 text-[11px] font-bold uppercase text-amber-300">
                  Trending
                </span>
              )}
              {movie.videoType === 'upload' && (
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/30 text-[11px] font-bold uppercase text-emerald-300">
                  HD Stream
                </span>
              )}
              <span className="px-2 py-0.5 rounded bg-white/10 text-[11px] font-bold uppercase text-neutral-200">
                {movie.category}
              </span>
              <span
                data-testid="movie-age-rating"
                className="px-2 py-0.5 rounded bg-white/15 border border-white/20 text-[11px] font-extrabold uppercase text-white"
              >
                {movie.ageRating || 'PG'}
              </span>
            </div>

            <h1 className="font-display text-[22px] sm:text-3xl font-bold uppercase tracking-tight text-white leading-tight">
              {movie.title}
            </h1>

            <div className="flex flex-wrap items-center gap-2 text-[13px] text-neutral-300 tabular-nums">
              {resolvedRating > 0 && (
                <span className="inline-flex items-center gap-1 text-amber-400 font-extrabold text-[15px]">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                  <span>{resolvedRating.toFixed(1)}</span>
                  {resolvedVoteCount > 0 && (
                    <span className="text-[12px] font-medium text-neutral-400">
                      ({resolvedVoteCount.toLocaleString()} votes)
                    </span>
                  )}
                </span>
              )}
              {movie.type === 'series' && (
                <span className="px-2 py-0.5 rounded bg-[#E50914] text-[10px] font-extrabold uppercase tracking-wider text-white">
                  Series
                </span>
              )}
              {movie.type === 'series' && movie.numberOfSeasons ? (
                <span>
                  {movie.numberOfSeasons} Season{movie.numberOfSeasons === 1 ? '' : 's'}
                </span>
              ) : null}
              {movie.type === 'series' && movie.numberOfEpisodes ? (
                <>
                  <span>·</span>
                  <span>
                    {movie.numberOfEpisodes} Episode{movie.numberOfEpisodes === 1 ? '' : 's'}
                  </span>
                </>
              ) : null}
              {resolvedYear > 0 && (
                <>
                  {(resolvedRating > 0 || (movie.type === 'series' && (movie.numberOfSeasons || movie.numberOfEpisodes))) && (
                    <span>·</span>
                  )}
                  <span>{resolvedYear}</span>
                </>
              )}
              {movie.type !== 'series' && resolvedDuration && (
                <>
                  {(resolvedRating > 0 || resolvedYear > 0) && <span>·</span>}
                  <span>{resolvedDuration}</span>
                </>
              )}
            </div>

            {/* Clickable Genre Filter Tags */}
            {movie.genres.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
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
          </div>
        </div>
      </section>

      <div className="px-4 pt-5 space-y-6">
        {/* Primary Actions: Play Movie, Watch Trailer, Download Movie, My List, Share, Report */}
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => onPlayMovie(movie)}
            data-testid="movie-play-btn"
            className="w-full min-h-[46px] py-3 px-5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-[14px] font-bold inline-flex items-center justify-center gap-2 shadow-lg transition-transform active:scale-95"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Play Movie</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleOpenTrailer}
              data-testid="movie-trailer-btn"
              disabled={trailerLoading && !resolvedTrailerId}
              className="min-h-[44px] py-2.5 px-3 rounded-xl bg-[#1B1B1E] hover:bg-[#27272D] disabled:opacity-60 border border-white/20 text-white text-[14px] font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-[#E50914] text-[#E50914]" />
              <span>
                {trailerLoading && !resolvedTrailerId ? 'Loading...' : 'Watch Trailer'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onDownloadMovie(movie)}
              data-testid="download-movie-btn"
              className="min-h-[44px] py-2.5 px-3 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-[14px] font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>Download Movie</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => onToggleMyList(movie.id)}
              data-testid="movie-mylist-btn"
              className={`min-h-[44px] py-2.5 px-2.5 rounded-xl border text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                isInMyList
                  ? 'bg-[#E50914] text-white border-[#E50914]'
                  : 'bg-[#1B1B1E] hover:bg-[#25252A] text-white border-white/15'
              }`}
            >
              {isInMyList ? (
                <>
                  <Check className="w-4 h-4 text-white" />
                  <span>In My List</span>
                </>
              ) : (
                <>
                  <Heart className="w-4 h-4" />
                  <span>My List</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onShareTitle({ id: movie.id, title: movie.title })}
              data-testid="movie-share-btn"
              className="min-h-[44px] py-2.5 px-2.5 rounded-xl bg-[#1B1B1E] hover:bg-[#25252A] border border-white/15 text-white text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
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
              data-testid="movie-report-btn"
              className="min-h-[44px] py-2.5 px-2.5 rounded-xl bg-[#1B1B1E] hover:bg-[#25252A] border border-white/15 text-neutral-300 hover:text-white text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Flag className="w-4 h-4" />
              <span>Report</span>
            </button>
          </div>
        </div>

        {/* Overview */}
        <section className="space-y-1.5">
          <h2 className="font-display text-[16px] font-bold text-white">Overview</h2>
          <p className="text-[14px] text-[#D0D0D0] leading-[1.5]">
            {resolvedOverview || 'Full-length feature presentation.'}
          </p>
        </section>

        {/* Series Seasons & Episodes */}
        {movie.type === 'series' && Array.isArray(movie.seasons) && movie.seasons.length > 0 && (
          <section className="space-y-2.5" data-testid="series-seasons-section">
            <h2 className="font-display text-[16px] font-bold text-white">
              Seasons &amp; Episodes
            </h2>
            <div className="space-y-2">
              {movie.seasons.map((season, sIdx) => {
                const episodes = Array.isArray(season.episodes) ? season.episodes : [];
                return (
                  <details
                    key={`${season.seasonNumber}-${sIdx}`}
                    open={sIdx === 0}
                    className="rounded-xl bg-[#141414] border border-white/10 overflow-hidden"
                  >
                    <summary className="px-3.5 py-3 cursor-pointer flex items-center justify-between text-sm font-bold text-white select-none">
                      <span>
                        {season.name || `Season ${season.seasonNumber}`}
                      </span>
                      <span className="text-xs font-medium text-neutral-400">
                        {episodes.length || season.episodeCount || 0} Episodes
                      </span>
                    </summary>
                    <div className="border-t border-white/10 divide-y divide-white/5">
                      {episodes.length > 0 ? (
                        episodes.map((ep) => (
                          <button
                            key={ep.id || `${season.seasonNumber}-${ep.episodeNumber}`}
                            type="button"
                            onClick={() =>
                              onPlayMovie({
                                ...movie,
                                title: `${movie.title} · S${season.seasonNumber} E${ep.episodeNumber} - ${ep.title}`,
                                videoUrl: ep.videoUrl || movie.videoUrl,
                                videoType: ep.videoUrl ? 'upload' : movie.videoType,
                                durationLabel: ep.durationLabel || movie.durationLabel,
                              })
                            }
                            className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-white/5 transition-colors"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate">
                                S{season.seasonNumber} E{ep.episodeNumber} · {ep.title}
                              </div>
                              {ep.durationLabel && (
                                <div className="text-[11px] text-neutral-400">
                                  {ep.durationLabel}
                                </div>
                              )}
                            </div>
                            <Play className="w-4 h-4 text-[#E50914] shrink-0 fill-current" />
                          </button>
                        ))
                      ) : (
                        <div className="px-3.5 py-2.5 text-xs text-neutral-400">
                          Episodes coming soon.
                        </div>
                      )}
                    </div>
                  </details>
                );
              })}
            </div>
          </section>
        )}

        {/* Netflix-style Engagement Row & Real TMDB Cast */}
        <PlayerEngagementBar
          targetType={movie.type === 'series' ? 'series' : 'movie'}
          targetId={movie.id}
          views={movie.views}
          cast={resolvedCast}
          castLoading={castLoading}
          viewerId={viewerId}
          viewerName={viewerName}
          user={user}
          authToken={authToken}
          isInMyList={isInMyList}
          onToggleMyList={() => onToggleMyList(movie.id)}
          onRequireLogin={onRequireLogin}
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
                  genre={rel.genres[0] || rel.category}
                  onClick={() => onSelectMovieDetails(rel)}
                />
              ))}
            </div>
          </section>
        )}

        {/* Tiny, discreet legal footer credit (10px grey, after Cast & More Like This) */}
        <footer
          data-testid="movie-footer-credit"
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
    </div>
  );
};

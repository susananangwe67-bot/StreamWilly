import React, { useEffect } from 'react';
import { ArrowLeft, Play, Sparkles } from 'lucide-react';
import type { MovieItem } from '../types/streamwilly';
import { resolvePosterUrl } from '../utils/posterFallback';

interface KidsViewProps {
  movies: MovieItem[];
  onBackHome: () => void;
  onSelectMovieDetails: (movie: MovieItem) => void;
  onPlayMovie: (movie: MovieItem) => void;
}

declare global {
  interface Window {
    __streamwillyKidsActive?: boolean;
    __hideMonetagAdsNow?: () => void;
  }
}

export const KidsView: React.FC<KidsViewProps> = ({
  movies,
  onBackHome,
  onSelectMovieDetails,
  onPlayMovie,
}) => {
  // Strictly block Vignette / external ads while the Kids page is open
  useEffect(() => {
    window.__streamwillyKidsActive = true;
    try {
      window.__hideMonetagAdsNow?.();
    } catch {
      // ignore
    }
    return () => {
      window.__streamwillyKidsActive = false;
    };
  }, []);

  return (
    <div
      data-testid="kids-page"
      className="min-h-screen w-full bg-gradient-to-b from-[#1e1b4b] via-[#312e81] to-[#1e293b] text-white pb-24"
    >
      {/* Top Rainbow Header */}
      <header className="sticky top-0 z-30 bg-gradient-to-r from-[#FF3B30] via-[#FF9500] via-[#34C759] via-[#007AFF] to-[#AF52DE] shadow-lg shadow-purple-900/30">
        <div className="w-full px-3 sm:px-5 h-16 flex items-center justify-between gap-3 bg-black/15">
          <button
            type="button"
            onClick={onBackHome}
            data-testid="kids-back-home-btn"
            className="min-h-[42px] px-4 rounded-full bg-white text-[#1e1b4b] hover:bg-yellow-100 text-sm font-extrabold inline-flex items-center gap-2 shadow-md transition-transform active:scale-95 shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Home</span>
          </button>

          <div className="flex items-center gap-2 min-w-0">
            <span aria-hidden="true" className="text-2xl leading-none">
              🌈
            </span>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)] truncate">
              Kids Zone
            </h1>
          </div>

          <span
            aria-label="Safe & Ad-Free"
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/25 backdrop-blur-sm text-xs font-extrabold text-white border border-white/40 shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5 text-yellow-200" />
            Safe &amp; Ad-Free
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="w-full px-3 sm:px-5 pt-5 space-y-6">
        {/* Cheerful Welcome Banner */}
        <section className="rounded-3xl bg-gradient-to-r from-sky-500 via-fuchsia-500 to-amber-400 p-[2px] shadow-xl">
          <div className="rounded-[22px] bg-[#17153b]/90 px-5 py-5 sm:px-7 sm:py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-yellow-300">
                <span aria-hidden="true">🎨</span>
                <span>Cartoons &amp; Family Fun</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-tight">
                Welcome to Kids Movies!
              </h2>
              <p className="text-sm sm:text-[15px] text-indigo-100">
                Only kid-friendly cartoons and G / All Ages favorites live here — zero popups and zero adult content.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0 text-3xl sm:text-4xl select-none" aria-hidden="true">
              <span>🧸</span>
              <span>🎈</span>
              <span>⭐</span>
            </div>
          </div>
        </section>

        {/* Kids Movies Grid — Big Thumbnails */}
        {movies.length === 0 ? (
          <section
            data-testid="kids-empty-state"
            className="rounded-3xl bg-white/10 border-2 border-dashed border-white/25 p-10 sm:p-14 text-center space-y-4"
          >
            <div className="text-5xl select-none" aria-hidden="true">
              🌈
            </div>
            <h3 className="font-display text-xl sm:text-2xl font-extrabold text-white">
              Cartoons Coming Soon!
            </h3>
            <p className="text-sm sm:text-[15px] text-indigo-100 max-w-md mx-auto">
              Add movies with Genre set to <strong>Kids</strong> and Age Rating set to{' '}
              <strong>G / All Ages</strong> in the Admin Panel, and they will appear right here automatically.
            </p>
            <button
              type="button"
              onClick={onBackHome}
              className="min-h-[46px] px-6 rounded-full bg-gradient-to-r from-amber-400 via-pink-500 to-violet-500 text-white font-extrabold text-sm shadow-lg hover:brightness-110 transition-all"
            >
              Back to Home
            </button>
          </section>
        ) : (
          <section aria-label="Kids Cartoons and Movies" className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg sm:text-xl font-extrabold text-white flex items-center gap-2">
                <span aria-hidden="true">🍿</span>
                <span>All Kids Favorites ({movies.length})</span>
              </h3>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 sm:gap-5">
              {movies.map((movie, idx) => {
                const ringColors = [
                  'from-rose-400 to-orange-400',
                  'from-amber-300 to-lime-400',
                  'from-emerald-400 to-cyan-400',
                  'from-sky-400 to-violet-400',
                  'from-fuchsia-400 to-pink-400',
                ];
                const ring = ringColors[idx % ringColors.length];
                const poster = resolvePosterUrl(movie.posterUrl, movie.category);
                return (
                  <article
                    key={movie.id}
                    data-testid={`kids-movie-card-${movie.id}`}
                    className={`rounded-3xl bg-gradient-to-br ${ring} p-[3px] shadow-xl hover:scale-[1.02] transition-transform`}
                  >
                    <div className="h-full rounded-[21px] bg-[#141236] overflow-hidden flex flex-col">
                      <button
                        type="button"
                        onClick={() => onSelectMovieDetails(movie)}
                        className="relative aspect-[3/4] w-full overflow-hidden bg-indigo-950 text-left group"
                      >
                        <img
                          src={poster}
                          alt={movie.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full bg-emerald-500 text-white text-[11px] font-extrabold shadow-md">
                          G / All Ages
                        </span>
                        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                      </button>

                      <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                        <div>
                          <h4 className="font-display text-sm sm:text-base font-extrabold text-white line-clamp-2 leading-snug">
                            {movie.title}
                          </h4>
                          <p className="text-[11px] font-semibold text-indigo-200 mt-0.5 truncate">
                            {movie.year ? `${movie.year} · ` : ''}
                            {movie.durationLabel || 'Cartoon'}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => onPlayMovie(movie)}
                          className={`w-full min-h-[40px] rounded-2xl bg-gradient-to-r ${ring} text-[#0f172a] font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 shadow-md hover:brightness-110 transition-all active:scale-95`}
                        >
                          <Play className="w-4 h-4 fill-current" />
                          <span>Watch</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
};

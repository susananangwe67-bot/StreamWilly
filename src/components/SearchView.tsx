import React, { useState } from 'react';
import { ArrowLeft, Film, Loader2, Search as SearchIcon } from 'lucide-react';
import type { CategoryKey, MovieItem, SeriesItem } from '../types/streamwilly';
import { PosterCard } from './PosterCard';

const CATEGORIES: CategoryKey[] = [
  'All',
  'Hollywood Action',
  'Nollywood',
  'Bollywood',
  'Kenyan Movies',
];

interface SearchViewProps {
  movies: MovieItem[];
  series: SeriesItem[];
  youtubeApiConfigured: boolean;
  onBack: () => void;
  onSelectMovie: (movie: MovieItem) => void;
  onSelectSeries: (series: SeriesItem) => void;
}

export const SearchView: React.FC<SearchViewProps> = ({
  movies,
  series,
  youtubeApiConfigured,
  onBack,
  onSelectMovie,
  onSelectSeries,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryKey>('All');
  const [ytResults, setYtResults] = useState<MovieItem[]>([]);
  const [ytSearching, setYtSearching] = useState(false);
  const [ytError, setYtError] = useState<string | null>(null);

  const normalized = query.trim().toLowerCase();

  const matchingMovies = movies.filter((m) => {
    const catOk = category === 'All' || m.category === category;
    if (!catOk) return false;
    if (!normalized) return true;
    return (
      m.title.toLowerCase().includes(normalized) ||
      m.genres.some((g) => g.toLowerCase().includes(normalized)) ||
      m.category.toLowerCase().includes(normalized) ||
      m.description.toLowerCase().includes(normalized)
    );
  });

  const matchingSeries = series.filter((s) => {
    const catOk = category === 'All' || s.category === category;
    if (!catOk) return false;
    if (!normalized) return true;
    return (
      s.title.toLowerCase().includes(normalized) ||
      s.genres.some((g) => g.toLowerCase().includes(normalized))
    );
  });

  const handleYouTubeSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setYtSearching(true);
    setYtError(null);
    try {
      const resp = await fetch(
        `/api/youtube/search?q=${encodeURIComponent(query.trim())}`
      );
      const data = (await resp.json()) as {
        configured?: boolean;
        results?: MovieItem[];
        error?: string;
      };
      if (!resp.ok) {
        setYtError(data.error || 'Failed to search YouTube.');
      } else if (!data.configured) {
        setYtError(
          'YouTube Data API v3 key is not configured on the server; showing catalog matches.'
        );
      } else {
        setYtResults(data.results || []);
      }
    } catch {
      setYtError('Unable to reach YouTube search proxy.');
    } finally {
      setYtSearching(false);
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto px-4 pt-3 pb-24 space-y-5">
      <header className="flex items-center gap-3 h-12">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Home"
          className="min-h-[44px] min-w-[44px] -ml-2 rounded-full hover:bg-white/10 flex items-center justify-center text-white transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="font-display text-xl font-bold text-white">Search</h1>
      </header>

      <form onSubmit={handleYouTubeSearch} className="flex items-center gap-2">
        <div className="relative flex-1">
          <SearchIcon className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search movies, series..."
            aria-label="Search movies and series"
            className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-[#1C1C1E] border border-white/10 focus:border-[#E50914] focus:outline-none text-sm text-white placeholder:text-neutral-500"
          />
        </div>
        {youtubeApiConfigured && (
          <button
            type="submit"
            disabled={ytSearching || !query.trim()}
            className="min-h-[46px] px-4 rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
          >
            {ytSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            <span>YouTube</span>
          </button>
        )}
      </form>

      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              category === cat
                ? 'bg-[#E50914] text-white'
                : 'bg-[#1C1C1E] text-neutral-300 hover:bg-[#262629]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {ytError && (
        <p className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
          {ytError}
        </p>
      )}

      {ytResults.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-base font-bold text-white">
            YouTube Full-Length Results (&gt;40m)
          </h2>
          <div className="flex flex-wrap gap-3">
            {ytResults.map((movie) => (
              <PosterCard
                key={movie.id}
                title={movie.title}
                posterUrl={movie.posterUrl}
                year={movie.year}
                durationOrSeasons={movie.durationLabel}
                onClick={() => onSelectMovie(movie)}
              />
            ))}
          </div>
        </section>
      )}

      {matchingSeries.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-base font-bold text-white">Series</h2>
          <div className="flex flex-wrap gap-3">
            {matchingSeries.map((ser) => (
              <PosterCard
                key={ser.id}
                title={ser.title}
                posterUrl={ser.posterUrl}
                year={ser.year}
                durationOrSeasons={`${ser.seasons.length} Seasons`}
                badgeText="Series"
                onClick={() => onSelectSeries(ser)}
              />
            ))}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="font-display text-base font-bold text-white">
          Full Movies ({matchingMovies.length})
        </h2>
        {matchingMovies.length === 0 ? (
          <div className="py-12 rounded-2xl bg-[#141414] border border-white/10 text-center space-y-2">
            <Film className="w-8 h-8 text-neutral-500 mx-auto" />
            <p className="text-sm font-medium text-neutral-300">
              No matching full movies found.
            </p>
            <p className="text-xs text-neutral-500">
              Try another keyword or clear your category filter.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {matchingMovies.map((movie) => (
              <PosterCard
                key={movie.id}
                title={movie.title}
                posterUrl={movie.posterUrl}
                year={movie.year}
                durationOrSeasons={movie.durationLabel}
                onClick={() => onSelectMovie(movie)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

import React, { useMemo, useState } from 'react';
import { ArrowLeft, Film, Loader2, Search as SearchIcon, Send } from 'lucide-react';
import type { CategoryKey, MovieItem, SeriesItem } from '../types/streamwilly';
import { PosterCard } from './PosterCard';

const CATEGORIES: CategoryKey[] = [
  'All',
  'Hollywood Action',
  'Nollywood',
  'Bollywood',
  'Kenyan Movies',
];

const SORT_OPTIONS = [
  { key: 'top_rated', label: 'Top Rated' },
  { key: 'newest', label: 'Newest' },
  { key: 'az', label: 'A-Z' },
] as const;

const YEAR_OPTIONS = ['All Years', '2025', '2024', '2023', 'Classic'] as const;

const GENRE_OPTIONS = [
  'All',
  'Action',
  'Thriller',
  'Drama',
  'Crime',
  'Comedy',
  'Adventure',
  'Sci-Fi',
  'Horror',
  'Romance',
  'Animation',
] as const;

type SortMode = (typeof SORT_OPTIONS)[number]['key'];
type YearFilter = (typeof YEAR_OPTIONS)[number];
type GenreFilter = (typeof GENRE_OPTIONS)[number];

interface SearchViewProps {
  movies: MovieItem[];
  series: SeriesItem[];
  tmdbTrendingMovies?: MovieItem[];
  tmdbTrendingSeries?: SeriesItem[];
  youtubeApiConfigured: boolean;
  onBack: () => void;
  onSelectMovieDetails: (movie: MovieItem) => void;
  onPlayMovie: (movie: MovieItem) => void;
  onSelectSeries: (series: SeriesItem) => void;
  onRequestTitle: (title: string) => void;
}

export const SearchView: React.FC<SearchViewProps> = ({
  movies,
  series,
  tmdbTrendingMovies = [],
  tmdbTrendingSeries = [],
  youtubeApiConfigured,
  onBack,
  onSelectMovieDetails,
  onPlayMovie,
  onSelectSeries,
  onRequestTitle,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryKey>('All');
  const [sortBy, setSortBy] = useState<SortMode>('top_rated');
  const [yearFilter, setYearFilter] = useState<YearFilter>('All Years');
  const [genreFilter, setGenreFilter] = useState<GenreFilter>('All');

  const [ytResults, setYtResults] = useState<MovieItem[]>([]);
  const [ytSearching, setYtSearching] = useState(false);
  const [ytError, setYtError] = useState<string | null>(null);
  const [requestedThisQuery, setRequestedThisQuery] = useState(false);

  const normalized = query.trim().toLowerCase();

  const mergedMovies = useMemo(
    () => [
      ...movies,
      ...tmdbTrendingMovies.filter(
        (tm) => !movies.some((m) => m.title.toLowerCase() === tm.title.toLowerCase())
      ),
    ],
    [movies, tmdbTrendingMovies]
  );

  const mergedSeries = useMemo(
    () => [
      ...series,
      ...tmdbTrendingSeries.filter(
        (ts) => !series.some((s) => s.title.toLowerCase() === ts.title.toLowerCase())
      ),
    ],
    [series, tmdbTrendingSeries]
  );

  const matchesYear = (year: number) => {
    if (yearFilter === 'All Years') return true;
    if (yearFilter === 'Classic') return year < 2023;
    return String(year) === yearFilter;
  };

  const matchingMovies = useMemo(() => {
    const filtered = mergedMovies.filter((m) => {
      if (category !== 'All' && m.category !== category) return false;
      if (!matchesYear(m.year)) return false;
      if (
        genreFilter !== 'All' &&
        !m.genres.some((g) => g.toLowerCase().includes(genreFilter.toLowerCase()))
      ) {
        return false;
      }
      if (!normalized) return true;
      return (
        m.title.toLowerCase().includes(normalized) ||
        m.genres.some((g) => g.toLowerCase().includes(normalized)) ||
        m.category.toLowerCase().includes(normalized) ||
        m.description.toLowerCase().includes(normalized) ||
        String(m.year).includes(normalized) ||
        (m.cast || []).some((c) => c.name.toLowerCase().includes(normalized))
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'newest') return b.year - a.year;
      if (sortBy === 'az') return a.title.localeCompare(b.title);
      return b.rating - a.rating;
    });
  }, [mergedMovies, category, yearFilter, genreFilter, normalized, sortBy]);

  const matchingSeries = useMemo(() => {
    const filtered = mergedSeries.filter((s) => {
      if (category !== 'All' && s.category !== category) return false;
      if (!matchesYear(s.year)) return false;
      if (
        genreFilter !== 'All' &&
        !s.genres.some((g) => g.toLowerCase().includes(genreFilter.toLowerCase()))
      ) {
        return false;
      }
      if (!normalized) return true;
      return (
        s.title.toLowerCase().includes(normalized) ||
        s.genres.some((g) => g.toLowerCase().includes(normalized)) ||
        s.description.toLowerCase().includes(normalized)
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'newest') return b.year - a.year;
      if (sortBy === 'az') return a.title.localeCompare(b.title);
      return b.rating - a.rating;
    });
  }, [mergedSeries, category, yearFilter, genreFilter, normalized, sortBy]);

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
        setYtError(data.error || 'Failed to search extended catalog.');
      } else if (!data.configured) {
        setYtError('Showing StreamWilly library matches.');
      } else {
        setYtResults(data.results || []);
      }
    } catch {
      setYtError('Unable to reach extended search right now.');
    } finally {
      setYtSearching(false);
    }
  };

  const totalMatches = matchingMovies.length + matchingSeries.length + ytResults.length;

  return (
    <div className="w-full max-w-6xl mx-auto px-4 pt-3 pb-24 space-y-4">
      <header className="flex items-center gap-3 h-12">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Home"
          className="min-h-[44px] min-w-[44px] -ml-2 rounded-full hover:bg-white/10 flex items-center justify-center text-white transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="font-display text-xl font-bold text-white">Search &amp; Filters</h1>
      </header>

      <form onSubmit={handleYouTubeSearch} className="flex items-center gap-2">
        <div className="relative flex-1">
          <SearchIcon className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setRequestedThisQuery(false);
            }}
            placeholder="Search movies, series, genres..."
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
            <span>More</span>
          </button>
        )}
      </form>

      {/* Category Filter Chips */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              category === cat
                ? 'bg-[#E50914] text-white'
                : 'bg-[#1C1C1E] text-neutral-300 hover:bg-[#262629]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Sort + Year + Genre Filter Bar */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {SORT_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setSortBy(opt.key)}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                sortBy === opt.key
                  ? 'bg-white text-black'
                  : 'bg-[#17171A] text-neutral-300 border border-white/10 hover:bg-[#232327]'
              }`}
            >
              {opt.label}
            </button>
          ))}

          <select
            aria-label="Filter by year"
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value as YearFilter)}
            className="min-h-[34px] px-3 rounded-lg bg-[#17171A] border border-white/15 text-xs font-semibold text-white"
          >
            {YEAR_OPTIONS.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </div>

        {/* Genre Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {GENRE_OPTIONS.map((gen) => (
            <button
              key={gen}
              type="button"
              onClick={() => setGenreFilter(gen)}
              className={`min-h-[32px] px-3 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                genreFilter === gen
                  ? 'bg-[#E50914]/25 border border-[#E50914] text-white'
                  : 'bg-[#141416] border border-white/10 text-neutral-400 hover:text-white'
              }`}
            >
              {gen === 'All' ? 'All Genres' : gen}
            </button>
          ))}
        </div>
      </div>

      {ytError && (
        <p className="text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
          {ytError}
        </p>
      )}

      {totalMatches === 0 ? (
        <div
          data-testid="search-empty-state"
          className="py-12 px-5 rounded-2xl bg-[#141416] border border-white/10 text-center space-y-3"
        >
          <Film className="w-10 h-10 text-[#E50914] mx-auto" />
          <h2 className="font-display text-lg font-bold text-white">
            No results for {query.trim() ? `“${query.trim()}”` : 'these filters'}
          </h2>
          <p className="text-xs sm:text-sm text-neutral-400 max-w-md mx-auto">
            Can&apos;t find what you&apos;re looking for? Send a request directly to StreamWilly Admin and we&apos;ll add it.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={requestedThisQuery}
              onClick={() => {
                const titleToReq =
                  query.trim() || `${category !== 'All' ? category : 'New'} Movie Request`;
                onRequestTitle(titleToReq);
                setRequestedThisQuery(true);
              }}
              className="min-h-[44px] px-5 rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:bg-emerald-700 text-white text-sm font-bold inline-flex items-center gap-2 transition-colors"
            >
              <Send className="w-4 h-4" />
              <span>{requestedThisQuery ? 'Request Sent to Admin' : 'Request This Title'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCategory('All');
                setYearFilter('All Years');
                setGenreFilter('All');
              }}
              className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold"
            >
              Reset Filters
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {ytResults.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-base font-bold text-white">
                Extended Catalog
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                {ytResults.map((movie) => (
                  <PosterCard
                    key={movie.id}
                    title={movie.title}
                    posterUrl={movie.posterUrl}
                    year={movie.year}
                    durationOrSeasons={movie.durationLabel}
                    rating={movie.rating}
                    genre={movie.genres[0] || movie.category}
                    onClick={() => onSelectMovieDetails(movie)}
                    className="!w-full"
                  />
                ))}
              </div>
            </section>
          )}

          {matchingSeries.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-base font-bold text-white">
                Series ({matchingSeries.length})
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                {matchingSeries.map((ser) => (
                  <PosterCard
                    key={ser.id}
                    title={ser.title}
                    posterUrl={ser.posterUrl}
                    year={ser.year}
                    durationOrSeasons={`${ser.seasons.length} Season${ser.seasons.length === 1 ? '' : 's'}`}
                    rating={ser.rating}
                    genre={ser.genres[0] || ser.category}
                    onClick={() => onSelectSeries(ser)}
                    className="!w-full"
                  />
                ))}
              </div>
            </section>
          )}

          {matchingMovies.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-base font-bold text-white">
                Movies ({matchingMovies.length})
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                {matchingMovies.map((movie) => (
                  <PosterCard
                    key={movie.id}
                    title={movie.title}
                    posterUrl={movie.posterUrl}
                    year={movie.year}
                    durationOrSeasons={movie.durationLabel}
                    rating={movie.rating}
                    genre={movie.genres[0] || movie.category}
                    onClick={() => onSelectMovieDetails(movie)}
                    className="!w-full"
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

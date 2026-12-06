import React from 'react';
import { Film, Search, User } from 'lucide-react';
import type { CategoryKey, MovieItem } from '../types/streamwilly';
import { PosterCard } from './PosterCard';

interface MoviesHubViewProps {
  movies: MovieItem[];
  selectedCategory: CategoryKey;
  onSelectCategory: (cat: CategoryKey) => void;
  onOpenSearch: () => void;
  onOpenProfile: () => void;
  onSelectMovie: (movie: MovieItem) => void;
}

const CATEGORIES: CategoryKey[] = [
  'All',
  'Hollywood Action',
  'Nollywood',
  'Bollywood',
  'Kenyan Movies',
];

export const MoviesHubView: React.FC<MoviesHubViewProps> = ({
  movies,
  selectedCategory,
  onSelectCategory,
  onOpenSearch,
  onOpenProfile,
  onSelectMovie,
}) => {
  const visibleMovies =
    selectedCategory === 'All'
      ? movies
      : movies.filter((m) => m.category === selectedCategory);

  return (
    <div className="w-full max-w-7xl mx-auto px-4 pt-3 pb-24 space-y-5">
      <header className="flex items-center justify-between gap-3 h-12">
        <div className="flex items-center gap-2">
          <Film className="w-5 h-5 text-[#E50914]" />
          <h1 className="font-display text-xl font-bold text-white">Movies</h1>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search movies"
            className="min-h-[42px] min-w-[42px] rounded-full hover:bg-white/10 flex items-center justify-center text-white"
          >
            <Search className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Open profile"
            className="min-h-[42px] min-w-[42px] rounded-full hover:bg-white/10 flex items-center justify-center text-white"
          >
            <span className="w-8 h-8 rounded-full bg-white/10 border border-white/25 flex items-center justify-center">
              <User className="w-4 h-4" />
            </span>
          </button>
        </div>
      </header>

      {/* Category Pills */}
      <nav aria-label="Movies category filter" className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {CATEGORIES.map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => onSelectCategory(category)}
            className={`min-h-[38px] px-4 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              selectedCategory === category
                ? 'bg-[#E50914] text-white'
                : 'bg-[#1C1C1E] text-neutral-300 hover:bg-[#262629]'
            }`}
          >
            {category}
          </button>
        ))}
      </nav>

      {/* Full Movies Grid */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-bold text-white">
          Full Movies ({visibleMovies.length})
        </h2>
        {visibleMovies.length === 0 ? (
          <div className="rounded-2xl bg-[#141414] border border-white/10 p-6 text-center text-xs text-neutral-400">
            No movies in {selectedCategory} yet.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            {visibleMovies.map((movie) => (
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

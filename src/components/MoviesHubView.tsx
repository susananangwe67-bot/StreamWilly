import React, { useState } from 'react';
import { Bell, Film, Search, Tv, User } from 'lucide-react';
import type { CategoryKey, MovieItem, SeriesItem } from '../types/streamwilly';
import { PosterCard } from './PosterCard';

interface MoviesHubViewProps {
  movies: MovieItem[];
  series: SeriesItem[];
  selectedCategory: CategoryKey;
  unreadNotificationCount: number;
  onSelectCategory: (cat: CategoryKey) => void;
  onOpenSearch: () => void;
  onOpenNotifications: () => void;
  onOpenProfile: () => void;
  onSelectMovie: (movie: MovieItem) => void;
  onSelectSeries: (series: SeriesItem) => void;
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
  series,
  selectedCategory,
  unreadNotificationCount,
  onSelectCategory,
  onOpenSearch,
  onOpenNotifications,
  onOpenProfile,
  onSelectMovie,
  onSelectSeries,
}) => {
  const [filterMode, setFilterMode] = useState<'all' | 'movies' | 'series'>('all');

  const visibleMovies =
    selectedCategory === 'All'
      ? movies
      : movies.filter((m) => m.category === selectedCategory);

  const visibleSeries =
    selectedCategory === 'All'
      ? series
      : series.filter((s) => s.category === selectedCategory);

  return (
    <div className="w-full max-w-7xl mx-auto px-4 pt-3 pb-24 space-y-5">
      <header className="flex items-center justify-between gap-3 h-12">
        <div className="flex items-center gap-2">
          <Film className="w-5 h-5 text-[#E50914]" />
          <h1 className="font-display text-xl font-bold text-white">
            Movies &amp; Series
          </h1>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search YouTube movies"
            className="min-h-[42px] min-w-[42px] rounded-full hover:bg-white/10 flex items-center justify-center text-white"
          >
            <Search className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="Open notifications"
            className="relative min-h-[42px] min-w-[42px] rounded-full hover:bg-white/10 flex items-center justify-center text-white"
          >
            <Bell className="w-5 h-5" />
            {unreadNotificationCount > 0 && (
              <span className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-[#E50914] ring-2 ring-[#0A0A0A]" />
            )}
          </button>
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Open profile"
            className="min-h-[42px] min-w-[42px] rounded-full hover:bg-white/10 flex items-center justify-center text-white"
          >
            <User className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Type Switcher */}
      <div className="flex items-center gap-2">
        {(
          [
            { key: 'all', label: 'All Full Titles' },
            { key: 'movies', label: 'Full Movies (>40m)' },
            { key: 'series', label: 'Series (>20m ep)' },
          ] as const
        ).map(({ key, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilterMode(key)}
            className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold transition-colors ${
              filterMode === key
                ? 'bg-white text-black'
                : 'bg-[#1C1C1E] text-neutral-300'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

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

      {/* Series Section */}
      {filterMode !== 'movies' && visibleSeries.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Tv className="w-4 h-4 text-[#E50914]" />
            <h2 className="font-display text-base font-bold text-white">
              Series ({visibleSeries.length})
            </h2>
          </div>
          <div className="flex items-start gap-3 overflow-x-auto no-scrollbar pb-1">
            {visibleSeries.map((ser) => (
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

      {/* Full Movies Grid */}
      {filterMode !== 'series' && (
        <section className="space-y-3">
          <h2 className="font-display text-base font-bold text-white">
            Full Movies ({visibleMovies.length})
          </h2>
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
        </section>
      )}
    </div>
  );
};

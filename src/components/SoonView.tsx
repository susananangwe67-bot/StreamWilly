import React from 'react';
import { Bell, Bookmark, Play, Trash2 } from 'lucide-react';
import type { MovieItem, SeriesItem } from '../types/streamwilly';

interface SoonViewProps {
  watchLaterIds: string[];
  movies: MovieItem[];
  series: SeriesItem[];
  remindedIds: string[];
  onToggleRemind: (id: string) => void;
  onSelectMovie: (movie: MovieItem) => void;
  onSelectSeries?: (series: SeriesItem) => void;
  onRemoveWatchLater: (id: string) => void;
}

const UPCOMING_RELEASES = [
  {
    id: 'up-dune-2',
    title: 'Dune: Part Two',
    releaseDate: 'Coming Dec 18',
    category: 'Hollywood Action',
    duration: '2h 46m Full Feature',
    description:
      'Paul Atreides unites with Chani and the Fremen while seeking revenge against the conspirators who destroyed his family.',
    posterUrl: '/src/assets/images/hero_black_ops_1796499196128.jpg',
  },
  {
    id: 'up-nairobi-dawn',
    title: 'Nairobi Dawn',
    releaseDate: 'Coming Dec 22',
    category: 'Kenyan Movies',
    duration: '1h 52m Full Feature',
    description:
      'A Rift Valley aviation team races against monsoon crosswinds to deliver life-saving cargo.',
    posterUrl: '/src/assets/images/poster_kenyan_thriller_1796499198424.jpg',
  },
];

export const SoonView: React.FC<SoonViewProps> = ({
  watchLaterIds,
  movies,
  series,
  remindedIds,
  onToggleRemind,
  onSelectMovie,
  onSelectSeries,
  onRemoveWatchLater,
}) => {
  const savedMovies = movies.filter((m) => watchLaterIds.includes(m.id));
  const savedSeries = series.filter((s) => watchLaterIds.includes(s.id));
  const totalSaved = savedMovies.length + savedSeries.length;

  return (
    <div className="w-full max-w-4xl mx-auto px-4 pt-4 pb-24 space-y-6">
      <header>
        <h1 className="font-display text-2xl font-bold text-white">
          Coming Soon &amp; Watch Later
        </h1>
        <p className="text-xs text-neutral-400 mt-0.5">
          Full-length premieres arriving soon and your saved queue
        </p>
      </header>

      {/* Watch Later Queue */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Bookmark className="w-4 h-4 text-[#E50914]" />
          <h2 className="font-display text-lg font-bold text-white">
            My List / Watch Later ({totalSaved})
          </h2>
        </div>

        {totalSaved === 0 ? (
          <div className="rounded-2xl bg-[#141414] border border-white/10 p-5 text-center text-xs text-neutral-400">
            Tap &ldquo;+ My List&rdquo; on any movie or series to queue it here.
          </div>
        ) : (
          <div className="space-y-2.5">
            {savedMovies.map((m) => (
              <div
                key={m.id}
                className="rounded-2xl bg-[#141414] border border-white/10 p-3 flex items-center gap-3"
              >
                <img
                  src={m.posterUrl}
                  alt={m.title}
                  referrerPolicy="no-referrer"
                  className="w-14 h-20 rounded-xl object-cover shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <h3 className="font-display text-sm font-bold text-white truncate">
                    {m.title}
                  </h3>
                  <p className="text-xs text-neutral-400 tabular-nums">
                    {m.year} · {m.durationLabel} · {m.category}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectMovie(m)}
                    aria-label={`Play ${m.title}`}
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white flex items-center justify-center transition-colors"
                  >
                    <Play className="w-4 h-4 fill-current" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveWatchLater(m.id)}
                    aria-label={`Remove ${m.title} from Watch Later`}
                    className="min-h-[44px] min-w-[44px] rounded-xl hover:bg-white/10 text-neutral-400 flex items-center justify-center transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}

            {savedSeries.map((s) => (
              <div
                key={s.id}
                className="rounded-2xl bg-[#141414] border border-white/10 p-3 flex items-center gap-3"
              >
                <img
                  src={s.posterUrl}
                  alt={s.title}
                  referrerPolicy="no-referrer"
                  className="w-14 h-20 rounded-xl object-cover shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <h3 className="font-display text-sm font-bold text-white truncate">
                    {s.title}
                  </h3>
                  <p className="text-xs text-neutral-400 tabular-nums">
                    {s.year} · {s.seasons.length} Seasons · {s.category}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {onSelectSeries && (
                    <button
                      type="button"
                      onClick={() => onSelectSeries(s)}
                      aria-label={`Open ${s.title}`}
                      className="min-h-[44px] min-w-[44px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white flex items-center justify-center transition-colors"
                    >
                      <Play className="w-4 h-4 fill-current" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onRemoveWatchLater(s.id)}
                    aria-label={`Remove ${s.title} from Watch Later`}
                    className="min-h-[44px] min-w-[44px] rounded-xl hover:bg-white/10 text-neutral-400 flex items-center justify-center transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Upcoming Premieres */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-white">
          Arriving Next
        </h2>
        <div className="space-y-4">
          {UPCOMING_RELEASES.map((item) => {
            const reminded = remindedIds.includes(item.id);
            return (
              <article
                key={item.id}
                className="rounded-2xl overflow-hidden bg-[#141414] border border-white/10"
              >
                <div className="relative h-44 w-full">
                  <img
                    src={item.posterUrl}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#141414] via-black/30 to-transparent" />
                </div>
                <div className="p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#E50914]">
                      {item.releaseDate} · {item.category}
                    </p>
                    <span className="text-xs text-neutral-400 tabular-nums">
                      {item.duration}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-white">
                    {item.title}
                  </h3>
                  <p className="text-xs text-neutral-300 leading-relaxed">
                    {item.description}
                  </p>
                  <button
                    type="button"
                    onClick={() => onToggleRemind(item.id)}
                    className={`mt-1 min-h-[42px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
                      reminded
                        ? 'bg-white text-black'
                        : 'bg-[#1F1F22] hover:bg-[#2B2B30] text-white'
                    }`}
                  >
                    <Bell className="w-4 h-4" />
                    <span>{reminded ? 'Reminder Set' : 'Remind Me'}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};

import React, { useState } from 'react';
import { Film, Info, Play, Star } from 'lucide-react';

interface PosterCardProps {
  title: string;
  posterUrl: string;
  year: number;
  durationOrSeasons: string;
  rating?: number;
  qualityLabel?: string;
  badgeText?: string;
  isTmdbTrending?: boolean;
  onClick: () => void;
  onQuickPlay?: () => void;
  className?: string;
}

export const PosterCard: React.FC<PosterCardProps> = ({
  title,
  posterUrl,
  year,
  durationOrSeasons,
  rating,
  qualityLabel = 'HD',
  badgeText,
  isTmdbTrending = false,
  onClick,
  onQuickPlay,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className={`group relative flex-shrink-0 w-[132px] sm:w-[152px] md:w-[168px] text-left ${className}`}
    >
      <button
        type="button"
        onClick={onClick}
        aria-label={`View ${title} (${year}, ${durationOrSeasons})`}
        className="w-full text-left focus-visible:outline-2 focus-visible:outline-[#E50914] rounded-xl block"
      >
        <div className="relative aspect-[3/4] w-full rounded-xl overflow-hidden bg-[#181818] border border-white/10 shadow-md">
          {!imgFailed && posterUrl ? (
            <img
              src={posterUrl}
              alt={title}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-neutral-900 via-[#1a0b0d] to-black flex flex-col items-center justify-center p-3 text-center">
              <Film className="w-7 h-7 text-[#E50914] mb-2 opacity-80" />
              <span className="font-display text-xs font-bold text-white uppercase tracking-wide line-clamp-2">
                {title}
              </span>
            </div>
          )}

          {/* Top Left Rating / Trending Badge */}
          <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-1 pointer-events-none">
            {badgeText ? (
              <span className="px-1.5 py-0.5 rounded bg-[#E50914] text-white text-[9px] font-extrabold uppercase tracking-wider shadow">
                {badgeText}
              </span>
            ) : typeof rating === 'number' && rating > 0 ? (
              <span className="px-1.5 py-0.5 rounded bg-black/75 backdrop-blur-sm border border-white/10 text-[10px] font-bold text-amber-400 inline-flex items-center gap-0.5 tabular-nums">
                <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                {rating.toFixed(1)}
              </span>
            ) : (
              <span />
            )}

            <span className="px-1.5 py-0.5 rounded bg-black/75 backdrop-blur-sm border border-white/10 text-[9px] font-bold text-neutral-100 uppercase tracking-wider">
              {isTmdbTrending ? 'TMDB' : qualityLabel}
            </span>
          </div>

          {/* Bottom Scrim & Metadata */}
          <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black via-black/80 to-transparent pointer-events-none" />

          <div className="absolute inset-x-2.5 bottom-2.5 pointer-events-none">
            {isTmdbTrending && (
              <p className="text-[9px] font-bold uppercase tracking-wider text-amber-300 mb-0.5 truncate">
                Trending from TMDB
              </p>
            )}
            <h3 className="font-display text-xs sm:text-sm font-bold text-white leading-tight uppercase line-clamp-2">
              {title}
            </h3>
            <p className="text-[11px] text-neutral-300 mt-0.5 tabular-nums truncate">
              {year} · {durationOrSeasons}
            </p>
          </div>
        </div>
      </button>

      {/* Desktop Hover Quick Play / Info Overlay */}
      {onQuickPlay && (
        <div className="pointer-events-none opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-200 hidden sm:flex items-center justify-center gap-2 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onQuickPlay();
            }}
            aria-label={`Play ${title}`}
            className="pointer-events-auto w-10 h-10 rounded-full bg-[#E50914] hover:bg-[#c80812] text-white flex items-center justify-center shadow-xl border border-white/25 transition-transform active:scale-95"
          >
            <Play className="w-4 h-4 fill-current ml-0.5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClick();
            }}
            aria-label={`More info on ${title}`}
            className="pointer-events-auto w-9 h-9 rounded-full bg-black/80 hover:bg-black text-white flex items-center justify-center shadow-lg border border-white/25 transition-transform active:scale-95"
          >
            <Info className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};

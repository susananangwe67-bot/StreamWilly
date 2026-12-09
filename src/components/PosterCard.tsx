import React, { useEffect, useState } from 'react';
import { Clock, Film, Star } from 'lucide-react';
import {
  getFallbackPosterForCategory,
  resolvePosterUrl,
} from '../utils/posterFallback';

interface PosterCardProps {
  title: string;
  posterUrl: string;
  year?: number;
  durationOrSeasons: string;
  rating?: number;
  genre?: string;
  onClick: () => void;
  className?: string;
}

export const PosterCard: React.FC<PosterCardProps> = ({
  title,
  posterUrl,
  year,
  durationOrSeasons,
  rating,
  genre,
  onClick,
  className = '',
}) => {
  const fallbackPoster = getFallbackPosterForCategory(genre);
  const initialSrc = resolvePosterUrl(posterUrl, genre);
  const [currentSrc, setCurrentSrc] = useState(initialSrc);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setCurrentSrc(resolvePosterUrl(posterUrl, genre));
    setImgFailed(false);
  }, [posterUrl, genre]);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`View ${title}${year ? ` (${year}, ${durationOrSeasons})` : ''}`}
      data-testid="poster-card"
      className={`group flex-shrink-0 w-[144px] sm:w-[162px] md:w-[176px] text-left rounded-xl focus-visible:outline-2 focus-visible:outline-[#E50914] transition-transform active:scale-[0.98] ${className}`}
    >
      {/* Pure Poster Artwork Only */}
      <div className="relative aspect-[3/4] w-full rounded-xl overflow-hidden bg-[#181818] border border-white/10 shadow-md">
        {!imgFailed && currentSrc ? (
          <img
            src={currentSrc}
            alt={title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => {
              if (currentSrc !== fallbackPoster) {
                setCurrentSrc(fallbackPoster);
              } else {
                setImgFailed(true);
              }
            }}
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
      </div>

      {/* Clean Card Info Below Poster: Title + [⭐ Rating] • [🕒 Duration] • [Genre] */}
      <div className="pt-2 space-y-1 min-w-0">
        <h3 className="font-display text-xs sm:text-sm font-bold text-white leading-snug uppercase truncate group-hover:text-[#E50914] transition-colors">
          {title}
        </h3>

        <div className="flex items-center gap-1 text-[11px] text-neutral-400 tabular-nums min-w-0">
          {typeof rating === 'number' && rating > 0 && (
            <>
              <span className="inline-flex items-center gap-0.5 text-amber-400 font-bold shrink-0">
                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                <span>{rating.toFixed(1)}</span>
              </span>
              <span aria-hidden="true" className="text-neutral-600 shrink-0">
                •
              </span>
            </>
          )}

          <span className="inline-flex items-center gap-0.5 text-neutral-300 shrink-0">
            <Clock className="w-3 h-3 text-neutral-400" />
            <span>{durationOrSeasons}</span>
          </span>

          {genre && (
            <>
              <span aria-hidden="true" className="text-neutral-600 shrink-0">
                •
              </span>
              <span className="truncate text-neutral-400">{genre}</span>
            </>
          )}
        </div>
      </div>
    </button>
  );
};

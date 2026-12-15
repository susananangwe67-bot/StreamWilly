import React, { useEffect, useState } from 'react';
import { Clock, Eye, Film, Star } from 'lucide-react';
import { optimizeCloudinaryImageUrl } from '../utils/cloudinary';
import {
  getFallbackPosterForCategory,
  resolvePosterUrl,
} from '../utils/posterFallback';

function optimizeCardPosterUrl(rawUrl: string): string {
  const optimized = optimizeCloudinaryImageUrl(rawUrl, 342);
  return optimized.replace(/\/t\/p\/(w500|w780|original)\//i, '/t/p/w342/');
}

function formatTinyViews(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}m`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(Math.floor(count));
}

interface PosterCardProps {
  title: string;
  posterUrl: string;
  year?: number;
  durationOrSeasons: string;
  rating?: number;
  genre?: string;
  views?: number;
  isSeries?: boolean;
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
  views,
  isSeries = false,
  onClick,
  className = '',
}) => {
  const cleanDuration =
    durationOrSeasons &&
    !/^(0+:0*|0+h\s*0*m?|0+m|0+|n\/a|—|-)$/i.test(durationOrSeasons.trim())
      ? durationOrSeasons.trim()
      : '';
  const hasRating = typeof rating === 'number' && rating > 0;
  const fallbackPoster = getFallbackPosterForCategory(genre);
  const initialSrc = optimizeCardPosterUrl(resolvePosterUrl(posterUrl, genre));
  const [currentSrc, setCurrentSrc] = useState(initialSrc);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setCurrentSrc(optimizeCardPosterUrl(resolvePosterUrl(posterUrl, genre)));
    setImgFailed(false);
  }, [posterUrl, genre]);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`View ${title}${year ? ` (${year})` : ''}`}
      data-testid="poster-card"
      className={`group flex-shrink-0 w-[166px] sm:w-[196px] md:w-[210px] text-left rounded-xl focus-visible:outline-2 focus-visible:outline-[#E50914] transition-transform active:scale-[0.98] ${className}`}
    >
      {/* Pure Poster Artwork Only (Red SERIES badge only for TV Shows) */}
      <div className="relative aspect-[3/4] w-full rounded-xl overflow-hidden bg-[#181818] border border-white/10 shadow-md">
        {!imgFailed && currentSrc ? (
          <img
            src={currentSrc}
            alt={title}
            width={342}
            height={456}
            loading="lazy"
            decoding="async"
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
            <Film className="w-8 h-8 text-[#E50914] mb-2 opacity-80" />
            <span className="font-display text-[16px] font-bold text-white uppercase tracking-wide line-clamp-2">
              {title}
            </span>
          </div>
        )}

        {isSeries && (
          <span
            data-testid="poster-series-badge"
            className="absolute top-2 right-2 rounded-md bg-[#E50914] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white shadow"
          >
            SERIES
          </span>
        )}

        {typeof views === 'number' && views > 0 && (
          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-semibold text-neutral-100 tabular-nums">
            <Eye className="w-2.5 h-2.5 text-neutral-300" />
            <span>{formatTinyViews(views)}</span>
          </span>
        )}
      </div>

      {/* Clean Card Info Below Poster: ⭐ Rating • Genre • Time/Year */}
      <div className="pt-2.5 space-y-1 min-w-0">
        <h3 className="font-display text-[18px] sm:text-[19px] font-bold text-white leading-snug uppercase line-clamp-1 group-hover:text-[#E50914] transition-colors">
          {title}
        </h3>

        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-neutral-400 tabular-nums min-w-0">
          {hasRating && (
            <span className="inline-flex items-center gap-0.5 text-amber-400 font-bold shrink-0">
              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
              <span>{rating.toFixed(1)}</span>
            </span>
          )}

          {hasRating && genre && (
            <span aria-hidden="true" className="text-neutral-600 shrink-0">
              •
            </span>
          )}

          {genre && <span className="truncate text-neutral-300">{genre}</span>}

          {(hasRating || genre) && cleanDuration && (
            <span aria-hidden="true" className="text-neutral-600 shrink-0">
              •
            </span>
          )}

          {cleanDuration && (
            <span className="text-neutral-400 shrink-0">{cleanDuration}</span>
          )}

          {!cleanDuration && typeof year === 'number' && year > 0 && (
            <>
              {(hasRating || genre) && (
                <span aria-hidden="true" className="text-neutral-600 shrink-0">
                  •
                </span>
              )}
              <span className="text-neutral-400 shrink-0">{year}</span>
            </>
          )}
        </div>
      </div>
    </button>
  );
};

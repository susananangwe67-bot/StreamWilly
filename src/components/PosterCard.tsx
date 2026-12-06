import React, { useState } from 'react';
import { Film } from 'lucide-react';

interface PosterCardProps {
  title: string;
  posterUrl: string;
  year: number;
  durationOrSeasons: string;
  badgeText?: string;
  onClick: () => void;
}

export const PosterCard: React.FC<PosterCardProps> = ({
  title,
  posterUrl,
  year,
  durationOrSeasons,
  badgeText,
  onClick,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Watch ${title} (${year}, ${durationOrSeasons})`}
      className="group relative flex-shrink-0 w-[132px] sm:w-[152px] md:w-[168px] text-left focus-visible:outline-2 focus-visible:outline-[#E50914] rounded-xl"
    >
      <div className="relative aspect-[3/4] w-full rounded-xl overflow-hidden bg-[#181818] border border-white/10">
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

        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black via-black/75 to-transparent pointer-events-none" />

        <div className="absolute inset-x-2.5 bottom-2.5 pointer-events-none">
          {badgeText && (
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#E50914] mb-0.5">
              {badgeText}
            </p>
          )}
          <h3 className="font-display text-xs sm:text-sm font-bold text-white leading-tight uppercase line-clamp-2">
            {title}
          </h3>
          <p className="text-[11px] text-neutral-300 mt-0.5 tabular-nums">
            {year} · {durationOrSeasons}
          </p>
        </div>
      </div>
    </button>
  );
};

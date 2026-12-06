import React from 'react';
import { Download, Play, Trash2 } from 'lucide-react';
import type { DownloadEntry } from '../types/streamwilly';

interface DownloadsViewProps {
  downloads: DownloadEntry[];
  onPlayDownload: (entry: DownloadEntry) => void;
  onRemoveDownload: (id: string) => void;
}

export const DownloadsView: React.FC<DownloadsViewProps> = ({
  downloads,
  onPlayDownload,
  onRemoveDownload,
}) => {
  return (
    <div className="w-full max-w-4xl mx-auto px-4 pt-4 pb-24 space-y-5">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Downloads</h1>
          <p className="text-xs text-neutral-400 mt-0.5 tabular-nums">
            {downloads.length} {downloads.length === 1 ? 'title' : 'titles'} saved for quick access
          </p>
        </div>
      </header>

      {downloads.length === 0 ? (
        <div className="py-14 px-4 rounded-2xl bg-[#141414] border border-white/10 text-center space-y-2.5">
          <div className="w-12 h-12 rounded-2xl bg-[#E50914]/15 text-[#E50914] mx-auto flex items-center justify-center">
            <Download className="w-6 h-6" />
          </div>
          <h2 className="font-display text-base font-bold text-white">
            No Downloads Yet
          </h2>
          <p className="text-xs text-neutral-400 max-w-xs mx-auto">
            Tap Download on any movie or series episode to save it to your library.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {downloads.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl bg-[#141414] border border-white/10 p-3 flex items-center gap-3.5"
            >
              <img
                src={item.posterUrl}
                alt={item.title}
                referrerPolicy="no-referrer"
                className="w-16 h-20 rounded-xl object-cover shrink-0 bg-neutral-900"
              />
              <div className="flex-1 min-w-0 space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#E50914]">
                  {item.kind === 'episode' ? 'Series Episode' : 'Full Movie'}
                </p>
                <h2 className="font-display text-sm font-bold text-white truncate">
                  {item.title}
                </h2>
                <p className="text-xs text-neutral-400 truncate tabular-nums">
                  {item.subtitle} · {item.durationLabel}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onPlayDownload(item)}
                  aria-label={`Play ${item.title}`}
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white flex items-center justify-center transition-colors"
                >
                  <Play className="w-4 h-4 fill-current" />
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveDownload(item.id)}
                  aria-label={`Delete ${item.title} from downloads`}
                  className="min-h-[44px] min-w-[44px] rounded-xl hover:bg-white/10 text-neutral-400 hover:text-red-400 flex items-center justify-center transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

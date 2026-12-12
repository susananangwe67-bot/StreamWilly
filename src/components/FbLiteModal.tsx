import React from 'react';
import { Copy, ExternalLink, Play, ShieldAlert } from 'lucide-react';
import { buildChromeIntentUrl } from '../utils/fbLite';

interface FbLiteModalProps {
  onCopyLink: () => void;
  onTryPlayingHere: () => void;
  onShowToast: (msg: string) => void;
}

export const FbLiteModal: React.FC<FbLiteModalProps> = ({
  onCopyLink,
  onTryPlayingHere,
  onShowToast,
}) => {
  const currentUrl =
    typeof window !== 'undefined' && window.location.href
      ? window.location.href
      : 'https://streamwilly-app.vercel.app';
  const chromeIntentUrl = buildChromeIntentUrl(currentUrl);

  const handleOpenInChrome = () => {
    const fallbackTimer = window.setTimeout(() => {
      if (typeof document !== 'undefined' && !document.hidden) {
        onCopyLink();
      }
    }, 950);

    const handleVisibility = () => {
      if (document.hidden) {
        window.clearTimeout(fallbackTimer);
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    try {
      window.location.href = chromeIntentUrl;
    } catch {
      window.clearTimeout(fallbackTimer);
      onCopyLink();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="fb-lite-modal-title"
      data-testid="fb-lite-modal"
      className="fixed inset-0 z-[130] bg-black/90 backdrop-blur-md flex items-center justify-center p-4 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl bg-[#141416] border border-white/15 p-6 space-y-5 shadow-2xl text-center"
      >
        {/* StreamWilly Logo */}
        <div className="flex items-center justify-center gap-2.5">
          <span
            aria-hidden="true"
            className="w-9 h-9 rounded-xl bg-[#E50914] flex items-center justify-center font-display font-black text-lg text-white shadow-lg"
          >
            S
          </span>
          <span className="font-display text-2xl font-extrabold tracking-tight text-white">
            Stream<span className="text-[#E50914]">Willy</span>
          </span>
        </div>

        <div className="mx-auto w-14 h-14 rounded-2xl bg-[#E50914]/15 border border-[#E50914]/40 flex items-center justify-center text-[#E50914]">
          <ShieldAlert className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <h2
            id="fb-lite-modal-title"
            className="font-display text-2xl font-extrabold text-white tracking-tight"
          >
            FB Lite Cannot Play Movies
          </h2>
          <p className="text-[15px] text-neutral-300 leading-relaxed">
            FB Lite blocks video playback. Open StreamWilly in Chrome to watch movies.
          </p>
        </div>

        <div className="space-y-3 pt-1">
          <button
            type="button"
            onClick={handleOpenInChrome}
            data-testid="fb-lite-open-chrome-btn"
            className="w-full py-3.5 px-5 min-h-[52px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-[16px] font-bold inline-flex items-center justify-center gap-2 shadow-xl transition-transform active:scale-[0.98]"
          >
            <ExternalLink className="w-5 h-5" />
            <span>Open in Chrome</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onCopyLink();
              onShowToast('Link Copied! Open Chrome and Paste');
            }}
            data-testid="fb-lite-copy-link-btn"
            className="w-full py-3.5 px-5 min-h-[48px] rounded-xl bg-[#2A2A2E] hover:bg-[#36363B] border border-white/15 text-white text-[16px] font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Copy className="w-4 h-4" />
            <span>Copy Link</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onShowToast('May not work in FB Lite');
              onTryPlayingHere();
            }}
            data-testid="fb-lite-try-anyway-btn"
            className="w-full py-3 px-4 min-h-[44px] rounded-xl bg-transparent hover:bg-white/5 text-neutral-400 hover:text-neutral-200 text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Try Playing Here</span>
          </button>
        </div>
      </div>
    </div>
  );
};

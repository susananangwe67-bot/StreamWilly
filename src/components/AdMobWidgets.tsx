import React, { useEffect, useState } from 'react';
import { ExternalLink, Megaphone, X } from 'lucide-react';
import type { AdConfig, LocalAd } from '../types/streamwilly';

interface BannerAdProps {
  adConfig: AdConfig;
  placement: 'home_bottom' | 'below_player';
}

/**
 * Google AdMob Banner slot (Test ID: ca-app-pub-3940256099942544/6300978111).
 * Strictly rendered BELOW players or at the bottom of Home — never overlaid on video.
 */
export const AdMobBannerSlot: React.FC<BannerAdProps> = ({ adConfig, placement }) => {
  if (!adConfig.adsEnabled) return null;

  return (
    <aside
      aria-label={`Advertisement banner (${placement})`}
      data-admob-unit={adConfig.bannerUnitId}
      className="w-full rounded-xl bg-[#141414] border border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-3"
    >
      <div className="flex items-center gap-3 min-w-0">
        <span className="shrink-0 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 text-[10px] font-semibold uppercase tracking-wider">
          Ad
        </span>
        <div className="min-w-0">
          <p className="text-xs font-medium text-neutral-200 truncate">
            StreamWilly Partner Offer · Upgrade Your Fiber Streaming
          </p>
          <p className="text-[11px] text-neutral-500 font-mono-tabular truncate">
            AdMob {adConfig.bannerUnitId}
          </p>
        </div>
      </div>
      <a
        href="https://admob.google.com"
        target="_blank"
        rel="noopener noreferrer"
        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white transition-colors"
      >
        <span>Visit</span>
        <ExternalLink className="w-3 h-3" />
      </a>
    </aside>
  );
};

interface TopOrFeedAdProps {
  adConfig: AdConfig;
  localAd: LocalAd | null;
  variant: 'top_home' | 'in_feed';
}

/**
 * Shows a Local Business Ad uploaded via Admin Panel when present;
 * falls back to an AdMob Native Ad labelled "Sponsored".
 */
export const NativeOrLocalAdSlot: React.FC<TopOrFeedAdProps> = ({
  adConfig,
  localAd,
  variant,
}) => {
  if (localAd) {
    return (
      <a
        href={localAd.linkUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="group block w-full rounded-2xl overflow-hidden bg-[#141414] border border-white/10 hover:border-[#E50914]/60 transition-colors"
      >
        <div className="flex items-center gap-3.5 p-3">
          <div className="w-20 h-14 sm:w-24 sm:h-16 rounded-xl overflow-hidden shrink-0 bg-neutral-900">
            <img
              src={localAd.imageUrl}
              alt={localAd.businessName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-0.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-400">
                Sponsored · Local Partner
              </span>
            </div>
            <p className="text-sm font-semibold text-white truncate">
              {localAd.businessName}
            </p>
            <p className="text-xs text-neutral-400 truncate">{localAd.tagline}</p>
          </div>
          <span className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#E50914] text-white text-xs font-semibold">
            Open
            <ExternalLink className="w-3 h-3" />
          </span>
        </div>
      </a>
    );
  }

  if (!adConfig.adsEnabled) return null;

  return (
    <aside
      aria-label={variant === 'top_home' ? 'Sponsored top banner' : 'Sponsored feed placement'}
      data-admob-native={adConfig.nativeUnitId}
      className="w-full rounded-2xl bg-[#141414] border border-white/10 p-3.5 flex items-center justify-between gap-3"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-[#E50914]/15 border border-[#E50914]/30 flex items-center justify-center shrink-0">
          <Megaphone className="w-4 h-4 text-[#E50914]" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-400">
              Sponsored
            </span>
            <span className="text-[11px] text-neutral-500 font-mono-tabular truncate">
              {adConfig.nativeUnitId}
            </span>
          </div>
          <p className="text-sm font-semibold text-white truncate">
            {variant === 'top_home'
              ? 'AdMob Native · Ultra-Low Data Mobile Streaming Plans'
              : 'AdMob Native · Discover Cinema Surround Soundbars'}
          </p>
        </div>
      </div>
      <a
        href="https://admob.google.com"
        target="_blank"
        rel="noopener noreferrer"
        className="shrink-0 px-3 py-2 rounded-xl bg-white text-black hover:bg-neutral-200 text-xs font-semibold transition-colors"
      >
        Learn More
      </a>
    </aside>
  );
};

interface InterstitialAdModalProps {
  open: boolean;
  unitId: string;
  onClose: () => void;
}

/**
 * Full-screen Google AdMob Interstitial Ad displayed between Home and Player
 * or after 2 movies (capped at max 1 per 3 minutes). Never overlays an active video.
 */
export const InterstitialAdModal: React.FC<InterstitialAdModalProps> = ({
  open,
  unitId,
  onClose,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(3);

  useEffect(() => {
    if (!open) return;
    setSecondsLeft(3);
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sponsored interstitial advertisement"
      data-admob-interstitial={unitId}
      className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#141414] border border-white/15 overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-400 text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap shrink-0">
              Sponsored Ad
            </span>
            <span className="text-[11px] text-neutral-500 font-mono-tabular truncate">
              {unitId}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={secondsLeft > 0}
            aria-label={secondsLeft > 0 ? `Skip ad in ${secondsLeft}s` : 'Close advertisement'}
            className="min-h-[36px] px-3 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-60 text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            {secondsLeft > 0 ? (
              <span className="tabular-nums">Skip in {secondsLeft}s</span>
            ) : (
              <>
                <span>Continue</span>
                <X className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </div>

        <div className="p-6 text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-[#E50914]/15 border border-[#E50914]/30 mx-auto flex items-center justify-center">
            <Megaphone className="w-7 h-7 text-[#E50914]" />
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display text-xl font-bold text-white">
              Stream Smarter Everywhere
            </h2>
            <p className="text-sm text-neutral-400 leading-relaxed">
              AdMob Interstitial Placement ready for your live AdMob unit ID. Enjoy buffer-free HD full movies next.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white font-semibold text-sm transition-colors"
          >
            {secondsLeft > 0 ? `Preparing Movie (${secondsLeft}s)...` : 'Watch Now'}
          </button>
        </div>
      </div>
    </div>
  );
};

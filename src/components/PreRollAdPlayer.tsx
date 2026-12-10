import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, Volume2, VolumeX } from 'lucide-react';
import type { LocalAd } from '../types/streamwilly';
import {
  MAX_LOCAL_AD_DURATION_SECONDS,
  computePreRollSkipState,
} from '../utils/adsEngine';

interface PreRollAdPlayerProps {
  ad: LocalAd;
  onComplete: () => void;
}

/**
 * YouTube-style Pre-Roll Video Ad Overlay:
 * - Autoplays immediately with sound ON when user clicks Movie / Series / Classic
 * - Max 15 seconds; automatically transitions into Movie/Series upon completion
 * - Sec 0..10: Skip button disabled ("Skip in 10... 9... 8...")
 * - >= 10s: Skip button enabled ("Skip Ad >>")
 * - Bottom bar shows: "Ad • Business Name" + Progress Bar + Countdown "0:15"
 */
export const PreRollAdPlayer: React.FC<PreRollAdPlayerProps> = ({
  ad,
  onComplete,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const completedRef = useRef(false);
  const maxDuration = Math.min(
    MAX_LOCAL_AD_DURATION_SECONDS,
    Math.max(1, Math.ceil(ad.durationSeconds || MAX_LOCAL_AD_DURATION_SECONDS))
  );

  const [detectedDuration, setDetectedDuration] = useState<number>(maxDuration);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [isMuted, setIsMuted] = useState(false);

  const finishAd = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    const el = videoRef.current;
    if (el) {
      try {
        el.pause();
        el.removeAttribute('src');
        el.load();
      } catch {
        // ignore cleanup errors
      }
    }
    onComplete();
  }, [onComplete]);

  useEffect(() => {
    completedRef.current = false;
    setElapsedSeconds(0);
    setDetectedDuration(maxDuration);
    setIsMuted(false);

    const el = videoRef.current;
    if (!el || !ad.videoUrl) {
      finishAd();
      return;
    }

    el.muted = false;
    el.volume = 1;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // If browser autoplay policy blocks unmuted start, fall back to muted playback so ad never stalls
        if (!videoRef.current || completedRef.current) return;
        videoRef.current.muted = true;
        setIsMuted(true);
        videoRef.current.play().catch(() => {
          // If media cannot play at all, proceed directly to the Movie/Series
          finishAd();
        });
      });
    }

    const ticker = window.setInterval(() => {
      const vid = videoRef.current;
      if (!vid || completedRef.current) return;
      const cur = Number.isFinite(vid.currentTime) ? vid.currentTime : 0;
      setElapsedSeconds(cur);
      const effectiveCap = Math.min(
        MAX_LOCAL_AD_DURATION_SECONDS,
        Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : maxDuration
      );
      if (cur >= effectiveCap) {
        finishAd();
      }
    }, 150);

    return () => {
      window.clearInterval(ticker);
      if (videoRef.current) {
        try {
          videoRef.current.pause();
        } catch {
          // ignore
        }
      }
    };
  }, [ad.id, ad.videoUrl, finishAd, maxDuration]);

  const effectiveDuration = Math.min(
    MAX_LOCAL_AD_DURATION_SECONDS,
    Math.max(1, detectedDuration)
  );
  const skipState = computePreRollSkipState(elapsedSeconds, effectiveDuration);

  const toggleSound = () => {
    const el = videoRef.current;
    if (!el) return;
    const nextMuted = !isMuted;
    el.muted = nextMuted;
    setIsMuted(nextMuted);
    if (el.paused) {
      el.play().catch(() => {});
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Advertisement: ${ad.businessName}`}
      data-testid="preroll-ad-overlay"
      className="fixed inset-0 z-[100] bg-black flex flex-col justify-center items-center select-none"
    >
      <div className="relative w-full h-full flex items-center justify-center bg-black overflow-hidden">
        <video
          ref={videoRef}
          src={ad.videoUrl}
          autoPlay
          playsInline
          preload="auto"
          data-testid="preroll-ad-video"
          onLoadedMetadata={(e) => {
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur) && dur > 0) {
              setDetectedDuration(Math.min(MAX_LOCAL_AD_DURATION_SECONDS, dur));
            }
          }}
          onTimeUpdate={(e) => {
            const cur = e.currentTarget.currentTime;
            setElapsedSeconds(cur);
            if (cur >= effectiveDuration) {
              finishAd();
            }
          }}
          onEnded={finishAd}
          onError={finishAd}
          className="w-full h-full max-h-screen object-contain bg-black"
        />

        {/* Top Sound Toggle */}
        <button
          type="button"
          onClick={toggleSound}
          aria-label={isMuted ? 'Unmute ad' : 'Mute ad'}
          data-testid="preroll-sound-btn"
          className="absolute top-4 left-4 min-h-[40px] px-3 rounded-xl bg-black/75 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 backdrop-blur-sm hover:bg-black/90 transition-colors"
        >
          {isMuted ? (
            <>
              <VolumeX className="w-4 h-4 text-[#E50914]" />
              <span>Tap for Sound</span>
            </>
          ) : (
            <Volume2 className="w-4 h-4" />
          )}
        </button>

        {/* Top-Right Skip Control: Disabled 0..10s, Enabled "Skip Ad >>" after 10s */}
        <button
          type="button"
          disabled={!skipState.canSkip}
          onClick={finishAd}
          data-testid="preroll-skip-btn"
          className={`absolute top-4 right-4 min-h-[42px] px-4 rounded-xl border text-xs sm:text-sm font-bold tabular-nums transition-colors ${
            skipState.canSkip
              ? 'bg-black/85 hover:bg-[#E50914] border-white/40 hover:border-[#E50914] text-white cursor-pointer shadow-lg'
              : 'bg-black/75 border-white/20 text-neutral-300 cursor-not-allowed'
          }`}
        >
          {skipState.canSkip ? 'Skip Ad >>' : `Skip in ${skipState.skipCountdown}...`}
        </button>

        {/* Bottom Ad Bar: Progress Bar + "Ad • Business Name" + Countdown "0:15" */}
        <div
          data-testid="preroll-bottom-bar"
          className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/90 to-transparent pt-6"
        >
          <div className="w-full h-1 bg-white/20 overflow-hidden">
            <div
              data-testid="preroll-progress-bar"
              className="h-full bg-[#E50914] transition-[width] duration-150 ease-linear"
              style={{ width: `${skipState.progressPct}%` }}
            />
          </div>

          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-xs sm:text-sm font-bold text-white truncate">
                Ad • {ad.businessName}
              </span>
              {ad.linkUrl && (
                <a
                  href={ad.linkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-semibold text-white transition-colors"
                >
                  <span>Visit</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>

            <span
              data-testid="preroll-countdown"
              className="text-xs sm:text-sm font-bold text-white tabular-nums shrink-0"
            >
              {skipState.formattedCountdown}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, MessageCircle, Phone, Volume2, VolumeX, X } from 'lucide-react';
import type { LocalAd } from '../types/streamwilly';
import {
  MAX_LOCAL_AD_DURATION_SECONDS,
  buildAdClickHref,
  computePreRollSkipState,
} from '../utils/adsEngine';
import {
  optimizeCloudinaryImageUrl,
  optimizeCloudinaryVideoUrl,
} from '../utils/cloudinary';

interface PreRollAdPlayerProps {
  ad: LocalAd;
  onComplete: () => void;
}

/**
 * Full-Screen Local Business Pre-Roll Ad Overlay:
 * - Shows ONLY before movie/episode playback (never inside playback)
 * - Supports Video (up to 30s) OR Poster Image (default 15s)
 * - 7-second Skip lock ("Skip Ad in 7..." -> Big "Skip Ad >>" + [X Close])
 * - Skip countdown advances ONLY while ad media is actively playing (not paused/buffering)
 * - Broken/unplayable media skips immediately to Movie/Series
 */
export const PreRollAdPlayer: React.FC<PreRollAdPlayerProps> = ({
  ad,
  onComplete,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const completedRef = useRef(false);

  const rawVideoUrl = String(ad.videoUrl || '').trim();
  const rawImageUrl = String(ad.imageUrl || '').trim();
  const hasVideo = Boolean(rawVideoUrl);
  const videoSrc = hasVideo ? optimizeCloudinaryVideoUrl(rawVideoUrl, 720) : '';
  const imageSrc = rawImageUrl ? optimizeCloudinaryImageUrl(rawImageUrl, 800) : '';

  const maxDuration = Math.min(
    MAX_LOCAL_AD_DURATION_SECONDS,
    Math.max(7, Math.ceil(ad.durationSeconds || 15))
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

    if (!hasVideo) {
      if (!imageSrc) {
        finishAd();
        return;
      }
      const startTs = Date.now();
      const imageTicker = window.setInterval(() => {
        if (completedRef.current) return;
        const sec = (Date.now() - startTs) / 1000;
        setElapsedSeconds(sec);
        if (sec >= maxDuration) {
          finishAd();
        }
      }, 150);
      return () => window.clearInterval(imageTicker);
    }

    const el = videoRef.current;
    if (!el || !videoSrc) {
      finishAd();
      return;
    }

    el.muted = false;
    el.volume = 1;
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        if (!videoRef.current || completedRef.current) return;
        videoRef.current.muted = true;
        setIsMuted(true);
        videoRef.current.play().catch(() => {
          // If media cannot play at all, skip immediately to Movie/Series
          finishAd();
        });
      });
    }

    // Track ONLY actual playback progress (vid.currentTime stops when paused/buffering)
    const ticker = window.setInterval(() => {
      const vid = videoRef.current;
      if (!vid || completedRef.current) return;
      if (vid.paused || vid.ended || vid.readyState < 2) return;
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
  }, [ad.id, hasVideo, videoSrc, imageSrc, finishAd, maxDuration]);

  const effectiveDuration = Math.min(
    MAX_LOCAL_AD_DURATION_SECONDS,
    Math.max(7, detectedDuration)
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

  const clickHref = buildAdClickHref(ad);
  const phoneDigits = String(ad.businessPhone || '').replace(/[^\d+]/g, '');
  const callHref = phoneDigits ? `tel:${phoneDigits}` : '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Advertisement: ${ad.businessName}`}
      data-testid="preroll-ad-overlay"
      className="fixed inset-0 z-[120] bg-black flex flex-col justify-center items-center select-none"
    >
      <div className="relative w-full h-full flex items-center justify-center bg-black overflow-hidden">
        {hasVideo ? (
          <video
            ref={videoRef}
            src={videoSrc}
            poster={imageSrc || undefined}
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
        ) : (
          <img
            src={imageSrc}
            alt={ad.businessName}
            data-testid="preroll-ad-image"
            referrerPolicy="no-referrer"
            onError={finishAd}
            className="w-full h-full max-h-screen object-contain bg-black"
          />
        )}

        {/* Top Left Sound Toggle (Video Ads only) */}
        {hasVideo && (
          <button
            type="button"
            onClick={toggleSound}
            aria-label={isMuted ? 'Unmute ad' : 'Mute ad'}
            data-testid="preroll-sound-btn"
            className="absolute top-4 left-4 min-h-[44px] px-3.5 rounded-xl bg-black/75 border border-white/20 text-white text-sm font-semibold inline-flex items-center gap-1.5 backdrop-blur-sm hover:bg-black/90 transition-colors"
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
        )}

        {/* Top-Right Skip Control: Locked 0..7s -> Big [Skip Ad >>] + [X Close] */}
        <div className="absolute top-4 right-4 flex items-center gap-2 z-20">
          <button
            type="button"
            disabled={!skipState.canSkip}
            onClick={finishAd}
            data-testid="preroll-skip-btn"
            className={`min-h-[48px] py-3.5 px-5 rounded-xl border text-[16px] font-bold tabular-nums transition-colors ${
              skipState.canSkip
                ? 'bg-[#E50914] hover:bg-[#c80812] border-[#E50914] text-white cursor-pointer shadow-xl'
                : 'bg-black/80 border-white/25 text-neutral-200 cursor-not-allowed'
            }`}
          >
            {skipState.canSkip
              ? 'Skip Ad >>'
              : `Skip Ad in ${skipState.skipCountdown}...`}
          </button>

          {skipState.canSkip && (
            <button
              type="button"
              onClick={finishAd}
              aria-label="Close ad"
              data-testid="preroll-close-btn"
              className="min-h-[48px] min-w-[48px] rounded-xl bg-black/85 hover:bg-white/20 border border-white/30 text-white flex items-center justify-center shadow-xl"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Bottom Ad Bar: Progress Bar + Business Info + WhatsApp/Call/Visit + Countdown */}
        <div
          data-testid="preroll-bottom-bar"
          className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black via-black/90 to-transparent pt-8"
        >
          <div className="w-full h-1.5 bg-white/20 overflow-hidden">
            <div
              data-testid="preroll-progress-bar"
              className="h-full bg-[#E50914] transition-[width] duration-150 ease-linear"
              style={{ width: `${skipState.progressPct}%` }}
            />
          </div>

          <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <span className="px-2 py-0.5 rounded bg-amber-500 text-black text-[11px] font-extrabold uppercase">
                Sponsored
              </span>
              <span className="text-[16px] font-bold text-white truncate">
                {ad.businessName}
              </span>
              {clickHref !== '#' && (
                <a
                  href={clickHref}
                  target={clickHref.startsWith('tel:') ? undefined : '_blank'}
                  rel={
                    clickHref.startsWith('tel:') ? undefined : 'noopener noreferrer'
                  }
                  className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-sm font-bold text-white transition-colors"
                >
                  {ad.linkType === 'whatsapp' ? (
                    <MessageCircle className="w-4 h-4" />
                  ) : (
                    <ExternalLink className="w-4 h-4" />
                  )}
                  <span>{ad.linkType === 'whatsapp' ? 'WhatsApp' : 'Visit'}</span>
                </a>
              )}
              {callHref && ad.linkType !== 'phone' && (
                <a
                  href={callHref}
                  className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-sm font-bold text-white transition-colors"
                >
                  <Phone className="w-4 h-4" />
                  <span>Call</span>
                </a>
              )}
            </div>

            <span
              data-testid="preroll-countdown"
              className="text-[15px] font-bold text-white tabular-nums shrink-0"
            >
              {skipState.formattedCountdown}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

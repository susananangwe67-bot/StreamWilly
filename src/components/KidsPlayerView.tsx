import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  ArrowLeft,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { MovieItem } from '../types/streamwilly';
import { setSystemVolume } from '../utils/deviceMediaControls';
import { resolvePosterUrl } from '../utils/posterFallback';
import { extractYouTubeVideoId } from '../utils/youtubeFilter';
import {
  PRIVACY_EMBED_HOST,
  loadYouTubeIframeAPI,
  type YTPlayerInstance,
} from '../utils/ytApiLoader';

interface KidsPlayerViewProps {
  movie: MovieItem;
  kidsMovies: MovieItem[];
  onBackToKids: () => void;
  onSelectKidsMovie: (movie: MovieItem) => void;
}

const VOLUME_STEPS = [100, 50, 0] as const;

/**
 * Special Safe Kids Player (up to 13 years):
 * - Full-screen colorful player with zero pop-up/betting ads, zero external links, zero comments, zero PIN.
 * - Big Play / Pause button in the middle.
 * - Big Volume button, big Next button, big Back 10 sec button.
 * - Cartoon name shown in big letters below.
 * - Simple "Back to Kids" button at top left.
 * - Auto-plays ONLY another Kids cartoon when the current cartoon ends.
 */
export const KidsPlayerView: React.FC<KidsPlayerViewProps> = ({
  movie,
  kidsMovies,
  onBackToKids,
  onSelectKidsMovie,
}) => {
  const reactId = useId().replace(/:/g, '');
  const playerDomId = `sw-kids-player-${reactId}`;
  const ytMountRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);

  const ytId =
    movie.youtubeId ||
    extractYouTubeVideoId(movie.youtubeUrl || '') ||
    movie.trailerYoutubeId ||
    '';
  const useDirectVideo =
    (movie.videoType === 'upload' && Boolean(movie.videoUrl)) ||
    (Boolean(movie.videoUrl) && !ytId);

  const [isPlaying, setIsPlaying] = useState(true);
  const [isBuffering, setIsBuffering] = useState(true);
  const [playerReady, setPlayerReady] = useState(false);
  const [centerVisible, setCenterVisible] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(movie.durationSeconds || 0);
  const [volume, setVolume] = useState<number>(100);
  const [streamError, setStreamError] = useState(false);

  const hideTimerRef = useRef<number | null>(null);

  const currentIdx = kidsMovies.findIndex((m) => m.id === movie.id);
  const nextCartoon: MovieItem | null =
    kidsMovies.length > 1
      ? kidsMovies[(currentIdx >= 0 ? currentIdx + 1 : 1) % kidsMovies.length]
      : null;

  const onEndedActionRef = useRef<() => void>(() => {});

  // Keep Monetag / external pop-up ads strictly blocked while Kids Player is active
  useEffect(() => {
    window.__streamwillyKidsActive = true;
    try {
      window.__hideMonetagAdsNow?.();
    } catch {
      // ignore
    }
    return () => {
      window.__streamwillyKidsActive = false;
    };
  }, []);

  const scheduleHideCenterButton = useCallback(() => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    hideTimerRef.current = window.setTimeout(() => {
      setCenterVisible(false);
    }, 4500);
  }, []);

  const revealControls = useCallback(() => {
    setCenterVisible(true);
    scheduleHideCenterButton();
  }, [scheduleHideCenterButton]);

  const handleReplay = useCallback(() => {
    setCurrentTime(0);
    setIsPlaying(true);
    if (useDirectVideo && videoElRef.current) {
      try {
        videoElRef.current.currentTime = 0;
        videoElRef.current.play().catch(() => {});
      } catch {
        // ignore
      }
      revealControls();
      return;
    }
    const p = playerRef.current;
    if (p) {
      try {
        p.seekTo(0, true);
        p.playVideo();
      } catch {
        // ignore
      }
    }
    revealControls();
  }, [revealControls, useDirectVideo]);

  const handleNextCartoon = useCallback(() => {
    if (nextCartoon && nextCartoon.id !== movie.id) {
      onSelectKidsMovie(nextCartoon);
    } else {
      handleReplay();
    }
  }, [handleReplay, movie.id, nextCartoon, onSelectKidsMovie]);

  onEndedActionRef.current = handleNextCartoon;

  // Initialize video stream (Direct uploaded MP4 OR privacy-enhanced hidden YouTube with zero links)
  useEffect(() => {
    let active = true;
    setPlayerReady(false);
    setIsBuffering(true);
    setStreamError(false);
    setCenterVisible(true);
    setCurrentTime(0);
    setDuration(movie.durationSeconds || 0);

    if (useDirectVideo) {
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }

      const vid = videoElRef.current;
      if (!vid) return;

      const onMeta = () => {
        if (!active) return;
        setPlayerReady(true);
        setIsBuffering(false);
        if (Number.isFinite(vid.duration) && vid.duration > 0) {
          setDuration(vid.duration);
        }
        vid.volume = Math.max(0, Math.min(1, volume / 100));
        vid.muted = volume === 0;
        vid
          .play()
          .then(() => {
            if (active) {
              setIsPlaying(true);
              scheduleHideCenterButton();
            }
          })
          .catch(() => {
            if (active) {
              setIsPlaying(false);
              setCenterVisible(true);
            }
          });
      };

      const onTime = () => {
        if (!active) return;
        setCurrentTime(vid.currentTime || 0);
        if (Number.isFinite(vid.duration) && vid.duration > 0) {
          setDuration(vid.duration);
        }
      };

      const onPlay = () => {
        if (!active) return;
        setPlayerReady(true);
        setIsBuffering(false);
        setIsPlaying(true);
        scheduleHideCenterButton();
      };

      const onPause = () => {
        if (!active) return;
        setIsPlaying(false);
        setCenterVisible(true);
      };

      const onWaiting = () => {
        if (active) setIsBuffering(true);
      };

      const onCanPlay = () => {
        if (active) {
          setPlayerReady(true);
          setIsBuffering(false);
        }
      };

      const onEnded = () => {
        if (!active) return;
        onEndedActionRef.current();
      };

      const onError = () => {
        if (active) {
          setIsBuffering(false);
          setStreamError(true);
        }
      };

      vid.addEventListener('loadedmetadata', onMeta);
      vid.addEventListener('timeupdate', onTime);
      vid.addEventListener('play', onPlay);
      vid.addEventListener('pause', onPause);
      vid.addEventListener('waiting', onWaiting);
      vid.addEventListener('canplay', onCanPlay);
      vid.addEventListener('ended', onEnded);
      vid.addEventListener('error', onError);

      return () => {
        active = false;
        vid.removeEventListener('loadedmetadata', onMeta);
        vid.removeEventListener('timeupdate', onTime);
        vid.removeEventListener('play', onPlay);
        vid.removeEventListener('pause', onPause);
        vid.removeEventListener('waiting', onWaiting);
        vid.removeEventListener('canplay', onCanPlay);
        vid.removeEventListener('ended', onEnded);
        vid.removeEventListener('error', onError);
      };
    }

    if (!ytId) {
      setIsBuffering(false);
      setStreamError(true);
      return;
    }

    loadYouTubeIframeAPI().then(() => {
      if (!active || !ytMountRef.current || !window.YT?.Player) {
        if (active) {
          setIsBuffering(false);
          setStreamError(true);
        }
        return;
      }

      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }

      ytMountRef.current.innerHTML = '';
      const targetEl = document.createElement('div');
      targetEl.id = playerDomId;
      targetEl.className = 'w-full h-full pointer-events-none';
      ytMountRef.current.appendChild(targetEl);

      playerRef.current = new window.YT.Player(playerDomId, {
        host: PRIVACY_EMBED_HOST,
        videoId: ytId,
        playerVars: {
          autoplay: 1,
          playsinline: 1,
          rel: 0,
          modestbranding: 1,
          controls: 0,
          showinfo: 0,
          cc_load_policy: 0,
          iv_load_policy: 3,
          disablekb: 1,
          fs: 0,
          enablejsapi: 1,
        },
        events: {
          onReady: (ev) => {
            if (!active) return;
            setPlayerReady(true);
            setIsBuffering(false);
            const dur = ev.target.getDuration?.() || 0;
            if (dur > 0) setDuration(dur);
            try {
              if (volume === 0) ev.target.mute();
              else {
                ev.target.unMute();
                ev.target.setVolume(volume);
              }
            } catch {
              // ignore
            }
          },
          onStateChange: (ev) => {
            if (!active) return;
            if (ev.data === 1) {
              setPlayerReady(true);
              setIsBuffering(false);
              setIsPlaying(true);
              scheduleHideCenterButton();
            } else if (ev.data === 2) {
              setIsBuffering(false);
              setIsPlaying(false);
              setCenterVisible(true);
            } else if (ev.data === 3) {
              setIsBuffering(true);
            } else if (ev.data === 0) {
              try {
                ev.target.seekTo(0, true);
                ev.target.pauseVideo();
              } catch {
                // ignore
              }
              onEndedActionRef.current();
            }
          },
          onError: () => {
            if (!active) return;
            setIsBuffering(false);
            setStreamError(true);
          },
        },
      });
    });

    const interval = window.setInterval(() => {
      const p = playerRef.current;
      if (!p || typeof p.getCurrentTime !== 'function') return;
      try {
        const cur = p.getCurrentTime() || 0;
        const dur = p.getDuration() || 0;
        setCurrentTime(cur);
        if (dur > 0) setDuration(dur);
      } catch {
        // ignore
      }
    }, 500);

    return () => {
      active = false;
      window.clearInterval(interval);
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }
      if (ytMountRef.current) {
        ytMountRef.current.innerHTML = '';
      }
    };
  }, [movie.id, movie.videoUrl, movie.durationSeconds, playerDomId, scheduleHideCenterButton, useDirectVideo, ytId]);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, []);

  const handleTogglePlay = () => {
    if (useDirectVideo && videoElRef.current) {
      const vid = videoElRef.current;
      if (vid.paused) {
        vid.play().catch(() => {});
        setIsPlaying(true);
        scheduleHideCenterButton();
      } else {
        vid.pause();
        setIsPlaying(false);
        setCenterVisible(true);
      }
      return;
    }

    const p = playerRef.current;
    if (p && typeof p.playVideo === 'function') {
      if (isPlaying) {
        p.pauseVideo();
        setIsPlaying(false);
        setCenterVisible(true);
      } else {
        p.playVideo();
        setIsPlaying(true);
        scheduleHideCenterButton();
      }
    }
  };

  const handleBack10Sec = () => {
    const nextTime = Math.max(0, currentTime - 10);
    setCurrentTime(nextTime);
    if (useDirectVideo && videoElRef.current) {
      videoElRef.current.currentTime = nextTime;
    } else {
      const p = playerRef.current;
      if (p && typeof p.seekTo === 'function') {
        p.seekTo(nextTime, true);
      }
    }
    revealControls();
  };

  const handleCycleVolume = () => {
    const idx = VOLUME_STEPS.indexOf(volume as (typeof VOLUME_STEPS)[number]);
    const nextVol = VOLUME_STEPS[(idx + 1) % VOLUME_STEPS.length];
    setVolume(nextVol);
    setSystemVolume(nextVol);
    if (useDirectVideo && videoElRef.current) {
      videoElRef.current.muted = nextVol === 0;
      videoElRef.current.volume = nextVol / 100;
    } else {
      const p = playerRef.current;
      if (p) {
        if (nextVol === 0) {
          p.mute?.();
        } else {
          p.unMute?.();
          p.setVolume?.(nextVol);
        }
      }
    }
    revealControls();
  };

  const poster = resolvePosterUrl(movie.posterUrl, movie.category);
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      data-testid="kids-player-page"
      className="fixed inset-0 z-50 bg-[#0d0b26] text-white flex flex-col select-none overflow-hidden"
    >
      {/* Top Bar: Simple Back to Kids button on top left */}
      <header className="relative z-30 px-3 sm:px-5 pt-3 pb-2 flex items-center justify-between gap-3 bg-gradient-to-b from-[#1e1b4b] to-[#0d0b26]/90">
        <button
          type="button"
          onClick={onBackToKids}
          data-testid="kids-player-back-btn"
          className="min-h-[48px] px-5 rounded-full bg-gradient-to-r from-[#FF3B30] via-[#FF9500] to-[#FFD60A] text-[#111827] hover:brightness-110 text-base font-extrabold inline-flex items-center gap-2 shadow-lg active:scale-95 transition-transform"
        >
          <ArrowLeft className="w-5 h-5 stroke-[2.75]" />
          <span>Back to Kids</span>
        </button>

        <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/10 border border-white/20 text-xs sm:text-sm font-extrabold text-yellow-200">
          <span aria-hidden="true">🌈</span>
          <span>Kids Safe Player</span>
        </div>
      </header>

      {/* Full-Screen Video Stage */}
      <div
        className="relative flex-1 w-full bg-black overflow-hidden flex items-center justify-center"
        onClick={() => {
          if (centerVisible && isPlaying) {
            setCenterVisible(false);
          } else {
            revealControls();
          }
        }}
      >
        {useDirectVideo ? (
          <video
            ref={videoElRef}
            src={movie.videoUrl}
            poster={poster}
            playsInline
            autoPlay
            controls={false}
            controlsList="nodownload noplaybackrate noremoteplayback"
            disablePictureInPicture
            onContextMenu={(e) => e.preventDefault()}
            data-testid="kids-direct-video"
            className="w-full h-full object-contain bg-black pointer-events-none"
          />
        ) : (
          <div className="w-full h-full scale-[1.12] pointer-events-none">
            <div ref={ytMountRef} className="w-full h-full pointer-events-none" />
          </div>
        )}

        {/* Transparent shield blocks any clicks on embedded player / external YouTube links */}
        <div
          aria-hidden="true"
          className="absolute inset-0 z-10 bg-transparent cursor-pointer"
        />

        {/* Loading Spinner */}
        {(!playerReady || isBuffering) && !streamError && (
          <div className="absolute inset-0 z-20 bg-black/75 flex flex-col items-center justify-center gap-3 pointer-events-none">
            <div className="w-16 h-16 rounded-full border-4 border-white/20 border-t-[#FFD60A] border-r-[#FF3B30] animate-spin" />
            <span className="text-base font-extrabold text-yellow-200">
              Loading Cartoon...
            </span>
          </div>
        )}

        {/* Friendly Stream Error */}
        {streamError && (
          <div className="absolute inset-0 z-20 bg-[#141236] flex flex-col items-center justify-center p-6 text-center gap-4 overflow-hidden">
            {poster && (
              <img
                src={poster}
                alt={movie.title}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
              />
            )}
            <span className="relative z-10 text-5xl" aria-hidden="true">
              🧸
            </span>
            <p className="relative z-10 text-xl font-extrabold text-white">
              Oops! This cartoon could not play right now.
            </p>
            {nextCartoon && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleNextCartoon();
                }}
                className="relative z-10 min-h-[54px] px-7 rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400 text-[#0f172a] text-base font-extrabold shadow-xl"
              >
                Play Next Cartoon →
              </button>
            )}
          </div>
        )}

        {/* Very Big Play / Pause Button in the Middle */}
        {!streamError && (centerVisible || !isPlaying) && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleTogglePlay();
            }}
            data-testid="kids-player-center-play-btn"
            aria-label={isPlaying ? 'Pause cartoon' : 'Play cartoon'}
            className="relative z-30 w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-gradient-to-br from-[#FF3B30] via-[#FF9500] to-[#FFD60A] text-white flex items-center justify-center shadow-[0_0_40px_rgba(255,149,0,0.65)] border-4 border-white active:scale-90 transition-transform"
          >
            {isPlaying ? (
              <Pause className="w-12 h-12 sm:w-14 sm:h-14 fill-current" />
            ) : (
              <Play className="w-12 h-12 sm:w-14 sm:h-14 fill-current ml-1.5" />
            )}
          </button>
        )}
      </div>

      {/* Colorful Big Controls + Cartoon Name in Big Letters Below */}
      <footer className="relative z-30 bg-gradient-to-b from-[#1e1b4b] to-[#17153b] border-t-2 border-white/15 px-3 sm:px-6 pt-3 pb-4 space-y-3">
        {/* Bright Rainbow Progress Bar */}
        <div className="w-full h-2.5 rounded-full bg-white/15 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#FF3B30] via-[#FFD60A] via-[#34C759] to-[#007AFF] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Big Easy-to-Tap Buttons: Back 10 sec, Play/Pause, Volume, Next */}
        <div className="grid grid-cols-4 gap-2.5 sm:gap-4 max-w-3xl mx-auto">
          <button
            type="button"
            onClick={handleBack10Sec}
            data-testid="kids-player-back10-btn"
            className="min-h-[58px] rounded-2xl bg-gradient-to-br from-[#007AFF] to-[#38BDF8] text-white font-extrabold text-xs sm:text-base flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 shadow-lg border-2 border-white/30 active:scale-95 transition-transform px-2"
          >
            <RotateCcw className="w-6 h-6 shrink-0" />
            <span>-10 sec</span>
          </button>

          <button
            type="button"
            onClick={handleTogglePlay}
            data-testid="kids-player-play-btn"
            className="min-h-[58px] rounded-2xl bg-gradient-to-br from-[#FF3B30] to-[#FF9500] text-white font-extrabold text-xs sm:text-base flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 shadow-lg border-2 border-white/30 active:scale-95 transition-transform px-2"
          >
            {isPlaying ? (
              <>
                <Pause className="w-6 h-6 fill-current shrink-0" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-6 h-6 fill-current shrink-0" />
                <span>Play</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleCycleVolume}
            data-testid="kids-player-volume-btn"
            className="min-h-[58px] rounded-2xl bg-gradient-to-br from-[#AF52DE] to-[#EC4899] text-white font-extrabold text-xs sm:text-base flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 shadow-lg border-2 border-white/30 active:scale-95 transition-transform px-2"
          >
            {volume === 0 ? (
              <VolumeX className="w-6 h-6 shrink-0" />
            ) : volume <= 50 ? (
              <Volume1 className="w-6 h-6 shrink-0" />
            ) : (
              <Volume2 className="w-6 h-6 shrink-0" />
            )}
            <span>{volume === 0 ? 'Muted' : `Vol ${volume}%`}</span>
          </button>

          <button
            type="button"
            onClick={handleNextCartoon}
            data-testid="kids-player-next-btn"
            className="min-h-[58px] rounded-2xl bg-gradient-to-br from-[#34C759] to-[#10B981] text-[#052e16] font-extrabold text-xs sm:text-base flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 shadow-lg border-2 border-white/40 active:scale-95 transition-transform px-2"
          >
            <SkipForward className="w-6 h-6 fill-current shrink-0" />
            <span>Next</span>
          </button>
        </div>

        {/* Cartoon Name in Big Letters Below */}
        <div className="text-center pt-0.5">
          <h1
            data-testid="kids-player-title"
            className="font-display text-xl sm:text-3xl font-extrabold text-white tracking-tight line-clamp-1 drop-shadow"
          >
            {movie.title}
          </h1>
          {nextCartoon && (
            <p className="text-xs sm:text-sm font-bold text-indigo-200 mt-0.5 truncate">
              Up Next: {nextCartoon.title}
            </p>
          )}
        </div>
      </footer>
    </div>
  );
};

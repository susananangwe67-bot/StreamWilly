import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Smartphone,
  Unlock,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  createInitialLandscapeState,
  isLandscapeActive,
  needsCssRotationTransform,
  reduceExitFullscreen,
  reduceLockToggle,
  reduceOrientationChange,
  reduceRotateClick,
  type LandscapeState,
} from '../utils/landscapeLogic';
import { formatTimecode } from '../utils/youtubeFilter';

declare global {
  interface Window {
    YT?: {
      Player: new (
        elementId: string,
        options: {
          videoId: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (event: { target: YTPlayerInstance }) => void;
            onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
            onError?: () => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState?: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
    AndroidInterface?: {
      setLandscape?: (enabled: boolean) => void;
    };
  }
}

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  destroy: () => void;
}

let ytApiPromise: Promise<void> | null = null;

function loadYouTubeIframeAPI(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT && window.YT.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve) => {
    const existing = document.querySelector('script[src*="youtube.com/iframe_api"]');
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prevReady) prevReady();
      resolve();
    };
    if (!existing) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      document.head.appendChild(tag);
    }
    window.setTimeout(() => resolve(), 3000);
  });

  return ytApiPromise;
}

interface YouTubePlayerFrameProps {
  youtubeId: string;
  title: string;
  posterUrl?: string;
  initialStartSeconds?: number;
  fallbackDurationSeconds?: number;
  onProgress?: (currentSeconds: number, durationSeconds: number) => void;
  onEnded?: () => void;
  onLandscapeChange?: (isLandscape: boolean) => void;
}

/**
 * YouTube IFrame Player API component with:
 * - Portrait small player with controls below video (zero ad overlays)
 * - Automatic & manual Rotate/Lock Fullscreen Landscape mode (Android Chrome + WebView)
 * - Full-screen cover fill (no black bars) with volume, timeline, 10s skip, rotate, lock, and exit controls
 */
export const YouTubePlayerFrame: React.FC<YouTubePlayerFrameProps> = ({
  youtubeId,
  title,
  posterUrl,
  initialStartSeconds = 0,
  fallbackDurationSeconds = 5400,
  onProgress,
  onEnded,
  onLandscapeChange,
}) => {
  const reactId = useId().replace(/:/g, '');
  const playerDomId = `yt-player-${reactId}`;
  const wrapperRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(initialStartSeconds);
  const [duration, setDuration] = useState(fallbackDurationSeconds);
  const [volume, setVolume] = useState(85);
  const [muted, setMuted] = useState(false);
  const [embedUnavailable, setEmbedUnavailable] = useState(false);

  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 390,
    height: typeof window !== 'undefined' ? window.innerHeight : 844,
  }));

  const [landscapeState, setLandscapeState] = useState<LandscapeState>(() =>
    createInitialLandscapeState(
      typeof window !== 'undefined' ? window.innerWidth : 390,
      typeof window !== 'undefined' ? window.innerHeight : 844
    )
  );

  const [controlsVisible, setControlsVisible] = useState(true);

  const onProgressRef = useRef(onProgress);
  const onEndedRef = useRef(onEnded);
  const onLandscapeChangeRef = useRef(onLandscapeChange);
  onProgressRef.current = onProgress;
  onEndedRef.current = onEnded;
  onLandscapeChangeRef.current = onLandscapeChange;

  const landscapeActive = isLandscapeActive(landscapeState);
  const cssRotateActive = needsCssRotationTransform(
    landscapeState,
    viewport.width,
    viewport.height
  );

  // Sync orientation changes & resize events (Android Chrome, WebView, Mobile Emulators)
  useEffect(() => {
    const syncViewport = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      setViewport({ width: w, height: h });
      setLandscapeState((prev) => reduceOrientationChange(prev, w, h));
    };

    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    const orientationObj = window.screen?.orientation;
    orientationObj?.addEventListener?.('change', syncViewport);

    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
      orientationObj?.removeEventListener?.('change', syncViewport);
    };
  }, []);

  // Notify parent views & lock body scroll while in fullscreen landscape
  useEffect(() => {
    onLandscapeChangeRef.current?.(landscapeActive);
    if (landscapeActive) {
      document.body.dataset.landscape = 'true';
      document.body.style.overflow = 'hidden';
      setControlsVisible(true);
    } else {
      delete document.body.dataset.landscape;
      document.body.style.overflow = '';
    }
    return () => {
      delete document.body.dataset.landscape;
      document.body.style.overflow = '';
    };
  }, [landscapeActive]);

  // Cleanup orientation lock on unmount
  useEffect(() => {
    return () => {
      onLandscapeChangeRef.current?.(false);
      try {
        window.screen?.orientation?.unlock?.();
      } catch {
        // ignore unsupported unlock
      }
      window.AndroidInterface?.setLandscape?.(false);
    };
  }, []);

  // Initialize YouTube IFrame Player API
  useEffect(() => {
    let active = true;
    setEmbedUnavailable(false);
    setCurrentTime(initialStartSeconds);
    setDuration(fallbackDurationSeconds);

    loadYouTubeIframeAPI().then(() => {
      if (!active || !window.YT || !window.YT.Player) {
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

      playerRef.current = new window.YT.Player(playerDomId, {
        videoId: youtubeId,
        playerVars: {
          autoplay: 1,
          playsinline: 1,
          rel: 0,
          modestbranding: 1,
          controls: 1,
          fs: 0,
          start: Math.floor(initialStartSeconds),
        },
        events: {
          onReady: (ev) => {
            if (!active) return;
            const dur = ev.target.getDuration();
            if (dur > 0) setDuration(dur);
            try {
              ev.target.setVolume(volume);
            } catch {
              // ignore
            }
          },
          onStateChange: (ev) => {
            if (!active) return;
            if (ev.data === 1) {
              setIsPlaying(true);
            } else if (ev.data === 2) {
              setIsPlaying(false);
            } else if (ev.data === 0) {
              setIsPlaying(false);
              onEndedRef.current?.();
            }
          },
          onError: () => {
            if (active) setEmbedUnavailable(true);
          },
        },
      });
    });

    const interval = window.setInterval(() => {
      const p = playerRef.current;
      if (!p || typeof p.getCurrentTime !== 'function') return;
      try {
        const cur = p.getCurrentTime() || 0;
        const dur = p.getDuration() || fallbackDurationSeconds;
        setCurrentTime(cur);
        if (dur > 0) setDuration(dur);
        onProgressRef.current?.(cur, dur);
      } catch {
        // player not ready
      }
    }, 1000);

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
    };
  }, [youtubeId, initialStartSeconds, fallbackDurationSeconds, playerDomId]);

  const tryNativeOrientationLock = async (enable: boolean) => {
    window.AndroidInterface?.setLandscape?.(enable);

    if (enable) {
      try {
        const el = wrapperRef.current;
        if (el && !document.fullscreenElement && el.requestFullscreen) {
          await el.requestFullscreen();
        }
      } catch {
        // WebView / iOS / automated browser fallback handles via CSS rotation
      }

      try {
        const orient = window.screen?.orientation as unknown as {
          lock?: (mode: string) => Promise<void>;
        };
        if (orient && typeof orient.lock === 'function') {
          await orient.lock('landscape');
        }
      } catch {
        // Fallback CSS rotation already covers auto-rotate OFF and WebView
      }
    } else {
      try {
        window.screen?.orientation?.unlock?.();
      } catch {
        // ignore
      }
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
    }
  };

  const handleRotateClick = () => {
    const next = reduceRotateClick(landscapeState);
    setLandscapeState(next);
    const willBeLandscape = isLandscapeActive(next);
    void tryNativeOrientationLock(willBeLandscape);
  };

  const handleLockToggle = () => {
    const next = reduceLockToggle(landscapeState);
    setLandscapeState(next);
    void tryNativeOrientationLock(isLandscapeActive(next));
  };

  const handleExitFullscreen = () => {
    const next = reduceExitFullscreen(landscapeState);
    setLandscapeState(next);
    void tryNativeOrientationLock(false);
  };

  const handleFullscreenButton = () => {
    if (landscapeActive) {
      handleExitFullscreen();
    } else {
      handleRotateClick();
    }
  };

  const handleTogglePlay = () => {
    const p = playerRef.current;
    if (p && typeof p.playVideo === 'function') {
      if (isPlaying) {
        p.pauseVideo();
        setIsPlaying(false);
      } else {
        p.playVideo();
        setIsPlaying(true);
      }
    } else {
      setIsPlaying((prev) => !prev);
    }
  };

  const handleSeekBy = (delta: number) => {
    const nextTime = Math.max(0, Math.min(duration, currentTime + delta));
    setCurrentTime(nextTime);
    const p = playerRef.current;
    if (p && typeof p.seekTo === 'function') {
      p.seekTo(nextTime, true);
    }
    onProgressRef.current?.(nextTime, duration);
  };

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextTime = Number(e.target.value);
    setCurrentTime(nextTime);
    const p = playerRef.current;
    if (p && typeof p.seekTo === 'function') {
      p.seekTo(nextTime, true);
    }
    onProgressRef.current?.(nextTime, duration);
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextVol = Number(e.target.value);
    setVolume(nextVol);
    setMuted(nextVol === 0);
    const p = playerRef.current;
    if (p && typeof p.setVolume === 'function') {
      if (nextVol === 0) {
        p.mute();
      } else {
        p.unMute();
        p.setVolume(nextVol);
      }
    }
  };

  const handleToggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    const p = playerRef.current;
    if (p) {
      if (nextMuted) {
        p.mute?.();
      } else {
        p.unMute?.();
        p.setVolume?.(volume > 0 ? volume : 80);
      }
    }
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  // Compute exact 16:9 cover geometry in landscape so there are zero black bars
  const landscapeWidth = Math.max(viewport.width, viewport.height);
  const landscapeHeight = Math.min(viewport.width, viewport.height);
  const coverVideoWidth = Math.max(landscapeWidth, landscapeHeight * (16 / 9));
  const coverVideoHeight = Math.max(landscapeHeight, landscapeWidth * (9 / 16));

  // Unified single-tree return so rotating between portrait and landscape NEVER unmounts the YouTube iframe
  return (
    <div
      ref={wrapperRef}
      data-testid={landscapeActive ? 'landscape-player-root' : 'portrait-player-root'}
      data-css-rotated={landscapeActive && cssRotateActive ? 'true' : 'false'}
      data-rotation-locked={landscapeState.rotationLocked ? 'true' : 'false'}
      onClick={landscapeActive ? () => setControlsVisible((v) => !v) : undefined}
      style={
        landscapeActive
          ? {
              position: 'fixed',
              inset: 0,
              width: '100vw',
              height: '100dvh',
              zIndex: 100,
            }
          : undefined
      }
      className={
        landscapeActive
          ? 'bg-black overflow-hidden select-none'
          : 'w-full bg-black'
      }
    >
      {/* Inner Stage: Portrait 16:9 OR Landscape Full-Bleed (rotates 90deg if device stayed portrait) */}
      <div
        style={
          landscapeActive && cssRotateActive
            ? {
                position: 'absolute',
                top: '50%',
                left: '50%',
                width: `${viewport.height}px`,
                height: `${viewport.width}px`,
                transform: 'translate(-50%, -50%) rotate(90deg)',
              }
            : undefined
        }
        className={
          landscapeActive
            ? cssRotateActive
              ? 'overflow-hidden bg-black'
              : 'relative w-full h-full overflow-hidden bg-black'
            : 'relative w-full aspect-video bg-black overflow-hidden'
        }
      >
        {posterUrl && (
          <img
            src={posterUrl}
            alt={title}
            referrerPolicy="no-referrer"
            style={{ objectFit: 'cover' }}
            className={`absolute inset-0 w-full h-full object-cover pointer-events-none ${
              landscapeActive ? 'opacity-55' : 'opacity-50'
            }`}
          />
        )}

        <div
          style={
            landscapeActive
              ? {
                  width: `${coverVideoWidth}px`,
                  height: `${coverVideoHeight}px`,
                  objectFit: 'cover',
                }
              : undefined
          }
          className={
            landscapeActive
              ? 'absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10'
              : 'relative z-10 w-full h-full'
          }
        >
          <div
            id={playerDomId}
            style={{ objectFit: 'cover' }}
            className="w-full h-full object-cover"
            title={title}
          />
        </div>

        {embedUnavailable && (
          <div className="absolute inset-0 z-20 bg-neutral-950/95 flex flex-col items-center justify-center p-4 text-center">
            <p className="text-sm font-semibold text-white">
              YouTube playback unavailable for this video ID
            </p>
            <p className="text-xs text-neutral-400 mt-1">Video ID: {youtubeId}</p>
          </div>
        )}

        {/* Landscape Top Action Controls: Lock Rotation, Rotate, Exit Fullscreen */}
        {landscapeActive && controlsVisible && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute top-0 inset-x-0 z-30 p-3 flex items-center justify-between bg-gradient-to-b from-black/80 via-black/40 to-transparent"
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleLockToggle}
                aria-label={
                  landscapeState.rotationLocked
                    ? 'Unlock rotation'
                    : 'Lock rotation'
                }
                aria-pressed={landscapeState.rotationLocked}
                className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  landscapeState.rotationLocked
                    ? 'bg-[#E50914] text-white'
                    : 'bg-black/60 hover:bg-black/80 border border-white/20 text-white'
                }`}
              >
                {landscapeState.rotationLocked ? (
                  <Lock className="w-4 h-4" />
                ) : (
                  <Unlock className="w-4 h-4" />
                )}
                <span>{landscapeState.rotationLocked ? 'Locked' : 'Lock'}</span>
              </button>

              <button
                type="button"
                onClick={handleRotateClick}
                aria-label="Rotate screen"
                className="min-h-[40px] px-3 rounded-xl bg-black/60 hover:bg-black/80 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Smartphone className="w-4 h-4" />
                <span>Rotate</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleExitFullscreen}
              aria-label="Exit fullscreen"
              className="min-h-[40px] px-3 rounded-xl bg-black/60 hover:bg-black/80 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Minimize2 className="w-4 h-4" />
              <span>Exit Fullscreen</span>
            </button>
          </div>
        )}

        {/* Landscape Bottom Controls: Timeline, Play/Pause, +/-10s, Volume Slider, Fullscreen Exit */}
        {landscapeActive && controlsVisible && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-0 inset-x-0 z-30 px-4 pt-6 pb-3 bg-gradient-to-t from-black/90 via-black/65 to-transparent space-y-2.5"
          >
            {/* Timeline Slider */}
            <div className="flex items-center gap-2.5">
              <span className="text-[11px] text-neutral-200 font-mono-tabular">
                {formatTimecode(currentTime)}
              </span>
              <input
                type="range"
                aria-label="Seek video timeline"
                min={0}
                max={Math.max(1, Math.floor(duration))}
                value={Math.floor(currentTime)}
                onChange={handleScrub}
                className="flex-1 h-1.5 accent-[#E50914] bg-white/25 rounded-full cursor-pointer"
                style={{
                  background: `linear-gradient(to right, #E50914 ${progressPct}%, rgba(255,255,255,0.25) ${progressPct}%)`,
                }}
              />
              <span className="text-[11px] text-neutral-200 font-mono-tabular">
                {formatTimecode(duration)}
              </span>
            </div>

            {/* Transport + Volume + Exit Row */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSeekBy(-10)}
                  aria-label="Back 10 seconds"
                  className="min-h-[40px] px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>10s</span>
                </button>

                <button
                  type="button"
                  onClick={handleTogglePlay}
                  aria-label={isPlaying ? 'Pause video' : 'Play video'}
                  className="w-11 h-11 rounded-full bg-[#E50914] hover:bg-[#c80812] text-white flex items-center justify-center shrink-0"
                >
                  {isPlaying ? (
                    <Pause className="w-5 h-5" />
                  ) : (
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => handleSeekBy(10)}
                  aria-label="Forward 10 seconds"
                  className="min-h-[40px] px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap"
                >
                  <span>10s</span>
                  <RotateCw className="w-4 h-4" />
                </button>
              </div>

              {/* Volume Slider + Full screen exit */}
              <div className="flex items-center gap-2 min-w-[110px] max-w-[180px] flex-1 justify-end">
                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                  className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-white/15 flex items-center justify-center text-white shrink-0"
                >
                  {muted || volume === 0 ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>
                <input
                  type="range"
                  aria-label="Volume slider"
                  min={0}
                  max={100}
                  value={muted ? 0 : volume}
                  onChange={handleVolumeChange}
                  className="w-20 sm:w-28 h-1.5 accent-[#E50914] bg-white/25 rounded-full cursor-pointer"
                />
                <button
                  type="button"
                  onClick={handleExitFullscreen}
                  aria-label="Full screen exit"
                  className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-white/15 flex items-center justify-center text-white shrink-0"
                >
                  <Minimize2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Portrait Controls sit BELOW the YouTube iframe (hidden in landscape mode) */}
      {!landscapeActive && (
        <div className="px-4 py-3 bg-[#0A0A0A] border-b border-white/10">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-[11px] text-neutral-400 font-mono-tabular">
              {formatTimecode(currentTime)}
            </span>
            <div className="relative flex-1 flex items-center">
              <input
                type="range"
                aria-label="Seek video timeline"
                min={0}
                max={Math.max(1, Math.floor(duration))}
                value={Math.floor(currentTime)}
                onChange={handleScrub}
                className="w-full h-1.5 accent-[#E50914] bg-white/20 rounded-full cursor-pointer"
                style={{
                  background: `linear-gradient(to right, #E50914 ${progressPct}%, rgba(255,255,255,0.2) ${progressPct}%)`,
                }}
              />
            </div>
            <span className="text-[11px] text-neutral-400 font-mono-tabular">
              {formatTimecode(duration)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleSeekBy(-10)}
                aria-label="Back 10 seconds"
                className="min-h-[44px] px-2.5 rounded-xl hover:bg-white/10 text-neutral-200 inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>10s</span>
              </button>

              <button
                type="button"
                onClick={handleTogglePlay}
                aria-label={isPlaying ? 'Pause video' : 'Play video'}
                className="w-11 h-11 rounded-full bg-white/15 hover:bg-[#E50914] text-white flex items-center justify-center transition-colors shrink-0"
              >
                {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
              </button>

              <button
                type="button"
                onClick={() => handleSeekBy(10)}
                aria-label="Forward 10 seconds"
                className="min-h-[44px] px-2.5 rounded-xl hover:bg-white/10 text-neutral-200 inline-flex items-center gap-1 text-xs font-semibold whitespace-nowrap transition-colors"
              >
                <span>10s</span>
                <RotateCw className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleRotateClick}
                aria-label="Rotate to landscape"
                className="min-h-[44px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap transition-colors"
              >
                <Smartphone className="w-4 h-4" />
                <span>Rotate</span>
              </button>

              <button
                type="button"
                onClick={handleFullscreenButton}
                aria-label="Toggle fullscreen"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Smartphone,
  Sun,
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
import {
  AUTO_HIDE_CONTROLS_MS,
  DEFAULT_BRIGHTNESS,
  applyVerticalSwipeGesture,
  computeVerticalSwipeUpDelta,
  evaluateDoubleTapSeek,
  mapPointerToStageCoords,
  type ScreenSide,
} from '../utils/playerGestures';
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
 * 100% YouTube / VidMate-style Video Player:
 * - Zero ad overlays on top of video
 * - Portrait mode: clean video + timeline/transport/Rotate/Fullscreen controls below
 * - Fullscreen Landscape mode: 100vw x 100dvh object-cover fill (zero black bars)
 *   - Controls auto-hide after 3 seconds leaving ONLY the video; tap screen to toggle
 *   - Swipe UP/DOWN on RIGHT half = Volume (0-100%)
 *   - Swipe UP/DOWN on LEFT half = Brightness (30-130%)
 *   - Double-tap RIGHT half = Forward +10s; Double-tap LEFT half = Back -10s
 *   - Works on Android Chrome & WebView even when system auto-rotate is OFF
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
  const stageRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(initialStartSeconds);
  const [duration, setDuration] = useState(fallbackDurationSeconds);
  const [volume, setVolume] = useState(85);
  const [muted, setMuted] = useState(false);
  const [brightness, setBrightness] = useState(DEFAULT_BRIGHTNESS);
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
  const [gestureHud, setGestureHud] = useState<{
    kind: 'brightness' | 'volume';
    value: number;
  } | null>(null);
  const [doubleTapFeedback, setDoubleTapFeedback] = useState<{
    side: ScreenSide;
    delta: -10 | 10;
  } | null>(null);

  const hideTimerRef = useRef<number | null>(null);
  const tapTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ time: number; side: ScreenSide } | null>(null);
  const pointerGestureRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    side: ScreenSide;
    startBrightness: number;
    startVolume: number;
    stageHeight: number;
    moved: boolean;
  } | null>(null);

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

  const scheduleAutoHide = useCallback(() => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (!landscapeActive) return;
    hideTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, AUTO_HIDE_CONTROLS_MS);
  }, [landscapeActive]);

  const revealControlsTemporarily = useCallback(() => {
    setControlsVisible(true);
    scheduleAutoHide();
  }, [scheduleAutoHide]);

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

  // Notify parent views & manage 3s auto-hide + body lock when in landscape
  useEffect(() => {
    onLandscapeChangeRef.current?.(landscapeActive);
    if (landscapeActive) {
      document.body.dataset.landscape = 'true';
      document.body.style.overflow = 'hidden';
      setControlsVisible(true);
      scheduleAutoHide();
    } else {
      delete document.body.dataset.landscape;
      document.body.style.overflow = '';
      if (hideTimerRef.current) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      setGestureHud(null);
      setDoubleTapFeedback(null);
    }
    return () => {
      delete document.body.dataset.landscape;
      document.body.style.overflow = '';
      if (hideTimerRef.current) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
    };
  }, [landscapeActive, scheduleAutoHide]);

  // Cleanup orientation lock & timers on unmount
  useEffect(() => {
    return () => {
      onLandscapeChangeRef.current?.(false);
      if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      try {
        window.screen?.orientation?.unlock?.();
      } catch {
        // ignore unsupported unlock
      }
      window.AndroidInterface?.setLandscape?.(false);
    };
  }, []);

  // Initialize YouTube IFrame Player API with clean YouTube-controlled UI (controls: 0 so gestures work reliably)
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
          controls: 0,
          iv_load_policy: 3,
          disablekb: 1,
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
        // Fallback CSS rotation covers Android WebView / automated browser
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
    revealControlsTemporarily();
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
    if (landscapeActive) revealControlsTemporarily();
  };

  const handleSeekBy = (delta: number) => {
    const nextTime = Math.max(0, Math.min(duration, currentTime + delta));
    setCurrentTime(nextTime);
    const p = playerRef.current;
    if (p && typeof p.seekTo === 'function') {
      p.seekTo(nextTime, true);
    }
    onProgressRef.current?.(nextTime, duration);
    if (landscapeActive) revealControlsTemporarily();
  };

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextTime = Number(e.target.value);
    setCurrentTime(nextTime);
    const p = playerRef.current;
    if (p && typeof p.seekTo === 'function') {
      p.seekTo(nextTime, true);
    }
    onProgressRef.current?.(nextTime, duration);
    if (landscapeActive) revealControlsTemporarily();
  };

  const applyVolumeValue = (nextVol: number) => {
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

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    applyVolumeValue(Number(e.target.value));
    if (landscapeActive) revealControlsTemporarily();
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
    if (landscapeActive) revealControlsTemporarily();
  };

  // VidMate / YouTube Landscape Gesture Handlers
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!landscapeActive) return;
    const rectEl = wrapperRef.current?.getBoundingClientRect();
    if (!rectEl) return;

    const mapped = mapPointerToStageCoords({
      clientX: e.clientX,
      clientY: e.clientY,
      rect: {
        left: rectEl.left,
        top: rectEl.top,
        width: rectEl.width,
        height: rectEl.height,
      },
      cssRotated: cssRotateActive,
    });

    const stageH = cssRotateActive ? rectEl.width : rectEl.height;

    pointerGestureRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      side: mapped.side,
      startBrightness: brightness,
      startVolume: muted ? 0 : volume,
      stageHeight: Math.max(200, stageH),
      moved: false,
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore unsupported capture
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const gesture = pointerGestureRef.current;
    if (!landscapeActive || !gesture || gesture.pointerId !== e.pointerId) return;

    const swipeUpPx = computeVerticalSwipeUpDelta({
      deltaClientX: e.clientX - gesture.startClientX,
      deltaClientY: e.clientY - gesture.startClientY,
      cssRotated: cssRotateActive,
    });

    if (!gesture.moved && Math.abs(swipeUpPx) < 12) return;
    gesture.moved = true;

    const result = applyVerticalSwipeGesture({
      side: gesture.side,
      swipeUpPixels: swipeUpPx,
      startBrightness: gesture.startBrightness,
      startVolume: gesture.startVolume,
      stageHeight: gesture.stageHeight,
    });

    if (result.target === 'brightness') {
      setBrightness(result.nextBrightness);
      setGestureHud({ kind: 'brightness', value: result.nextBrightness });
    } else {
      applyVolumeValue(result.nextVolume);
      setGestureHud({ kind: 'volume', value: result.nextVolume });
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const gesture = pointerGestureRef.current;
    pointerGestureRef.current = null;
    if (!landscapeActive || !gesture || gesture.pointerId !== e.pointerId) return;

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (gesture.moved) {
      window.setTimeout(() => setGestureHud(null), 900);
      return;
    }

    // Single tap vs Double tap detection
    const now = Date.now();
    const prevTap = lastTapRef.current;
    if (prevTap && prevTap.side === gesture.side && now - prevTap.time < 280) {
      lastTapRef.current = null;
      if (tapTimerRef.current) {
        window.clearTimeout(tapTimerRef.current);
        tapTimerRef.current = null;
      }
      const delta = evaluateDoubleTapSeek(gesture.side);
      handleSeekBy(delta);
      setDoubleTapFeedback({ side: gesture.side, delta });
      window.setTimeout(() => setDoubleTapFeedback(null), 750);
      return;
    }

    lastTapRef.current = { time: now, side: gesture.side };
    if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current);
    tapTimerRef.current = window.setTimeout(() => {
      setControlsVisible((visible) => {
        const next = !visible;
        if (next) {
          scheduleAutoHide();
        } else if (hideTimerRef.current) {
          window.clearTimeout(hideTimerRef.current);
          hideTimerRef.current = null;
        }
        return next;
      });
    }, 240);
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  // Compute exact 16:9 cover geometry in landscape so there are zero black bars
  const landscapeWidth = Math.max(viewport.width, viewport.height);
  const landscapeHeight = Math.min(viewport.width, viewport.height);
  const coverVideoWidth = Math.max(landscapeWidth, landscapeHeight * (16 / 9));
  const coverVideoHeight = Math.max(landscapeHeight, landscapeWidth * (9 / 16));

  return (
    <div
      ref={wrapperRef}
      data-testid={landscapeActive ? 'landscape-player-root' : 'portrait-player-root'}
      data-css-rotated={landscapeActive && cssRotateActive ? 'true' : 'false'}
      data-rotation-locked={landscapeState.rotationLocked ? 'true' : 'false'}
      data-controls-visible={controlsVisible ? 'true' : 'false'}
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
        ref={stageRef}
        style={{
          filter: `brightness(${brightness}%)`,
          ...(landscapeActive && cssRotateActive
            ? {
                position: 'absolute',
                top: '50%',
                left: '50%',
                width: `${viewport.height}px`,
                height: `${viewport.width}px`,
                transform: 'translate(-50%, -50%) rotate(90deg)',
              }
            : {}),
        }}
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

        {/* Portrait tap-to-play/pause invisible shield so custom controls below manage playback cleanly */}
        {!landscapeActive && (
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label={isPlaying ? 'Pause video' : 'Play video'}
            className="absolute inset-0 z-[15] bg-transparent cursor-pointer"
          />
        )}

        {/* Landscape Gesture Capture Overlay (Swipe Left=Brightness, Right=Volume, Double-tap -10/+10, Tap=Toggle Controls) */}
        {landscapeActive && (
          <div
            data-testid="landscape-gesture-layer"
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerUp}
            onPointerCancel={() => {
              pointerGestureRef.current = null;
              setGestureHud(null);
            }}
            className="absolute inset-0 z-20 touch-none select-none bg-transparent"
          />
        )}

        {/* Landscape Swipe Brightness / Volume HUD */}
        {landscapeActive && gestureHud && (
          <div
            role="status"
            data-testid="gesture-hud"
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 px-4 py-3 rounded-2xl bg-black/80 border border-white/20 backdrop-blur-md flex items-center gap-3 pointer-events-none"
          >
            {gestureHud.kind === 'brightness' ? (
              <Sun className="w-5 h-5 text-amber-400 shrink-0" />
            ) : gestureHud.value === 0 ? (
              <VolumeX className="w-5 h-5 text-[#E50914] shrink-0" />
            ) : (
              <Volume2 className="w-5 h-5 text-white shrink-0" />
            )}
            <div className="w-28 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-bold text-white">
                <span>
                  {gestureHud.kind === 'brightness' ? 'Brightness' : 'Volume'}
                </span>
                <span className="tabular-nums">{gestureHud.value}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/20 overflow-hidden">
                <div
                  className="h-full bg-[#E50914] transition-all"
                  style={{
                    width: `${
                      gestureHud.kind === 'brightness'
                        ? Math.min(100, Math.max(0, ((gestureHud.value - 30) / 100) * 100))
                        : gestureHud.value
                    }%`,
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Double-Tap Seek Feedback (-10s Left / +10s Right) */}
        {landscapeActive && doubleTapFeedback && (
          <div
            data-testid="double-tap-feedback"
            className={`absolute top-1/2 -translate-y-1/2 z-30 px-4 py-2.5 rounded-full bg-black/75 border border-white/20 text-white text-sm font-bold flex items-center gap-1.5 pointer-events-none ${
              doubleTapFeedback.side === 'left' ? 'left-10' : 'right-10'
            }`}
          >
            {doubleTapFeedback.delta === -10 ? (
              <>
                <RotateCcw className="w-4 h-4" />
                <span>-10s</span>
              </>
            ) : (
              <>
                <span>+10s</span>
                <RotateCw className="w-4 h-4" />
              </>
            )}
          </div>
        )}

        {embedUnavailable && (
          <div className="absolute inset-0 z-10 pointer-events-none bg-neutral-950/95 flex flex-col items-center justify-center p-4 text-center">
            <p className="text-sm font-semibold text-white">
              YouTube playback unavailable for this video ID
            </p>
            <p className="text-xs text-neutral-400 mt-1">Video ID: {youtubeId}</p>
          </div>
        )}

        {/* Landscape Top Action Controls: Lock Rotation, Rotate, Exit Fullscreen (Auto-hides after 3s) */}
        {landscapeActive && controlsVisible && (
          <div
            data-testid="landscape-controls-overlay"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              scheduleAutoHide();
            }}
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

        {/* Landscape Bottom Controls: Timeline, Play/Pause, +/-10s, Volume Slider, Fullscreen Exit (Auto-hides after 3s) */}
        {landscapeActive && controlsVisible && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              scheduleAutoHide();
            }}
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

      {/* Portrait Controls BELOW the YouTube iframe (hidden in landscape mode) */}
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

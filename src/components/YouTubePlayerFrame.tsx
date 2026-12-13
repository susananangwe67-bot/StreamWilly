import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  Check,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipForward,
  Subtitles,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  createInitialLandscapeState,
  isLandscapeActive,
  needsCssRotationTransform,
  reduceExitFullscreen,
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
import {
  SUBTITLE_SHORT_CODE,
  getActiveParsedCue,
  loadSubtitlePreference,
  parseSrtOrVtt,
  saveSubtitlePreference,
  type SubtitleLanguage,
} from '../utils/subtitles';
import { formatTimecode } from '../utils/youtubeFilter';
import { getFallbackPosterForCategory } from '../utils/posterFallback';
import {
  computeBrightnessOverlayOpacity,
  getSystemBrightness,
  getSystemVolume,
  setSystemBrightness,
  setSystemVolume,
} from '../utils/deviceMediaControls';
import { buildVimeoEmbedUrl, extractVimeoVideoId } from '../utils/sourceCredit';
import {
  PRIVACY_EMBED_HOST,
  loadYouTubeIframeAPI,
  type YTPlayerInstance,
} from '../utils/ytApiLoader';

import type {
  MovieSubtitleTrack,
  PlaybackSpeedRate,
  SkipJumpSeconds,
} from '../types/streamwilly';

interface YouTubePlayerFrameProps {
  youtubeId: string;
  videoType?: 'upload' | 'youtube';
  videoUrl?: string;
  title: string;
  posterUrl?: string;
  subtitleKey?: string;
  subtitles?: MovieSubtitleTrack[];
  initialStartSeconds?: number;
  fallbackDurationSeconds?: number;
  skipSeconds?: SkipJumpSeconds;
  initialPlaybackRate?: PlaybackSpeedRate;
  autoSubtitles?: boolean;
  replayLabel?: string;
  nextLabel?: string;
  onBackToBrowse?: () => void;
  onNextItem?: () => void;
  onProgress?: (currentSeconds: number, durationSeconds: number) => void;
  onEnded?: () => void;
  onLandscapeChange?: (isLandscape: boolean) => void;
}

/**
 * Custom StreamWilly Player:
 * - Source A (Priority #1): Admin-uploaded MP4/WebM via <video> with zero browser chrome
 * - Source B (Fallback #2): Hidden YouTube/TMDB trailer stream with zero YouTube branding
 * - Minimal UI: Play/Pause, Small StreamWilly Logo, CC / Subtitles, Landscape Icon [ ], Progress Bar
 * - Auto-hides controls after 3s of no touch; tap once to show/hide
 * - Swipe Right Up/Down = Volume, Swipe Left Up/Down = Brightness
 * - Double-tap Right = +10s, Double-tap Left = -10s
 * - Landscape Icon rotates to fullscreen landscape and hides all other UI
 * - Custom End Screen: ONLY Replay / Replay Trailer & Next / Play Full Movie
 */
export const YouTubePlayerFrame: React.FC<YouTubePlayerFrameProps> = ({
  youtubeId,
  videoType,
  videoUrl,
  title,
  posterUrl,
  subtitleKey,
  subtitles = [],
  initialStartSeconds = 0,
  fallbackDurationSeconds = 5400,
  skipSeconds = 10,
  initialPlaybackRate = 1,
  autoSubtitles = false,
  replayLabel = 'Replay',
  nextLabel = 'Next Movie',
  onBackToBrowse,
  onNextItem,
  onProgress,
  onEnded,
  onLandscapeChange,
}) => {
  const reactId = useId().replace(/:/g, '');
  const playerDomId = `sw-player-${reactId}`;
  const wrapperRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const ytMountRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);

  const vimeoId = extractVimeoVideoId(videoUrl);
  const useDirectVideo =
    !vimeoId &&
    ((videoType === 'upload' && Boolean(videoUrl)) ||
      (Boolean(videoUrl) && !youtubeId));

  const [playerReady, setPlayerReady] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasEnded, setHasEnded] = useState(false);
  const [currentTime, setCurrentTime] = useState(initialStartSeconds);
  const [duration, setDuration] = useState(fallbackDurationSeconds);
  const [volume, setVolume] = useState(85);
  const [muted, setMuted] = useState(false);
  const [brightness, setBrightness] = useState(DEFAULT_BRIGHTNESS);
  const [autoBrightness, setAutoBrightness] = useState(false);
  const lastNonZeroVolumeRef = useRef(85);
  const originalSystemBrightnessRef = useRef<number | null>(null);
  const [embedUnavailable, setEmbedUnavailable] = useState(false);
  const [useDirectIframeFallback, setUseDirectIframeFallback] = useState(false);
  const [iframeEmbedHost, setIframeEmbedHost] = useState(PRIVACY_EMBED_HOST);
  const [posterFailed, setPosterFailed] = useState(false);

  // Capture & restore original device brightness on exit; sync initial system volume
  useEffect(() => {
    let active = true;
    void getSystemBrightness().then((orig) => {
      if (active && orig !== null) {
        originalSystemBrightnessRef.current = orig;
      }
    });
    void getSystemVolume().then((sysVol) => {
      if (active && sysVol !== null) {
        setVolume(sysVol);
        setMuted(sysVol === 0);
        if (sysVol > 0) lastNonZeroVolumeRef.current = sysVol;
      }
    });

    const handleHardwareKeys = (e: KeyboardEvent) => {
      if (e.key === 'AudioVolumeUp') {
        setVolume((prev) => {
          const next = Math.min(100, prev + 5);
          if (next > 0) lastNonZeroVolumeRef.current = next;
          setMuted(false);
          setSystemVolume(next);
          if (videoElRef.current) {
            videoElRef.current.muted = false;
            videoElRef.current.volume = next / 100;
          }
          playerRef.current?.unMute?.();
          playerRef.current?.setVolume?.(next);
          setGestureHud({ kind: 'volume', value: next });
          window.setTimeout(() => setGestureHud(null), 900);
          return next;
        });
      } else if (e.key === 'AudioVolumeDown') {
        setVolume((prev) => {
          const next = Math.max(0, prev - 5);
          if (next > 0) lastNonZeroVolumeRef.current = next;
          setMuted(next === 0);
          setSystemVolume(next);
          if (videoElRef.current) {
            videoElRef.current.muted = next === 0;
            videoElRef.current.volume = next / 100;
          }
          if (next === 0) {
            playerRef.current?.mute?.();
          } else {
            playerRef.current?.unMute?.();
            playerRef.current?.setVolume?.(next);
          }
          setGestureHud({ kind: 'volume', value: next });
          window.setTimeout(() => setGestureHud(null), 900);
          return next;
        });
      } else if (e.key === 'AudioVolumeMute') {
        setMuted((prevMuted) => {
          const nextMuted = !prevMuted;
          const targetVol = nextMuted ? 0 : lastNonZeroVolumeRef.current || 85;
          setVolume(targetVol);
          setSystemVolume(targetVol);
          if (videoElRef.current) {
            videoElRef.current.muted = nextMuted;
            videoElRef.current.volume = targetVol / 100;
          }
          if (nextMuted) playerRef.current?.mute?.();
          else {
            playerRef.current?.unMute?.();
            playerRef.current?.setVolume?.(targetVol);
          }
          setGestureHud({ kind: 'volume', value: targetVol });
          window.setTimeout(() => setGestureHud(null), 900);
          return nextMuted;
        });
      }
    };

    window.addEventListener('keydown', handleHardwareKeys);

    return () => {
      active = false;
      window.removeEventListener('keydown', handleHardwareKeys);
      // Restore original device brightness when exiting the player
      if (originalSystemBrightnessRef.current !== null) {
        setSystemBrightness(Math.round(originalSystemBrightnessRef.current * 100));
      } else {
        setSystemBrightness('auto');
      }
    };
  }, []);

  // Two-way sync when HTML5 <video> volume changes externally
  useEffect(() => {
    const vid = videoElRef.current;
    if (!vid || !useDirectVideo) return;
    const onVolumeChange = () => {
      const next = vid.muted ? 0 : Math.round(vid.volume * 100);
      setVolume(next);
      setMuted(vid.muted || next === 0);
      if (next > 0) lastNonZeroVolumeRef.current = next;
    };
    vid.addEventListener('volumechange', onVolumeChange);
    return () => vid.removeEventListener('volumechange', onVolumeChange);
  }, [useDirectVideo, videoUrl]);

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
  const effectiveSubtitleKey = subtitleKey || title;
  const [subtitleLang, setSubtitleLang] = useState<SubtitleLanguage>(() =>
    loadSubtitlePreference(effectiveSubtitleKey)
  );
  const [showCcMenu, setShowCcMenu] = useState(false);
  const [gestureHud, setGestureHud] = useState<{
    kind: 'brightness' | 'volume';
    value: number;
  } | null>(null);
  const [doubleTapFeedback, setDoubleTapFeedback] = useState<{
    side: ScreenSide;
    delta: number;
  } | null>(null);

  useEffect(() => {
    setSubtitleLang(loadSubtitlePreference(effectiveSubtitleKey));
    setShowCcMenu(false);
  }, [effectiveSubtitleKey]);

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

  const clearAutoHideTimer = useCallback(() => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleAutoHide = useCallback(() => {
    clearAutoHideTimer();
    hideTimerRef.current = window.setTimeout(() => {
      setControlsVisible(false);
    }, AUTO_HIDE_CONTROLS_MS);
  }, [clearAutoHideTimer]);

  const revealControlsTemporarily = useCallback(() => {
    setControlsVisible(true);
    scheduleAutoHide();
  }, [scheduleAutoHide]);

  // Sync orientation changes & resize events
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

  // Notify parent views & lock body scroll in landscape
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
      setGestureHud(null);
      setDoubleTapFeedback(null);
    }
    return () => {
      delete document.body.dataset.landscape;
      document.body.style.overflow = '';
    };
  }, [landscapeActive, scheduleAutoHide]);

  // Start 3s auto-hide timer on initial mount as well
  useEffect(() => {
    scheduleAutoHide();
    return () => {
      onLandscapeChangeRef.current?.(false);
      if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current);
      clearAutoHideTimer();
      try {
        window.screen?.orientation?.unlock?.();
      } catch {
        // ignore unsupported unlock
      }
      window.AndroidInterface?.setLandscape?.(false);
    };
  }, [clearAutoHideTimer, scheduleAutoHide]);

  // Initialize active video source (Priority #1: Direct upload <video>, Fallback #2: hidden YT.Player)
  useEffect(() => {
    let active = true;
    setPlayerReady(false);
    setIsBuffering(true);
    setHasEnded(false);
    setEmbedUnavailable(false);
    setUseDirectIframeFallback(false);
    setIframeEmbedHost(PRIVACY_EMBED_HOST);
    setPosterFailed(false);
    setCurrentTime(initialStartSeconds);
    setDuration(fallbackDurationSeconds);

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

      const handleLoadedMetadata = () => {
        if (!active) return;
        setPlayerReady(true);
        setIsBuffering(false);
        if (Number.isFinite(vid.duration) && vid.duration > 0) {
          setDuration(vid.duration);
        }
        if (initialStartSeconds > 0 && initialStartSeconds < (vid.duration || Infinity)) {
          try {
            vid.currentTime = initialStartSeconds;
          } catch {
            // ignore
          }
        }
        vid.volume = Math.max(0, Math.min(1, volume / 100));
        vid.muted = muted;
        vid.playbackRate = initialPlaybackRate;
        vid
          .play()
          .then(() => {
            if (active) setIsPlaying(true);
          })
          .catch(() => {
            if (active) setIsPlaying(false);
          });
      };

      const handleTimeUpdate = () => {
        if (!active) return;
        const cur = vid.currentTime || 0;
        const dur = Number.isFinite(vid.duration) && vid.duration > 0 ? vid.duration : fallbackDurationSeconds;
        setDuration(dur);
        setCurrentTime(cur);
        onProgressRef.current?.(cur, dur);
      };

      const handlePlay = () => {
        if (!active) return;
        setPlayerReady(true);
        setIsBuffering(false);
        setHasEnded(false);
        setIsPlaying(true);
        scheduleAutoHide();
      };

      const handlePause = () => {
        if (!active) return;
        setIsPlaying(false);
      };

      const handleWaiting = () => {
        if (active) setIsBuffering(true);
      };

      const handleCanPlay = () => {
        if (active) {
          setPlayerReady(true);
          setIsBuffering(false);
        }
      };

      const handleEnded = () => {
        if (!active) return;
        setIsPlaying(false);
        setIsBuffering(false);
        setHasEnded(true);
        setControlsVisible(false);
        onEndedRef.current?.();
      };

      const handleError = () => {
        if (active) {
          setIsBuffering(false);
          setEmbedUnavailable(true);
        }
      };

      vid.addEventListener('loadedmetadata', handleLoadedMetadata);
      vid.addEventListener('timeupdate', handleTimeUpdate);
      vid.addEventListener('play', handlePlay);
      vid.addEventListener('pause', handlePause);
      vid.addEventListener('waiting', handleWaiting);
      vid.addEventListener('canplay', handleCanPlay);
      vid.addEventListener('ended', handleEnded);
      vid.addEventListener('error', handleError);

      return () => {
        active = false;
        vid.removeEventListener('loadedmetadata', handleLoadedMetadata);
        vid.removeEventListener('timeupdate', handleTimeUpdate);
        vid.removeEventListener('play', handlePlay);
        vid.removeEventListener('pause', handlePause);
        vid.removeEventListener('waiting', handleWaiting);
        vid.removeEventListener('canplay', handleCanPlay);
        vid.removeEventListener('ended', handleEnded);
        vid.removeEventListener('error', handleError);
      };
    }

    if (!youtubeId) {
      setIsBuffering(false);
      setEmbedUnavailable(true);
      return;
    }

    loadYouTubeIframeAPI().then(() => {
      if (!active) return;
      if (!window.YT || !window.YT.Player || !ytMountRef.current) {
        setUseDirectIframeFallback(true);
        setPlayerReady(true);
        setIsBuffering(false);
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
        videoId: youtubeId,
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
            start: Math.floor(initialStartSeconds),
          },
        events: {
          onReady: (ev) => {
            if (!active) return;
            setPlayerReady(true);
            setIsBuffering(false);
            const dur = ev.target.getDuration();
            if (dur > 0) setDuration(dur);
            try {
              ev.target.setVolume(volume);
              ev.target.setPlaybackRate?.(initialPlaybackRate);
            } catch {
              // ignore
            }
          },
          onStateChange: (ev) => {
            if (!active) return;
            if (ev.data === 1) {
              setPlayerReady(true);
              setIsBuffering(false);
              setHasEnded(false);
              setIsPlaying(true);
              scheduleAutoHide();
            } else if (ev.data === 2) {
              setIsBuffering(false);
              setIsPlaying(false);
            } else if (ev.data === 3) {
              setIsBuffering(true);
            } else if (ev.data === 0) {
              setIsPlaying(false);
              setIsBuffering(false);
              setHasEnded(true);
              setControlsVisible(false);
              // Immediately rewind & pause background player so native end-screen suggestions NEVER appear
              try {
                ev.target.seekTo(0, true);
                ev.target.pauseVideo();
              } catch {
                // ignore
              }
              onEndedRef.current?.();
            }
          },
          onError: (ev?: { data?: number }) => {
            if (!active) return;
            const errCode = ev?.data;
            if (errCode === 100 || errCode === 101 || errCode === 150) {
              setIsBuffering(false);
              setEmbedUnavailable(true);
              return;
            }
            // Retry with background privacy-enhanced iframe (pointer-events-none, controls=0, zero YouTube chrome)
            setIframeEmbedHost(PRIVACY_EMBED_HOST);
            setUseDirectIframeFallback(true);
            setPlayerReady(true);
            setIsBuffering(false);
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
        if (dur > 0) setDuration(dur);
        setCurrentTime(cur);
        onProgressRef.current?.(cur, dur);
      } catch {
        // player not ready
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
  }, [youtubeId, videoUrl, useDirectVideo, initialStartSeconds, fallbackDurationSeconds, playerDomId, scheduleAutoHide]);

  const tryNativeOrientationLock = async (enable: boolean) => {
    window.AndroidInterface?.setLandscape?.(enable);

    if (enable) {
      try {
        const el = wrapperRef.current;
        if (el && !document.fullscreenElement && el.requestFullscreen) {
          await el.requestFullscreen();
        }
      } catch {
        // Fallback CSS rotation covers Android WebView / automated browsers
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

  const handleLandscapeToggle = () => {
    if (landscapeActive) {
      const next = reduceExitFullscreen(landscapeState);
      setLandscapeState(next);
      void tryNativeOrientationLock(false);
    } else {
      const next = reduceRotateClick(landscapeState);
      setLandscapeState(next);
      void tryNativeOrientationLock(isLandscapeActive(next));
    }
    revealControlsTemporarily();
  };

  const handleTogglePlay = () => {
    if (hasEnded) {
      handleReplay();
      return;
    }
    if (useDirectVideo && videoElRef.current) {
      const vid = videoElRef.current;
      if (vid.paused) {
        vid.play().catch(() => {});
        setIsPlaying(true);
      } else {
        vid.pause();
        setIsPlaying(false);
      }
      revealControlsTemporarily();
      return;
    }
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
    revealControlsTemporarily();
  };

  const handleReplay = () => {
    setHasEnded(false);
    setCurrentTime(0);
    setIsPlaying(true);
    if (useDirectVideo && videoElRef.current) {
      try {
        videoElRef.current.currentTime = 0;
        videoElRef.current.play().catch(() => {});
      } catch {
        // ignore
      }
      revealControlsTemporarily();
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
    revealControlsTemporarily();
  };

  const handleSeekBy = (delta: number) => {
    const nextTime = Math.max(0, Math.min(duration, currentTime + delta));
    setCurrentTime(nextTime);
    if (useDirectVideo && videoElRef.current) {
      videoElRef.current.currentTime = nextTime;
    } else {
      const p = playerRef.current;
      if (p && typeof p.seekTo === 'function') {
        p.seekTo(nextTime, true);
      }
    }
    onProgressRef.current?.(nextTime, duration);
    revealControlsTemporarily();
  };

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextTime = Number(e.target.value);
    setCurrentTime(nextTime);
    if (useDirectVideo && videoElRef.current) {
      videoElRef.current.currentTime = nextTime;
    } else {
      const p = playerRef.current;
      if (p && typeof p.seekTo === 'function') {
        p.seekTo(nextTime, true);
      }
    }
    onProgressRef.current?.(nextTime, duration);
    revealControlsTemporarily();
  };

  const applyVolumeValue = (nextVolRaw: number) => {
    const nextVol = Math.max(0, Math.min(100, Math.round(nextVolRaw)));
    setVolume(nextVol);
    setMuted(nextVol === 0);
    if (nextVol > 0) lastNonZeroVolumeRef.current = nextVol;
    setSystemVolume(nextVol);
    if (useDirectVideo && videoElRef.current) {
      videoElRef.current.muted = nextVol === 0;
      videoElRef.current.volume = nextVol / 100;
      return;
    }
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
    if (muted || volume === 0) {
      applyVolumeValue(lastNonZeroVolumeRef.current || 85);
    } else {
      lastNonZeroVolumeRef.current = volume;
      applyVolumeValue(0);
    }
    revealControlsTemporarily();
  };

  const applyBrightnessValue = (nextValRaw: number) => {
    const nextVal = Math.max(0, Math.min(100, Math.round(nextValRaw)));
    setAutoBrightness(false);
    setBrightness(nextVal);
    setSystemBrightness(nextVal);
  };

  const handleToggleAutoBrightness = () => {
    setAutoBrightness((prev) => {
      const next = !prev;
      if (next) {
        setSystemBrightness('auto');
        setBrightness(100);
      } else {
        setSystemBrightness(brightness);
      }
      return next;
    });
    revealControlsTemporarily();
  };

  // Portrait & Landscape Touch/Pointer Gesture Handlers
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (hasEnded || embedUnavailable) return;
    const rectEl = (
      landscapeActive ? wrapperRef.current : stageRef.current
    )?.getBoundingClientRect();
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
      cssRotated: landscapeActive && cssRotateActive,
    });

    const stageH = landscapeActive && cssRotateActive ? rectEl.width : rectEl.height;

    pointerGestureRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      side: mapped.side,
      startBrightness: brightness,
      startVolume: muted ? 0 : volume,
      stageHeight: Math.max(160, stageH),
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
    if (!gesture || gesture.pointerId !== e.pointerId) return;

    const swipeUpPx = computeVerticalSwipeUpDelta({
      deltaClientX: e.clientX - gesture.startClientX,
      deltaClientY: e.clientY - gesture.startClientY,
      cssRotated: landscapeActive && cssRotateActive,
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
      applyBrightnessValue(result.nextBrightness);
      setGestureHud({ kind: 'brightness', value: result.nextBrightness });
    } else {
      applyVolumeValue(result.nextVolume);
      setGestureHud({ kind: 'volume', value: result.nextVolume });
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const gesture = pointerGestureRef.current;
    pointerGestureRef.current = null;
    if (!gesture || gesture.pointerId !== e.pointerId) return;

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (gesture.moved) {
      window.setTimeout(() => setGestureHud(null), 2000);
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
      const delta = evaluateDoubleTapSeek(gesture.side, skipSeconds);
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
        } else {
          clearAutoHideTimer();
        }
        return next;
      });
    }, 240);
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  // StreamWilly Own Subtitles ONLY — never use movie description or YouTube captions
  const availableTracks = Array.isArray(subtitles)
    ? subtitles.filter((t) => t && t.srtContent && t.srtContent.trim().length > 0)
    : [];
  const selectedTrack =
    subtitleLang === 'Off'
      ? null
      : availableTracks.find(
          (t) => t.language.toLowerCase() === subtitleLang.toLowerCase()
        ) || null;
  const parsedTrackCues = React.useMemo(
    () => (selectedTrack ? parseSrtOrVtt(selectedTrack.srtContent) : []),
    [selectedTrack]
  );
  const activeSubtitleCue = selectedTrack
    ? getActiveParsedCue(parsedTrackCues, currentTime, selectedTrack.language)
    : null;

  const handleSelectSubtitleLang = (lang: SubtitleLanguage) => {
    setSubtitleLang(lang);
    saveSubtitlePreference(effectiveSubtitleKey, lang);
    setShowCcMenu(false);
    scheduleAutoHide();
  };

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
          : 'w-full bg-black select-none'
      }
    >
      {/* Inner Video Stage (Portrait 16:9 OR Fullscreen Landscape) */}
      <div
        ref={stageRef}
        onContextMenu={(e) => e.preventDefault()}
        style={{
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
        {/* Real dimming overlay fallback when browser/PWA lacks native screen brightness API */}
        {!autoBrightness && brightness < 100 && (
          <div
            data-testid="brightness-dim-overlay"
            style={{ opacity: computeBrightnessOverlayOpacity(brightness) }}
            className="pointer-events-none absolute inset-0 z-[19] bg-black transition-opacity duration-100"
          />
        )}
        {(posterUrl || posterFailed) && (
          <img
            src={posterFailed ? getFallbackPosterForCategory() : posterUrl}
            alt={title}
            referrerPolicy="no-referrer"
            onError={() => setPosterFailed(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-50 pointer-events-none"
          />
        )}

        {/* Priority #1: Direct Admin Uploaded Video, Vimeo Privacy Embed, OR Hidden YouTube Fallback */}
        {vimeoId ? (
          <div className="relative z-10 w-full h-full bg-black overflow-hidden">
            <iframe
              src={buildVimeoEmbedUrl(vimeoId)}
              title={title}
              allow="autoplay; fullscreen; picture-in-picture"
              allowFullScreen
              className="w-full h-full border-0 bg-black"
            />
          </div>
        ) : useDirectVideo ? (
          <div
            style={
              landscapeActive
                ? {
                    width: `${coverVideoWidth}px`,
                    height: `${coverVideoHeight}px`,
                  }
                : undefined
            }
            className={
              landscapeActive
                ? 'absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 pointer-events-none'
                : 'relative z-10 w-full h-full pointer-events-none'
            }
          >
            <video
              ref={videoElRef}
              src={videoUrl}
              poster={posterUrl}
              playsInline
              controlsList="nodownload noplaybackrate noremoteplayback"
              disablePictureInPicture
              onContextMenu={(e) => e.preventDefault()}
              preload="metadata"
              data-testid="streamwilly-direct-video"
              className="w-full h-full object-contain bg-black pointer-events-none"
            />
          </div>
        ) : (
          <div
            style={
              landscapeActive
                ? {
                    width: `${coverVideoWidth * 1.14}px`,
                    height: `${coverVideoHeight * 1.14}px`,
                  }
                : undefined
            }
            className={
              landscapeActive
                ? 'absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-10 pointer-events-none'
                : 'relative z-10 w-full h-full scale-[1.14] pointer-events-none'
            }
          >
            <div
              ref={ytMountRef}
              className={
                useDirectIframeFallback
                  ? 'hidden'
                  : 'w-full h-full pointer-events-none'
              }
            />
            {useDirectIframeFallback && (
              <iframe
                src={`${iframeEmbedHost}/embed/${encodeURIComponent(youtubeId)}?autoplay=1&playsinline=1&rel=0&modestbranding=1&controls=0&showinfo=0&cc_load_policy=0&iv_load_policy=3&disablekb=1&fs=0&start=${Math.floor(initialStartSeconds)}`}
                title={title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                tabIndex={-1}
                className="w-full h-full border-0 pointer-events-none select-none"
              />
            )}
          </div>
        )}

        {/* StreamWilly Custom Loading Overlay (hides any native loading spinner) */}
        {!vimeoId && (!playerReady || isBuffering) && !hasEnded && !embedUnavailable && (
          <div className="absolute inset-0 z-[18] bg-black flex flex-col items-center justify-center pointer-events-none">
            {posterUrl && (
              <img
                src={posterUrl}
                alt={title}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover opacity-45"
              />
            )}
            <div className="relative z-10 w-10 h-10 rounded-full border-2 border-white/20 border-t-[#E50914] animate-spin" />
          </div>
        )}

        {/* Full-Stage Transparent Gesture Shield (Portrait + Landscape — blocks all iframe clicks/hovers) */}
        {!vimeoId && !hasEnded && !embedUnavailable && (
          <div
            data-testid="landscape-gesture-layer"
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerUp}
            onPointerCancel={() => {
              pointerGestureRef.current = null;
              setGestureHud(null);
            }}
            className="absolute inset-0 z-20 touch-none select-none bg-transparent cursor-pointer"
          />
        )}

        {/* Swipe Brightness (Left) / Volume (Right) Indicator HUD */}
        {gestureHud && (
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
                    width: `${Math.min(100, Math.max(0, gestureHud.value))}%`,
                  }}
                />
              </div>
            </div>
          </div>
        )}

        {/* Double-Tap Seek Animation (-10s Left / +10s Right) */}
        {doubleTapFeedback && (
          <div
            data-testid="double-tap-feedback"
            className={`absolute top-1/2 -translate-y-1/2 z-30 px-4 py-2.5 rounded-full bg-black/75 border border-white/20 text-white text-sm font-bold flex items-center gap-1.5 pointer-events-none animate-pulse ${
              doubleTapFeedback.side === 'left' ? 'left-8 sm:left-12' : 'right-8 sm:right-12'
            }`}
          >
            {doubleTapFeedback.delta < 0 ? (
              <>
                <RotateCcw className="w-4 h-4" />
                <span>{doubleTapFeedback.delta}s</span>
              </>
            ) : (
              <>
                <span>+{doubleTapFeedback.delta}s</span>
                <RotateCw className="w-4 h-4" />
              </>
            )}
          </div>
        )}

        {/* Netflix-style bottom-center CC / Subtitles Overlay (1-2 lines, real .srt/.vtt only) */}
        {activeSubtitleCue && !hasEnded && !embedUnavailable && (
          <div
            data-testid="player-cc-caption"
            dir={activeSubtitleCue.isRtl ? 'rtl' : 'ltr'}
            className={`pointer-events-none absolute inset-x-3 z-[31] flex justify-center transition-all duration-200 ${
              controlsVisible ? 'bottom-[68px] sm:bottom-[74px]' : 'bottom-4'
            }`}
          >
            <span className="max-w-[92%] px-3 py-1 rounded-md bg-black/80 text-white text-[13px] sm:text-[15px] font-medium text-center leading-snug whitespace-pre-line shadow-md">
              {activeSubtitleCue.text}
            </span>
          </div>
        )}

        {/* Unavailable Stream Fallback */}
        {embedUnavailable && (
          <div className="absolute inset-0 z-30 bg-black flex flex-col items-center justify-center p-4 text-center overflow-hidden">
            {posterUrl && (
              <img
                src={posterUrl}
                alt={title}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover opacity-35"
              />
            )}
            <div className="relative z-10 max-w-xs px-4 py-3 rounded-2xl bg-black/85 border border-white/10">
              <p className="text-sm font-semibold text-white">
                Video stream temporarily unavailable
              </p>
              <p className="text-xs text-neutral-400 mt-1">
                Please check your connection or try another title.
              </p>
            </div>
          </div>
        )}

        {/* StreamWilly Custom End Screen (NO YouTube Suggestions — ONLY Replay & Next/Full Title) */}
        {hasEnded && (
          <div
            data-testid="streamwilly-end-screen"
            className="absolute inset-0 z-30 bg-black/95 flex flex-col items-center justify-center p-4 text-center gap-4"
          >
            {posterUrl && (
              <img
                src={posterUrl}
                alt={title}
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover opacity-20 pointer-events-none"
              />
            )}
            <div className="relative z-10 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleReplay}
                data-testid="end-screen-replay-btn"
                className="min-h-[46px] px-5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-sm font-bold inline-flex items-center gap-2 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{replayLabel}</span>
              </button>

              {onBackToBrowse && (
                <button
                  type="button"
                  onClick={onBackToBrowse}
                  data-testid="end-screen-back-btn"
                  className="min-h-[46px] px-5 rounded-xl bg-[#1B1B1E] hover:bg-[#2A2A2E] border border-white/20 text-white text-sm font-bold inline-flex items-center gap-2 transition-colors"
                >
                  <span>Back to Browse</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  if (onNextItem) {
                    onNextItem();
                  } else {
                    handleReplay();
                  }
                }}
                data-testid="end-screen-next-btn"
                className="min-h-[46px] px-5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-sm font-bold inline-flex items-center gap-2 transition-colors shadow-lg"
              >
                <SkipForward className="w-4 h-4" />
                <span>{nextLabel}</span>
              </button>
            </div>
          </div>
        )}

        {/* Minimal StreamWilly Controls Overlay (Auto-hides after 3s of no touch; tap once to show/hide) */}
        {!vimeoId && controlsVisible && !hasEnded && !embedUnavailable && (
          <div
            data-testid="landscape-controls-overlay"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              if (!showCcMenu) scheduleAutoHide();
            }}
            className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between"
          >
            {/* Top Bar: Small StreamWilly Logo ONLY */}
            <div className="p-3 bg-gradient-to-b from-black/75 via-black/30 to-transparent flex items-center justify-between">
              <div className="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/55 border border-white/10">
                <span className="w-5 h-5 rounded bg-[#E50914] flex items-center justify-center font-display font-extrabold text-[11px] text-white">
                  S
                </span>
                <span className="font-display text-xs font-bold text-white tracking-tight">
                  StreamWilly
                </span>
              </div>
            </div>

            {/* Center: Play / Pause (or CC Menu Popover) */}
            <div className="relative flex items-center justify-center">
              {!showCcMenu && (
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  aria-label={isPlaying ? 'Pause video' : 'Play video'}
                  className="pointer-events-auto w-14 h-14 rounded-full bg-[#E50914]/95 hover:bg-[#E50914] text-white flex items-center justify-center shadow-2xl border border-white/20 transition-transform active:scale-95"
                >
                  {isPlaying ? (
                    <Pause className="w-6 h-6" />
                  ) : (
                    <Play className="w-6 h-6 fill-current ml-0.5" />
                  )}
                </button>
              )}

              {showCcMenu && (
                <div
                  role="dialog"
                  aria-label="Subtitles language"
                  data-testid="player-cc-menu"
                  className="pointer-events-auto w-60 rounded-2xl bg-[#141416]/95 border border-white/20 backdrop-blur-md p-2.5 shadow-2xl space-y-1.5"
                >
                  <p className="px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                    Subtitles / CC
                  </p>
                  <div className="flex flex-col gap-1">
                    <button
                      type="button"
                      onClick={() => handleSelectSubtitleLang('Off')}
                      data-testid="player-cc-option-Off"
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold flex items-center justify-between transition-colors ${
                        subtitleLang === 'Off'
                          ? 'bg-[#E50914] text-white'
                          : 'bg-white/5 hover:bg-white/15 text-neutral-200'
                      }`}
                    >
                      <span>Off</span>
                      {subtitleLang === 'Off' && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                    {availableTracks.length === 0 ? (
                      <p className="px-3 py-2 text-xs text-neutral-400 italic">
                        No subtitles available
                      </p>
                    ) : (
                      availableTracks.map((track) => {
                        const lang = track.language as SubtitleLanguage;
                        const selected =
                          subtitleLang.toLowerCase() === track.language.toLowerCase();
                        return (
                          <button
                            key={track.id}
                            type="button"
                            onClick={() => handleSelectSubtitleLang(lang)}
                            data-testid={`player-cc-option-${track.language}`}
                            className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold flex items-center justify-between transition-colors ${
                              selected
                                ? 'bg-[#E50914] text-white'
                                : 'bg-white/5 hover:bg-white/15 text-neutral-200'
                            }`}
                          >
                            <span>{track.language}</span>
                            {selected && <Check className="w-3.5 h-3.5 shrink-0" />}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Bar: Progress Bar + Play/Pause + Time + CC + Landscape Icon [ ] */}
            <div className="pointer-events-auto px-3.5 pt-5 pb-2.5 bg-gradient-to-t from-black/90 via-black/60 to-transparent space-y-2">
              <input
                type="range"
                aria-label="Seek video timeline"
                min={0}
                max={Math.max(1, Math.floor(duration))}
                value={Math.floor(currentTime)}
                onChange={handleScrub}
                className="w-full h-1.5 accent-[#E50914] bg-white/25 rounded-full cursor-pointer"
                style={{
                  background: `linear-gradient(to right, #E50914 ${progressPct}%, rgba(255,255,255,0.25) ${progressPct}%)`,
                }}
              />

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    aria-label={isPlaying ? 'Pause video' : 'Play video'}
                    className="min-h-[36px] min-w-[36px] rounded-lg hover:bg-white/15 flex items-center justify-center text-white"
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4" />
                    ) : (
                      <Play className="w-4 h-4 fill-current" />
                    )}
                  </button>
                  <span className="text-xs text-neutral-100 font-mono-tabular">
                    {formatTimecode(currentTime)} / {formatTimecode(duration)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowCcMenu((prev) => {
                        const next = !prev;
                        if (next) {
                          clearAutoHideTimer();
                        } else {
                          scheduleAutoHide();
                        }
                        return next;
                      });
                    }}
                    aria-label="Subtitles and closed captions"
                    aria-expanded={showCcMenu}
                    data-testid="player-cc-btn"
                    className={`min-h-[36px] px-2.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                      subtitleLang !== 'Off'
                        ? 'bg-[#E50914]/25 border-[#E50914] text-white'
                        : 'bg-black/40 border-white/20 hover:bg-white/15 text-neutral-200'
                    }`}
                  >
                    <Subtitles className="w-4 h-4" />
                    <span>
                      {subtitleLang === 'Off'
                        ? 'CC'
                        : `CC · ${SUBTITLE_SHORT_CODE[subtitleLang]}`}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleLandscapeToggle}
                    aria-label={landscapeActive ? 'Exit landscape' : 'Landscape fullscreen'}
                    data-testid="landscape-toggle-btn"
                    className="min-h-[38px] min-w-[38px] rounded-lg hover:bg-white/15 flex items-center justify-center text-white"
                  >
                    {landscapeActive ? (
                      <Minimize2 className="w-4 h-4" />
                    ) : (
                      <Maximize2 className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

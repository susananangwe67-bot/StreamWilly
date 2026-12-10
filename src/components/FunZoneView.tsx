import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Film,
  Heart,
  Instagram,
  MessageCircle,
  Play,
  Send,
  Share2,
  Subtitles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { TrailerEngagementSummary } from '../App';
import {
  syncCommentToFirestore,
  syncLikeToFirestore,
  syncRequestToFirestore,
} from '../firebase';
import type {
  AdminTrailer,
  MovieItem,
  SeriesItem,
  TitleComment,
} from '../types/streamwilly';
import {
  findMatchingUploadedTitle,
  type MatchedUploadedTitle,
} from '../utils/legalFunZone';
import {
  SUBTITLE_LANGUAGES,
  SUBTITLE_SHORT_CODE,
  getActiveSubtitleCue,
  loadSubtitlePreference,
  saveSubtitlePreference,
  type SubtitleLanguage,
} from '../utils/subtitles';
import {
  PRIVACY_EMBED_HOST,
  loadYouTubeIframeAPI,
  type YTPlayerInstance,
} from '../utils/ytApiLoader';

interface FunZoneFullPlayerProps {
  videoId: string;
  videoType?: 'upload' | 'youtube';
  videoUrl?: string;
  title: string;
  posterUrl: string;
  stageWidth: number;
  stageHeight: number;
  muted: boolean;
  onToggleMute: () => void;
  onTimeUpdate?: (seconds: number) => void;
}

const FunZoneFullPlayer: React.FC<FunZoneFullPlayerProps> = ({
  videoId,
  videoType,
  videoUrl,
  title,
  posterUrl,
  stageWidth,
  stageHeight,
  muted,
  onToggleMute,
  onTimeUpdate,
}) => {
  const playerHostId = `sw-fz-${useId().replace(/:/g, '')}`;
  const ytMountRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const directVideoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [useDirectEmbedFallback, setUseDirectEmbedFallback] = useState(false);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const elapsedFallbackRef = useRef(0);
  const onTimeUpdateRef = useRef(onTimeUpdate);
  onTimeUpdateRef.current = onTimeUpdate;

  const useDirectVideo =
    (videoType === 'upload' && Boolean(videoUrl)) ||
    (Boolean(videoUrl) && !videoId);

  useEffect(() => {
    let active = true;
    let readyTimeoutId: number | undefined;
    setIsPlaying(false);
    setUnavailable(false);
    setUseDirectEmbedFallback(false);

    const cleanupYouTube = () => {
      if (readyTimeoutId !== undefined) {
        window.clearTimeout(readyTimeoutId);
      }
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

    if (useDirectVideo) {
      cleanupYouTube();
      const vid = directVideoRef.current;
      if (!vid) return;

      const onCanPlay = () => {
        if (!active) return;
        setIsPlaying(true);
        vid.muted = mutedRef.current;
        vid.play().catch(() => {});
      };
      const onError = () => {
        if (active) setUnavailable(true);
      };
      vid.addEventListener('canplay', onCanPlay);
      vid.addEventListener('playing', onCanPlay);
      vid.addEventListener('error', onError);
      return () => {
        active = false;
        vid.removeEventListener('canplay', onCanPlay);
        vid.removeEventListener('playing', onCanPlay);
        vid.removeEventListener('error', onError);
      };
    }

    if (!videoId) {
      cleanupYouTube();
      setUnavailable(true);
      return;
    }

    readyTimeoutId = window.setTimeout(() => {
      if (active && !playerRef.current) {
        setUseDirectEmbedFallback(true);
        setIsPlaying(true);
      }
    }, 3500);

    loadYouTubeIframeAPI()
      .then(() => {
        if (!active) return;
        const container = ytMountRef.current;
        if (!container || !window.YT || !window.YT.Player) {
          setUseDirectEmbedFallback(true);
          setIsPlaying(true);
          return;
        }
        cleanupYouTube();
        const hostEl = document.createElement('div');
        hostEl.id = playerHostId;
        hostEl.className = 'w-full h-full pointer-events-none';
        container.appendChild(hostEl);

        playerRef.current = new window.YT.Player(playerHostId, {
          host: PRIVACY_EMBED_HOST,
          videoId,
          playerVars: {
            autoplay: 1,
            mute: 1,
            loop: 1,
            playlist: videoId,
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            controls: 0,
            cc_load_policy: 0,
            iv_load_policy: 3,
            disablekb: 1,
            fs: 0,
            enablejsapi: 1,
          },
          events: {
            onReady: (ev) => {
              if (!active) return;
              if (readyTimeoutId !== undefined) {
                window.clearTimeout(readyTimeoutId);
              }
              try {
                if (mutedRef.current) {
                  ev.target.mute();
                } else {
                  ev.target.unMute();
                  ev.target.setVolume(100);
                }
                ev.target.playVideo();
              } catch {
                // ignore
              }
            },
            onStateChange: (ev) => {
              if (!active) return;
              if (ev.data === 1) {
                setIsPlaying(true);
              } else if (ev.data === 0) {
                // Seamless loop without showing native end suggestions
                try {
                  ev.target.seekTo(0, true);
                  ev.target.playVideo();
                } catch {
                  // ignore
                }
              }
            },
            onError: () => {
              if (!active) return;
              if (readyTimeoutId !== undefined) {
                window.clearTimeout(readyTimeoutId);
              }
              setUseDirectEmbedFallback(true);
              setIsPlaying(true);
            },
          },
        });
      })
      .catch(() => {
        if (active) {
          setUseDirectEmbedFallback(true);
          setIsPlaying(true);
        }
      });

    return () => {
      active = false;
      cleanupYouTube();
    };
  }, [videoId, videoUrl, useDirectVideo, playerHostId]);

  useEffect(() => {
    if (useDirectVideo && directVideoRef.current) {
      directVideoRef.current.muted = muted;
      if (!muted) {
        directVideoRef.current.play().catch(() => {});
      }
      return;
    }
    const p = playerRef.current;
    if (!p) return;
    try {
      if (muted) {
        p.mute();
      } else {
        p.unMute();
        p.setVolume(100);
        p.playVideo();
      }
    } catch {
      // ignore
    }
  }, [muted, useDirectVideo]);

  // Track playback position for timed CC subtitles across direct uploads and YT embeds
  useEffect(() => {
    elapsedFallbackRef.current = 0;
    const timer = window.setInterval(() => {
      let cur: number | null = null;
      if (useDirectVideo && directVideoRef.current) {
        cur = directVideoRef.current.currentTime;
      } else if (playerRef.current) {
        try {
          const t = playerRef.current.getCurrentTime();
          if (typeof t === 'number' && Number.isFinite(t) && t >= 0) {
            cur = t;
          }
        } catch {
          // fallback below
        }
      }
      if (cur === null || cur === 0) {
        elapsedFallbackRef.current += 0.5;
        cur = elapsedFallbackRef.current;
      } else {
        elapsedFallbackRef.current = cur;
      }
      onTimeUpdateRef.current?.(cur);
    }, 500);
    return () => window.clearInterval(timer);
  }, [videoId, videoUrl, useDirectVideo]);

  // Compute full-bleed cover dimensions so video fills 100% of vertical screen edge-to-edge without edge chrome
  const safeW = Math.max(320, stageWidth);
  const safeH = Math.max(480, stageHeight);
  const coverW = Math.max(safeW, safeH * (16 / 9)) * 1.14;
  const coverH = Math.max(safeH, safeW * (9 / 16)) * 1.14;

  return (
    <div className="absolute inset-0 bg-black overflow-hidden">
      {/* Poster backdrop visible before stream starts */}
      <img
        src={posterUrl}
        alt={title}
        referrerPolicy="no-referrer"
        className={`absolute inset-0 w-full h-full object-cover pointer-events-none transition-opacity duration-300 ${
          isPlaying ? 'opacity-0' : 'opacity-95'
        }`}
      />

      {useDirectVideo ? (
        <video
          ref={directVideoRef}
          src={videoUrl}
          poster={posterUrl}
          autoPlay
          loop
          muted={muted}
          playsInline
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
        />
      ) : (
        <div
          style={{
            width: `${coverW}px`,
            height: `${coverH}px`,
          }}
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
        >
          {useDirectEmbedFallback && videoId ? (
            <iframe
              key={`fz-embed-${videoId}-${muted ? 'm' : 'u'}`}
              title={title}
              src={`https://www.youtube.com/embed/${encodeURIComponent(
                videoId
              )}?autoplay=1&mute=${muted ? 1 : 0}&loop=1&playlist=${encodeURIComponent(
                videoId
              )}&playsinline=1&controls=0&rel=0&modestbranding=1`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              className="w-full h-full border-0 pointer-events-none"
            />
          ) : (
            <div ref={ytMountRef} className="w-full h-full pointer-events-none" title={title} />
          )}
        </div>
      )}

      {/* Loading spinner while buffering */}
      {!isPlaying && !unavailable && (
        <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
          <div className="w-10 h-10 rounded-full border-2 border-white/25 border-t-[#E50914] animate-spin" />
        </div>
      )}

      {/* Full-screen Tap Shield: taps unmute/mute, blocks all iframe interactions */}
      <button
        type="button"
        onClick={onToggleMute}
        aria-label={muted ? `Tap to unmute ${title}` : `Tap to mute ${title}`}
        className="absolute inset-0 z-10 bg-transparent cursor-pointer"
      />

      {unavailable && (
        <div className="absolute inset-0 z-20 bg-black flex flex-col items-center justify-center p-6 text-center pointer-events-none">
          <img
            src={posterUrl}
            alt={title}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div className="relative z-10 max-w-xs px-4 py-3 rounded-2xl bg-black/85 border border-white/15 backdrop-blur-md">
            <p className="text-sm font-semibold text-white">
              Trailer preview unavailable
            </p>
            <p className="text-xs text-neutral-300 mt-1">
              Swipe up for the next trailer or request the full title on the right.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

interface FunZoneViewProps {
  trailers: AdminTrailer[];
  uploadedMovies: MovieItem[];
  uploadedSeries: SeriesItem[];
  trailerEngagement: Record<string, TrailerEngagementSummary>;
  viewerId: string;
  viewerName: string;
  requestedTrailerIds: string[];
  onTrailerRequested: (trailerId: string, title: string) => void;
  onWatchFullMovie: (movie: MovieItem) => void;
  onWatchFullSeries: (series: SeriesItem) => void;
  onTrailerEngagementUpdate: (
    trailerId: string,
    patch: Partial<TrailerEngagementSummary>
  ) => void;
  onTrackTrailerPlay?: (trailer: AdminTrailer) => void;
  onShowToast: (msg: string) => void;
}

function inferTrailerRequestType(trailer: AdminTrailer): 'movie' | 'series' {
  if (trailer.typeLabel === 'Series' || trailer.mediaType === 'tv') return 'series';
  if (trailer.typeLabel === 'Movie' || trailer.mediaType === 'movie') return 'movie';
  const hay = `${trailer.title} ${trailer.description}`.toLowerCase();
  if (hay.includes('series') || hay.includes('season') || hay.includes('episode')) {
    return 'series';
  }
  return 'movie';
}

export const FunZoneView: React.FC<FunZoneViewProps> = ({
  trailers,
  uploadedMovies,
  uploadedSeries,
  trailerEngagement,
  viewerId,
  viewerName,
  requestedTrailerIds,
  onTrailerRequested,
  onWatchFullMovie,
  onWatchFullSeries,
  onTrailerEngagementUpdate,
  onTrackTrailerPlay,
  onShowToast,
}) => {
  const feedRef = useRef<HTMLDivElement>(null);
  const wheelCooldownRef = useRef(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [muted, setMuted] = useState(true);
  const [soundFeedback, setSoundFeedback] = useState<'muted' | 'unmuted' | null>(null);
  const [stageSize, setStageSize] = useState({
    width: typeof window !== 'undefined' ? window.innerWidth : 390,
    height: typeof window !== 'undefined' ? window.innerHeight - 64 : 780,
  });

  const [requestingId, setRequestingId] = useState<string | null>(null);
  const [likingId, setLikingId] = useState<string | null>(null);
  const [requestModal, setRequestModal] = useState<
    | { trailer: AdminTrailer; mode: 'watch_full'; matched: MatchedUploadedTitle }
    | { trailer: AdminTrailer; mode: 'request_sent' }
    | null
  >(null);

  // Comments bottom sheet state
  const [commentTrailer, setCommentTrailer] = useState<AdminTrailer | null>(null);
  const [commentsList, setCommentsList] = useState<TitleComment[]>([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentInput, setCommentInput] = useState('');
  const [postingComment, setPostingComment] = useState(false);

  // Share bottom sheet state
  const [shareTrailer, setShareTrailer] = useState<AdminTrailer | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Per-trailer Closed Captions (CC) state
  const [subtitleByTrailerId, setSubtitleByTrailerId] = useState<
    Record<string, SubtitleLanguage>
  >({});
  const [showCcMenu, setShowCcMenu] = useState(false);
  const [playbackTime, setPlaybackTime] = useState(0);

  const activeTrailer = trailers[activeIndex] || null;
  const activeSubtitleLang: SubtitleLanguage = activeTrailer
    ? subtitleByTrailerId[activeTrailer.id] ??
      loadSubtitlePreference(`trailer:${activeTrailer.id}`)
    : 'Off';

  const lastTrackedTrailerIdRef = useRef<string | null>(null);
  useEffect(() => {
    setShowCcMenu(false);
    setPlaybackTime(0);
    if (activeTrailer && activeTrailer.id !== lastTrackedTrailerIdRef.current) {
      lastTrackedTrailerIdRef.current = activeTrailer.id;
      onTrackTrailerPlay?.(activeTrailer);
    }
  }, [activeIndex, activeTrailer, onTrackTrailerPlay]);

  const handleSelectFunZoneSubtitle = (lang: SubtitleLanguage) => {
    if (!activeTrailer) return;
    saveSubtitlePreference(`trailer:${activeTrailer.id}`, lang);
    setSubtitleByTrailerId((prev) => ({
      ...prev,
      [activeTrailer.id]: lang,
    }));
    setShowCcMenu(false);
  };

  useEffect(() => {
    const el = feedRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setStageSize({
          width: entry.contentRect.width || window.innerWidth,
          height: entry.contentRect.height || window.innerHeight - 64,
        });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const scrollToIndex = useCallback(
    (idx: number) => {
      const container = feedRef.current;
      if (!container || trailers.length === 0) return;
      const bounded = Math.max(0, Math.min(trailers.length - 1, idx));
      container.scrollTo({
        top: bounded * container.clientHeight,
        behavior: 'smooth',
      });
      setActiveIndex(bounded);
    },
    [trailers.length]
  );

  // Desktop ArrowUp / ArrowDown support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (commentTrailer || shareTrailer || requestModal) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        scrollToIndex(activeIndex + 1);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        scrollToIndex(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, commentTrailer, shareTrailer, requestModal, scrollToIndex]);

  const handleFeedScroll = () => {
    const container = feedRef.current;
    if (!container || container.clientHeight === 0) return;
    const idx = Math.round(container.scrollTop / container.clientHeight);
    if (idx >= 0 && idx < trailers.length && idx !== activeIndex) {
      setActiveIndex(idx);
    }
  };

  const handleDesktopWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (commentTrailer || shareTrailer || requestModal) return;
    const now = Date.now();
    if (now - wheelCooldownRef.current < 420) return;
    if (Math.abs(e.deltaY) < 25) return;
    wheelCooldownRef.current = now;
    if (e.deltaY > 0) {
      scrollToIndex(activeIndex + 1);
    } else {
      scrollToIndex(activeIndex - 1);
    }
  };

  const handleToggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      setSoundFeedback(next ? 'muted' : 'unmuted');
      window.setTimeout(() => setSoundFeedback(null), 1100);
      return next;
    });
  };

  const handleToggleLike = async (trailer: AdminTrailer) => {
    if (likingId === trailer.id) return;
    const current = trailerEngagement[trailer.id] || {
      likesCount: 0,
      likedByMe: false,
      commentsCount: 0,
    };
    const nextLiked = !current.likedByMe;
    const optimisticCount = Math.max(0, current.likesCount + (nextLiked ? 1 : -1));

    onTrailerEngagementUpdate(trailer.id, {
      likedByMe: nextLiked,
      likesCount: optimisticCount,
    });

    setLikingId(trailer.id);
    try {
      const resp = await fetch('/api/likes/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetType: 'trailer',
          targetId: trailer.id,
          viewerId,
        }),
      });
      if (resp.ok) {
        const data = await resp.json();
        onTrailerEngagementUpdate(trailer.id, {
          likesCount: Number(data.likesCount ?? optimisticCount),
          likedByMe: Boolean(data.likedByMe),
        });
        void syncLikeToFirestore({
          targetType: 'trailer',
          targetId: trailer.id,
          liked: Boolean(data.likedByMe),
        }).catch(() => {});
      }
    } catch {
      onTrailerEngagementUpdate(trailer.id, current);
      onShowToast('Could not update like right now.');
    } finally {
      setLikingId(null);
    }
  };

  const openCommentsSheet = async (trailer: AdminTrailer) => {
    setCommentTrailer(trailer);
    setCommentInput('');
    setCommentsLoading(true);
    try {
      const resp = await fetch(
        `/api/engagement/trailer/${encodeURIComponent(trailer.id)}?viewerId=${encodeURIComponent(viewerId)}`
      );
      if (resp.ok) {
        const data = await resp.json();
        const list = Array.isArray(data.comments) ? (data.comments as TitleComment[]) : [];
        setCommentsList(list);
        onTrailerEngagementUpdate(trailer.id, {
          commentsCount: list.length,
          likesCount: Number(data.likesCount ?? 0),
          likedByMe: Boolean(data.likedByMe),
        });
      }
    } catch {
      // ignore transient fetch error
    } finally {
      setCommentsLoading(false);
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentTrailer) return;
    const text = commentInput.trim();
    if (!text || postingComment) return;

    setPostingComment(true);
    try {
      const resp = await fetch('/api/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetType: 'trailer',
          targetId: commentTrailer.id,
          viewerId,
          authorName: viewerName || 'StreamWilly Viewer',
          text,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        onShowToast(data.error || 'Could not post comment.');
        return;
      }
      const nextComments = Array.isArray(data.comments)
        ? (data.comments as TitleComment[])
        : [];
      setCommentsList(nextComments);
      setCommentInput('');
      onTrailerEngagementUpdate(commentTrailer.id, {
        commentsCount: nextComments.length,
      });

      if (data.comment?.id) {
        void syncCommentToFirestore({
          commentId: data.comment.id,
          targetType: 'trailer',
          targetId: commentTrailer.id,
          authorName: viewerName || 'StreamWilly Viewer',
          text,
        }).catch(() => {});
      }
    } catch {
      onShowToast('Network error posting comment.');
    } finally {
      setPostingComment(false);
    }
  };

  const handleRequestMovieOrSeries = async (trailer: AdminTrailer) => {
    const matched = findMatchingUploadedTitle(
      trailer,
      uploadedMovies,
      uploadedSeries
    );
    if (matched) {
      setRequestModal({ trailer, mode: 'watch_full', matched });
      return;
    }

    if (requestedTrailerIds.includes(trailer.id)) {
      setRequestModal({ trailer, mode: 'request_sent' });
      return;
    }

    const reqType = inferTrailerRequestType(trailer);
    setRequestingId(trailer.id);
    try {
      const resp = await fetch('/api/requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          viewerId,
          requesterName: viewerName || 'StreamWilly Viewer',
          trailerId: trailer.id,
          title: trailer.title,
          type: reqType,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        onShowToast(data.error || 'Could not submit request.');
        return;
      }

      onTrailerRequested(trailer.id, trailer.title);
      setRequestModal({ trailer, mode: 'request_sent' });

      if (data.request?.id) {
        void syncRequestToFirestore({
          requestId: data.request.id,
          requesterName: viewerName || 'StreamWilly Viewer',
          trailerId: trailer.id,
          title: trailer.title,
        }).catch(() => {});
      }
    } catch {
      onShowToast('Network error sending request.');
    } finally {
      setRequestingId(null);
    }
  };

  const getShareUrl = (trailer: AdminTrailer) =>
    `${window.location.origin}/?funzone=${encodeURIComponent(trailer.id)}`;

  const handleCopyShareLink = async (trailer: AdminTrailer) => {
    const url = getShareUrl(trailer);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // ignore fallback
    }
    setCopiedLink(true);
    onShowToast('StreamWilly FunZone link copied!');
    window.setTimeout(() => setCopiedLink(false), 2200);
  };

  return (
    <div className="relative w-full h-[calc(100dvh-64px)] bg-black overflow-hidden select-none">
      {/* Minimal Top Overlay Bar */}
      <header className="absolute top-0 inset-x-0 z-30 px-4 py-3 flex items-center justify-between gap-2 bg-gradient-to-b from-black/70 via-black/25 to-transparent pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          <span className="font-display text-lg font-extrabold tracking-tight text-white drop-shadow">
            Fun<span className="text-[#E50914]">Zone</span>
          </span>
        </div>

        <div className="relative flex items-center gap-2 pointer-events-auto">
          {activeTrailer && (
            <button
              type="button"
              onClick={() => setShowCcMenu((v) => !v)}
              aria-label="Subtitles and closed captions"
              aria-expanded={showCcMenu}
              data-testid={`funzone-cc-btn-${activeTrailer.id}`}
              className={`min-h-[36px] px-2.5 rounded-full border text-xs font-bold inline-flex items-center gap-1.5 backdrop-blur-md transition-colors ${
                activeSubtitleLang !== 'Off'
                  ? 'bg-[#E50914] border-[#E50914] text-white'
                  : 'bg-black/60 hover:bg-black/80 border-white/20 text-white'
              }`}
            >
              <Subtitles className="w-3.5 h-3.5" />
              <span>
                {activeSubtitleLang === 'Off'
                  ? 'CC'
                  : `CC · ${SUBTITLE_SHORT_CODE[activeSubtitleLang]}`}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Unmute trailer sound' : 'Mute trailer sound'}
            className="min-h-[36px] px-3 rounded-full bg-black/60 hover:bg-black/80 border border-white/20 text-xs font-semibold text-white inline-flex items-center gap-1.5 backdrop-blur-md"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span>{muted ? 'Tap to unmute' : 'Sound On'}</span>
          </button>

          {showCcMenu && activeTrailer && (
            <div
              role="menu"
              aria-label="Subtitle language"
              data-testid="funzone-cc-menu"
              onClick={(e) => e.stopPropagation()}
              className="absolute right-0 top-11 z-40 w-44 rounded-xl bg-[#141416]/95 backdrop-blur-md border border-white/15 shadow-2xl overflow-hidden py-1"
            >
              <p className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-neutral-400 border-b border-white/10">
                CC / Subtitles
              </p>
              {SUBTITLE_LANGUAGES.map((lang) => {
                const selected = activeSubtitleLang === lang;
                return (
                  <button
                    key={lang}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    data-testid={`funzone-cc-option-${lang}`}
                    onClick={() => handleSelectFunZoneSubtitle(lang)}
                    className={`w-full px-3 py-2 text-left text-xs font-semibold flex items-center justify-between transition-colors ${
                      selected
                        ? 'bg-[#E50914]/20 text-white'
                        : 'text-neutral-200 hover:bg-white/10'
                    }`}
                  >
                    <span>{lang}</span>
                    {selected && <Check className="w-3.5 h-3.5 text-[#E50914]" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </header>

      {/* Center Tap Mute/Unmute Feedback Pill */}
      {soundFeedback && (
        <div
          role="status"
          className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 px-4 py-3 rounded-full bg-black/75 border border-white/20 backdrop-blur-md flex items-center gap-2 text-white text-xs font-bold"
        >
          {soundFeedback === 'muted' ? (
            <>
              <VolumeX className="w-4 h-4 text-[#E50914]" />
              <span>Muted</span>
            </>
          ) : (
            <>
              <Volume2 className="w-4 h-4 text-emerald-400" />
              <span>Sound On</span>
            </>
          )}
        </div>
      )}

      {/* 100% TikTok-Style Full-Screen Vertical Snap Feed */}
      <div
        ref={feedRef}
        onScroll={handleFeedScroll}
        onWheel={handleDesktopWheel}
        data-testid="funzone-trailers-feed"
        className="w-full h-full overflow-y-auto snap-y snap-mandatory no-scrollbar"
      >
        {trailers.map((trailer, index) => {
          const isRequested = requestedTrailerIds.includes(trailer.id);
          const matchedUploaded = findMatchingUploadedTitle(
            trailer,
            uploadedMovies,
            uploadedSeries
          );
          const isAvailableNow = Boolean(matchedUploaded);
          const isBusy = requestingId === trailer.id;
          const isActiveSlide = index === activeIndex;
          const engagement = trailerEngagement[trailer.id] || {
            likesCount: 0,
            likedByMe: false,
            commentsCount: 0,
          };
          const displayCategory =
            trailer.funZoneCategory ||
            trailer.legalSource ||
            trailer.category ||
            (trailer.mediaType === 'tv' ? 'Series' : 'Movie');
          const typeLabel: 'Movie' | 'Series' =
            trailer.typeLabel ||
            (trailer.mediaType === 'tv' ? 'Series' : 'Movie');

          return (
            <section
              key={trailer.id}
              data-testid={`trailer-slide-${trailer.id}`}
              className="relative w-full h-[calc(100dvh-64px)] snap-start snap-always overflow-hidden bg-black"
            >
              {/* Full-Screen Vertical Autoplay Looping Video (Active Slide) or Poster */}
              {isActiveSlide ? (
                <FunZoneFullPlayer
                  videoId={trailer.youtubeId}
                  videoType={trailer.videoType}
                  videoUrl={trailer.videoUrl}
                  title={trailer.title}
                  posterUrl={trailer.posterUrl}
                  stageWidth={stageSize.width}
                  stageHeight={stageSize.height}
                  muted={muted}
                  onToggleMute={handleToggleMute}
                  onTimeUpdate={setPlaybackTime}
                />
              ) : (
                <img
                  src={trailer.posterUrl}
                  alt={trailer.title}
                  loading={Math.abs(index - activeIndex) <= 2 ? 'eager' : 'lazy'}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}

              {/* Bottom & Right Scrim for high-contrast TikTok legibility */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-60 bg-gradient-to-t from-black/95 via-black/55 to-transparent z-10" />

              {/* Closed Captions (CC) clean bottom overlay */}
              {isActiveSlide &&
                (() => {
                  const slideLang: SubtitleLanguage =
                    subtitleByTrailerId[trailer.id] ??
                    loadSubtitlePreference(`trailer:${trailer.id}`);
                  const cue = getActiveSubtitleCue({
                    lang: slideLang,
                    title: trailer.title,
                    description: trailer.description,
                    currentTime: playbackTime,
                  });
                  if (!cue) return null;
                  return (
                    <div
                      data-testid="funzone-cc-caption"
                      dir={cue.isRtl ? 'rtl' : 'ltr'}
                      className="pointer-events-none absolute left-4 right-24 bottom-[168px] z-20 flex justify-start"
                    >
                      <span className="max-w-md px-3 py-1 rounded-md bg-black/80 text-white text-xs sm:text-sm font-medium leading-snug shadow-lg border border-white/10">
                        {cue.text}
                      </span>
                    </div>
                  );
                })()}

              {/* BOTTOM LEFT: Category / Availability Badge, @StreamWilly, Movie/Series Title (bold), Short Description */}
              <div className="pointer-events-none absolute left-4 right-24 bottom-5 z-20 space-y-1.5 max-w-md">
                <button
                  type="button"
                  onClick={() => handleRequestMovieOrSeries(trailer)}
                  disabled={isBusy}
                  data-testid={`funzone-upcoming-badge-${trailer.id}`}
                  className="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#E50914]/90 hover:bg-[#E50914] border border-white/25 text-[10px] font-extrabold uppercase tracking-wider text-white shadow-lg transition-transform active:scale-95"
                >
                  <span>
                    {isAvailableNow
                      ? `${displayCategory.toUpperCase()} · FULL AVAILABLE`
                      : isRequested
                      ? 'REQUEST SENT ✓'
                      : `${displayCategory.toUpperCase()} · REQUEST`}
                  </span>
                </button>

                <div className="flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-[#E50914] flex items-center justify-center font-display font-extrabold text-[10px] text-white shrink-0">
                    S
                  </span>
                  <span className="text-sm font-bold text-white drop-shadow">
                    @StreamWilly
                  </span>
                  <span className="text-[11px] text-neutral-300 drop-shadow truncate">
                    · {displayCategory}
                    {displayCategory !== typeLabel ? ` · ${typeLabel}` : ''} · {trailer.year}
                    {typeof trailer.rating === 'number' && trailer.rating > 0
                      ? ` · ★ ${trailer.rating.toFixed(1)}`
                      : ''}
                  </span>
                </div>

                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white leading-tight drop-shadow">
                  {trailer.title}
                </h2>

                <p className="text-xs sm:text-sm text-neutral-200 line-clamp-2 leading-relaxed drop-shadow">
                  {trailer.description}
                </p>
              </div>

              {/* RIGHT SIDE: TikTok-Style Vertical Action Buttons */}
              <div className="absolute right-3 bottom-5 z-30 flex flex-col items-center gap-4">
                {/* Desktop quick up/down arrows subtle above action rail */}
                {trailers.length > 1 && (
                  <div className="hidden sm:flex flex-col gap-1.5 mb-1">
                    <button
                      type="button"
                      onClick={() => scrollToIndex(activeIndex - 1)}
                      disabled={activeIndex === 0}
                      aria-label="Previous trailer"
                      className="w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 disabled:opacity-30 border border-white/15 flex items-center justify-center text-white"
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollToIndex(activeIndex + 1)}
                      disabled={activeIndex >= trailers.length - 1}
                      aria-label="Next trailer"
                      className="w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 disabled:opacity-30 border border-white/15 flex items-center justify-center text-white"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* a) Like */}
                <button
                  type="button"
                  onClick={() => handleToggleLike(trailer)}
                  aria-label="Like trailer"
                  aria-pressed={engagement.likedByMe}
                  data-testid={`funzone-like-btn-${trailer.id}`}
                  className="flex flex-col items-center gap-1 group"
                >
                  <span className="w-11 h-11 rounded-full bg-black/55 hover:bg-black/75 border border-white/15 backdrop-blur-md flex items-center justify-center transition-transform active:scale-90">
                    <Heart
                      className={`w-6 h-6 transition-colors ${
                        engagement.likedByMe
                          ? 'text-[#E50914] fill-[#E50914]'
                          : 'text-white'
                      }`}
                    />
                  </span>
                  <span className="text-[11px] font-bold text-white tabular-nums drop-shadow">
                    {engagement.likesCount}
                  </span>
                </button>

                {/* b) Comment */}
                <button
                  type="button"
                  onClick={() => openCommentsSheet(trailer)}
                  aria-label="Open comments"
                  data-testid={`funzone-comment-btn-${trailer.id}`}
                  className="flex flex-col items-center gap-1 group"
                >
                  <span className="w-11 h-11 rounded-full bg-black/55 hover:bg-black/75 border border-white/15 backdrop-blur-md flex items-center justify-center transition-transform active:scale-90">
                    <MessageCircle className="w-6 h-6 text-white" />
                  </span>
                  <span className="text-[11px] font-bold text-white tabular-nums drop-shadow">
                    {engagement.commentsCount}
                  </span>
                </button>

                {/* c) Share */}
                <button
                  type="button"
                  onClick={() => {
                    setCopiedLink(false);
                    setShareTrailer(trailer);
                  }}
                  aria-label="Share trailer"
                  data-testid={`funzone-share-btn-${trailer.id}`}
                  className="flex flex-col items-center gap-1 group"
                >
                  <span className="w-11 h-11 rounded-full bg-black/55 hover:bg-black/75 border border-white/15 backdrop-blur-md flex items-center justify-center transition-transform active:scale-90">
                    <Share2 className="w-6 h-6 text-white" />
                  </span>
                  <span className="text-[11px] font-bold text-white drop-shadow">
                    Share
                  </span>
                </button>

                {/* d) Request */}
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleRequestMovieOrSeries(trailer)}
                  data-testid={`request-trailer-btn-${trailer.id}`}
                  className="flex flex-col items-center gap-1 max-w-[78px]"
                >
                  <span
                    className={`w-11 h-11 rounded-full border backdrop-blur-md flex items-center justify-center transition-transform active:scale-90 ${
                      isAvailableNow
                        ? 'bg-[#E50914] hover:bg-[#c80812] border-white/30 text-white shadow-lg'
                        : isRequested
                        ? 'bg-emerald-600/80 border-emerald-400 text-white'
                        : 'bg-[#E50914] hover:bg-[#c80812] border-white/20 text-white shadow-lg'
                    }`}
                  >
                    {isAvailableNow ? (
                      <Play className="w-5 h-5 fill-white" />
                    ) : isRequested ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : (
                      <Send className="w-5 h-5" />
                    )}
                  </span>
                  <span className="text-[11px] font-bold text-center leading-tight text-white drop-shadow">
                    {isBusy ? 'Sending...' : 'Request'}
                  </span>
                </button>
              </div>
            </section>
          );
        })}

        {trailers.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center space-y-2">
            <Film className="w-8 h-8 text-[#E50914]" />
            <p className="text-base font-bold text-white">No Trailers Yet</p>
            <p className="text-xs text-neutral-400">
              Admin trailers will appear here soon. Check back shortly!
            </p>
          </div>
        )}
      </div>

      {/* Comments Bottom Sheet */}
      {commentTrailer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="FunZone Comments"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end justify-center"
          onClick={() => setCommentTrailer(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[75dvh] rounded-t-3xl bg-[#141416] border-t border-white/15 flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between">
              <div>
                <h3 className="font-display text-sm sm:text-base font-bold text-white">
                  Comments ({commentsList.length})
                </h3>
                <p className="text-[11px] text-neutral-400 truncate max-w-[260px]">
                  {commentTrailer.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCommentTrailer(null)}
                aria-label="Close comments"
                className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-neutral-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
              {commentsLoading ? (
                <p className="text-xs text-neutral-400 text-center py-6">
                  Loading comments...
                </p>
              ) : commentsList.length === 0 ? (
                <p className="text-xs text-neutral-400 text-center py-6">
                  No comments yet. Be the first to comment!
                </p>
              ) : (
                commentsList.map((cmt) => (
                  <div
                    key={cmt.id}
                    className="rounded-xl bg-[#0A0A0A] border border-white/10 px-3.5 py-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">
                        {cmt.authorName}
                      </span>
                      <span className="text-[10px] text-neutral-500">
                        {new Date(cmt.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-neutral-200 leading-relaxed">
                      {cmt.text}
                    </p>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handlePostComment}
              className="p-3 border-t border-white/10 bg-[#0F0F11] flex items-center gap-2"
            >
              <input
                type="text"
                required
                maxLength={500}
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                placeholder={`Comment as ${viewerName || 'Guest'}...`}
                aria-label="Write a comment"
                className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#1A1A1D] border border-white/15 focus:border-[#E50914] focus:outline-none text-xs sm:text-sm text-white"
              />
              <button
                type="submit"
                disabled={postingComment || !commentInput.trim()}
                className="min-h-[42px] px-4 rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Post</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Share Bottom Sheet: WhatsApp, Copy Link, Instagram */}
      {shareTrailer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share Trailer"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setShareTrailer(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-[#141416] border border-white/15 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Share Trailer
                </h3>
                <p className="text-xs text-neutral-400 truncate max-w-[260px]">
                  {shareTrailer.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShareTrailer(null)}
                aria-label="Close share sheet"
                className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-neutral-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `Watch "${shareTrailer.title}" on StreamWilly FunZone: ${getShareUrl(shareTrailer)}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setShareTrailer(null)}
                className="min-h-[78px] rounded-2xl bg-[#0A0A0A] hover:bg-[#1E1E22] border border-white/10 flex flex-col items-center justify-center gap-2 text-xs font-semibold text-white"
              >
                <span className="w-10 h-10 rounded-full bg-emerald-600/20 text-emerald-400 flex items-center justify-center">
                  <MessageCircle className="w-5 h-5" />
                </span>
                <span>WhatsApp</span>
              </a>

              <button
                type="button"
                onClick={() => handleCopyShareLink(shareTrailer)}
                className="min-h-[78px] rounded-2xl bg-[#0A0A0A] hover:bg-[#1E1E22] border border-white/10 flex flex-col items-center justify-center gap-2 text-xs font-semibold text-white"
              >
                <span className="w-10 h-10 rounded-full bg-white/10 text-white flex items-center justify-center">
                  <Copy className="w-5 h-5" />
                </span>
                <span>{copiedLink ? 'Copied!' : 'Copy Link'}</span>
              </button>

              <a
                href="https://www.instagram.com/"
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  void handleCopyShareLink(shareTrailer);
                  onShowToast('Link copied — paste in Instagram!');
                  setShareTrailer(null);
                }}
                className="min-h-[78px] rounded-2xl bg-[#0A0A0A] hover:bg-[#1E1E22] border border-white/10 flex flex-col items-center justify-center gap-2 text-xs font-semibold text-white"
              >
                <span className="w-10 h-10 rounded-full bg-pink-600/20 text-pink-400 flex items-center justify-center">
                  <Instagram className="w-5 h-5" />
                </span>
                <span>Instagram</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Request Result Popup Modal: "Watch Full Movie Now" vs "Request Sent" */}
      {requestModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            requestModal.mode === 'watch_full'
              ? 'Full Movie Available'
              : 'Request Sent'
          }
          data-testid="funzone-request-modal"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setRequestModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-[#141414] border border-white/15 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                    requestModal.mode === 'watch_full'
                      ? 'bg-[#E50914] text-white'
                      : 'bg-emerald-600/20 text-emerald-400 border border-emerald-500/40'
                  }`}
                >
                  {requestModal.mode === 'watch_full' ? (
                    <Play className="w-5 h-5 fill-white" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5" />
                  )}
                </span>
                <div>
                  <h3 className="font-display text-base font-bold text-white">
                    {requestModal.mode === 'watch_full'
                      ? 'Full Version Ready'
                      : 'Request Sent'}
                  </h3>
                  <p className="text-xs text-neutral-400 line-clamp-1">
                    {requestModal.trailer.title}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRequestModal(null)}
                aria-label="Close popup"
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-neutral-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {requestModal.mode === 'watch_full' ? (
              <div className="space-y-3">
                <p className="text-xs sm:text-sm text-neutral-200 leading-relaxed">
                  {requestModal.matched.kind === 'series'
                    ? 'The full legal series is already available inside StreamWilly.'
                    : 'The full legal movie is already available inside StreamWilly.'}
                </p>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    data-testid="funzone-watch-full-btn"
                    onClick={() => {
                      const target = requestModal.matched;
                      setRequestModal(null);
                      if (target.kind === 'movie') {
                        onWatchFullMovie(target.item);
                      } else {
                        onWatchFullSeries(target.item);
                      }
                    }}
                    className="w-full min-h-[44px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-sm font-bold inline-flex items-center justify-center gap-2"
                  >
                    <Play className="w-4 h-4 fill-white" />
                    <span>
                      {requestModal.matched.kind === 'series'
                        ? 'Watch Full Series Now'
                        : 'Watch Full Movie Now'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRequestModal(null)}
                    className="w-full min-h-[40px] rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-neutral-200"
                  >
                    Continue Watching Trailers
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3" data-testid="funzone-request-sent-body">
                <p className="text-xs sm:text-sm text-neutral-200 leading-relaxed">
                  Request received, Admin will upload full movie soon
                </p>
                <button
                  type="button"
                  onClick={() => setRequestModal(null)}
                  className="w-full min-h-[44px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-sm font-bold"
                >
                  Done
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

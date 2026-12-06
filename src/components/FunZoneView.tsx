import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Flag,
  Heart,
  MessageCircle,
  Pause,
  Play,
  Plus,
  Reply,
  Send,
  Share2,
  ShieldCheck,
  Upload,
  UserCheck,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  FollowRelation,
  ReelItem,
  UserAccount,
} from '../types/streamwilly';
import { isFollowing } from '../utils/chatLogic';
import {
  compressReelVideo,
  exportWatermarkedReelDownload,
} from '../utils/reelWatermark';
import {
  checkContentSafety,
  formatReelClock,
  LONG_REEL_THRESHOLD_SECONDS,
  MAX_REEL_DURATION_SECONDS,
  validateReelDuration,
} from '../utils/safetyFilter';

interface FunZoneViewProps {
  reels: ReelItem[];
  currentUser: UserAccount | null;
  follows: FollowRelation[];
  unreadNotificationCount: number;
  onRequireAccount: (reason: string) => void;
  onOpenNotifications: () => void;
  onToggleFollow: (targetUserId: string) => void;
  onReelMutated: () => void;
  onShowToast: (msg: string) => void;
}

const REPORT_REASONS = [
  'Sexual content or nudity',
  'Hate speech or harassment',
  'Violence or graphic content',
  'Spam or misleading clip',
];

export const FunZoneView: React.FC<FunZoneViewProps> = ({
  reels,
  currentUser,
  follows,
  unreadNotificationCount,
  onRequireAccount,
  onOpenNotifications,
  onToggleFollow,
  onReelMutated,
  onShowToast,
}) => {
  const feedRef = useRef<HTMLDivElement>(null);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const lastTapRef = useRef<{ id: string; at: number } | null>(null);

  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlayingMap, setIsPlayingMap] = useState<Record<string, boolean>>({});
  const [muted, setMuted] = useState(false);
  const [progressMap, setProgressMap] = useState<Record<string, number>>({});
  const [heartBurstReelId, setHeartBurstReelId] = useState<string | null>(null);
  const [fallbackOverlayReelId, setFallbackOverlayReelId] = useState<string | null>(null);
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);

  // Comment Drawer state
  const [commentReelId, setCommentReelId] = useState<string | null>(null);
  const [commentInput, setCommentInput] = useState('');
  const [replyingTo, setReplyingTo] = useState<{
    commentId: string;
    username: string;
  } | null>(null);
  const [commentError, setCommentError] = useState<string | null>(null);

  // Share Sheet state
  const [shareReel, setShareReel] = useState<ReelItem | null>(null);

  // Report Modal state
  const [reportReel, setReportReel] = useState<ReelItem | null>(null);

  // Upload Reel Modal state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploadCaption, setUploadCaption] = useState('');
  const [uploadHashtags, setUploadHashtags] = useState('');
  const [uploadDuration, setUploadDuration] = useState(0);
  const [uploadPreviewTime, setUploadPreviewTime] = useState(0);
  const [uploadPreviewUrl, setUploadPreviewUrl] = useState<string | null>(null);
  const [uploadVideoDataUrl, setUploadVideoDataUrl] = useState<string | null>(null);
  const [uploadCompressed, setUploadCompressed] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const activeReel = reels[activeIndex] || reels[0] || null;
  const activeCommentReel = commentReelId
    ? reels.find((r) => r.id === commentReelId) || null
    : null;

  // Keep animated / real video timeline ticking cleanly for active reel
  useEffect(() => {
    if (!activeReel) return;
    const playing = isPlayingMap[activeReel.id] !== false;
    if (!playing) return;

    const timer = window.setInterval(() => {
      const realVideo = videoRefs.current[activeReel.id];
      if (realVideo && !Number.isNaN(realVideo.currentTime) && !activeReel.videoUrl.startsWith('animated://')) {
        setProgressMap((prev) => ({
          ...prev,
          [activeReel.id]: realVideo.currentTime,
        }));
      } else {
        setProgressMap((prev) => {
          const cur = prev[activeReel.id] || 0;
          const next = cur + 1 >= activeReel.durationSeconds ? 0 : cur + 1;
          return { ...prev, [activeReel.id]: next };
        });
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [activeReel, isPlayingMap]);

  const handleFeedScroll = () => {
    const container = feedRef.current;
    if (!container || container.clientHeight === 0) return;
    const idx = Math.round(container.scrollTop / container.clientHeight);
    if (idx >= 0 && idx < reels.length && idx !== activeIndex) {
      setActiveIndex(idx);
    }
  };

  const scrollToIndex = (idx: number) => {
    const container = feedRef.current;
    if (!container) return;
    const bounded = Math.max(0, Math.min(reels.length - 1, idx));
    container.scrollTo({
      top: bounded * container.clientHeight,
      behavior: 'smooth',
    });
    setActiveIndex(bounded);
  };

  const handleLike = async (reel: ReelItem, forceLike = false) => {
    if (!currentUser) {
      onRequireAccount('Create Account to interact — sign up to like reels.');
      return;
    }
    if (forceLike) {
      setHeartBurstReelId(reel.id);
      window.setTimeout(() => setHeartBurstReelId(null), 650);
    }
    const resp = await fetch(`/api/reels/${encodeURIComponent(reel.id)}/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: currentUser.id, forceLike }),
    });
    if (resp.ok) {
      onReelMutated();
    }
  };

  const handleTapStage = (reel: ReelItem) => {
    const now = Date.now();
    if (lastTapRef.current && lastTapRef.current.id === reel.id && now - lastTapRef.current.at < 320) {
      lastTapRef.current = null;
      void handleLike(reel, true);
      return;
    }
    lastTapRef.current = { id: reel.id, at: now };
    togglePlay(reel);
  };

  const togglePlay = (reel: ReelItem) => {
    const currentlyPlaying = isPlayingMap[reel.id] !== false;
    const nextPlaying = !currentlyPlaying;
    setIsPlayingMap((prev) => ({ ...prev, [reel.id]: nextPlaying }));
    const realVideo = videoRefs.current[reel.id];
    if (realVideo) {
      if (nextPlaying) {
        realVideo.play().catch(() => {});
      } else {
        realVideo.pause();
      }
    }
  };

  const handleSeek = (reel: ReelItem, nextSec: number) => {
    const clamped = Math.max(0, Math.min(reel.durationSeconds, nextSec));
    setProgressMap((prev) => ({ ...prev, [reel.id]: clamped }));
    const realVideo = videoRefs.current[reel.id];
    if (realVideo) {
      realVideo.currentTime = clamped;
    }
  };

  const handleDownloadWatermarked = async (reel: ReelItem) => {
    setDownloadStatus('Adding Watermark...');
    try {
      await exportWatermarkedReelDownload({
        videoUrl: reel.videoUrl,
        posterUrl: reel.posterUrl,
        title: reel.title,
        username: reel.authorUsername,
      });
      setDownloadStatus('Downloaded with StreamWilly watermark ✅');
      onShowToast('Downloaded with StreamWilly watermark ✅');
      window.setTimeout(() => setDownloadStatus(null), 3200);
    } catch {
      // Fallback: guarantee persistent StreamWilly overlay div on player
      setFallbackOverlayReelId(reel.id);
      setDownloadStatus(null);
      onShowToast('StreamWilly watermark overlay active on player.');
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCommentReel) return;
    if (!currentUser) {
      onRequireAccount('Create Account to interact — sign up to post comments.');
      return;
    }
    setCommentError(null);
    const trimmed = commentInput.trim();
    if (!trimmed) return;

    const safety = checkContentSafety([trimmed]);
    if (!safety.safe) {
      setCommentError('Comment blocked for violating community guidelines.');
      return;
    }

    const endpoint = replyingTo
      ? `/api/reels/${encodeURIComponent(activeCommentReel.id)}/comments/${encodeURIComponent(replyingTo.commentId)}/replies`
      : `/api/reels/${encodeURIComponent(activeCommentReel.id)}/comments`;

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: currentUser.id, text: trimmed }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      setCommentError(data.error || 'Unable to post comment.');
      return;
    }

    setCommentInput('');
    setReplyingTo(null);
    onReelMutated();
  };

  const handleReportSubmit = async (reason: string) => {
    if (!reportReel) return;
    const resp = await fetch(
      `/api/reels/${encodeURIComponent(reportReel.id)}/report`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser?.id || `guest-${Math.random().toString(36).slice(2, 8)}`,
          reason,
        }),
      }
    );
    const data = await resp.json();
    setReportReel(null);
    if (resp.ok) {
      onShowToast(
        data.autoHidden
          ? 'Reel auto-hidden after 3 reports and sent to Admin.'
          : `Report submitted (${data.reportCount}/3 before auto-hide).`
      );
      onReelMutated();
    }
  };

  const handleOpenUploadModal = () => {
    if (!currentUser) {
      onRequireAccount('Create Account to interact — create an account to post reels.');
      return;
    }
    setUploadError(null);
    setUploadStatusText(null);
    setUploadOpen(true);
  };

  const handleVideoFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    setUploadStatusText('Reading video metadata...');

    const tempUrl = URL.createObjectURL(file);
    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.src = tempUrl;

    const detectedDuration = await new Promise<number>((resolve) => {
      probe.onloadedmetadata = () => {
        resolve(Number.isFinite(probe.duration) ? Math.round(probe.duration) : 35);
      };
      probe.onerror = () => resolve(35);
      window.setTimeout(() => resolve(35), 2500);
    });

    const durationCheck = validateReelDuration(detectedDuration);
    if (!durationCheck.valid) {
      setUploadError(
        durationCheck.error || 'Reel too long. Max is 5 minutes. Please trim your video.'
      );
      setUploadDuration(detectedDuration);
      setUploadPreviewUrl(null);
      setUploadVideoDataUrl(null);
      setUploadStatusText(null);
      URL.revokeObjectURL(tempUrl);
      return;
    }

    setUploadDuration(detectedDuration);
    setUploadPreviewUrl(tempUrl);
    setUploadPreviewTime(0);
    setUploadStatusText('Compressing video for fast mobile playback...');

    const { blob, compressed } = await compressReelVideo(file);
    setUploadCompressed(compressed);

    if (blob.size <= 18 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setUploadVideoDataUrl(reader.result);
        }
      };
      reader.readAsDataURL(blob);
    }

    setUploadStatusText(
      compressed
        ? 'Compressed cleanly while keeping visual quality.'
        : 'Ready to post.'
    );
  };

  const handlePublishReel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAccount('Create Account to interact');
      return;
    }
    setUploadError(null);

    const durCheck = validateReelDuration(uploadDuration);
    if (!durCheck.valid) {
      setUploadError(
        durCheck.error || 'Reel too long. Max is 5 minutes. Please trim your video.'
      );
      return;
    }

    const safety = checkContentSafety([
      uploadTitle,
      uploadDescription,
      uploadCaption,
      uploadHashtags,
    ]);
    if (!safety.safe) {
      setUploadError('Your reel was blocked for violating community guidelines.');
      return;
    }

    setUploading(true);
    try {
      const resp = await fetch('/api/reels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          authorId: currentUser.id,
          title: uploadTitle.trim() || uploadCaption.trim().slice(0, 50),
          description: uploadDescription.trim() || uploadCaption.trim(),
          caption: uploadCaption.trim(),
          hashtags: uploadHashtags.trim(),
          durationSeconds: uploadDuration,
          compressed: uploadCompressed,
          videoData: uploadVideoDataUrl,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setUploadError(
          data.error || 'Your reel was blocked for violating community guidelines.'
        );
        return;
      }

      setUploadOpen(false);
      setUploadTitle('');
      setUploadDescription('');
      setUploadCaption('');
      setUploadHashtags('');
      setUploadDuration(0);
      setUploadPreviewUrl(null);
      setUploadVideoDataUrl(null);
      setUploadStatusText(null);
      onShowToast('Reel published to FunZone!');
      onReelMutated();
      window.setTimeout(() => scrollToIndex(0), 100);
    } catch {
      setUploadError('Unable to upload reel.');
    } finally {
      setUploading(false);
    }
  };

  const handleShareNativeOrLink = async (reel: ReelItem, platform?: string) => {
    const shareUrl = `${window.location.origin}/?reel=${encodeURIComponent(reel.id)}`;
    const shareText = `Watch @${reel.authorUsername}'s reel "${reel.title}" on StreamWilly`;

    if (platform === 'native' && navigator.share) {
      try {
        await navigator.share({ title: reel.title, text: shareText, url: shareUrl });
        setShareReel(null);
        return;
      } catch {
        // user cancelled share
      }
    }

    if (platform === 'copy') {
      await navigator.clipboard?.writeText(shareUrl).catch(() => {});
      onShowToast('Reel link copied!');
      setShareReel(null);
      return;
    }

    if (platform === 'whatsapp') {
      window.open(
        `https://wa.me/?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`,
        '_blank',
        'noopener,noreferrer'
      );
    } else if (platform === 'facebook') {
      window.open(
        `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`,
        '_blank',
        'noopener,noreferrer'
      );
    } else {
      await navigator.clipboard?.writeText(shareUrl).catch(() => {});
      onShowToast(`Link copied for ${platform}!`);
    }
    setShareReel(null);
  };

  return (
    <div className="relative w-full h-[calc(100dvh-64px)] bg-[#0A0A0A] overflow-hidden">
      {/* Top Overlay Header */}
      <header className="absolute top-0 inset-x-0 z-30 px-4 py-3 flex items-center justify-between gap-2 bg-gradient-to-b from-black/80 via-black/40 to-transparent pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          <span className="font-display text-lg font-extrabold tracking-tight text-white">
            Fun<span className="text-[#E50914]">Zone</span>
          </span>
        </div>

        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="Open notifications"
            className="relative min-h-[42px] min-w-[42px] rounded-full bg-black/50 hover:bg-black/75 border border-white/15 flex items-center justify-center text-white"
          >
            <Bell className="w-5 h-5" />
            {unreadNotificationCount > 0 && (
              <span
                data-testid="notif-red-dot"
                className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-[#E50914] ring-2 ring-black"
              />
            )}
          </button>

          <button
            type="button"
            onClick={handleOpenUploadModal}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Post Reel</span>
          </button>
        </div>
      </header>

      {/* Download Watermark Progress Banner */}
      {downloadStatus && (
        <div
          role="status"
          className="absolute top-16 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-xl bg-[#141414]/95 border border-white/20 text-xs font-semibold text-white shadow-lg whitespace-nowrap"
        >
          {downloadStatus}
        </div>
      )}

      {/* Vertical TikTok-Style Snap Feed */}
      <div
        ref={feedRef}
        onScroll={handleFeedScroll}
        data-testid="funzone-vertical-feed"
        className="w-full h-full overflow-y-auto snap-y snap-mandatory no-scrollbar"
      >
        {reels.map((reel, index) => {
          const isPlaying = isPlayingMap[reel.id] !== false;
          const currentSec = progressMap[reel.id] || 0;
          const likedByMe = currentUser ? reel.likes.includes(currentUser.id) : false;
          const followingAuthor =
            currentUser && reel.authorId !== currentUser.id
              ? isFollowing(currentUser.id, reel.authorId, follows)
              : false;
          const isLongReel = reel.durationSeconds > LONG_REEL_THRESHOLD_SECONDS;
          const totalComments =
            reel.comments.length +
            reel.comments.reduce((acc, c) => acc + c.replies.length, 0);

          return (
            <section
              key={reel.id}
              data-testid={`reel-slide-${reel.id}`}
              className="relative w-full h-[calc(100dvh-64px)] snap-start snap-always overflow-hidden bg-[#0A0A0A] flex items-center justify-center"
            >
              {/* Video or Animated Poster Stage */}
              <div
                onClick={() => handleTapStage(reel)}
                className="relative w-full max-w-lg h-full bg-black cursor-pointer select-none overflow-hidden"
              >
                {!reel.videoUrl.startsWith('animated://') ? (
                  <video
                    ref={(el) => {
                      videoRefs.current[reel.id] = el;
                    }}
                    src={reel.videoUrl}
                    poster={reel.posterUrl}
                    muted={muted}
                    loop
                    playsInline
                    autoPlay={index === activeIndex}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="relative w-full h-full overflow-hidden">
                    <img
                      src={reel.posterUrl}
                      alt={reel.title}
                      referrerPolicy="no-referrer"
                      className={`w-full h-full object-cover transition-transform duration-1000 ${
                        isPlaying ? 'scale-105' : 'scale-100 brightness-75'
                      }`}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-black/50" />
                  </div>
                )}

                {/* Pause Overlay Indicator */}
                {!isPlaying && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                    <span className="w-16 h-16 rounded-full bg-black/60 border border-white/25 flex items-center justify-center text-white">
                      <Play className="w-7 h-7 fill-current ml-1" />
                    </span>
                  </div>
                )}

                {/* Double-Tap Heart Animation */}
                {heartBurstReelId === reel.id && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
                    <Heart className="w-24 h-24 text-[#E50914] fill-current animate-ping" />
                  </div>
                )}

                {/* Top-Right Duration Badge & Long Reel Label */}
                <div className="absolute top-16 right-3 z-20 flex flex-col items-end gap-1.5 pointer-events-none">
                  <span className="px-2.5 py-1 rounded-lg bg-black/70 border border-white/15 text-xs font-mono-tabular font-bold text-white">
                    {formatReelClock(reel.durationSeconds)}
                  </span>
                  {isLongReel && (
                    <span className="px-2.5 py-1 rounded-lg bg-[#E50914] text-[10px] font-bold text-white whitespace-nowrap">
                      Long Reel - 5 Min Max
                    </span>
                  )}
                </div>

                {/* Non-Removable Bottom-Right StreamWilly Watermark Overlay (pointer-events: none) */}
                <div
                  aria-hidden="true"
                  data-testid="reel-player-watermark"
                  className="absolute bottom-14 right-3 z-20 pointer-events-none select-none flex flex-col items-end"
                  style={{ opacity: fallbackOverlayReelId === reel.id ? 0.95 : 0.85 }}
                >
                  <span
                    className="text-sm font-extrabold tracking-tight text-white"
                    style={{ textShadow: '0 2px 6px rgba(0,0,0,0.95)' }}
                  >
                    ▶ StreamWilly
                  </span>
                  {fallbackOverlayReelId === reel.id && (
                    <span
                      className="text-[11px] font-semibold text-white/90"
                      style={{ textShadow: '0 1px 4px rgba(0,0,0,0.95)' }}
                    >
                      @{reel.authorUsername} - StreamWilly
                    </span>
                  )}
                </div>

                {/* Bottom-Left Creator Info, Follow & Caption */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-14 left-3 right-20 z-20 space-y-2"
                >
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <img
                      src={reel.authorAvatarUrl}
                      alt={reel.authorUsername}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 rounded-full object-cover border border-white/40 bg-neutral-800 shrink-0"
                    />
                    <span className="font-display text-sm font-bold text-white">
                      @{reel.authorUsername}
                    </span>
                    {(!currentUser || reel.authorId !== currentUser.id) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!currentUser) {
                            onRequireAccount('Create Account to interact — sign up to follow creators.');
                            return;
                          }
                          onToggleFollow(reel.authorId);
                        }}
                        className={`min-h-[30px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                          followingAuthor
                            ? 'bg-white/20 text-white'
                            : 'bg-[#E50914] text-white'
                        }`}
                      >
                        {followingAuthor ? 'Following' : 'Follow'}
                      </button>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm font-semibold text-white line-clamp-1">
                    {reel.title}
                  </p>
                  <p className="text-xs text-neutral-200 line-clamp-2">
                    {reel.caption}{' '}
                    <span className="text-[#ff6b72] font-medium">
                      {reel.hashtags.join(' ')}
                    </span>
                  </p>
                </div>

                {/* Right Action Column (Like, Comment, Share, Download, Follow, Report) */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-24 right-2.5 z-30 flex flex-col items-center gap-3.5"
                >
                  <button
                    type="button"
                    onClick={() => handleLike(reel, false)}
                    aria-label={`Like reel ${reel.title}`}
                    className="flex flex-col items-center gap-1 min-w-[44px]"
                  >
                    <span
                      className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors ${
                        likedByMe
                          ? 'bg-[#E50914] text-white'
                          : 'bg-black/55 hover:bg-black/75 border border-white/15 text-white'
                      }`}
                    >
                      <Heart className={`w-5 h-5 ${likedByMe ? 'fill-current' : ''}`} />
                    </span>
                    <span className="text-[11px] font-bold text-white tabular-nums">
                      {reel.likes.length}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCommentError(null);
                      setReplyingTo(null);
                      setCommentReelId(reel.id);
                    }}
                    aria-label={`Comments for ${reel.title}`}
                    className="flex flex-col items-center gap-1 min-w-[44px]"
                  >
                    <span className="w-11 h-11 rounded-full bg-black/55 hover:bg-black/75 border border-white/15 flex items-center justify-center text-white">
                      <MessageCircle className="w-5 h-5" />
                    </span>
                    <span className="text-[11px] font-bold text-white tabular-nums">
                      {totalComments}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShareReel(reel)}
                    aria-label={`Share ${reel.title}`}
                    className="flex flex-col items-center gap-1 min-w-[44px]"
                  >
                    <span className="w-11 h-11 rounded-full bg-black/55 hover:bg-black/75 border border-white/15 flex items-center justify-center text-white">
                      <Share2 className="w-5 h-5" />
                    </span>
                    <span className="text-[11px] font-semibold text-white">Share</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDownloadWatermarked(reel)}
                    aria-label={`Download ${reel.title}`}
                    className="flex flex-col items-center gap-1 min-w-[44px]"
                  >
                    <span className="w-11 h-11 rounded-full bg-black/55 hover:bg-black/75 border border-white/15 flex items-center justify-center text-white">
                      <Download className="w-5 h-5" />
                    </span>
                    <span className="text-[11px] font-semibold text-white">Save</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!currentUser) {
                        onRequireAccount('Create Account to interact — sign up to follow creators.');
                        return;
                      }
                      onToggleFollow(reel.authorId);
                    }}
                    aria-label={followingAuthor ? `Unfollow ${reel.authorUsername}` : `Follow ${reel.authorUsername}`}
                    className="flex flex-col items-center gap-1 min-w-[44px]"
                  >
                    <span
                      className={`w-10 h-10 rounded-full flex items-center justify-center border ${
                        followingAuthor
                          ? 'bg-emerald-600/80 border-emerald-400 text-white'
                          : 'bg-black/55 border-white/15 text-white'
                      }`}
                    >
                      {followingAuthor ? (
                        <UserCheck className="w-4 h-4" />
                      ) : (
                        <UserPlus className="w-4 h-4" />
                      )}
                    </span>
                    <span className="text-[10px] font-semibold text-white">
                      {followingAuthor ? 'Mutual' : 'Follow'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setReportReel(reel)}
                    aria-label={`Report ${reel.title}`}
                    className="flex flex-col items-center gap-0.5 min-w-[44px]"
                  >
                    <span className="w-9 h-9 rounded-full bg-black/55 hover:bg-red-600/70 border border-white/15 flex items-center justify-center text-neutral-300 hover:text-white">
                      <Flag className="w-4 h-4" />
                    </span>
                    <span className="text-[10px] text-neutral-300">Report</span>
                  </button>
                </div>

                {/* Bottom Timeline Slider + Play/Pause + Mute */}
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute bottom-2 inset-x-3 z-30 flex items-center gap-2 bg-black/55 backdrop-blur-sm border border-white/10 rounded-xl px-2.5 py-1.5"
                >
                  <button
                    type="button"
                    onClick={() => togglePlay(reel)}
                    aria-label={isPlaying ? 'Pause reel' : 'Play reel'}
                    className="min-h-[32px] min-w-[32px] rounded-lg hover:bg-white/10 flex items-center justify-center text-white"
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
                  </button>
                  <span className="text-[11px] font-mono-tabular text-neutral-200">
                    {formatReelClock(currentSec)}
                  </span>
                  <input
                    type="range"
                    aria-label="Reel timeline slider"
                    min={0}
                    max={Math.max(1, reel.durationSeconds)}
                    value={Math.floor(currentSec)}
                    onChange={(e) => handleSeek(reel, Number(e.target.value))}
                    className="flex-1 h-1.5 accent-[#E50914] bg-white/25 rounded-full cursor-pointer"
                  />
                  <span className="text-[11px] font-mono-tabular text-neutral-400">
                    {formatReelClock(reel.durationSeconds)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    aria-label={muted ? 'Unmute reel' : 'Mute reel'}
                    className="min-h-[32px] min-w-[32px] rounded-lg hover:bg-white/10 flex items-center justify-center text-white"
                  >
                    {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Desktop Quick Up/Down Swipe Controls */}
              <div className="hidden sm:flex flex-col gap-2 ml-4">
                <button
                  type="button"
                  onClick={() => scrollToIndex(activeIndex - 1)}
                  disabled={activeIndex === 0}
                  aria-label="Previous reel"
                  className="w-11 h-11 rounded-full bg-[#1C1C1E] hover:bg-[#2A2A2E] disabled:opacity-35 border border-white/10 flex items-center justify-center text-white"
                >
                  <ChevronUp className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToIndex(activeIndex + 1)}
                  disabled={activeIndex >= reels.length - 1}
                  aria-label="Next reel"
                  className="w-11 h-11 rounded-full bg-[#1C1C1E] hover:bg-[#2A2A2E] disabled:opacity-35 border border-white/10 flex items-center justify-center text-white"
                >
                  <ChevronDown className="w-5 h-5" />
                </button>
              </div>
            </section>
          );
        })}

        {reels.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center space-y-3">
            <p className="text-base font-bold text-white">No reels live right now</p>
            <p className="text-xs text-neutral-400">
              Be the first creator to post a reel up to 5 minutes long.
            </p>
            <button
              type="button"
              onClick={handleOpenUploadModal}
              className="min-h-[44px] px-5 rounded-xl bg-[#E50914] text-white text-sm font-semibold"
            >
              Post a Reel
            </button>
          </div>
        )}
      </div>

      {/* Upload Reel Modal (Max 5 Minutes + Community Guidelines + Safety Check) */}
      {uploadOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Upload Reel"
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
        >
          <div className="w-full max-w-md max-h-[88vh] overflow-y-auto rounded-3xl bg-[#141414] border border-white/15 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-white">
                Post Reel (5 Min Max)
              </h2>
              <button
                type="button"
                onClick={() => setUploadOpen(false)}
                aria-label="Close upload modal"
                className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 flex items-center justify-center text-neutral-400"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mandatory Community Rules Notice */}
            <div className="rounded-2xl bg-[#450A0E]/50 border border-[#E50914]/40 p-3 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#ff6b72] shrink-0 mt-0.5" />
              <p className="text-xs text-neutral-200 leading-relaxed">
                No sexual content, no nudity, no hate, no violence. Violators will be banned.
              </p>
            </div>

            <form onSubmit={handlePublishReel} className="space-y-3">
              {/* Video Source Buttons: Gallery / Camera */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="min-h-[46px] rounded-xl bg-[#1C1C1E] hover:bg-[#262629] border border-white/15 text-xs font-semibold text-white inline-flex items-center justify-center gap-2"
                >
                  <Upload className="w-4 h-4 text-[#E50914]" />
                  <span>Gallery Video</span>
                </button>
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="min-h-[46px] rounded-xl bg-[#1C1C1E] hover:bg-[#262629] border border-white/15 text-xs font-semibold text-white inline-flex items-center justify-center gap-2"
                >
                  <Camera className="w-4 h-4 text-[#E50914]" />
                  <span>Camera</span>
                </button>
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="video/*"
                  onChange={handleVideoFilePicked}
                  className="sr-only"
                  aria-label="Choose video from gallery"
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="video/*"
                  capture="environment"
                  onChange={handleVideoFilePicked}
                  className="sr-only"
                  aria-label="Record video with camera"
                />
              </div>

              {/* Preview with 0:00 / 5:00 & Progress Bar */}
              <div className="rounded-2xl bg-[#0A0A0A] border border-white/10 p-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-neutral-400">Preview Duration Limit</span>
                  <span className="font-mono-tabular font-bold text-white">
                    {formatReelClock(uploadDuration > 0 ? uploadPreviewTime : 0)} / 5:00
                    {uploadDuration > 0 ? ` (Clip ${formatReelClock(uploadDuration)})` : ''}
                  </span>
                </div>
                {uploadPreviewUrl && (
                  <video
                    src={uploadPreviewUrl}
                    controls
                    onTimeUpdate={(ev) =>
                      setUploadPreviewTime(Math.floor(ev.currentTarget.currentTime))
                    }
                    className="w-full max-h-44 rounded-xl bg-black object-cover"
                  />
                )}
                <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full bg-[#E50914] transition-all"
                    style={{
                      width: `${Math.min(
                        100,
                        (uploadDuration / MAX_REEL_DURATION_SECONDS) * 100
                      )}%`,
                    }}
                  />
                </div>
                {uploadStatusText && (
                  <p className="text-[11px] text-emerald-400">{uploadStatusText}</p>
                )}
              </div>

              <div>
                <label className="block text-[11px] text-neutral-400 mb-1">
                  Video Title
                </label>
                <input
                  type="text"
                  required
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="Give your reel a title..."
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] text-neutral-400 mb-1">
                  Caption
                </label>
                <textarea
                  rows={2}
                  required
                  value={uploadCaption}
                  onChange={(e) => setUploadCaption(e.target.value)}
                  placeholder="Write a caption..."
                  className="w-full px-3 py-2 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-neutral-400 mb-1">
                    Hashtags
                  </label>
                  <input
                    type="text"
                    value={uploadHashtags}
                    onChange={(e) => setUploadHashtags(e.target.value)}
                    placeholder="#action #cinema"
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-neutral-400 mb-1">
                    Clip Duration (sec, max 300)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={600}
                    required
                    value={uploadDuration || ''}
                    onChange={(e) => setUploadDuration(Number(e.target.value))}
                    placeholder="e.g. 45 or 180"
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-neutral-400 mb-1">
                  Description
                </label>
                <input
                  type="text"
                  value={uploadDescription}
                  onChange={(e) => setUploadDescription(e.target.value)}
                  placeholder="Optional behind-the-scenes details..."
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-sm text-white"
                />
              </div>

              {uploadError && (
                <p
                  role="alert"
                  className="text-xs font-semibold text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2"
                >
                  {uploadError}
                </p>
              )}

              <button
                type="submit"
                disabled={uploading}
                className="w-full min-h-[46px] rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-50 text-white text-sm font-semibold"
              >
                {uploading ? 'Checking Safety & Publishing...' : 'Post Reel'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Threaded Comments Bottom Sheet */}
      {activeCommentReel && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Reel Comments"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center"
        >
          <div className="w-full max-w-md h-[72vh] rounded-t-3xl sm:rounded-3xl bg-[#141414] border border-white/15 flex flex-col overflow-hidden">
            <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-white">
                Comments ({activeCommentReel.comments.length})
              </h3>
              <button
                type="button"
                onClick={() => setCommentReelId(null)}
                aria-label="Close comments"
                className="min-h-[36px] min-w-[36px] rounded-full hover:bg-white/10 flex items-center justify-center text-neutral-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {activeCommentReel.comments.length === 0 ? (
                <p className="text-xs text-neutral-400 text-center py-8">
                  No comments yet. Start the conversation!
                </p>
              ) : (
                activeCommentReel.comments.map((cmt) => (
                  <div key={cmt.id} className="space-y-2.5">
                    <div className="flex items-start gap-2.5">
                      <img
                        src={cmt.avatarUrl}
                        alt={cmt.username}
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded-full object-cover shrink-0 bg-neutral-800"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-neutral-200">
                          @{cmt.username}
                        </p>
                        <p className="text-xs text-white mt-0.5">{cmt.text}</p>
                        <button
                          type="button"
                          onClick={() => {
                            if (!currentUser) {
                              onRequireAccount('Create Account to interact — sign up to reply.');
                              return;
                            }
                            setReplyingTo({
                              commentId: cmt.id,
                              username: cmt.username,
                            });
                          }}
                          className="text-[11px] font-semibold text-neutral-400 hover:text-white mt-1 inline-flex items-center gap-1"
                        >
                          <Reply className="w-3 h-3" />
                          <span>Reply</span>
                        </button>
                      </div>
                    </div>

                    {cmt.replies.length > 0 && (
                      <div className="pl-9 space-y-2 border-l border-white/10 ml-4">
                        {cmt.replies.map((rep) => (
                          <div key={rep.id} className="flex items-start gap-2">
                            <img
                              src={rep.avatarUrl}
                              alt={rep.username}
                              referrerPolicy="no-referrer"
                              className="w-6 h-6 rounded-full object-cover shrink-0 bg-neutral-800"
                            />
                            <div className="min-w-0">
                              <p className="text-[11px] font-bold text-neutral-300">
                                @{rep.username}
                              </p>
                              <p className="text-xs text-neutral-100">{rep.text}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="p-3 border-t border-white/10 bg-[#0F0F10] space-y-2">
              {commentError && (
                <p className="text-xs text-red-400">{commentError}</p>
              )}
              {replyingTo && (
                <div className="flex items-center justify-between text-[11px] text-neutral-300 bg-white/5 px-3 py-1 rounded-lg">
                  <span>Replying to @{replyingTo.username}</span>
                  <button
                    type="button"
                    onClick={() => setReplyingTo(null)}
                    className="text-neutral-400 hover:text-white"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {currentUser ? (
                <form onSubmit={handleCommentSubmit} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    placeholder={
                      replyingTo
                        ? `Reply to @${replyingTo.username}...`
                        : 'Add a comment...'
                    }
                    className="flex-1 min-h-[42px] px-3.5 rounded-full bg-[#1C1C1E] border border-white/10 text-xs text-white focus:outline-none focus:border-[#E50914]"
                  />
                  <button
                    type="submit"
                    aria-label="Send comment"
                    className="w-10 h-10 rounded-full bg-[#E50914] text-white flex items-center justify-center shrink-0"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onRequireAccount('Create Account to interact — create an account to comment or reply.')
                  }
                  className="w-full min-h-[42px] rounded-xl bg-[#E50914] text-white text-xs font-semibold"
                >
                  Create Account to interact
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Share Bottom Sheet (WhatsApp, Facebook, Instagram, TikTok, Copy Link + Web Share API) */}
      {shareReel && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share Reel"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-3xl bg-[#141414] border border-white/15 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">
                Share Reel
              </h3>
              <button
                type="button"
                onClick={() => setShareReel(null)}
                aria-label="Close share sheet"
                className="min-h-[36px] min-w-[36px] rounded-full hover:bg-white/10 flex items-center justify-center text-neutral-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {['WhatsApp', 'Facebook', 'Instagram', 'TikTok'].map((platform) => (
                <button
                  key={platform}
                  type="button"
                  onClick={() =>
                    handleShareNativeOrLink(shareReel, platform.toLowerCase())
                  }
                  className="min-h-[44px] rounded-xl bg-[#1C1C1E] hover:bg-[#27272A] border border-white/10 text-xs font-semibold text-white"
                >
                  Share to {platform}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleShareNativeOrLink(shareReel, 'copy')}
                className="min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Link</span>
              </button>
              <button
                type="button"
                onClick={() => handleShareNativeOrLink(shareReel, 'native')}
                className="min-h-[44px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                <span>System Share</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Reel Modal (3 Reports = Auto-Hide & Admin Review) */}
      {reportReel && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Report Reel"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-3xl bg-[#141414] border border-white/15 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-[#E50914]" />
                <h3 className="font-display text-base font-bold text-white">
                  Report Reel
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReportReel(null)}
                aria-label="Close report dialog"
                className="min-h-[36px] min-w-[36px] rounded-full hover:bg-white/10 flex items-center justify-center text-neutral-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-neutral-400">
              Reels reported by 3 users are automatically hidden and sent to Admin for review.
            </p>
            <div className="space-y-2">
              {REPORT_REASONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => handleReportSubmit(reason)}
                  className="w-full min-h-[44px] px-4 rounded-xl bg-[#1C1C1E] hover:bg-red-500/20 border border-white/10 text-left text-xs font-semibold text-white"
                >
                  {reason}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

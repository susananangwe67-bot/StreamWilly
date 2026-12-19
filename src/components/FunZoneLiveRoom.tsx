import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Coins,
  Eye,
  Gift,
  Heart,
  MicOff,
  Music,
  Send,
  Settings,
  Share2,
  Smile,
  Square,
  UserCheck,
  VideoOff,
  X,
} from 'lucide-react';
import {
  syncCreatorFollowToFirestore,
  syncLiveChatToFirestore,
  syncLiveGiftToFirestore,
  syncLiveRoomToFirestore,
} from '../firebase';
import type {
  LiveChatMessage,
  LiveGiftKey,
  LiveRoomItem,
  MovieItem,
  UserLiveStats,
} from '../types/streamwilly';
import { resolveLiveAssetUrl } from '../utils/liveAssets';
import {
  getCameraEffectFilter,
  liveAudioEngine,
  type CameraEffectKey,
  type FunnySoundItem,
  type LiveMusicTrack,
} from '../utils/liveAudio';
import {
  JITSI_FALLBACK_DOMAINS,
  LIVE_GIFT_CATALOG,
  buildJitsiEmbedUrl,
  formatViewerCount,
  getLiveGiftMeta,
  isAllowedJitsiOrigin,
} from '../utils/liveStream';
import { LiveSettingsSheet } from './LiveSettingsSheet';

interface TapHeartBurst {
  id: string;
  x: number;
  y: number;
  drift: number;
  color: string;
}

interface FlyingGiftBurst {
  id: string;
  senderName: string;
  giftKey: LiveGiftKey;
  label: string;
  emoji: string;
  coins: number;
}

interface SoundFxBurst {
  id: string;
  emoji: string;
  label: string;
}

interface FunZoneLiveRoomProps {
  initialRoom: LiveRoomItem;
  initialMessages: LiveChatMessage[];
  viewerId: string;
  viewerName: string;
  userStats: UserLiveStats;
  initialFollowingHost: boolean;
  movies?: MovieItem[];
  syncError?: string | null;
  onRetrySync?: () => void;
  onUserStatsChange: (next: UserLiveStats) => void;
  onExitRoom: (endedRoomId?: string) => void;
  onShowToast: (msg: string) => void;
}

const USERNAME_COLORS = ['#FACC15', '#F472B6', '#60A5FA'] as const;
const QUICK_EMOJIS = ['🔥', '😂', '❤️', '🙌', '🎉', '👑', '💯', '😍'] as const;

function getUsernameColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return USERNAME_COLORS[Math.abs(hash) % USERNAME_COLORS.length];
}

function getEmbeddableMovieUrl(movie: MovieItem): { kind: 'video' | 'iframe'; url: string } | null {
  const mp4 = String(movie.videoUrl || '').trim();
  if (mp4 && /\.(mp4|webm|ogg|m3u8)(\?|$)/i.test(mp4)) {
    return { kind: 'video', url: mp4 };
  }
  const yt = String(movie.youtubeId || '').trim();
  if (yt) {
    return {
      kind: 'iframe',
      url: `https://www.youtube.com/embed/${encodeURIComponent(yt)}?autoplay=1&rel=0&playsinline=1`,
    };
  }
  if (mp4 && /^https?:\/\//i.test(mp4)) {
    return { kind: 'iframe', url: mp4 };
  }
  return null;
}

export const FunZoneLiveRoom: React.FC<FunZoneLiveRoomProps> = ({
  initialRoom,
  initialMessages,
  viewerId,
  viewerName,
  userStats,
  initialFollowingHost,
  movies = [],
  syncError,
  onRetrySync,
  onUserStatsChange,
  onExitRoom,
  onShowToast,
}) => {
  const [room, setRoom] = useState<LiveRoomItem>(initialRoom);
  const [messages, setMessages] = useState<LiveChatMessage[]>(initialMessages);
  const [followingHost, setFollowingHost] = useState(initialFollowingHost);

  const isHost = room.hostId === viewerId;

  // Camera, mic, quality & effects
  const [cameraOff, setCameraOff] = useState<boolean>(false);
  const [micOff, setMicOff] = useState<boolean>(!isHost);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [resolution, setResolution] = useState<480 | 720>(480);
  const [cameraEffect, setCameraEffect] = useState<CameraEffectKey>('normal');
  const [hostLocalStream, setHostLocalStream] = useState<MediaStream | null>(null);

  // Music & Funny Sounds
  const [activeMusic, setActiveMusic] = useState<LiveMusicTrack | null>(null);
  const [musicVolume, setMusicVolume] = useState<number>(0.45);
  const [soundBurst, setSoundBurst] = useState<SoundFxBurst | null>(null);

  // Movie / Screen share inside Live
  const [activeMovie, setActiveMovie] = useState<MovieItem | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [localVideoUrl, setLocalVideoUrl] = useState<string | null>(null);

  // Jitsi fallback & banner control (only 1 banner max, auto-hides after 3s if video works)
  const [jitsiVideoActive, setJitsiVideoActive] = useState(false);
  const [jitsiDomainIndex, setJitsiDomainIndex] = useState(0);
  const [jitsiLoadStatus, setJitsiLoadStatus] = useState<'loading' | 'loaded' | 'failed'>('loading');
  const [jitsiRetryNonce, setJitsiRetryNonce] = useState(0);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  // Comments, Emoji bar, Gifts, Hearts, Settings sheet
  const [chatText, setChatText] = useState('');
  const [showEmojiBar, setShowEmojiBar] = useState(false);
  const [showGiftTray, setShowGiftTray] = useState(false);
  const [sendingGift, setSendingGift] = useState<LiveGiftKey | null>(null);
  const [flyingGifts, setFlyingGifts] = useState<FlyingGiftBurst[]>([]);
  const [tapHearts, setTapHearts] = useState<TapHeartBurst[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<'main' | 'music' | 'movies'>('main');

  const stageRef = useRef<HTMLDivElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const hostVideoRef = useRef<HTMLVideoElement>(null);
  const screenVideoRef = useRef<HTMLVideoElement>(null);
  const localIdsRef = useRef<Set<string>>(new Set());
  const pendingLikeBatchRef = useRef(0);
  const likeFlushTimerRef = useRef<number | null>(null);

  const currentJitsiDomain =
    JITSI_FALLBACK_DOMAINS[jitsiDomainIndex] || JITSI_FALLBACK_DOMAINS[0];

  const hostAvatarUrl = resolveLiveAssetUrl(room.hostAvatar);
  const hostPosterUrl = resolveLiveAssetUrl(
    /\/(icon-|favicon)/i.test(room.hostPosterUrl || '')
      ? undefined
      : room.hostPosterUrl || room.hostAvatar
  );

  // Auto-scroll comments to bottom immediately when new comments arrive
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages.length]);

  // Stop music & streams cleanly on unmount
  useEffect(() => {
    return () => {
      liveAudioEngine.stopMusic();
      if (likeFlushTimerRef.current !== null) {
        window.clearTimeout(likeFlushTimerRef.current);
      }
      if (localVideoUrl) {
        URL.revokeObjectURL(localVideoUrl);
      }
    };
  }, [localVideoUrl]);

  // Automatic fallback: meet.jit.si -> 8x8.vc -> jitsi.riot.im if iframe takes > 8s to load
  useEffect(() => {
    if (jitsiLoadStatus !== 'loading') return;
    const timeoutId = window.setTimeout(() => {
      if (jitsiDomainIndex + 1 < JITSI_FALLBACK_DOMAINS.length) {
        setJitsiDomainIndex((prev) => prev + 1);
      } else {
        setJitsiLoadStatus('failed');
      }
    }, 8000);
    return () => window.clearTimeout(timeoutId);
  }, [jitsiLoadStatus, jitsiDomainIndex, jitsiRetryNonce]);

  // Hide "Check your internet" banner automatically after 3s once Live video/stage is running
  const showSingleErrorBanner =
    !bannerDismissed && (Boolean(syncError) || jitsiLoadStatus === 'failed');

  useEffect(() => {
    if (!showSingleErrorBanner) return;
    if (jitsiLoadStatus === 'loaded' || jitsiVideoActive || Boolean(hostLocalStream)) {
      const hideTimer = window.setTimeout(() => {
        setBannerDismissed(true);
      }, 3000);
      return () => window.clearTimeout(hideTimer);
    }
    return undefined;
  }, [showSingleErrorBanner, jitsiLoadStatus, jitsiVideoActive, hostLocalStream]);

  // Reset dismissal when a brand-new error happens
  useEffect(() => {
    if (jitsiLoadStatus === 'failed') {
      setBannerDismissed(false);
    }
  }, [jitsiLoadStatus]);

  // Listen for Jitsi postMessage video events from allowed domains
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (typeof event.origin !== 'string' || !isAllowedJitsiOrigin(event.origin)) {
        return;
      }
      try {
        const payload =
          typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (payload?.event === 'video-conference-joined' && payload?.hasRemoteVideo) {
          setJitsiVideoActive(true);
        }
      } catch {
        // ignore non-JSON messages
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  // Optional local camera preview (supports Camera Off + Flip Camera)
  useEffect(() => {
    if (
      !isHost ||
      cameraOff ||
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setHostLocalStream(null);
      return;
    }
    let cancelled = false;
    let acquired: MediaStream | null = null;
    navigator.mediaDevices
      .getUserMedia({
        video: {
          facingMode,
          height: { ideal: resolution },
        },
        audio: false,
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        acquired = stream;
        setHostLocalStream(stream);
      })
      .catch(() => {
        if (!cancelled) setHostLocalStream(null);
      });

    return () => {
      cancelled = true;
      if (acquired) {
        acquired.getTracks().forEach((t) => t.stop());
      }
    };
  }, [isHost, cameraOff, facingMode, resolution]);

  useEffect(() => {
    if (hostVideoRef.current && hostLocalStream) {
      hostVideoRef.current.srcObject = hostLocalStream;
    }
  }, [hostLocalStream]);

  useEffect(() => {
    if (screenVideoRef.current && screenStream) {
      screenVideoRef.current.srcObject = screenStream;
    }
  }, [screenStream]);

  // Background poll that NEVER deletes local/unsynced comments
  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const resp = await fetch(
          `/api/live/rooms/${encodeURIComponent(room.id)}?viewerId=${encodeURIComponent(
            viewerId
          )}&viewerName=${encodeURIComponent(viewerName)}`
        );
        if (!resp.ok || !active) return;
        const data = await resp.json();
        if (!active) return;
        if (data.room) {
          setRoom((prev) => ({
            ...data.room,
            likesCount: Math.max(prev.likesCount, Number(data.room.likesCount) || 0),
          }));
        }
        if (Array.isArray(data.messages)) {
          const serverMsgs = data.messages as LiveChatMessage[];
          setMessages((prev) => {
            const seen = new Set(serverMsgs.map((m) => m.id));
            const serverTextKeys = new Set(
              serverMsgs.map((m) => `${m.userId}|${m.text}`)
            );
            const unsyncedLocals = prev.filter(
              (m) =>
                localIdsRef.current.has(m.id) &&
                !seen.has(m.id) &&
                !serverTextKeys.has(`${m.userId}|${m.text}`)
            );
            return [...serverMsgs, ...unsyncedLocals];
          });
        }
        if (data.userStats) {
          onUserStatsChange(data.userStats as UserLiveStats);
        }
        if (typeof data.isFollowingHost === 'boolean') {
          setFollowingHost(data.isFollowingHost);
        }
      } catch {
        // never interrupt active Live stream on poll error
      }
    };
    const timer = window.setInterval(() => void poll(), 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [room.id, viewerId, viewerName, onUserStatsChange]);

  const jitsiSrc = useMemo(
    () =>
      buildJitsiEmbedUrl({
        roomName: room.roomName,
        displayName: viewerName || userStats.displayName,
        startWithAudioMuted: micOff,
        startWithVideoMuted: false,
        domain: currentJitsiDomain,
        resolution,
        lowBandwidth: resolution === 480,
      }),
    [
      room.roomName,
      viewerName,
      userStats.displayName,
      micOff,
      currentJitsiDomain,
      resolution,
      jitsiRetryNonce,
    ]
  );

  const advanceJitsiFallback = () => {
    if (jitsiDomainIndex + 1 < JITSI_FALLBACK_DOMAINS.length) {
      setJitsiLoadStatus('loading');
      setJitsiDomainIndex((prev) => prev + 1);
    } else {
      setJitsiLoadStatus('failed');
    }
  };

  const handleRetryQuietly = () => {
    setBannerDismissed(true);
    setJitsiDomainIndex(0);
    setJitsiLoadStatus('loading');
    setJitsiRetryNonce((n) => n + 1);
    if (onRetrySync) onRetrySync();
  };

  // Batched background likes sync so rapid screen taps stay silky fast
  const queueLikesSync = (delta: number) => {
    pendingLikeBatchRef.current += delta;
    if (likeFlushTimerRef.current !== null) return;
    likeFlushTimerRef.current = window.setTimeout(async () => {
      const batch = pendingLikeBatchRef.current;
      pendingLikeBatchRef.current = 0;
      likeFlushTimerRef.current = null;
      if (batch <= 0) return;
      try {
        await fetch(`/api/live/rooms/${encodeURIComponent(room.id)}/like`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ count: batch }),
        });
      } catch {
        // keep optimistic local likes count
      }
    }, 650);
  };

  const spawnHeartAt = (x: number, y: number) => {
    const id = `h-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const drift = Math.round(Math.random() * 44 - 22);
    const color = Math.random() > 0.4 ? '#FF0033' : '#FF5C8A';
    setTapHearts((prev) => [...prev.slice(-18), { id, x, y, drift, color }]);
    window.setTimeout(() => {
      setTapHearts((prev) => prev.filter((item) => item.id !== id));
    }, 1180);
  };

  const handleStageTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if (settingsOpen) return;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = Math.max(24, Math.min(rect.width - 24, e.clientX - rect.left));
    const y = Math.max(72, Math.min(rect.height - 160, e.clientY - rect.top));
    spawnHeartAt(x, y);
    setRoom((prev) => ({ ...prev, likesCount: prev.likesCount + 1 }));
    queueLikesSync(1);
  };

  // Bottom Heart button sends 10 likes at once with floating burst below X
  const handleSendTenLikes = () => {
    const rect = stageRef.current?.getBoundingClientRect();
    const baseRight = rect ? rect.width - 42 : 300;
    for (let i = 0; i < 6; i++) {
      window.setTimeout(() => {
        spawnHeartAt(
          baseRight + (Math.random() * 28 - 18),
          90 + i * 16
        );
      }, i * 55);
    }
    setRoom((prev) => ({ ...prev, likesCount: prev.likesCount + 10 }));
    queueLikesSync(10);
  };

  // INSTANT Local-First Comment Send (NEVER waits for server / Firebase)
  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatText.trim();
    if (!text) return;

    const authorName = viewerName || userStats.displayName || 'Viewer';
    const localId = `local-chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const localMsg: LiveChatMessage = {
      id: localId,
      roomId: room.id,
      userId: viewerId,
      authorName,
      text,
      createdAt: new Date().toISOString(),
    };

    localIdsRef.current.add(localId);
    setMessages((prev) => [...prev, localMsg]);
    setChatText('');
    setShowEmojiBar(false);

    // Save to backend & Firestore silently in background — never delete comment on failure
    window.setTimeout(() => {
      void fetch(`/api/live/rooms/${encodeURIComponent(room.id)}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: viewerId,
          authorName,
          text,
        }),
      })
        .then((resp) => (resp.ok ? resp.json() : null))
        .then((data) => {
          if (data?.message?.id) {
            localIdsRef.current.delete(localId);
            setMessages((prev) =>
              prev.map((m) => (m.id === localId ? (data.message as LiveChatMessage) : m))
            );
            void syncLiveChatToFirestore({
              messageId: data.message.id,
              roomId: room.id,
              authorName,
              text,
              giftKey: 'none',
            }).catch(() => {});
          }
        })
        .catch(() => {
          // keep local comment visible even if offline
        });
    }, 0);
  };

  const triggerFlyingGift = (giftKey: LiveGiftKey, senderName: string) => {
    const meta = getLiveGiftMeta(giftKey);
    const id = `burst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setFlyingGifts((prev) => [
      ...prev.slice(-3),
      {
        id,
        senderName,
        giftKey,
        label: meta.label,
        emoji: meta.emoji,
        coins: meta.coins,
      },
    ]);
    window.setTimeout(() => {
      setFlyingGifts((prev) => prev.filter((item) => item.id !== id));
    }, 2800);
  };

  const handleSendGift = (giftKey: LiveGiftKey) => {
    if (sendingGift) return;
    const meta = getLiveGiftMeta(giftKey);
    if (userStats.coins < meta.coins) {
      onShowToast(`Need ${meta.coins} coins for ${meta.label}. Tap +100 to top up.`);
      return;
    }

    const senderName = viewerName || userStats.displayName || 'Viewer';
    // Optimistic instant feedback (flying gift + gold system message)
    setShowGiftTray(false);
    triggerFlyingGift(giftKey, senderName);
    const localGiftMsgId = `local-gift-${Date.now()}`;
    localIdsRef.current.add(localGiftMsgId);
    setMessages((prev) => [
      ...prev,
      {
        id: localGiftMsgId,
        roomId: room.id,
        userId: 'system-gift',
        authorName: senderName,
        text: `sent ${meta.coins} coins (${meta.label} ${meta.emoji})`,
        giftKey,
        createdAt: new Date().toISOString(),
      },
    ]);
    onUserStatsChange({
      ...userStats,
      coins: Math.max(0, userStats.coins - meta.coins),
    });

    setSendingGift(giftKey);
    void fetch(`/api/live/rooms/${encodeURIComponent(room.id)}/gift`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ senderId: viewerId, senderName, giftKey }),
    })
      .then((resp) => (resp.ok ? resp.json() : null))
      .then((data) => {
        if (data?.userStats) {
          onUserStatsChange(data.userStats as UserLiveStats);
        }
        if (data?.giftEvent?.id) {
          void syncLiveGiftToFirestore({
            giftId: data.giftEvent.id,
            roomId: room.id,
            senderName,
            giftKey,
            coins: meta.coins,
          }).catch(() => {});
        }
      })
      .catch(() => {
        // keep optimistic local celebration
      })
      .finally(() => setSendingGift(null));
  };

  const handleTopUpCoins = async () => {
    onUserStatsChange({ ...userStats, coins: userStats.coins + 100 });
    onShowToast('+100 coins added!');
    try {
      const resp = await fetch('/api/live/coins/topup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: viewerId, amount: 100 }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data.userStats) onUserStatsChange(data.userStats as UserLiveStats);
      }
    } catch {
      // keep optimistic coins
    }
  };

  const handleToggleFollow = async () => {
    const optimistic = !followingHost;
    setFollowingHost(optimistic);
    setRoom((prev) => ({
      ...prev,
      hostFollowersCount: Math.max(
        0,
        prev.hostFollowersCount + (optimistic ? 1 : -1)
      ),
    }));
    try {
      const resp = await fetch('/api/live/follow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ viewerId, hostId: room.hostId }),
      });
      if (resp.ok) {
        const data = await resp.json();
        setFollowingHost(Boolean(data.following));
        if (data.userStats) onUserStatsChange(data.userStats as UserLiveStats);
        void syncCreatorFollowToFirestore({
          hostId: room.hostId,
          following: Boolean(data.following),
        }).catch(() => {});
      }
    } catch {
      // keep optimistic state
    }
  };

  const handleShareLive = async () => {
    const shareUrl = `${window.location.origin}/?live=${encodeURIComponent(room.id)}`;
    const shareText = `Watch @${room.hostUsername} LIVE on StreamWilly FunZone!`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: room.title, text: shareText, url: shareUrl });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(`${shareText} ${shareUrl}`);
      onShowToast('Live link copied to share!');
    } catch {
      onShowToast('Ready to share Live link');
    }
  };

  const handleSelectMusic = (track: LiveMusicTrack) => {
    liveAudioEngine.setMusicVolume(musicVolume);
    liveAudioEngine.playMusic(track);
    setActiveMusic(track);
  };

  const handleStopMusic = () => {
    liveAudioEngine.stopMusic();
    setActiveMusic(null);
  };

  const handleMusicVolumeChange = (vol: number) => {
    setMusicVolume(vol);
    liveAudioEngine.setMusicVolume(vol);
  };

  const handlePlayFunnySound = (sound: FunnySoundItem) => {
    liveAudioEngine.playFunnySound(sound.key);
    const id = `fx-${Date.now()}`;
    setSoundBurst({ id, emoji: sound.emoji, label: sound.label });
    window.setTimeout(() => {
      setSoundBurst((prev) => (prev?.id === id ? null : prev));
    }, 1500);
  };

  const handleShareScreen = async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getDisplayMedia
    ) {
      onShowToast('Use Play Video to stream a video file on mobile.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });
      setActiveMovie(null);
      if (localVideoUrl) {
        URL.revokeObjectURL(localVideoUrl);
        setLocalVideoUrl(null);
      }
      setScreenStream(stream);
      setSettingsOpen(false);
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        setScreenStream(null);
      });
    } catch {
      onShowToast('Screen share cancelled.');
    }
  };

  const handleStopScreenShare = () => {
    if (screenStream) {
      screenStream.getTracks().forEach((t) => t.stop());
      setScreenStream(null);
    }
    if (localVideoUrl) {
      URL.revokeObjectURL(localVideoUrl);
      setLocalVideoUrl(null);
    }
  };

  const handlePickLocalVideo = (file: File) => {
    setActiveMovie(null);
    if (screenStream) {
      screenStream.getTracks().forEach((t) => t.stop());
      setScreenStream(null);
    }
    if (localVideoUrl) {
      URL.revokeObjectURL(localVideoUrl);
    }
    setLocalVideoUrl(URL.createObjectURL(file));
    onShowToast(`Playing "${file.name}" in Live!`);
  };

  const handleEndOrLeaveLive = async () => {
    liveAudioEngine.stopMusic();
    handleStopScreenShare();
    if (isHost) {
      void fetch(`/api/live/rooms/${encodeURIComponent(room.id)}/end`, {
        method: 'POST',
      }).catch(() => {});
      void syncLiveRoomToFirestore({
        roomId: room.id,
        roomName: room.roomName,
        hostUsername: room.hostUsername,
        title: room.title,
        viewersCount: room.viewersCount,
        likesCount: room.likesCount,
        status: 'ended',
      }).catch(() => {});
      onShowToast('Live ended.');
      onExitRoom(room.id);
      return;
    }
    onExitRoom();
  };

  const openSettingsAt = (sec: 'main' | 'music' | 'movies') => {
    setShowGiftTray(false);
    setShowEmojiBar(false);
    setSettingsSection(sec);
    setSettingsOpen(true);
  };

  const movieEmbed = activeMovie ? getEmbeddableMovieUrl(activeMovie) : null;
  const activeFilterCss = getCameraEffectFilter(cameraEffect);

  return (
    <div
      data-testid="funzone-live-room-screen"
      className="fixed inset-0 z-50 bg-[#0A0A0A] flex items-center justify-center overflow-hidden select-none"
    >
      {/* Strict Full-Screen 9:16 TikTok+FunZone Live Stage — Zero white space */}
      <div
        ref={stageRef}
        className="relative w-full h-[100dvh] sm:h-[96dvh] sm:max-h-[900px] sm:aspect-[9/16] sm:w-auto max-w-full bg-[#0A0A0A] overflow-hidden sm:rounded-3xl sm:border sm:border-white/15 shadow-2xl"
      >
        {/* Jitsi Meet IFrame — 480p Low-Bandwidth default, auto-fallback meet.jit.si -> 8x8.vc -> jitsi.riot.im */}
        <div
          aria-hidden="true"
          className="absolute inset-0 z-10 overflow-hidden pointer-events-none"
        >
          <iframe
            key={`${currentJitsiDomain}-${resolution}-${jitsiRetryNonce}`}
            src={jitsiSrc}
            title={`StreamWilly Live - ${room.hostName}`}
            data-jitsi-domain={currentJitsiDomain}
            data-jitsi-resolution={String(resolution)}
            allow="camera; microphone"
            onLoad={() => setJitsiLoadStatus('loaded')}
            onError={() => advanceJitsiFallback()}
            style={{ width: '100%', height: '100%', border: 0 }}
            className="w-full h-full border-0 pointer-events-none"
          />
        </div>

        {/* Full-Screen Centered Video Stage (Host Camera / Movie / Screen Share / Camera Off) */}
        {(!jitsiVideoActive ||
          Boolean(hostLocalStream) ||
          cameraOff ||
          Boolean(activeMovie) ||
          Boolean(screenStream) ||
          Boolean(localVideoUrl)) && (
          <div
            data-testid="live-host-video-stage"
            className="pointer-events-none absolute inset-0 z-[15] bg-[#0A0A0A] overflow-hidden"
          >
            {activeMovie && movieEmbed ? (
              <div className="pointer-events-auto w-full h-full bg-black flex items-center justify-center">
                {movieEmbed.kind === 'video' ? (
                  <video
                    src={movieEmbed.url}
                    controls
                    autoPlay
                    playsInline
                    className="w-full h-full object-contain bg-black"
                  />
                ) : (
                  <iframe
                    src={movieEmbed.url}
                    title={activeMovie.title}
                    allow="autoplay; encrypted-media; fullscreen"
                    className="w-full h-full border-0 bg-black"
                  />
                )}
              </div>
            ) : screenStream ? (
              <video
                ref={screenVideoRef}
                autoPlay
                playsInline
                className="w-full h-full object-contain bg-black"
              />
            ) : localVideoUrl ? (
              <video
                src={localVideoUrl}
                controls
                autoPlay
                loop
                playsInline
                className="pointer-events-auto w-full h-full object-contain bg-black"
              />
            ) : cameraOff ? (
              <div className="w-full h-full bg-gradient-to-b from-[#171717] via-[#0A0A0A] to-[#050505] flex flex-col items-center justify-center gap-3">
                <img
                  src={hostAvatarUrl}
                  alt={room.hostName}
                  referrerPolicy="no-referrer"
                  className="w-28 h-28 rounded-full object-cover border-2 border-[#FF0000] shadow-xl"
                />
                <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-white">
                  <VideoOff className="w-4 h-4 text-[#FF0000]" />
                  Camera Off
                </span>
                <span className="text-xs text-neutral-400">
                  Audio is still live
                </span>
              </div>
            ) : hostLocalStream ? (
              <video
                ref={hostVideoRef}
                autoPlay
                playsInline
                muted
                style={{ filter: activeFilterCss }}
                className="w-full h-full object-cover object-center transition-[filter] duration-150"
              />
            ) : (
              <img
                src={hostPosterUrl}
                alt={room.hostName}
                referrerPolicy="no-referrer"
                style={{ filter: activeFilterCss }}
                className="w-full h-full object-cover object-center transition-[filter] duration-150"
              />
            )}

            {/* Portrait Effect blurred edge halo leaving center face crisp */}
            {cameraEffect === 'portrait' && !cameraOff && !activeMovie && (
              <div
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none"
                style={{
                  backdropFilter: 'blur(9px)',
                  WebkitBackdropFilter: 'blur(9px)',
                  maskImage:
                    'radial-gradient(ellipse 46% 52% at 50% 44%, transparent 55%, black 100%)',
                  WebkitMaskImage:
                    'radial-gradient(ellipse 46% 52% at 50% 44%, transparent 55%, black 100%)',
                }}
              />
            )}
          </div>
        )}

        {/* Tap Screen for Instant Floating Hearts (+1 like) — sits BELOW comments & buttons */}
        {!activeMovie && !localVideoUrl && (
          <div
            data-testid="live-tap-heart-zone"
            onClick={handleStageTap}
            className="absolute inset-0 z-[18] cursor-pointer"
          />
        )}

        {/* Floating Tap Hearts Animation */}
        <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
          {tapHearts.map((h) => (
            <span
              key={h.id}
              style={
                {
                  left: `${h.x}px`,
                  top: `${h.y}px`,
                  '--heart-drift': `${h.drift}px`,
                } as React.CSSProperties
              }
              className="absolute animate-heart-float"
            >
              <Heart
                className="w-7 h-7 drop-shadow-lg"
                style={{ color: h.color, fill: h.color }}
              />
            </span>
          ))}
        </div>

        {/* Contrast Gradient Scrims so overlay text is always ultra-crisp */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/75 via-black/30 to-transparent z-[19]" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-80 bg-gradient-to-t from-black/95 via-black/55 to-transparent z-[19]" />

        {/* === TOP SECTION === */}
        <header className="absolute top-3 left-3 right-3 z-30 flex items-start justify-between gap-2 pointer-events-none">
          {/* TOP LEFT: Profile pic + @RepWilly + Red Follow + Coins + LIVE / Eye / Likes */}
          <div className="flex flex-col items-start gap-1.5 min-w-0 pointer-events-auto">
            <div className="inline-flex items-center gap-2 rounded-full bg-black/45 backdrop-blur-md pl-1 pr-1.5 py-1 border border-white/15 max-w-full">
              <img
                src={hostAvatarUrl}
                alt={room.hostName}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-[#FF0000] shrink-0"
              />
              <span className="text-xs font-extrabold text-white truncate max-w-[105px]">
                @{room.hostUsername}
              </span>
              <button
                type="button"
                onClick={() => void handleToggleFollow()}
                data-testid="live-follow-btn"
                className={`min-h-[26px] px-3 rounded-full text-[11px] font-extrabold transition-colors shrink-0 inline-flex items-center gap-1 ${
                  followingHost
                    ? 'bg-white/20 text-white'
                    : 'bg-[#FF0000] hover:bg-red-700 text-white'
                }`}
              >
                {followingHost ? (
                  <>
                    <UserCheck className="w-3 h-3" />
                    <span>Following</span>
                  </>
                ) : (
                  <span>Follow</span>
                )}
              </button>
            </div>

            {/* Coins row directly below profile */}
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-black/45 backdrop-blur-md text-[11px] font-extrabold text-[#FFD700] tabular-nums">
              <Coins className="w-3.5 h-3.5 fill-[#FFD700]/25" />
              <span data-testid="live-coins-count">{userStats.coins} coins</span>
              <button
                type="button"
                onClick={() => void handleTopUpCoins()}
                aria-label="Add 100 coins"
                className="ml-0.5 px-1.5 py-0.2 rounded bg-white/15 hover:bg-white/25 text-[10px] font-bold text-white"
              >
                +100
              </button>
            </div>

            {/* LIVE badge + Eye Viewers + Likes Counter */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <div
                data-testid="live-top-left-badge"
                className="inline-flex items-center rounded-full overflow-hidden bg-black/50 backdrop-blur-md"
              >
                <span className="px-2 py-0.5 bg-[#FF0000] text-white text-[10px] font-extrabold tracking-wider">
                  LIVE
                </span>
                <span className="px-2 py-0.5 text-white text-[11px] font-bold inline-flex items-center gap-1 tabular-nums">
                  <Eye className="w-3 h-3" />
                  <span>{formatViewerCount(room.viewersCount)}</span>
                </span>
              </div>

              <span
                data-testid="live-likes-count"
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/45 backdrop-blur-md text-[11px] font-bold text-white tabular-nums"
              >
                <Heart className="w-3 h-3 text-[#FF0033] fill-[#FF0033]" />
                <span>{formatViewerCount(room.likesCount)}</span>
              </span>

              {micOff && (
                <span
                  data-testid="live-mic-muted-badge"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/60 text-[10px] font-bold text-red-400"
                >
                  <MicOff className="w-3 h-3 text-[#FF0000]" />
                  <span>Muted</span>
                </span>
              )}
            </div>

            {/* Active Music Chip on Top */}
            {activeMusic && (
              <div
                data-testid="live-active-music-chip"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/55 border border-[#FFD700]/40 backdrop-blur-md text-[11px] font-bold text-white"
              >
                <Music className="w-3 h-3 text-[#FFD700]" />
                <span>{activeMusic.name}</span>
                <button
                  type="button"
                  onClick={handleStopMusic}
                  aria-label="Stop music"
                  className="ml-1 text-[#FF0000] hover:text-red-300"
                >
                  <Square className="w-3 h-3 fill-[#FF0000]" />
                </button>
              </div>
            )}

            {/* Active Movie Stop Chip */}
            {(activeMovie || screenStream || localVideoUrl) && (
              <button
                type="button"
                onClick={() => {
                  setActiveMovie(null);
                  handleStopScreenShare();
                }}
                data-testid="live-top-stop-movie-btn"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FF0000] text-white text-[11px] font-extrabold shadow"
              >
                <Square className="w-3 h-3 fill-white" />
                <span>Stop {activeMovie ? 'Movie' : 'Video'}</span>
              </button>
            )}
          </div>

          {/* TOP RIGHT: Share + White X to Close Live */}
          <div className="flex items-center gap-2 shrink-0 pointer-events-auto">
            <button
              type="button"
              onClick={() => void handleShareLive()}
              aria-label="Share Live"
              data-testid="live-top-share-btn"
              className="w-9 h-9 rounded-full bg-black/45 hover:bg-black/70 backdrop-blur-md flex items-center justify-center text-white"
            >
              <Share2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => void handleEndOrLeaveLive()}
              aria-label="Close Live"
              data-testid="live-top-close-btn"
              className="w-9 h-9 rounded-full bg-black/45 hover:bg-black/70 backdrop-blur-md flex items-center justify-center text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Single Non-Blocking Retry Banner (NEVER two errors at once; auto-hides after 3s once video is ready) */}
        {showSingleErrorBanner && (
          <div
            role="alert"
            data-testid="live-retry-banner"
            className="absolute top-[116px] left-3 right-3 z-40 rounded-2xl bg-black/80 border border-[#FF0000]/60 backdrop-blur-md px-3.5 py-2 flex items-center justify-between gap-2 shadow-xl"
          >
            <span className="text-[11px] font-semibold text-white">
              Check your internet and try again
            </span>
            <button
              type="button"
              onClick={handleRetryQuietly}
              data-testid="live-retry-btn"
              className="min-h-[30px] px-3 rounded-full bg-[#FF0000] hover:bg-red-700 text-white text-[10px] font-extrabold tracking-wide shrink-0"
            >
              RETRY
            </button>
          </div>
        )}

        {/* Funny Sound Effect Animation Burst */}
        {soundBurst && (
          <div
            key={soundBurst.id}
            data-testid="live-sound-burst"
            className="pointer-events-none absolute inset-x-0 top-1/3 z-30 flex justify-center"
          >
            <div className="animate-fx-pop px-5 py-2.5 rounded-full bg-black/75 border border-[#FFD700]/70 backdrop-blur-md flex items-center gap-2.5 shadow-2xl">
              <span className="text-4xl">{soundBurst.emoji}</span>
              <span className="font-display text-lg font-extrabold text-[#FFD700]">
                {soundBurst.label}!
              </span>
            </div>
          </div>
        )}

        {/* Flying Gifts Overlay */}
        <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden flex flex-col items-center justify-center gap-2">
          {flyingGifts.map((burst) => (
            <div
              key={burst.id}
              data-testid={`flying-gift-${burst.giftKey}`}
              className="animate-fx-pop px-4 py-2 rounded-2xl bg-black/80 border border-[#FFD700]/70 backdrop-blur-md shadow-2xl flex items-center gap-3"
            >
              <span className="text-4xl">{burst.emoji}</span>
              <div>
                <p className="text-xs font-extrabold text-[#FFD700]">
                  {burst.senderName}
                </p>
                <p className="text-sm font-bold text-white">
                  Sent {burst.label} ({burst.coins} coins)
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* === BOTTOM HUD: Comments + Bottom Icons Row + Input + Full-width END LIVE === */}
        <div className="absolute inset-x-0 bottom-0 z-30 px-3 pb-3 pt-2 flex flex-col gap-2">
          {/* Almost-Transparent Comments (40% Black BG ONLY, colored usernames) */}
          <div
            ref={chatScrollRef}
            data-testid="live-floating-chat"
            className="w-full max-w-[300px] max-h-40 overflow-y-auto no-scrollbar space-y-1 pr-1"
          >
            {messages.map((msg) => {
              const isGiftMsg =
                msg.userId === 'system-gift' ||
                Boolean(msg.giftKey) ||
                /sent \d+ coins/i.test(msg.text);
              const isSystemJoin = msg.userId === 'system';

              return (
                <div
                  key={msg.id}
                  className="inline-block max-w-full rounded-xl bg-black/40 backdrop-blur-[2px] px-2.5 py-1 text-[12px] leading-snug"
                >
                  {isGiftMsg ? (
                    <span className="font-bold text-[#FFD700] break-words">
                      {msg.authorName} {msg.text}
                    </span>
                  ) : isSystemJoin ? (
                    <span className="font-semibold text-neutral-300 break-words">
                      {msg.authorName}: {msg.text}
                    </span>
                  ) : (
                    <>
                      <span
                        className="font-extrabold mr-1"
                        style={{ color: getUsernameColor(msg.authorName) }}
                      >
                        {msg.authorName}:
                      </span>
                      <span className="text-white break-words">{msg.text}</span>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {/* Gift Tray Popover (Rose, Lion, Crown) */}
          {showGiftTray && (
            <div
              data-testid="live-gift-tray"
              className="rounded-2xl bg-[#111113]/95 border border-[#FFD700]/40 backdrop-blur-xl p-3 space-y-2.5 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-[#FFD700]">
                  Send Gift · {userStats.coins} coins
                </span>
                <button
                  type="button"
                  onClick={() => setShowGiftTray(false)}
                  aria-label="Close gifts"
                  className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center text-neutral-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {LIVE_GIFT_CATALOG.map((gift) => (
                  <button
                    key={gift.key}
                    type="button"
                    disabled={Boolean(sendingGift)}
                    onClick={() => handleSendGift(gift.key)}
                    data-testid={`send-gift-${gift.key}`}
                    className="rounded-xl bg-[#1A1A1E] hover:bg-[#25252B] border border-white/10 p-2.5 flex flex-col items-center gap-0.5 active:scale-95 transition-transform"
                  >
                    <span className="text-2xl">{gift.emoji}</span>
                    <span className="text-xs font-bold text-white">
                      {gift.label}
                    </span>
                    <span className="text-[10px] font-extrabold text-[#FFD700] tabular-nums">
                      {gift.coins} coins
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quick Emoji Strip */}
          {showEmojiBar && (
            <div className="flex items-center justify-between gap-1 rounded-full bg-black/75 border border-white/15 backdrop-blur-md px-2 py-1">
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setChatText((prev) => `${prev}${emoji}`)}
                  className="w-8 h-8 rounded-full hover:bg-white/15 flex items-center justify-center text-lg"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}

          {/* Bottom Icons Row: Music, Gift 250 coins gold, Share, Heart (+10), Settings Gear */}
          <div
            data-testid="live-bottom-icons-row"
            className="flex items-center justify-between px-1 pt-0.5"
          >
            <button
              type="button"
              onClick={() => openSettingsAt('music')}
              aria-label="Music for Live"
              data-testid="live-music-btn"
              className="flex flex-col items-center gap-0.5 text-white active:scale-95 transition-transform"
            >
              <span
                className={`w-10 h-10 rounded-full flex items-center justify-center backdrop-blur-md ${
                  activeMusic ? 'bg-[#FF0000]' : 'bg-black/45'
                }`}
              >
                <Music className="w-5 h-5" />
              </span>
              <span className="text-[10px] font-bold">Music</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setShowEmojiBar(false);
                setShowGiftTray((v) => !v);
              }}
              aria-label="Send Gift"
              data-testid="live-gift-btn"
              className="flex flex-col items-center gap-0.5 active:scale-95 transition-transform"
            >
              <span className="w-10 h-10 rounded-full bg-[#FFD700]/20 border border-[#FFD700]/65 backdrop-blur-md flex items-center justify-center text-[#FFD700]">
                <Gift className="w-5 h-5" />
              </span>
              <span className="text-[10px] font-extrabold text-[#FFD700] tabular-nums">
                {userStats.coins} coins
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleShareLive()}
              aria-label="Share"
              data-testid="live-share-btn"
              className="flex flex-col items-center gap-0.5 text-white active:scale-95 transition-transform"
            >
              <span className="w-10 h-10 rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center">
                <Share2 className="w-5 h-5" />
              </span>
              <span className="text-[10px] font-bold">Share</span>
            </button>

            <button
              type="button"
              onClick={handleSendTenLikes}
              aria-label="Send 10 likes"
              data-testid="live-heart-btn"
              className="flex flex-col items-center gap-0.5 text-white active:scale-95 transition-transform"
            >
              <span className="w-10 h-10 rounded-full bg-[#FF0000]/25 border border-[#FF0000]/60 backdrop-blur-md flex items-center justify-center text-[#FF0033]">
                <Heart className="w-5 h-5 fill-[#FF0033]" />
              </span>
              <span className="text-[10px] font-bold">+10</span>
            </button>

            <button
              type="button"
              onClick={() => openSettingsAt('main')}
              aria-label="Settings"
              data-testid="live-settings-btn"
              className="flex flex-col items-center gap-0.5 text-white active:scale-95 transition-transform"
            >
              <span className="w-10 h-10 rounded-full bg-black/45 backdrop-blur-md flex items-center justify-center">
                <Settings className="w-5 h-5" />
              </span>
              <span className="text-[10px] font-bold">Settings</span>
            </button>
          </div>

          {/* Comment Input: Round transparent black, Emoji left, Red Send right */}
          <form onSubmit={handleSendChat} className="flex items-center gap-2">
            <div className="flex-1 min-w-0 h-11 rounded-full bg-black/50 border border-white/20 backdrop-blur-md flex items-center pl-2 pr-1.5 gap-1.5 focus-within:border-[#FF0000]">
              <button
                type="button"
                onClick={() => {
                  setShowGiftTray(false);
                  setShowEmojiBar((v) => !v);
                }}
                aria-label="Toggle emoji picker"
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-neutral-200 shrink-0"
              >
                <Smile className="w-5 h-5" />
              </button>
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                maxLength={300}
                placeholder="Write a comment..."
                aria-label="Live chat message"
                data-testid="live-comment-input"
                className="flex-1 min-w-0 bg-transparent text-sm text-white placeholder:text-neutral-300 focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Send chat"
                data-testid="live-send-comment-btn"
                className="w-8 h-8 rounded-full bg-[#FF0000] hover:bg-red-700 text-white flex items-center justify-center shrink-0 active:scale-95 transition-transform"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>

          {/* Very Bottom: Full-Width Red END LIVE Button */}
          <button
            type="button"
            onClick={() => void handleEndOrLeaveLive()}
            aria-label={isHost ? 'End Live' : 'Leave Live'}
            data-testid="live-end-btn"
            className="w-full h-11 rounded-full bg-[#FF0000] hover:bg-red-700 text-white font-display text-sm font-extrabold tracking-wider shadow-lg active:scale-[0.99] transition-transform"
          >
            {isHost ? 'END LIVE' : 'LEAVE LIVE'}
          </button>
        </div>

        {/* Settings Bottom Sheet Sliding Up From Bottom */}
        <LiveSettingsSheet
          open={settingsOpen}
          initialSection={settingsSection}
          hostAvatarUrl={hostAvatarUrl}
          activeMusic={activeMusic}
          musicVolume={musicVolume}
          cameraEffect={cameraEffect}
          cameraOff={cameraOff}
          micOff={micOff}
          facingMode={facingMode}
          resolution={resolution}
          movies={movies}
          activeMovie={activeMovie}
          hasScreenShare={Boolean(screenStream || localVideoUrl)}
          onClose={() => setSettingsOpen(false)}
          onSelectMusic={handleSelectMusic}
          onStopMusic={handleStopMusic}
          onMusicVolumeChange={handleMusicVolumeChange}
          onPlayFunnySound={handlePlayFunnySound}
          onSelectEffect={setCameraEffect}
          onToggleCameraOff={() => setCameraOff((v) => !v)}
          onToggleMicOff={() => setMicOff((v) => !v)}
          onFlipCamera={() =>
            setFacingMode((m) => (m === 'user' ? 'environment' : 'user'))
          }
          onSelectResolution={(res) => {
            setResolution(res);
            onShowToast(
              res === 480
                ? '480p Low Bandwidth Mode ON'
                : '720p HD Mode ON'
            );
          }}
          onSelectMovie={(movie) => {
            handleStopScreenShare();
            setActiveMovie(movie);
            onShowToast(`Playing "${movie.title}" in Live!`);
          }}
          onStopMovie={() => setActiveMovie(null)}
          onShareScreen={() => void handleShareScreen()}
          onPickLocalVideo={handlePickLocalVideo}
          onStopScreenShare={handleStopScreenShare}
        />
      </div>
    </div>
  );
};

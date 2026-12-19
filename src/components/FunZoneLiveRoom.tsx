import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  Coins,
  Eye,
  Gift,
  Heart,
  Mic,
  MicOff,
  PhoneOff,
  Plus,
  Send,
  UserCheck,
  UserPlus,
  Video,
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
  LiveGuestSlot,
  LiveRoomItem,
  UserLiveStats,
} from '../types/streamwilly';
import { resolveLiveAssetUrl } from '../utils/liveAssets';
import {
  JITSI_FALLBACK_DOMAINS,
  LIVE_GIFT_CATALOG,
  MAX_LIVE_GUESTS,
  buildJitsiEmbedUrl,
  clampLiveGuests,
  formatViewerCount,
  getLiveGiftMeta,
  isAllowedJitsiOrigin,
} from '../utils/liveStream';

interface FlyingGiftBurst {
  id: string;
  senderName: string;
  giftKey: LiveGiftKey;
  label: string;
  emoji: string;
}

interface FloatingHeartBurst {
  id: string;
  offsetX: number;
}

interface FunZoneLiveRoomProps {
  initialRoom: LiveRoomItem;
  initialMessages: LiveChatMessage[];
  viewerId: string;
  viewerName: string;
  userStats: UserLiveStats;
  initialFollowingHost: boolean;
  syncError?: string | null;
  onRetrySync?: () => void;
  onUserStatsChange: (next: UserLiveStats) => void;
  onExitRoom: (endedRoomId?: string) => void;
  onShowToast: (msg: string) => void;
}

export const FunZoneLiveRoom: React.FC<FunZoneLiveRoomProps> = ({
  initialRoom,
  initialMessages,
  viewerId,
  viewerName,
  userStats,
  initialFollowingHost,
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
  const selfGuest = room.guests.find((g) => g.id === viewerId) || null;
  const canBroadcastAv = isHost || Boolean(selfGuest);

  // Viewers start with mic OFF & camera OFF; Host starts with mic/cam ON
  const [micMuted, setMicMuted] = useState<boolean>(!isHost);
  const [cameraOn, setCameraOn] = useState<boolean>(isHost);

  const [chatText, setChatText] = useState('');
  const [sendingChat, setSendingChat] = useState(false);

  const [showGiftTray, setShowGiftTray] = useState(false);
  const [sendingGift, setSendingGift] = useState<LiveGiftKey | null>(null);
  const [flyingGifts, setFlyingGifts] = useState<FlyingGiftBurst[]>([]);
  const [floatingHearts, setFloatingHearts] = useState<FloatingHeartBurst[]>([]);

  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteGuestName, setInviteGuestName] = useState('');
  const [busyAction, setBusyAction] = useState(false);

  const [jitsiVideoActive, setJitsiVideoActive] = useState(false);
  const [hostLocalStream, setHostLocalStream] = useState<MediaStream | null>(null);
  const [jitsiDomainIndex, setJitsiDomainIndex] = useState(0);
  const [jitsiLoadStatus, setJitsiLoadStatus] = useState<'loading' | 'loaded' | 'failed'>('loading');
  const [jitsiRetryNonce, setJitsiRetryNonce] = useState(0);

  const currentJitsiDomain =
    JITSI_FALLBACK_DOMAINS[jitsiDomainIndex] || JITSI_FALLBACK_DOMAINS[0];

  const advanceJitsiFallback = () => {
    if (jitsiDomainIndex + 1 < JITSI_FALLBACK_DOMAINS.length) {
      setJitsiLoadStatus('loading');
      setJitsiDomainIndex((prev) => prev + 1);
    } else {
      setJitsiLoadStatus('failed');
    }
  };

  const handleRetryJitsi = () => {
    setJitsiDomainIndex(0);
    setJitsiLoadStatus('loading');
    setJitsiRetryNonce((n) => n + 1);
    if (onRetrySync) onRetrySync();
  };

  const chatScrollRef = useRef<HTMLDivElement>(null);
  const hostVideoRef = useRef<HTMLVideoElement>(null);

  // Automatic fallback to next Jitsi domain if iframe fails to load within 8s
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

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [messages.length]);

  // Listen for Jitsi postMessage notifications if an authenticated Jitsi remote video track starts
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
        // ignore non-JSON messages from Jitsi
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  // Optional local webcam preview when the host has camera ON
  useEffect(() => {
    if (!isHost || !cameraOn || typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setHostLocalStream(null);
      return;
    }
    let cancelled = false;
    let acquired: MediaStream | null = null;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'user' }, audio: false })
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
  }, [isHost, cameraOn]);

  useEffect(() => {
    if (hostVideoRef.current && hostLocalStream) {
      hostVideoRef.current.srcObject = hostLocalStream;
    }
  }, [hostLocalStream]);

  // Lightweight live sync for chat/viewers/guests inside room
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
          setRoom(data.room as LiveRoomItem);
        }
        if (Array.isArray(data.messages)) {
          setMessages(data.messages as LiveChatMessage[]);
        }
        if (data.userStats) {
          onUserStatsChange(data.userStats as UserLiveStats);
        }
        if (typeof data.isFollowingHost === 'boolean') {
          setFollowingHost(data.isFollowingHost);
        }
      } catch {
        // ignore transient polling failures
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 4000);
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
        startWithAudioMuted: !canBroadcastAv || micMuted,
        startWithVideoMuted: !canBroadcastAv || !cameraOn,
        domain: currentJitsiDomain,
      }),
    [
      room.roomName,
      viewerName,
      userStats.displayName,
      canBroadcastAv,
      micMuted,
      cameraOn,
      currentJitsiDomain,
      jitsiRetryNonce,
    ]
  );

  const visibleGuests = useMemo(() => clampLiveGuests(room.guests || []), [room.guests]);

  const triggerFlyingGift = (giftKey: LiveGiftKey, senderName: string) => {
    const meta = getLiveGiftMeta(giftKey);
    const id = `burst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setFlyingGifts((prev) => [
      ...prev.slice(-4),
      {
        id,
        senderName,
        giftKey,
        label: meta.label,
        emoji: meta.emoji,
      },
    ]);
    window.setTimeout(() => {
      setFlyingGifts((prev) => prev.filter((item) => item.id !== id));
    }, 3100);
  };

  const handleHeartBurst = async () => {
    const burstId = `hrt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const offsetX = Math.round(Math.random() * 44 - 22);
    setFloatingHearts((prev) => [...prev.slice(-9), { id: burstId, offsetX }]);
    window.setTimeout(() => {
      setFloatingHearts((prev) => prev.filter((h) => h.id !== burstId));
    }, 1400);

    setRoom((prev) => ({ ...prev, likesCount: prev.likesCount + 1 }));
    try {
      const resp = await fetch(`/api/live/rooms/${encodeURIComponent(room.id)}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ count: 1 }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (typeof data.likesCount === 'number') {
          setRoom((prev) => ({ ...prev, likesCount: data.likesCount }));
        }
      }
    } catch {
      // keep optimistic count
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
        if (typeof data.hostFollowersCount === 'number') {
          setRoom((prev) => ({ ...prev, hostFollowersCount: data.hostFollowersCount }));
        }
        void syncCreatorFollowToFirestore({
          hostId: room.hostId,
          following: Boolean(data.following),
        }).catch(() => {});
      }
    } catch {
      setFollowingHost(!optimistic);
      onShowToast('Could not update follow status.');
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatText.trim();
    if (!text || sendingChat) return;

    setSendingChat(true);
    try {
      const resp = await fetch(`/api/live/rooms/${encodeURIComponent(room.id)}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: viewerId,
          authorName: viewerName || userStats.displayName || 'Viewer',
          text,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        onShowToast(data.error || 'Could not send message.');
        return;
      }
      if (Array.isArray(data.messages)) {
        setMessages(data.messages as LiveChatMessage[]);
      }
      setChatText('');
      if (data.message?.id) {
        void syncLiveChatToFirestore({
          messageId: data.message.id,
          roomId: room.id,
          authorName: viewerName || userStats.displayName || 'Viewer',
          text,
          giftKey: 'none',
        }).catch(() => {});
      }
    } catch {
      onShowToast('Check your internet and try again');
    } finally {
      setSendingChat(false);
    }
  };

  const handleSendGift = async (giftKey: LiveGiftKey) => {
    if (sendingGift) return;
    const meta = getLiveGiftMeta(giftKey);
    if (userStats.coins < meta.coins) {
      onShowToast(`Need ${meta.coins} coins for ${meta.label}. Tap + Coins to top up.`);
      return;
    }

    setSendingGift(giftKey);
    try {
      const resp = await fetch(`/api/live/rooms/${encodeURIComponent(room.id)}/gift`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId: viewerId,
          senderName: viewerName || userStats.displayName || 'Viewer',
          giftKey,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        onShowToast(data.error || 'Could not send gift.');
        return;
      }

      if (data.userStats) onUserStatsChange(data.userStats as UserLiveStats);
      if (Array.isArray(data.messages)) {
        setMessages(data.messages as LiveChatMessage[]);
      }
      setShowGiftTray(false);
      triggerFlyingGift(giftKey, viewerName || userStats.displayName || 'You');

      if (data.giftEvent?.id) {
        void syncLiveGiftToFirestore({
          giftId: data.giftEvent.id,
          roomId: room.id,
          senderName: viewerName || userStats.displayName || 'Viewer',
          giftKey,
          coins: meta.coins,
        }).catch(() => {});
      }
    } catch {
      onShowToast('Check your internet and try again');
    } finally {
      setSendingGift(null);
    }
  };

  const handleTopUpCoins = async () => {
    try {
      const resp = await fetch('/api/live/coins/topup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: viewerId, amount: 100 }),
      });
      if (resp.ok) {
        const data = await resp.json();
        if (data.userStats) {
          onUserStatsChange(data.userStats as UserLiveStats);
          onShowToast('+100 StreamWilly Coins added!');
        }
      }
    } catch {
      onShowToast('Could not add coins right now.');
    }
  };

  const handleToggleGuestCamera = async (guest: LiveGuestSlot) => {
    try {
      const resp = await fetch(
        `/api/live/rooms/${encodeURIComponent(room.id)}/guests`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'toggle_camera',
            guestId: guest.id,
          }),
        }
      );
      if (resp.ok) {
        const data = await resp.json();
        if (data.room) setRoom(data.room as LiveRoomItem);
      }
    } catch {
      // ignore
    }
  };

  const handleToggleMic = () => {
    if (!canBroadcastAv) {
      onShowToast('Viewers stay muted. Join as a guest box to speak.');
      return;
    }
    setMicMuted((prev) => !prev);
  };

  const handleToggleCamera = () => {
    if (!canBroadcastAv) {
      onShowToast('Viewers watch with camera OFF. Request guest box to show video.');
      return;
    }
    setCameraOn((prev) => !prev);
  };

  const handleInviteGuestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = inviteGuestName.trim();
    if (!clean || busyAction) return;
    if (visibleGuests.length >= MAX_LIVE_GUESTS) {
      onShowToast(`Max ${MAX_LIVE_GUESTS} guests allowed on screen.`);
      return;
    }

    setBusyAction(true);
    try {
      const resp = await fetch(
        `/api/live/rooms/${encodeURIComponent(room.id)}/guests`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'invite',
            displayName: clean,
            cameraOn: false,
          }),
        }
      );
      const data = await resp.json();
      if (!resp.ok) {
        onShowToast(data.error || 'Could not invite guest.');
        return;
      }
      if (data.room) setRoom(data.room as LiveRoomItem);
      setInviteGuestName('');
      setShowInviteModal(false);
      onShowToast(`${clean} added to Guest Box!`);
    } catch {
      onShowToast('Check your internet and try again');
    } finally {
      setBusyAction(false);
    }
  };

  const handleEndOrLeaveLive = async () => {
    if (isHost) {
      try {
        await fetch(`/api/live/rooms/${encodeURIComponent(room.id)}/end`, {
          method: 'POST',
        });
        void syncLiveRoomToFirestore({
          roomId: room.id,
          roomName: room.roomName,
          hostUsername: room.hostUsername,
          title: room.title,
          viewersCount: room.viewersCount,
          likesCount: room.likesCount,
          status: 'ended',
        }).catch(() => {});
      } catch {
        // ignore
      }
      onShowToast('Live broadcast ended.');
      onExitRoom(room.id);
      return;
    }
    onExitRoom();
  };

  return (
    <div
      data-testid="funzone-live-room-screen"
      className="fixed inset-0 z-50 bg-[#0A0A0A] flex items-center justify-center overflow-hidden select-none"
    >
      {/* Strict 9:16 Vertical Phone Live Stage (zero Zoom grid) */}
      <div className="relative w-full h-[100dvh] sm:h-[94dvh] sm:max-h-[880px] sm:aspect-[9/16] sm:w-auto max-w-full bg-[#0A0A0A] overflow-hidden sm:rounded-3xl sm:border sm:border-white/15 shadow-2xl">
        {/* Jitsi Meet IFrame — connects StreamWilly-[username]-[4digits] with automatic domain fallback */}
        <div
          aria-hidden="true"
          className="absolute inset-0 z-10 overflow-hidden pointer-events-none"
        >
          <iframe
            key={`${currentJitsiDomain}-${jitsiRetryNonce}`}
            src={jitsiSrc}
            title={`StreamWilly Live - ${room.hostName}`}
            data-jitsi-domain={currentJitsiDomain}
            allow="camera; microphone"
            onLoad={() => setJitsiLoadStatus('loaded')}
            onError={() => advanceJitsiFallback()}
            style={{ width: '100%', height: '100%', border: 0 }}
            className="w-full h-full border-0 pointer-events-none"
          />
        </div>

        {(syncError || jitsiLoadStatus === 'failed') && (
          <div
            role="alert"
            data-testid="live-retry-banner"
            className="absolute top-24 left-3 right-[100px] z-40 rounded-2xl bg-black/85 border border-[#E50914]/60 backdrop-blur-md px-3 py-2 flex items-center justify-between gap-2 shadow-xl"
          >
            <span className="text-[11px] font-semibold text-white leading-tight">
              Check your internet and try again
            </span>
            <button
              type="button"
              onClick={handleRetryJitsi}
              data-testid="live-retry-btn"
              className="min-h-[30px] px-2.5 rounded-lg bg-[#E50914] hover:bg-[#c80812] text-white text-[10px] font-extrabold tracking-wide shrink-0"
            >
              RETRY
            </button>
          </div>
        )}

        {/* Full-Screen Centered Host Video Stage — shields all Jitsi Chrome banner, SV circle & lobby UI */}
        {(!jitsiVideoActive || Boolean(hostLocalStream)) && (
          <div
            data-testid="live-host-video-stage"
            className="pointer-events-none absolute inset-0 z-[15] bg-[#0A0A0A] overflow-hidden"
          >
            {hostLocalStream && cameraOn ? (
              <video
                ref={hostVideoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <img
                src={resolveLiveAssetUrl(room.hostPosterUrl || room.hostAvatar)}
                alt={room.hostName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center"
              />
            )}
          </div>
        )}

        {/* Contrast Gradient Scrims so StreamWilly UI dominates cleanly */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/80 via-black/35 to-transparent z-20" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-80 bg-gradient-to-t from-black/95 via-black/60 to-transparent z-20" />

        {/* TOP LEFT: Red LIVE badge + Viewer count with Eye icon + Coins */}
        <div className="absolute top-3 left-3 z-30 flex flex-col items-start gap-1.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleEndOrLeaveLive()}
              aria-label="Leave Live stream"
              className="w-9 h-9 rounded-full bg-black/60 hover:bg-black/80 border border-white/15 backdrop-blur-md flex items-center justify-center text-white"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div
              data-testid="live-top-left-badge"
              className="inline-flex items-center rounded-full overflow-hidden border border-white/20 bg-black/60 backdrop-blur-md shadow-lg"
            >
              <span className="px-2.5 py-1 bg-[#E50914] text-white text-[11px] font-extrabold tracking-wider">
                LIVE
              </span>
              <span className="px-2.5 py-1 text-white text-xs font-bold inline-flex items-center gap-1 tabular-nums">
                <Eye className="w-3.5 h-3.5 text-white/90" />
                <span>{formatViewerCount(room.viewersCount)}</span>
              </span>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/55 border border-white/15 backdrop-blur-md text-[11px] font-semibold text-amber-300 tabular-nums">
            <Coins className="w-3.5 h-3.5" />
            <span>{userStats.coins} coins</span>
            <button
              type="button"
              onClick={() => void handleTopUpCoins()}
              aria-label="Add coins"
              className="ml-1 px-1.5 py-0.5 rounded bg-white/15 hover:bg-white/25 text-[10px] font-bold text-white"
            >
              +100
            </button>
          </div>
        </div>

        {/* TOP RIGHT: Max 8 Guests stacked vertically, 80px x 100px each */}
        <aside
          aria-label="Live guest boxes"
          data-testid="live-guests-rail"
          className="absolute top-3 right-3 z-30 w-[84px] max-h-[54dvh] overflow-y-auto no-scrollbar flex flex-col items-end gap-2"
        >
          {visibleGuests.map((guest, idx) => (
            <button
              key={guest.id}
              type="button"
              onClick={() => void handleToggleGuestCamera(guest)}
              aria-label={`Guest ${guest.displayName} camera ${
                guest.cameraOn ? 'on' : 'off'
              }`}
              data-testid={`live-guest-box-${idx}`}
              className="relative w-[80px] h-[100px] rounded-xl overflow-hidden bg-[#141414]/90 border border-white/20 shadow-lg shrink-0 group text-left"
            >
              {guest.cameraOn ? (
                <>
                  <img
                    src={resolveLiveAssetUrl(guest.avatarUrl, idx + 1)}
                    alt={guest.displayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-emerald-500/90 flex items-center justify-center">
                    <Video className="w-2.5 h-2.5 text-white" />
                  </span>
                </>
              ) : (
                <div className="w-full h-full bg-[#151518] flex flex-col items-center justify-center px-1 pb-3">
                  <img
                    src={resolveLiveAssetUrl(guest.avatarUrl, idx + 1)}
                    alt={guest.displayName}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full object-cover border border-white/25"
                  />
                  <span className="mt-1 w-5 h-5 rounded-full bg-black/70 border border-white/15 flex items-center justify-center">
                    {guest.micMuted ? (
                      <MicOff className="w-3 h-3 text-[#E50914]" />
                    ) : (
                      <Mic className="w-3 h-3 text-white" />
                    )}
                  </span>
                </div>
              )}

              {/* Name label at bottom */}
              <div className="absolute inset-x-0 bottom-0 px-1.5 py-0.5 bg-gradient-to-t from-black/95 to-black/50 flex items-center justify-between gap-1">
                <span className="text-[10px] font-bold text-white truncate">
                  {guest.displayName}
                </span>
              </div>
            </button>
          ))}
        </aside>

        {/* FLYING GIFTS OVERLAY (Rose, Lion, Crown) */}
        <div className="pointer-events-none fixed sm:absolute inset-0 z-40 overflow-hidden flex flex-col items-center justify-center gap-3">
          {flyingGifts.map((burst) => (
            <div
              key={burst.id}
              data-testid={`flying-gift-${burst.giftKey}`}
              className="animate-bounce px-4 py-2.5 rounded-2xl bg-black/75 border border-[#E50914]/60 backdrop-blur-md shadow-2xl flex items-center gap-3"
            >
              <span className="text-4xl drop-shadow">{burst.emoji}</span>
              <div>
                <p className="text-xs font-extrabold text-[#E50914] uppercase tracking-wider">
                  {burst.senderName}
                </p>
                <p className="text-sm font-bold text-white">
                  Sent a {burst.label}!
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* FLOATING HEART LIKES ANIMATION */}
        <div className="pointer-events-none absolute right-14 bottom-24 z-30">
          {floatingHearts.map((h) => (
            <span
              key={h.id}
              style={{ transform: `translateX(${h.offsetX}px)` }}
              className="block text-[#E50914] animate-ping"
            >
              <Heart className="w-6 h-6 fill-[#E50914]" />
            </span>
          ))}
        </div>

        {/* BOTTOM HUD CONTAINER (Host Info + Floating Chat + Round Control Bar) */}
        <div className="absolute inset-x-0 bottom-0 z-30 px-3 pb-3 pt-2 flex flex-col gap-2.5">
          {/* BOTTOM LEFT: Host Info — Profile photo + @username + Red Follow Button */}
          <div className="flex items-center justify-between gap-2">
            <div
              data-testid="live-host-info"
              className="inline-flex items-center gap-2 rounded-full bg-black/60 border border-white/15 backdrop-blur-md pl-1.5 pr-1.5 py-1 max-w-full"
            >
              <img
                src={resolveLiveAssetUrl(room.hostAvatar)}
                alt={room.hostName}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-[#E50914] shrink-0"
              />
              <div className="min-w-0 pr-1">
                <p className="text-xs font-bold text-white truncate">
                  @{room.hostUsername}
                </p>
                <p className="text-[10px] text-neutral-300 tabular-nums truncate">
                  {room.hostFollowersCount} followers · {formatViewerCount(room.likesCount)} likes
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleToggleFollow()}
                data-testid="live-follow-btn"
                className={`min-h-[30px] px-3 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 transition-colors shrink-0 ${
                  followingHost
                    ? 'bg-white/15 text-white border border-white/20'
                    : 'bg-[#E50914] hover:bg-[#c80812] text-white'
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
          </div>

          {/* BOTTOM MIDDLE: Floating Chat Messages with Semi-Transparent Black Background */}
          <div className="w-full max-w-[310px] space-y-1.5">
            <div
              ref={chatScrollRef}
              data-testid="live-floating-chat"
              className="max-h-36 overflow-y-auto no-scrollbar space-y-1 pr-1"
            >
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className="inline-block max-w-full rounded-xl bg-black/55 backdrop-blur-sm border border-white/10 px-2.5 py-1.5 text-xs leading-snug"
                >
                  <span className="font-bold text-[#ff6b72] mr-1.5">
                    {msg.authorName}
                  </span>
                  <span className="text-white break-words">{msg.text}</span>
                </div>
              ))}
            </div>

            <form onSubmit={handleSendChat} className="flex items-center gap-1.5">
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                maxLength={300}
                placeholder="Write a comment..."
                aria-label="Live chat message"
                className="flex-1 min-w-0 h-9 px-3 rounded-full bg-black/60 border border-white/15 focus:border-[#E50914] focus:outline-none text-xs text-white placeholder:text-neutral-400 backdrop-blur-md"
              />
              <button
                type="submit"
                disabled={sendingChat || !chatText.trim()}
                aria-label="Send chat"
                className="w-9 h-9 rounded-full bg-[#E50914] hover:bg-[#c80812] disabled:opacity-45 text-white flex items-center justify-center shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>

          {/* Gift Tray Popover (Rose, Lion, Crown) */}
          {showGiftTray && (
            <div
              data-testid="live-gift-tray"
              className="rounded-2xl bg-[#111113]/95 border border-white/15 backdrop-blur-xl p-3 space-y-2.5 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">
                  Send Gift ({userStats.coins} coins)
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
                    onClick={() => void handleSendGift(gift.key)}
                    data-testid={`send-gift-${gift.key}`}
                    className="rounded-xl bg-[#1A1A1E] hover:bg-[#242429] border border-white/10 p-2.5 flex flex-col items-center gap-1 transition-transform active:scale-95"
                  >
                    <span className="text-2xl">{gift.emoji}</span>
                    <span className="text-xs font-bold text-white">
                      {gift.label}
                    </span>
                    <span className="text-[10px] font-semibold text-amber-300 tabular-nums">
                      {gift.coins} coins
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* BOTTOM CONTROL BAR: Round buttons — Mic, Camera, Gift, Heart Like, Invite Guest, End Live red */}
          <div
            data-testid="live-control-bar"
            className="flex items-center justify-between gap-1.5 pt-1"
          >
            <button
              type="button"
              onClick={handleToggleMic}
              aria-label={micMuted ? 'Unmute mic' : 'Mute mic'}
              className={`w-11 h-11 rounded-full border backdrop-blur-md flex items-center justify-center transition-colors ${
                micMuted
                  ? 'bg-black/65 border-white/20 text-neutral-300'
                  : 'bg-white/20 border-white/35 text-white'
              }`}
            >
              {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            <button
              type="button"
              onClick={handleToggleCamera}
              aria-label={cameraOn ? 'Turn camera off' : 'Turn camera on'}
              className={`w-11 h-11 rounded-full border backdrop-blur-md flex items-center justify-center transition-colors ${
                cameraOn
                  ? 'bg-white/20 border-white/35 text-white'
                  : 'bg-black/65 border-white/20 text-neutral-300'
              }`}
            >
              {cameraOn ? (
                <Video className="w-5 h-5" />
              ) : (
                <VideoOff className="w-5 h-5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowGiftTray((v) => !v)}
              aria-label="Send Gift"
              data-testid="live-gift-btn"
              className="w-11 h-11 rounded-full bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/45 backdrop-blur-md flex items-center justify-center text-amber-300"
            >
              <Gift className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => void handleHeartBurst()}
              aria-label="Heart Like"
              data-testid="live-heart-btn"
              className="w-11 h-11 rounded-full bg-black/65 hover:bg-[#E50914]/25 border border-white/20 backdrop-blur-md flex items-center justify-center text-[#E50914]"
            >
              <Heart className="w-5 h-5 fill-[#E50914]" />
            </button>

            <button
              type="button"
              onClick={() => setShowInviteModal(true)}
              aria-label="Invite Guest"
              data-testid="live-invite-guest-btn"
              className="w-11 h-11 rounded-full bg-black/65 hover:bg-white/15 border border-white/20 backdrop-blur-md flex items-center justify-center text-white"
            >
              <UserPlus className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => void handleEndOrLeaveLive()}
              aria-label={isHost ? 'End Live' : 'Leave Live'}
              data-testid="live-end-btn"
              className="w-11 h-11 rounded-full bg-[#E50914] hover:bg-[#c80812] text-white shadow-lg flex items-center justify-center"
            >
              <PhoneOff className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Invite Guest Sheet (Max 8 Guests) */}
        {showInviteModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Invite Guest to Live"
            onClick={() => setShowInviteModal(false)}
            className="absolute inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end justify-center p-3"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full rounded-2xl bg-[#141416] border border-white/15 p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display text-sm font-bold text-white">
                    Invite Guest ({visibleGuests.length}/{MAX_LIVE_GUESTS})
                  </h3>
                  <p className="text-[11px] text-neutral-400">
                    Guests appear in small 80x100 boxes on the top right.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowInviteModal(false)}
                  aria-label="Close invite guest"
                  className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-neutral-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleInviteGuestSubmit} className="flex gap-2">
                <input
                  type="text"
                  required
                  maxLength={28}
                  value={inviteGuestName}
                  onChange={(e) => setInviteGuestName(e.target.value)}
                  placeholder="Guest username..."
                  className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#0A0A0A] border border-white/15 focus:border-[#E50914] focus:outline-none text-xs text-white"
                />
                <button
                  type="submit"
                  disabled={busyAction || visibleGuests.length >= MAX_LIVE_GUESTS}
                  className="min-h-[42px] px-4 rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

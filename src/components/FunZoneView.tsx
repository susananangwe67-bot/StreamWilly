import React, { useCallback, useEffect, useState } from 'react';
import {
  Eye,
  Lock,
  Radio,
  Sparkles,
  Users,
  Video,
  X,
} from 'lucide-react';
import { syncLiveRoomToFirestore } from '../firebase';
import type {
  LiveChatMessage,
  LiveRoomItem,
  MovieItem,
  UserLiveStats,
} from '../types/streamwilly';
import {
  DEFAULT_LIVE_HOST_AVATAR,
  resolveLiveAssetUrl,
} from '../utils/liveAssets';
import {
  MIN_GO_LIVE_FOLLOWERS,
  MIN_GO_LIVE_LEVEL,
  buildJitsiEmbedUrl,
  canUserGoLive,
  createJitsiRoomName,
  formatViewerCount,
  sanitizeLiveUsername,
} from '../utils/liveStream';
import { FunZoneLiveRoom } from './FunZoneLiveRoom';

interface FunZoneViewProps {
  viewerId: string;
  viewerName: string;
  movies?: MovieItem[];
  onShowToast: (msg: string) => void;
}

export const FunZoneView: React.FC<FunZoneViewProps> = ({
  viewerId,
  viewerName,
  movies = [],
  onShowToast,
}) => {
  const [liveRooms, setLiveRooms] = useState<LiveRoomItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [userStats, setUserStats] = useState<UserLiveStats>(() => ({
    userId: viewerId,
    username: sanitizeLiveUsername(viewerName),
    displayName: viewerName || 'StreamWilly Viewer',
    avatarUrl: DEFAULT_LIVE_HOST_AVATAR,
    followersCount: 0,
    level: 1,
    coins: 250,
    followingHostIds: [],
  }));

  const [activeRoomSession, setActiveRoomSession] = useState<{
    room: LiveRoomItem;
    messages: LiveChatMessage[];
    isFollowingHost: boolean;
  } | null>(null);

  const [showKiwangoLock, setShowKiwangoLock] = useState(false);
  const [showGoLiveModal, setShowGoLiveModal] = useState(false);
  const [liveTitleInput, setLiveTitleInput] = useState('');
  const [startingLive, setStartingLive] = useState(false);
  const [joiningRoomId, setJoiningRoomId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [pendingSaveRoom, setPendingSaveRoom] = useState<LiveRoomItem | null>(null);

  const fetchLiveRooms = useCallback(async () => {
    try {
      const resp = await fetch(
        `/api/live/rooms?viewerId=${encodeURIComponent(
          viewerId
        )}&viewerName=${encodeURIComponent(viewerName)}`
      );
      if (!resp.ok) {
        setLoadError('Check your internet and try again');
        return;
      }
      const data = await resp.json();
      if (Array.isArray(data.rooms)) {
        setLiveRooms(data.rooms as LiveRoomItem[]);
      }
      if (data.userStats) {
        setUserStats(data.userStats as UserLiveStats);
      }
      setLoadError(null);
    } catch {
      setLoadError('Check your internet and try again');
    } finally {
      setLoading(false);
    }
  }, [viewerId, viewerName]);

  useEffect(() => {
    void fetchLiveRooms();
    const timer = window.setInterval(() => void fetchLiveRooms(), 8000);
    return () => window.clearInterval(timer);
  }, [fetchLiveRooms]);

  const eligibility = canUserGoLive({
    followersCount: userStats.followersCount,
    level: userStats.level,
  });

  const handleGoLivePressed = () => {
    // TODO: Rudisha limit ya 20 Followers na Level 2 baadae
    // if (!eligibility.eligible) {
    //   setShowKiwangoLock(true);
    //   return;
    // }
    setLiveTitleInput(`Live with @${userStats.username}`);
    setShowGoLiveModal(true);
  };

  const saveLiveRoomInBackground = useCallback(
    async (roomToSave: LiveRoomItem) => {
      try {
        const resp = await fetch('/api/live/go-live', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: roomToSave.id,
            roomName: roomToSave.roomName,
            userId: viewerId,
            username: roomToSave.hostUsername,
            displayName: roomToSave.hostName,
            avatarUrl: roomToSave.hostAvatar,
            title: roomToSave.title,
          }),
        });
        const data = await resp.json().catch(() => null);
        // TODO: Rudisha limit ya 20 Followers na Level 2 baadae
        // if (resp.status === 403) {
        //   setShowGoLiveModal(false);
        //   setShowKiwangoLock(true);
        //   return;
        // }
        if (!resp.ok || !data?.room) {
          setSyncError('Check your internet and try again');
          setPendingSaveRoom(roomToSave);
          return;
        }

        const savedRoom = data.room as LiveRoomItem;
        setSyncError(null);
        setPendingSaveRoom(null);
        setLiveRooms((prev) =>
          prev.some((r) => r.id === savedRoom.id)
            ? prev.map((r) => (r.id === savedRoom.id ? savedRoom : r))
            : [savedRoom, ...prev]
        );

        void syncLiveRoomToFirestore({
          roomId: savedRoom.id,
          roomName: savedRoom.roomName,
          hostUsername: savedRoom.hostUsername,
          title: savedRoom.title,
          viewersCount: savedRoom.viewersCount,
          likesCount: savedRoom.likesCount,
          status: 'live',
        }).catch(() => {});
      } catch {
        setSyncError('Check your internet and try again');
        setPendingSaveRoom(roomToSave);
      }
    },
    [viewerId]
  );

  const handleStartLiveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (startingLive) return;
    setStartingLive(true);
    setSyncError(null);

    const displayName =
      (viewerName || userStats.displayName || 'Creator').trim().slice(0, 40) ||
      'Creator';
    const cleanUsername = sanitizeLiveUsername(
      userStats.username || displayName
    );
    const title =
      liveTitleInput.trim().slice(0, 120) || `Live with @${cleanUsername}`;
    const roomName = createJitsiRoomName(cleanUsername);
    const jitsiUrl = buildJitsiEmbedUrl({
      roomName,
      displayName,
      startWithAudioMuted: false,
      startWithVideoMuted: false,
    });
    const randomSuffix =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().slice(0, 8)
        : Math.random().toString(36).slice(2, 10);
    const hostAvatar = userStats.avatarUrl || DEFAULT_LIVE_HOST_AVATAR;
    const isIconAvatar = /\/(icon-|favicon)/i.test(hostAvatar);
    const hostPosterUrl = isIconAvatar ? DEFAULT_LIVE_HOST_AVATAR : hostAvatar;

    const createdRoom: LiveRoomItem = {
      id: `live-${randomSuffix}`,
      roomName,
      jitsiUrl,
      hostId: viewerId,
      hostUsername: cleanUsername,
      hostName: displayName,
      hostAvatar,
      hostPosterUrl,
      title,
      viewersCount: 1,
      likesCount: 0,
      hostFollowersCount: userStats.followersCount,
      status: 'live',
      guests: [],
      startedAt: new Date().toISOString(),
    };

    const welcomeMsg: LiveChatMessage = {
      id: `lchat-local-${randomSuffix}`,
      roomId: createdRoom.id,
      userId: 'system',
      authorName: 'StreamWilly',
      text: `${displayName} started a Live! Welcome!`,
      createdAt: new Date().toISOString(),
    };

    // Open Jitsi Live room IMMEDIATELY without waiting for server permission or DB save
    setShowGoLiveModal(false);
    setStartingLive(false);
    setLiveRooms((prev) => [createdRoom, ...prev]);
    setActiveRoomSession({
      room: createdRoom,
      messages: [welcomeMsg],
      isFollowingHost: false,
    });

    // Save to server/database in the background AFTER Jitsi has opened
    setPendingSaveRoom(createdRoom);
    window.setTimeout(() => {
      void saveLiveRoomInBackground(createdRoom);
    }, 0);
  };

  const handleJoinLiveRoom = async (room: LiveRoomItem) => {
    if (joiningRoomId) return;
    setJoiningRoomId(room.id);
    try {
      const [joinResp, detailResp] = await Promise.all([
        fetch(`/api/live/rooms/${encodeURIComponent(room.id)}/join`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ viewerId, viewerName }),
        }),
        fetch(
          `/api/live/rooms/${encodeURIComponent(room.id)}?viewerId=${encodeURIComponent(
            viewerId
          )}&viewerName=${encodeURIComponent(viewerName)}`
        ),
      ]);

      const joinData = joinResp.ok ? await joinResp.json() : null;
      const detailData = detailResp.ok ? await detailResp.json() : null;

      const joinedRoom = (joinData?.room || detailData?.room || room) as LiveRoomItem;
      const roomMessages = Array.isArray(detailData?.messages)
        ? (detailData.messages as LiveChatMessage[])
        : [];
      if (joinData?.userStats) {
        setUserStats(joinData.userStats as UserLiveStats);
      }

      setActiveRoomSession({
        room: joinedRoom,
        messages: roomMessages,
        isFollowingHost: Boolean(
          joinData?.isFollowingHost ?? detailData?.isFollowingHost
        ),
      });
    } catch {
      setActiveRoomSession({
        room,
        messages: [],
        isFollowingHost: userStats.followingHostIds.includes(room.hostId),
      });
    } finally {
      setJoiningRoomId(null);
    }
  };

  return (
    <div className="min-h-[calc(100dvh-68px)] bg-[#0A0A0A] text-white pb-24">
      {/* Top 2 Tabs: [LIVE] [SHORTS (disabled Coming Soon - Short Videos)] */}
      <header className="sticky top-0 z-30 bg-[#0A0A0A]/95 backdrop-blur-md border-b border-white/10 px-4 pt-3 pb-2.5">
        <div className="max-w-xl mx-auto space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-lg font-extrabold tracking-tight text-white">
              Fun<span className="text-[#E50914]">Zone</span>
            </span>

            <span className="text-[11px] font-semibold text-neutral-400 tabular-nums">
              Followers {userStats.followersCount} · Lv.{userStats.level} · {userStats.coins} coins
            </span>
          </div>

          <div
            role="tablist"
            aria-label="FunZone mode"
            className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#141414] border border-white/10"
          >
            <button
              type="button"
              role="tab"
              aria-selected="true"
              data-testid="funzone-tab-live"
              className="min-h-[42px] px-3 rounded-xl bg-[#E50914] text-white text-xs sm:text-sm font-extrabold tracking-wide inline-flex items-center justify-center gap-1.5 shadow"
            >
              <Radio className="w-4 h-4" />
              <span>LIVE</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected="false"
              disabled
              aria-disabled="true"
              data-testid="funzone-tab-shorts"
              title="Coming Soon - Short Videos"
              className="min-h-[42px] px-2.5 rounded-xl bg-white/[0.03] text-neutral-500 text-xs font-bold flex flex-col items-center justify-center leading-tight cursor-not-allowed opacity-75"
            >
              <span>SHORTS</span>
              <span className="text-[9px] font-medium text-neutral-500 truncate max-w-full">
                Coming Soon - Short Videos
              </span>
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-xl mx-auto px-4 pt-4 space-y-6">
        {/* Big Red GO LIVE Button + Title "🔴 LIVE NOW" */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h1 className="font-display text-lg sm:text-xl font-extrabold text-white">
              🔴 LIVE NOW
            </h1>
            <span className="text-xs font-semibold text-neutral-400 tabular-nums">
              {liveRooms.length} active
            </span>
          </div>

          <button
            type="button"
            onClick={handleGoLivePressed}
            data-testid="funzone-go-live-btn"
            className="w-full min-h-[54px] px-5 py-3.5 rounded-2xl bg-[#E50914] hover:bg-[#c80812] text-white font-display text-base font-extrabold tracking-wide shadow-lg shadow-[#E50914]/25 flex items-center justify-center gap-2.5 transition-transform active:scale-[0.98]"
          >
            <Video className="w-5 h-5" />
            <span>GO LIVE</span>
          </button>

          {loadError && (
            <div
              role="alert"
              data-testid="funzone-load-error"
              className="rounded-2xl bg-[#1A1212] border border-[#E50914]/45 px-4 py-3 flex items-center justify-between gap-3"
            >
              <span className="text-xs font-semibold text-neutral-200">
                {loadError}
              </span>
              <button
                type="button"
                onClick={() => {
                  setLoadError(null);
                  setLoading(true);
                  void fetchLiveRooms();
                }}
                data-testid="funzone-retry-load-btn"
                className="min-h-[34px] px-3.5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-xs font-extrabold tracking-wide shrink-0"
              >
                RETRY
              </button>
            </div>
          )}
        </section>

        {loading ? (
          <div className="space-y-3" aria-busy="true">
            <div className="flex gap-3 overflow-hidden">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="w-16 h-20 rounded-2xl bg-white/10 animate-pulse shrink-0"
                />
              ))}
            </div>
            <div className="h-24 rounded-2xl bg-white/10 animate-pulse" />
          </div>
        ) : liveRooms.length === 0 ? (
          /* Empty State */
          <section
            data-testid="funzone-live-empty"
            className="rounded-3xl bg-[#141414] border border-white/10 p-6 text-center space-y-4"
          >
            <div className="w-14 h-14 mx-auto rounded-full bg-[#E50914]/15 border border-[#E50914]/40 flex items-center justify-center text-[#E50914]">
              <Radio className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <p className="font-display text-base font-bold text-white">
                No one is Live now - Be the first to Go Live!
              </p>
              {/* TODO: Rudisha limit ya 20 Followers na Level 2 baadae
              <p className="text-xs text-neutral-400">
                Requires {MIN_GO_LIVE_FOLLOWERS} Followers and Level {MIN_GO_LIVE_LEVEL} (Kiwango).
              </p>
              */}
            </div>
            <button
              type="button"
              onClick={handleGoLivePressed}
              data-testid="funzone-empty-go-live-btn"
              className="min-h-[46px] px-6 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2"
            >
              <Video className="w-4 h-4" />
              <span>GO LIVE</span>
            </button>
          </section>
        ) : (
          <>
            {/* Horizontal Scroll of Live Hosts: Circular photo with Red LIVE Ring, Name, Viewer Count */}
            <section className="space-y-2.5" aria-label="Live hosts">
              <div
                data-testid="funzone-live-hosts-scroll"
                className="flex items-start gap-4 overflow-x-auto no-scrollbar pb-1"
              >
                {liveRooms.map((room, idx) => (
                  <button
                    key={`ring-${room.id}`}
                    type="button"
                    onClick={() => void handleJoinLiveRoom(room)}
                    className="flex flex-col items-center gap-1.5 w-[74px] shrink-0 group"
                  >
                    <div className="relative p-[3px] rounded-full bg-gradient-to-tr from-[#E50914] via-[#ff3b47] to-[#E50914] shadow-md">
                      <img
                        src={resolveLiveAssetUrl(room.hostAvatar, idx)}
                        alt={room.hostName}
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-full object-cover border-2 border-[#0A0A0A]"
                      />
                      <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-[1px] rounded bg-[#E50914] border border-[#0A0A0A] text-[9px] font-extrabold text-white tracking-wider">
                        LIVE
                      </span>
                    </div>
                    <span className="text-xs font-bold text-white truncate max-w-full mt-0.5">
                      {room.hostName}
                    </span>
                    <span className="text-[11px] text-neutral-400 inline-flex items-center gap-1 tabular-nums">
                      <Eye className="w-3 h-3 text-[#E50914]" />
                      <span>{formatViewerCount(room.viewersCount)}</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>

            {/* Vertical List of All Active Lives: Host Photo + Title + Viewers + JOIN Button */}
            <section className="space-y-3" aria-label="Active Live Streams">
              <div
                data-testid="funzone-live-list"
                className="space-y-3"
              >
                {liveRooms.map((room, idx) => (
                  <article
                    key={room.id}
                    data-testid={`live-room-card-${room.id}`}
                    className="rounded-2xl bg-[#141414] border border-white/10 p-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="relative shrink-0">
                        <img
                          src={resolveLiveAssetUrl(room.hostAvatar, idx)}
                          alt={room.hostName}
                          referrerPolicy="no-referrer"
                          className="w-14 h-14 rounded-2xl object-cover border border-[#E50914]/60"
                        />
                        <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-[#E50914] text-[9px] font-extrabold text-white leading-none">
                          LIVE
                        </span>
                      </div>

                      <div className="min-w-0 space-y-1">
                        <h2 className="font-display text-sm font-bold text-white line-clamp-1">
                          {room.title}
                        </h2>
                        <p className="text-xs text-neutral-300 truncate">
                          @{room.hostUsername}
                        </p>
                        <p className="text-[11px] text-neutral-400 inline-flex items-center gap-1.5 tabular-nums">
                          <Eye className="w-3.5 h-3.5 text-[#E50914]" />
                          <span>{formatViewerCount(room.viewersCount)} watching</span>
                          {room.guests.length > 0 && (
                            <>
                              <span>·</span>
                              <Users className="w-3 h-3" />
                              <span>{room.guests.length} guests</span>
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={joiningRoomId === room.id}
                      onClick={() => void handleJoinLiveRoom(room)}
                      data-testid={`join-live-btn-${room.id}`}
                      className="min-h-[42px] px-4 rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-60 text-white text-xs font-extrabold tracking-wide shrink-0 transition-transform active:scale-95"
                    >
                      {joiningRoomId === room.id ? '...' : 'JOIN'}
                    </button>
                  </article>
                ))}
              </div>
            </section>
          </>
        )}
      </div>

      {/* Kiwango Locked Screen (Requires Followers 20 + Level 2) */}
      {showKiwangoLock && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Go Live Locked"
          data-testid="kiwango-locked-modal"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowKiwangoLock(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-[#141416] border border-white/15 p-6 text-center space-y-4 shadow-2xl"
          >
            <div className="w-14 h-14 mx-auto rounded-full bg-[#E50914]/15 border border-[#E50914]/50 flex items-center justify-center text-[#E50914]">
              <Lock className="w-7 h-7" />
            </div>

            <div className="space-y-2">
              <h2 className="font-display text-lg font-extrabold text-white">
                Go Live Imefungwa
              </h2>
              <p
                data-testid="kiwango-locked-message"
                className="text-sm font-semibold text-neutral-200 leading-relaxed"
              >
                {eligibility.lockedMessage}
              </p>
            </div>

            <div className="rounded-2xl bg-[#0A0A0A] border border-white/10 p-3.5 space-y-2 text-left text-xs">
              <div className="flex items-center justify-between">
                <span className="text-neutral-400">Followers</span>
                <span className="font-bold text-white tabular-nums">
                  {userStats.followersCount} / {MIN_GO_LIVE_FOLLOWERS}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((userStats.followersCount / MIN_GO_LIVE_FOLLOWERS) * 100)
                    )}%`,
                  }}
                  className="h-full bg-[#E50914] rounded-full"
                />
              </div>
              <div className="flex items-center justify-between pt-1">
                <span className="text-neutral-400">Creator Level</span>
                <span className="font-bold text-white tabular-nums">
                  Level {userStats.level} / {MIN_GO_LIVE_LEVEL}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowKiwangoLock(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-sm font-bold"
            >
              Sawa, Rudi Live
            </button>
          </div>
        </div>
      )}

      {/* Go Live Setup Modal (Eligible Creators Only) */}
      {showGoLiveModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Start Live Broadcast"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowGoLiveModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-[#141416] border border-white/15 p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#E50914]" />
                <h2 className="font-display text-base font-extrabold text-white">
                  Go Live on StreamWilly
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowGoLiveModal(false)}
                aria-label="Close go live setup"
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-neutral-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleStartLiveSubmit} className="space-y-3">
              <div>
                <label
                  htmlFor="go-live-title"
                  className="block text-xs font-semibold text-neutral-300 mb-1.5"
                >
                  Live Title
                </label>
                <input
                  id="go-live-title"
                  type="text"
                  required
                  maxLength={120}
                  value={liveTitleInput}
                  onChange={(e) => setLiveTitleInput(e.target.value)}
                  placeholder="What are you streaming today?"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] border border-white/15 focus:border-[#E50914] focus:outline-none text-sm text-white"
                />
              </div>

              <button
                type="submit"
                disabled={startingLive}
                className="w-full min-h-[48px] rounded-xl bg-[#E50914] hover:bg-[#c80812] disabled:opacity-60 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2"
              >
                <Video className="w-4 h-4" />
                <span>{startingLive ? 'Starting Live...' : 'Start Live Now'}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Active 9:16 TikTok-Style Jitsi Live Room Screen */}
      {activeRoomSession && (
        <FunZoneLiveRoom
          initialRoom={activeRoomSession.room}
          initialMessages={activeRoomSession.messages}
          viewerId={viewerId}
          viewerName={viewerName}
          userStats={userStats}
          initialFollowingHost={activeRoomSession.isFollowingHost}
          movies={movies}
          syncError={syncError}
          onRetrySync={
            pendingSaveRoom
              ? () => {
                  setSyncError(null);
                  void saveLiveRoomInBackground(pendingSaveRoom);
                }
              : undefined
          }
          onUserStatsChange={setUserStats}
          onExitRoom={(endedRoomId) => {
            setActiveRoomSession(null);
            setSyncError(null);
            setPendingSaveRoom(null);
            if (endedRoomId) {
              setLiveRooms((prev) => prev.filter((r) => r.id !== endedRoomId));
            }
            void fetchLiveRooms();
          }}
          onShowToast={onShowToast}
        />
      )}
    </div>
  );
};

import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BellOff,
  Lock,
  MessageCircle,
  Search,
  Trash2,
  UserPlus,
  Volume2,
} from 'lucide-react';
import type {
  ChatBlockRecord,
  ChatMessage,
  ChatThreadMeta,
  FollowRelation,
  UserAccount,
} from '../types/streamwilly';
import {
  buildMutualInboxThreads,
  formatRelativeTimeShort,
  isChatBlocked,
  isFollowing,
  isMutualFollow,
} from '../utils/chatLogic';

interface InboxViewProps {
  currentUser: UserAccount | null;
  users: UserAccount[];
  follows: FollowRelation[];
  chatMessages: ChatMessage[];
  chatBlocks: ChatBlockRecord[];
  chatThreadMeta: ChatThreadMeta[];
  onBack: () => void;
  onRequireAccount: (reason: string) => void;
  onOpenThread: (peer: UserAccount) => void;
  onToggleFollow: (peerId: string) => void;
  onToggleMuteThread: (peerId: string, nextMuted: boolean) => void;
  onDeleteThread: (peerId: string) => void;
}

export const InboxView: React.FC<InboxViewProps> = ({
  currentUser,
  users,
  follows,
  chatMessages,
  chatBlocks,
  chatThreadMeta,
  onBack,
  onRequireAccount,
  onOpenThread,
  onToggleFollow,
  onToggleMuteThread,
  onDeleteThread,
}) => {
  const [query, setQuery] = useState('');
  const [swipedPeerId, setSwipedPeerId] = useState<string | null>(null);
  const swipeStartX = useRef<number | null>(null);

  const threads = useMemo(() => {
    if (!currentUser) return [];
    return buildMutualInboxThreads({
      currentUser,
      users,
      follows,
      messages: chatMessages,
      blocks: chatBlocks,
      threadMeta: chatThreadMeta,
    });
  }, [currentUser, users, follows, chatMessages, chatBlocks, chatThreadMeta]);

  const filteredThreads = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.peer.displayName.toLowerCase().includes(q) ||
        t.peer.username.toLowerCase().includes(q) ||
        (t.lastMessage?.text || '').toLowerCase().includes(q)
    );
  }, [threads, query]);

  const nonMutualConnections = useMemo(() => {
    if (!currentUser) return [];
    const q = query.trim().toLowerCase();
    return users
      .filter((u) => {
        if (u.id === currentUser.id) return false;
        if (isChatBlocked(currentUser.id, u.id, chatBlocks)) return false;
        if (isMutualFollow(currentUser.id, u.id, follows)) return false;
        const theyFollowMe = isFollowing(u.id, currentUser.id, follows);
        const iFollowThem = isFollowing(currentUser.id, u.id, follows);
        if (!theyFollowMe && !iFollowThem && !q) return false;
        if (q) {
          return (
            u.displayName.toLowerCase().includes(q) ||
            u.username.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .slice(0, 8);
  }, [currentUser, users, follows, chatBlocks, query]);

  return (
    <div className="w-full max-w-2xl mx-auto px-4 pt-3 pb-24 space-y-4">
      <header className="flex items-center justify-between gap-3 h-12">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="min-h-[44px] min-w-[44px] -ml-2 rounded-full hover:bg-white/10 flex items-center justify-center text-white"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-2">
          <MessageCircle className="w-5 h-5 text-[#0084FF]" />
          <h1 className="font-display text-xl font-bold text-white">Inbox</h1>
        </div>
        <div className="w-10" />
      </header>

      {!currentUser ? (
        <div className="rounded-2xl bg-[#141414] border border-white/10 p-6 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#0084FF]/15 text-[#0084FF] mx-auto flex items-center justify-center">
            <MessageCircle className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-white">
              Mutual Follower Messenger
            </h2>
            <p className="text-xs text-neutral-400">
              Create your StreamWilly account to follow creators and unlock private chats with mutual followers.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onRequireAccount('Create Account to interact')}
            className="min-h-[46px] px-6 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-sm font-semibold"
          >
            Create Account to interact
          </button>
        </div>
      ) : (
        <>
          {/* Search Chats Bar */}
          <div className="relative">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search chats..."
              aria-label="Search chats"
              className="w-full min-h-[44px] pl-10 pr-4 rounded-full bg-[#1C1C1E] border border-white/10 focus:border-[#0084FF] focus:outline-none text-sm text-white placeholder:text-neutral-500"
            />
          </div>

          {/* Active Online Mutual Bar */}
          {threads.some((t) => t.peer.showOnlineStatus && t.peer.online) && (
            <div className="flex items-center gap-3 overflow-x-auto no-scrollbar py-1">
              {threads
                .filter((t) => t.peer.showOnlineStatus && t.peer.online)
                .map(({ peer }) => (
                  <button
                    key={peer.id}
                    type="button"
                    onClick={() => onOpenThread(peer)}
                    className="flex flex-col items-center gap-1 shrink-0 w-16"
                  >
                    <div className="relative">
                      <img
                        src={peer.avatarUrl}
                        alt={peer.displayName}
                        className="w-12 h-12 rounded-full object-cover border border-white/15"
                      />
                      <span
                        aria-label="Online"
                        className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-[#0A0A0A]"
                      />
                    </div>
                    <span className="text-[11px] text-neutral-300 truncate max-w-full">
                      {peer.displayName.split(' ')[0]}
                    </span>
                  </button>
                ))}
            </div>
          )}

          {/* Mutual Friends Chats List */}
          {filteredThreads.length === 0 ? (
            <div className="rounded-2xl bg-[#141414] border border-white/10 p-6 text-center space-y-2">
              <MessageCircle className="w-8 h-8 text-neutral-500 mx-auto" />
              <p className="text-sm font-medium text-neutral-200">
                No chats yet. Follow people and get follow backs to start chatting.
              </p>
            </div>
          ) : (
            <section className="space-y-2" aria-label="Chat list">
              {filteredThreads.map(({ peer, lastMessage, unreadCount, muted }) => {
                const isSwiped = swipedPeerId === peer.id;
                const onlineVisible = peer.showOnlineStatus && peer.online;
                return (
                  <div
                    key={peer.id}
                    onPointerDown={(e) => {
                      swipeStartX.current = e.clientX;
                    }}
                    onPointerUp={(e) => {
                      if (swipeStartX.current === null) return;
                      const dx = e.clientX - swipeStartX.current;
                      swipeStartX.current = null;
                      if (dx < -45) setSwipedPeerId(peer.id);
                      else if (dx > 35 && isSwiped) setSwipedPeerId(null);
                    }}
                    className="relative rounded-2xl bg-[#141414] border border-white/10 overflow-hidden"
                  >
                    <div className="flex items-center justify-between gap-3 p-3">
                      <button
                        type="button"
                        onClick={() => onOpenThread(peer)}
                        className="flex items-center gap-3 flex-1 min-w-0 text-left"
                      >
                        <div className="relative shrink-0">
                          <img
                            src={peer.avatarUrl}
                            alt={peer.displayName}
                            className="w-12 h-12 rounded-full object-cover bg-neutral-800"
                          />
                          {onlineVisible && (
                            <span
                              aria-label="Online"
                              className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-[#141414]"
                            />
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display text-sm font-bold text-white truncate flex items-center gap-1.5">
                              <span>{peer.displayName}</span>
                              {muted && (
                                <BellOff className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
                              )}
                            </span>
                            <span className="text-[11px] text-neutral-400 shrink-0 tabular-nums">
                              {lastMessage
                                ? formatRelativeTimeShort(lastMessage.createdAt)
                                : 'Mutual'}
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 mt-0.5">
                            <p
                              className={`text-xs truncate ${
                                unreadCount > 0
                                  ? 'text-white font-semibold'
                                  : 'text-neutral-400'
                              }`}
                            >
                              {lastMessage
                                ? lastMessage.senderId === currentUser.id
                                  ? `You: ${lastMessage.text}`
                                  : lastMessage.text
                                : `Mutual followers · Tap to say hi`}
                            </p>
                            {unreadCount > 0 && (
                              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#0084FF] text-white text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                                {unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>

                      {/* Accessible Mute & Delete thread controls (plus swipe-left reveal) */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onToggleMuteThread(peer.id, !muted)}
                          aria-label={
                            muted
                              ? `Unmute ${peer.displayName}`
                              : `Mute ${peer.displayName}`
                          }
                          className={`min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center transition-colors ${
                            muted
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-white/5 hover:bg-white/10 text-neutral-400'
                          }`}
                        >
                          {muted ? (
                            <Volume2 className="w-4 h-4" />
                          ) : (
                            <BellOff className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteThread(peer.id);
                            setSwipedPeerId(null);
                          }}
                          aria-label={`Delete chat with ${peer.displayName}`}
                          className={`min-h-[36px] px-2.5 rounded-xl flex items-center gap-1 text-xs font-semibold transition-colors ${
                            isSwiped
                              ? 'bg-[#E50914] text-white'
                              : 'bg-red-500/10 hover:bg-red-500/20 text-red-400'
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          {isSwiped && <span>Delete</span>}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {/* One-way Followers / Pending Mutuals ("Follow Back to Chat") */}
          {nonMutualConnections.length > 0 && (
            <section className="space-y-2 pt-2">
              <h2 className="font-display text-xs font-bold uppercase tracking-wider text-neutral-400">
                Follow Back to Unlock Chat
              </h2>
              <div className="space-y-2">
                {nonMutualConnections.map((person) => {
                  const theyFollowMe = isFollowing(
                    person.id,
                    currentUser.id,
                    follows
                  );
                  const iFollowThem = isFollowing(
                    currentUser.id,
                    person.id,
                    follows
                  );
                  return (
                    <div
                      key={person.id}
                      className="rounded-2xl bg-[#141414] border border-white/10 p-3 flex items-center justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenThread(person)}
                        className="flex items-center gap-3 min-w-0 text-left flex-1"
                      >
                        <img
                          src={person.avatarUrl}
                          alt={person.displayName}
                          className="w-11 h-11 rounded-full object-cover shrink-0 bg-neutral-800"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate">
                            {person.displayName}
                          </p>
                          <p className="text-[11px] text-neutral-400 flex items-center gap-1 truncate">
                            <Lock className="w-3 h-3 text-neutral-500 shrink-0" />
                            <span>
                              {theyFollowMe
                                ? 'Follows you · Follow Back to Chat'
                                : iFollowThem
                                ? 'Waiting for follow back'
                                : 'Follow Back to Chat'}
                            </span>
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleFollow(person.id)}
                        className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 ${
                          iFollowThem
                            ? 'bg-white/10 text-neutral-200'
                            : 'bg-[#0084FF] hover:bg-[#0073e6] text-white'
                        }`}
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>
                          {theyFollowMe
                            ? 'Follow Back'
                            : iFollowThem
                            ? 'Following'
                            : 'Follow'}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};

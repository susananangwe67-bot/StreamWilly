import React from 'react';
import {
  Bell,
  Clock,
  Download,
  Lock,
  MessageCircle,
  Settings,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import type {
  FollowRelation,
  UserAccount,
} from '../types/streamwilly';
import { isFollowing, isMutualFollow } from '../utils/chatLogic';

interface ProfileViewProps {
  currentUser: UserAccount | null;
  users: UserAccount[];
  follows: FollowRelation[];
  unreadNotificationCount: number;
  unreadChatCount: number;
  downloadsCount: number;
  watchLaterCount: number;
  onOpenNotifications: () => void;
  onOpenInbox: () => void;
  onOpenSettings: () => void;
  onOpenDownloads: () => void;
  onOpenWatchLater: () => void;
  onRequireAccount: (reason: string) => void;
  onToggleFollow: (peerId: string) => void;
  onOpenChatWith: (peer: UserAccount) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  currentUser,
  users,
  follows,
  unreadNotificationCount,
  unreadChatCount,
  downloadsCount,
  watchLaterCount,
  onOpenNotifications,
  onOpenInbox,
  onOpenSettings,
  onOpenDownloads,
  onOpenWatchLater,
  onRequireAccount,
  onToggleFollow,
  onOpenChatWith,
}) => {
  const followersCount = currentUser
    ? follows.filter((f) => f.followingId === currentUser.id).length
    : 0;
  const followingCount = currentUser
    ? follows.filter((f) => f.followerId === currentUser.id).length
    : 0;
  const otherUsers = currentUser
    ? users.filter((u) => u.id !== currentUser.id)
    : users;
  const mutualCount = currentUser
    ? otherUsers.filter((u) => isMutualFollow(currentUser.id, u.id, follows)).length
    : 0;

  return (
    <div className="w-full max-w-2xl mx-auto px-4 pt-3 pb-24 space-y-5">
      {/* Top Bar with Bell (unread dot), small Inbox icon top-right, and Settings */}
      <header className="flex items-center justify-between gap-2 h-12">
        <div className="min-w-0">
          <h1 className="font-display text-xl font-bold text-white truncate">
            {currentUser ? `@${currentUser.username}` : 'Profile'}
          </h1>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="Open notifications"
            className="relative min-h-[42px] min-w-[42px] rounded-full hover:bg-white/10 flex items-center justify-center text-white"
          >
            <Bell className="w-5 h-5" />
            {unreadNotificationCount > 0 && (
              <span
                aria-label={`${unreadNotificationCount} unread notifications`}
                className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-[#E50914] ring-2 ring-[#0A0A0A]"
              />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenInbox}
            aria-label="Open Inbox"
            className="relative min-h-[42px] min-w-[42px] rounded-full hover:bg-white/10 flex items-center justify-center text-white"
          >
            <MessageCircle className="w-5 h-5 text-[#0084FF]" />
            {unreadChatCount > 0 && (
              <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#0084FF] text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                {unreadChatCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Open Settings"
            className="min-h-[42px] min-w-[42px] rounded-full hover:bg-white/10 flex items-center justify-center text-white"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Account Hero */}
      {currentUser ? (
        <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-4">
          <div className="flex items-center gap-3.5">
            <img
              src={currentUser.avatarUrl}
              alt={currentUser.displayName}
              className="w-16 h-16 rounded-full object-cover border-2 border-[#E50914]"
            />
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-lg font-bold text-white truncate">
                {currentUser.displayName}
              </h2>
              <p className="text-xs text-neutral-400">@{currentUser.username}</p>
              <p className="text-xs text-neutral-300 mt-1 line-clamp-2">
                {currentUser.bio}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onRequireAccount('Update Profile')}
              className="min-h-[36px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white shrink-0"
            >
              Edit
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 text-center">
            <div>
              <p className="font-display text-base font-bold text-white tabular-nums">
                {followersCount}
              </p>
              <p className="text-[11px] text-neutral-400">Followers</p>
            </div>
            <div>
              <p className="font-display text-base font-bold text-white tabular-nums">
                {followingCount}
              </p>
              <p className="text-[11px] text-neutral-400">Following</p>
            </div>
            <div>
              <p className="font-display text-base font-bold text-[#0084FF] tabular-nums">
                {mutualCount}
              </p>
              <p className="text-[11px] text-neutral-400">Mutual Friends</p>
            </div>
          </div>
        </section>
      ) : (
        <section className="rounded-2xl bg-[#141414] border border-white/10 p-5 text-center space-y-3">
          <h2 className="font-display text-lg font-bold text-white">
            Join StreamWilly FunZone
          </h2>
          <p className="text-xs text-neutral-400">
            Create an account to post reels, like, reply to comments, follow creators, and chat with mutual followers.
          </p>
          <button
            type="button"
            onClick={() => onRequireAccount('Create Account to interact')}
            className="min-h-[44px] px-6 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-white text-sm font-semibold"
          >
            Create Account to interact
          </button>
        </section>
      )}

      {/* Library Shortcuts (Downloads, Watch Later, Settings) */}
      <section className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={onOpenDownloads}
          className="rounded-2xl bg-[#141414] hover:bg-[#1b1b1e] border border-white/10 p-3 text-left space-y-1"
        >
          <Download className="w-4 h-4 text-[#E50914]" />
          <p className="text-xs font-bold text-white">Downloads</p>
          <p className="text-[11px] text-neutral-400 tabular-nums">{downloadsCount} saved</p>
        </button>

        <button
          type="button"
          onClick={onOpenWatchLater}
          className="rounded-2xl bg-[#141414] hover:bg-[#1b1b1e] border border-white/10 p-3 text-left space-y-1"
        >
          <Clock className="w-4 h-4 text-[#E50914]" />
          <p className="text-xs font-bold text-white">Watch Later</p>
          <p className="text-[11px] text-neutral-400 tabular-nums">{watchLaterCount} queued</p>
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          className="rounded-2xl bg-[#141414] hover:bg-[#1b1b1e] border border-white/10 p-3 text-left space-y-1"
        >
          <Settings className="w-4 h-4 text-[#E50914]" />
          <p className="text-xs font-bold text-white">Settings</p>
          <p className="text-[11px] text-neutral-400">Chat &amp; Admin</p>
        </button>
      </section>

      {/* Creators / Follow & Chat Status */}
      <section className="space-y-2.5">
        <h2 className="font-display text-sm font-bold uppercase tracking-wider text-neutral-400">
          Creators &amp; Friends
        </h2>
        <div className="space-y-2">
          {otherUsers.map((person) => {
            const iFollow = currentUser
              ? isFollowing(currentUser.id, person.id, follows)
              : false;
            const theyFollow = currentUser
              ? isFollowing(person.id, currentUser.id, follows)
              : false;
            const mutual = currentUser
              ? isMutualFollow(currentUser.id, person.id, follows)
              : false;

            return (
              <div
                key={person.id}
                className="rounded-2xl bg-[#141414] border border-white/10 p-3 flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="relative shrink-0">
                    <img
                      src={person.avatarUrl}
                      alt={person.displayName}
                      className="w-11 h-11 rounded-full object-cover bg-neutral-800"
                    />
                    {person.showOnlineStatus && person.online && (
                      <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-[#141414]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate">
                      {person.displayName}
                    </p>
                    <p className="text-[11px] text-neutral-400 truncate">
                      @{person.username}
                      {theyFollow && !iFollow ? ' · Follows you' : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleFollow(person.id)}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1 ${
                      iFollow
                        ? 'bg-white/10 text-neutral-200'
                        : 'bg-[#E50914] text-white'
                    }`}
                  >
                    {iFollow ? (
                      <>
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>Following</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>{theyFollow ? 'Follow Back' : 'Follow'}</span>
                      </>
                    )}
                  </button>

                  {currentUser && (
                    <button
                      type="button"
                      onClick={() => onOpenChatWith(person)}
                      aria-label={
                        mutual
                          ? `Message ${person.displayName}`
                          : `Follow Back to Chat with ${person.displayName}`
                      }
                      className={`min-h-[36px] px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 ${
                        mutual
                          ? 'bg-[#0084FF] text-white'
                          : 'bg-white/5 text-neutral-400 border border-white/10'
                      }`}
                    >
                      {mutual ? (
                        <>
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Chat</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3 h-3" />
                          <span className="hidden sm:inline">Follow Back</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

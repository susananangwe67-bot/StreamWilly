import React from 'react';
import { Bell, Check, Heart, MessageCircle, Reply, UserPlus, X } from 'lucide-react';
import type { FollowRelation, PrivateNotification, UserAccount } from '../types/streamwilly';
import { formatRelativeTimeShort, isFollowing } from '../utils/chatLogic';

interface NotificationsModalProps {
  open: boolean;
  currentUser: UserAccount | null;
  notifications: PrivateNotification[];
  follows: FollowRelation[];
  onClose: () => void;
  onMarkAllRead: () => void;
  onFollowToggle: (targetUserId: string) => void;
  onOpenCreateAccount: () => void;
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({
  open,
  currentUser,
  notifications,
  follows,
  onClose,
  onMarkAllRead,
  onFollowToggle,
  onOpenCreateAccount,
}) => {
  if (!open) return null;

  const renderBadgeIcon = (type: PrivateNotification['type']) => {
    if (type === 'like') return <Heart className="w-3.5 h-3.5 text-[#E50914] fill-current" />;
    if (type === 'comment') return <MessageCircle className="w-3.5 h-3.5 text-sky-400" />;
    if (type === 'reply') return <Reply className="w-3.5 h-3.5 text-emerald-400" />;
    return <UserPlus className="w-3.5 h-3.5 text-amber-400" />;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Private Notifications"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
    >
      <div className="w-full max-w-md max-h-[82vh] flex flex-col rounded-3xl bg-[#141414] border border-white/15 overflow-hidden">
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-[#E50914]" />
            <h2 className="font-display text-lg font-bold text-white">
              Notifications
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {currentUser && notifications.some((n) => !n.read) && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="min-h-[34px] px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-white inline-flex items-center gap-1"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Mark read</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="min-h-[40px] min-w-[40px] rounded-full hover:bg-white/10 flex items-center justify-center text-neutral-400"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {!currentUser ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm font-semibold text-white">
                Notifications are private to your account
              </p>
              <p className="text-xs text-neutral-400">
                Create Account to interact and receive likes, comment replies, and new follower alerts.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCreateAccount();
                }}
                className="min-h-[42px] px-5 rounded-xl bg-[#E50914] text-white text-xs font-semibold"
              >
                Create Account
              </button>
            </div>
          ) : notifications.length === 0 ? (
            <div className="py-10 text-center space-y-1.5">
              <p className="text-sm font-semibold text-white">No notifications yet</p>
              <p className="text-xs text-neutral-400">
                When someone likes, comments, replies, or follows you, only you will see it here.
              </p>
            </div>
          ) : (
            notifications.map((item) => {
              const followingActor = isFollowing(
                currentUser.id,
                item.actorUserId,
                follows
              );
              return (
                <div
                  key={item.id}
                  className={`rounded-2xl border p-3 flex items-center justify-between gap-3 ${
                    item.read
                      ? 'bg-[#0F0F10] border-white/5'
                      : 'bg-[#1A1A1E] border-[#E50914]/35'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="relative shrink-0">
                      <img
                        src={item.actorAvatarUrl}
                        alt={item.actorUsername}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-full object-cover bg-neutral-800"
                      />
                      <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#141414] border border-white/15 flex items-center justify-center">
                        {renderBadgeIcon(item.type)}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm text-white leading-snug">
                        {item.message}
                      </p>
                      <p className="text-[11px] text-neutral-400 mt-0.5">
                        {formatRelativeTimeShort(item.createdAt)}
                      </p>
                    </div>
                  </div>

                  {item.type === 'follow' && (
                    <button
                      type="button"
                      onClick={() => onFollowToggle(item.actorUserId)}
                      className={`shrink-0 min-h-[34px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap ${
                        followingActor
                          ? 'bg-white/10 text-neutral-200'
                          : 'bg-[#E50914] text-white'
                      }`}
                    >
                      {followingActor ? 'Following' : 'Follow Back'}
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

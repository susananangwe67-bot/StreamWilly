import type {
  ChatBlockRecord,
  ChatMessage,
  ChatThreadMeta,
  FollowRelation,
  UserAccount,
} from '../types/streamwilly';

export type ChatAccessStatus =
  | 'mutual'
  | 'follow_back_required'
  | 'blocked'
  | 'mutual_chats_disabled';

export function isFollowing(
  followerId: string,
  followingId: string,
  follows: FollowRelation[]
): boolean {
  return follows.some(
    (f) => f.followerId === followerId && f.followingId === followingId
  );
}

export function isMutualFollow(
  userAId: string,
  userBId: string,
  follows: FollowRelation[]
): boolean {
  if (userAId === userBId) return false;
  return (
    isFollowing(userAId, userBId, follows) &&
    isFollowing(userBId, userAId, follows)
  );
}

export function isChatBlocked(
  userAId: string,
  userBId: string,
  blocks: ChatBlockRecord[]
): boolean {
  return blocks.some(
    (b) =>
      (b.blockerId === userAId && b.blockedId === userBId) ||
      (b.blockerId === userBId && b.blockedId === userAId)
  );
}

export function getChatAccessStatus(params: {
  currentUserId: string;
  peer: UserAccount;
  follows: FollowRelation[];
  blocks: ChatBlockRecord[];
  currentUserAllowsMutualChats?: boolean;
}): ChatAccessStatus {
  const {
    currentUserId,
    peer,
    follows,
    blocks,
    currentUserAllowsMutualChats = true,
  } = params;

  if (isChatBlocked(currentUserId, peer.id, blocks)) {
    return 'blocked';
  }
  if (!isMutualFollow(currentUserId, peer.id, follows)) {
    return 'follow_back_required';
  }
  if (!currentUserAllowsMutualChats || !peer.allowMutualChats) {
    return 'mutual_chats_disabled';
  }
  return 'mutual';
}

export function formatRelativeTimeShort(isoOrMs: string | number, nowMs = Date.now()): string {
  const ts = typeof isoOrMs === 'number' ? isoOrMs : Date.parse(isoOrMs);
  if (Number.isNaN(ts)) return 'now';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return 'now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `${days}d`;
}

export interface InboxThreadSummary {
  peer: UserAccount;
  lastMessage: ChatMessage | null;
  unreadCount: number;
  muted: boolean;
  accessStatus: ChatAccessStatus;
}

export function buildMutualInboxThreads(params: {
  currentUser: UserAccount;
  users: UserAccount[];
  follows: FollowRelation[];
  messages: ChatMessage[];
  blocks: ChatBlockRecord[];
  threadMeta: ChatThreadMeta[];
}): InboxThreadSummary[] {
  const { currentUser, users, follows, messages, blocks, threadMeta } = params;

  const threads: InboxThreadSummary[] = [];

  for (const peer of users) {
    if (peer.id === currentUser.id) continue;
    if (!isMutualFollow(currentUser.id, peer.id, follows)) continue;
    if (isChatBlocked(currentUser.id, peer.id, blocks)) continue;

    const meta = threadMeta.find(
      (m) => m.userId === currentUser.id && m.peerId === peer.id
    );
    const deletedAtMs = meta?.deletedAt ? Date.parse(meta.deletedAt) : 0;

    const convoMessages = messages
      .filter((msg) => {
        const isPair =
          (msg.senderId === currentUser.id && msg.recipientId === peer.id) ||
          (msg.senderId === peer.id && msg.recipientId === currentUser.id);
        if (!isPair) return false;
        if (deletedAtMs > 0 && Date.parse(msg.createdAt) <= deletedAtMs) return false;
        return true;
      })
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

    // If user deleted the chat and no newer messages arrived since deletion, hide from list
    if (meta?.deletedAt && convoMessages.length === 0) {
      continue;
    }

    const lastMessage =
      convoMessages.length > 0 ? convoMessages[convoMessages.length - 1] : null;
    const unreadCount = convoMessages.filter(
      (m) => m.recipientId === currentUser.id && !m.readByRecipient
    ).length;

    const accessStatus = getChatAccessStatus({
      currentUserId: currentUser.id,
      peer,
      follows,
      blocks,
      currentUserAllowsMutualChats: currentUser.allowMutualChats,
    });

    threads.push({
      peer,
      lastMessage,
      unreadCount,
      muted: Boolean(meta?.muted),
      accessStatus,
    });
  }

  threads.sort((a, b) => {
    const tA = a.lastMessage ? Date.parse(a.lastMessage.createdAt) : 0;
    const tB = b.lastMessage ? Date.parse(b.lastMessage.createdAt) : 0;
    return tB - tA;
  });

  return threads;
}

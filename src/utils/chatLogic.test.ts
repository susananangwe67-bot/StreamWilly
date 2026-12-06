import test from 'node:test';
import assert from 'node:assert/strict';
import type { ChatMessage, FollowRelation, UserAccount } from '../types/streamwilly';
import {
  buildMutualInboxThreads,
  formatRelativeTimeShort,
  getChatAccessStatus,
  isMutualFollow,
} from './chatLogic';

const makeUser = (id: string, username: string): UserAccount => ({
  id,
  username,
  displayName: username,
  avatarUrl: '',
  bio: '',
  online: true,
  lastActiveAt: '2026-12-05T12:00:00Z',
  allowMutualChats: true,
  showOnlineStatus: true,
  readReceipts: true,
  createdAt: '2026-12-01T12:00:00Z',
});

test('isMutualFollow requires bidirectional following', () => {
  const follows: FollowRelation[] = [
    { followerId: 'me', followingId: 'john', createdAt: '2026-12-05T10:00:00Z' },
    { followerId: 'john', followingId: 'me', createdAt: '2026-12-05T10:01:00Z' },
    { followerId: 'me', followingId: 'alex', createdAt: '2026-12-05T10:02:00Z' },
  ];
  assert.equal(isMutualFollow('me', 'john', follows), true);
  assert.equal(isMutualFollow('me', 'alex', follows), false);
});

test('getChatAccessStatus enforces mutual follow, block, and settings toggles', () => {
  const john = makeUser('john', 'john');
  const alex = makeUser('alex', 'alex');
  const follows: FollowRelation[] = [
    { followerId: 'me', followingId: 'john', createdAt: '2026-12-05T10:00:00Z' },
    { followerId: 'john', followingId: 'me', createdAt: '2026-12-05T10:01:00Z' },
    { followerId: 'me', followingId: 'alex', createdAt: '2026-12-05T10:02:00Z' },
  ];

  assert.equal(
    getChatAccessStatus({ currentUserId: 'me', peer: john, follows, blocks: [] }),
    'mutual'
  );
  assert.equal(
    getChatAccessStatus({ currentUserId: 'me', peer: alex, follows, blocks: [] }),
    'follow_back_required'
  );
  assert.equal(
    getChatAccessStatus({
      currentUserId: 'me',
      peer: john,
      follows,
      blocks: [{ blockerId: 'me', blockedId: 'john', createdAt: '2026-12-05T11:00:00Z' }],
    }),
    'blocked'
  );
  assert.equal(
    getChatAccessStatus({
      currentUserId: 'me',
      peer: { ...john, allowMutualChats: false },
      follows,
      blocks: [],
    }),
    'mutual_chats_disabled'
  );
});

test('buildMutualInboxThreads scopes threads privately to mutual friends and unread counts', () => {
  const me = makeUser('me', 'me');
  const john = makeUser('john', 'john');
  const alex = makeUser('alex', 'alex');

  const follows: FollowRelation[] = [
    { followerId: 'me', followingId: 'john', createdAt: '2026-12-05T10:00:00Z' },
    { followerId: 'john', followingId: 'me', createdAt: '2026-12-05T10:01:00Z' },
    { followerId: 'me', followingId: 'alex', createdAt: '2026-12-05T10:02:00Z' },
  ];

  const messages: ChatMessage[] = [
    {
      id: 'm1',
      senderId: 'john',
      recipientId: 'me',
      kind: 'text',
      text: 'Hey, watched that thriller!',
      readByRecipient: false,
      createdAt: '2026-12-05T12:00:00Z',
    },
    {
      id: 'm2',
      senderId: 'alex',
      recipientId: 'john',
      kind: 'text',
      text: 'Private between alex and john',
      readByRecipient: false,
      createdAt: '2026-12-05T12:05:00Z',
    },
  ];

  const inbox = buildMutualInboxThreads({
    currentUser: me,
    users: [me, john, alex],
    follows,
    messages,
    blocks: [],
    threadMeta: [],
  });

  assert.equal(inbox.length, 1);
  assert.equal(inbox[0].peer.id, 'john');
  assert.equal(inbox[0].unreadCount, 1);
  assert.equal(inbox[0].lastMessage?.text, 'Hey, watched that thriller!');
});

test('formatRelativeTimeShort formats minutes, hours, and days', () => {
  const base = Date.parse('2026-12-05T12:00:00Z');
  assert.equal(formatRelativeTimeShort(base - 20_000, base), 'now');
  assert.equal(formatRelativeTimeShort(base - 2 * 60_000, base), '2m');
  assert.equal(formatRelativeTimeShort(base - 3 * 3600_000, base), '3h');
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addLocalComment,
  formatCompactViews,
  getLocalComments,
  getLocalLikesCount,
  getLocalMyList,
  getLocalUserRating,
  getLocalViews,
  isMovieInLocalMyList,
  isMovieLikedLocally,
  parseDurationLabelToSeconds,
  recordMovieViewIfEligible,
  setLocalUserRating,
  toggleLocalLike,
  toggleLocalMyList,
} from './localEngagement';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

test('My List toggles and persists movie IDs in localStorage', () => {
  const store = new MemoryStorage();
  assert.deepEqual(getLocalMyList(store), []);
  assert.equal(toggleLocalMyList('m1', store).added, true);
  assert.equal(isMovieInLocalMyList('m1', store), true);
  assert.equal(toggleLocalMyList('m1', store).added, false);
  assert.equal(isMovieInLocalMyList('m1', store), false);
});

test('Like toggles count +1/-1 and persists after reload', () => {
  const store = new MemoryStorage();
  assert.equal(isMovieLikedLocally('m1', store), false);
  assert.equal(getLocalLikesCount('m1', store), 0);

  const on = toggleLocalLike('m1', 0, store);
  assert.deepEqual(on, { liked: true, count: 1 });
  assert.equal(isMovieLikedLocally('m1', store), true);
  assert.equal(getLocalLikesCount('m1', store), 1);

  const off = toggleLocalLike('m1', 1, store);
  assert.deepEqual(off, { liked: false, count: 0 });
});

test('Comments prepend newest first and star rating persists', () => {
  const store = new MemoryStorage();
  addLocalComment('m1', { name: 'Ali', text: 'First', rating: 5 }, store);
  const next = addLocalComment('m1', { name: 'Sara', text: 'Second', rating: 4 }, store);
  assert.equal(next.length, 2);
  assert.equal(next[0].name, 'Sara');
  assert.equal(getLocalComments('m1', store).length, 2);

  setLocalUserRating('m1', 4, store);
  assert.equal(getLocalUserRating('m1', store), 4);
});

test('Views count +1 only after >10s playback and max once per 24h', () => {
  const store = new MemoryStorage();
  const t0 = 1_700_000_000_000;
  assert.deepEqual(recordMovieViewIfEligible('m1', 8, t0, store), {
    counted: false,
    views: 0,
  });
  assert.deepEqual(recordMovieViewIfEligible('m1', 11, t0, store), {
    counted: true,
    views: 1,
  });
  // Within 24h: must not double-count
  assert.deepEqual(recordMovieViewIfEligible('m1', 60, t0 + 3600_000, store), {
    counted: false,
    views: 1,
  });
  // After 24h: counts again
  assert.deepEqual(recordMovieViewIfEligible('m1', 15, t0 + 25 * 3600_000, store), {
    counted: true,
    views: 2,
  });
  assert.equal(getLocalViews('m1', store), 2);
});

test('formatCompactViews and parseDurationLabelToSeconds format cleanly', () => {
  assert.equal(formatCompactViews(0), '0');
  assert.equal(formatCompactViews(1200), '1.2K');
  assert.equal(formatCompactViews(1500000), '1.5M');
  assert.equal(parseDurationLabelToSeconds('1h 52m'), 112 * 60);
  assert.equal(parseDurationLabelToSeconds('95'), 95 * 60);
  assert.equal(parseDurationLabelToSeconds(''), 0);
});

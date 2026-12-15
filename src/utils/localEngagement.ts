/**
 * StreamWilly localStorage Engagement & Views Store (no login required)
 * Keys:
 * - streamwilly_mylist                -> string[] (movie IDs)
 * - streamwilly_likes                 -> string[] (movie IDs liked by this browser)
 * - streamwilly_likes_count_{movieId} -> number   (persisted real count)
 * - streamwilly_comments_{movieId}    -> LocalCommentEntry[]
 * - streamwilly_user_rating_{movieId} -> number (1..5)
 * - streamwilly_views_{movieId}       -> number
 * - streamwilly_viewed_{movieId}      -> number (last counted timestamp ms)
 */

export interface LocalCommentEntry {
  id: string;
  name: string;
  text: string;
  date: string;
  rating?: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const MY_LIST_KEY = 'streamwilly_mylist';
const LIKES_KEY = 'streamwilly_likes';
const DAY_MS = 24 * 60 * 60 * 1000;

function getStorage(storage?: StorageLike): StorageLike | null {
  if (storage) return storage;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

function readJsonArray<T>(store: StorageLike | null, key: string): T[] {
  if (!store) return [];
  try {
    const raw = store.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeJson(store: StorageLike | null, key: string, value: unknown): void {
  if (!store) return;
  try {
    store.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

// ============================================================================
// MY LIST (streamwilly_mylist)
// ============================================================================

export function getLocalMyList(storage?: StorageLike): string[] {
  const store = getStorage(storage);
  return readJsonArray<string>(store, MY_LIST_KEY).filter(
    (id): id is string => typeof id === 'string' && id.trim().length > 0
  );
}

export function isMovieInLocalMyList(movieId: string, storage?: StorageLike): boolean {
  return getLocalMyList(storage).includes(movieId);
}

export function toggleLocalMyList(
  movieId: string,
  storage?: StorageLike
): { list: string[]; added: boolean } {
  const store = getStorage(storage);
  const current = getLocalMyList(store ?? undefined);
  const exists = current.includes(movieId);
  const next = exists ? current.filter((id) => id !== movieId) : [movieId, ...current];
  writeJson(store, MY_LIST_KEY, next);
  return { list: next, added: !exists };
}

// ============================================================================
// LIKES (streamwilly_likes + streamwilly_likes_count_{movieId})
// ============================================================================

export function getLocalLikedMovieIds(storage?: StorageLike): string[] {
  const store = getStorage(storage);
  return readJsonArray<string>(store, LIKES_KEY).filter(
    (id): id is string => typeof id === 'string' && id.trim().length > 0
  );
}

export function isMovieLikedLocally(movieId: string, storage?: StorageLike): boolean {
  return getLocalLikedMovieIds(storage).includes(movieId);
}

export function getLocalLikesCount(movieId: string, storage?: StorageLike): number {
  const store = getStorage(storage);
  if (!store) return 0;
  const raw = Number(store.getItem(`streamwilly_likes_count_${movieId}`));
  if (Number.isFinite(raw) && raw >= 0) return Math.floor(raw);
  return isMovieLikedLocally(movieId, store) ? 1 : 0;
}

export function toggleLocalLike(
  movieId: string,
  fallbackCount = 0,
  storage?: StorageLike
): { liked: boolean; count: number } {
  const store = getStorage(storage);
  const ids = getLocalLikedMovieIds(store ?? undefined);
  const wasLiked = ids.includes(movieId);
  const nextIds = wasLiked ? ids.filter((id) => id !== movieId) : [movieId, ...ids];
  writeJson(store, LIKES_KEY, nextIds);

  const storedCountRaw = store?.getItem(`streamwilly_likes_count_${movieId}`);
  const baseCount =
    storedCountRaw !== null && storedCountRaw !== undefined && storedCountRaw !== ''
      ? Math.max(0, Number(storedCountRaw) || 0)
      : Math.max(0, fallbackCount);
  const nextCount = wasLiked ? Math.max(0, baseCount - 1) : baseCount + 1;
  store?.setItem(`streamwilly_likes_count_${movieId}`, String(nextCount));

  return { liked: !wasLiked, count: nextCount };
}

// ============================================================================
// COMMENTS & STAR RATING (streamwilly_comments_{movieId})
// ============================================================================

export function getLocalComments(
  movieId: string,
  storage?: StorageLike
): LocalCommentEntry[] {
  const store = getStorage(storage);
  return readJsonArray<LocalCommentEntry>(store, `streamwilly_comments_${movieId}`).filter(
    (c) => c && typeof c.text === 'string' && c.text.trim().length > 0
  );
}

export function addLocalComment(
  movieId: string,
  entry: Omit<LocalCommentEntry, 'id' | 'date'> & { date?: string },
  storage?: StorageLike
): LocalCommentEntry[] {
  const store = getStorage(storage);
  const existing = getLocalComments(movieId, store ?? undefined);
  const nextEntry: LocalCommentEntry = {
    id: `lc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: String(entry.name || 'Viewer').trim() || 'Viewer',
    text: String(entry.text || '').trim(),
    date: entry.date || new Date().toISOString(),
    rating:
      typeof entry.rating === 'number' && entry.rating >= 1 && entry.rating <= 5
        ? Math.round(entry.rating)
        : undefined,
  };
  const next = [nextEntry, ...existing];
  writeJson(store, `streamwilly_comments_${movieId}`, next);
  return next;
}

export function getLocalUserRating(movieId: string, storage?: StorageLike): number {
  const store = getStorage(storage);
  if (!store) return 0;
  const val = Number(store.getItem(`streamwilly_user_rating_${movieId}`));
  return Number.isFinite(val) && val >= 1 && val <= 5 ? Math.round(val) : 0;
}

export function setLocalUserRating(
  movieId: string,
  rating: number,
  storage?: StorageLike
): number {
  const store = getStorage(storage);
  const clamped = Math.max(1, Math.min(5, Math.round(rating)));
  store?.setItem(`streamwilly_user_rating_${movieId}`, String(clamped));
  return clamped;
}

// ============================================================================
// REAL VIEWS (streamwilly_views_{movieId} & streamwilly_viewed_{movieId})
// Count +1 ONLY after >10s playback, max once per 24 hours per movie per browser
// ============================================================================

export function getLocalViews(movieId: string, storage?: StorageLike): number {
  const store = getStorage(storage);
  if (!store) return 0;
  const raw = Number(store.getItem(`streamwilly_views_${movieId}`));
  return Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : 0;
}

export function getDailyViewKey(movieId: string, nowMs = Date.now()): string {
  const dateStr = new Date(nowMs).toISOString().slice(0, 10);
  return `viewed_${movieId}_${dateStr}`;
}

export function recordMovieViewIfEligible(
  movieId: string,
  watchedSeconds: number,
  nowMs = Date.now(),
  storage?: StorageLike
): { counted: boolean; views: number } {
  const store = getStorage(storage);
  const current = getLocalViews(movieId, store ?? undefined);
  if (!movieId || watchedSeconds <= 30 || !store) {
    return { counted: false, views: current };
  }

  const dailyKey = getDailyViewKey(movieId, nowMs);
  if (store.getItem(dailyKey)) {
    return { counted: false, views: current };
  }

  const lastViewed = Number(store.getItem(`streamwilly_viewed_${movieId}`)) || 0;
  if (lastViewed > 0 && nowMs - lastViewed < DAY_MS) {
    return { counted: false, views: current };
  }

  const next = current + 1;
  store.setItem(`streamwilly_views_${movieId}`, String(next));
  store.setItem(`streamwilly_viewed_${movieId}`, String(nowMs));
  store.setItem(dailyKey, '1');
  return { counted: true, views: next };
}

export function formatCompactViews(count: number): string {
  const safe = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
  if (safe >= 1_000_000) return `${(safe / 1_000_000).toFixed(1)}M`;
  if (safe >= 1_000) return `${(safe / 1_000).toFixed(1)}K`;
  return String(safe);
}

/**
 * Format duration input like "1h 52m" or "112" (minutes) into seconds.
 */
export function parseDurationLabelToSeconds(raw: string): number {
  const input = String(raw || '').trim().toLowerCase();
  if (!input) return 0;
  const hmMatch = input.match(/(?:(\d+)\s*h)?\s*(?:(\d+)\s*m)?/);
  if (hmMatch && (hmMatch[1] || hmMatch[2])) {
    const h = Number(hmMatch[1] || 0);
    const m = Number(hmMatch[2] || 0);
    if (h > 0 || m > 0) return (h * 60 + m) * 60;
  }
  const numeric = Number(input);
  if (Number.isFinite(numeric) && numeric > 0) {
    return Math.round(numeric * 60);
  }
  return 0;
}

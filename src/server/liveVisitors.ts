import type {
  DailyStatsRow,
  LeftPresenceUser,
  LivePresenceUser,
  LiveVisitorsPayload,
  VisitorRecord,
  VisitorRetentionDays,
} from '../types/streamwilly';
import {
  PRESENCE_TIMEOUT_MS,
  SUPABASE_LIVE_VISITORS_SQL,
  buildDailyStatsDashboardView,
  computeStorageUsage,
  createEmptyDailyStatsRow,
  detectBrowserLabel,
  detectDeviceLabel,
  getTopMovieFromCounts,
  runVisitorAutoClean,
  sanitizeAnonymousVisitorId,
  sanitizeCityLabel,
  sanitizeRetentionDays,
  sanitizeShortText,
  toUtcDateKey,
} from '../utils/liveVisitors';
import {
  buildSupabaseHeaders,
  getSupabaseConfig,
} from '../utils/supabaseClient';
import { saveStore, type PersistentStore } from './store';

// IN-MEMORY ONLY live presence (NEVER saved to Supabase)
const activePresence = new Map<string, LivePresenceUser>();
const recentLeftUsers: LeftPresenceUser[] = [];
const MAX_LEFT_USERS = 50;

// Track movie counting per visitId so daily_stats doesn't double-count the same visit+movie
const countedMoviePerVisit = new Set<string>();

// Optional Supabase sync status (cached so missing tables fail quietly without spamming)
let supabaseTablesMissing: { visitors: boolean; dailyStats: boolean } = {
  visitors: false,
  dailyStats: false,
};
let lastSupabaseCheckMs = 0;

function ensureStoreArrays(store: PersistentStore): {
  visitors: VisitorRecord[];
  dailyStats: DailyStatsRow[];
  knownVisitorIds: string[];
} {
  if (!Array.isArray(store.visitors)) store.visitors = [];
  if (!Array.isArray(store.dailyStats)) store.dailyStats = [];
  if (!Array.isArray(store.knownVisitorIds)) store.knownVisitorIds = [];
  if (typeof store.visitorAutoCleanEnabled !== 'boolean') {
    store.visitorAutoCleanEnabled = true;
  }
  store.visitorRetentionDays = sanitizeRetentionDays(store.visitorRetentionDays);
  return {
    visitors: store.visitors,
    dailyStats: store.dailyStats,
    knownVisitorIds: store.knownVisitorIds,
  };
}

function getOrCreateDailyRow(store: PersistentStore, dateKey: string): DailyStatsRow {
  const { dailyStats } = ensureStoreArrays(store);
  let row = dailyStats.find((r) => r.date === dateKey);
  if (!row) {
    row = createEmptyDailyStatsRow(dateKey);
    dailyStats.push(row);
    dailyStats.sort((a, b) => a.date.localeCompare(b.date));
    if (dailyStats.length > 365) {
      dailyStats.splice(0, dailyStats.length - 365);
    }
  }
  return row;
}

function pushLeftUser(entry: LeftPresenceUser): void {
  const existingIdx = recentLeftUsers.findIndex((u) => u.visitId === entry.visitId);
  if (existingIdx >= 0) {
    recentLeftUsers.splice(existingIdx, 1);
  }
  recentLeftUsers.unshift(entry);
  if (recentLeftUsers.length > MAX_LEFT_USERS) {
    recentLeftUsers.length = MAX_LEFT_USERS;
  }
}

function resolveCityFromRequest(
  bodyCity: unknown,
  headers: Record<string, string | string[] | undefined>
): string {
  const headerCity =
    headers['x-vercel-ip-city'] ||
    headers['cf-ipcity'] ||
    headers['x-appengine-city'] ||
    headers['x-geo-city'];
  if (typeof headerCity === 'string' && headerCity.trim()) {
    try {
      return sanitizeCityLabel(decodeURIComponent(headerCity));
    } catch {
      return sanitizeCityLabel(headerCity);
    }
  }
  if (typeof bodyCity === 'string' && bodyCity.trim()) {
    return sanitizeCityLabel(bodyCity);
  }
  return 'Unknown';
}

async function syncVisitorToSupabaseAsync(visit: VisitorRecord): Promise<void> {
  const cfg = getSupabaseConfig();
  if (!cfg.url || !cfg.publishableKey || supabaseTablesMissing.visitors) return;
  try {
    const resp = await fetch(`${cfg.url}/rest/v1/visitors`, {
      method: 'POST',
      headers: buildSupabaseHeaders(cfg.publishableKey, {
        Prefer: 'resolution=merge-duplicates,return=minimal',
      }),
      body: JSON.stringify({
        id: visit.id,
        visit_id: visit.visitId,
        entered_at: visit.entered_at,
        left_at: visit.left_at,
        duration_seconds: visit.duration_seconds,
        movie_watched: visit.movie_watched,
        device: visit.device,
        city: visit.city,
        browser: visit.browser,
        page: visit.page,
      }),
      signal: AbortSignal.timeout(4000),
    });
    if (resp.status === 404) {
      supabaseTablesMissing.visitors = true;
    }
  } catch {
    // Non-blocking background sync; ignore network hiccups
  }
}

async function syncDailyStatsToSupabaseAsync(row: DailyStatsRow): Promise<void> {
  const cfg = getSupabaseConfig();
  if (!cfg.url || !cfg.publishableKey || supabaseTablesMissing.dailyStats) return;
  try {
    const resp = await fetch(`${cfg.url}/rest/v1/daily_stats`, {
      method: 'POST',
      headers: buildSupabaseHeaders(cfg.publishableKey, {
        Prefer: 'resolution=merge-duplicates,return=minimal',
      }),
      body: JSON.stringify({
        date: row.date,
        total_visitors: row.total_visitors,
        new_users: row.new_users,
        returning_users: row.returning_users,
        total_watch_seconds: row.total_watch_seconds,
        top_movie: row.top_movie,
        movie_counts: row.movie_counts,
        hourly_visitors: row.hourly_visitors,
      }),
      signal: AbortSignal.timeout(4000),
    });
    if (resp.status === 404) {
      supabaseTablesMissing.dailyStats = true;
    }
  } catch {
    // Non-blocking background sync; ignore network hiccups
  }
}

async function checkSupabaseTablesStatusAsync(): Promise<void> {
  const now = Date.now();
  if (now - lastSupabaseCheckMs < 60_000) return;
  lastSupabaseCheckMs = now;
  const cfg = getSupabaseConfig();
  if (!cfg.url || !cfg.publishableKey) return;
  const headers = buildSupabaseHeaders(cfg.publishableKey);
  try {
    const [vRes, dRes] = await Promise.all([
      fetch(`${cfg.url}/rest/v1/visitors?select=visit_id&limit=1`, {
        headers,
        signal: AbortSignal.timeout(3000),
      }),
      fetch(`${cfg.url}/rest/v1/daily_stats?select=date&limit=1`, {
        headers,
        signal: AbortSignal.timeout(3000),
      }),
    ]);
    supabaseTablesMissing = {
      visitors: !vRes.ok && (vRes.status === 404 || vRes.status === 400),
      dailyStats: !dRes.ok && (dRes.status === 404 || dRes.status === 400),
    };
  } catch {
    // Keep previous flags
  }
}

export function pruneExpiredPresence(store: PersistentStore, nowMs = Date.now()): void {
  let mutated = false;
  for (const [visitId, user] of activePresence.entries()) {
    if (nowMs - user.last_seen_at >= PRESENCE_TIMEOUT_MS) {
      activePresence.delete(visitId);
      const duration = Math.max(
        user.duration_seconds,
        Math.floor((nowMs - Date.parse(user.entered_at)) / 1000)
      );
      const leftIso = new Date(nowMs).toISOString();
      pushLeftUser({
        id: user.id,
        visitId: user.visitId,
        left_at: leftIso,
        duration_seconds: duration,
        movie_watched: user.movie_watched,
        device: user.device,
        city: user.city,
        page: user.page,
      });

      const { visitors } = ensureStoreArrays(store);
      const row = visitors.find((v) => v.visitId === visitId);
      if (row && !row.left_at) {
        const prevDur = row.duration_seconds || 0;
        row.left_at = leftIso;
        row.duration_seconds = Math.max(prevDur, duration);
        if (user.movie_watched) row.movie_watched = user.movie_watched;
        if (user.page) row.page = user.page;

        const dayKey = toUtcDateKey(row.entered_at);
        const daily = getOrCreateDailyRow(store, dayKey);
        daily.total_watch_seconds += Math.max(0, row.duration_seconds - prevDur);
        if (row.movie_watched) {
          const mvKey = `${visitId}|${row.movie_watched.toLowerCase()}`;
          if (!countedMoviePerVisit.has(mvKey)) {
            countedMoviePerVisit.add(mvKey);
            daily.movie_counts[row.movie_watched] =
              (daily.movie_counts[row.movie_watched] || 0) + 1;
            daily.top_movie = getTopMovieFromCounts(daily.movie_counts)?.title || '';
          }
        }
        mutated = true;
        void syncVisitorToSupabaseAsync(row);
        void syncDailyStatsToSupabaseAsync(daily);
      }
    }
  }
  if (mutated) {
    saveStore(store);
  }
}

export function recordVisitEnter(
  store: PersistentStore,
  body: Record<string, unknown>,
  userAgent: string,
  headers: Record<string, string | string[] | undefined>,
  nowMs = Date.now()
): { visit: VisitorRecord; liveUser: LivePresenceUser } {
  const { visitors, knownVisitorIds } = ensureStoreArrays(store);

  const anonId = sanitizeAnonymousVisitorId(body.id);
  const rawVisitId = sanitizeShortText(body.visitId, 48);
  const visitId =
    rawVisitId ||
    `v-${nowMs.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

  const device = detectDeviceLabel(userAgent);
  const browser = detectBrowserLabel(userAgent);
  const city = resolveCityFromRequest(body.city, headers);
  const page = sanitizeShortText(body.page || 'Home', 24) || 'Home';
  const movieWatched = sanitizeShortText(body.movie_watched || '', 32);
  const enteredIso = new Date(nowMs).toISOString();

  // Check if this visitId already exists (idempotent)
  let existing = visitors.find((v) => v.visitId === visitId);
  if (!existing) {
    const isNew = !knownVisitorIds.includes(anonId);
    if (isNew) {
      knownVisitorIds.push(anonId);
      if (knownVisitorIds.length > 5000) {
        knownVisitorIds.splice(0, knownVisitorIds.length - 5000);
      }
    }

    existing = {
      id: anonId,
      visitId,
      entered_at: enteredIso,
      left_at: null,
      duration_seconds: 0,
      movie_watched: movieWatched,
      device,
      city,
      browser,
      page,
      is_new: isNew,
    };
    visitors.push(existing);

    const dateKey = toUtcDateKey(nowMs);
    const hour = new Date(nowMs).getUTCHours();
    const daily = getOrCreateDailyRow(store, dateKey);
    daily.total_visitors += 1;
    if (isNew) {
      daily.new_users += 1;
    } else {
      daily.returning_users += 1;
    }
    daily.hourly_visitors[hour] = (daily.hourly_visitors[hour] || 0) + 1;

    if (movieWatched) {
      const mvKey = `${visitId}|${movieWatched.toLowerCase()}`;
      if (!countedMoviePerVisit.has(mvKey)) {
        countedMoviePerVisit.add(mvKey);
        daily.movie_counts[movieWatched] = (daily.movie_counts[movieWatched] || 0) + 1;
        daily.top_movie = getTopMovieFromCounts(daily.movie_counts)?.title || '';
      }
    }

    saveStore(store);
    void syncVisitorToSupabaseAsync(existing);
    void syncDailyStatsToSupabaseAsync(daily);
  }

  const liveUser: LivePresenceUser = {
    id: existing.id,
    visitId: existing.visitId,
    entered_at: existing.entered_at,
    last_seen_at: nowMs,
    duration_seconds: existing.duration_seconds,
    movie_watched: movieWatched || existing.movie_watched,
    device,
    city,
    browser,
    page,
  };
  activePresence.set(visitId, liveUser);

  return { visit: existing, liveUser };
}

/**
 * IN-MEMORY ONLY heartbeat: NEVER writes to DB / Supabase.
 */
export function recordVisitHeartbeat(
  store: PersistentStore,
  body: Record<string, unknown>,
  userAgent: string,
  headers: Record<string, string | string[] | undefined>,
  nowMs = Date.now()
): LivePresenceUser {
  const visitId = sanitizeShortText(body.visitId, 48);
  const page = sanitizeShortText(body.page || 'Home', 24) || 'Home';
  const movieWatched = sanitizeShortText(body.movie_watched || '', 32);
  const existing = visitId ? activePresence.get(visitId) : undefined;

  if (existing) {
    existing.last_seen_at = nowMs;
    existing.page = page;
    existing.movie_watched = movieWatched;
    existing.duration_seconds = Math.max(
      existing.duration_seconds,
      Math.floor((nowMs - Date.parse(existing.entered_at)) / 1000),
      Math.max(0, Math.floor(Number(body.duration_seconds) || 0))
    );

    // Count new watched movie in memory for daily_stats update on leave (avoid spamming DB)
    if (movieWatched) {
      const mvKey = `${visitId}|${movieWatched.toLowerCase()}`;
      if (!countedMoviePerVisit.has(mvKey)) {
        countedMoviePerVisit.add(mvKey);
        const daily = getOrCreateDailyRow(store, toUtcDateKey(existing.entered_at));
        daily.movie_counts[movieWatched] = (daily.movie_counts[movieWatched] || 0) + 1;
        daily.top_movie = getTopMovieFromCounts(daily.movie_counts)?.title || '';
      }
    }
    return existing;
  }

  // Re-add silently to in-memory presence if server restarted while user stayed open
  const anonId = sanitizeAnonymousVisitorId(body.id);
  const fallbackVisitId =
    visitId || `v-${nowMs.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const liveUser: LivePresenceUser = {
    id: anonId,
    visitId: fallbackVisitId,
    entered_at: new Date(
      nowMs - Math.max(0, Math.floor(Number(body.duration_seconds) || 0)) * 1000
    ).toISOString(),
    last_seen_at: nowMs,
    duration_seconds: Math.max(0, Math.floor(Number(body.duration_seconds) || 0)),
    movie_watched: movieWatched,
    device: detectDeviceLabel(userAgent),
    city: resolveCityFromRequest(body.city, headers),
    browser: detectBrowserLabel(userAgent),
    page,
  };
  activePresence.set(fallbackVisitId, liveUser);
  return liveUser;
}

export function recordVisitLeave(
  store: PersistentStore,
  body: Record<string, unknown>,
  userAgent: string,
  headers: Record<string, string | string[] | undefined>,
  nowMs = Date.now()
): VisitorRecord | null {
  const { visitors } = ensureStoreArrays(store);
  const visitId = sanitizeShortText(body.visitId, 48);
  if (!visitId) return null;

  const live = activePresence.get(visitId);
  activePresence.delete(visitId);

  const leftIso = new Date(nowMs).toISOString();
  const page = sanitizeShortText(body.page || live?.page || 'Home', 24) || 'Home';
  const movieWatched = sanitizeShortText(
    body.movie_watched ?? live?.movie_watched ?? '',
    32
  );
  const clientDuration = Math.max(0, Math.floor(Number(body.duration_seconds) || 0));

  let row = visitors.find((v) => v.visitId === visitId);
  if (!row) {
    // Still save even short 10-second visits that may have missed enter
    const enteredAt =
      live?.entered_at ||
      new Date(nowMs - Math.max(1, clientDuration) * 1000).toISOString();
    const anonId = sanitizeAnonymousVisitorId(body.id || live?.id);
    row = {
      id: anonId,
      visitId,
      entered_at: enteredAt,
      left_at: leftIso,
      duration_seconds: Math.max(
        clientDuration,
        Math.floor((nowMs - Date.parse(enteredAt)) / 1000)
      ),
      movie_watched: movieWatched,
      device: live?.device || detectDeviceLabel(userAgent),
      city: live?.city || resolveCityFromRequest(body.city, headers),
      browser: live?.browser || detectBrowserLabel(userAgent),
      page,
      is_new: false,
    };
    visitors.push(row);

    const daily = getOrCreateDailyRow(store, toUtcDateKey(enteredAt));
    daily.total_visitors += 1;
    daily.returning_users += 1;
    daily.total_watch_seconds += row.duration_seconds;
    const hour = new Date(enteredAt).getUTCHours();
    daily.hourly_visitors[hour] = (daily.hourly_visitors[hour] || 0) + 1;
    if (movieWatched) {
      const mvKey = `${visitId}|${movieWatched.toLowerCase()}`;
      if (!countedMoviePerVisit.has(mvKey)) {
        countedMoviePerVisit.add(mvKey);
        daily.movie_counts[movieWatched] = (daily.movie_counts[movieWatched] || 0) + 1;
        daily.top_movie = getTopMovieFromCounts(daily.movie_counts)?.title || '';
      }
    }
    saveStore(store);
    pushLeftUser({
      id: row.id,
      visitId: row.visitId,
      left_at: leftIso,
      duration_seconds: row.duration_seconds,
      movie_watched: row.movie_watched,
      device: row.device,
      city: row.city,
      page: row.page,
    });
    void syncVisitorToSupabaseAsync(row);
    void syncDailyStatsToSupabaseAsync(daily);
    return row;
  }

  const prevDur = row.duration_seconds || 0;
  const computedDur = Math.max(
    prevDur,
    clientDuration,
    live?.duration_seconds || 0,
    Math.floor((nowMs - Date.parse(row.entered_at)) / 1000)
  );
  row.left_at = leftIso;
  row.duration_seconds = computedDur;
  if (movieWatched) row.movie_watched = movieWatched;
  if (page) row.page = page;

  const daily = getOrCreateDailyRow(store, toUtcDateKey(row.entered_at));
  daily.total_watch_seconds += Math.max(0, computedDur - prevDur);
  if (row.movie_watched) {
    const mvKey = `${visitId}|${row.movie_watched.toLowerCase()}`;
    if (!countedMoviePerVisit.has(mvKey)) {
      countedMoviePerVisit.add(mvKey);
      daily.movie_counts[row.movie_watched] =
        (daily.movie_counts[row.movie_watched] || 0) + 1;
      daily.top_movie = getTopMovieFromCounts(daily.movie_counts)?.title || '';
    }
  }

  pushLeftUser({
    id: row.id,
    visitId: row.visitId,
    left_at: leftIso,
    duration_seconds: row.duration_seconds,
    movie_watched: row.movie_watched,
    device: row.device,
    city: row.city,
    page: row.page,
  });

  saveStore(store);
  void syncVisitorToSupabaseAsync(row);
  void syncDailyStatsToSupabaseAsync(daily);
  return row;
}

export function performAutoCleanNow(
  store: PersistentStore,
  nowMs = Date.now()
): { deletedCount: number; keepDays: VisitorRetentionDays } {
  const { visitors, dailyStats } = ensureStoreArrays(store);
  const keepDays = sanitizeRetentionDays(store.visitorRetentionDays);
  const result = runVisitorAutoClean({
    visitors,
    dailyStats,
    keepDays,
    nowMs,
  });

  store.visitors = result.keptVisitors;
  store.dailyStats = result.updatedDailyStats;
  store.visitorLastCleanedAt = new Date(nowMs).toISOString();
  store.visitorLastDeletedCount = result.deletedCount;
  saveStore(store);

  // Trigger optional Supabase cleanup RPC quietly
  const cfg = getSupabaseConfig();
  if (cfg.url && cfg.publishableKey && !supabaseTablesMissing.visitors) {
    fetch(`${cfg.url}/rest/v1/rpc/cleanup_old_visitors`, {
      method: 'POST',
      headers: buildSupabaseHeaders(cfg.publishableKey),
      body: JSON.stringify({ keep_days: keepDays }),
      signal: AbortSignal.timeout(4000),
    }).catch(() => {});
  }

  return { deletedCount: result.deletedCount, keepDays };
}

export function buildLiveVisitorsPayload(
  store: PersistentStore,
  nowMs = Date.now()
): LiveVisitorsPayload {
  pruneExpiredPresence(store, nowMs);
  void checkSupabaseTablesStatusAsync();

  const { visitors, dailyStats } = ensureStoreArrays(store);
  const todayKey = toUtcDateKey(nowMs);

  const liveUsers: LivePresenceUser[] = Array.from(activePresence.values())
    .map((u) => ({
      ...u,
      duration_seconds: Math.max(
        u.duration_seconds,
        Math.floor((nowMs - Date.parse(u.entered_at)) / 1000)
      ),
    }))
    .sort((a, b) => Date.parse(b.entered_at) - Date.parse(a.entered_at));

  const todayVisitors = visitors
    .filter((v) => toUtcDateKey(v.entered_at) === todayKey)
    .map((v) => {
      const live = activePresence.get(v.visitId);
      if (live) {
        return {
          ...v,
          movie_watched: live.movie_watched || v.movie_watched,
          page: live.page || v.page,
          duration_seconds: Math.max(
            v.duration_seconds,
            Math.floor((nowMs - Date.parse(v.entered_at)) / 1000)
          ),
        };
      }
      return v;
    })
    .sort((a, b) => Date.parse(b.entered_at) - Date.parse(a.entered_at));

  const { totals, charts } = buildDailyStatsDashboardView({
    dailyStats,
    nowMs,
  });

  const storage = computeStorageUsage({
    visitorsRowCount: visitors.length,
    dailyStatsRowCount: dailyStats.length,
  });

  return {
    liveCount: liveUsers.length,
    liveUsers,
    leftUsers: recentLeftUsers.slice(0, 20),
    todayVisitors,
    totals,
    charts,
    retention: {
      autoCleanEnabled: store.visitorAutoCleanEnabled !== false,
      keepDays: sanitizeRetentionDays(store.visitorRetentionDays),
      lastCleanedAt: store.visitorLastCleanedAt || null,
      lastDeletedCount: Number(store.visitorLastDeletedCount) || 0,
    },
    storage,
    supabaseTablesMissing,
    setupSql: SUPABASE_LIVE_VISITORS_SQL,
  };
}

let cleanupTimerStarted = false;

export function startVisitorCleanupScheduler(store: PersistentStore): void {
  if (cleanupTimerStarted) return;
  cleanupTimerStarted = true;

  // Run one light auto-clean at startup if enabled
  if (store.visitorAutoCleanEnabled !== false) {
    performAutoCleanNow(store);
  }

  // Every 30s, move expired presence entries (>30s inactive) to Left list
  setInterval(() => {
    pruneExpiredPresence(store);
  }, 30_000).unref?.();

  // Check every hour if it's time for nightly auto-clean (00:00 UTC)
  setInterval(() => {
    if (store.visitorAutoCleanEnabled === false) return;
    const now = new Date();
    const lastKey = store.visitorLastCleanedAt
      ? toUtcDateKey(store.visitorLastCleanedAt)
      : '';
    if (lastKey !== toUtcDateKey(now.getTime())) {
      performAutoCleanNow(store, now.getTime());
    }
  }, 60 * 60_000).unref?.();
}

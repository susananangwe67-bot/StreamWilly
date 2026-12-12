import type {
  DailyStatsRow,
  LiveVisitorsPayload,
  VisitorBrowserType,
  VisitorDeviceType,
  VisitorRecord,
  VisitorRetentionDays,
} from '../types/streamwilly';

export const PRESENCE_TIMEOUT_MS = 30_000;
export const SUPABASE_FREE_MAX_MB = 500;
export const SUPABASE_FREE_MAX_ROWS = 500_000;
export const ESTIMATED_BYTES_PER_VISITOR_ROW = 200;
export const ESTIMATED_BYTES_PER_DAILY_STATS_ROW = 512;

export const SUPABASE_LIVE_VISITORS_SQL = `-- Run in Supabase SQL Editor for lightweight visitor tracking:
CREATE TABLE IF NOT EXISTS public.visitors (
  id TEXT NOT NULL,
  visit_id TEXT PRIMARY KEY,
  entered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  left_at TIMESTAMPTZ,
  duration_seconds INT NOT NULL DEFAULT 0,
  movie_watched TEXT NOT NULL DEFAULT '',
  device TEXT NOT NULL DEFAULT 'Desktop',
  city TEXT NOT NULL DEFAULT 'Unknown',
  browser TEXT NOT NULL DEFAULT 'Chrome',
  page TEXT NOT NULL DEFAULT 'Home'
);

CREATE TABLE IF NOT EXISTS public.daily_stats (
  date DATE PRIMARY KEY,
  total_visitors INT NOT NULL DEFAULT 0,
  new_users INT NOT NULL DEFAULT 0,
  returning_users INT NOT NULL DEFAULT 0,
  total_watch_seconds INT NOT NULL DEFAULT 0,
  top_movie TEXT NOT NULL DEFAULT '',
  movie_counts JSONB NOT NULL DEFAULT '{}'::jsonb,
  hourly_visitors JSONB NOT NULL DEFAULT '[0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]'::jsonb
);

ALTER TABLE public.visitors DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_stats DISABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.visitors TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.daily_stats TO anon, authenticated;

-- Nightly auto-clean helper (default 7 days, keeps daily_stats forever):
CREATE OR REPLACE FUNCTION public.cleanup_old_visitors(keep_days INT DEFAULT 7)
RETURNS INT LANGUAGE plpgsql AS $$
DECLARE
  deleted_count INT;
BEGIN
  DELETE FROM public.visitors
  WHERE entered_at < NOW() - (keep_days || ' days')::INTERVAL;
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;`;

export function generateAnonymousVisitorId(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `User #${num}`;
}

export function sanitizeAnonymousVisitorId(raw: unknown): string {
  const clean = String(raw || '').trim().slice(0, 24);
  if (/^User #\d{3,6}$/.test(clean)) return clean;
  return generateAnonymousVisitorId();
}

export function detectDeviceLabel(userAgent: string): VisitorDeviceType {
  const ua = String(userAgent || '');
  if (/iPad|Tablet|Silk/i.test(ua)) return 'Tablet';
  if (/iPhone|iPod/i.test(ua)) return 'iPhone';
  if (/Android/i.test(ua)) return 'Android';
  return 'Desktop';
}

export function detectBrowserLabel(userAgent: string): VisitorBrowserType {
  const ua = String(userAgent || '');
  if (/FB_LITE|Facebook Lite|FB Lite/i.test(ua)) return 'FB Lite';
  if (/Messenger|FBAN\/Messenger|Orca/i.test(ua)) return 'Messenger';
  if (/Edg\//i.test(ua)) return 'Edge';
  if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) return 'Chrome';
  if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) return 'Safari';
  return 'Other';
}

export function sanitizeCityLabel(raw: unknown): string {
  const cleaned = String(raw || '')
    .replace(/[\r\n\t,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
  return cleaned || 'Unknown';
}

export function sanitizeShortText(raw: unknown, maxLen = 32): string {
  return String(raw || '')
    .replace(/[\r\n\t]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function formatVisitorDuration(totalSeconds: number): string {
  const secs = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  if (secs < 60) return `${secs} sec`;
  const mins = Math.floor(secs / 60);
  const remSecs = secs % 60;
  if (mins < 60) {
    return remSecs > 0 ? `${mins} min ${remSecs} sec` : `${mins} min`;
  }
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hours}h ${remMins}m` : `${hours}h`;
}

export function formatWatchHoursSummary(totalSeconds: number): string {
  const secs = Math.max(0, Number(totalSeconds) || 0);
  if (secs < 60) return `${Math.floor(secs)} sec`;
  if (secs < 3600) return `${Math.round(secs / 60)} min`;
  const hours = secs / 3600;
  return hours >= 10 ? `${Math.round(hours)} Hours` : `${hours.toFixed(1)} Hours`;
}

export function formatVisitorClockTime(isoOrMs: string | number | null): string {
  if (!isoOrMs) return '—';
  const dt = new Date(isoOrMs);
  if (!Number.isFinite(dt.getTime())) return '—';
  return dt.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function toUtcDateKey(isoOrMs: string | number = Date.now()): string {
  const dt = new Date(isoOrMs);
  if (!Number.isFinite(dt.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  return dt.toISOString().slice(0, 10);
}

export function createEmptyDailyStatsRow(date: string): DailyStatsRow {
  return {
    date,
    total_visitors: 0,
    new_users: 0,
    returning_users: 0,
    total_watch_seconds: 0,
    top_movie: '',
    movie_counts: {},
    hourly_visitors: Array.from({ length: 24 }, () => 0),
  };
}

export function getTopMovieFromCounts(
  movieCounts: Record<string, number>
): { title: string; count: number } | null {
  let bestTitle = '';
  let bestCount = 0;
  for (const [title, count] of Object.entries(movieCounts || {})) {
    const clean = title.trim();
    if (!clean || clean.toLowerCase() === 'no movie') continue;
    const n = Number(count) || 0;
    if (n > bestCount) {
      bestCount = n;
      bestTitle = clean;
    }
  }
  if (!bestTitle || bestCount <= 0) return null;
  return { title: bestTitle, count: bestCount };
}

export function sanitizeRetentionDays(raw: unknown): VisitorRetentionDays {
  const n = Number(raw);
  if (n === 14) return 14;
  if (n === 30) return 30;
  return 7;
}

/**
 * Ensures any visitor rows older than `keepDays` have their totals safely
 * folded into `daily_stats` BEFORE deleting those detailed rows.
 */
export function runVisitorAutoClean(params: {
  visitors: VisitorRecord[];
  dailyStats: DailyStatsRow[];
  keepDays: VisitorRetentionDays;
  nowMs?: number;
}): {
  keptVisitors: VisitorRecord[];
  updatedDailyStats: DailyStatsRow[];
  deletedCount: number;
} {
  const nowMs = params.nowMs ?? Date.now();
  const cutoffMs = nowMs - params.keepDays * 86_400_000;

  const statsMap = new Map<string, DailyStatsRow>();
  for (const row of params.dailyStats) {
    statsMap.set(row.date, {
      ...row,
      movie_counts: { ...(row.movie_counts || {}) },
      hourly_visitors:
        Array.isArray(row.hourly_visitors) && row.hourly_visitors.length === 24
          ? [...row.hourly_visitors]
          : Array.from({ length: 24 }, () => 0),
    });
  }

  const keptVisitors: VisitorRecord[] = [];
  let deletedCount = 0;

  for (const visit of params.visitors) {
    const ts = Date.parse(visit.entered_at);
    if (Number.isFinite(ts) && ts < cutoffMs) {
      const dateKey = toUtcDateKey(ts);
      let row = statsMap.get(dateKey);
      if (!row) {
        row = createEmptyDailyStatsRow(dateKey);
        statsMap.set(dateKey, row);
        // Only backfill totals when the day's summary row didn't already exist
        row.total_visitors += 1;
        if (visit.is_new) {
          row.new_users += 1;
        } else {
          row.returning_users += 1;
        }
        row.total_watch_seconds += Math.max(0, Number(visit.duration_seconds) || 0);
        const hour = new Date(ts).getUTCHours();
        row.hourly_visitors[hour] = (row.hourly_visitors[hour] || 0) + 1;
        const movie = sanitizeShortText(visit.movie_watched, 32);
        if (movie && movie.toLowerCase() !== 'no movie') {
          row.movie_counts[movie] = (row.movie_counts[movie] || 0) + 1;
          row.top_movie = getTopMovieFromCounts(row.movie_counts)?.title || '';
        }
      }
      deletedCount += 1;
    } else {
      keptVisitors.push(visit);
    }
  }

  const updatedDailyStats = Array.from(statsMap.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-365);

  return { keptVisitors, updatedDailyStats, deletedCount };
}

export function describeVisitorAction(visit: {
  page: string;
  movie_watched: string;
  duration_seconds: number;
  left_at: string | null;
}): string {
  const movie = visit.movie_watched.trim();
  if (movie && movie.toLowerCase() !== 'no movie') {
    return visit.left_at ? `Watched ${movie}` : `Watching ${movie}`;
  }
  const page = visit.page.trim() || 'Home';
  if (visit.left_at && visit.duration_seconds <= 20) {
    return `Opened App, looked at ${page}, left`;
  }
  return visit.left_at ? `Browsed ${page}` : `Browsing ${page}`;
}

export function buildCompactVisitPayloadBytes(record: {
  id: string;
  entered_at: string;
  left_at: string | null;
  duration_seconds: number;
  movie_watched: string;
  device: string;
  city: string;
  browser: string;
  page: string;
}): number {
  const trimIso = (iso: string | null) =>
    iso ? iso.replace(/\.\d{3}Z$/, 'Z') : null;
  const compact: Record<string, string | number | null> = {
    id: record.id,
    in: trimIso(record.entered_at),
    out: trimIso(record.left_at),
    dur: record.duration_seconds,
    m: record.movie_watched,
    d: record.device,
    c: record.city,
    b: record.browser,
    p: record.page,
  };
  return new TextEncoder().encode(JSON.stringify(compact)).length;
}

export function computeStorageUsage(params: {
  visitorsRowCount: number;
  dailyStatsRowCount: number;
}): LiveVisitorsPayload['storage'] {
  const vCount = Math.max(0, Math.floor(params.visitorsRowCount));
  const dCount = Math.max(0, Math.floor(params.dailyStatsRowCount));
  const estimatedBytes =
    vCount * ESTIMATED_BYTES_PER_VISITOR_ROW +
    dCount * ESTIMATED_BYTES_PER_DAILY_STATS_ROW;
  const estimatedMb = Number((estimatedBytes / (1024 * 1024)).toFixed(2));
  const totalRows = vCount + dCount;
  const pctBytes = (estimatedBytes / (SUPABASE_FREE_MAX_MB * 1024 * 1024)) * 100;
  const pctRows = (totalRows / SUPABASE_FREE_MAX_ROWS) * 100;
  const percentUsed = Number(Math.min(100, Math.max(pctBytes, pctRows)).toFixed(1));
  return {
    estimatedBytes,
    estimatedMb,
    maxMb: SUPABASE_FREE_MAX_MB,
    percentUsed,
    totalRows,
    maxRows: SUPABASE_FREE_MAX_ROWS,
    status: percentUsed >= 80 ? 'warning' : 'safe',
    visitorsRowCount: vCount,
    dailyStatsRowCount: dCount,
  };
}

export function buildDailyStatsDashboardView(params: {
  dailyStats: DailyStatsRow[];
  nowMs?: number;
}): {
  totals: LiveVisitorsPayload['totals'];
  charts: LiveVisitorsPayload['charts'];
} {
  const nowMs = params.nowMs ?? Date.now();
  const todayKey = toUtcDateKey(nowMs);
  const byDate = new Map<string, DailyStatsRow>();
  for (const r of params.dailyStats) {
    byDate.set(r.date, r);
  }

  const todayRow = byDate.get(todayKey) || createEmptyDailyStatsRow(todayKey);

  // Weekly: Mon -> Sun window ending on/around today (last 7 days ordered Mon..Sun)
  const weekdayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const weeklyDays: Array<{ date: string; label: string; count: number }> = [];
  const weeklyMovieCounts: Record<string, number> = {};
  let visitorsThisWeek = 0;

  for (let offset = 6; offset >= 0; offset -= 1) {
    const dt = new Date(nowMs - offset * 86_400_000);
    const key = toUtcDateKey(dt.getTime());
    const row = byDate.get(key);
    const count = row?.total_visitors || 0;
    visitorsThisWeek += count;
    weeklyDays.push({
      date: key,
      label: weekdayLabels[dt.getUTCDay()],
      count,
    });
    if (row?.movie_counts) {
      for (const [m, c] of Object.entries(row.movie_counts)) {
        const clean = m.trim();
        if (!clean || clean.toLowerCase() === 'no movie') continue;
        weeklyMovieCounts[clean] = (weeklyMovieCounts[clean] || 0) + (Number(c) || 0);
      }
    }
  }

  // Monthly: last 30 days
  let visitorsThisMonth = 0;
  for (let offset = 29; offset >= 0; offset -= 1) {
    const key = toUtcDateKey(nowMs - offset * 86_400_000);
    visitorsThisMonth += byDate.get(key)?.total_visitors || 0;
  }

  const hourlyToday = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label:
      hour === 0 ? '12a' : hour < 12 ? `${hour}a` : hour === 12 ? '12p' : `${hour - 12}p`,
    count: todayRow.hourly_visitors?.[hour] || 0,
  }));

  const topMoviesWeek = Object.entries(weeklyMovieCounts)
    .map(([title, count]) => ({ title, count }))
    .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title))
    .slice(0, 5);

  return {
    totals: {
      visitorsToday: todayRow.total_visitors,
      visitorsThisWeek,
      visitorsThisMonth,
      watchSecondsToday: todayRow.total_watch_seconds,
      topMovieToday: getTopMovieFromCounts(todayRow.movie_counts),
      topMovieThisWeek: topMoviesWeek[0] || null,
      newUsersToday: todayRow.new_users,
      returningUsersToday: todayRow.returning_users,
    },
    charts: {
      hourlyToday,
      weeklyDays,
      topMoviesWeek,
    },
  };
}

export function buildVisitorsCsv(rows: VisitorRecord[]): string {
  const esc = (val: unknown) => {
    const s = String(val ?? '');
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const header = [
    'User ID',
    'Time Entered',
    'Time Left',
    'Total Time',
    'What They Did',
    'Movie Watched',
    'Device',
    'City',
    'Browser',
  ];

  const lines = [header.join(',')];
  for (const r of rows) {
    lines.push(
      [
        esc(r.id),
        esc(formatVisitorClockTime(r.entered_at)),
        esc(r.left_at ? formatVisitorClockTime(r.left_at) : 'Still in App'),
        esc(formatVisitorDuration(r.duration_seconds)),
        esc(describeVisitorAction(r)),
        esc(r.movie_watched || 'No movie'),
        esc(r.device),
        esc(r.city || 'Unknown'),
        esc(r.browser),
      ].join(',')
    );
  }
  return lines.join('\n');
}

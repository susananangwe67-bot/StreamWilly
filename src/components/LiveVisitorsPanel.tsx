import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Clock,
  Copy,
  Database,
  Download,
  Film,
  MapPin,
  RefreshCw,
  Search,
  Smartphone,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react';
import type {
  LiveVisitorsPayload,
  VisitorRetentionDays,
} from '../types/streamwilly';
import {
  buildVisitorsCsv,
  describeVisitorAction,
  formatVisitorClockTime,
  formatVisitorDuration,
  formatWatchHoursSummary,
} from '../utils/liveVisitors';

interface LiveVisitorsPanelProps {
  buildAuthHeaders: (includeJson?: boolean) => HeadersInit;
  onFlashSuccess: (msg: string) => void;
  onFlashError: (msg: string) => void;
}

const RETENTION_OPTIONS: VisitorRetentionDays[] = [7, 14, 30];

export const LiveVisitorsPanel: React.FC<LiveVisitorsPanelProps> = ({
  buildAuthHeaders,
  onFlashSuccess,
  onFlashError,
}) => {
  const [data, setData] = useState<LiveVisitorsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [cleaning, setCleaning] = useState(false);
  const [showSql, setShowSql] = useState(false);

  const fetchLiveVisitors = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const resp = await fetch('/api/admin/live-visitors', {
          credentials: 'include',
          headers: buildAuthHeaders(false),
        });
        if (!resp.ok) {
          throw new Error('Could not load live visitors.');
        }
        const json = (await resp.json()) as LiveVisitorsPayload;
        setData(json);
      } catch (err) {
        if (!silent) {
          onFlashError(
            err instanceof Error ? err.message : 'Failed to load live visitors.'
          );
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [buildAuthHeaders, onFlashError]
  );

  useEffect(() => {
    void fetchLiveVisitors(false);
    const timer = window.setInterval(() => {
      void fetchLiveVisitors(true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [fetchLiveVisitors]);

  const handleUpdateRetention = async (patch: {
    autoCleanEnabled?: boolean;
    keepDays?: VisitorRetentionDays;
  }) => {
    try {
      const resp = await fetch('/api/admin/live-visitors/settings', {
        method: 'PATCH',
        credentials: 'include',
        headers: buildAuthHeaders(true),
        body: JSON.stringify(patch),
      });
      if (!resp.ok) throw new Error('Could not save retention setting.');
      const json = (await resp.json()) as LiveVisitorsPayload;
      setData(json);
      onFlashSuccess(
        `Auto-Clean ${json.retention.autoCleanEnabled ? 'ON' : 'OFF'} — Keep ${json.retention.keepDays} Days.`
      );
    } catch (err) {
      onFlashError(
        err instanceof Error ? err.message : 'Failed to update Auto-Clean.'
      );
    }
  };

  const handleCleanNow = async () => {
    setCleaning(true);
    try {
      const resp = await fetch('/api/admin/live-visitors/clean', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(true),
      });
      const json = await resp.json();
      if (!resp.ok) throw new Error(json?.error || 'Auto-Clean failed.');
      setData(json.payload as LiveVisitorsPayload);
      onFlashSuccess(
        `Auto-Clean finished: deleted ${json.deletedCount} old row(s), kept daily totals.`
      );
    } catch (err) {
      onFlashError(err instanceof Error ? err.message : 'Auto-Clean failed.');
    } finally {
      setCleaning(false);
    }
  };

  const filteredTodayVisitors = useMemo(() => {
    const rows = data?.todayVisitors || [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((v) =>
      [v.id, v.movie_watched, v.city, v.device, v.browser, v.page]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [data?.todayVisitors, searchQuery]);

  const handleExportCsv = () => {
    const csv = buildVisitorsCsv(filteredTodayVisitors);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `streamwilly-visitors-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onFlashSuccess(`Exported ${filteredTodayVisitors.length} visitor row(s) to CSV.`);
  };

  const handleCopySql = async () => {
    if (!data?.setupSql) return;
    try {
      await navigator.clipboard.writeText(data.setupSql);
      onFlashSuccess('Copied Supabase SQL setup script.');
    } catch {
      onFlashError('Could not copy SQL script.');
    }
  };

  if (loading && !data) {
    return (
      <div className="rounded-2xl bg-[#141414] border border-white/10 p-8 text-center text-neutral-400">
        <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-[#E50914]" />
        <p className="text-sm font-semibold">Loading live visitors...</p>
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const maxHourly = Math.max(1, ...data.charts.hourlyToday.map((h) => h.count));
  const maxWeekly = Math.max(1, ...data.charts.weeklyDays.map((d) => d.count));
  const maxTopMovie = Math.max(1, ...data.charts.topMoviesWeek.map((m) => m.count));

  return (
    <div className="space-y-5" data-testid="live-visitors-panel">
      {/* Header Banner */}
      <section className="rounded-2xl bg-[#141414] border border-[#E50914]/40 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-white tracking-tight">
              LIVE VISITORS - WHO IS IN MY APP NOW
            </h2>
            <p className="text-xs sm:text-sm text-neutral-400 mt-0.5">
              Auto-refreshes every 5 sec · Live presence is in-memory only (zero Supabase bloat)
            </p>
          </div>
          <button
            type="button"
            onClick={() => void fetchLiveVisitors(false)}
            disabled={refreshing}
            className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs sm:text-sm font-bold text-white inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {/* [LIVE NOW: X Users Online] */}
        <div
          data-testid="live-now-badge"
          className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-emerald-600/20 border border-emerald-500/45 text-emerald-300 font-display text-base sm:text-lg font-extrabold"
        >
          <span className="relative flex h-3 w-3 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500" />
          </span>
          <span>
            LIVE NOW: {data.liveCount} {data.liveCount === 1 ? 'User' : 'Users'} Online
          </span>
        </div>
      </section>

      {/* 1. LIVE NOW LIST + LEFT LIST */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm sm:text-base font-extrabold text-white inline-flex items-center gap-2">
              <Activity className="w-4 h-4 text-emerald-400" />
              <span>Active Right Now ({data.liveCount})</span>
            </h3>
            <span className="text-[11px] font-bold text-neutral-500">5s live</span>
          </div>

          {data.liveUsers.length === 0 ? (
            <p className="text-sm text-neutral-400 py-5 text-center rounded-xl bg-[#0A0A0A] border border-white/5">
              No active users online right now.
            </p>
          ) : (
            <div className="space-y-2.5" data-testid="live-users-list">
              {data.liveUsers.map((u) => (
                <div
                  key={u.visitId}
                  className="rounded-xl bg-[#0A0A0A] border border-emerald-500/25 p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-display text-sm font-extrabold text-white">
                      {u.id}
                    </span>
                    <span className="text-xs font-bold text-emerald-400">
                      In App {formatVisitorDuration(u.duration_seconds)}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-neutral-200 font-semibold">
                    {u.movie_watched
                      ? `Watching: ${u.movie_watched}`
                      : `Browsing ${u.page || 'Home'}`}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-400">
                    <span className="inline-flex items-center gap-1">
                      <Smartphone className="w-3.5 h-3.5" />
                      {u.device} · {u.browser}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      {u.city || 'Unknown'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      {formatVisitorClockTime(u.entered_at)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm sm:text-base font-extrabold text-white inline-flex items-center gap-2">
              <UserMinus className="w-4 h-4 text-neutral-400" />
              <span>Left Recently ({data.leftUsers.length})</span>
            </h3>
            <span className="text-[11px] font-bold text-neutral-500">30s timeout</span>
          </div>

          {data.leftUsers.length === 0 ? (
            <p className="text-sm text-neutral-400 py-5 text-center rounded-xl bg-[#0A0A0A] border border-white/5">
              No users have left yet this session.
            </p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1" data-testid="left-users-list">
              {data.leftUsers.map((u) => (
                <div
                  key={`${u.visitId}-${u.left_at}`}
                  className="rounded-xl bg-[#0A0A0A] border border-white/10 p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-neutral-200 truncate">
                      {u.id}{' '}
                      <span className="text-xs font-normal text-neutral-400">
                        · {u.device} · {u.city || 'Unknown'}
                      </span>
                    </p>
                    <p className="text-xs text-neutral-400 truncate mt-0.5">
                      {u.movie_watched
                        ? `Watched: ${u.movie_watched}`
                        : `Browsed ${u.page || 'Home'}`}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-amber-300 whitespace-nowrap shrink-0">
                    Left after {formatVisitorDuration(u.duration_seconds)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* 2. TOTALS - DAILY STATS */}
      <section className="space-y-2.5">
        <h3 className="font-display text-sm sm:text-base font-extrabold text-white uppercase tracking-wide">
          Totals — Daily Stats (1 Row / Day)
        </h3>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-1">
            <p className="text-xs font-semibold text-neutral-400 inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-[#E50914]" />
              Visitors Today
            </p>
            <p className="font-display text-2xl font-extrabold text-white tabular-nums">
              {data.totals.visitorsToday.toLocaleString()}
            </p>
            <p className="text-[11px] text-neutral-400">
              Week: {data.totals.visitorsThisWeek.toLocaleString()} · Month:{' '}
              {data.totals.visitorsThisMonth.toLocaleString()}
            </p>
          </div>

          <div className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-1">
            <p className="text-xs font-semibold text-neutral-400 inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#E50914]" />
              Watch Time Today
            </p>
            <p className="font-display text-2xl font-extrabold text-white tabular-nums">
              {formatWatchHoursSummary(data.totals.watchSecondsToday)}
            </p>
            <p className="text-[11px] text-neutral-400">From daily_stats rollup</p>
          </div>

          <div className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-1">
            <p className="text-xs font-semibold text-neutral-400 inline-flex items-center gap-1.5">
              <Film className="w-3.5 h-3.5 text-[#E50914]" />
              Most Watched Movie
            </p>
            <p className="font-display text-lg font-extrabold text-white truncate">
              {data.totals.topMovieToday
                ? `${data.totals.topMovieToday.title}`
                : 'No movie yet'}
            </p>
            <p className="text-[11px] text-neutral-400 truncate">
              {data.totals.topMovieToday
                ? `${data.totals.topMovieToday.count} people today`
                : 'Waiting for plays'}
              {data.totals.topMovieThisWeek
                ? ` · Week: ${data.totals.topMovieThisWeek.title} (${data.totals.topMovieThisWeek.count})`
                : ''}
            </p>
          </div>

          <div className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-1">
            <p className="text-xs font-semibold text-neutral-400 inline-flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
              New vs Returning
            </p>
            <p className="font-display text-2xl font-extrabold text-white tabular-nums">
              {data.totals.newUsersToday}{' '}
              <span className="text-sm font-bold text-neutral-400">
                / {data.totals.returningUsersToday}
              </span>
            </p>
            <p className="text-[11px] text-neutral-400">
              {data.totals.newUsersToday} New · {data.totals.returningUsersToday} Returning
            </p>
          </div>
        </div>
      </section>

      {/* 3. CHARTS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3">
          <h3 className="font-display text-sm font-extrabold text-white inline-flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#E50914]" />
            <span>Visitors per Hour Today</span>
          </h3>
          <div className="flex items-end gap-[3px] h-32 pt-2">
            {data.charts.hourlyToday.map((bucket) => {
              const pct = Math.max(4, Math.round((bucket.count / maxHourly) * 100));
              return (
                <div
                  key={bucket.hour}
                  title={`${bucket.label}: ${bucket.count} visitors`}
                  className="flex-1 flex flex-col items-center justify-end h-full"
                >
                  <div
                    style={{ height: `${bucket.count > 0 ? pct : 3}%` }}
                    className={`w-full rounded-t ${
                      bucket.count > 0 ? 'bg-[#E50914]' : 'bg-white/10'
                    }`}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex justify-between text-[10px] text-neutral-500 font-semibold">
            <span>12a</span>
            <span>6a</span>
            <span>12p</span>
            <span>6p</span>
            <span>11p</span>
          </div>
        </section>

        <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3">
          <h3 className="font-display text-sm font-extrabold text-white inline-flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#E50914]" />
            <span>Visitors per Day (This Week)</span>
          </h3>
          <div className="flex items-end gap-2 h-32 pt-2">
            {data.charts.weeklyDays.map((day) => {
              const pct = Math.max(6, Math.round((day.count / maxWeekly) * 100));
              return (
                <div
                  key={day.date}
                  title={`${day.date}: ${day.count} visitors`}
                  className="flex-1 flex flex-col items-center justify-end h-full gap-1"
                >
                  <span className="text-[10px] font-bold text-neutral-300 tabular-nums">
                    {day.count}
                  </span>
                  <div
                    style={{ height: `${day.count > 0 ? Math.min(78, pct) : 4}%` }}
                    className={`w-full rounded-t-md ${
                      day.count > 0 ? 'bg-[#E50914]' : 'bg-white/10'
                    }`}
                  />
                  <span className="text-[10px] font-semibold text-neutral-400">
                    {day.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3">
          <h3 className="font-display text-sm font-extrabold text-white inline-flex items-center gap-2">
            <Film className="w-4 h-4 text-[#E50914]" />
            <span>Top 5 Movies This Week</span>
          </h3>
          {data.charts.topMoviesWeek.length === 0 ? (
            <p className="text-xs text-neutral-400 py-8 text-center">
              No movie watches recorded this week yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {data.charts.topMoviesWeek.map((m) => (
                <div key={m.title} className="space-y-1">
                  <div className="flex justify-between text-xs font-semibold gap-2">
                    <span className="text-white truncate">{m.title}</span>
                    <span className="text-neutral-300 tabular-nums shrink-0">
                      {m.count}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      style={{ width: `${Math.max(6, (m.count / maxTopMovie) * 100)}%` }}
                      className="h-full bg-[#E50914] rounded-full"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* 4. TODAY'S VISITORS TABLE */}
      <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <h3 className="font-display text-base font-extrabold text-white">
              Today&apos;s Visitors ({filteredTodayVisitors.length})
            </h3>
            <p className="text-xs text-neutral-400">
              Latest first · Includes short visits (even 10 seconds)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search movie, city, device..."
                className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-[#0A0A0A] border border-white/15 text-xs sm:text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#E50914]"
              />
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              data-testid="export-visitors-csv-btn"
              className="min-h-[40px] px-3.5 rounded-xl bg-[#E50914] hover:bg-[#c80812] text-xs sm:text-sm font-bold text-white inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>Export to CSV</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="bg-[#0A0A0A] text-[11px] font-bold uppercase tracking-wider text-neutral-400 border-b border-white/10">
                <th className="py-2.5 px-3">Time Entered</th>
                <th className="py-2.5 px-3">Time Left</th>
                <th className="py-2.5 px-3">Total Time</th>
                <th className="py-2.5 px-3">What They Did</th>
                <th className="py-2.5 px-3">Movie Watched</th>
                <th className="py-2.5 px-3">Device</th>
                <th className="py-2.5 px-3">City</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-xs sm:text-sm">
              {filteredTodayVisitors.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-neutral-400">
                    No matching visitors recorded today yet.
                  </td>
                </tr>
              ) : (
                filteredTodayVisitors.map((v) => (
                  <tr key={v.visitId} className="hover:bg-white/[0.03]">
                    <td className="py-2.5 px-3 whitespace-nowrap text-neutral-200 font-medium">
                      {formatVisitorClockTime(v.entered_at)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-neutral-300">
                      {v.left_at ? (
                        formatVisitorClockTime(v.left_at)
                      ) : (
                        <span className="text-emerald-400 font-bold">Online</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap font-bold text-white tabular-nums">
                      {formatVisitorDuration(v.duration_seconds)}
                    </td>
                    <td className="py-2.5 px-3 text-neutral-300">
                      {describeVisitorAction(v)}
                    </td>
                    <td className="py-2.5 px-3 text-neutral-200 font-semibold">
                      {v.movie_watched || 'No movie'}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-neutral-300">
                      {v.device} · {v.browser}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap text-neutral-300">
                      {v.city || 'Unknown'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 5. AUTO-CLEAN & SUPABASE USAGE */}
      <section className="rounded-2xl bg-[#141414] border border-white/10 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-extrabold text-white inline-flex items-center gap-2">
              <Database className="w-4 h-4 text-[#E50914]" />
              <span>Auto-Clean &amp; Supabase Storage</span>
            </h3>
            <p className="text-xs text-neutral-400 mt-0.5">
              Nightly 12AM cleanup rolls old details into daily_stats so totals are never lost.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                void handleUpdateRetention({
                  autoCleanEnabled: !data.retention.autoCleanEnabled,
                })
              }
              data-testid="toggle-autoclean-btn"
              className={`min-h-[38px] px-3 rounded-xl text-xs font-extrabold border ${
                data.retention.autoCleanEnabled
                  ? 'bg-emerald-600/20 border-emerald-500/45 text-emerald-300'
                  : 'bg-neutral-800 border-white/15 text-neutral-300'
              }`}
            >
              Auto-Clean: {data.retention.autoCleanEnabled ? 'ON' : 'OFF'} - Keep{' '}
              {data.retention.keepDays} Days
            </button>
            <div className="inline-flex rounded-xl bg-[#0A0A0A] border border-white/10 p-0.5">
              {RETENTION_OPTIONS.map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => void handleUpdateRetention({ keepDays: days })}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    data.retention.keepDays === days
                      ? 'bg-[#E50914] text-white'
                      : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  {days}d
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => void handleCleanNow()}
              disabled={cleaning}
              className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-50 text-xs font-bold text-white inline-flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{cleaning ? 'Cleaning...' : 'Clean Now'}</span>
            </button>
          </div>
        </div>

        {/* Storage Usage Meter */}
        <div className="rounded-xl bg-[#0A0A0A] border border-white/10 p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-bold">
            <span className="text-white">
              Used: {data.storage.estimatedMb.toFixed(2)}MB / {data.storage.maxMb}MB -{' '}
              {data.storage.percentUsed}% -{' '}
              <span
                className={
                  data.storage.status === 'warning' ? 'text-amber-400' : 'text-emerald-400'
                }
              >
                {data.storage.status === 'warning' ? 'Warning' : 'Safe'}
              </span>
            </span>
            <span className="text-neutral-300 tabular-nums">
              Rows: {data.storage.totalRows.toLocaleString()} /{' '}
              {data.storage.maxRows.toLocaleString()}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
            <div
              style={{ width: `${Math.max(1, data.storage.percentUsed)}%` }}
              className={`h-full rounded-full ${
                data.storage.status === 'warning' ? 'bg-amber-400' : 'bg-emerald-500'
              }`}
            />
          </div>
          <p className="text-[11px] text-neutral-400">
            visitors: {data.storage.visitorsRowCount.toLocaleString()} rows · daily_stats:{' '}
            {data.storage.dailyStatsRowCount.toLocaleString()} rows (target &lt; 10MB/month)
          </p>
        </div>

        {data.storage.status === 'warning' && (
          <div className="rounded-xl bg-amber-500/15 border border-amber-500/40 p-3 text-xs sm:text-sm text-amber-200 font-bold inline-flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Supabase Almost Full - Auto-Clean will run tonight</span>
          </div>
        )}

        <div className="pt-1">
          <button
            type="button"
            onClick={() => setShowSql((prev) => !prev)}
            className="text-xs font-bold text-[#E50914] hover:underline"
          >
            {showSql ? 'Hide Supabase SQL Schema' : 'Show Supabase SQL Schema (visitors + daily_stats)'}
          </button>
          {showSql && (
            <div className="mt-2 rounded-xl bg-black border border-white/15 p-3 space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-[11px] font-bold text-neutral-400 uppercase">
                  Supabase SQL Setup
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopySql()}
                  className="text-xs font-bold text-white bg-white/10 hover:bg-white/20 px-2.5 py-1 rounded-lg inline-flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy SQL</span>
                </button>
              </div>
              <pre className="text-[11px] text-neutral-300 overflow-x-auto leading-relaxed whitespace-pre">
                {data.setupSql}
              </pre>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

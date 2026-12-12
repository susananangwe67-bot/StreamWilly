import {
  generateAnonymousVisitorId,
  sanitizeAnonymousVisitorId,
  sanitizeShortText,
} from './liveVisitors';

const STORAGE_ANON_ID_KEY = 'streamwilly_anon_visitor_id';
const HEARTBEAT_INTERVAL_MS = 10_000;

export interface VisitorTrackState {
  page: string;
  movieWatched: string;
}

export function getOrCreateAnonymousVisitorId(): string {
  if (typeof localStorage === 'undefined') {
    return generateAnonymousVisitorId();
  }
  try {
    const existing = localStorage.getItem(STORAGE_ANON_ID_KEY);
    if (existing && /^User #\d{3,6}$/.test(existing)) {
      return existing;
    }
    const created = generateAnonymousVisitorId();
    localStorage.setItem(STORAGE_ANON_ID_KEY, created);
    return created;
  } catch {
    return generateAnonymousVisitorId();
  }
}

export function inferApproximateCityFromTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz.includes('/')) {
      const cityPart = tz.split('/').pop() || '';
      const clean = cityPart.replace(/_/g, ' ').trim();
      if (clean && clean.toLowerCase() !== 'utc' && clean.toLowerCase() !== 'gmt') {
        return clean.slice(0, 24);
      }
    }
  } catch {
    // ignore
  }
  return 'Unknown';
}

class LightweightVisitorTracker {
  private anonId = '';
  private visitId = '';
  private enteredAtMs = 0;
  private started = false;
  private leftSent = false;
  private heartbeatTimer: number | null = null;
  private currentState: VisitorTrackState = { page: 'Home', movieWatched: '' };

  start(initialState: VisitorTrackState): void {
    if (typeof window === 'undefined') return;
    if (window.location.pathname.startsWith('/admin-secret-2026')) return;

    this.currentState = {
      page: sanitizeShortText(initialState.page || 'Home', 24) || 'Home',
      movieWatched: sanitizeShortText(initialState.movieWatched || '', 32),
    };

    if (this.started) return;
    this.started = true;
    this.leftSent = false;
    this.anonId = sanitizeAnonymousVisitorId(getOrCreateAnonymousVisitorId());
    this.enteredAtMs = Date.now();
    this.visitId = `v-${this.enteredAtMs.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

    // 1 small non-blocking enter request
    this.sendJson('/api/track/enter', this.buildPayload());

    // Lightweight in-memory heartbeat every 10s (zero DB writes on server)
    this.heartbeatTimer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      this.sendJson('/api/track/heartbeat', this.buildPayload());
    }, HEARTBEAT_INTERVAL_MS);

    window.addEventListener('pagehide', this.handleLeave);
    window.addEventListener('beforeunload', this.handleLeave);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  update(nextState: VisitorTrackState): void {
    if (!this.started) return;
    const page = sanitizeShortText(nextState.page || 'Home', 24) || 'Home';
    const movieWatched = sanitizeShortText(nextState.movieWatched || '', 32);
    if (
      page === this.currentState.page &&
      movieWatched === this.currentState.movieWatched
    ) {
      return;
    }
    this.currentState = { page, movieWatched };
    this.leftSent = false;
    // Immediately update in-memory presence so Admin sees "Watching: <Movie>" within 5s
    this.sendJson('/api/track/heartbeat', this.buildPayload());
  }

  stop(): void {
    if (!this.started) return;
    this.started = false;
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    window.removeEventListener('pagehide', this.handleLeave);
    window.removeEventListener('beforeunload', this.handleLeave);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private buildPayload() {
    const durationSeconds = this.enteredAtMs
      ? Math.max(0, Math.floor((Date.now() - this.enteredAtMs) / 1000))
      : 0;
    return {
      id: this.anonId,
      visitId: this.visitId,
      duration_seconds: durationSeconds,
      movie_watched: this.currentState.movieWatched,
      page: this.currentState.page,
      city: inferApproximateCityFromTimezone(),
    };
  }

  private sendJson(url: string, payload: Record<string, unknown>): void {
    try {
      void fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Never block app or streaming
    }
  }

  private handleLeave = (): void => {
    if (!this.started || this.leftSent) return;
    this.leftSent = true;
    const payload = JSON.stringify(this.buildPayload());
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        const blob = new Blob([payload], { type: 'text/plain;charset=UTF-8' });
        const sent = navigator.sendBeacon('/api/track/leave', blob);
        if (sent) return;
      }
    } catch {
      // fall through to keepalive fetch
    }
    this.sendJson('/api/track/leave', this.buildPayload());
  };

  private handleVisibilityChange = (): void => {
    if (!this.started) return;
    if (document.visibilityState === 'hidden') {
      this.handleLeave();
    } else if (document.visibilityState === 'visible') {
      this.leftSent = false;
      this.sendJson('/api/track/heartbeat', this.buildPayload());
    }
  };
}

export const visitorTracker = new LightweightVisitorTracker();

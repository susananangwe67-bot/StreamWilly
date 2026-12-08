export const MAX_ADMIN_FAILED_ATTEMPTS = 3;
export const ADMIN_LOCKOUT_DURATION_MS = 5 * 60 * 1000; // 5 minutes

export interface LockoutEntry {
  failedAttempts: number;
  lockedUntil: number | null;
}

export interface LockoutStatus {
  locked: boolean;
  lockedUntil: number | null;
  remainingMs: number;
  remainingSeconds: number;
  failedAttempts: number;
  remainingAttempts: number;
}

export class AdminLockoutTracker {
  private entries = new Map<string, LockoutEntry>();

  constructor(
    private readonly maxAttempts = MAX_ADMIN_FAILED_ATTEMPTS,
    private readonly lockoutMs = ADMIN_LOCKOUT_DURATION_MS
  ) {}

  getStatus(clientKey: string, now = Date.now()): LockoutStatus {
    const key = clientKey || 'default';
    const current = this.entries.get(key);
    if (!current) {
      return {
        locked: false,
        lockedUntil: null,
        remainingMs: 0,
        remainingSeconds: 0,
        failedAttempts: 0,
        remainingAttempts: this.maxAttempts,
      };
    }

    if (current.lockedUntil !== null) {
      if (current.lockedUntil > now) {
        const remainingMs = current.lockedUntil - now;
        return {
          locked: true,
          lockedUntil: current.lockedUntil,
          remainingMs,
          remainingSeconds: Math.ceil(remainingMs / 1000),
          failedAttempts: current.failedAttempts,
          remainingAttempts: 0,
        };
      }
      this.entries.delete(key);
      return {
        locked: false,
        lockedUntil: null,
        remainingMs: 0,
        remainingSeconds: 0,
        failedAttempts: 0,
        remainingAttempts: this.maxAttempts,
      };
    }

    return {
      locked: false,
      lockedUntil: null,
      remainingMs: 0,
      remainingSeconds: 0,
      failedAttempts: current.failedAttempts,
      remainingAttempts: Math.max(0, this.maxAttempts - current.failedAttempts),
    };
  }

  recordFailure(clientKey: string, now = Date.now()): LockoutStatus {
    const key = clientKey || 'default';
    const status = this.getStatus(key, now);
    if (status.locked) {
      return status;
    }

    const nextAttempts = status.failedAttempts + 1;
    if (nextAttempts >= this.maxAttempts) {
      const lockedUntil = now + this.lockoutMs;
      this.entries.set(key, {
        failedAttempts: nextAttempts,
        lockedUntil,
      });
      return {
        locked: true,
        lockedUntil,
        remainingMs: this.lockoutMs,
        remainingSeconds: Math.ceil(this.lockoutMs / 1000),
        failedAttempts: nextAttempts,
        remainingAttempts: 0,
      };
    }

    this.entries.set(key, {
      failedAttempts: nextAttempts,
      lockedUntil: null,
    });
    return {
      locked: false,
      lockedUntil: null,
      remainingMs: 0,
      remainingSeconds: 0,
      failedAttempts: nextAttempts,
      remainingAttempts: this.maxAttempts - nextAttempts,
    };
  }

  clear(clientKey: string): void {
    this.entries.delete(clientKey || 'default');
  }
}

export const SECRET_ADMIN_TAP_COUNT = 5;
export const SECRET_ADMIN_TAP_WINDOW_MS = 3000;
export const ADMIN_LOCK_PASSWORD = '1234';

export function verifyAdminPassword(input: string): boolean {
  return String(input ?? '') === ADMIN_LOCK_PASSWORD;
}

export function recordSecretAdminTap(
  previousTimestamps: number[],
  now = Date.now(),
  requiredTaps = SECRET_ADMIN_TAP_COUNT,
  windowMs = SECRET_ADMIN_TAP_WINDOW_MS
): { triggered: boolean; nextTimestamps: number[] } {
  const recent = previousTimestamps.filter((ts) => now - ts <= windowMs && ts <= now);
  recent.push(now);
  if (recent.length >= requiredTaps) {
    return { triggered: true, nextTimestamps: [] };
  }
  return { triggered: false, nextTimestamps: recent };
}

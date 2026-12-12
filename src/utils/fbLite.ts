export function isFbLiteUserAgent(userAgent?: string | null): boolean {
  const ua =
    typeof userAgent === 'string'
      ? userAgent
      : typeof navigator !== 'undefined'
        ? navigator.userAgent || ''
        : '';
  if (!ua) return false;
  return /FB_LITE|Facebook Lite|FB Lite/i.test(ua);
}

export function buildChromeIntentUrl(currentUrl?: string): string {
  const raw =
    typeof currentUrl === 'string' && currentUrl.trim()
      ? currentUrl.trim()
      : 'https://streamwilly-app.vercel.app';
  try {
    const parsed = new URL(raw);
    const hostAndPath = `${parsed.host}${parsed.pathname}${parsed.search}${parsed.hash}`;
    const scheme = parsed.protocol === 'http:' ? 'http' : 'https';
    return `intent://${hostAndPath || 'streamwilly-app.vercel.app'}#Intent;scheme=${scheme};package=com.android.chrome;end`;
  } catch {
    return 'intent://streamwilly-app.vercel.app#Intent;scheme=https;package=com.android.chrome;end';
  }
}

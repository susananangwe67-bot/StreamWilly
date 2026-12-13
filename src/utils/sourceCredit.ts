/**
 * StreamWilly Premium Source Credit & Vimeo Helpers
 * - Keeps player branding clean and minimal (legal compliance only)
 * - Footer credit is tiny (10px grey) at the very bottom of Details/Player pages
 */

export interface SourceCreditInfo {
  label: string;
  url: string | null;
}

export function extractVimeoVideoId(rawUrl?: string | null): string | null {
  const input = String(rawUrl || '').trim();
  if (!input) return null;
  const match = input.match(/vimeo\.com\/(?:video\/|channels\/[^/]+\/|groups\/[^/]+\/videos\/)?(\d{5,12})/i);
  return match?.[1] || null;
}

export function buildVimeoEmbedUrl(vimeoId: string): string {
  return `https://player.vimeo.com/video/${encodeURIComponent(vimeoId)}?title=0&byline=0&portrait=0&badge=0&color=E50914`;
}

function cleanChannelName(raw?: string | null): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  if (/^streamwilly$/i.test(trimmed)) return '';
  return trimmed;
}

export function buildTinySourceCredit(movie: {
  videoType?: string;
  videoUrl?: string;
  youtubeId?: string;
  youtubeUrl?: string;
  channelTitle?: string;
  legalSource?: string;
}): SourceCreditInfo {
  const channel = cleanChannelName(movie.channelTitle);
  const vimeoId = extractVimeoVideoId(movie.videoUrl);

  // Uploaded / Direct MP4 / Public Domain without third-party player URL
  if (movie.videoType === 'upload' && !vimeoId) {
    if (movie.legalSource && /archive\.org|public domain/i.test(movie.legalSource)) {
      return { label: 'Source: Public Domain', url: null };
    }
    return { label: 'Source: StreamWilly', url: null };
  }

  // Vimeo video
  if (vimeoId) {
    const vimeoUrl = `https://vimeo.com/${vimeoId}`;
    return {
      label: channel ? `Source: Vimeo • ${channel}` : 'Source: Vimeo',
      url: vimeoUrl,
    };
  }

  // YouTube video
  const ytId = String(movie.youtubeId || '').trim();
  const ytUrl = String(movie.youtubeUrl || '').trim();
  if (ytId || ytUrl) {
    const originalUrl = ytUrl || `https://www.youtube.com/watch?v=${encodeURIComponent(ytId)}`;
    return {
      label: channel ? `Source: YouTube • ${channel}` : 'Source: YouTube',
      url: originalUrl,
    };
  }

  // Public domain fallback
  if (movie.legalSource && /archive\.org|public domain/i.test(movie.legalSource)) {
    return { label: 'Source: Public Domain', url: null };
  }

  return { label: 'Source: StreamWilly', url: null };
}

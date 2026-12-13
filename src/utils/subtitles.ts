/**
 * StreamWilly Own Subtitles Engine (.srt / .vtt ONLY)
 * - Zero fake/generated captions
 * - Zero movie description used as captions
 * - Supports standard SRT (00:00:01,000 --> 00:00:04,000) and WebVTT (00:00:01.000 --> 00:00:04.000)
 * - CC defaults to OFF
 */

export const SUBTITLE_LANGUAGES = [
  'English',
  'Kiswahili',
  'French',
  'Spanish',
  'Arabic',
  'Off',
] as const;

export const UPLOADABLE_SUBTITLE_LANGUAGES = [
  'English',
  'Kiswahili',
  'Arabic',
  'French',
  'Spanish',
] as const;

export type SubtitleLanguage = (typeof SUBTITLE_LANGUAGES)[number];

export const SUBTITLE_SHORT_CODE: Record<SubtitleLanguage, string> = {
  English: 'EN',
  Kiswahili: 'SW',
  French: 'FR',
  Spanish: 'ES',
  Arabic: 'AR',
  Off: 'OFF',
};

export interface ParsedSubtitleCue {
  index: number;
  startSeconds: number;
  endSeconds: number;
  text: string;
}

export interface SubtitleCue {
  text: string;
  isRtl: boolean;
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const PREF_KEY_PREFIX = 'streamwilly_cc_pref_v2:';

function getStorage(storage?: StorageLike): StorageLike | null {
  if (storage) return storage;
  if (typeof window !== 'undefined' && window.localStorage) {
    return window.localStorage;
  }
  return null;
}

export function loadSubtitlePreference(
  contentKey: string,
  storage?: StorageLike
): SubtitleLanguage {
  const store = getStorage(storage);
  if (!store || !contentKey) return 'Off';
  const saved = store.getItem(`${PREF_KEY_PREFIX}${contentKey}`);
  if (saved && (SUBTITLE_LANGUAGES as readonly string[]).includes(saved)) {
    return saved as SubtitleLanguage;
  }
  return 'Off';
}

export function saveSubtitlePreference(
  contentKey: string,
  lang: SubtitleLanguage,
  storage?: StorageLike
): void {
  const store = getStorage(storage);
  if (!store || !contentKey) return;
  try {
    store.setItem(`${PREF_KEY_PREFIX}${contentKey}`, lang);
  } catch {
    // ignore storage quota errors
  }
}

export function isRtlSubtitleLanguage(lang: string): boolean {
  return String(lang || '').trim().toLowerCase() === 'arabic';
}

/**
 * Parse timestamp strings:
 *   "00:01:02,500" (SRT)
 *   "00:01:02.500" (VTT)
 *   "01:02.500"    (short VTT MM:SS.mmm)
 */
export function parseSubtitleTimestamp(raw: string): number | null {
  const cleaned = String(raw || '').trim().replace(',', '.');
  if (!cleaned) return null;
  const parts = cleaned.split(':');
  if (parts.length === 3) {
    const hours = Number(parts[0]);
    const mins = Number(parts[1]);
    const secs = Number(parts[2]);
    if (!Number.isFinite(hours) || !Number.isFinite(mins) || !Number.isFinite(secs)) {
      return null;
    }
    return hours * 3600 + mins * 60 + secs;
  }
  if (parts.length === 2) {
    const mins = Number(parts[0]);
    const secs = Number(parts[1]);
    if (!Number.isFinite(mins) || !Number.isFinite(secs)) return null;
    return mins * 60 + secs;
  }
  return null;
}

/**
 * Strip basic HTML/VTT styling tags like <i>, </i>, <font color="...">, {\\an8}
 */
function sanitizeCueText(rawLines: string[]): string {
  return rawLines
    .map((line) =>
      line
        .replace(/\{\\[^}]*\}/g, '')
        .replace(/<[^>]+>/g, '')
        .trim()
    )
    .filter(Boolean)
    .slice(0, 2) // Netflix-style: max 1-2 lines
    .join('\n');
}

/**
 * Parse real .srt or .vtt content into timed cues.
 * Returns empty array for invalid or empty input.
 */
export function parseSrtOrVtt(content: string): ParsedSubtitleCue[] {
  if (!content || typeof content !== 'string') return [];

  // Normalize BOM and line endings
  const normalized = content
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .trim();

  if (!normalized) return [];

  const blocks = normalized.split(/\n{2,}/);
  const cues: ParsedSubtitleCue[] = [];

  for (const rawBlock of blocks) {
    const lines = rawBlock
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (lines.length === 0) continue;

    // Skip WEBVTT header / NOTE / STYLE / REGION blocks
    const firstUpper = lines[0].toUpperCase();
    if (
      firstUpper.startsWith('WEBVTT') ||
      firstUpper.startsWith('NOTE') ||
      firstUpper.startsWith('STYLE') ||
      firstUpper.startsWith('REGION')
    ) {
      continue;
    }

    // Find the timestamp line ("start --> end")
    let tsIndex = -1;
    for (let i = 0; i < Math.min(lines.length, 3); i++) {
      if (lines[i].includes('-->')) {
        tsIndex = i;
        break;
      }
    }
    if (tsIndex === -1) continue;

    const tsParts = lines[tsIndex].split('-->');
    if (tsParts.length < 2) continue;

    const startSeconds = parseSubtitleTimestamp(tsParts[0].trim());
    // VTT end timestamps may include positioning settings after whitespace
    const endRaw = tsParts[1].trim().split(/\s+/)[0];
    const endSeconds = parseSubtitleTimestamp(endRaw);

    if (
      startSeconds === null ||
      endSeconds === null ||
      endSeconds <= startSeconds
    ) {
      continue;
    }

    const text = sanitizeCueText(lines.slice(tsIndex + 1));
    if (!text) continue;

    cues.push({
      index: cues.length + 1,
      startSeconds,
      endSeconds,
      text,
    });
  }

  return cues.sort((a, b) => a.startSeconds - b.startSeconds);
}

/**
 * Look up the active subtitle cue for the given playback time.
 * Uses only real parsed cues from an uploaded .srt/.vtt file.
 */
export function getActiveParsedCue(
  cues: ParsedSubtitleCue[] | undefined | null,
  currentTime: number,
  language?: string
): SubtitleCue | null {
  if (!Array.isArray(cues) || cues.length === 0) return null;
  if (!Number.isFinite(currentTime) || currentTime < 0) return null;

  const match = cues.find(
    (cue) => currentTime >= cue.startSeconds && currentTime <= cue.endSeconds
  );
  if (!match) return null;

  return {
    text: match.text,
    isRtl: isRtlSubtitleLanguage(language || ''),
  };
}

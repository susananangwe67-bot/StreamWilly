export const MAX_REEL_DURATION_SECONDS = 300; // 5 minutes
export const LONG_REEL_THRESHOLD_SECONDS = 60;
export const REPORT_AUTO_HIDE_THRESHOLD = 3;

const BLOCKED_TERMS = [
  'porn',
  'porno',
  'pornography',
  'nude',
  'nudes',
  'nudity',
  'naked',
  'sex',
  'sexual',
  'sexy',
  'xxx',
  'nsfw',
  'onlyfans',
  'fuck',
  'fucking',
  'fucked',
  'motherfucker',
  'bitch',
  'whore',
  'slut',
  'asshole',
  'dick',
  'cock',
  'pussy',
  'boobs',
  'tits',
  'vagina',
  'penis',
  'erotic',
  'hentai',
  'rape',
  'rapist',
  'incest',
  'bastard',
  'cunt',
  'kill yourself',
  'behead',
  'gore',
  'murder you',
  'hate speech',
  'faggot',
  'nigger',
  'retard',
];

function normalizeForModeration(input: string): string {
  return input
    .toLowerCase()
    .replace(/[@4]/g, 'a')
    .replace(/[3]/g, 'e')
    .replace(/[1!]/g, 'i')
    .replace(/[0]/g, 'o')
    .replace(/[$5]/g, 's')
    .replace(/[#_.-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface SafetyCheckResult {
  safe: boolean;
  flaggedTerm?: string;
}

/**
 * Checks reel captions, hashtags, titles, descriptions, or chat messages
 * for sexual content, nudity, hate speech, violence, or insults.
 */
export function checkContentSafety(fields: Array<string | undefined | null>): SafetyCheckResult {
  const combinedRaw = fields.filter(Boolean).join(' ');
  const combinedNormalized = normalizeForModeration(combinedRaw);
  const rawLower = combinedRaw.toLowerCase();

  for (const term of BLOCKED_TERMS) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(?:^|\\b)${escaped}(?:\\b|$)`, 'i');
    if (regex.test(rawLower) || regex.test(combinedNormalized)) {
      return { safe: false, flaggedTerm: term };
    }
  }

  return { safe: true };
}

export interface ReelDurationValidation {
  valid: boolean;
  isLongReel: boolean;
  error?: string;
}

export function validateReelDuration(durationSeconds: number): ReelDurationValidation {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return {
      valid: false,
      isLongReel: false,
      error: 'Please select a valid video clip.',
    };
  }
  if (durationSeconds > MAX_REEL_DURATION_SECONDS) {
    return {
      valid: false,
      isLongReel: true,
      error: 'Reel too long. Max is 5 minutes. Please trim your video.',
    };
  }
  return {
    valid: true,
    isLongReel: durationSeconds > LONG_REEL_THRESHOLD_SECONDS,
  };
}

export function shouldAutoHideReel(reportCount: number): boolean {
  return reportCount >= REPORT_AUTO_HIDE_THRESHOLD;
}

export function formatReelClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

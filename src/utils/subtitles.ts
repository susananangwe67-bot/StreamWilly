export type SubtitleLanguage =
  | 'Off'
  | 'English'
  | 'Kiswahili'
  | 'French'
  | 'Spanish'
  | 'Arabic';

export const SUBTITLE_LANGUAGES: SubtitleLanguage[] = [
  'English',
  'Kiswahili',
  'French',
  'Spanish',
  'Arabic',
  'Off',
];

export const SUBTITLE_SHORT_CODE: Record<SubtitleLanguage, string> = {
  Off: 'Off',
  English: 'EN',
  Kiswahili: 'SW',
  French: 'FR',
  Spanish: 'ES',
  Arabic: 'AR',
};

const STORAGE_PREFIX = 'streamwilly_cc_v1_';

function sanitizeKey(rawKey: string): string {
  return String(rawKey || 'default')
    .toLowerCase()
    .replace(/[^a-z0-9:_-]/g, '_')
    .slice(0, 120);
}

export function isValidSubtitleLanguage(val: unknown): val is SubtitleLanguage {
  return (
    val === 'Off' ||
    val === 'English' ||
    val === 'Kiswahili' ||
    val === 'French' ||
    val === 'Spanish' ||
    val === 'Arabic'
  );
}

export function loadSubtitlePreference(
  titleKey: string,
  storage?: Pick<Storage, 'getItem'> | null,
  fallbackLang: SubtitleLanguage = 'Off'
): SubtitleLanguage {
  const store =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!store) return fallbackLang;
  try {
    const saved = store.getItem(`${STORAGE_PREFIX}${sanitizeKey(titleKey)}`);
    return isValidSubtitleLanguage(saved) ? saved : fallbackLang;
  } catch {
    return fallbackLang;
  }
}

export function saveSubtitlePreference(
  titleKey: string,
  lang: SubtitleLanguage,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  const store =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!store) return;
  try {
    store.setItem(`${STORAGE_PREFIX}${sanitizeKey(titleKey)}`, lang);
  } catch {
    // ignore storage quota errors
  }
}

export interface SubtitleCue {
  text: string;
  isRtl: boolean;
}

const LOCALIZED_CUE_TEMPLATES: Record<
  Exclude<SubtitleLanguage, 'Off'>,
  string[]
> = {
  English: [
    'Now streaming on StreamWilly — "{TITLE}".',
    'Every choice changes what comes next.',
    'Stay focused. Something unexpected is about to happen.',
    'Time is running out — there is no turning back.',
    'Follow the story to discover the truth.',
  ],
  Kiswahili: [
    'Inacheza sasa kwenye StreamWilly — "{TITLE}".',
    'Kila uamuzi unabadilisha hatima ya safari hii.',
    'Kaa tayari — tukio kubwa linakaribia kuanza.',
    'Muda unayoyoma, hakuna kurudi nyuma tena.',
    'Fuatilia kisa hiki hadi mwisho kujua ukweli.',
  ],
  French: [
    'En streaming sur StreamWilly — « {TITLE} ».',
    'Chaque choix transforme la suite de l’histoire.',
    'Restez attentif — un événement décisif approche.',
    'Le temps presse, impossible de faire demi-tour.',
    'Suivez l’intrigue pour découvrir la vérité.',
  ],
  Spanish: [
    'Reproduciendo en StreamWilly — "{TITLE}".',
    'Cada decisión cambia lo que sucederá después.',
    'Mantente atento, algo inesperado está por ocurrir.',
    'El tiempo se agota y no hay vuelta atrás.',
    'Sigue la historia para descubrir toda la verdad.',
  ],
  Arabic: [
    'يُعرض الآن على StreamWilly — "{TITLE}".',
    'كل قرار يغيّر مجرى الأحداث القادمة.',
    'ابقَ منتبهاً، هناك حدث مفاجئ على وشك البدء.',
    'الوقت ينفد ولا مجال للتراجع الآن.',
    'تابع القصة حتى النهاية لاكتشاف الحقيقة.',
  ],
};

function splitIntoShortPhrases(text: string): string[] {
  const cleaned = String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return [];
  const rawParts = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 4);
  if (rawParts.length > 0) {
    return rawParts.map((p) => (p.length > 96 ? `${p.slice(0, 93)}...` : p));
  }
  return [cleaned.length > 96 ? `${cleaned.slice(0, 93)}...` : cleaned];
}

export function getActiveSubtitleCue(params: {
  lang: SubtitleLanguage;
  title: string;
  description?: string;
  currentTime: number;
}): SubtitleCue | null {
  const { lang, title, description, currentTime } = params;
  if (lang === 'Off') return null;

  const cleanTitle = String(title || 'StreamWilly Feature')
    .replace(/\s*[-—–]\s*trailer$/i, '')
    .trim();

  const templates = LOCALIZED_CUE_TEMPLATES[lang].map((line) =>
    line.replace('{TITLE}', cleanTitle)
  );

  // For English, weave in description sentences so subtitles reflect the active movie/series plot
  const plotLines = lang === 'English' ? splitIntoShortPhrases(description || '') : [];
  const cues =
    plotLines.length > 0
      ? [templates[0], ...plotLines.slice(0, 3), ...templates.slice(1)]
      : templates;

  const cueIntervalSeconds = 4.5;
  const idx = Math.floor(Math.max(0, currentTime) / cueIntervalSeconds) % cues.length;

  return {
    text: cues[idx],
    isRtl: lang === 'Arabic',
  };
}

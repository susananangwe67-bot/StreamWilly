import type {
  Episode,
  MovieItem,
  OfflineDownloadItem,
  SeriesItem,
} from '../types/streamwilly';

export type ClassicColorMode = 'color' | 'bw';
export type ClassicMediaType = 'movie' | 'series';

export interface ArchiveRawDoc {
  identifier?: string;
  title?: string | string[];
  year?: number | string | Array<number | string>;
  downloads?: number | string;
  runtime?: string | string[];
  color?: string | string[];
  subject?: string | string[];
  collection?: string | string[];
  description?: string | string[];
}

export interface ArchiveMetadataFile {
  name?: string;
  source?: string;
  format?: string;
  size?: string | number;
  length?: string | number;
  title?: string;
}

export interface ArchivePlayableFile {
  name: string;
  title: string;
  format: string;
  sizeBytes: number;
  durationSeconds: number;
  directUrl: string;
  downloadProxyUrl: string;
}

export interface ClassicArchiveItem {
  id: string;
  identifier: string;
  title: string;
  year: number | null;
  downloads: number;
  runtimeMinutes: number | null;
  durationLabel: string;
  colorMode: ClassicColorMode;
  mediaType: ClassicMediaType;
  posterUrl: string;
  fallbackPosterUrl: string;
  videoUrl: string;
  downloadProxyUrl: string;
  description: string;
  category: string;
}

export interface ClassicArchiveCatalogPayload {
  colorMovies: ClassicArchiveItem[];
  bwMovies: ClassicArchiveItem[];
  series: ClassicArchiveItem[];
  colorCount: number;
  bwCount: number;
  seriesCount: number;
  lastUpdatedAt: string;
}

function firstString(val: unknown): string {
  if (Array.isArray(val)) {
    return val.length > 0 ? String(val[0] ?? '').trim() : '';
  }
  return val == null ? '' : String(val).trim();
}

function joinStrings(val: unknown): string {
  if (Array.isArray(val)) {
    return val.map((v) => String(v ?? '').trim()).filter(Boolean).join(' ');
  }
  return val == null ? '' : String(val).trim();
}

export function sanitizeArchiveIdentifier(raw: string): string {
  const clean = String(raw || '').trim();
  if (!clean || !/^[a-zA-Z0-9._-]+$/.test(clean) || clean.includes('..')) {
    return '';
  }
  return clean;
}

export function parseArchiveYear(rawYear: unknown, title = ''): number | null {
  const rawStr = firstString(rawYear);
  const direct = rawStr.match(/\b(18\d{2}|19\d{2}|20[0-2]\d)\b/);
  if (direct) {
    return Number(direct[1]);
  }
  const fromTitle = title.match(/\((18\d{2}|19\d{2}|20[0-2]\d)\)/);
  if (fromTitle) {
    return Number(fromTitle[1]);
  }
  return null;
}

/**
 * Parses mixed Archive.org runtime strings like "1:19:34", "108 min.", "92m", "5400", "20:33".
 */
export function parseArchiveRuntimeSeconds(rawRuntime: unknown): number | null {
  const raw = firstString(rawRuntime).toLowerCase();
  if (!raw) return null;

  const hms = raw.match(/(\d{1,2}):(\d{2}):(\d{2})/);
  if (hms) {
    const secs = Number(hms[1]) * 3600 + Number(hms[2]) * 60 + Number(hms[3]);
    return secs > 0 ? secs : null;
  }

  const ms = raw.match(/(\d{1,3}):(\d{2})/);
  if (ms) {
    const secs = Number(ms[1]) * 60 + Number(ms[2]);
    return secs > 0 ? secs : null;
  }

  const mins = raw.match(/(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|m\b)/);
  if (mins) {
    const secs = Math.round(Number(mins[1]) * 60);
    return secs > 0 ? secs : null;
  }

  const hrs = raw.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h\b)/);
  if (hrs) {
    const secs = Math.round(Number(hrs[1]) * 3600);
    return secs > 0 ? secs : null;
  }

  if (/^\d+$/.test(raw)) {
    const num = Number(raw);
    if (num <= 0) return null;
    // Small integers (e.g. "95") represent minutes; larger (> 300) represent seconds
    return num > 300 ? num : num * 60;
  }

  return null;
}

export function formatRuntimeMinutesLabel(
  minutes: number | null,
  mediaType: ClassicMediaType
): string {
  if (typeof minutes === 'number' && Number.isFinite(minutes) && minutes > 0) {
    const hrs = Math.floor(minutes / 60);
    const rem = Math.round(minutes % 60);
    if (hrs > 0) return `${hrs}h ${rem}m`;
    return `${rem}m`;
  }
  return mediaType === 'series' ? 'Classic Series' : 'Full Feature';
}

export function detectArchiveColorMode(doc: ArchiveRawDoc): ClassicColorMode {
  const colorText = joinStrings(doc.color).toLowerCase();
  const subjectText = joinStrings(doc.subject).toLowerCase();
  const titleText = firstString(doc.title).toLowerCase();
  const idText = String(doc.identifier || '').toLowerCase();

  if (
    colorText.includes('black') ||
    colorText === 'bw' ||
    colorText === 'b&w' ||
    colorText.includes('b&w') ||
    colorText.includes('monochrome') ||
    subjectText.includes('black and white') ||
    /\b(chaplin|nosferatu|metropolis|night of the living dead|his girl friday|caligari|phantom of the opera)\b/.test(
      `${titleText} ${idText}`
    )
  ) {
    return 'bw';
  }
  return 'color';
}

export function inferArchiveGenreLabel(doc: ArchiveRawDoc, mediaType: ClassicMediaType): string {
  if (mediaType === 'series') return 'Classic TV';
  const haystack = `${joinStrings(doc.subject)} ${firstString(doc.title)}`.toLowerCase();
  if (/western/.test(haystack)) return 'Western';
  if (/horror|monster|vampire|zombie|haunted/.test(haystack)) return 'Horror';
  if (/sci-fi|science fiction|space|planet|robot/.test(haystack)) return 'Sci-Fi';
  if (/comedy|slapstick|chaplin|farce/.test(haystack)) return 'Comedy';
  if (/action|adventure|spy|war/.test(haystack)) return 'Action';
  if (/thriller|mystery|noir|crime/.test(haystack)) return 'Thriller';
  if (/animation|cartoon|animated/.test(haystack)) return 'Animation';
  if (/drama|romance/.test(haystack)) return 'Drama';
  return 'Classic Cinema';
}

export function isLikelyShortOrJunk(
  doc: ArchiveRawDoc,
  mediaType: ClassicMediaType,
  runtimeSeconds: number | null
): boolean {
  const title = firstString(doc.title);
  if (!title || title.length < 2) return true;
  const id = String(doc.identifier || '');
  if (!sanitizeArchiveIdentifier(id)) return true;

  const subject = joinStrings(doc.subject).toLowerCase();
  const combined = `${title} ${subject}`.toLowerCase();

  if (/\b(porn|xxx|erotica|nsfw|sexploitation|trailer only|test upload)\b/i.test(combined)) {
    return true;
  }

  if (mediaType === 'movie') {
    if (runtimeSeconds !== null && runtimeSeconds < 40 * 60) {
      return true;
    }
    if (
      runtimeSeconds === null &&
      /\b(short film|trailer|teaser|commercial|promo|excerpt|newsreel|clip)\b/i.test(combined)
    ) {
      return true;
    }
  } else {
    if (
      /\b(commercials only|psa|test pattern|medical videos)\b/i.test(combined) ||
      (runtimeSeconds !== null && runtimeSeconds < 10 * 60)
    ) {
      return true;
    }
  }

  return false;
}

export function buildClassicDownloadProxyUrl(identifier: string, file?: string): string {
  const safeId = sanitizeArchiveIdentifier(identifier);
  if (!safeId) return '';
  const params = new URLSearchParams({ identifier: safeId });
  if (file && file.trim()) {
    params.set('file', file.trim());
  }
  return `/api/classic/download-proxy?${params.toString()}`;
}

export function mapArchiveDocToClassicItem(
  doc: ArchiveRawDoc,
  forcedColorMode?: ClassicColorMode,
  mediaType: ClassicMediaType = 'movie'
): ClassicArchiveItem | null {
  const identifier = sanitizeArchiveIdentifier(String(doc.identifier || ''));
  if (!identifier) return null;

  const rawTitle = firstString(doc.title) || identifier;
  const runtimeSec = parseArchiveRuntimeSeconds(doc.runtime);
  if (isLikelyShortOrJunk(doc, mediaType, runtimeSec)) return null;

  const runtimeMinutes =
    runtimeSec !== null ? Math.max(1, Math.round(runtimeSec / 60)) : null;
  const year = parseArchiveYear(doc.year, rawTitle);
  const downloadsRaw = Number(doc.downloads || 0);
  const downloads = Number.isFinite(downloadsRaw) ? Math.max(0, Math.round(downloadsRaw)) : 0;
  const colorMode = forcedColorMode || detectArchiveColorMode(doc);
  const rawDesc = firstString(doc.description)
    .replace(/<[^>]+>/g, ' ')
    .replace(/https?:\/\/(?:www\.)?archive\.org\S*/gi, '')
    .replace(/\barchive\.org\b/gi, 'StreamWilly')
    .replace(/\bpublic domain\b/gi, 'classic')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    id: `${mediaType === 'series' ? 'arc-ser' : 'arc-mov'}-${identifier}`,
    identifier,
    title: rawTitle.slice(0, 180),
    year,
    downloads,
    runtimeMinutes,
    durationLabel: formatRuntimeMinutesLabel(runtimeMinutes, mediaType),
    colorMode,
    mediaType,
    posterUrl: `https://archive.org/services/img/${encodeURIComponent(identifier)}`,
    fallbackPosterUrl: `https://archive.org/download/${encodeURIComponent(identifier)}/${encodeURIComponent(identifier)}.jpg`,
    videoUrl: `https://archive.org/download/${encodeURIComponent(identifier)}/${encodeURIComponent(identifier)}.mp4`,
    downloadProxyUrl: buildClassicDownloadProxyUrl(identifier),
    description:
      rawDesc.slice(0, 360) ||
      `Timeless ${mediaType === 'series' ? 'classic series' : 'feature film'} available to stream.`,
    category: inferArchiveGenreLabel(doc, mediaType),
  };
}

export function buildArchiveOrgSearchUrl(params: {
  kind: 'color_movies' | 'bw_movies' | 'classic_series';
  rows?: number;
  page?: number;
}): string {
  let query = '';
  let defaultRows = 200;

  if (params.kind === 'color_movies') {
    query =
      'mediatype:movies AND collection:feature_films AND color:color AND NOT collection:trailers AND NOT subject:trailer';
    defaultRows = 2500;
  } else if (params.kind === 'bw_movies') {
    query =
      'mediatype:movies AND collection:feature_films AND (color:"black and white" OR color:bw OR subject:"black and white" OR identifier:(night_of_the_living_dead OR Metropolis OR Nosferatu* OR his_girl_friday OR The_General* OR Charlie_Chaplin* OR The_Phantom_of_the_Opera OR House_on_Haunted_Hill*)) AND NOT collection:trailers';
    defaultRows = 350;
  } else {
    query =
      'mediatype:movies AND (collection:classic_tv OR collection:serials) AND NOT subject:commercial AND NOT subject:news AND downloads:[1000 TO *]';
    defaultRows = 180;
  }

  const url = new URL('https://archive.org/advancedsearch.php');
  url.searchParams.set('q', query);
  for (const field of [
    'identifier',
    'title',
    'year',
    'downloads',
    'runtime',
    'color',
    'subject',
    'description',
  ]) {
    url.searchParams.append('fl[]', field);
  }
  url.searchParams.append('sort[]', 'downloads desc');
  url.searchParams.set('rows', String(params.rows ?? defaultRows));
  url.searchParams.set('page', String(params.page ?? 1));
  url.searchParams.set('output', 'json');
  return url.toString();
}

export function deduplicateClassicItems(items: ClassicArchiveItem[]): ClassicArchiveItem[] {
  const seen = new Set<string>();
  const out: ClassicArchiveItem[] = [];
  for (const item of items) {
    const key = item.identifier.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

export function sortClassicByDownloadsAndYear(items: ClassicArchiveItem[]): ClassicArchiveItem[] {
  return [...items].sort(
    (a, b) =>
      b.downloads - a.downloads ||
      (b.year || 0) - (a.year || 0) ||
      a.title.localeCompare(b.title)
  );
}

export function filterClassicOfflineItems(
  items: ClassicArchiveItem[],
  downloads: OfflineDownloadItem[]
): ClassicArchiveItem[] {
  const completed = downloads.filter((d) => d.status === 'downloaded');
  const downloadedIds = new Set<string>();
  for (const d of completed) {
    downloadedIds.add(d.contentId);
    if (d.seriesId) downloadedIds.add(d.seriesId);
  }
  return items.filter((item) => downloadedIds.has(item.id));
}

export function formatArchiveDownloadsCount(count: number): string {
  const n = Number.isFinite(count) ? Math.max(0, count) : 0;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M views`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K views`;
  return `${n} views`;
}

function normalizeEpisodeStem(fileName: string): string {
  return fileName
    .replace(/_512kb\.mp4$/i, '')
    .replace(/\.mp4$/i, '')
    .toLowerCase();
}

export function selectBestArchiveMp4Files(
  identifier: string,
  files: ArchiveMetadataFile[]
): ArchivePlayableFile[] {
  const safeId = sanitizeArchiveIdentifier(identifier);
  if (!safeId || !Array.isArray(files)) return [];

  const mp4Candidates = files.filter((f) => {
    const name = String(f.name || '').trim();
    if (!/\.mp4$/i.test(name)) return false;
    if (name.includes('..') || name.startsWith('/')) return false;
    return true;
  });

  // Group mirrors like "Jungle_Book.mp4" + "Jungle_Book_512kb.mp4"
  const grouped = new Map<string, ArchiveMetadataFile>();
  for (const file of mp4Candidates) {
    const name = String(file.name || '').trim();
    const stem = normalizeEpisodeStem(name);
    const existing = grouped.get(stem);
    const is512 = /_512kb\.mp4$/i.test(name);
    if (!existing) {
      grouped.set(stem, file);
    } else {
      const existing512 = /_512kb\.mp4$/i.test(String(existing.name || ''));
      if (existing512 && !is512) {
        grouped.set(stem, file);
      }
    }
  }

  return Array.from(grouped.values())
    .sort((a, b) =>
      String(a.name || '').localeCompare(String(b.name || ''), undefined, {
        numeric: true,
        sensitivity: 'base',
      })
    )
    .map((file, idx) => {
      const name = String(file.name || '').trim();
      const baseTitle =
        String(file.title || '').trim() ||
        name
          .replace(/\.mp4$/i, '')
          .replace(/_/g, ' ')
          .trim() ||
        `Episode ${idx + 1}`;
      const sizeBytes = Number(file.size || 0);
      const parsedLength = parseArchiveRuntimeSeconds(file.length) || 2700;
      const encodedName = name
        .split('/')
        .map((seg) => encodeURIComponent(seg))
        .join('/');

      return {
        name,
        title: baseTitle,
        format: String(file.format || 'MP4'),
        sizeBytes: Number.isFinite(sizeBytes) ? sizeBytes : 0,
        durationSeconds: parsedLength,
        directUrl: `https://archive.org/download/${encodeURIComponent(safeId)}/${encodedName}`,
        downloadProxyUrl: buildClassicDownloadProxyUrl(safeId, name),
      };
    });
}

export function toClassicMovieItem(
  item: ClassicArchiveItem,
  resolved?: { directUrl?: string; downloadProxyUrl?: string }
): MovieItem {
  const directUrl = resolved?.directUrl || item.videoUrl;
  const runtimeSec = (item.runtimeMinutes || 90) * 60;
  return {
    id: item.id,
    youtubeId: '',
    videoType: 'upload',
    videoUrl: directUrl,
    downloadUrl:
      resolved?.downloadProxyUrl || buildClassicDownloadProxyUrl(item.identifier),
    title: item.title,
    youtubeTitle: item.title,
    year: item.year || 1965,
    durationSeconds: runtimeSec,
    durationLabel: item.durationLabel,
    rating: 8.1,
    ageRating: 'PG',
    genres: Array.from(
      new Set(
        [item.category, item.colorMode === 'bw' ? 'Black & White' : 'Color'].filter(Boolean)
      )
    ),
    category: 'Hollywood Action',
    description: item.description,
    posterUrl: item.posterUrl,
    backdropUrl: item.posterUrl,
    channelTitle: 'StreamWilly',
    approved: true,
    frontPage: false,
    trending: false,
    isClassic: true,
    views: item.downloads,
    uploadedAt: 'Classic',
    cast: [],
  };
}

export function toClassicSeriesItem(
  item: ClassicArchiveItem,
  files?: ArchivePlayableFile[]
): SeriesItem {
  const episodes: Episode[] =
    files && files.length > 0
      ? files.slice(0, 40).map((file, idx) => ({
          id: `${item.id}-ep-${idx + 1}`,
          episodeNumber: idx + 1,
          title: file.title,
          youtubeId: '',
          videoType: 'upload',
          videoUrl: file.directUrl,
          downloadUrl: file.downloadProxyUrl,
          durationSeconds: file.durationSeconds || 1800,
          durationLabel: `${Math.max(1, Math.round((file.durationSeconds || 1800) / 60))}m`,
          description: `${item.title} · Episode ${idx + 1}`,
          thumbnailUrl: item.posterUrl,
        }))
      : [
          {
            id: `${item.id}-ep-1`,
            episodeNumber: 1,
            title: `${item.title} · Episode 1`,
            youtubeId: '',
            videoType: 'upload',
            videoUrl: item.videoUrl,
            downloadUrl: item.downloadProxyUrl,
            durationSeconds: 1800,
            durationLabel: '30m',
            description: item.description,
            thumbnailUrl: item.posterUrl,
          },
        ];

  return {
    id: item.id,
    title: item.title,
    year: item.year || 1960,
    rating: 8.2,
    maturityRating: 'PG',
    ageRating: 'PG',
    genres: Array.from(new Set([item.category, 'Classic TV'].filter(Boolean))),
    category: 'Hollywood Action',
    description: item.description,
    posterUrl: item.posterUrl,
    backdropUrl: item.posterUrl,
    approved: true,
    frontPage: false,
    isClassic: true,
    views: item.downloads,
    cast: [],
    seasons: [{ seasonNumber: 1, episodes }],
  };
}

import fs from 'fs';
import path from 'path';
import {
  buildArchiveOrgSearchUrl,
  deduplicateClassicItems,
  mapArchiveDocToClassicItem,
  sanitizeArchiveIdentifier,
  selectBestArchiveMp4Files,
  sortClassicByDownloadsAndYear,
  type ArchiveMetadataFile,
  type ArchivePlayableFile,
  type ArchiveRawDoc,
  type ClassicArchiveCatalogPayload,
  type ClassicArchiveItem,
} from '../utils/archiveOrgClassic';

const CACHE_FILE_PATH = path.resolve(
  process.cwd(),
  'data',
  'classic-archive-cache.json'
);
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const MIN_COLOR_TARGET = 1050;
const MIN_BW_TARGET = 120;
const SERIES_TARGET = 120;

let memoryCache: ClassicArchiveCatalogPayload | null = null;
let inFlightRefresh: Promise<ClassicArchiveCatalogPayload> | null = null;

const mediaFilesCache = new Map<
  string,
  { fetchedAt: number; files: ArchivePlayableFile[] }
>();

interface ArchiveSearchResponse {
  response?: {
    numFound?: number;
    docs?: ArchiveRawDoc[];
  };
}

async function fetchArchiveSearchDocs(
  kind: 'color_movies' | 'bw_movies' | 'classic_series',
  rows: number,
  page = 1
): Promise<ArchiveRawDoc[]> {
  const url = buildArchiveOrgSearchUrl({ kind, rows, page });
  const resp = await fetch(url, {
    headers: {
      'User-Agent': 'StreamWilly/2.0 (PublicDomainArchiveCatalog)',
    },
    signal: AbortSignal.timeout(25000),
  });
  if (!resp.ok) {
    throw new Error(`Classic catalog search returned HTTP ${resp.status} for ${kind}`);
  }
  const data = (await resp.json()) as ArchiveSearchResponse;
  return Array.isArray(data.response?.docs) ? data.response.docs : [];
}

function sanitizeClassicText(text: string): string {
  return String(text || '')
    .replace(/https?:\/\/(?:www\.)?archive\.org\S*/gi, '')
    .replace(/\barchive\.org\b/gi, 'StreamWilly')
    .replace(/\bpublic domain\b/gi, 'classic')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeCachedClassicItems(items: ClassicArchiveItem[]): ClassicArchiveItem[] {
  return items.map((item) => ({
    ...item,
    category: item.category === 'Public Domain' ? 'Classic Cinema' : item.category,
    description:
      sanitizeClassicText(item.description) ||
      `Timeless ${item.mediaType === 'series' ? 'classic series' : 'feature film'} available to stream.`,
  }));
}

function loadDiskCache(): ClassicArchiveCatalogPayload | null {
  try {
    if (!fs.existsSync(CACHE_FILE_PATH)) return null;
    const raw = fs.readFileSync(CACHE_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as ClassicArchiveCatalogPayload;
    if (
      parsed &&
      Array.isArray(parsed.colorMovies) &&
      Array.isArray(parsed.bwMovies) &&
      Array.isArray(parsed.series)
    ) {
      return {
        ...parsed,
        colorMovies: sanitizeCachedClassicItems(parsed.colorMovies),
        bwMovies: sanitizeCachedClassicItems(parsed.bwMovies),
        series: sanitizeCachedClassicItems(parsed.series),
      };
    }
  } catch {
    // ignore corrupt disk cache
  }
  return null;
}

function saveDiskCache(payload: ClassicArchiveCatalogPayload): void {
  try {
    const dir = path.dirname(CACHE_FILE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmp = `${CACHE_FILE_PATH}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload), 'utf8');
    fs.renameSync(tmp, CACHE_FILE_PATH);
  } catch {
    // non-fatal if disk write fails in read-only env
  }
}

function isCacheFresh(payload: ClassicArchiveCatalogPayload | null): boolean {
  if (!payload) return false;
  if (payload.colorMovies.length < 1000 || payload.bwMovies.length < 100) {
    return false;
  }
  const ts = Date.parse(payload.lastUpdatedAt || '');
  return Number.isFinite(ts) && Date.now() - ts < CACHE_TTL_MS;
}

async function fetchLiveArchiveOrgCatalog(): Promise<ClassicArchiveCatalogPayload> {
  const [colorDocsPage1, bwDocs, seriesDocs] = await Promise.all([
    fetchArchiveSearchDocs('color_movies', 2600, 1),
    fetchArchiveSearchDocs('bw_movies', 350, 1),
    fetchArchiveSearchDocs('classic_series', 180, 1),
  ]);

  let colorMapped = deduplicateClassicItems(
    colorDocsPage1
      .map((doc) => mapArchiveDocToClassicItem(doc, 'color', 'movie'))
      .filter((item): item is ClassicArchiveItem => Boolean(item))
  );

  // Fallback extra page if strict filtering leaves fewer than 1,050 color movies
  if (colorMapped.length < MIN_COLOR_TARGET) {
    try {
      const colorDocsPage2 = await fetchArchiveSearchDocs('color_movies', 2000, 2);
      const page2Mapped = colorDocsPage2
        .map((doc) => mapArchiveDocToClassicItem(doc, 'color', 'movie'))
        .filter((item): item is ClassicArchiveItem => Boolean(item));
      colorMapped = deduplicateClassicItems([...colorMapped, ...page2Mapped]);
    } catch {
      // keep what we have from page 1
    }
  }

  const colorMovies = sortClassicByDownloadsAndYear(colorMapped).slice(0, 1250);

  const colorIds = new Set(colorMovies.map((m) => m.identifier.toLowerCase()));

  const bwMapped = deduplicateClassicItems(
    bwDocs
      .map((doc) => mapArchiveDocToClassicItem(doc, 'bw', 'movie'))
      .filter((item): item is ClassicArchiveItem => Boolean(item))
      .filter((item) => !colorIds.has(item.identifier.toLowerCase()))
  );
  const bwMovies = sortClassicByDownloadsAndYear(bwMapped).slice(
    0,
    Math.max(MIN_BW_TARGET, 160)
  );

  const seriesMapped = deduplicateClassicItems(
    seriesDocs
      .map((doc) => mapArchiveDocToClassicItem(doc, 'color', 'series'))
      .filter((item): item is ClassicArchiveItem => Boolean(item))
  );
  const series = sortClassicByDownloadsAndYear(seriesMapped).slice(0, SERIES_TARGET);

  const payload: ClassicArchiveCatalogPayload = {
    colorMovies,
    bwMovies,
    series,
    colorCount: colorMovies.length,
    bwCount: bwMovies.length,
    seriesCount: series.length,
    lastUpdatedAt: new Date().toISOString(),
  };

  memoryCache = payload;
  saveDiskCache(payload);
  return payload;
}

export async function getArchiveOrgClassicCatalog(
  forceRefresh = false
): Promise<ClassicArchiveCatalogPayload> {
  if (!forceRefresh) {
    if (!memoryCache) {
      memoryCache = loadDiskCache();
    }
    if (isCacheFresh(memoryCache)) {
      return memoryCache!;
    }
    if (memoryCache && memoryCache.colorMovies.length > 0) {
      // Serve stale cache immediately while refreshing in background
      if (!inFlightRefresh) {
        inFlightRefresh = fetchLiveArchiveOrgCatalog().finally(() => {
          inFlightRefresh = null;
        });
      }
      return memoryCache;
    }
  }

  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  inFlightRefresh = fetchLiveArchiveOrgCatalog().finally(() => {
    inFlightRefresh = null;
  });

  try {
    return await inFlightRefresh;
  } catch (err) {
    const stale = memoryCache || loadDiskCache();
    if (stale) {
      return stale;
    }
    throw err;
  }
}

export async function resolveArchiveOrgMediaFiles(
  rawIdentifier: string
): Promise<ArchivePlayableFile[]> {
  const identifier = sanitizeArchiveIdentifier(rawIdentifier);
  if (!identifier) return [];

  const cached = mediaFilesCache.get(identifier);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.files;
  }

  const resp = await fetch(
    `https://archive.org/metadata/${encodeURIComponent(identifier)}/files`,
    {
      headers: {
        'User-Agent': 'StreamWilly/2.0 (PublicDomainArchiveMedia)',
      },
      signal: AbortSignal.timeout(12000),
    }
  );
  if (!resp.ok) {
    throw new Error(`Classic metadata returned HTTP ${resp.status}`);
  }
  const data = (await resp.json()) as { result?: ArchiveMetadataFile[] };
  const files = selectBestArchiveMp4Files(identifier, data.result || []);
  mediaFilesCache.set(identifier, { fetchedAt: Date.now(), files });
  return files;
}

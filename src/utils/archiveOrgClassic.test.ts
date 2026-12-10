import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildArchiveOrgSearchUrl,
  buildClassicDownloadProxyUrl,
  deduplicateClassicItems,
  detectArchiveColorMode,
  filterClassicOfflineItems,
  formatArchiveDownloadsCount,
  mapArchiveDocToClassicItem,
  parseArchiveRuntimeSeconds,
  sanitizeArchiveIdentifier,
  selectBestArchiveMp4Files,
  sortClassicByDownloadsAndYear,
  toClassicMovieItem,
  toClassicSeriesItem,
} from './archiveOrgClassic';
import type { OfflineDownloadItem } from '../types/streamwilly';

test('parseArchiveRuntimeSeconds handles hh:mm:ss, min labels, and integer minutes/seconds', () => {
  assert.equal(parseArchiveRuntimeSeconds('1:19:34'), 4774);
  assert.equal(parseArchiveRuntimeSeconds('20:33'), 1233);
  assert.equal(parseArchiveRuntimeSeconds('108 min.'), 6480);
  assert.equal(parseArchiveRuntimeSeconds('95'), 5700);
  assert.equal(parseArchiveRuntimeSeconds('5400'), 5400);
  assert.equal(parseArchiveRuntimeSeconds(undefined), null);
});

test('mapArchiveDocToClassicItem filters short color films (<40m) and keeps >=40m or unknown features', () => {
  const shortColor = mapArchiveDocToClassicItem(
    {
      identifier: 'HisNewJobCharlesChaplin-1915',
      title: 'His New Job',
      year: 1915,
      downloads: 4500000,
      runtime: '20:33',
      color: 'color',
    },
    'color',
    'movie'
  );
  assert.equal(shortColor, null);

  const fullColor = mapArchiveDocToClassicItem(
    {
      identifier: 'JungleBook',
      title: 'Jungle Book',
      year: 1942,
      downloads: 1024817,
      runtime: '108 min',
      color: 'color',
    },
    'color',
    'movie'
  );
  assert.ok(fullColor);
  assert.equal(fullColor.identifier, 'JungleBook');
  assert.equal(fullColor.year, 1942);
  assert.equal(fullColor.colorMode, 'color');
  assert.equal(fullColor.durationLabel, '1h 48m');
  assert.equal(fullColor.posterUrl, 'https://archive.org/services/img/JungleBook');
});

test('detectArchiveColorMode identifies black and white classics cleanly', () => {
  assert.equal(
    detectArchiveColorMode({ identifier: 'his_girl_friday', color: 'Black and white' }),
    'bw'
  );
  assert.equal(
    detectArchiveColorMode({ identifier: 'night_of_the_living_dead', title: 'Night of the Living Dead' }),
    'bw'
  );
  assert.equal(
    detectArchiveColorMode({ identifier: 'JungleBook', color: 'color' }),
    'color'
  );
});

test('selectBestArchiveMp4Files prefers standard H.264 over _512kb duplicate and preserves episode order', () => {
  const files = selectBestArchiveMp4Files('JungleBook', [
    { name: 'Jungle_Book_512kb.mp4', size: '456871344', format: '512Kb MPEG4' },
    { name: 'Jungle_Book.mp4', size: '655601430', format: 'h.264' },
    { name: 'Jungle_Book.ogv', size: '123', format: 'Ogg Video' },
  ]);
  assert.equal(files.length, 1);
  assert.equal(files[0].name, 'Jungle_Book.mp4');
  assert.equal(files[0].directUrl, 'https://archive.org/download/JungleBook/Jungle_Book.mp4');
  assert.ok(files[0].downloadProxyUrl.startsWith('/api/classic/download-proxy?identifier=JungleBook'));
});

test('sortClassicByDownloadsAndYear sorts highest downloads first, then year desc', () => {
  const a = mapArchiveDocToClassicItem({ identifier: 'a1', title: 'Alpha', year: 1950, downloads: 1000, color: 'color' })!;
  const b = mapArchiveDocToClassicItem({ identifier: 'b1', title: 'Beta', year: 1970, downloads: 50000, color: 'color' })!;
  const c = mapArchiveDocToClassicItem({ identifier: 'c1', title: 'Gamma', year: 1985, downloads: 1000, color: 'color' })!;

  const sorted = sortClassicByDownloadsAndYear(deduplicateClassicItems([a, b, c, a]));
  assert.deepEqual(
    sorted.map((x) => x.identifier),
    ['b1', 'c1', 'a1']
  );
});

test('buildArchiveOrgSearchUrl sets sorted downloads desc and safe query params', () => {
  const url = new URL(buildArchiveOrgSearchUrl({ kind: 'color_movies', rows: 1200 }));
  assert.equal(url.origin, 'https://archive.org');
  assert.equal(url.searchParams.get('rows'), '1200');
  assert.equal(url.searchParams.get('sort[]'), 'downloads desc');
  assert.ok((url.searchParams.get('q') || '').includes('color:color'));
});

test('offline filtering keeps only downloaded Classic items', () => {
  const m1 = mapArchiveDocToClassicItem({ identifier: 'JungleBook', title: 'Jungle Book', year: 1942, downloads: 1000, color: 'color' })!;
  const m2 = mapArchiveDocToClassicItem({ identifier: 'utopia', title: 'Utopia', year: 1951, downloads: 900, color: 'color' })!;
  const dl: OfflineDownloadItem = {
    id: `mov:${m1.id}`,
    contentId: m1.id,
    contentType: 'movie',
    title: m1.title,
    posterUrl: m1.posterUrl,
    videoUrl: buildClassicDownloadProxyUrl(m1.identifier),
    filename: 'Jungle_Book.mp4',
    sizeBytes: 1024,
    progress: 100,
    status: 'downloaded',
    createdAt: 1,
    updatedAt: 1,
  };
  const offline = filterClassicOfflineItems([m1, m2], [dl]);
  assert.deepEqual(
    offline.map((x) => x.identifier),
    ['JungleBook']
  );
});

test('toClassicMovieItem & toClassicSeriesItem convert cleanly and sanitizeArchiveIdentifier blocks traversal', () => {
  assert.equal(sanitizeArchiveIdentifier('../etc/passwd'), '');
  assert.equal(sanitizeArchiveIdentifier('his_girl_friday'), 'his_girl_friday');
  assert.equal(formatArchiveDownloadsCount(1250000), '1.3M views');

  const item = mapArchiveDocToClassicItem({ identifier: 'theloneranger_201705', title: 'The Lone Ranger', year: 1949, downloads: 500000 }, 'bw', 'series')!;
  const ser = toClassicSeriesItem(item);
  assert.equal(ser.seasons[0].episodes.length, 1);
  assert.equal(new Set(ser.genres).size, ser.genres.length);
  assert.equal(/public domain|archive\.org/i.test(`${item.description} ${item.category} ${ser.description}`), false);

  const movItem = mapArchiveDocToClassicItem({ identifier: 'JungleBook', title: 'Jungle Book', year: 1942, downloads: 1024817, runtime: '108 min', color: 'color', description: 'Classic film on Archive.org in the public domain.' })!;
  const mov = toClassicMovieItem(movItem, { directUrl: 'https://archive.org/download/JungleBook/Jungle_Book.mp4' });
  assert.equal(mov.isClassic, true);
  assert.equal(mov.videoType, 'upload');
  assert.equal(new Set(mov.genres).size, mov.genres.length);
  assert.equal(/public domain|archive\.org/i.test(`${mov.description} ${mov.channelTitle} ${mov.uploadedAt} ${mov.genres.join(' ')}`), false);
});

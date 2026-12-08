import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatBytes,
  getDownloadUrl,
  isDownloadableMediaUrl,
  sanitizeFilename,
} from './download';

test('sanitizeFilename strips unsafe path characters and preserves clean names', () => {
  assert.equal(
    sanitizeFilename('Nightbound: S1/E1?*<>"|'),
    'Nightbound S1 E1'
  );
  assert.equal(sanitizeFilename('   '), 'StreamWilly Video');
});

test('getDownloadUrl inserts Cloudinary fl_attachment transformation after /upload/', () => {
  const input =
    'https://res.cloudinary.com/ghidrabp/video/upload/v1735000000/streamwilly/nightbound.mp4';
  const result = getDownloadUrl(input, 'Nightbound - S1E1');
  assert.equal(
    result,
    'https://res.cloudinary.com/ghidrabp/video/upload/fl_attachment:Nightbound_-_S1E1/v1735000000/streamwilly/nightbound.mp4'
  );
  assert.equal(getDownloadUrl('/uploads/movies/vid_123.mp4', 'Sample'), '/uploads/movies/vid_123.mp4');
});

test('isDownloadableMediaUrl rejects unsafe private hosts and allows https/uploads', () => {
  assert.equal(isDownloadableMediaUrl('/uploads/movies/test.mp4'), true);
  assert.equal(isDownloadableMediaUrl('https://res.cloudinary.com/ghidrabp/video/upload/a.mp4'), true);
  assert.equal(isDownloadableMediaUrl('http://169.254.169.254/latest/meta-data'), false);
  assert.equal(isDownloadableMediaUrl('javascript:alert(1)'), false);
});

test('formatBytes formats KB, MB, GB cleanly', () => {
  assert.equal(formatBytes(0), '0 MB');
  assert.equal(formatBytes(512 * 1024), '512 KB');
  assert.equal(formatBytes(5 * 1024 * 1024), '5.0 MB');
});

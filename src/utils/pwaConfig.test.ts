import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  parsePngDimensions,
  validateManifestData,
  type WebManifestShape,
} from './pwaConfig';

const ROOT_DIR = path.resolve(process.cwd());
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

test('public/manifest.json meets all StreamWilly PWA requirements', () => {
  const raw = fs.readFileSync(path.join(PUBLIC_DIR, 'manifest.json'), 'utf8');
  const manifest = JSON.parse(raw) as WebManifestShape;
  const result = validateManifestData(manifest);
  assert.equal(result.valid, true, `Manifest validation errors: ${result.errors.join('; ')}`);
});

test('public/icon-192.png and public/icon-512.png are valid PNGs with exact dimensions', () => {
  const icon192 = fs.readFileSync(path.join(PUBLIC_DIR, 'icon-192.png'));
  const dims192 = parsePngDimensions(icon192);
  assert.deepEqual(dims192, { width: 192, height: 192 });

  const icon512 = fs.readFileSync(path.join(PUBLIC_DIR, 'icon-512.png'));
  const dims512 = parsePngDimensions(icon512);
  assert.deepEqual(dims512, { width: 512, height: 512 });
});

test('public/service-worker.js registers install, activate, and fetch handlers with app shell URLs', () => {
  const swCode = fs.readFileSync(path.join(PUBLIC_DIR, 'service-worker.js'), 'utf8');
  assert.match(swCode, /addEventListener\(['"]install['"]/);
  assert.match(swCode, /addEventListener\(['"]activate['"]/);
  assert.match(swCode, /addEventListener\(['"]fetch['"]/);
  assert.match(swCode, /\/manifest\.json/);
  assert.match(swCode, /\/icon-192\.png/);
  assert.match(swCode, /\/icon-512\.png/);
});

test('index.html references manifest.json, #E50914 theme-color, and apple-touch-icon /icon-192.png', () => {
  const html = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
  assert.match(html, /<link\s+rel=["']manifest["']\s+href=["']\/manifest\.json["']/i);
  assert.match(html, /<meta\s+name=["']theme-color["']\s+content=["']#E50914["']/i);
  assert.match(html, /<link\s+rel=["']apple-touch-icon["']\s+href=["']\/icon-192\.png["']/i);
});

test('vercel.json preserves PWA files in rewrites and sets explicit headers', () => {
  const raw = fs.readFileSync(path.join(ROOT_DIR, 'vercel.json'), 'utf8');
  const vercelConfig = JSON.parse(raw) as {
    headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
    rewrites: Array<{ source: string; destination: string }>;
  };
  const manifestHeader = vercelConfig.headers.find((h) => h.source === '/manifest.json');
  assert.ok(manifestHeader, 'vercel.json must configure headers for /manifest.json');
  assert.ok(
    manifestHeader.headers.some(
      (kv) => kv.key === 'Content-Type' && kv.value.includes('application/manifest+json')
    )
  );
  const spaRewrite = vercelConfig.rewrites[0]?.source || '';
  assert.ok(spaRewrite.includes('manifest'), 'SPA rewrite must exclude manifest.json');
  assert.ok(spaRewrite.includes('service-worker'), 'SPA rewrite must exclude service-worker.js');
});

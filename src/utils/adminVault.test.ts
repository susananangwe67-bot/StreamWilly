import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EMPTY_ADMIN_VAULT,
  normalizeAdminVault,
} from './adminVault';

test('normalizeAdminVault trims API keys cleanly while preserving password characters', () => {
  const normalized = normalizeAdminVault({
    tmdbApiKey: '  abc123key  ',
    youtubeApiKey: ' yt-key ',
    cloudinaryCloudName: ' ghidrabp ',
    adminPassword: 'pass 123',
  });

  assert.equal(normalized.tmdbApiKey, 'abc123key');
  assert.equal(normalized.youtubeApiKey, 'yt-key');
  assert.equal(normalized.cloudinaryCloudName, 'ghidrabp');
  assert.equal(normalized.adminPassword, 'pass 123');
  assert.equal(normalized.supabaseUrl, EMPTY_ADMIN_VAULT.supabaseUrl);
});

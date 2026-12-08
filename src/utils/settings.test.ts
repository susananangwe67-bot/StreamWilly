import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_STREAMWILLY_SETTINGS,
  sanitizeStreamWillySettings,
} from './settings';

test('DEFAULT_STREAMWILLY_SETTINGS matches StreamWilly V2 defaults', () => {
  assert.equal(DEFAULT_STREAMWILLY_SETTINGS.wifiOnly, false);
  assert.equal(DEFAULT_STREAMWILLY_SETTINGS.downloadsAtOnce, 2);
  assert.equal(DEFAULT_STREAMWILLY_SETTINGS.saveToDeviceFiles, false);
  assert.equal(DEFAULT_STREAMWILLY_SETTINGS.playNextEpisodeAuto, true);
  assert.equal(DEFAULT_STREAMWILLY_SETTINGS.subtitlesOnAuto, true);
  assert.equal(DEFAULT_STREAMWILLY_SETTINGS.skipJumpsSeconds, 10);
  assert.equal(DEFAULT_STREAMWILLY_SETTINGS.startingSpeed, 1);
  assert.equal(DEFAULT_STREAMWILLY_SETTINGS.bestQuality, '720p');
});

test('sanitizeStreamWillySettings preserves valid values and repairs invalid ones', () => {
  const clean = sanitizeStreamWillySettings({
    wifiOnly: true,
    downloadsAtOnce: 4,
    skipJumpsSeconds: 30,
    startingSpeed: 1.5,
    bestQuality: '1080p',
    saveToDeviceFiles: true,
    downloadSpeed: 'max',
  });
  assert.equal(clean.wifiOnly, true);
  assert.equal(clean.downloadsAtOnce, 4);
  assert.equal(clean.skipJumpsSeconds, 30);
  assert.equal(clean.startingSpeed, 1.5);
  assert.equal(clean.bestQuality, '1080p');
  assert.equal(clean.saveToDeviceFiles, true);
  assert.equal(clean.downloadSpeed, 'max');

  const repaired = sanitizeStreamWillySettings({
    downloadsAtOnce: 99,
    skipJumpsSeconds: 7,
    startingSpeed: 12,
    bestQuality: '4K',
    downloadSpeed: 'turbo',
  });
  assert.equal(repaired.downloadsAtOnce, 2);
  assert.equal(repaired.skipJumpsSeconds, 10);
  assert.equal(repaired.startingSpeed, 1);
  assert.equal(repaired.bestQuality, '720p');
  assert.equal(repaired.downloadSpeed, 'fast');
});

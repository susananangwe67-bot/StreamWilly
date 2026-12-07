import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  SUBTITLE_LANGUAGES,
  getActiveSubtitleCue,
  loadSubtitlePreference,
  saveSubtitlePreference,
} from './subtitles';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

describe('subtitles — per-title persistence and multi-language cues', () => {
  it('lists all required languages including Off', () => {
    assert.deepEqual(SUBTITLE_LANGUAGES, [
      'English',
      'Kiswahili',
      'French',
      'Spanish',
      'Arabic',
      'Off',
    ]);
  });

  it('persists CC choice independently per Movie, Series, or Trailer', () => {
    const store = new MemoryStorage();
    assert.equal(loadSubtitlePreference('movie:m1', store), 'Off');

    saveSubtitlePreference('movie:m1', 'Kiswahili', store);
    saveSubtitlePreference('series:s1', 'French', store);
    saveSubtitlePreference('trailer:t1', 'Arabic', store);

    assert.equal(loadSubtitlePreference('movie:m1', store), 'Kiswahili');
    assert.equal(loadSubtitlePreference('series:s1', store), 'French');
    assert.equal(loadSubtitlePreference('trailer:t1', store), 'Arabic');
    assert.equal(loadSubtitlePreference('movie:m2', store), 'Off');

    saveSubtitlePreference('movie:m1', 'Off', store);
    assert.equal(loadSubtitlePreference('movie:m1', store), 'Off');
    assert.equal(loadSubtitlePreference('series:s1', store), 'French');
  });

  it('returns null when Off and timed localized cues with RTL flag for Arabic', () => {
    assert.equal(
      getActiveSubtitleCue({
        lang: 'Off',
        title: 'Dune',
        currentTime: 2,
      }),
      null
    );

    const enCue = getActiveSubtitleCue({
      lang: 'English',
      title: 'Dune',
      description: 'A noble family enters a desert war. Destiny awaits.',
      currentTime: 5,
    });
    assert.ok(enCue && enCue.text.includes('desert war'));
    assert.equal(enCue.isRtl, false);

    const swCue = getActiveSubtitleCue({
      lang: 'Kiswahili',
      title: 'Nightbound',
      currentTime: 0,
    });
    assert.ok(swCue && swCue.text.includes('Nightbound'));
    assert.equal(swCue.isRtl, false);

    const arCue = getActiveSubtitleCue({
      lang: 'Arabic',
      title: 'Dune',
      currentTime: 1,
    });
    assert.ok(arCue && arCue.text.length > 5);
    assert.equal(arCue.isRtl, true);
  });
});

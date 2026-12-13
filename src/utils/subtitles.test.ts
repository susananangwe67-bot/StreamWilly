import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  SUBTITLE_LANGUAGES,
  getActiveParsedCue,
  loadSubtitlePreference,
  parseSrtOrVtt,
  parseSubtitleTimestamp,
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

describe('subtitles — real SRT/VTT parsing and per-title persistence', () => {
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

  it('defaults to Off and persists CC choice independently per title', () => {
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

  it('parses SRT and VTT timestamps accurately', () => {
    assert.equal(parseSubtitleTimestamp('00:00:01,000'), 1);
    assert.equal(parseSubtitleTimestamp('00:01:02.500'), 62.5);
    assert.equal(parseSubtitleTimestamp('02:30.250'), 150.25);
    assert.equal(parseSubtitleTimestamp('bad'), null);
  });

  it('parses real SRT content with multi-line dialogue and strips tags', () => {
    const srt = `1
00:00:01,000 --> 00:00:04,500
<i>Wait for me</i> at the gate.
I have the map.

2
00:00:05,000 --> 00:00:08,000
Run! They are coming.
`;
    const cues = parseSrtOrVtt(srt);
    assert.equal(cues.length, 2);
    assert.equal(cues[0].startSeconds, 1);
    assert.equal(cues[0].endSeconds, 4.5);
    assert.equal(cues[0].text, 'Wait for me at the gate.\nI have the map.');
    assert.equal(cues[1].text, 'Run! They are coming.');

    assert.equal(getActiveParsedCue(cues, 0.5, 'English'), null);
    const active = getActiveParsedCue(cues, 2.2, 'English');
    assert.ok(active);
    assert.equal(active.text, 'Wait for me at the gate.\nI have the map.');
    assert.equal(active.isRtl, false);
    assert.equal(getActiveParsedCue(cues, 4.7, 'English'), null);
  });

  it('parses WebVTT format with WEBVTT header and marks Arabic as RTL', () => {
    const vtt = `WEBVTT

NOTE intro comment

00:00:02.000 --> 00:00:06.000 align:center
مرحباً بكم في الفيلم
`;
    const cues = parseSrtOrVtt(vtt);
    assert.equal(cues.length, 1);
    const active = getActiveParsedCue(cues, 3, 'Arabic');
    assert.ok(active);
    assert.equal(active.isRtl, true);
    assert.equal(active.text, 'مرحباً بكم في الفيلم');
  });

  it('returns empty array for empty or non-subtitle prose (never uses description)', () => {
    assert.deepEqual(parseSrtOrVtt(''), []);
    assert.deepEqual(
      parseSrtOrVtt('A fairy tale character who is about to flunk magic school.'),
      []
    );
  });
});

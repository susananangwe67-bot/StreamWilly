import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildYouTubeWatchUrl,
  classifyAndFilterYouTubeVideo,
  extractYouTubeChannelIdentifier,
  extractYouTubeVideoId,
  formatDuration,
  formatTimecode,
  parseIso8601Duration,
} from './youtubeFilter';

test('parseIso8601Duration parses hours, minutes, and seconds', () => {
  assert.equal(parseIso8601Duration('PT1H45M12S'), 6312);
  assert.equal(parseIso8601Duration('PT42M'), 2520);
  assert.equal(parseIso8601Duration('PT22M10S'), 1330);
  assert.equal(parseIso8601Duration('PT3M15S'), 195);
  assert.equal(parseIso8601Duration('invalid'), 0);
});

test('classifyAndFilterYouTubeVideo accepts valid full movies over 40m', () => {
  const res = classifyAndFilterYouTubeVideo({
    title: 'Black Ops: Rising - Full Movie | Action Thriller',
    description: 'Complete feature film.',
    durationSeconds: 45 * 60,
  });
  assert.equal(res.valid, true);
  assert.equal(res.kind, 'movie');
});

test('classifyAndFilterYouTubeVideo rejects full movies 40m or shorter', () => {
  const res = classifyAndFilterYouTubeVideo({
    title: 'Short Action Full Movie',
    durationSeconds: 40 * 60,
  });
  assert.equal(res.valid, false);
});

test('classifyAndFilterYouTubeVideo accepts full series episodes over 20m', () => {
  const res = classifyAndFilterYouTubeVideo({
    title: 'Nightbound S01E01 - The Signal | Full Episode',
    durationSeconds: 25 * 60,
  });
  assert.equal(res.valid, true);
  assert.equal(res.kind, 'episode');
});

test('classifyAndFilterYouTubeVideo rejects trailers, teasers, clips, and shorts', () => {
  assert.equal(
    classifyAndFilterYouTubeVideo({
      title: 'Extraction 3 Full Movie Official Trailer',
      durationSeconds: 90 * 60,
    }).valid,
    false
  );
  assert.equal(
    classifyAndFilterYouTubeVideo({
      title: 'Nightbound Full Episode Teaser',
      durationSeconds: 30 * 60,
    }).valid,
    false
  );
  assert.equal(
    classifyAndFilterYouTubeVideo({
      title: 'Nollywood Full Movie Best Clip',
      durationSeconds: 50 * 60,
    }).valid,
    false
  );
  assert.equal(
    classifyAndFilterYouTubeVideo({
      title: 'Action Full Movie #shorts',
      durationSeconds: 50 * 60,
    }).valid,
    false
  );
});

test('classifyAndFilterYouTubeVideo rejects titles missing Full Movie/Episode/Series markers', () => {
  const res = classifyAndFilterYouTubeVideo({
    title: 'Nairobi Nights 2024 Feature Presentation',
    durationSeconds: 100 * 60,
  });
  assert.equal(res.valid, false);
});

test('extractYouTubeVideoId and extractYouTubeChannelIdentifier parse common URLs', () => {
  assert.equal(extractYouTubeVideoId('https://www.youtube.com/watch?v=aqz-KE-bpKQ'), 'aqz-KE-bpKQ');
  assert.equal(extractYouTubeVideoId('https://youtu.be/YE7VzlLtp-4'), 'YE7VzlLtp-4');
  assert.equal(extractYouTubeVideoId('https://youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeVideoId('www.youtube.com/watch?v=dQw4w9WgXcQ&feature=share'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeVideoId('aqz-KE-bpKQ'), 'aqz-KE-bpKQ');
  assert.equal(buildYouTubeWatchUrl('YE7VzlLtp-4'), 'https://www.youtube.com/watch?v=YE7VzlLtp-4');
  assert.deepEqual(extractYouTubeChannelIdentifier('https://www.youtube.com/channel/UCk8GzjMOrta8yxDcKfylJYw'), {
    type: 'id',
    value: 'UCk8GzjMOrta8yxDcKfylJYw',
  });
  assert.deepEqual(extractYouTubeChannelIdentifier('@CinemaHub'), {
    type: 'handle',
    value: '@CinemaHub',
  });
});

test('formatDuration and formatTimecode format cleanly', () => {
  assert.equal(formatDuration(6300), '1h 45m');
  assert.equal(formatDuration(2880), '48m');
  assert.equal(formatTimecode(42), '00:42');
  assert.equal(formatTimecode(6300), '1:45:00');
});

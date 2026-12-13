import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildTinySourceCredit,
  buildVimeoEmbedUrl,
  extractVimeoVideoId,
} from './sourceCredit';

test('extractVimeoVideoId and buildVimeoEmbedUrl hide Vimeo title, byline, portrait, and badge', () => {
  assert.equal(extractVimeoVideoId('https://vimeo.com/123456789'), '123456789');
  assert.equal(extractVimeoVideoId('https://player.vimeo.com/video/987654321?h=abc'), '987654321');
  assert.equal(extractVimeoVideoId('https://www.youtube.com/watch?v=abc'), null);

  const embed = buildVimeoEmbedUrl('123456789');
  assert.ok(embed.includes('title=0'));
  assert.ok(embed.includes('byline=0'));
  assert.ok(embed.includes('portrait=0'));
  assert.ok(embed.includes('badge=0'));
});

test('buildTinySourceCredit formats tiny legal footer credit for all source types', () => {
  assert.deepEqual(
    buildTinySourceCredit({
      videoType: 'youtube',
      youtubeId: 'abc12345678',
      channelTitle: 'Popcornflix',
    }),
    {
      label: 'Source: YouTube • Popcornflix',
      url: 'https://www.youtube.com/watch?v=abc12345678',
    }
  );

  // Omits generic StreamWilly channel label after YouTube
  assert.deepEqual(
    buildTinySourceCredit({
      videoType: 'youtube',
      youtubeId: 'abc12345678',
      channelTitle: 'StreamWilly',
    }),
    {
      label: 'Source: YouTube',
      url: 'https://www.youtube.com/watch?v=abc12345678',
    }
  );

  // Vimeo credit
  assert.deepEqual(
    buildTinySourceCredit({
      videoUrl: 'https://vimeo.com/123456789',
      channelTitle: 'Mark Angel',
    }),
    {
      label: 'Source: Vimeo • Mark Angel',
      url: 'https://vimeo.com/123456789',
    }
  );

  // Uploaded / Owned movies say Source: StreamWilly
  assert.deepEqual(
    buildTinySourceCredit({
      videoType: 'upload',
      videoUrl: 'https://cdn.example.com/movie.mp4',
    }),
    {
      label: 'Source: StreamWilly',
      url: null,
    }
  );

  // Public domain movies
  assert.deepEqual(
    buildTinySourceCredit({
      videoType: 'upload',
      legalSource: 'Archive.org / Public Domain',
    }),
    {
      label: 'Source: Public Domain',
      url: null,
    }
  );
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CURATED_TMDB_MOVIE_IDS,
  buildTmdbPosterUrl,
  mapTmdbGenresToCategory,
  stripYouTubeTrackingParams,
} from './tmdbLookup';

test('stripYouTubeTrackingParams strips ?si= and returns clean youtu.be link & 11-char ID', () => {
  assert.deepEqual(
    stripYouTubeTrackingParams('https://youtu.be/aqz-KE-bpKQ?si=abcd1234&t=42'),
    {
      videoId: 'aqz-KE-bpKQ',
      cleanUrl: 'https://youtu.be/aqz-KE-bpKQ',
    }
  );
  assert.deepEqual(
    stripYouTubeTrackingParams('https://www.youtube.com/watch?v=YE7VzlLtp-4&si=xyz'),
    {
      videoId: 'YE7VzlLtp-4',
      cleanUrl: 'https://youtu.be/YE7VzlLtp-4',
    }
  );
  assert.deepEqual(stripYouTubeTrackingParams('aqz-KE-bpKQ'), {
    videoId: 'aqz-KE-bpKQ',
    cleanUrl: 'https://youtu.be/aqz-KE-bpKQ',
  });
});

test('mapTmdbGenresToCategory defaults to Hollywood Action and never Kenyan Movies unless KE', () => {
  assert.equal(mapTmdbGenresToCategory(['Action', 'Adventure'], ['US']), 'Hollywood Action');
  assert.equal(mapTmdbGenresToCategory(['Comedy', 'Romance'], []), 'Hollywood Action');
  assert.equal(mapTmdbGenresToCategory(['Drama'], ['NG']), 'Nollywood');
  assert.equal(mapTmdbGenresToCategory(['Drama'], ['IN']), 'Bollywood');
  assert.equal(mapTmdbGenresToCategory(['Drama'], ['KE']), 'Kenyan Movies');
});

test('curated TMDB IDs match required titles and poster URLs use w500', () => {
  assert.equal(CURATED_TMDB_MOVIE_IDS.journeyToCenter, 10994);
  assert.equal(CURATED_TMDB_MOVIE_IDS.tearsOfSteel, 141991);
  assert.equal(CURATED_TMDB_MOVIE_IDS.highSpeedHeist, 104059);
  assert.equal(CURATED_TMDB_MOVIE_IDS.dutchKills, 341089);
  assert.equal(CURATED_TMDB_MOVIE_IDS.theShooter, 1082);
  assert.equal(CURATED_TMDB_MOVIE_IDS.stoneOfDestiny, 12097);
  assert.equal(CURATED_TMDB_MOVIE_IDS.loveOnTheSide, 42527);
  assert.equal(
    buildTmdbPosterUrl('/abc123.jpg'),
    'https://image.tmdb.org/t/p/w500/abc123.jpg'
  );
});

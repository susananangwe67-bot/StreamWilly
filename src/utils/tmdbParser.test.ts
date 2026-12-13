import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractTopCastFromCredits } from './tmdbParser';

test('extractTopCastFromCredits returns top cast sorted by billing order with TMDB w200 photo URLs and character', () => {
  const raw = [
    { id: 102, name: 'Actor B', character: 'Villain', profile_path: '/b.jpg', order: 2 },
    { id: 100, name: 'Actor A', character: 'Hero', profile_path: '/a.jpg', order: 0 },
    { id: 101, name: 'Actor C', character: 'Sidekick', profile_path: null, order: 1 },
    { id: 103, name: 'Actor D', character: 'Mentor', profile_path: '/d.jpg', order: 3 },
    { id: 104, name: 'Actor E', character: 'Spy', profile_path: '/e.jpg', order: 4 },
    { id: 105, name: 'Actor F', character: 'Extra', profile_path: '/f.jpg', order: 5 },
  ];

  const top5 = extractTopCastFromCredits(raw, 5);
  assert.equal(top5.length, 5);
  assert.equal(top5[0].tmdbPersonId, 100);
  assert.equal(top5[0].name, 'Actor A');
  assert.equal(top5[0].character, 'Hero');
  assert.equal(top5[0].role, 'Hero');
  assert.equal(top5[0].profileUrl, 'https://image.tmdb.org/t/p/w200/a.jpg');
  assert.equal(top5[1].profileUrl, null);
  assert.equal(top5[1].initials, 'AC');

  const top10 = extractTopCastFromCredits(raw);
  assert.equal(top10.length, 6);
});

test('extractTopCastFromCredits returns empty array when TMDB has no cast', () => {
  assert.deepEqual(extractTopCastFromCredits([]), []);
  assert.deepEqual(extractTopCastFromCredits(undefined), []);
});

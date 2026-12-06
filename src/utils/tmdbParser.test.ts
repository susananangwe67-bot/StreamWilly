import test from 'node:test';
import assert from 'node:assert/strict';
import { extractTopCastFromCredits } from './tmdbParser';

test('extractTopCastFromCredits returns top 5 cast sorted by billing order with TMDB photo URLs', () => {
  const raw = [
    { name: 'Sixth Actor', character: 'Extra', order: 5, profile_path: '/six.jpg' },
    { name: 'Chris Hemsworth', character: 'Tyler Rake', order: 0, profile_path: '/chris.jpg' },
    { name: 'Golshifteh Farahani', character: 'Nik', order: 1, profile_path: '/gol.jpg' },
    { name: 'Adam Bessa', character: 'Yaz', order: 2, profile_path: null },
    { name: 'Olga Kurylenko', character: 'Mia', order: 3, profile_path: '/olga.jpg' },
    { name: 'Idris Elba', character: 'Alcott', order: 4, profile_path: '/idris.jpg' },
  ];

  const result = extractTopCastFromCredits(raw, 5);
  assert.equal(result.length, 5);
  assert.equal(result[0].name, 'Chris Hemsworth');
  assert.equal(result[0].profileUrl, 'https://image.tmdb.org/t/p/w185/chris.jpg');
  assert.equal(result[2].profileUrl, null);
  assert.equal(result[4].name, 'Idris Elba');
});

test('extractTopCastFromCredits returns empty array when TMDB has no cast', () => {
  assert.deepEqual(extractTopCastFromCredits([]), []);
  assert.deepEqual(extractTopCastFromCredits(undefined), []);
});

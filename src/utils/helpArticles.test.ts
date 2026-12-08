import assert from 'node:assert/strict';
import test from 'node:test';
import { filterHelpArticles, HELP_ARTICLES } from './helpArticles';

test('HELP_ARTICLES covers all 21 required help center questions', () => {
  assert.ok(HELP_ARTICLES.length >= 21);
});

test('filterHelpArticles filters live by category and keyword search', () => {
  const passwordMatches = filterHelpArticles(HELP_ARTICLES, 'All', 'password');
  assert.ok(passwordMatches.some((a) => a.id === 'acc-forgot'));

  const subtitleMatches = filterHelpArticles(HELP_ARTICLES, 'Watching', 'subtitles');
  assert.equal(subtitleMatches.length, 1);
  assert.equal(subtitleMatches[0].id, 'watch-subtitles');

  const empty = filterHelpArticles(HELP_ARTICLES, 'All', 'zzzzunknownquery999');
  assert.equal(empty.length, 0);
});
